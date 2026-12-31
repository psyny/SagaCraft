"""Packs (plan 121): big shared lists of archetypes (a game's spells), kept once for the whole app.

A Saga template names the packs it reads (`"packs": [key]`); the entries whose module is on join the Saga's
archetypes when its template is read (domain/modules.py). They are never copied into a Saga's document, and members'
browsers get them from one file that never changes for a version (`/api/packs/{key}`), not with each Saga's ruleset.

A pack file (`backend/sagacraft/packs/<key>.json`):

    {"format": "sagacraft.pack", "key", "name", "version", "description",
     "categories": [{"key", "name", "hidden"?}],          # the archetype categories its entries are in
     "modules": [{"key", "name", ...}],                   # the modules its entries are tagged with (for templates)
     "entries": [{...an archetype, "module": key, "data": {...}}]}

Pack files are generated (backend/scripts/): change the generator, never the JSON.
"""
from __future__ import annotations

import json
from pathlib import Path

PACK_DIR = Path(__file__).resolve().parent.parent / "packs"
FORMAT = "sagacraft.pack"
_PACKS: dict[str, dict] | None = None


class PackError(ValueError):
    pass


def read(raw: dict) -> dict:
    """A pack, checked just enough to be read (its entries are checked as archetypes by the templates reading it)."""
    if not isinstance(raw, dict) or raw.get("format") != FORMAT:
        raise PackError("Not a pack file")
    key, entries = raw.get("key"), raw.get("entries")
    if not isinstance(key, str) or not key or not isinstance(entries, list):
        raise PackError("A pack needs a key and its entries")
    out = []
    for entry in entries:
        if not isinstance(entry, dict) or not entry.get("key"):
            raise PackError(f"{key}: an entry needs a key")
        out.append({**entry, "pack": key})
    return {"key": key, "name": str(raw.get("name") or key), "version": str(raw.get("version") or "1"),
            "description": str(raw.get("description") or ""), "categories": list(raw.get("categories") or []),
            "modules": list(raw.get("modules") or []), "entries": out}


def load(directory: Path = PACK_DIR) -> dict[str, dict]:
    packs = {}
    for path in sorted(directory.glob("*.json")) if directory.is_dir() else []:
        pack = read(json.loads(path.read_text(encoding="utf-8")))
        packs[pack["key"]] = pack
    return packs


def all_packs() -> dict[str, dict]:
    """The app's packs, read once."""
    global _PACKS
    if _PACKS is None:
        _PACKS = load()
    return _PACKS


def get(key: str) -> dict | None:
    return all_packs().get(key)
