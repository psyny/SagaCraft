"""Applied conditions (plan 76): on which creature they live, putting them on and taking them off by their rules,
their effective values and chips for each viewer.

A creature is a character (its own conditions: `resources.conditions`) or an instance (its card's:
`actor.config["instance"]["conditions"]`), by ref: ["character", resource id] or ["instance", actor id]. Unique
conditions are kept unique across the Saga (globally: one bearer; per source: one bearer for each source). What's
put on, taken off or changed fires the conditions' "put on" and "ends" effects at once (the DM did it: a notice
says what applied). The routes record each as a Stage step (undo).
"""
from __future__ import annotations

import copy
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from domain import conditions as rules
from domain.ruleset import Ruleset
from domain.visibility import Viewer
from models import Resource, SagaMember, Stage, StageActor, StageSet
from services.access import require_admin, viewer_for
from services.errors import BadRequest, NotFound
from services.resources import can_see_resource, player_name, ruleset_for

INSTANCE = "instance"
CHARACTER = "character"


def defs_of(ruleset: Ruleset) -> dict[str, dict]:
    return {c["key"]: c for c in getattr(ruleset, "conditions", []) or []}


# -- creatures ---------------------------------------------------------------------------------------------------


def ref_of(actor: StageActor) -> list:
    """A card's creature: its instance, or its character."""
    if ((actor.config or {}).get("instance")) is not None:
        return [INSTANCE, actor.id]
    return [CHARACTER, actor.resource_id]


def applied_of_actor(actor: StageActor) -> list[dict]:
    instance = (actor.config or {}).get("instance")
    if instance is not None:
        return list(instance.get("conditions") or [])
    return list((actor.resource.conditions if actor.resource is not None else None) or [])


def applied_of_resource(resource: Resource) -> list[dict]:
    return list(resource.conditions or [])


class Creature:
    """A creature's row, name and conditions (read and written)."""

    def __init__(self, ref: list, row: Resource | StageActor):
        self.ref = list(ref)
        self.row = row

    @property
    def resource(self) -> Resource:
        return self.row if isinstance(self.row, Resource) else self.row.resource

    @property
    def name(self) -> str:
        if isinstance(self.row, Resource):
            return self.row.name
        number = ((self.row.config or {}).get("instance") or {}).get("number")
        return f"{self.resource.name} {number}" if number else self.resource.name

    def shown_name(self) -> str:
        base = player_name(self.resource) or self.resource.name
        number = ((self.row.config or {}).get("instance") or {}).get("number") if isinstance(self.row, StageActor) else None
        return f"{base} {number}" if number else base

    @property
    def applied(self) -> list[dict]:
        """A copy (changed in place, the JSON column wouldn't see it changed): write it back with the setter."""
        return copy.deepcopy(applied_of_resource(self.row) if isinstance(self.row, Resource) else applied_of_actor(self.row))

    @applied.setter
    def applied(self, value: list[dict]) -> None:
        if isinstance(self.row, Resource):
            self.row.conditions = value or None
        else:
            config = copy.deepcopy(self.row.config or {})
            config.setdefault("instance", {})["conditions"] = value
            self.row.config = config

    @property
    def values(self) -> dict:
        if isinstance(self.row, Resource):
            return dict(self.row.attributes or {})
        instance = (self.row.config or {}).get("instance") or {}
        return {**(self.resource.attributes or {}), **(instance.get("values") or {})}


def creature(db: Session, saga_id: int, ref: Any) -> Creature:
    if not isinstance(ref, (list, tuple)) or len(ref) != 2 or ref[0] not in (CHARACTER, INSTANCE) or not isinstance(ref[1], int):
        raise BadRequest("A creature: [\"character\" | \"instance\", id]")
    if ref[0] == CHARACTER:
        row = db.get(Resource, ref[1])
        if row is None or row.saga_id != saga_id or row.kind != "character":
            raise NotFound("Character not found")
        return Creature(ref, row)
    actor = db.get(StageActor, ref[1])
    if actor is None or actor.resource is None or actor.resource.saga_id != saga_id or (actor.config or {}).get("instance") is None:
        raise NotFound("Card not found")
    return Creature(ref, actor)


def all_creatures(db: Session, saga_id: int) -> list[Creature]:
    """Every creature of the Saga that has conditions (unique ones are looked for there)."""
    out = [Creature([CHARACTER, r.id], r) for r in db.scalars(select(Resource).where(
        Resource.saga_id == saga_id, Resource.kind == "character", Resource.conditions.is_not(None))).all()]
    actors = db.scalars(select(StageActor).join(StageSet).join(Stage).where(Stage.saga_id == saga_id)).all()
    out += [Creature([INSTANCE, a.id], a) for a in actors if ((a.config or {}).get("instance") or {}).get("conditions")]
    return out


def stage_ids_of(db: Session, saga_id: int, refs: list[list]) -> set[int]:
    """The Stages that show these creatures (for the live updates)."""
    from services.stages import stages_showing_resource

    out: set[int] = set()
    for ref in refs:
        if ref[0] == INSTANCE:
            actor = db.get(StageActor, ref[1])
            if actor is not None:
                out.add(actor.stage_set.stage_id)
        else:
            out |= stages_showing_resource(db, saga_id, ref[1])
    return out


# -- effective values and chips ------------------------------------------------------------------------------------


def effective(ruleset: Ruleset, resource: Resource, values: dict, applied: list[dict]) -> tuple[dict, dict]:
    """A creature's values with its conditions' modifiers (domain/conditions.effective)."""
    if not applied:
        return values, {}
    types = {a.key: a.type for a in ruleset.def_for(resource).attributes}
    return rules.effective(types, values, applied, defs_of(ruleset), getattr(ruleset, "rounding", "down"))


def chips(ruleset: Ruleset, applied: list[dict], admin: bool) -> list[dict]:
    """What a viewer sees of a creature's conditions (@conditions): players not DM-only nor hidden ones."""
    defs = defs_of(ruleset)
    out = []
    for a in applied:
        cond = defs.get(a.get("key") or "")
        if not rules.visible(a, cond, admin):
            continue
        params = [{"name": p["name"], "value": a.get("params", {}).get(p["key"], p["default"])} for p in (cond or {}).get("params", [])]
        clock = a.get("time") or {}
        color = (cond or {}).get("color") or rules.DEFAULT_COLOR
        chip = {"id": a["id"], "key": a.get("key"), "name": a.get("name") or (cond or {}).get("name"),
                "icon": (cond or {}).get("icon") or (a.get("name") or "?")[:1].upper(),
                "icon_kind": (cond or {}).get("icon_kind") or "letter", "shape": (cond or {}).get("shape"),
                "color": color, "background": (cond or {}).get("background") or rules.background_of(color),
                "level": a.get("level", 1),
                "levels": (cond or {}).get("levels", 1), "rounds": clock.get("rounds"), "turns": clock.get("turns"),
                "until": clock.get("source_turn"), "fight": bool(clock.get("fight")),
                "source": (a.get("source") or {}).get("name"), "params": params,
                "description": rules.text_of((cond or {}).get("description", ""), a), "ad_hoc": cond is None}
        if admin:
            chip |= {"note": a.get("note") or "", "hidden": bool(a.get("hidden")), "dm_only": (cond or {}).get("who") == "dm",
                     "source_ref": (a.get("source") or {}).get("ref")}
        out.append(chip)
    return out


# -- putting on, taking off ------------------------------------------------------------------------------------------


def source_of(db: Session, saga_id: int, ref: Any) -> dict | None:
    """A source creature ({"ref", "name"}), or none."""
    if not ref:
        return None
    found = creature(db, saga_id, ref)
    return {"ref": found.ref, "name": found.name}


def _cond(ruleset: Ruleset, key: str | None) -> dict | None:
    if key is None:
        return None
    cond = defs_of(ruleset).get(key)
    if cond is None:
        raise BadRequest(f"Unknown condition '{key}'")
    return cond


def apply(db: Session, member: SagaMember, targets: list, key: str | None, *, name: str | None = None, source: Any = None,
          level: int = 1, params: dict | None = None, rounds: int | None = None, note: str = "", hidden: bool = False,
          commit: bool = True) -> dict:
    """Put a condition on creatures (the DM's; actions' own run through `apply_rows`). `key` None: an ad-hoc one
    (`name`). Returns what happened ({"applied": [names], "moved": [names it left], "lines": the put-on effects})."""
    require_admin(member)
    ruleset = ruleset_for(db, member.saga_id)
    cond = _cond(ruleset, key)
    if cond is None and not str(name or "").strip():
        raise BadRequest("An ad-hoc condition needs a name")
    if not isinstance(targets, list) or not targets:
        raise BadRequest("Pick who gets it")
    if rounds is not None and (isinstance(rounds, bool) or not isinstance(rounds, int) or not 0 < rounds <= 1000):
        raise BadRequest("Its time: 1 to 1000 rounds")
    src = source_of(db, member.saga_id, source)
    found = [creature(db, member.saga_id, t) for t in targets]
    result = apply_rows(db, ruleset, found, cond, name=name, source=src, level=level, params=params, rounds=rounds,
                        note=note, hidden=hidden)
    if commit:
        db.commit()
    return result


def apply_rows(db: Session, ruleset: Ruleset, found: list[Creature], cond: dict | None, *, name: str | None = None,
               source: dict | None = None, level: int = 1, params: dict | None = None, rounds: int | None = None,
               note: str = "", hidden: bool = False) -> dict:
    """Put a condition on these creatures, by its uniqueness across the Saga (no commit)."""
    defs = defs_of(ruleset)
    applied_names, moved = [], []
    unique = (cond or {}).get("unique", "none")
    if cond is not None and unique in ("global", "source"):
        target_refs = {tuple(f.ref) for f in found}
        for other in all_creatures(db, found[0].resource.saga_id if found else 0):
            if tuple(other.ref) in target_refs:
                continue
            keep = [a for a in other.applied if not (a.get("key") == cond["key"] and (
                unique == "global" or (source and (a.get("source") or {}).get("ref") == source["ref"])))]
            if len(keep) != len(other.applied):
                other.applied = keep
                moved.append(other.name)
        if unique == "global":
            found = found[:1]  # one bearer at a time
    lines: list[dict] = []
    for target in found:
        new = rules.new_applied(cond, name=name, source=source, level=level, params=params, rounds=rounds, note=note, hidden=hidden)
        target.applied, what = rules.apply_on(target.applied, cond, new)
        applied_names.append(target.name)
        if cond is not None and what == "added":
            lines += _fire_now(db, ruleset, target, new, "on", defs)
    return {"condition": (cond or {}).get("name") or name, "applied": applied_names, "moved": moved, "lines": lines}


def _fire_now(db: Session, ruleset: Ruleset, target: Creature, a: dict, cue: str, defs: dict) -> list[dict]:
    """A condition's "put on" or "ends" effects, applied at once (reminders: told; changes: done)."""
    cond = defs.get(a.get("key") or "")
    out = []
    for e in (cond or {}).get("effects", []):
        if e["cue"] != cue or a.get("level", 1) < e.get("from_level", 1):
            continue
        if e["do"] == "reminder":
            out.append({"kind": "reminder", "text": f"{a.get('name')} · {target.name}: {rules.text_of(e['text'], a)}"})
        elif e["do"] == "change" and e["target"] == "bearer":
            amount = e["amount"]
            value = None if amount == "max" else (rules.rolled(amount["formula"], {**target.values, "level": a.get("level", 1),
                                                                                   **(a.get("params") or {})})[0]
                                                  if isinstance(amount, dict) else float(amount))
            changed = change_value(ruleset, target, e["variable"], e["how"], value)
            if changed:
                out.append({"kind": "change", "text": f"{target.name}: {changed}"})
    return out


def change_value(ruleset: Ruleset, target: Creature, key: str, how: str, amount: float | None) -> str | None:
    """A change line on a creature's value (as actions' changes: a counter within its min and max). Returns what it
    did ("HP 12 → 8"), or None."""
    from domain.actions import _changed

    attrs = {a.key: a for a in ruleset.def_for(target.resource).attributes}
    attr = attrs.get(key)
    if attr is None or attr.type not in rules.VALUE_TYPES:
        return None
    values = target.values
    value = values.get(key)
    thing_values = {key: value}
    from domain.actions import Thing

    thing = Thing(target.ref[0], target.ref[1], target.name, target.resource.type, thing_values, {key: attr.type})
    before = thing.get(key)
    line = {"variable": key, "op": how, "amount": "max" if amount is None else amount}
    after = _changed(line, thing, None, None)
    thing.set(key, after)
    if before == thing.get(key):
        return None
    new = thing.values[key]
    if isinstance(target.row, Resource):
        target.row.attributes = {**(target.row.attributes or {}), key: new}
        from services.resources import rebake

        rebake(ruleset, target.row)  # plan 100: what its build adds follows
    else:
        config = copy.deepcopy(target.row.config or {})
        config.setdefault("instance", {}).setdefault("values", {})[key] = new
        target.row.config = config
    return f"{attr.name} {rules._n(before)} → {rules._n(thing.get(key))}"


def remove(db: Session, member: SagaMember, ref: Any, applied_id: str, commit: bool = True) -> dict:
    """Take a condition off (its "ends" effects fire)."""
    require_admin(member)
    ruleset = ruleset_for(db, member.saga_id)
    target = creature(db, member.saga_id, ref)
    gone = next((a for a in target.applied if a.get("id") == applied_id), None)
    if gone is None:
        raise NotFound("That condition isn't on it")
    target.applied = [a for a in target.applied if a.get("id") != applied_id]
    lines = _fire_now(db, ruleset, target, gone, "off", defs_of(ruleset))
    if commit:
        db.commit()
    return {"condition": gone.get("name"), "from": target.name, "lines": lines}


def change(db: Session, member: SagaMember, ref: Any, applied_id: str, changes: dict) -> dict:
    """−/+ time, −/+ level (down to nothing: taken off), its note, hidden, parameters or source (the ⋯)."""
    require_admin(member)
    ruleset = ruleset_for(db, member.saga_id)
    target = creature(db, member.saga_id, ref)
    applied = target.applied
    index = next((i for i, a in enumerate(applied) if a.get("id") == applied_id), None)
    if index is None:
        raise NotFound("That condition isn't on it")
    a = applied[index]
    cond = defs_of(ruleset).get(a.get("key") or "")
    unknown = set(changes) - {"time", "level", "note", "hidden", "params", "source", "rounds"}
    if unknown:
        raise BadRequest(f"Unknown change '{sorted(unknown)[0]}'")
    new = rules.adjust(a, cond, time=int(changes.get("time") or 0), level=int(changes.get("level") or 0))
    if new is None:
        db.commit()
        return remove(db, member, ref, applied_id)
    if "note" in changes:
        new["note"] = str(changes["note"] or "")[:300]
    if "hidden" in changes:
        new["hidden"] = bool(changes["hidden"])
    if "params" in changes and isinstance(changes["params"], dict):
        new["params"] = {**new.get("params", {}), **{k: v for k, v in changes["params"].items() if k in new.get("params", {})}}
    if "source" in changes:
        new["source"] = source_of(db, member.saga_id, changes["source"])
        if (new["source"] or {}).get("ref") != (a.get("source") or {}).get("ref"):
            new.setdefault("time", rules.time_of(cond))["source_began"] = False  # its new source's next turn
    if "rounds" in changes:
        rounds = changes["rounds"]
        new.setdefault("time", rules.time_of(cond))["rounds"] = None if rounds is None else max(0, int(rounds))
    applied[index] = new
    target.applied = applied
    db.commit()
    return {"condition": new.get("name"), "on": target.name}


def to_template(db: Session, member: SagaMember, ref: Any, applied_id: str) -> dict:
    """An ad-hoc condition's "Add to the template": a new condition by its name; the applied one becomes it."""
    from domain import saga_template as tpl
    from services.saga_templates import _save, document

    require_admin(member)
    target = creature(db, member.saga_id, ref)
    a = next((x for x in target.applied if x.get("id") == applied_id), None)
    if a is None or a.get("key"):
        raise BadRequest("Only an ad-hoc condition goes to the template")
    from services.access import get_saga

    saga = get_saga(db, member.saga_id)
    doc = tpl.add_condition(document(saga), a.get("name") or "Condition")
    added = doc["conditions"][-1]
    added["unique"] = "none"
    _save(db, saga, doc)
    applied = target.applied
    for x in applied:
        if x.get("id") == applied_id:
            x["key"] = added["key"]
    target.applied = applied
    db.commit()
    return {"condition": added["name"], "key": added["key"]}


def creatures_seen(db: Session, member: SagaMember) -> list[dict]:
    """The live Stage's creatures this member sees (an action's "On whom?"; the DM: every one), by Set."""
    from services.access import get_saga

    saga = get_saga(db, member.saga_id)
    if saga.live_stage_id is None:
        return []
    viewer = viewer_for(db, member)
    ruleset = ruleset_for(db, member.saga_id)
    stage = db.get(Stage, saga.live_stage_id)
    out, seen = [], set()
    from set_types import SET_TYPES

    for stage_set in stage.sets if stage is not None else []:
        if stage_set.type != "actors_scene":
            continue
        for actor in stage_set.actors:
            if actor.resource is None or actor.resource.kind != "character":
                continue
            if not SET_TYPES["actors_scene"].in_live_take(stage_set, actor):  # plan 96: the takes being prepared: no
                continue
            if not viewer.is_admin and not (can_see_resource(viewer, ruleset, actor.resource) and _shown(actor)):
                continue
            ref = ref_of(actor)
            if tuple(ref) in seen:
                continue
            seen.add(tuple(ref))
            found = Creature(ref, actor if ref[0] == INSTANCE else actor.resource)
            out.append({"ref": ref, "name": found.name if viewer.is_admin else found.shown_name()})
    return out


def _shown(actor: StageActor) -> bool:
    """A card players see on a tab (shown: its visibility isn't empty)."""
    visibility = actor.visibility or {}
    return bool(visibility.get("groups") or visibility.get("members"))


def viewer_of(db: Session, member: SagaMember) -> Viewer:
    return viewer_for(db, member)


# -- the turn controls' cues and the review -------------------------------------------------------------------------

MAX_MOMENTS = 30


def _defeated_mode(ruleset: Ruleset, applied: list[dict]) -> str | None:
    """How a defeated creature's turn goes: "keeps_turn" (not skipped), "fires" (held for its conditions), or None."""
    defs = defs_of(ruleset)
    modes = {(defs.get(a.get("key") or "") or {}).get("defeated") for a in applied}
    return "keeps_turn" if "keeps_turn" in modes else "fires" if "fires" in modes else None


def turn_mode(ruleset: Ruleset, actor: StageActor) -> str | None:
    return _defeated_mode(ruleset, applied_of_actor(actor))


def _creature_of(actor: StageActor) -> Creature:
    ref = ref_of(actor)
    return Creature(ref, actor if ref[0] == INSTANCE else actor.resource)


def _label(cues: list[dict], names: dict) -> str:
    starts = [c for c in cues if c["cue"] == "turn_start"]
    rounds = [c.get("round") for c in cues if c["cue"] == "round_start" and c.get("round")]
    if any(c["cue"] == "fight_end" for c in cues):
        return "The fight ended"
    if starts:
        who = names.get(tuple(starts[-1]["who"]), "?")
        return f"{'Round ' + str(rounds[-1]) + ' · ' if rounds else ''}{who}'s turn"
    return f"Round {rounds[-1]}" if rounds else "Turns"


def fire_turn(db: Session, ruleset: Ruleset, saga_id: int, tab: dict, action: str, before: dict, after: dict,
              actors: list[StageActor], defeated: set[int]) -> tuple[dict | None, dict | None]:
    """A turn control's cues (Start, Next, End; Previous fires nothing, and a Next after it doesn't fire again what
    already fired): time passes on the cast's conditions, and their effects make a moment ({"id", "label", "lines"}),
    or None. Returns (the moment to review, or a moment of reminders only to tell at once)."""
    order = [a.id for a in actors]
    if action in ("previous", "prev"):
        return None, None
    if action == "next":
        mark = tab.get("cue_mark") or {}
        here = (after.get("round") or 0, order.index(after["actor_id"]) if after.get("actor_id") in order else -1)
        if mark and (here[0], here[1]) <= (mark.get("round", 0), mark.get("index", -1)):
            return None, None  # already fired (a Next after a Previous)
        tab["cue_mark"] = {"round": here[0], "index": here[1]}
    elif action == "start":
        tab["cue_mark"] = {"round": 1, "index": order.index(after["actor_id"]) if after.get("actor_id") in order else -1}
    else:
        tab["cue_mark"] = None
    by_actor = {a.id: a for a in actors}
    cues = rules.turn_cues(action, before, after, order)
    for cue in cues:
        if cue.get("who") is not None:
            actor = by_actor.get(cue["who"])
            cue["who"] = ref_of(actor) if actor is not None else None
    creatures: dict[tuple, Creature] = {}
    for actor in actors:
        c = _creature_of(actor)
        creatures.setdefault(tuple(c.ref), c)
    defeated_refs = {tuple(ref_of(by_actor[i])) for i in defeated if i in by_actor}
    cue_lines = _cue_actions(ruleset, action, cues, creatures, defeated_refs)
    if not cue_lines and not any(c.applied for c in creatures.values()):
        return None, None
    defs = defs_of(ruleset)
    names = {ref: c.name for ref, c in creatures.items()}
    inputs = [{"ref": list(ref), "name": c.name, "conditions": c.applied,
               "values": effective(ruleset, c.resource, c.values, c.applied)[0]} for ref, c in creatures.items()]
    lines, after_applied = rules.fire(cues, inputs, defs, roll=lambda formula, names_: rules.rolled(formula, names_),
                                      defeated=defeated_refs)
    for ref, c in creatures.items():  # the time that passed
        if after_applied.get(ref) != c.applied:
            c.applied = after_applied[ref]
    lines = _with_actions(db, ruleset, saga_id, cue_lines + lines, creatures)
    if not lines:
        return None, None
    moment = {"id": rules.secrets.token_hex(5), "label": _label(cues, names), "lines": lines}
    if all(line["kind"] == "reminder" for line in lines):
        return None, moment  # only reminders: told at once
    return moment, None


def _cue_actions(ruleset: Ruleset, control: str, cues: list[dict], creatures: dict, defeated: set) -> list[dict]:
    """Plan 101: the actions the turn controls propose (an action's `cues`): on the creature whose turn starts or
    ends, or on every creature of the cast (the fight's start and end, a round's start), those of its type and
    archetypes; defeated creatures are left alone. Lines for the review, as a condition's action effects."""
    from domain import actions as action_rules

    following = [a for a in ruleset.actions if a.get("cues")]
    if not following:
        return []
    moments = ([{"cue": "fight_start"}] if control == "start" else []) + cues
    out = []
    for cue in moments:
        if cue["cue"] not in action_rules.CUES:
            continue
        who = tuple(cue["who"]) if cue.get("who") else None
        for ref, found in creatures.items():
            if ref in defeated or (cue["cue"] in ("turn_start", "turn_end") and ref != who):
                continue
            has = {(p or {}).get("key"): (p or {}).get("level") or 1 for p in found.resource.archetypes or []}
            for action in following:
                if cue["cue"] in action["cues"] and action_rules.applies(action, "character", found.resource.type, has):
                    out.append({"kind": "action", "ref": list(ref), "bearer": list(ref), "id": None, "action": action["key"],
                                "condition": action["name"], "name": found.name, "cue": cue["cue"], "hidden": False,
                                "dm_only": action.get("notify") == "dm", "ticked": True})
    return out


def _with_actions(db: Session, ruleset: Ruleset, saga_id: int, lines: list[dict], creatures: dict) -> list[dict]:
    """Effects that run an action: its changes as change lines (worked out now, on a copy: nothing is saved)."""
    from domain import actions as action_rules
    from services.actions import _World

    out = []
    for line in lines:
        if line["kind"] != "action":
            out.append(line)
            continue
        world = _World(db, saga_id)
        creature = creatures.get(tuple(line["ref"]))
        if creature is None:
            continue
        thing = world.instance(creature.row) if isinstance(creature.row, StageActor) else world.resource(creature.row)
        log: list[dict] = []
        try:
            action_rules.run({a["key"]: a for a in ruleset.actions}, line["action"], thing, world, log=log)
        except action_rules.ActionError as exc:
            out.append({**line, "kind": "reminder", "text": f"{line['action']}: {exc}"})
            continue
        action_name = next((a["name"] for a in ruleset.actions if a["key"] == line["action"]), line["action"])
        for change in action_rules.changed(world.things.values()):
            delta = change.after - change.before
            if not delta:
                continue
            ref = ["instance", change.thing.id] if change.thing.kind == "instance" else ["character", change.thing.id]
            out.append({**line, "kind": "change", "ref": ref, "target_name": change.thing.name, "variable": change.key,
                        "how": "add" if delta > 0 else "remove", "amount": rules._n(abs(delta)), "rolled": abs(delta),
                        "rolls": [r for e in log for r in e["rolls"]], "formula": action_name, "ticked": True, "half": False})
    return out


def _amount(line: dict) -> float | None:
    if line.get("amount") == "max":
        return None
    try:
        value = float(line.get("amount"))
    except (TypeError, ValueError):
        value = float(line.get("rolled") or 0)
    return math_floor(value / 2) if line.get("half") else value


def math_floor(v: float) -> float:
    import math

    return float(math.floor(v))


def confirm(db: Session, ruleset: Ruleset, member: SagaMember, saga_id: int, moment: dict) -> list[dict]:
    """A moment's ticked lines applied as one change (ends taken off, asks answered "Ends" too; its dice thrown on the
    live dice roller). Returns what applied (for the notices)."""
    from services.actions import _World, _roll_on_stage

    defs = defs_of(ruleset)
    done: list[dict] = []
    log: list[dict] = []
    world = _World(db, saga_id)
    for line in moment.get("lines", []):
        kind = line["kind"]
        try:
            target = creature(db, saga_id, line["ref"])
        except (NotFound, BadRequest):
            continue  # gone since
        shown = not line.get("hidden") and not line.get("dm_only")
        if kind == "reminder":  # told with what applied (players: their characters')
            done.append({"ref": line["ref"], "text": f"{line.get('condition')} · {target.name}: {line['text']}", "shown": shown})
        elif kind == "change" and line.get("ticked"):
            amount = _amount(line)
            text = change_value(ruleset, target, line["variable"], line["how"], amount)
            if text:
                done.append({"ref": line["ref"], "text": f"{target.name}: {text} · {line.get('condition')}", "shown": shown})
                if line.get("rolls") and amount is not None:
                    thing = world.instance(target.row) if isinstance(target.row, StageActor) else world.resource(target.row)
                    if shown:
                        log.append({"ref": thing.ref, "thing": thing.name, "formula": line.get("formula") or "", "rolls": line["rolls"],
                                    "value": amount})
        elif (kind == "end" and line.get("ticked")) or (kind == "ask" and line.get("choice") == "ends"):
            gone = next((a for a in target.applied if a.get("id") == line["id"]), None)
            if gone is not None:
                target.applied = [a for a in target.applied if a.get("id") != line["id"]]
                done.append({"ref": line["ref"], "text": f"{line.get('condition')} ends on {target.name}",
                             "shown": rules.visible(gone, defs.get(gone.get("key") or ""), False)})
                done += [{"ref": line["ref"], "text": x["text"], "shown": True} for x in _fire_now(db, ruleset, target, gone, "off", defs)]
    if log:
        _roll_on_stage(db, member, world, {"name": moment.get("label") or "Conditions"}, log, setting="conditions_dice")
    return done


def notices(db: Session, saga_id: int, label: str, lines: list[dict]) -> dict[int, dict]:
    """What each member is told (an action notice: "by Conditions"): the DM every line; players the lines on the
    creatures they see, of conditions they may see."""
    from models import SagaMember as Member
    from services.access import viewer_for as viewer_of_member

    if not lines:
        return {}
    ruleset = ruleset_for(db, saga_id)
    out: dict[int, dict] = {}
    for m in db.scalars(select(Member).where(Member.saga_id == saga_id)).all():
        viewer = viewer_of_member(db, m)
        texts = []
        for line in lines:
            if viewer.is_admin:
                texts.append(line["text"])
                continue
            if line.get("hidden") or line.get("dm_only") or not line.get("shown", True):
                continue
            try:
                found = creature(db, saga_id, line["ref"])
            except (NotFound, BadRequest):
                continue
            if can_see_resource(viewer, ruleset, found.resource):
                texts.append(line["text"])
        if texts:
            out[m.id] = {"type": "action_notice", "by": "Conditions", "action": label, "on": None, "changes": [], "rolls": [],
                         "lines": texts}
    return out


def reminder_lines(lines: list[dict]) -> list[dict]:
    """Reminders as notice lines ("Burning · Goblin 2: DC 12 to put it out")."""
    return [{"ref": l["ref"], "text": f"{l.get('condition')} · {l.get('name')}: {l['text']}", "hidden": l.get("hidden"),
             "dm_only": l.get("dm_only")} for l in lines if l["kind"] == "reminder"]
