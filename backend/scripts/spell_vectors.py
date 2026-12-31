"""The spells' sigil vectors (backend/sagacraft/spellbook/lib/authored.py): what needs an author, the work files an
AI answers, keeping its answers, and rebuilding the catalogue and the spells pack from them.

    python backend/scripts/spell_vectors.py check            reads the spell data again, says what needs authoring
                                                             and writes the work files
    python backend/scripts/spell_vectors.py check --all      work files for every spell (authoring them all again)
    python backend/scripts/spell_vectors.py apply [files]    keep the answers (default: every work/answer_*.json)
    python backend/scripts/spell_vectors.py build            the catalogue, the spells pack and the authored examples
                                                             (authored/EXAMPLES.md), from the store
    python backend/scripts/spell_vectors.py review           every vector on one line, for an AI to look over
    python backend/scripts/spell_vectors.py doubts           entries that disagree with their spell's own words
                                                             (lib/doubts.py), as a work file to answer
    python backend/scripts/spell_vectors.py doubts --keep    the doubts left were looked at: don't ask again
    python backend/scripts/spell_vectors.py alike            different spells whose sigils draw the same symbols
                                                             (lib/alike.py), as a work file to answer
    python backend/scripts/spell_vectors.py alike --keep     the groups left were looked at: don't ask again
    python backend/scripts/spell_vectors.py show NAME        a spell's entry and what is drawn from it
    python backend/scripts/spell_vectors.py measure          how well a spell with no vector is estimated from the
                                                             authored ones (lib/learned.py)

The whole round: check, have the AI answer each work file following
backend/sagacraft/spellbook/database/spells/authored/PROMPT.md, apply, build.
"""
from __future__ import annotations

import argparse
import datetime
import json
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent / "sagacraft" / "spellbook"
sys.path.insert(0, str(ROOT))

from lib import alike as likeness, authored, doubts as doubting, examples, learned  # noqa: E402
from lib.catalog import build_spell_catalog, load_processed_spells  # noqa: E402

PROMPT = authored.store_dir(ROOT) / "PROMPT.md"


def _names(rows: list[dict], most: int = 12) -> str:
    shown = ", ".join(row["name"] for row in rows[:most])
    return shown + (f" and {len(rows) - most} more" if len(rows) > most else "")


def check(everything: bool, size: int) -> int:
    build_spell_catalog(ROOT)  # the catalogue as the raw spell data is now
    spells = load_processed_spells(ROOT)
    found = authored.review(ROOT, spells)
    print(f"{len(spells)} spells: {len(found['current'])} with a current vector.")
    for key, label in (("missing", "No vector yet"), ("changed", "The spell's text changed since its vector"),
                       ("symbols", "Made against other symbol definitions"), ("gone", "In the store, no longer a spell")):
        if found[key]:
            print(f"  {label} ({len(found[key])}): {_names(found[key])}")
    todo = {str(row["id"]) for key in ("missing", "changed", "symbols") for row in found[key]}
    if everything:
        todo = {str(spell["id"]) for spell in spells}
    if not todo:
        print("Nothing to author.")
        return 0
    paths = authored.work_batches(ROOT, spells, todo, size)
    print(f"\n{len(todo)} spells to author, in {len(paths)} work files: {paths[0].parent}")
    print(f"Have the AI answer each one following {PROMPT}, then run: spell_vectors.py apply, then: spell_vectors.py build")
    return 0


def apply(files: list[str], by: str) -> int:
    paths = [Path(f) for f in files] or sorted(authored.work_dir(ROOT).glob("answer_*.json"))
    if not paths:
        print("No answer files (work/answer_*.json).")
        return 1
    answers = []
    for path in paths:
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, ValueError) as exc:
            print(f"{path.name}: not readable JSON ({exc})")
            return 1
        rows = data.get("answers") if isinstance(data, dict) else data
        if not isinstance(rows, list):
            print(f"{path.name}: a list of answers, or {{\"answers\": [...]}}")
            return 1
        answers.extend(rows)
    result = authored.apply_answers(ROOT, load_processed_spells(ROOT), answers, by, datetime.date.today().isoformat())
    if result["problems"]:
        print(f"Nothing kept: {len(result['problems'])} problems.")
        for problem in result["problems"][:60]:
            print("  " + problem)
        return 1
    print(f"Kept {result['kept']} vectors in {authored.store_path(ROOT)}. Next: spell_vectors.py build")
    return 0


def build() -> int:
    path = build_spell_catalog(ROOT)
    spells = load_processed_spells(ROOT)
    sources: dict[str, int] = {}
    for spell in spells:
        source = spell["sigil_params"].get("source", "model")
        sources[source] = sources.get(source, 0) + 1
    print(f"{path.name}: {len(spells)} spells ({', '.join(f'{n} {s}' for s, n in sorted(sources.items()))})")
    print(f"{examples.write(ROOT, spells).name}: the authored examples the next author reads")
    return subprocess.call([sys.executable, str(HERE / "build_spell_pack.py")])


def review() -> int:
    """Every spell's vector on a line, for a look over the whole: the same kind of spell answered the same way."""
    vectors = authored.load_store(ROOT)
    rows = []
    for spell in sorted(load_processed_spells(ROOT), key=lambda s: (s["name"], s["id"])):
        entry = vectors.get(str(spell["id"]))
        if entry is None:
            continue
        rows.append({"id": spell["id"], "name": spell["name"], "level": spell["level"], "school": spell["school"],
                     "range": spell.get("range"), "duration": spell.get("duration"),
                     "essence": entry["essence"], "intent": entry["intent"], "reach": entry["reach"],
                     "flow": entry["flow"], "note": entry.get("note", "")})
    path = authored.work_dir(ROOT) / "review.json"
    path.parent.mkdir(parents=True, exist_ok=True)
    lines = ",\n".join(" " + json.dumps(row, ensure_ascii=False) for row in rows)
    path.write_text('{"answer_file": "answer_review.json", "spells": [\n' + lines + "\n]}\n", encoding="utf-8", newline="\n")
    print(f"{len(rows)} vectors: {path}")
    print(f"Have the AI review them following {PROMPT} (Reviewing), then run: spell_vectors.py apply, then: spell_vectors.py build")
    return 0


def doubts(keep: bool) -> int:
    """Entries that plain checks of the spell's words disagree with, for an author to look at again."""
    spells = sorted(load_processed_spells(ROOT), key=lambda s: (s["name"], s["id"]))
    vectors = authored.load_store(ROOT)
    if keep:
        marked = doubting.keep(vectors, spells)
        if marked:
            authored.save_store(ROOT, vectors)
        print(f"{marked} entries kept through their doubts.")
        return 0
    rows = []
    for spell in spells:
        entry = vectors.get(str(spell["id"]))
        asked = doubting.open_doubts(spell, entry) if entry else []
        if asked:
            rows.append({"id": spell["id"], **authored.spell_text(spell), "doubts": asked,
                         "entry": {key: entry[key] for key in ("essence", "intent", "reach", "flow", "note") if key in entry}})
            print(f"{spell['name']} ({spell['id']})")
            for doubt in asked:
                print(f"  {doubt}")
    if not rows:
        print("No doubts.")
        return 0
    path = authored.work_dir(ROOT) / "doubts.json"
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps({"answer_file": "answer_doubts.json", "spells": rows}, indent=1, ensure_ascii=False),
                    encoding="utf-8", newline="\n")
    print(f"\n{len(rows)} entries in doubt: {path}")
    print(f"Have the AI answer the ones to change following {PROMPT} (Doubts), then run: spell_vectors.py apply, "
          "spell_vectors.py doubts --keep, spell_vectors.py build")
    return 0


def alike(keep: bool) -> int:
    """Different spells whose sigils draw the same symbols, for an author to tell apart where their words allow."""
    spells = sorted(load_processed_spells(ROOT), key=lambda s: (s["name"], s["id"]))
    vectors = authored.load_store(ROOT)
    if keep:
        marked = likeness.keep(vectors, spells)
        if marked:
            authored.save_store(ROOT, vectors)
        print(f"{marked} entries kept as drawing alike.")
        return 0
    found = likeness.open_groups(spells, vectors)
    if not found:
        print("No spells draw alike.")
        return 0
    rows = []
    for key, group in found:
        print(f"{likeness.describe(key)}: {', '.join(dict.fromkeys(spell['name'] for spell in group))}")
        rows.append({"drawn": likeness.describe(key), "spells": [
            {"id": spell["id"], **authored.spell_text(spell),
             "entry": {field: vectors[str(spell["id"])][field] for field in ("essence", "intent", "reach", "flow", "note")
                       if field in vectors[str(spell["id"])]}}
            for spell in group]})
    path = authored.work_dir(ROOT) / "alike.json"
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps({"answer_file": "answer_alike.json", "groups": rows}, indent=1, ensure_ascii=False),
                    encoding="utf-8", newline="\n")
    print(f"\n{len(rows)} groups draw alike: {path}")
    print(f"Have the AI answer the entries to change following {PROMPT} (Alike), then run: spell_vectors.py apply, "
          "spell_vectors.py alike --keep, spell_vectors.py build")
    return 0


def measure() -> int:
    found = learned.measure(load_processed_spells(ROOT), authored.load_store(ROOT))
    print(f"{found['spells']} authored spells, each estimated from the others (its other editions left out):")
    for key, label in (("essence", "first essence"), ("essence_drawn", "first essence is one the author's sigil draws"),
                       ("intent", "first intent"), ("intent_drawn", "first intent is one the author's sigil draws"),
                       ("reach", "reach"), ("flow", "flow")):
        print(f"  {label:48} {found[key] * 100:5.1f} %")
    return 0


def show(name: str) -> int:
    spells = [s for s in load_processed_spells(ROOT) if name.lower() in s["name"].lower()]
    vectors = authored.load_store(ROOT)
    estimator = learned.Estimator(load_processed_spells(ROOT), vectors)
    for spell in spells[:8]:
        params = spell["sigil_params"]
        print(f"{spell['name']} ({spell['id']}, level {spell['level']} {spell['school']}, {params.get('source', 'model')})")
        entry = vectors.get(str(spell["id"]))
        guess = estimator.estimate(spell, without=spell["name"])
        if guess:
            print(f"  estimated: essence {guess['essence']} intent {guess['intent']} {guess['reach']}/{guess['flow']} - {guess['note']}")
        if entry:
            print(f"  authored: essence {entry['essence']} intent {entry['intent']} {entry['reach']}/{entry['flow']} - {entry.get('note', '')}")
        print(f"  drawn: essence {params['essence_top']} intent {params['intent_top']} reach {params['reach']} flow {params['flow']}")
        style = params["style"]
        print(f"  noise {style['vector_noise']:.2f} {style['angle_noise']:.2f} {style['position_noise']:.2f}  colours {style['color_1']} {style['color_2']} {style['color_3']}")
    return 0 if spells else 1


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    commands = parser.add_subparsers(dest="command", required=True)
    checking = commands.add_parser("check")
    checking.add_argument("--all", action="store_true")
    checking.add_argument("--size", type=int, default=80)
    applying = commands.add_parser("apply")
    applying.add_argument("files", nargs="*")
    applying.add_argument("--by", default="ai", help="which AI authored them (kept with each vector)")
    commands.add_parser("build")
    commands.add_parser("review")
    commands.add_parser("measure")
    doubting_ = commands.add_parser("doubts")
    doubting_.add_argument("--keep", action="store_true")
    alike_ = commands.add_parser("alike")
    alike_.add_argument("--keep", action="store_true")
    showing = commands.add_parser("show")
    showing.add_argument("name")
    args = parser.parse_args()
    if args.command == "check":
        return check(args.all, args.size)
    if args.command == "apply":
        return apply(args.files, args.by)
    if args.command == "build":
        return build()
    if args.command == "review":
        return review()
    if args.command == "measure":
        return measure()
    if args.command == "doubts":
        return doubts(args.keep)
    if args.command == "alike":
        return alike(args.keep)
    return show(args.name)


if __name__ == "__main__":
    sys.exit(main())
