"""Authored sigil vectors: what an AI reading a spell says it is made of, kept beside the spell data.

A spell's sigil is drawn from its `sigil_params` (database/spells/processed/spells.json). Their judgment parts are
**authored** by the most capable AI at hand, which reads the spell and says what it is (PROMPT.md, beside the store):

    essence   how much of each essence the spell is made of      weights 1-10 for the ones that apply
    intent    what the spell is for                              weights 1-10 for the ones that apply
    reach     how far it acts                                    touch | close | medium | far | unlimited
    flow      how its effect spreads                             point | projectile | line | cone | burst | wall | aura | chain

Everything else is worked out from those by code, the same for every spell (`derive`): the two vectors over every
symbol (the weights with a small floor under the symbols left out, summing to 1), their statistics, the symbols drawn
(`essence_top`, `intent_top`), the three noises, the five random factors and the colours.

The store (database/spells/authored/vectors.json) keeps one entry per spell id, with the **fingerprint** of the spell
text it was made from and of the symbol definitions it was made against. `review` compares the catalogue with the
store: spells with no entry, spells whose text changed, entries made against other symbol definitions, entries whose
spell is gone. `work_batches` turns what needs doing into files an AI answers; `apply_answers` checks the answers and
keeps them.

The embedding model (lib/sigil_params.py, `SigilEmbedder`) is the fallback for a spell with no entry. It is to be
improved: it will serve the spells nobody authored a vector for, such as the ones users will make.

Plain Python: no third-party package.
"""
from __future__ import annotations

import hashlib
import html
import json
import re
from pathlib import Path

from .sigil_params import calculate_rand_factors, calculate_vector_stats

FORMAT = 1
REACHES = ("touch", "close", "medium", "far", "unlimited")
FLOWS = ("point", "projectile", "line", "cone", "burst", "wall", "aura", "chain")
MAX_WEIGHT = 10.0
MAX_LISTED = {"essence": 6, "intent": 4}
# What of a spell an author reads: a change in any of these makes its vector stale
TEXT_FIELDS = ("name", "level", "school", "casting_time", "range", "components", "duration", "ritual", "description")
# How authored weights become vectors and symbols (process_params.json "authored" overrides these)
DEFAULTS = {
    "floor": 0.25,            # the weight under every symbol the author left out (a vector has no zero)
    "essence_top_ratio": 0.5,  # a symbol is drawn when its weight is at least this share of the strongest one's
    "intent_top_ratio": 0.5,
    "essence_top_max": 3,     # ... and at most this many are
    "intent_top_max": 2,
    "noise_gain": 0.3,        # how much the vectors move the noises from the school's base
}


class AuthoredError(ValueError):
    pass


def store_dir(root_dir) -> Path:
    return Path(root_dir) / "database" / "spells" / "authored"


def store_path(root_dir) -> Path:
    return store_dir(root_dir) / "vectors.json"


def work_dir(root_dir) -> Path:
    return store_dir(root_dir) / "work"


def plain(text) -> str:
    """A spell's text as an author reads it: no markup, single spaces."""
    text = html.unescape(str(text or ""))
    text = re.sub(r"<(br|/p|/li|/tr|/h\d)[^>]*>", "\n", text, flags=re.IGNORECASE)
    text = re.sub(r"<[^>]+>", " ", text)
    return "\n".join(line for line in (re.sub(r"\s+", " ", raw).strip() for raw in text.split("\n")) if line)


def spell_text(spell: dict) -> dict:
    """What an author is given of a spell."""
    out = {field: spell.get(field) for field in TEXT_FIELDS}
    out["description"] = plain(spell.get("description"))
    out["ritual"] = bool(spell.get("ritual"))
    out["level"] = int(spell.get("level") or 0)
    return out


def _hash(value) -> str:
    return hashlib.sha256(json.dumps(value, sort_keys=True, ensure_ascii=False).encode("utf-8")).hexdigest()[:16]


def fingerprint(spell: dict) -> str:
    """The spell text a vector was made from."""
    return _hash(spell_text(spell))


def load_symbols(root_dir) -> dict:
    """The symbols an author chooses from: {"Essence": [{name, description, associated, not_associated}], "Intent",
    "Flow", "Reach"}."""
    path = Path(root_dir) / "database" / "sigils" / "symbols_definitions.json"
    raw = json.loads(path.read_text(encoding="utf-8"))
    out = {}
    for category in ("Essence", "Intent", "Flow", "Reach"):
        out[category] = [{"name": s["name"], "description": s["definitions"].get("description", ""),
                          "associated": s["definitions"].get("associated", []),
                          "not_associated": s["definitions"].get("not_associated", [])}
                         for s in raw[category]["symbols"]]
    return out


def symbols_fingerprint(symbols: dict) -> str:
    """The symbol definitions a vector was made against (names and what each means)."""
    return _hash({category: [[s["name"], s["description"]] for s in entries] for category, entries in symbols.items()})


def names(symbols: dict, category: str) -> list[str]:
    return [s["name"] for s in symbols[category]]


def load_store(root_dir) -> dict:
    """{spell id (text): entry}."""
    path = store_path(root_dir)
    if not path.exists():
        return {}
    data = json.loads(path.read_text(encoding="utf-8"))
    return dict(data.get("vectors") or {})


def save_store(root_dir, vectors: dict) -> Path:
    path = store_path(root_dir)
    path.parent.mkdir(parents=True, exist_ok=True)
    ordered = {key: vectors[key] for key in sorted(vectors, key=lambda k: (len(k), k))}
    lines = ["{", f'  "format": {FORMAT},', '  "vectors": {']
    items = list(ordered.items())
    for index, (key, entry) in enumerate(items):  # one spell a line: a change is one line of a diff
        comma = "," if index < len(items) - 1 else ""
        lines.append(f"    {json.dumps(key)}: {json.dumps(entry, ensure_ascii=False)}{comma}")
    lines += ["  }", "}", ""]
    path.write_text("\n".join(lines), encoding="utf-8", newline="\n")
    return path


# -- answers -------------------------------------------------------------------


def _weights(raw, allowed: list[str], label: str, who: str) -> dict:
    if not isinstance(raw, dict) or not raw:
        raise AuthoredError(f"{who}: {label} needs at least one weight")
    out = {}
    for name, value in raw.items():
        if name not in allowed:
            raise AuthoredError(f"{who}: unknown {label} {name!r}")
        if isinstance(value, bool) or not isinstance(value, (int, float)) or not 0 < value <= MAX_WEIGHT:
            raise AuthoredError(f"{who}: {label} {name}: a weight over 0, up to {MAX_WEIGHT:g}")
        out[name] = round(float(value), 2)
    if len(out) > MAX_LISTED[label]:
        raise AuthoredError(f"{who}: at most {MAX_LISTED[label]} {label} weights (only what the spell really is)")
    top = max(out.values())
    if top < MAX_WEIGHT:  # the strongest is the measure of the rest
        out = {name: round(value * MAX_WEIGHT / top, 2) for name, value in out.items()}
    # strongest first, then the symbols' own order
    return dict(sorted(out.items(), key=lambda item: (-item[1], allowed.index(item[0]))))


def clean_answer(raw, symbols: dict) -> dict:
    """One answer of an author, checked: {essence, intent, reach, flow, note}."""
    if not isinstance(raw, dict):
        raise AuthoredError("An answer is an object")
    who = f"{raw.get('name') or ''} ({raw.get('id')})".strip()
    reach, flow = str(raw.get("reach") or "").strip().lower(), str(raw.get("flow") or "").strip().lower()
    if reach not in REACHES:
        raise AuthoredError(f"{who}: reach is one of {list(REACHES)}")
    if flow not in FLOWS:
        raise AuthoredError(f"{who}: flow is one of {list(FLOWS)}")
    return {"essence": _weights(raw.get("essence"), names(symbols, "Essence"), "essence", who),
            "intent": _weights(raw.get("intent"), names(symbols, "Intent"), "intent", who),
            "reach": reach, "flow": flow, "note": " ".join(str(raw.get("note") or "").split())[:240]}


def apply_answers(root_dir, spells: list[dict], answers: list, by: str, on: str) -> dict:
    """Answers checked and kept. All of them or none: returns {"kept": n, "problems": [...]} (problems: nothing
    was kept)."""
    symbols = load_symbols(root_dir)
    stamp = symbols_fingerprint(symbols)
    by_id = {str(spell["id"]): spell for spell in spells}
    vectors = load_store(root_dir)
    problems, seen = [], set()
    for raw in answers:
        try:
            key = str(raw.get("id")) if isinstance(raw, dict) else ""
            spell = by_id.get(key)
            if spell is None:
                raise AuthoredError(f"No spell with id {key!r}")
            if key in seen:
                raise AuthoredError(f"{spell['name']} ({key}): answered twice")
            seen.add(key)
            entry = clean_answer({**raw, "name": spell["name"]}, symbols)
            vectors[key] = {"name": spell["name"], **entry, "text": fingerprint(spell), "symbols": stamp, "by": by, "on": on}
        except AuthoredError as exc:
            problems.append(str(exc))
    if problems:
        return {"kept": 0, "problems": problems}
    save_store(root_dir, vectors)
    return {"kept": len(seen), "problems": []}


# -- what needs an author ------------------------------------------------------


def review(root_dir, spells: list[dict]) -> dict:
    """The catalogue against the store: {"missing", "changed", "symbols", "gone", "current"}, each a list of
    {id, name} (gone: entries whose spell is no longer in the catalogue)."""
    symbols = load_symbols(root_dir)
    stamp = symbols_fingerprint(symbols)
    vectors = load_store(root_dir)
    out = {"missing": [], "changed": [], "symbols": [], "gone": [], "current": []}
    ids = set()
    for spell in spells:
        key = str(spell["id"])
        ids.add(key)
        entry = vectors.get(key)
        row = {"id": spell["id"], "name": spell["name"]}
        if entry is None:
            out["missing"].append(row)
        elif entry.get("text") != fingerprint(spell):
            out["changed"].append(row)
        elif entry.get("symbols") != stamp:
            out["symbols"].append(row)
        else:
            out["current"].append(row)
    out["gone"] = [{"id": key, "name": entry.get("name", "")} for key, entry in vectors.items() if key not in ids]
    return out


def work_batches(root_dir, spells: list[dict], todo_ids: set, size: int = 80) -> list[Path]:
    """The spells to author, as files an AI answers (database/spells/authored/work/batch_NN.json, with the symbols
    it chooses from). Older work files are removed first."""
    folder = work_dir(root_dir)
    folder.mkdir(parents=True, exist_ok=True)
    for old in folder.glob("batch_*.json"):
        old.unlink()
    symbols = load_symbols(root_dir)
    todo = [spell for spell in spells if str(spell["id"]) in todo_ids]
    paths = []
    for index in range(0, len(todo), size):
        number = index // size + 1
        path = folder / f"batch_{number:02d}.json"
        path.write_text(json.dumps({
            "answer_file": f"answer_{number:02d}.json",
            "symbols": symbols,
            "spells": [{"id": spell["id"], **spell_text(spell)} for spell in todo[index:index + size]],
        }, indent=1, ensure_ascii=False), encoding="utf-8", newline="\n")
        paths.append(path)
    return paths


# -- from an entry to sigil_params ----------------------------------------------


def settings(process_params: dict) -> dict:
    return {**DEFAULTS, **(process_params.get("authored") or {})}


def vector(weights: dict, all_names: list[str], floor: float) -> dict:
    """Authored weights as a vector over every symbol, summing to 1."""
    raw = {name: float(weights.get(name, 0.0)) + floor for name in all_names}
    total = sum(raw.values())
    return {name: value / total for name, value in raw.items()}


def top(weights: dict, ratio: float, most: int) -> list[str]:
    """The symbols drawn: the strongest, then those at least `ratio` of it, `most` at most."""
    ordered = sorted(weights.items(), key=lambda item: -item[1])
    strongest = ordered[0][1]
    return [name for name, value in ordered if value >= strongest * ratio][:max(1, most)]


def _noise(school: str, essence: dict, intent: dict, config: dict, gain: float) -> float:
    """The school's base moved by what the spell is: the model's formula (calculate_noise_parameter) with the
    vectors' part scaled, as an authored vector is far more decided than the model's nearly flat ones."""
    shift = sum(value * config["essence_factors"][name] for name, value in essence.items())
    shift += sum(value * config["intent_factors"][name] for name, value in intent.items())
    return max(0.0, min(1.0, config["school_base"][school] + gain * shift))


def derive(spell: dict, entry: dict, symbols: dict, process_params: dict) -> dict:
    """An entry as the sigil parameters the catalogue keeps (the shape lib/sigil_params.build_spells_sigil_params
    gives for one spell)."""
    conf = settings(process_params)
    essence = vector(entry["essence"], names(symbols, "Essence"), conf["floor"])
    intent = vector(entry["intent"], names(symbols, "Intent"), conf["floor"])
    school = spell["school"]
    return {
        "essence": essence,
        "intent": intent,
        "essence_stats": calculate_vector_stats(essence),
        "intent_stats": calculate_vector_stats(intent),
        "essence_top": top(entry["essence"], conf["essence_top_ratio"], conf["essence_top_max"]),
        "intent_top": top(entry["intent"], conf["intent_top_ratio"], conf["intent_top_max"]),
        **{key: _noise(school, essence, intent, process_params[key], conf["noise_gain"])
           for key in ("vector_noise", "angle_noise", "position_noise")},
        "rand_factors": calculate_rand_factors(school, spell["name"], essence, intent, entry["reach"], entry["flow"]),
        "reach": entry["reach"],
        "flow": entry["flow"],
    }


def usable(entry, symbols: dict) -> bool:
    """An entry the current symbols can still read (a stale one is used until it is authored again)."""
    try:
        clean_answer(entry, symbols)
        return True
    except AuthoredError:
        return False
