"""A contact sheet of sigils: the spells named, drawn side by side by the app's own sigil player, each with what it
was drawn from. For looking at what the sigil vectors and the sigil art give (docs/concepts/sigils.md).

    python backend/scripts/sigil_sheet.py Fireball Shield "Cure Wounds"     these spells (a part of a name will do)
    python backend/scripts/sigil_sheet.py --school Evocation --level 3      every spell of a school and level
    python backend/scripts/sigil_sheet.py --sample 24                       a spread over schools and levels
    python backend/scripts/sigil_sheet.py --at 9 Fireball                   cast with a slot of this level
    python backend/scripts/sigil_sheet.py --levels Fireball Shield          each spell at every level from its own to 9
    python backend/scripts/sigil_sheet.py --template dnd_twinterview_lite   a template's own spells (rulesets/<key>.json)

Writes `sheet.html` and `sigil.html` in --out (default: backend/sigil_sheet/, not kept in the repository): open
sheet.html in a browser. A browser draws 16 sigils at once at most (each is a WebGL canvas), so a longer list goes on
several sheets (`sheet_2.html`...), linked from one another.
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "sagacraft"))

from services import spellbook_page  # noqa: E402

PER_SHEET = 15  # under the browsers' limit of WebGL canvases alive at once

SHEET = """<!doctype html>
<html><head><meta charset="utf-8"><title>Sigils</title>
<style>
  body { margin: 0; background: #0b0b10; color: #d8d8e0; font: 12px/1.35 system-ui, sans-serif; }
  .grid { display: grid; grid-template-columns: repeat(__COLUMNS__, 1fr); gap: 6px; padding: 6px; }
  .cell { background: #000; border: 1px solid #23232e; border-radius: 6px; overflow: hidden; }
  .cell iframe { display: block; width: 100%; aspect-ratio: 1; border: 0; background: #000; }
  .cell div { padding: 4px 6px 6px; }
  .cell b { display: block; font-size: 13px; color: #fff; }
  .cell i { color: #9a9ab0; font-style: normal; }
  nav { padding: 8px 8px 0; } nav a { color: #9ab; margin-right: 10px; } nav b { margin-right: 10px; }
</style></head><body>
<nav>__NAV__</nav>
<div class="grid" id="grid"></div>
<script>
const CASTS = __CASTS__;
const grid = document.getElementById('grid');
const frames = [];
CASTS.forEach((cast, index) => {
  const cell = document.createElement('div');
  cell.className = 'cell';
  const frame = document.createElement('iframe');
  frame.src = 'sigil.html';
  const text = document.createElement('div');
  text.innerHTML = '<b></b><i></i>';
  text.querySelector('b').textContent = cast.title;
  text.querySelector('i').textContent = cast.line;
  cell.append(frame, text);
  grid.append(cell);
  frames.push(frame);
});
window.addEventListener('message', (event) => {
  const index = frames.findIndex((frame) => frame.contentWindow === event.source);
  if (index < 0) return;
  const type = (event.data || {}).type;
  if (type === 'sc.ready') event.source.postMessage({ type: 'sc.boot', mode: 'sigil', state: {} }, '*');
  if (type === 'sc.player') {
    const cast = CASTS[index];
    event.source.postMessage({ type: 'sc.cast', id: index, spell: cast.spell, level: cast.level, animate: __ANIMATE__, particles: false, seconds: 36000 }, '*');
  }
});
</script></body></html>
"""


def _line(spell: dict) -> str:
    params = spell["sigil_params"]
    return (f"{spell['school']} {spell['level']} · {' + '.join(params['essence_top'])} · "
            f"{' + '.join(params['intent_top'])} · {params['reach']} / {params['flow']}")


def template_spells(key: str) -> list[dict]:
    """A template's own archetypes that have a sigil (what their category says draws one), as spells to draw."""
    from domain import template_parts

    path = HERE.parent / "sagacraft" / "rulesets" / f"{key}.json"
    doc = template_parts.flat(json.loads(path.read_text(encoding="utf-8")))
    keys = {c["key"]: c["sigil"] for c in doc.get("archetype_categories") or [] if c.get("sigil")}
    out = []
    for archetype in doc.get("archetypes") or []:
        data = archetype.get("data") or {}
        sigil = data.get(keys.get(archetype.get("category"), ""))
        if isinstance(sigil, dict) and sigil.get("essence_top"):
            level = sigil.get("level", data.get("level", 0))
            out.append({"id": archetype["key"], "name": archetype["name"], "level": int(level or 0),
                        "school": sigil.get("school") or data.get("school") or "", "sigil_params": sigil})
    return out


def pick(spells: list[dict], args) -> list[dict]:
    if args.sample:
        by = {}
        for spell in sorted(spells, key=lambda s: (s["level"], s["school"], s["name"])):
            by.setdefault((spell["school"], spell["level"]), []).append(spell)
        keys = sorted(by)
        step = max(1, len(keys) // args.sample)
        return [by[key][len(by[key]) // 2] for key in keys[::step]][:args.sample]
    out, seen = [], set()
    for spell in spells:
        named = any(name.lower() == spell["name"].lower() for name in args.names) or \
            any(name.lower() in spell["name"].lower() for name in args.names if len(name) > 3 and not _exact(spells, name))
        if args.names and not named:
            continue
        if args.school and spell["school"].lower() != args.school.lower():
            continue
        if args.level is not None and spell["level"] != args.level:
            continue
        if not args.names and not args.school and args.level is None and not args.template:
            continue
        if spell["name"] in seen and not args.editions:
            continue
        seen.add(spell["name"])
        out.append(spell)
    order = {name.lower(): index for index, name in enumerate(args.names)}
    if args.template and not args.names:
        return out  # the template's own order (a book's chapters)
    return sorted(out, key=lambda s: (order.get(s["name"].lower(), len(order)), s["level"], s["name"]))


def _exact(spells: list[dict], name: str) -> bool:
    return any(name.lower() == spell["name"].lower() for spell in spells)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("names", nargs="*")
    parser.add_argument("--school")
    parser.add_argument("--level", type=int)
    parser.add_argument("--sample", type=int, default=0)
    parser.add_argument("--at", type=int, help="the slot's level the spells are cast with")
    parser.add_argument("--levels", action="store_true", help="each spell at every level from its own to 9")
    parser.add_argument("--editions", action="store_true", help="every edition of a spell, not only the first")
    parser.add_argument("--template", help="draw a template's own spells (its key) instead of the catalogue's")
    parser.add_argument("--columns", type=int, default=5)
    parser.add_argument("--animate", action="store_true", help="draw the sigils in, as when cast")
    parser.add_argument("--out", default=str(HERE.parent / "sigil_sheet"))
    args = parser.parse_args()
    chosen = pick(template_spells(args.template) if args.template else spellbook_page.spells(), args)
    if not chosen:
        print("No such spell.")
        return 1
    casts = [{"title": f"{spell['name']} at {level}" if args.levels else spell["name"], "line": _line(spell), "level": level,
              "spell": {key: spell[key] for key in ("id", "name", "level", "school", "sigil_params")}}
             for spell in chosen
             for level in (range(spell["level"], 10) if args.levels else [args.at if args.at is not None else spell["level"]])]
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    (out / "sigil.html").write_text(spellbook_page.page("sigil")[0], encoding="utf-8")
    for old in out.glob("sheet*.html"):
        old.unlink()
    pages = [casts[index:index + PER_SHEET] for index in range(0, len(casts), PER_SHEET)]
    names = ["sheet.html"] + [f"sheet_{number}.html" for number in range(2, len(pages) + 1)]
    for number, page in enumerate(pages):
        nav = "".join(f"<b>{i + 1}</b>" if i == number else f'<a href="{names[i]}">{i + 1}</a>' for i in range(len(pages)))
        sheet = SHEET.replace("__COLUMNS__", str(args.columns)).replace("__ANIMATE__", "true" if args.animate else "false")
        sheet = sheet.replace("__NAV__", nav if len(pages) > 1 else "")
        sheet = sheet.replace("__CASTS__", json.dumps(page, ensure_ascii=False).replace("</", "<\\/"))
        (out / names[number]).write_text(sheet, encoding="utf-8")
    print(f"{len(casts)} sigils on {len(pages)} sheet(s): {out / 'sheet.html'}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
