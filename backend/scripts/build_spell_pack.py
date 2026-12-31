"""Build the D&D spell pack (`backend/sagacraft/packs/dnd_spells.json`, domain/packs.py) from the spell catalogue in
`backend/sagacraft/spellbook/database/spells/processed/spells.json`.

One archetype per spell, in the category `dnd_spell`, in the module of the book it comes from. Its tags are what it
is searched by: its classes, level, school, ritual, concentration, and what its sigil is drawn from (its essences and
intents, `reach_<reach>`, `flow_<flow>`). Its `data` is what a spellbook shows beyond its text: level, school,
casting time, range, components, duration, classes, ritual, concentration, book and page, its Valyrian name, and the
sigil's parameters (only what a sigil is drawn from: the top essences and intents, reach, flow, ornamentation and
style).

Run: `make spells-pack` (no dependencies beyond the standard library). The catalogue itself is made from the spell
data and the authored sigil vectors by `make spells-build` (backend/scripts/spell_vectors.py), which runs this too.
"""
from __future__ import annotations

import hashlib
import json
import re
from pathlib import Path

HERE = Path(__file__).resolve().parent
CATALOGUE = HERE.parent / "sagacraft" / "spellbook" / "database" / "spells" / "processed" / "spells.json"
OUT = HERE.parent / "sagacraft" / "packs" / "dnd_spells.json"
CATEGORY = "dnd_spell"

# The books the catalogue names, in the order their modules are listed: (catalogue name, module key, name)
BOOKS = [
    ("PHB'14", "phb14", "Player's Handbook (2014)"),
    ("PHB'24", "phb24", "Player's Handbook (2024)"),
    ("XGE", "xge", "Xanathar's Guide to Everything"),
    ("TCE", "tce", "Tasha's Cauldron of Everything"),
    ("FTD", "ftd", "Fizban's Treasury of Dragons"),
    ("SCC", "scc", "Strixhaven: A Curriculum of Chaos"),
    ("EGW", "egw", "Explorer's Guide to Wildemount"),
    ("AI", "ai", "Acquisitions Incorporated"),
    ("GGR", "ggr", "Guildmasters' Guide to Ravnica"),
    ("IDRotF", "idrotf", "Icewind Dale: Rime of the Frostmaiden"),
    ("AAG", "aag", "Astral Adventurer's Guide"),
    ("SatO", "sato", "Sigil and the Outlands"),
    ("BMT", "bmt", "The Book of Many Things"),
    ("FRHoF", "frhof", "Forgotten Realms: Heroes of Faerûn"),
    ("EFA", "efa", "Eberron: Forge of the Artificer"),
]
ORDINALS = {1: "1st", 2: "2nd", 3: "3rd"}


def to_markdown(html: str) -> str:
    """The catalogue's descriptions (paragraphs, bold, italics) as the rules text archetypes keep."""
    text = re.sub(r"<strong><em>(.+?)</em></strong>", r"***\1***", html, flags=re.S)
    text = re.sub(r"<strong>(.+?)</strong>", r"**\1**", text, flags=re.S)
    text = re.sub(r"<em>(.+?)</em>", r"*\1*", text, flags=re.S)
    paragraphs = [re.sub(r"\s*\n\s*", " ", p).strip() for p in re.findall(r"<p>(.*?)</p>", text, flags=re.S)]
    out = "\n\n".join(p for p in paragraphs if p) or re.sub(r"<[^>]+>", "", text).strip()
    return out.replace("&amp;", "&").replace("&lt;", "<").replace("&gt;", ">").replace("&quot;", '"').replace("&#39;", "'")


def level_line(spell: dict) -> str:
    level, school = int(spell["level"]), spell["school"]
    line = f"{school} cantrip" if level == 0 else f"{ORDINALS.get(level, f'{level}th')}-level {school}"
    return f"{line} (ritual)" if spell.get("ritual") else line


# A sigil's intents in a player's words (the builder's "Purpose" filter)
PURPOSES = {"Burst": "Damage", "Protection": "Protection and healing", "Creation": "Creation and summoning",
            "Transformation": "Change", "Movement": "Movement", "Knowledge": "Knowledge", "Influence": "Influence"}


def slim_sigil(params: dict) -> dict:
    style = {k: (round(v, 4) if isinstance(v, float) else v) for k, v in (params.get("style") or {}).items()}
    return {"school": params.get("school"), "essence_top": params.get("essence_top") or [],
            "intent_top": params.get("intent_top") or [], "reach": params.get("reach"), "flow": params.get("flow"),
            "ornamentation": params.get("ornamentation") or {}, "style": style}


def entry(spell: dict, module: str) -> dict:
    level = int(spell["level"])
    concentration = str(spell.get("duration") or "").lower().startswith("concentration")
    tags = [*spell.get("classes", []), f"level_{level}", spell["school"].lower()]
    if spell.get("ritual"):
        tags.append("ritual")
    if concentration:
        tags.append("concentration")
    # What the spell is (its sigil's symbols): searched like any tag ("fire", "protection", "reach_far")
    sigil = spell.get("sigil_params") or {}
    tags += [name.lower() for name in [*(sigil.get("essence_top") or []), *(sigil.get("intent_top") or [])]]
    tags += [f"{kind}_{sigil[kind]}" for kind in ("reach", "flow") if sigil.get(kind)]
    return {
        "key": f"sp{spell['id']}", "name": spell["name"][:60], "category": CATEGORY, "module": module,
        "description": level_line(spell), "max_level": 1, "variables": [], "text": to_markdown(spell["description"]),
        "tags": tags, "cost": 1, "activation": spell.get("casting_time") or "",
        "data": {"id": spell["id"], "level": level, "school": spell["school"], "casting_time": spell.get("casting_time") or "",
                 "range": spell.get("range") or "", "components": spell.get("components") or "",
                 "duration": spell.get("duration") or "", "classes": spell.get("classes") or [],
                 "ritual": bool(spell.get("ritual")), "concentration": concentration,
                 "book": spell.get("book_source"), "page": spell.get("book_page"),
                 "valyrian": spell.get("valyrian") or None, "sigil": slim_sigil(spell.get("sigil_params") or {}),
                 # What its sigil draws, to narrow a list by: what the spell is for and what it is made of
                 "purpose": list(sigil.get("intent_top") or []), "essence": list(sigil.get("essence_top") or [])},
    }


def build() -> dict:
    spells = json.loads(CATALOGUE.read_text(encoding="utf-8"))["spells"]
    modules = {name: key for name, key, _ in BOOKS}
    unknown = sorted({s.get("book_source") for s in spells} - set(modules))
    if unknown:
        raise SystemExit(f"Books the pack has no module for: {unknown} (add them to BOOKS)")
    entries = [entry(s, modules[s["book_source"]]) for s in sorted(spells, key=lambda s: (s["name"].lower(), s["id"]))]
    counts = {key: sum(1 for e in entries if e["module"] == key) for _, key, _ in BOOKS}
    body = json.dumps(entries, ensure_ascii=False, sort_keys=True)
    return {
        "format": "sagacraft.pack", "key": "dnd_spells", "name": "D&D spells",
        # The version changes with the entries: browsers keep a pack by its version
        "version": hashlib.sha256(body.encode("utf-8")).hexdigest()[:12],
        "description": "The spells of Dungeons & Dragons fifth edition, book by book, each with the sigil it is drawn as.",
        "categories": [{"key": CATEGORY, "name": "Spell", "book": True, "sigil": "sigil", "order": "level", "facts": [
            {"key": "casting_time", "name": "Casting time"}, {"key": "range", "name": "Range"},
            {"key": "components", "name": "Components"}, {"key": "duration", "name": "Duration"},
            {"key": "book", "name": "Book"}],
            "filters": [{"key": "level", "name": "Level", "names": {"0": "Cantrip"}}, {"key": "school", "name": "School"},
                        {"key": "purpose", "name": "Purpose", "names": PURPOSES}, {"key": "essence", "name": "Essence"},
                        {"key": "book", "name": "Book"}]}],
        "modules": [{"key": key, "name": name, "group": "Spell books",
                     "description": f"{counts[key]} spell{'' if counts[key] == 1 else 's'}.",
                     "declaration": f"I own {name} and use its spells here for my own table."}
                    for _, key, name in BOOKS if counts[key]],
        "entries": entries,
    }


def main() -> None:
    pack = build()
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(pack, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8", newline="\n")
    print(f"{OUT.name}: {len(pack['entries'])} spells, version {pack['version']}, {OUT.stat().st_size / 1e6:.2f} MB")
    for module in pack["modules"]:
        print(f"  {module['key']:8} {module['name']}: {module['description']}")


if __name__ == "__main__":
    main()
