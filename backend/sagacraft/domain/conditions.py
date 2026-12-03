"""Conditions (plan 76), pure: the Saga template's conditions, the ones applied on creatures, the values they modify,
and what the turn controls' cues make them do. The app proposes, the DM confirms: nothing here decides a rule; it
keeps the clock and the arithmetic.

- **A condition** (the template's): name, icon (a letter or a shape of the library, plan 91), two colours (its
  background; its details: the shape and the border), description, who sees it, unique (not, per character, per
  source, globally), levels, parameters, what happens on a defeated bearer; its **modifiers** (while on), **effects**
  (on a cue: a reminder, a change, an action run) and **ends** (N rounds, N of the bearer's turns, the source's next
  turn, ask at a cue, the fight's end).
- **An applied condition** (on a creature): the condition (or an ad-hoc name), its source, level, parameters, time
  left, a note, hidden.
- **Effective values**: the base, then every active modifier in layers (adds, multiplies, at least / at most, sets),
  rounded once at the end.
- **Cues** (a turn's start or end, a round's, the fight's) and the **moment** they make: lines for the DM's review
  (reminders, changes with their dice rolled, ends, asks, action runs) and the time that passes.
"""
from __future__ import annotations

import copy
import math
import random
import re
import secrets
from typing import Any, Callable

from domain import calculated

UNIQUE = ("none", "character", "source", "global")
DEFEATED = ("paused", "fires", "keeps_turn")
MOD_OPS = ("add", "multiply", "at_least", "at_most", "set")
CUES = ("on", "turn_start", "turn_end", "source_turn_start", "source_turn_end", "round_start", "round_end", "off")
ASK_CUES = CUES[1:7]
DOES = ("reminder", "change", "action")
HOWS = ("add", "remove", "set")
TARGETS = ("bearer", "source")
END_KINDS = ("rounds", "turns", "source_turn", "ask", "fight_end")
ROUNDING = ("down", "nearest", "up")
VALUE_TYPES = ("number", "counter")
MAX_CONDITIONS = 200
MAX_LINES = 12
MAX_PARAMS = 6
MAX_LEVELS = 10
_HEX = re.compile(r"^#[0-9a-fA-F]{6}$")
DEFAULT_COLOR = "#9b7bd8"
ICON_KINDS = ("letter", "shape")
# A shape of the library (frontend/src/saga/conditions/shapes.ts: one the browser doesn't know draws the letter)
_SHAPE = re.compile(r"^[a-z0-9_]{1,40}$")
_DARK = "#120f16"


def background_of(color: str) -> str:
    """The background a condition had before it had its own (plan 91): its colour, dark (26% over #120f16)."""
    c, d = int(color[1:], 16), int(_DARK[1:], 16)
    mix = [round(((c >> s) & 255) * 0.26 + ((d >> s) & 255) * 0.74) for s in (16, 8, 0)]
    return "#{:02x}{:02x}{:02x}".format(*mix)


class ConditionError(ValueError):
    pass


def _slug(name: str, taken: set[str]) -> str:
    base = re.sub(r"[^a-z0-9]+", "_", name.lower()).strip("_")[:40] or "condition"
    key, n = base, 2
    while key in taken:
        key, n = f"{base}_{n}", n + 1
    return key


def _int(value: Any, low: int, high: int, label: str, default: int | None = None) -> int:
    if value is None and default is not None:
        return default
    if isinstance(value, bool) or not isinstance(value, (int, float)) or int(value) != value or not low <= value <= high:
        raise ConditionError(f"{label}: a whole number from {low} to {high}")
    return int(value)


def _amount(value: Any, label: str, names: set[str], dice: bool, allow_max: bool = False) -> Any:
    """A number, "max" (changes on counters), or a formula of `names` (and dice where allowed)."""
    if allow_max and value == "max":
        return "max"
    if isinstance(value, dict) and "formula" in value:
        formula = str(value.get("formula") or "").strip()
        try:
            used = calculated.names_in(formula, dice=dice)
        except calculated.CalcError as exc:
            raise ConditionError(f"{label}: {exc}") from None
        unknown = sorted(used - names)
        if unknown:
            raise ConditionError(f"{label}: '{unknown[0]}' isn't known here")
        return {"formula": formula}
    if isinstance(value, bool) or not isinstance(value, (int, float)) or abs(value) > 100000:
        raise ConditionError(f"{label}: a number{' (or max)' if allow_max else ''}, or a formula")
    return value


def new_condition(conditions: list[dict], name: str) -> dict:
    """A new condition (Template › Conditions' ＋): a reminder that stays until taken off."""
    name = name.strip()[:60] or "New condition"
    return {"key": _slug(name, {c["key"] for c in conditions}), "name": name, "icon": name[:1].upper(), "icon_kind": "letter",
            "shape": None, "color": DEFAULT_COLOR, "background": background_of(DEFAULT_COLOR), "description": "", "who": "players", "unique": "character", "levels": 1, "params": [], "defeated": "paused",
            "modifiers": [], "effects": [], "ends": []}


def clean_conditions(raw: Any, variables: dict[str, str], actions: dict[str, str]) -> list[dict]:
    """The template's conditions, checked: their variables (characters' numbers and counters: `variables` {key: type}),
    the actions their effects run (`actions` {key: on}: on characters), formulas' names (their level, parameters, and
    for changes the target's values)."""
    if raw is None:
        return []
    if not isinstance(raw, list) or len(raw) > MAX_CONDITIONS:
        raise ConditionError(f"conditions: a list of at most {MAX_CONDITIONS}")
    out: list[dict] = []
    keys: set[str] = set()
    numbers = {k for k, t in variables.items() if t in VALUE_TYPES}
    for item in raw:
        if not isinstance(item, dict):
            raise ConditionError("A condition is an object")
        name = str(item.get("name") or "").strip()[:60]
        if not name:
            raise ConditionError("A condition needs a name")
        key = str(item.get("key") or _slug(name, keys))[:60]
        if key in keys:
            raise ConditionError(f"Two conditions are '{key}'")
        keys.add(key)
        color = str(item.get("color") or DEFAULT_COLOR)
        if not _HEX.match(color):
            raise ConditionError(f"{name}: its colour is #rrggbb")
        background = str(item.get("background") or background_of(color))
        if not _HEX.match(background):
            raise ConditionError(f"{name}: its background is #rrggbb")
        icon_kind = item.get("icon_kind") or "letter"
        if icon_kind not in ICON_KINDS:
            raise ConditionError(f"{name}: its icon is a letter or a shape")
        shape = item.get("shape") or None
        if shape is not None and (not isinstance(shape, str) or not _SHAPE.match(shape)):
            raise ConditionError(f"{name}: its shape is one of the library's")
        if icon_kind == "shape" and shape is None:
            raise ConditionError(f"{name}: pick its shape")
        who = item.get("who", "players")
        if who not in ("players", "dm"):
            raise ConditionError(f"{name}: seen by players or the DM")
        unique = item.get("unique", "character")
        if unique not in UNIQUE:
            raise ConditionError(f"{name}: unique is one of {list(UNIQUE)}")
        levels = _int(item.get("levels", 1), 1, MAX_LEVELS, f"{name}: levels", 1)
        if unique == "none":
            levels = 1  # levels count on one application: only unique ones have them
        defeated = item.get("defeated", "paused")
        if defeated not in DEFEATED:
            raise ConditionError(f"{name}: on a defeated creature, one of {list(DEFEATED)}")
        # Parameters: named numbers or texts with a default
        params = []
        raw_params = item.get("params") or []
        if not isinstance(raw_params, list) or len(raw_params) > MAX_PARAMS:
            raise ConditionError(f"{name}: at most {MAX_PARAMS} parameters")
        pkeys: set[str] = set()
        for p in raw_params:
            if not isinstance(p, dict):
                raise ConditionError(f"{name}: a parameter is an object")
            pname = str(p.get("name") or "").strip()[:40]
            if not pname:
                raise ConditionError(f"{name}: a parameter needs a name")
            pkey = str(p.get("key") or _slug(pname, pkeys | {"level"} | set(variables)))[:40]
            if pkey in pkeys or pkey == "level" or not re.match(r"^[a-z_][a-z0-9_]*$", pkey):
                raise ConditionError(f"{name}: parameter '{pkey}' (a lowercase key, unique, not 'level')")
            pkeys.add(pkey)
            kind = p.get("type", "number")
            if kind not in ("number", "text"):
                raise ConditionError(f"{name}: a parameter is a number or a text")
            default = p.get("default", 0 if kind == "number" else "")
            if kind == "number" and (isinstance(default, bool) or not isinstance(default, (int, float))):
                raise ConditionError(f"{name}: {pname}'s default is a number")
            params.append({"key": pkey, "name": pname, "type": kind, "default": default if kind == "number" else str(default)[:80]})
        own = {"level"} | {p["key"] for p in params if p["type"] == "number"}

        def lines(field: str, limit: int = MAX_LINES) -> list:
            value = item.get(field) or []
            if not isinstance(value, list) or len(value) > limit:
                raise ConditionError(f"{name}: {field}: at most {limit}")
            return value

        modifiers = []
        for m in lines("modifiers"):
            variable = str((m or {}).get("variable") or "")
            if variable not in numbers:
                raise ConditionError(f"{name}: '{variable}' isn't a number or counter of characters")
            op = m.get("op", "add")
            if op not in MOD_OPS:
                raise ConditionError(f"{name}: a modifier is one of {list(MOD_OPS)}")
            modifiers.append({"variable": variable, "op": op, "amount": _amount(m.get("amount", 0), f"{name}: amount", own, dice=False),
                              "from_level": _int(m.get("from_level", 1), 1, levels, f"{name}: from level", 1)})
        effects = []
        for e in lines("effects"):
            e = e or {}
            cue = e.get("cue")
            if cue not in CUES:
                raise ConditionError(f"{name}: an effect's cue is one of {list(CUES)}")
            does = e.get("do", "reminder")
            if does not in DOES:
                raise ConditionError(f"{name}: an effect does one of {list(DOES)}")
            effect: dict[str, Any] = {"cue": cue, "do": does, "from_level": _int(e.get("from_level", 1), 1, levels, f"{name}: from level", 1)}
            if does == "reminder":
                text = str(e.get("text") or "").strip()[:300]
                if not text:
                    raise ConditionError(f"{name}: a reminder needs its text")
                effect["text"] = text
            elif does == "change":
                variable = str(e.get("variable") or "")
                if variable not in numbers:
                    raise ConditionError(f"{name}: '{variable}' isn't a number or counter of characters")
                how = e.get("how", "remove")
                if how not in HOWS:
                    raise ConditionError(f"{name}: a change is one of {list(HOWS)}")
                target = e.get("target", "bearer")
                if target not in TARGETS:
                    raise ConditionError(f"{name}: a change is on the bearer or the source")
                effect |= {"variable": variable, "how": how, "target": target,
                           "amount": _amount(e.get("amount", 1), f"{name}: amount", own | numbers, dice=True,
                                             allow_max=variables.get(variable) == "counter" and how != "remove")}
            else:
                action = str(e.get("action") or "")
                if actions.get(action) != "character":
                    raise ConditionError(f"{name}: '{action}' isn't an action on characters")
                target = e.get("target", "bearer")
                if target not in TARGETS:
                    raise ConditionError(f"{name}: an action runs on the bearer or the source")
                effect |= {"action": action, "target": target}
            effects.append(effect)
        ends = []
        for e in lines("ends", 5):
            e = e or {}
            kind = e.get("kind")
            if kind not in END_KINDS:
                raise ConditionError(f"{name}: an end is one of {list(END_KINDS)}")
            end: dict[str, Any] = {"kind": kind}
            if kind in ("rounds", "turns"):
                end["n"] = _int(e.get("n", 1), 1, 1000, f"{name}: how many")
            elif kind == "source_turn":
                end["at"] = e.get("at", "start") if e.get("at", "start") in ("start", "end") else "start"
            elif kind == "ask":
                if e.get("cue") not in ASK_CUES:
                    raise ConditionError(f"{name}: an ask's cue is one of {list(ASK_CUES)}")
                end["cue"] = e["cue"]
                end["text"] = str(e.get("text") or "").strip()[:200] or f"Does {name} end?"
            ends.append(end)
        out.append({"key": key, "name": name, "icon": str(item.get("icon") or name[:1]).strip()[:4] or name[:1],
                    "icon_kind": icon_kind, "shape": shape, "color": color, "background": background, "description": str(item.get("description") or "").strip()[:2000], "who": who,
                    "unique": unique, "levels": levels, "params": params, "defeated": defeated,
                    "modifiers": modifiers, "effects": effects, "ends": ends})
    return out


# -- applied conditions ------------------------------------------------------------------------------------------------


def time_of(cond: dict | None, rounds: int | None = None) -> dict:
    """An applied condition's clock from its definition's ends (`rounds`: the DM's own, for "N rounds").
    `bearer_began` / `source_began`: a turn of its bearer / source has started since it was put on. Only those turns
    count: put on during its bearer's (or source's) own turn, "until the end of its next turn" isn't this one's end."""
    time: dict[str, Any] = {"rounds": None, "turns": None, "source_turn": None, "fight": False,
                            "bearer_began": False, "source_began": False}
    for end in (cond or {}).get("ends", []):
        if end["kind"] == "rounds":
            time["rounds"] = end["n"]
        elif end["kind"] == "turns":
            time["turns"] = end["n"]
        elif end["kind"] == "source_turn":
            time["source_turn"] = end["at"]
        elif end["kind"] == "fight_end":
            time["fight"] = True
    if rounds is not None:
        time["rounds"] = rounds
    return time


def new_applied(cond: dict | None, *, name: str | None = None, source: dict | None = None, level: int = 1,
                params: dict | None = None, rounds: int | None = None, note: str = "", hidden: bool = False) -> dict:
    """One condition on one creature (`cond` None: an ad-hoc one, by `name`)."""
    defaults = {p["key"]: p["default"] for p in (cond or {}).get("params", [])}
    given = {k: v for k, v in (params or {}).items() if k in defaults}
    return {"id": secrets.token_hex(6), "key": cond["key"] if cond else None,
            "name": (cond["name"] if cond else str(name or "").strip()[:60]) or "Condition",
            "source": source, "level": max(1, min(int(level or 1), (cond or {}).get("levels", 1))),
            "params": {**defaults, **given}, "time": time_of(cond, rounds),
            "note": str(note or "")[:300], "hidden": bool(hidden)}


def apply_on(applied: list[dict], cond: dict | None, new: dict) -> tuple[list[dict], str]:
    """Put a condition on a creature's list by its uniqueness here: (the new list, what happened: "added",
    "refreshed", "level"). Unique per character or globally: one here (again: refreshed, or a level more); per source:
    one from each source."""
    out = [dict(a) for a in applied]
    unique = (cond or {}).get("unique", "none")
    if cond is None or unique == "none":
        return out + [new], "added"
    same = [a for a in out if a.get("key") == cond["key"] and (unique != "source" or _same_source(a, new))]
    if not same:
        return out + [new], "added"
    old = same[-1]
    old["source"], old["params"], old["time"] = new["source"], new["params"], new["time"]
    if cond.get("levels", 1) > 1:
        old["level"] = min(cond["levels"], old.get("level", 1) + new.get("level", 1))
        return out, "level"
    return out, "refreshed"


def _same_source(a: dict, b: dict) -> bool:
    """Two applications from the same source creature (`source`: {"ref": [kind, id], "name"})."""
    sa, sb = (a.get("source") or {}).get("ref"), (b.get("source") or {}).get("ref")
    return bool(sa) and bool(sb) and list(sa) == list(sb)


def adjust(a: dict, cond: dict | None, *, time: int = 0, level: int = 0) -> dict | None:
    """−/+ time (its rounds or turns) and −/+ level; None: down to nothing (taken off)."""
    out = copy.deepcopy(a)
    if level:
        top = (cond or {}).get("levels", 1)
        out["level"] = out.get("level", 1) + level
        if out["level"] < 1:
            return None
        out["level"] = min(top, out["level"])
    if time:
        clock = out.setdefault("time", time_of(cond))
        field = "rounds" if clock.get("rounds") is not None or clock.get("turns") is None else "turns"
        clock[field] = max(0, (clock.get(field) or 0) + time)
    return out


def visible(a: dict, cond: dict | None, admin: bool) -> bool:
    """Who sees an applied condition: the DM all; players not DM-only conditions nor hidden ones."""
    return admin or (not a.get("hidden") and (cond or {}).get("who", "players") == "players")


# -- effective values ----------------------------------------------------------------------------------------------


def _round(v: float, whole: bool, mode: str) -> float | int:
    if not whole:
        return round(v, 2)
    if mode == "up":
        return int(math.ceil(v - 1e-9))
    if mode == "nearest":
        return int(math.floor(v + 0.5))
    return int(math.floor(v + 1e-9))


def _value(amount: Any, names: dict[str, Any]) -> float:
    if isinstance(amount, dict):
        return float(calculated.evaluate(amount["formula"], names) or 0)
    return float(amount)


def effective(types: dict[str, str], values: dict, applied: list[dict], defs: dict[str, dict],
              rounding: str = "down") -> tuple[dict, dict]:
    """A creature's values with its conditions' modifiers (numbers; counters' max, the current no higher), and what
    changed: {key: {"base", "value", "parts": [(applied, op, amount)]}}."""
    layers: dict[str, list[tuple[str, float, dict]]] = {}
    for a in applied:
        cond = defs.get(a.get("key") or "")
        if cond is None:
            continue
        names = {"level": a.get("level", 1), **{k: v for k, v in (a.get("params") or {}).items() if isinstance(v, (int, float))}}
        for m in cond.get("modifiers", []):
            if a.get("level", 1) >= m.get("from_level", 1) and types.get(m["variable"]) in VALUE_TYPES:
                layers.setdefault(m["variable"], []).append((m["op"], _value(m["amount"], names), a))
    out, marks = dict(values), {}
    for key, parts in layers.items():
        raw = values.get(key)
        counter = types.get(key) == "counter"
        base = (raw or {}).get("max", 0) if counter and isinstance(raw, dict) else raw if isinstance(raw, (int, float)) and not isinstance(raw, bool) else 0
        v = float(base)
        v += sum(amount for op, amount, _ in parts if op == "add")
        for op, amount, _ in parts:
            if op == "multiply":
                v *= amount
        lows = [amount for op, amount, _ in parts if op == "at_least"]
        highs = [amount for op, amount, _ in parts if op == "at_most"]
        if lows:
            v = max(v, max(lows))
        if highs:
            v = min(v, min(highs))
        sets = [amount for op, amount, _ in parts if op == "set"]
        if sets:
            v = sets[-1]  # the latest applied wins
        v = _round(v, float(base).is_integer(), rounding)
        if counter:
            value = dict(raw) if isinstance(raw, dict) else {"current": 0, "max": 0}
            value["max"] = max(0, v)
            value["current"] = min(value.get("current", 0), value["max"])
            out[key] = value
        else:
            out[key] = v
        marks[key] = {"base": base, "value": v, "parts": parts}
    return out, marks


_OP_TEXT = {"add": lambda a: f"{'+' if a >= 0 else '−'}{_n(abs(a))}", "multiply": lambda a: f"×{_fraction(a)}",
            "at_least": lambda a: f"≥ {_n(a)}", "at_most": lambda a: f"≤ {_n(a)}", "set": lambda a: f"= {_n(a)}"}


def _n(v: float) -> str:
    return str(int(v)) if float(v).is_integer() else str(round(v, 2))


def _fraction(v: float) -> str:
    for den in (2, 3, 4):
        if abs(v * den - round(v * den)) < 1e-9 and v < 1:
            return f"{int(round(v * den))}/{den}" if round(v * den) != 1 else f"½" if den == 2 else f"1/{den}"
    return _n(v)


def breakdown(mark: dict, shown: Callable[[dict], bool]) -> str:
    """"30 · Exhausted ×½ → 15": the base, each modifier this viewer may see, the value."""
    parts = [f"{a.get('name')} {_OP_TEXT[op](amount)}" for op, amount, a in mark["parts"] if shown(a)]
    return f"{_n(mark['base'])} · {', '.join(parts)} → {_n(mark['value'])}" if parts else _n(mark["value"])


# -- cues and moments ----------------------------------------------------------------------------------------------


def text_of(text: str, a: dict) -> str:
    """A reminder's text with its parameters and level ("CON save DC {dc}")."""
    names = {"level": a.get("level", 1), **(a.get("params") or {})}
    return re.sub(r"\{([a-z_][a-z0-9_]*)\}", lambda m: _n(names[m.group(1)]) if isinstance(names.get(m.group(1)), (int, float))
                  else str(names.get(m.group(1), m.group(0))), text)


def _is(ref: Any, other: Any) -> bool:
    return bool(ref) and bool(other) and list(ref) == list(other)


def fire(cues: list[dict], creatures: list[dict], defs: dict[str, dict], *, roll: Callable[[str, dict], tuple[float, list]],
         defeated: set | None = None) -> tuple[list[dict], dict[tuple, list[dict]]]:
    """What a moment's cues make the conditions do. `cues`: [{"cue": turn_start | turn_end | round_start | round_end |
    fight_end, "who": a creature's ref (turns)}] in order; `creatures`: [{"ref", "name", "conditions", "values"}];
    `roll(formula, names)`: a formula's value and rolls (the server's dice). Returns (the review's lines, each creature's
    conditions after the time that passed: by ref). Time passes here (a round's count on its source's turn starts or,
    sourceless or with its source not in the fight, on round starts; a bearer's turns at their ends, of turns begun
    since it was put on; its source's next turn end, the end of a turn begun since); ends reached, asks and effects
    become lines."""
    defeated = defeated or set()
    lines: list[dict] = []
    after = {tuple(c["ref"]): [copy.deepcopy(a) for a in c["conditions"]] for c in creatures}
    names = {tuple(c["ref"]): c["name"] for c in creatures}
    values = {tuple(c["ref"]): c.get("values") or {} for c in creatures}
    ending: set[str] = set()

    def end_line(ref: tuple, a: dict, why: str) -> None:
        if a["id"] in ending:
            return
        ending.add(a["id"])
        lines.append({"kind": "end", "ref": list(ref), "id": a["id"], "condition": a.get("name"), "name": names.get(ref),
                      "why": why, "ticked": True})

    for cue in cues:
        kind, who = cue["cue"], tuple(cue.get("who") or ()) or None
        for ref, applied in after.items():
            for a in applied:
                if a["id"] in ending:
                    continue
                cond = defs.get(a.get("key") or "")
                clock = a.setdefault("time", time_of(cond))
                source = tuple((a.get("source") or {}).get("ref") or ()) or None
                mine = who is not None and who == ref
                from_source = who is not None and source is not None and who == source
                # A source that isn't in the fight (gone, or never in it): its rounds count on round starts
                counted_by = source if source is not None and source in names else None
                # The cue as this condition sees it
                own_cues = []
                if kind in ("turn_start", "turn_end") and mine:
                    own_cues.append(kind)
                if kind in ("turn_start", "turn_end") and from_source:
                    own_cues.append(f"source_{kind}")
                if kind in ("round_start", "round_end"):
                    own_cues.append(kind)
                # A turn of its bearer or its source begins: from now on, that one's turn ends count (an older clock,
                # from before these marks, counts them as before)
                if kind == "turn_start" and mine:
                    clock["bearer_began"] = True
                if kind == "turn_start" and from_source:
                    clock["source_began"] = True
                # Time
                if clock.get("rounds") is not None and ((counted_by and kind == "turn_start" and from_source) or (not counted_by and kind == "round_start")):
                    clock["rounds"] = max(0, clock["rounds"] - 1)
                    if clock["rounds"] == 0:
                        end_line(ref, a, "its time is up")
                        continue
                if clock.get("source_turn") and from_source and kind == f"turn_{clock['source_turn']}" \
                        and (kind == "turn_start" or clock.get("source_began", True)):
                    end_line(ref, a, f"its source's turn {clock['source_turn']}s")
                    continue
                if clock.get("fight") and kind == "fight_end":
                    end_line(ref, a, "the fight ended")
                    continue
                # What it does (a paused one on a defeated bearer: nothing, its time runs)
                paused = ref in defeated and (cond or {}).get("defeated", "paused") == "paused"
                if cond and not paused:
                    for e in cond.get("effects", []):
                        if e["cue"] not in own_cues or a.get("level", 1) < e.get("from_level", 1):
                            continue
                        base = {"bearer": list(ref), "id": a["id"], "condition": a.get("name"), "name": names.get(ref),
                                "cue": e["cue"], "hidden": a.get("hidden", False), "dm_only": cond.get("who") == "dm"}
                        if e["do"] == "reminder":
                            lines.append({**base, "kind": "reminder", "ref": list(ref), "text": text_of(e["text"], a)})
                        elif e["do"] == "change":
                            target = ref if e["target"] == "bearer" else source
                            if target is None:
                                continue  # no source: nothing to drain to
                            line = {**base, "kind": "change", "ref": list(target), "target_name": names.get(target, (a.get("source") or {}).get("name")),
                                    "variable": e["variable"], "how": e["how"], "ticked": True, "half": False}
                            if e["amount"] == "max":
                                line |= {"amount": "max", "rolls": []}
                            else:
                                local = {**(values.get(target) or {}), "level": a.get("level", 1),
                                         **{k: v for k, v in (a.get("params") or {}).items() if isinstance(v, (int, float))}}
                                amount, rolls = roll(e["amount"]["formula"], local) if isinstance(e["amount"], dict) else (float(e["amount"]), [])
                                line |= {"amount": _n(amount) if isinstance(amount, float) else amount, "rolled": amount, "rolls": rolls,
                                         "formula": e["amount"]["formula"] if isinstance(e["amount"], dict) else None}
                            lines.append(line)
                        else:
                            target = ref if e["target"] == "bearer" else source
                            if target is not None:
                                lines.append({**base, "kind": "action", "ref": list(target), "action": e["action"], "ticked": True})
                # Asks
                for end in (cond or {}).get("ends", []):
                    if end["kind"] == "ask" and end["cue"] in own_cues:
                        lines.append({"kind": "ask", "ref": list(ref), "id": a["id"], "condition": a.get("name"), "name": names.get(ref),
                                      "text": text_of(end["text"], a), "choice": "stays"})
                # A bearer's turns, at their ends (turns begun since it was put on)
                if clock.get("turns") is not None and kind == "turn_end" and mine and clock.get("bearer_began", True):
                    clock["turns"] = max(0, clock["turns"] - 1)
                    if clock["turns"] == 0:
                        end_line(ref, a, "its turns are done")
    return lines, after


def turn_cues(action: str, before: dict, after: dict, cast: list[Any]) -> list[dict]:
    """The cues a turn control fires (`before` and `after`: {"actor_id", "round"}; `cast`: the turn order's ids)."""
    cues: list[dict] = []
    if action == "start":
        cues += [{"cue": "round_start", "round": 1}]
        if after.get("actor_id") is not None:
            cues.append({"cue": "turn_start", "who": after["actor_id"]})
        return cues
    if before.get("actor_id") is not None:
        cues.append({"cue": "turn_end", "who": before["actor_id"]})
    if action == "end":
        cues += [{"cue": "round_end", "round": before.get("round")}, {"cue": "fight_end"}]
        return cues
    if after.get("round", 0) > before.get("round", 0):
        cues += [{"cue": "round_end", "round": before.get("round")}, {"cue": "round_start", "round": after.get("round")}]
    if after.get("actor_id") is not None:
        cues.append({"cue": "turn_start", "who": after["actor_id"]})
    return cues


def rolled(formula: str, names: dict, rng: random.Random | None = None) -> tuple[float, list[dict]]:
    """A formula's value with its dice rolled here (the server's dice), and the rolls."""
    rolls: list[dict] = []
    rand = rng or random.SystemRandom()

    def roll(count: int, sides: int) -> int:
        results = [rand.randint(1, sides) for _ in range(count)]
        rolls.append({"count": count, "sides": sides, "results": results})
        return sum(results)

    value = calculated.evaluate(formula, names, roll)
    return max(0.0, float(value or 0)), rolls
