"""Actions: the Saga template's rules that spend some values and change others, on characters, items or groups (a
short rest spends a hit die and adds HP; a party's long rest runs every member's). Pure rules: parsing and checking
the template's actions, and running one on a world the service provides (services/actions.py).
See docs/implementation/30-actions-and-calculated-variables.md and 37-display-and-action-upgrades.md.

An action (template `actions`):
    {"key", "name", "description", "on": character|item|group, "types": [type keys] (empty: all), "who": owner|group|players|admins,
     "notify": user|dm|all (plan 34: who is told it ran; the DM always is; "dm": a player who runs it isn't told the result),
     "costs": [{"source", "variable", "amount", "consume", "required"}],
     "changes": [{"target", "variable", "op": add|remove|set, "amount"}],
     "triggers": [{"target", "action", "skip_costs", "skip_changes", "skip_triggers"}],
     plan 101: "archetypes": [archetype keys] (on characters: only those that have one of them; empty: all), "min_level"
     (one of them at this level or more),
     "activation": how it's used in play ("Action", "Bonus Action", "Reaction": a label, nothing is enforced),
     "cues": [fight_start|round_start|turn_start|turn_end|fight_end] (the turn controls propose it then, for the DM's
     review), "listed": false (not offered as a button: it only runs from a cue or another action),
     plan 139: "kind": spell|ability|common|system (what it is like: how a Stage shows it being run; none: common),
     plan 146: "after": [action keys] (it also runs whenever one of them does, on the same thing: what comes back on a
     rest says so itself, and the rest knows nothing of it)}
An amount is fixed (a number), "max" (a change that adds to or sets a counter: to its maximum) or
{"formula": "level d20 + int"} (plan 33: the variables of the thing the line is on, dice rolled when the action runs;
never below 0). A change adds (a counter never passes its maximum), removes (never below 0) or sets the value.
Before plan 37 changes were "gains" (each one adds) and triggers "skip_gains": both are still read (`upgrade`).
"""
from __future__ import annotations

import copy
import random
import re

_ICON = re.compile(r"^[a-z0-9_]{1,40}$")  # a shape's key
_HEX = re.compile(r"^#[0-9a-fA-F]{6}$")
from dataclasses import dataclass, field
from typing import Any, Callable, Iterable, Protocol

from domain import calculated

ON = ("character", "item", "group")
WHO = ("owner", "group", "players", "admins")
NOTIFY = ("user", "dm", "all")  # who is told an action ran: who ran it (and the DM), only the DM, everyone
# Where values come from or go, by what the action is on
PLACES = {
    "character": ("self", "group"),
    "item": ("self", "character", "group"),
    "group": ("self", "group_characters"),
}
# Plan 76: Conditions lines: what they do, and on whom (by what the action is on; "picked": creatures the runner picks)
COND_DOES = ("apply", "remove", "level_up", "level_down")
COND_TARGETS = {"character": ("self", "party", "picked"), "item": ("character", "party", "picked"),
                "group": ("group_characters", "picked")}
# The kind of thing a place is, from what the action is on
PLACE_KIND = {"self": None, "character": "character", "group": "group", "group_characters": "character"}
OPS = ("add", "remove", "set")  # what a change does to its value
MAX_ACTIONS, MAX_LINES, MAX_DEPTH = 600, 12, 8
# Plan 101: when the turn controls propose an action (the Actors Scene's Start, Next, End)
CUES = ("fight_start", "round_start", "turn_start", "turn_end", "fight_end")
VALUE_TYPES = ("number", "counter")
# Plan 139: what an action is like (spell-like, ability-like, common: a rest; system: bookkeeping)
KINDS = ("spell", "ability", "common", "system")
DEFAULT_KIND = "common"


class ActionError(ValueError):
    pass


def upgrade(action: Any) -> Any:
    """An action written before plan 37, as it's written now: its gains are changes that add; a trigger's
    skip_gains is skip_changes. Anything else (and a current action) comes back as it is."""
    if not isinstance(action, dict):
        return action
    out = dict(action)
    if "gains" in out:
        gains = out.pop("gains")
        if "changes" not in out:
            out["changes"] = [{**g, "op": "add"} if isinstance(g, dict) else g for g in gains or []]
    if isinstance(out.get("triggers"), list):
        out["triggers"] = [
            ({**{k: v for k, v in t.items() if k != "skip_gains"}, "skip_changes": t.get("skip_changes", t["skip_gains"])}
             if isinstance(t, dict) and "skip_gains" in t else t) for t in out["triggers"]]
    return out


def place_kind(on: str, place: str) -> str:
    return on if place == "self" else PLACE_KIND[place]


def _slug(name: str, taken: set[str]) -> str:
    base = re.sub(r"[^a-z0-9]+", "_", name.lower()).strip("_")[:40] or "action"
    key, n = base, 2
    while key in taken:
        key, n = f"{base}_{n}", n + 1
    return key


def _amount(value: Any, label: str, allow_max: bool, variables: dict[str, str] | None = None) -> float | str | dict:
    """A line's amount: a number, "max", or a formula (its variables: numbers and counters of `variables`)."""
    if allow_max and value == "max":
        return "max"
    if isinstance(value, dict) and "formula" in value:
        formula = str(value.get("formula") or "").strip()
        try:
            names = calculated.names_in(formula, dice=True)
        except calculated.CalcError as exc:
            raise ActionError(f"{label}: {exc}") from None
        for name in names:
            if (variables or {}).get(name) not in VALUE_TYPES:
                raise ActionError(f"{label}: '{name}' isn't a number or counter here")
        return {"formula": formula}
    if isinstance(value, bool) or not isinstance(value, (int, float)) or value < 0 or value > 100000:
        raise ActionError(f"{label}: a number from 0{' (or max)' if allow_max else ''}, or a formula")
    return value


def clean_actions(raw: Any, variables: Callable[[str], dict[str, str]], types: Callable[[str], set[str]],
                  archetypes: set[str] | None = None) -> list[dict]:
    """The template's actions, checked: what they're on, who runs them, their variables (numbers and counters of the
    right kind: `variables(kind)` gives {key: type}), the actions they trigger (on the right kind)."""
    if raw is None:
        return []
    if not isinstance(raw, list) or len(raw) > MAX_ACTIONS:
        raise ActionError(f"actions: a list of at most {MAX_ACTIONS}")
    out: list[dict] = []
    keys: set[str] = set()
    for item in raw:
        if not isinstance(item, dict):
            raise ActionError("An action is an object")
        item = upgrade(item)
        name = str(item.get("name") or "").strip()[:60]
        if not name:
            raise ActionError("An action needs a name")
        key = str(item.get("key") or _slug(name, keys))[:60]
        if key in keys:
            raise ActionError(f"Two actions are '{key}'")
        keys.add(key)
        on = item.get("on")
        if on not in ON:
            raise ActionError(f"{name}: on one of {list(ON)}")
        who = item.get("who", "owner")
        if who not in WHO:
            raise ActionError(f"{name}: who is one of {list(WHO)}")
        notify = item.get("notify", "user")
        if notify not in NOTIFY:
            raise ActionError(f"{name}: notify is one of {list(NOTIFY)}")
        only = [str(t) for t in item.get("types") or []]
        if on == "group" and only:
            raise ActionError(f"{name}: groups have no types")
        if not set(only) <= types(on):
            raise ActionError(f"{name}: unknown type in {only}")

        # Plan 101: the archetypes it comes with, how it's used, the cues that propose it, whether it's a button
        having = [str(k) for k in item.get("archetypes") or []]
        if having and on != "character":
            raise ActionError(f"{name}: only characters have archetypes")
        if not set(having) <= (archetypes or set()):
            raise ActionError(f"{name}: unknown archetype in {having}")
        cues = [c for c in CUES if c in (item.get("cues") or [])]
        if len(cues) != len(set(item.get("cues") or [])):
            raise ActionError(f"{name}: a cue is one of {list(CUES)}")
        if cues and on != "character":
            raise ActionError(f"{name}: only actions on characters follow the turns")
        try:
            min_level = int(item.get("min_level") or 1)
        except (TypeError, ValueError):
            min_level = 0
        if not 1 <= min_level <= 30 or (min_level > 1 and not having):
            raise ActionError(f"{name}: a level from 1 to 30, of one of its archetypes")
        extras = {"archetypes": having, "min_level": min_level, "activation": str(item.get("activation") or "").strip()[:30], "cues": cues,
                  "listed": bool(item.get("listed", True))}
        # Plan 149: its icon (a shape of the library, frontend saga/conditions/shapes.ts) and the icon's colour
        icon = item.get("icon") or None
        if icon is not None:
            if not isinstance(icon, str) or not _ICON.match(icon):
                raise ActionError(f"{name}: its icon is a shape of the library")
            extras["icon"] = icon
            tint = item.get("icon_color")
            if isinstance(tint, str) and _HEX.match(tint):
                extras["icon_color"] = tint.lower()
            elif tint:
                raise ActionError(f"{name}: its icon's colour is #rrggbb")
        kind = item.get("kind", DEFAULT_KIND)
        if kind not in KINDS:
            raise ActionError(f"{name}: a kind is one of {list(KINDS)}")
        if kind != DEFAULT_KIND:
            extras["kind"] = kind
        # Plan 146: the actions it runs after
        after = item.get("after") or []
        if not isinstance(after, list) or len(after) > MAX_LINES or any(not isinstance(k, str) or not k for k in after):
            raise ActionError(f"{name}: after: at most {MAX_LINES} actions")
        if key in after:
            raise ActionError(f"{name}: it can't run after itself")
        if after:
            extras["after"] = list(dict.fromkeys(after))
        # Plan 122: what it is a way to use (a spell slot: a spell), and the level it uses it at
        uses = item.get("uses")
        if uses is not None:
            level = uses.get("level", 0) if isinstance(uses, dict) else None
            by_value = isinstance(level, dict) and isinstance(level.get("variable"), str) and level["variable"]
            if on != "character" or not isinstance(uses.get("category"), str) or not uses["category"] or not (
                    by_value or (isinstance(level, int) and not isinstance(level, bool) and 0 <= level <= 30)):
                raise ActionError(f"{name}: uses: a character's, of an archetype category, at a level (0 to 30, or a variable)")
            extras["uses"] = {"category": uses["category"][:60], "level": {"variable": level["variable"][:80]} if by_value else level}

        def line(raw_line: Any, kind: str) -> dict:
            if not isinstance(raw_line, dict):
                raise ActionError(f"{name}: each {kind} is an object")
            place = raw_line.get("source" if kind == "cost" else "target", "self")
            if place not in PLACES[on]:
                raise ActionError(f"{name}: a {kind} is on one of {list(PLACES[on])}")
            out_line: dict[str, Any] = {("source" if kind == "cost" else "target"): place}
            if kind != "trigger":
                variable = str(raw_line.get("variable") or "")
                there = variables(place_kind(on, place))
                found = there.get(variable)
                if found not in VALUE_TYPES:
                    raise ActionError(f"{name}: '{variable}' isn't a number or counter of {place_kind(on, place)}s")
                out_line["variable"] = variable
                if kind == "change":
                    op = raw_line.get("op", "add")
                    if op not in OPS:
                        raise ActionError(f"{name}: a change is one of {list(OPS)}")
                    out_line["op"] = op
                # "max" (to the counter's maximum): adding to or setting a counter
                can_max = kind == "change" and found == "counter" and out_line.get("op") != "remove"
                out_line["amount"] = _amount(raw_line.get("amount", 1), f"{name}: amount", can_max, there)
                if kind == "cost":
                    out_line["consume"] = bool(raw_line.get("consume", True))
                    out_line["required"] = bool(raw_line.get("required", True))
            else:
                out_line["action"] = str(raw_line.get("action") or "")
                for flag in ("skip_costs", "skip_changes", "skip_triggers"):
                    out_line[flag] = bool(raw_line.get(flag, False))
            return out_line

        lines = {}
        for part, kind in (("costs", "cost"), ("changes", "change"), ("triggers", "trigger")):
            values = item.get(part) or []
            if not isinstance(values, list) or len(values) > MAX_LINES:
                raise ActionError(f"{name}: {part}: a list of at most {MAX_LINES}")
            lines[part] = [line(v, kind) for v in values]
        # Plan 76: conditions applied, removed, a level more or less (the condition checked with the template's)
        raw_conditions = item.get("conditions") or []
        if not isinstance(raw_conditions, list) or len(raw_conditions) > MAX_LINES:
            raise ActionError(f"{name}: conditions: a list of at most {MAX_LINES}")
        lines["conditions"] = []
        for c in raw_conditions:
            if not isinstance(c, dict) or not str(c.get("condition") or ""):
                raise ActionError(f"{name}: a conditions line names its condition")
            does = c.get("do", "apply")
            if does not in COND_DOES:
                raise ActionError(f"{name}: a conditions line is one of {list(COND_DOES)}")
            target = c.get("target", COND_TARGETS[on][0])
            if target not in COND_TARGETS[on]:
                raise ActionError(f"{name}: a conditions line goes on one of {list(COND_TARGETS[on])}")
            cond_line: dict[str, Any] = {"do": does, "condition": str(c["condition"])[:60], "target": target}
            if does == "apply":
                level = c.get("level", 1)
                rounds = c.get("rounds")
                if isinstance(level, bool) or not isinstance(level, int) or not 1 <= level <= 10:
                    raise ActionError(f"{name}: a condition's level is 1 to 10")
                if rounds is not None and (isinstance(rounds, bool) or not isinstance(rounds, int) or not 1 <= rounds <= 1000):
                    raise ActionError(f"{name}: a condition's time is 1 to 1000 rounds")
                params = c.get("params") or {}
                cond_line |= {"level": level, "rounds": rounds, "params": params if isinstance(params, dict) else {}}
            lines["conditions"].append(cond_line)
        out.append({"key": key, "name": name, "description": str(item.get("description") or "").strip()[:500], "on": on,
                    "types": only, "who": who, "notify": notify, **extras, **lines})
    # Triggers: an action on the target's kind
    by_key = {a["key"]: a for a in out}
    for action in out:
        for trigger in action["triggers"]:
            target = by_key.get(trigger["action"])
            if target is None:
                raise ActionError(f"{action['name']}: it triggers an unknown action '{trigger['action']}'")
            if target["on"] != place_kind(action["on"], trigger["target"]):
                raise ActionError(f"{action['name']}: '{target['name']}' isn't on {place_kind(action['on'], trigger['target'])}s")
        for followed in action.get("after", ()):
            target = by_key.get(followed)
            if target is None:
                raise ActionError(f"{action['name']}: it runs after an unknown action '{followed}'")
            if target["on"] != action["on"]:
                raise ActionError(f"{action['name']}: '{target['name']}' isn't on {action['on']}s")
    return out


def followers(actions: Iterable[Any], key: str) -> list[dict]:
    """The actions that run after this one (plan 146), in the template's order."""
    return [a for a in actions if isinstance(a, dict) and key in (a.get("after") or ())]


def runs_next(actions: Iterable[Any]) -> dict[str, list[str]]:
    """What each action makes run: the actions it triggers, then the ones that run after it. Reads a template's
    actions as they are written (unchecked ones too)."""
    rows = [a for a in actions if isinstance(a, dict) and isinstance(a.get("key"), str)]
    out: dict[str, list[str]] = {a["key"]: [] for a in rows}
    for a in rows:
        for t in a.get("triggers") or []:
            if isinstance(t, dict) and t.get("action") in out and t["action"] not in out[a["key"]]:
                out[a["key"]].append(t["action"])
    for a in rows:
        for followed in a.get("after") or []:
            if followed in out and a["key"] not in out[followed]:
                out[followed].append(a["key"])
    return out


def loop_through(actions: Iterable[Any], key: str) -> list[str] | None:
    """A loop this action is part of: the keys from it back to it (None: none). Running stops a loop by itself, but
    an action that ends up running itself is a mistake in the template: editing refuses it."""
    nexts = runs_next(actions)
    seen: set[str] = set()
    stack: list[tuple[str, list[str]]] = [(key, [key])]
    while stack:
        at, path = stack.pop()
        for other in nexts.get(at, ()):
            if other == key:
                return [*path, key]
            if other not in seen:
                seen.add(other)
                stack.append((other, [*path, other]))
    return None


def new_action(actions: list[dict], name: str, on: str) -> dict:
    return {"key": _slug(name or "Action", {a["key"] for a in actions}), "name": (name or "Action").strip()[:60] or "Action",
            "description": "", "on": on, "types": [], "who": "owner", "notify": "user", "archetypes": [], "min_level": 1,
            "activation": "", "cues": [], "listed": True, "costs": [], "changes": [], "triggers": []}


# -- running ------------------------------------------------------------------


@dataclass
class Thing:
    """A character, item or group being changed: its values (a working copy) and, per variable, its type."""
    kind: str
    id: int
    name: str
    type: str | None
    values: dict
    types: dict[str, str]
    before: dict = field(default_factory=dict)
    has: Any = frozenset()  # a character's archetypes' levels by key (plan 101: the actions that come with them)

    def __post_init__(self) -> None:
        self.before = copy.deepcopy(self.values)

    @property
    def ref(self) -> tuple[str, int]:
        return (self.kind, self.id)

    def get(self, key: str) -> float | None:
        kind = self.types.get(key)
        value = self.values.get(key)
        if kind == "counter":
            return float((value or {}).get("current", 0)) if isinstance(value, dict) or value is None else None
        if kind == "number":
            return float(value) if isinstance(value, (int, float)) and not isinstance(value, bool) else 0.0
        return None

    def cap(self, key: str) -> float | None:
        value = self.values.get(key)
        return float((value or {}).get("max", 0)) if self.types.get(key) == "counter" and isinstance(value, dict) else None

    def floor(self, key: str) -> float:
        """How low a value goes: a counter's min (0 unless set); a number, 0."""
        value = self.values.get(key)
        return float((value or {}).get("min") or 0) if self.types.get(key) == "counter" and isinstance(value, dict) else 0.0

    def set(self, key: str, number: float) -> None:
        number = int(number) if float(number).is_integer() else round(number, 4)
        if self.types.get(key) == "counter":
            value = dict(self.values.get(key) or {"current": 0, "max": 0})
            value["current"] = number
            self.values[key] = value
        else:
            self.values[key] = number


class World(Protocol):
    def related(self, thing: Thing, place: str) -> Iterable[Thing]: ...


@dataclass
class Change:
    thing: Thing
    key: str
    before: float
    after: float


_rng = random.SystemRandom()


def amount_of(amount: float | str | dict, thing: Thing, log: list | None = None, rng: random.Random | None = None) -> float:
    """A line's amount on a thing: its number, or its formula worked out from the thing's values (dice rolled, each
    roll noted in `log`); never below 0. ("max" is the caller's.)"""
    if not isinstance(amount, dict):
        return float(amount)
    rolls: list[dict] = []

    def roll(count: int, sides: int) -> int:
        results = [(rng or _rng).randint(1, sides) for _ in range(count)]
        rolls.append({"count": count, "sides": sides, "results": results})
        return sum(results)

    reads = thing.modify(thing.values) if getattr(thing, "modify", None) else thing.values  # plan 76: effective values
    value = calculated.evaluate(amount["formula"], reads, roll)
    value = max(0.0, float(value or 0))
    if log is not None:
        log.append({"ref": thing.ref, "thing": thing.name, "formula": amount["formula"], "rolls": rolls, "value": calculated.tidy(value)})
    return value


def run(actions: dict[str, dict], key: str, thing: Thing, world: World, *, skip_costs: bool = False, skip_changes: bool = False,
        skip_triggers: bool = False, depth: int = 0, chain: frozenset = frozenset(), log: list | None = None,
        rng: random.Random | None = None, ran: list | None = None, parent: Thing | None = None) -> None:
    """Run an action on a thing, its triggers and what runs after it too (all on working copies: the caller saves them, or nothing on an
    error). A loop (the same action on the same thing again) stops; at most MAX_DEPTH deep. Formulas' rolls go to
    `log`; each action run goes to `ran`, as (its key, the thing, the thing whose action triggered it)."""
    action = actions.get(key)
    if action is None:
        raise ActionError(f"Unknown action '{key}'")
    if depth > MAX_DEPTH or (key, thing.ref) in chain:
        return
    chain = chain | {(key, thing.ref)}
    if ran is not None:
        ran.append((key, thing, parent))
    if not skip_costs:
        for cost in action["costs"]:
            for other in world.related(thing, cost["source"]):
                have = other.get(cost["variable"])
                amount = amount_of(cost["amount"], other, log, rng)
                if have is None:
                    if cost["required"]:
                        raise ActionError(f"{other.name} has no {cost['variable']}")
                    continue
                if cost["required"] and have < amount:
                    raise ActionError(f"{action['name']}: {other.name} hasn't enough {cost['variable']} ({_n(have)} of {_n(amount)})")
                if cost["consume"]:
                    other.set(cost["variable"], max(other.floor(cost["variable"]), have - amount))
    if not skip_changes:
        for line in action["changes"]:
            for other in world.related(thing, line["target"]):
                if other.get(line["variable"]) is not None:  # things without it are left alone
                    other.set(line["variable"], _changed(line, other, log, rng))
    if not skip_triggers:
        for trigger in action["triggers"]:
            for other in world.related(thing, trigger["target"]):
                if not fits(actions.get(trigger["action"]), other):
                    continue  # plan 101: an action of a type or archetype it isn't (a rest's own part for a class)
                run(actions, trigger["action"], other, world, skip_costs=trigger["skip_costs"], skip_changes=trigger["skip_changes"],
                    skip_triggers=trigger["skip_triggers"], depth=depth + 1, chain=chain, log=log, rng=rng, ran=ran, parent=thing)
        for follower in followers(actions.values(), key):  # plan 146: what says it runs after this one
            if fits(follower, thing):
                run(actions, follower["key"], thing, world, depth=depth + 1, chain=chain, log=log, rng=rng, ran=ran, parent=thing)


def _changed(line: dict, thing: Thing, log: list | None, rng: random.Random | None) -> float:
    """A value after a change: added (a counter never passes its maximum; "max" fills it, never lowering it), removed
    (never below 0) or set (a counter: at most its maximum; "max": to it)."""
    have = thing.get(line["variable"]) or 0.0
    top = thing.cap(line["variable"])
    op = line.get("op", "add")
    if line["amount"] == "max":
        target = top if top is not None else have
        return max(have, target) if op == "add" else target
    amount = amount_of(line["amount"], thing, log, rng)
    if op == "remove":
        return max(thing.floor(line["variable"]), have - amount)
    after = have + amount if op == "add" else amount
    after = max(thing.floor(line["variable"]), after) if op == "set" else after
    return min(top, after) if top is not None else after


def changed(things: Iterable[Thing]) -> list[Change]:
    out = []
    for thing in things:
        for key in thing.types:
            if thing.types[key] not in VALUE_TYPES:
                continue
            before = Thing.get(Thing(thing.kind, thing.id, thing.name, thing.type, thing.before, thing.types), key)
            after = thing.get(key)
            if before is not None and after is not None and before != after:
                out.append(Change(thing, key, before, after))
    return out


def _n(value: float) -> str:
    return str(int(value)) if float(value).is_integer() else str(round(value, 2))


def applies(action: dict, kind: str, type_key: str | None, has: Iterable[str] | None = None) -> bool:
    """Is this action one of a thing's? Its kind, its type, and (plan 101) one of the archetypes it comes with."""
    if action["on"] != kind or (action["types"] and type_key not in action["types"]):
        return False
    return _comes_with(action, has)


def _comes_with(action: dict, has: Any) -> bool:
    """Does a character have one of the archetypes an action comes with, at the level it asks? `has`: its archetypes'
    levels by key (or only their keys: level 1)."""
    if not action.get("archetypes"):
        return True
    levels = has if isinstance(has, dict) else {key: 1 for key in has or ()}
    return any(levels.get(key, 0) >= action.get("min_level", 1) for key in action["archetypes"])


def fits(action: dict | None, thing: Thing) -> bool:
    """A triggered action's type and archetypes against the thing it would run on (an unknown action: the caller's)."""
    if action is None:
        return True
    if action["types"] and thing.type not in action["types"]:
        return False
    return _comes_with(action, thing.has)
