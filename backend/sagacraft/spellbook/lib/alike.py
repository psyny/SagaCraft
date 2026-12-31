"""Spells that draw alike: different spells of one school and level whose sigils show the same symbols, the same
reach and the same flow. Only chance (the random factors) tells such sigils apart, so an author looks at each group
again: where the spells' own words give a second essence or intent, or a truer reach or flow, the entries are
authored apart; where the spells really are the same kind of thing, the group is kept.

Editions of one spell (the same name) are one spell here. An author who looks at a group and leaves it marks it
kept (`keep`): each entry lists `alike` among the kinds it was kept through (`"kept": ["alike"]`). A group is asked
about while one of its spells isn't kept, so a new spell that draws like kept ones brings the group back.
"""
from __future__ import annotations

from lib import authored

KIND = "alike"
# Spell levels from this one up share a frame only when their steps do; the level itself is part of the drawing.
TOP_LEVEL = 9


def drawing(spell: dict, entry: dict) -> tuple:
    """What tells a sigil from another, chance aside: its frame (school, level) and what is drawn in it."""
    conf = authored.DEFAULTS
    return (spell["school"], min(int(spell.get("level") or 0), TOP_LEVEL),
            tuple(authored.top(entry["essence"], conf["essence_top_ratio"], conf["essence_top_max"])),
            tuple(authored.top(entry["intent"], conf["intent_top_ratio"], conf["intent_top_max"])),
            entry["reach"], entry["flow"])


def describe(key: tuple) -> str:
    school, level, essences, intents, reach, flow = key
    return f"{school} {level}: {' + '.join(essences)} / {' + '.join(intents)} / {reach} / {flow}"


def groups(spells: list[dict], vectors: dict) -> list[tuple[tuple, list[dict]]]:
    """Every drawing shared by spells of two names or more, with its spells (by name, then id)."""
    found: dict[tuple, list[dict]] = {}
    for spell in spells:
        entry = vectors.get(str(spell["id"]))
        if entry:
            found.setdefault(drawing(spell, entry), []).append(spell)
    shared = [(key, sorted(group, key=lambda s: (s["name"], s["id"]))) for key, group in found.items()
              if len({spell["name"] for spell in group}) > 1]
    return sorted(shared, key=lambda item: item[0])


def open_groups(spells: list[dict], vectors: dict) -> list[tuple[tuple, list[dict]]]:
    """The groups no author has kept whole."""
    return [(key, group) for key, group in groups(spells, vectors)
            if any(KIND not in (vectors[str(spell["id"])].get("kept") or []) for spell in group)]


def keep(vectors: dict, spells: list[dict]) -> int:
    """Mark every open group as looked at. Returns how many entries were marked; the caller saves the store."""
    marked = 0
    for _key, group in open_groups(spells, vectors):
        for spell in group:
            entry = vectors[str(spell["id"])]
            if KIND not in (entry.get("kept") or []):
                entry["kept"] = sorted(set(entry.get("kept") or []) | {KIND})
                marked += 1
    return marked
