"""Undo's rules (plan 75), pure: how one step's change is taken back from what's there now, keeping what happened
since. A step keeps, for each row it changed, the row as it was before and after it (JSON-like values); undoing it
works out, column by column, what the row should be now:

- **Still as the step left it**: put back as it was.
- **Numbers and counters** (a resource's values, an instance's, a group's; applied conditions' time and level): by the
  opposite of what actually changed, from what's there now; a counter's current within its min and max.
- **Things with an id in a list** (tokens, Desktop pieces, tabs, applied conditions): one the step added is removed,
  whatever happened to it since; one it removed comes back as it was (unless one with its id is there now); the others
  are worked out one by one.
- **Per tile**: the fog's states (a character a tile) and the painting's channels (run-length coded, a byte a tile) tile
  by tile; walls (a list of edges) edge by edge.
- **Everything else**: put back only where it's still as the step left it; what changed since is kept (and named).

Redo is the same rules with the step turned around (`redo` swaps before and after).
"""
from __future__ import annotations

import copy
from dataclasses import dataclass, field
from typing import Any, Callable

Path = tuple

MISSING: Any = type("Missing", (), {"__repr__": lambda self: "MISSING"})()


def _num(v: Any) -> bool:
    return isinstance(v, (int, float)) and not isinstance(v, bool)


def _tidy(v: float) -> float | int:
    v = round(v, 4)
    return int(v) if float(v).is_integer() else v


def _same(a: Any, b: Any) -> bool:
    return a is b or (a is not MISSING and b is not MISSING and a == b)


def _is_counter(v: Any) -> bool:
    return isinstance(v, dict) and _num(v.get("current")) and _num(v.get("max"))


def _id_list(v: Any) -> bool:
    return isinstance(v, list) and all(isinstance(x, dict) and "id" in x for x in v)


@dataclass
class Rules:
    """Where a document's numbers are values (taken back by their change), its per-tile strings and channels, its
    lists of edges. Each a function of the path (keys from the column's root)."""
    values: Callable[[Path], bool] = lambda path: False
    tiles: Callable[[Path], bool] = lambda path: False
    paint: Callable[[Path], int | None] = lambda path: None  # a run-length channel's tile count
    sets: Callable[[Path], bool] = lambda path: False
    decode: Callable[[str, int], bytearray] | None = None
    encode: Callable[[bytearray], str] | None = None
    kept: list[Path] = field(default_factory=list)


def take_back(before: Any, after: Any, now: Any, rules: Rules, path: Path = ()) -> Any:
    """What `now` becomes when the change before → after is taken back (MISSING: the key goes)."""
    if _same(after, before):
        return now  # the step didn't change it
    if _same(now, after):
        return copy.deepcopy(before)  # still as the step left it: as it was
    if now is MISSING:
        if after is MISSING:  # the step removed it, it's gone now too: back as it was
            return copy.deepcopy(before)
        return MISSING  # the step changed it and something removed it since: it stays gone
    # Changed since: by the rules
    if rules.values(path):
        if _num(before) and _num(after) and _num(now):
            return _tidy(now - (after - before))
        if _is_counter(before) and _is_counter(after) and _is_counter(now):
            out = dict(now)
            out["max"] = _tidy(max(0, now["max"] - (after["max"] - before["max"])))
            low = now.get("min") or 0
            out["current"] = _tidy(max(low, min(out["max"], now["current"] - (after["current"] - before["current"]))))
            return out
    if rules.tiles(path) and before is MISSING and isinstance(after, str):
        before = "0" * len(after)  # a per-tile layer the step made: every tile was unknown
    if rules.tiles(path) and isinstance(before, str) and isinstance(after, str) and isinstance(now, str) \
            and len(before) == len(after) == len(now):
        return _by_tile(before, after, now, rules, path)
    count = rules.paint(path)
    if count and rules.decode and rules.encode and all(isinstance(v, str) for v in (before, after, now)):
        b, a, n = (rules.decode(v, count) for v in (before, after, now))
        out = bytearray(n)
        for i in range(count):
            if a[i] != b[i]:
                if n[i] == a[i]:
                    out[i] = b[i]
                elif path not in rules.kept:
                    rules.kept.append(path)
        return rules.encode(out)
    if rules.sets(path) and all(isinstance(v, list) for v in (before, after, now)):
        def key(v: Any) -> Any:
            return tuple(v) if isinstance(v, list) else v
        b, a = {key(v): v for v in before}, {key(v): v for v in after}
        added, removed = set(a) - set(b), set(b) - set(a)
        out = [v for v in now if key(v) not in added]
        have = {key(v) for v in out}
        out += [b[k] for k in sorted(removed, key=str) if k not in have]
        return sorted(out, key=lambda v: str(key(v)))
    if isinstance(before, dict) and isinstance(after, dict) and isinstance(now, dict):
        out = dict(now)
        for k in set(before) | set(after):
            value = take_back(before.get(k, MISSING), after.get(k, MISSING), now.get(k, MISSING), rules, (*path, k))
            if value is MISSING:
                out.pop(k, None)
            else:
                out[k] = value
        return out
    if _id_list(before) and _id_list(after) and _id_list(now):
        return _things(before, after, now, rules, path)
    rules.kept.append(path)
    return now


def _by_tile(before: str, after: str, now: str, rules: Rules, path: Path) -> str:
    out = list(now)
    for i, (b, a, n) in enumerate(zip(before, after, now)):
        if a != b:
            if n == a:
                out[i] = b
            elif path not in rules.kept:
                rules.kept.append(path)
    return "".join(out)


def _things(before: list, after: list, now: list, rules: Rules, path: Path) -> list:
    """Things with an id: the step's new ones go, its removed ones come back where they were, the rest one by one."""
    b = {x["id"]: x for x in before}
    a = {x["id"]: x for x in after}
    out = [x for x in now if not (x["id"] in a and x["id"] not in b)]
    for i, x in enumerate(out):
        if x["id"] in a and x["id"] in b:
            value = take_back(b[x["id"]], a[x["id"]], x, rules, (*path, x["id"]))
            out[i] = x if value is MISSING else value
    have = {x["id"] for x in out}
    for index, x in enumerate(before):
        if x["id"] not in a and x["id"] not in have:
            out.insert(min(index, len(out)), copy.deepcopy(x))
            have.add(x["id"])
    # Only reordered by the step, and still in that order: the order it had
    common = [x["id"] for x in after if x["id"] in b]
    if common != [x["id"] for x in before if x["id"] in a] and [x["id"] for x in out if x["id"] in a and x["id"] in b] == common:
        rank = {xid: i for i, xid in enumerate(x["id"] for x in before)}
        moved = sorted((x for x in out if x["id"] in rank), key=lambda x: rank[x["id"]])
        it = iter(moved)
        out = [next(it) if x["id"] in rank else x for x in out]
    return out


def redo(before: Any, after: Any, now: Any, rules: Rules, path: Path = ()) -> Any:
    """What `now` becomes when the change is made again (after an undo): the same rules, the other way."""
    return take_back(after, before, now, rules, path)


# -- the rules per table and column ------------------------------------------------------------------------------------

# Columns a step never takes back (when a row last changed, a map's version: it moves on, never back)
IGNORED = {"updated_at", "created_at", "version"}


def rules_for(table: str, column: str, tile_count: int = 0, decode: Callable | None = None,
              encode: Callable | None = None, channels: tuple[str, ...] = ()) -> Rules:
    """The rules for one column of a row (its JSON's paths)."""
    if table in ("resources", "character_groups") and column == "attributes":
        return Rules(values=lambda path: len(path) >= 1)
    if table == "resources" and column == "conditions":
        return Rules(values=lambda path: len(path) >= 2)
    if table == "stage_actors" and column == "config":
        return Rules(values=lambda path: (len(path) >= 3 and path[:2] == ("instance", "values"))
                     or (len(path) >= 3 and path[:2] == ("instance", "conditions")))
    if table == "location_maps" and column == "data":
        def tiles(path: Path) -> bool:
            return len(path) == 3 and path[:2] == ("fog", "layers")

        def paint(path: Path) -> int | None:
            return tile_count if len(path) >= 2 and path[-2] == "paint" and path[-1] in channels else None

        def sets(path: Path) -> bool:
            return bool(path) and path[-1] == "walls"
        return Rules(tiles=tiles, paint=paint, sets=sets, decode=decode, encode=encode)
    return Rules()


def take_back_row(table: str, before: dict | None, after: dict | None, now: dict | None,
                  rules: Callable[[str], Rules], *, again: bool = False) -> tuple[str, dict | None, list[tuple[str, Path]]]:
    """A row's undo (or redo, `again`): ("delete" | "insert" | "update" | "keep", its new columns, what was kept)."""
    if again:
        before, after = after, before
    if before is None:  # the step added it: it goes, whatever happened since
        return ("delete", None, []) if now is not None else ("keep", None, [])
    if after is None:  # the step deleted it: back as it was (unless it's there now)
        return ("insert", copy.deepcopy(before), []) if now is None else ("keep", None, [])
    if now is None:  # deleted since: it stays deleted
        return ("keep", None, [("", ())])
    out = dict(now)
    kept: list[tuple[str, Path]] = []
    for column in set(before) | set(after):
        if column in IGNORED:
            continue
        r = rules(column)
        value = take_back(before.get(column, MISSING), after.get(column, MISSING), now.get(column, MISSING), r)
        if value is not MISSING:
            out[column] = value
        kept += [(column, p) for p in r.kept]
    return ("update" if out != now else "keep"), out, kept
