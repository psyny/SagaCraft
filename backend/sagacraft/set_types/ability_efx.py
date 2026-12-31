"""EFX - Actions (plans 122, 139). When something is done on the live Stage (a character casts a spell from its
sheet, uses an ability, rests), the Stage shows it to everyone, then it goes. The DM building the Stage says how, for
each **kind** of action (the template's: `domain/actions.KINDS`: spell, ability, common, system), in `kinds[kind]`:

- `mode`: "none" (not shown), "caster" (on the character's card or standee in the Actors Scene, inside it, over a
  dark film; with no card on the Stage, the centre) or "full" (the middle of the Set);
- `style`: "sigil" (a spell's sigil), "simple" (plan 141: the action effect attached to it on the EFX page, played
  on every character it was done by) or "info" (its name, level and who, in words). They cascade: what has no sigil
  shows as "simple", what has no effect attached as "info";
- `animate`: the sigil is drawn and glows (off: it appears, still); `draw` (seconds the drawing takes);
  `particles`: lights drift around it while it's drawn; `names`: who and what, in words under a sigil;
- `size` (the centre's, % of the Set's smaller side), `film` (how dark the film behind it is, %), `seconds` (how
  long it stays once shown).

What was done is told by `services/abilities.tell` (`ability_used`); the Set keeps the last few with when they
happened, and browsers play the ones that just did. It never catches clicks.
"""
import secrets
import time

from domain.actions import DEFAULT_KIND, KINDS
from models import StageSet
from services.errors import BadRequest
from set_types.base import RenderContext, SetType
from set_types.efx import FULL_SCREEN

MODES = ("none", "caster", "full")
STYLES = ("sigil", "simple", "info")
KEEP, FRESH = 6, 90  # uses kept; seconds a use is still worth playing (a browser that just arrived)
NUMBERS = {"size": (20, 100, 60), "film": (0, 95, 80), "seconds": (1, 15, 3), "draw": (1, 20, 5)}
FLAGS = {"animate": True, "particles": True, "names": True}
# How each kind starts: where and as what
STARTS = {"spell": ("caster", "sigil"), "ability": ("caster", "info"), "common": ("full", "info"), "system": ("none", "info")}
# The settings a Set had before it had kinds: they are every shown kind's
FLAT = ("sigil", "place", *FLAGS, *NUMBERS)


def kind_defaults(kind: str) -> dict:
    mode, style = STARTS[kind]
    return {"mode": mode, "style": style, **FLAGS, **{k: v[2] for k, v in NUMBERS.items()}}


def _kind(changes, current: dict, kind: str) -> dict:
    """One kind's settings with these changes, checked."""
    if not isinstance(changes, dict):
        raise BadRequest(f"{kind}: its settings")
    out = dict(current)
    if "mode" in changes:
        if changes["mode"] not in MODES:
            raise BadRequest(f"mode: one of {list(MODES)}")
        out["mode"] = changes["mode"]
    if "style" in changes:
        if changes["style"] not in STYLES:
            raise BadRequest(f"style: one of {list(STYLES)}")
        out["style"] = changes["style"]
    for key in FLAGS:
        if key in changes:
            if not isinstance(changes[key], bool):
                raise BadRequest(f"{key}: on or off")
            out[key] = changes[key]
    for key, (low, high, _) in NUMBERS.items():
        if key in changes:
            value = changes[key]
            if isinstance(value, bool) or not isinstance(value, (int, float)) or not low <= value <= high:
                raise BadRequest(f"{key}: from {low} to {high}")
            out[key] = int(value)
    return out


def kinds_of(config: dict | None) -> dict:
    """A Set's settings by kind, whole. A Set kept with one group of settings for everything has them for its
    spells and abilities."""
    config = config or {}
    kept = config.get("kinds") if isinstance(config.get("kinds"), dict) else {}
    out = {}
    for kind in KINDS:
        settings = kind_defaults(kind)
        if not kept and kind in ("spell", "ability"):
            flat = {k: config[k] for k in (*FLAGS, *NUMBERS) if k in config}
            if config.get("place") in ("caster", "center"):
                flat["mode"] = "caster" if config["place"] == "caster" else "full"
            if config.get("sigil") is False:
                flat["style"] = "info"
            try:
                settings = _kind(flat, settings, kind)
            except BadRequest:
                pass
        if isinstance(kept.get(kind), dict):
            settings = {**settings, **{k: v for k, v in kept[kind].items() if k in settings}}
        out[kind] = settings
    return out


class AbilityEfx(SetType):
    key, name = "ability_efx", "EFX - Actions"
    default_size = (1600, 900)
    depth = 4
    default_transparent = True
    default_screen = FULL_SCREEN
    template_settings = ("kinds",)

    def default_config(self) -> dict:
        return {"kinds": {kind: kind_defaults(kind) for kind in KINDS}, "uses": []}

    def validate_config(self, config: dict, current: dict | None = None) -> dict:
        kinds = kinds_of(current)
        # One group of settings for everything (a template file made before the kinds): spells' and abilities'
        flat = {k: config[k] for k in FLAT if k in config}
        if flat and "kinds" not in config:
            kinds = kinds_of({**flat})
        changes = config.get("kinds")
        if changes is not None:
            if not isinstance(changes, dict) or not set(changes) <= set(KINDS):
                raise BadRequest(f"kinds: settings for {list(KINDS)}")
            for kind, settings in changes.items():
                kinds[kind] = _kind(settings, kinds[kind], kind)
        return {"kinds": kinds, "uses": list((current or {}).get("uses") or [])}

    def command(self, ctx: RenderContext, stage_set: StageSet, name: str, args: dict):
        config = stage_set.config or {}
        if name == "clear":
            stage_set.config = {"kinds": kinds_of(config), "uses": []}
            return None
        if name == "test":  # the DM trying a kind's settings: for spells, a spell of the Saga's with a sigil
            from services import abilities

            kind = args.get("kind", "spell")
            if kind not in KINDS:
                raise BadRequest(f"kind: one of {list(KINDS)}")
            sample = next((a for a in ctx.ruleset.archetypes.values() if isinstance((a.data or {}).get("sigil"), dict)), None) if kind == "spell" else None
            action = next((a for a in ctx.ruleset.actions if a.get("kind", DEFAULT_KIND) == kind and a.get("listed", True)), None)
            self.ability_used(ctx, stage_set, {
                "kind": kind, "by": "Someone", "player": None, "resource_id": None, "actor_ids": [], "color": None, "test": True,
                "action": None if sample else (action or {}).get("key"), "category": sample.category if sample else None,
                "tint": abilities.tint_of(ctx.ruleset, sample) if sample else None, "targets": [],
                "name": sample.name if sample else action["name"] if action else "An action",
                "note": sample.description if sample else (action or {}).get("activation") or "",
                "level": (sample.data or {}).get("level") if sample else None, "spell": spell_of(sample) if sample else None})
            return None
        return super().command(ctx, stage_set, name, args)

    def ability_used(self, ctx: RenderContext, stage_set: StageSet, event: dict) -> bool:
        config = stage_set.config or {}
        kinds = kinds_of(config)
        kind = event.get("kind") if event.get("kind") in KINDS else DEFAULT_KIND
        if kinds[kind]["mode"] == "none" and not event.get("test"):
            return False
        # Plan 145: what a group's action made characters do shows on them: with none of them here, nothing shows
        # (not at the centre in their place)
        if event.get("grouped") and kinds[kind]["mode"] == "caster" and not event.get("actor_ids"):
            return False
        # Plan 141: the effect attached to what was done (its action, its category, its kind), should its kind's
        # style come to it
        effect = ctx.action_effects.match(kind, event.get("category"), event.get("action")) if ctx.action_effects is not None else None
        use = {"id": secrets.randbelow(2**31), "at": time.time(), "kind": kind, "effect": effect, **{k: event.get(k) for k in (
            "by", "player", "resource_id", "actor_ids", "color", "name", "note", "level", "spell", "tint", "targets", "grouped")}}
        stage_set.config = {"kinds": kinds, "uses": [*(config.get("uses") or []), use][-KEEP:]}
        return True

    def render(self, ctx: RenderContext, stage_set: StageSet, actors) -> dict:
        config = stage_set.config or {}
        now = time.time()
        uses = [{"kind": "spell" if use.get("spell") else "ability", **{k: v for k, v in use.items() if k != "at"}, "age": round(now - use["at"], 2)}
                for use in config.get("uses") or [] if now - use.get("at", 0) < FRESH]
        from services import spellbook_page

        # `effects`: the action effects these uses play (plan 141), as browsers play them
        effects = {}
        for use in uses:
            found = ctx.action_effects.play(use.get("effect")) if ctx.action_effects is not None else None
            if found is None:
                use["effect"] = None
            else:
                effects[str(use["effect"])] = found
        # `player`: the sigil player's version (its page is asked by it, so browsers keep it)
        return {"kinds": kinds_of(config), "uses": uses, "effects": effects, "player": spellbook_page.page("sigil")[1]}


def spell_of(archetype) -> dict | None:
    """What the sigil player needs of a spell: its sigil's parameters (an archetype's `data.sigil`), at the sigil's
    own level when it says one (plan 137), else the spell's."""
    data = archetype.data or {}
    if not isinstance(data.get("sigil"), dict):
        return None
    level = data["sigil"].get("level") if isinstance(data["sigil"].get("level"), int) else data.get("level")
    return {"id": data.get("id") or archetype.key, "name": archetype.name, "level": level or 0,
            "school": data.get("school") or data["sigil"].get("school") or "", "sigil_params": data["sigil"]}
