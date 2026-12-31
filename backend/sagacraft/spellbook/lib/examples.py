"""Authored examples: for every symbol, a few spells an author gave it to, written out for the next author to read
(authored/EXAMPLES.md). The prompt says how to judge a spell; the examples show the judgements already made, so the
same kind of spell is answered the same way by whoever authors next.

The file is made from the store (`render`), never written by hand: `spell_vectors.py build` makes it again.
"""
from __future__ import annotations

from collections import Counter

from lib import authored

PER_SYMBOL = 4   # spells shown under each symbol
SECOND = 7       # a second symbol at least this strong makes a spell "of two natures"
TWO_NATURES = 12


def _line(spell: dict, entry: dict) -> str:
    weights = lambda part: ", ".join(f"{name} {value:g}" for name, value in entry[part].items())  # noqa: E731
    level = "cantrip" if not int(spell.get("level") or 0) else f"level {spell['level']}"
    return (f"- **{spell['name']}** ({spell['school']}, {level}, range {spell.get('range') or '-'}): "
            f"essence {weights('essence')}; intent {weights('intent')}; {entry['reach']}; {entry['flow']}. "
            f"{entry.get('note', '')}").rstrip()


def _plain_first(spell: dict, entry: dict) -> tuple:
    """The order examples are picked in: the simplest readings first (few symbols listed), low levels before high,
    then by name. One spell per name."""
    return (len(entry["essence"]) + len(entry["intent"]), int(spell.get("level") or 0), spell["name"], spell["id"])


def render(spells: list[dict], vectors: dict, symbols: dict) -> str:
    """EXAMPLES.md, whole."""
    pairs = [(spell, vectors[str(spell["id"])]) for spell in spells if str(spell["id"]) in vectors]
    pairs.sort(key=lambda pair: _plain_first(*pair))
    seen_names: set[str] = set()
    once = []
    for spell, entry in pairs:  # an edition of a spell already listed adds nothing
        if spell["name"] not in seen_names:
            seen_names.add(spell["name"])
            once.append((spell, entry))

    out = ["# Authored examples", "",
           "Made from `vectors.json` by `spell_vectors.py build`: do not edit. For every symbol, spells an author gave",
           "it to, the simplest readings first. Read them before authoring, and answer a spell of the same kind the",
           f"same way. {len(once)} spells are authored ({len(pairs)} with their other editions).", ""]

    def section(title: str, names: list[str], first_of) -> None:
        out.extend([f"## {title}", ""])
        used = Counter(first_of(entry) for _spell, entry in once)
        for name in names:
            out.append(f"### {name} ({used.get(name, 0)} spells)")
            out.append("")
            shown = [(spell, entry) for spell, entry in once if first_of(entry) == name][:PER_SYMBOL]
            out.extend(_line(spell, entry) for spell, entry in shown)
            if not shown:
                out.append("- No authored spell has it first.")
            out.append("")

    section("Essence: what the spell is made of (its strongest essence)", authored.names(symbols, "Essence"),
            lambda entry: next(iter(entry["essence"])))
    section("Intent: what the spell is for (its strongest intent)", authored.names(symbols, "Intent"),
            lambda entry: next(iter(entry["intent"])))
    section("Reach", list(authored.REACHES), lambda entry: entry["reach"])
    section("Flow", list(authored.FLOWS), lambda entry: entry["flow"])

    out.extend(["## Two natures", "",
                f"Spells whose second essence or intent is nearly as strong as the first ({SECOND} or more):", ""])
    double = [(spell, entry) for spell, entry in once
              if any(sorted(entry[part].values(), reverse=True)[1:2] >= [SECOND] for part in ("essence", "intent"))]
    out.extend(_line(spell, entry) for spell, entry in double[:TWO_NATURES])
    out.append("")
    return "\n".join(out)


def path(root_dir):
    return authored.store_dir(root_dir) / "EXAMPLES.md"


def write(root_dir, spells: list[dict]) -> object:
    target = path(root_dir)
    target.write_text(render(spells, authored.load_store(root_dir), authored.load_symbols(root_dir)),
                      encoding="utf-8", newline="\n")
    return target
