"""Sigils for the Twilight Interview spells (plan 137).

The book's spells aren't in the spell catalogue, so their sigil vectors are kept here
(`twinterview_sigil_data/vectors.json`, one entry per spell archetype's key), authored like the catalogue's: by the
most capable AI at hand, following backend/sagacraft/spellbook/database/spells/authored/PROMPT.md ("Spells of
another book"). An entry also names the spell's **school**, which the book doesn't have and a sigil's frame needs:

    {"spell_pyre": {"name", "text": <fingerprint of the name and text it was written for>, "school",
                    "essence": {symbol: weight}, "intent": {...}, "reach", "flow", "note", "by", "on"}}

The generator (build_twinterview_template.py) gives each spell that has a current entry its sigil (`data.sigil`,
the shape the D&D spells pack keeps), at a level from its Dominion rank. A spell with no entry, or whose name or
text changed since, is left without and listed: `--sigils` writes the work file, `--apply-sigils` keeps the answers.
"""
from __future__ import annotations

import datetime
import hashlib
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent / "sagacraft" / "spellbook"
STORE = HERE / "twinterview_sigil_data" / "vectors.json"
WORK = HERE / "twinterview_sigil_data" / "work.json"
CATEGORY = "spell"
SIGIL_KEY = "sigil"
# A sigil's frame is richer by level (0 to 9); a spell's is its Dominion rank's (I to V), a cantrip's the plainest
RANK_LEVELS = (1, 3, 5, 7, 9)

if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from lib import authored, catalog  # noqa: E402
from lib.spells import _default_sigil_params  # noqa: E402


def schools() -> list[str]:
    """The schools a sigil has a frame for."""
    raw = json.loads((ROOT / "database" / "sigils" / "symbols_definitions.json").read_text(encoding="utf-8"))
    return [school["name"] for school in raw["School"]["symbols"]]


def fingerprint(archetype: dict) -> str:
    return hashlib.sha256(f"{archetype['name']}\n{archetype.get('text') or ''}".encode("utf-8")).hexdigest()[:16]


def load() -> dict:
    return json.loads(STORE.read_text(encoding="utf-8")) if STORE.exists() else {}


def save(vectors: dict) -> None:
    STORE.parent.mkdir(parents=True, exist_ok=True)
    STORE.write_text(json.dumps(dict(sorted(vectors.items())), indent=1, ensure_ascii=False) + "\n", encoding="utf-8", newline="\n")


def level_of(archetype: dict) -> int:
    tags = archetype.get("tags") or []
    if "cantrip" in tags:
        return 0
    rank = next((int(tag[5:]) for tag in tags if tag.startswith("rank_") and tag[5:].isdigit()), 1)
    return RANK_LEVELS[max(1, min(len(RANK_LEVELS), rank)) - 1]


def spells_of(archetypes: list[dict]) -> list[dict]:
    return [a for a in archetypes if a.get("category") == CATEGORY]


def current(archetype: dict, vectors: dict, symbols: dict) -> dict | None:
    """The spell's entry when it was written for this name and text and the symbols still read it."""
    entry = vectors.get(archetype["key"])
    if not entry or entry.get("text") != fingerprint(archetype) or entry.get("school") not in schools():
        return None
    return entry if authored.usable(entry, symbols) else None


def sigil(archetype: dict, entry: dict, symbols: dict, process_params: dict) -> dict:
    """What the spell's sigil is drawn from, as an archetype's data keeps it."""
    spell = {"name": archetype["name"], "school": entry["school"], "sigil_params": _default_sigil_params(entry["school"])}
    catalog._set_sigil(spell, authored.derive(spell, entry, symbols, process_params), process_params, "authored")
    return {**catalog.slim_sigil(spell["sigil_params"]), "level": level_of(archetype)}


def attach(archetypes: list[dict]) -> list[str]:
    """Give each spell with a current entry its sigil; the names of those left without."""
    vectors, symbols = load(), authored.load_symbols(ROOT)
    process_params = catalog._load_process_params(ROOT)
    without = []
    for archetype in spells_of(archetypes):
        entry = current(archetype, vectors, symbols)
        if entry is None:
            without.append(archetype["name"])
        else:
            archetype["data"] = {**(archetype.get("data") or {}), SIGIL_KEY: sigil(archetype, entry, symbols, process_params)}
    return without


def work(archetypes: list[dict]) -> int:
    """The spells to author, as a work file. Returns how many."""
    vectors, symbols = load(), authored.load_symbols(ROOT)
    todo = [{"key": a["key"], "name": a["name"], "dominion": a.get("description") or "", "activation": a.get("activation") or "",
             "text": a.get("text") or ""} for a in spells_of(archetypes) if current(a, vectors, symbols) is None]
    if todo:
        WORK.parent.mkdir(parents=True, exist_ok=True)
        WORK.write_text(json.dumps({"answer_file": "answers.json", "schools": schools(), "spells": todo},
                                   indent=1, ensure_ascii=False) + "\n", encoding="utf-8", newline="\n")
    return len(todo)


def apply(archetypes: list[dict], path: Path, by: str) -> int:
    """Keep an author's answers ([{key, school, essence, intent, reach, flow, note}]): all of them or none."""
    symbols = authored.load_symbols(ROOT)
    by_key = {a["key"]: a for a in spells_of(archetypes)}
    answers = json.loads(path.read_text(encoding="utf-8"))
    vectors, problems = load(), []
    for answer in answers if isinstance(answers, list) else []:
        archetype = by_key.get(str((answer or {}).get("key")))
        if archetype is None:
            problems.append(f"{(answer or {}).get('key')!r}: not one of the book's spells")
            continue
        school = str(answer.get("school") or "")
        if school not in schools():
            problems.append(f"{archetype['name']}: school is one of {schools()}")
            continue
        try:
            cleaned = authored.clean_answer({**answer, "id": archetype["key"], "name": archetype["name"]}, symbols)
        except authored.AuthoredError as exc:
            problems.append(str(exc))
            continue
        vectors[archetype["key"]] = {"name": archetype["name"], "text": fingerprint(archetype), "school": school, **cleaned,
                                     "by": by, "on": datetime.date.today().isoformat()}
    if problems or not isinstance(answers, list):
        raise SystemExit("Nothing kept:\n  " + "\n  ".join(problems or ["the answer file is a list of answers"]))
    save(vectors)
    return len(answers)
