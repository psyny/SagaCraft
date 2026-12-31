"""The spellbook's page (plan 122): one self-contained HTML document, made here from the spellbook's own template,
spells and sigil art (`backend/sagacraft/spellbook/`: its page, its data and the scripts that prepare them), with what
lets SagaCraft host it in a frame.

Two documents come from the same template:

- `book`: the whole spellbook (character, spells, catalogue, casting with sigils). The home page's Spellbook tool
  shows it; it holds the spells' text, so only signed-in accounts get it.
- `sigil`: the same code with no spell in it, showing only the sigil of a spell it is told to cast. The Stage's
  "EFX: abilities and spells" Set shows it; it holds only the sigil art.

The page never touches the browser's storage: what it would keep there goes through the frame's host
(`frontend/src/spellbook/frame.ts`). The host starts it with `sc.boot` {mode, state}; it answers `sc.ready` when it
can be started, `sc.state` {state} when what it keeps changed, and in `sigil` mode plays `sc.cast` and answers
`sc.done`. Nothing here runs at build time: the page is made when first asked and kept for the process.
"""
from __future__ import annotations

import hashlib
import json
import sys
import threading
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent / "spellbook"
KINDS = ("book", "sigil")
_pages: dict[str, tuple[str, str]] = {}
_lock = threading.Lock()

DEFAULT_CHARACTER = {
    "name": "", "classes": {}, "stats": {"hp": 1},
    "attributes": {"strength": 10, "dexterity": 10, "constitution": 10, "intelligence": 10, "wisdom": 10, "charisma": 10},
    "skill_proficiencies": [],
    "custom_mods": {"spell_dc_mod": 0, "spell_attack_mod": 0, "slots": {str(i): 0 for i in range(10)},
                    "prepared": {str(i): 0 for i in range(10)}, "skills": {}},
}

# In the frame: no page of its own behind the sigil, nothing but the cast modal
SIGIL_CSS = """
html.sc-sigil, html.sc-sigil body { background: transparent !important; overflow: hidden; }
html.sc-sigil .app > :not(main), html.sc-sigil main > :not(#cast-modal) { display: none !important; }
html.sc-sigil .cast-modal { background: transparent !important; }
html.sc-sigil .cast-modal-header { display: none !important; }
/* (the player sizes each sigil's box so that what is drawn in it fills the frame: scFit) */
html.sc-sigil .cast-sigil { width: 100vmin; height: 100vmin; flex: none; }
"""

# Runs inside the page's own closure (its last lines): the sigil player
PLAYER_JS = """
    if (window.__sc && window.__sc.mode === 'sigil') {
        let scTimer = null;
        const scDone = (id) => { try { parent.postMessage({ type: 'sc.done', id }, '*'); } catch (e) { /* no host */ } };
        // A sigil takes more or less of its box by the spell's level: its box is sized so that what is drawn fills
        // the frame (measured before the drawing is handed to the mask)
        const scFit = (wrap) => {
            const box = wrap.querySelector('.cast-sigil');
            const svg = wrap.querySelector('svg');
            if (!box || !svg) return;
            try {
                const view = (svg.getAttribute('viewBox') || '0 0 1000 1000').split(/\s+/).map(Number);
                // What is drawn: the page says it (data-drawn-box: the frame's own lines and the symbols placed);
                // the browser's own measure is larger for a figure made of turned shapes
                const said = (svg.getAttribute('data-drawn-box') || '').split(' ').map(Number);
                const told = said.length === 4 && said.every(Number.isFinite);
                const drawn = told ? { x: said[0], y: said[1], width: said[2] - said[0], height: said[3] - said[1] } : svg.getBBox();
                const cx = view[0] + view[2] / 2, cy = view[1] + view[3] / 2;
                const part = Math.min(1.3, Math.max(0.2, Math.max(drawn.width, drawn.height) / Math.min(view[2], view[3])));
                const size = 88 / part;
                box.style.width = box.style.height = size + 'vmin';
                // ... and moved so that the drawing's own middle is the frame's (a triangle's figure is drawn
                // around its centre of weight, a third of its height from its base)
                box.style.position = 'relative';
                box.style.left = ((cx - (drawn.x + drawn.width / 2)) / view[2] * size) + 'vmin';
                box.style.top = ((cy - (drawn.y + drawn.height / 2)) / view[3] * size) + 'vmin';
            } catch (e) { /* not measurable: its own size */ }
        };
        const scPlay = (m) => {
            const spell = m.spell;
            const modal = document.getElementById('cast-modal');
            const sigilWrap = document.getElementById('cast-sigil-wrap');
            if (!spell || !modal || !sigilWrap) return scDone(m.id);
            if (scTimer) { clearTimeout(scTimer); scTimer = null; }
            cancelCastFadeOut();
            cancelCastCloseCleanup(modal);
            ['fading-out', 'draw-sigil', 'fadein-one-by-one'].forEach((name) => modal.classList.remove(name));
            SPELLS_BY_ID.set(spell.id, spell);
            const animate = m.animate !== false;
            saveShowSigilsCast(true);
            saveShowDrawSigilCast(animate);
            saveShowBokehCast(animate && m.particles !== false);
            if (typeof m.draw === 'number' && m.draw >= 1 && m.draw <= 20) localStorage.setItem(DRAW_SIGIL_SECONDS_KEY, String(m.draw));
            sigilWrap.innerHTML = buildCastSigilSvg(spell, typeof m.level === 'number' ? m.level : getLevel(spell));
            scFit(sigilWrap);
            applyDrawSigilMode(modal);
            applySigilMasks(sigilWrap);
            modal.classList.add('sigils-enabled');
            modal.classList.add('casting');
            if (FADE_IN_STYLE === 'one_by_one') modal.classList.add('fadein-one-by-one');
            if (animate && m.particles !== false) startCastBokeh(spell, 1);
            modal.classList.add('open');
            const drawMs = animate ? sigilDrawSeconds() * 1000 : 0;
            const holdMs = Math.max(500, (Number(m.seconds) || 3) * 1000);
            scTimer = setTimeout(() => {
                scTimer = null;
                startCastFadeOut(modal, () => { closeCastModal(); scDone(m.id); });
            }, drawMs + holdMs);
        };
        // A still picture of a sigil (the small sigils of a list): drawn once off the page, whole, cut to what is
        // drawn of it, and sent back as an image
        const scPicture = (m) => {
            const answer = (url) => { try { parent.postMessage({ type: 'sc.picture', id: m.id, url }, '*'); } catch (e) { /* no host */ } };
            try {
                const spell = m.spell;
                if (!spell) return answer(null);
                SPELLS_BY_ID.set(spell.id, spell);
                const holder = document.createElement('div');
                holder.innerHTML = buildCastSigilSvg(spell, typeof m.level === 'number' ? m.level : getLevel(spell));
                const wrap = holder.querySelector('.sigil-mask-wrap');
                const target = holder.querySelector('svg.sigil-mask-target');
                if (!wrap || !target) return answer(null);
                wrap.classList.remove('cast-sigil');  // no pen: the whole sigil at once
                const params = JSON.parse(wrap.getAttribute('data-sigil-mask'));
                if (!params.color) params.color = [1, 1, 1];
                if (!params.brightnessColor) params.brightnessColor = params.color;
                Object.assign(params, { castProgress: 1, fadeIn: 1, fadeOut: 0, brightnessStrength: 0 });
                const view = (target.getAttribute('viewBox') || '0 0 1000 1000').split(/\s+/).map(Number);
                const said = (target.getAttribute('data-drawn-box') || '').split(' ').map(Number);
                const box = said.length === 4 && said.every(Number.isFinite) ? said : [view[0], view[1], view[0] + view[2], view[1] + view[3]];
                const size = Math.max(32, Math.min(512, Math.round(Number(m.size) || 128)));
                renderSigil(target, params, 0, () => {
                    const perUnit = sigilGlCanvas.width / view[2];
                    const side = Math.max(box[2] - box[0], box[3] - box[1]) * 1.1;
                    const left = ((box[0] + box[2]) / 2 - side / 2 - view[0]) * perUnit;
                    const top = ((box[1] + box[3]) / 2 - side / 2 - view[1]) * perUnit;
                    const out = document.createElement('canvas');
                    out.width = out.height = size;
                    const pen = out.getContext('2d');
                    pen.imageSmoothingQuality = 'high';
                    pen.drawImage(sigilGlCanvas, left, top, side * perUnit, side * perUnit, 0, 0, size, size);
                    answer(out.toDataURL('image/png'));
                }).then((drawn) => { if (!drawn) answer(null); }).catch(() => answer(null));
            } catch (e) { answer(null); }
        };
        window.addEventListener('message', (event) => {
            const m = event.data || {};
            if (m.type === 'sc.cast') scPlay(m);
            if (m.type === 'sc.picture') scPicture(m);
            if (m.type === 'sc.clear') { if (scTimer) { clearTimeout(scTimer); scTimer = null; } closeCastModal(); }
        });
        try { parent.postMessage({ type: 'sc.player' }, '*'); } catch (e) { /* no host */ }
    }
"""

# After the page's code: its storage (kept by the host) and its start
BOOT_JS = """
(function () {
    const store = new Map();
    let timer = null;
    const tell = (message) => { try { parent.postMessage(message, '*'); } catch (e) { /* no host */ } };
    const changed = () => {
        if (!window.__sc || window.__sc.mode !== 'book') return;
        clearTimeout(timer);
        timer = setTimeout(() => { timer = null; tell({ type: 'sc.state', state: Object.fromEntries(store) }); }, 300);
    };
    const storage = {
        getItem: (key) => (store.has(String(key)) ? store.get(String(key)) : null),
        setItem: (key, value) => { store.set(String(key), String(value)); changed(); },
        removeItem: (key) => { store.delete(String(key)); changed(); },
        clear: () => { store.clear(); changed(); },
        key: (index) => { const keys = [...store.keys()]; return index < keys.length ? keys[index] : null; },
        get length() { return store.size; },
    };
    // Leaving (the page starts again after loading a saved state): what changed is told at once
    window.addEventListener('pagehide', () => {
        if (timer === null) return;
        clearTimeout(timer);
        tell({ type: 'sc.state', state: Object.fromEntries(store) });
    });
    window.addEventListener('message', (event) => {
        const m = event.data || {};
        if (m.type !== 'sc.boot' || window.__sc) return;
        window.__sc = { mode: m.mode === 'sigil' ? 'sigil' : 'book' };
        Object.entries(m.state || {}).forEach(([key, value]) => store.set(key, typeof value === 'string' ? value : JSON.stringify(value)));
        document.documentElement.classList.add('sc-' + window.__sc.mode);
        window.__scStart(storage);
    });
    tell({ type: 'sc.ready' });
})();
"""


def _lib():
    if str(ROOT) not in sys.path:
        sys.path.insert(0, str(ROOT))
    from lib.data import load_database_classes, load_database_rules, load_templates  # noqa: PLC0415
    from lib.html import replace_placeholders  # noqa: PLC0415
    from lib.sigils import build_sigil_library, load_viewbox_per_level  # noqa: PLC0415

    return load_templates, load_database_rules, load_database_classes, build_sigil_library, load_viewbox_per_level, replace_placeholders


def hosted(js: str) -> str:
    """The page's script as a function the host starts, given the storage to use. Its closure also gets the sigil
    player; what it did when the document was ready it does when started (the document is ready by then)."""
    end = js.rstrip().rfind("})();")
    if end < 0 or "document.addEventListener('DOMContentLoaded', " not in js:
        raise RuntimeError("The spellbook's script changed shape: services/spellbook_page.py must follow it")
    js = js[:end] + PLAYER_JS + js[end:]
    js = js.replace("document.addEventListener('DOMContentLoaded', ", "(function (start) { start(); })(")
    return "window.__scStart = function (localStorage) {\n" + js + "\n};\n" + BOOT_JS


def spells() -> list[dict]:
    data = json.loads((ROOT / "database" / "spells" / "processed" / "spells.json").read_text(encoding="utf-8"))
    return data.get("spells", []) if isinstance(data, dict) else data


def build(kind: str) -> str:
    load_templates, load_rules, load_classes, build_sigil_library, load_viewbox, replace_placeholders = _lib()
    index_html, css, js = load_templates(ROOT)
    library = build_sigil_library(ROOT)
    dump = lambda value: json.dumps(value, ensure_ascii=False).replace("</", "<\\/")  # noqa: E731
    book = kind == "book"
    return replace_placeholders(index_html, {
        "CHARACTER_JSON": dump(DEFAULT_CHARACTER), "INITIAL_PREPARED_JSON": "[]",
        "RULES_JSON": dump(load_rules(ROOT)), "CLASSES_JSON": dump(load_classes(ROOT)),
        "CSS": css + SIGIL_CSS, "SPELLS_JSON": dump(spells() if book else []), "JS": hosted(js),
        "SIGIL_DEFS": library["defs_html"], "SIGIL_ASSETS_JSON": dump(library["assets"]),
        "SIGIL_FALLBACKS_JSON": dump(library["fallbacks"]), "SIGIL_SCHOOLS_JSON": dump(library["schools"]),
        "SIGIL_DEFAULT_SCHOOL_JSON": dump(library["default_school"]), "SIGIL_VIEWBOX_PER_LEVEL_JSON": dump(load_viewbox(ROOT)),
        "SIGIL_ENTITY_MAPS_JSON": dump(library["entity_maps"]),
    })


def page(kind: str) -> tuple[str, str]:
    """(the document, its version: it changes when the document does)."""
    if kind not in KINDS:
        raise KeyError(kind)
    with _lock:
        if kind not in _pages:
            html = build(kind)
            _pages[kind] = (html, hashlib.sha256(html.encode("utf-8")).hexdigest()[:12])
        return _pages[kind]


_symbols: dict | None = None


def symbols() -> dict:
    """What each symbol a sigil is drawn from means, by kind (school, essence, intent, flow, reach): the definitions
    the sigil vectors are authored against (plan 138: read beside a sigil opened large)."""
    global _symbols
    with _lock:
        if _symbols is None:
            _lib()
            from lib import authored  # noqa: PLC0415

            raw = json.loads((ROOT / "database" / "sigils" / "symbols_definitions.json").read_text(encoding="utf-8"))
            _symbols = {"school": [{"name": s["name"], "description": s["definitions"].get("description", "")}
                                   for s in raw["School"]["symbols"]],
                        **{kind.lower(): [{"name": s["name"], "description": s["description"]} for s in entries]
                           for kind, entries in authored.load_symbols(ROOT).items()}}
        return _symbols


def versions() -> dict[str, str]:
    return {kind: page(kind)[1] for kind in KINDS}
