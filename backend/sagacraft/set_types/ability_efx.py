"""EFX: abilities and spells (plan 122). When a character uses an ability the Stage shows it to everyone, then it
goes: a spell's sigil (drawn stroke by stroke, or still), or just its name. The DM building the Stage says how:

- `sigil`: draw the spell's sigil (off: its name only); `animate`: the sigil is drawn and glows (off: it appears,
  still); `particles`: lights drift around it while it's drawn;
- `place`: "caster" (on the caster's card or standee in the Actors Scene, inside it, over a dark film; with no card
  on the Stage, the centre) or "center" (the middle of the Set); `size` (the centre's, % of the Set's smaller side),
  `film` (how dark the film behind it is, %), `seconds` (how long it stays once drawn), `names` (who and what, in
  words under it).

The uses are told by `services/abilities.use` (`ability_used`); the Set keeps the last few with when they happened,
and browsers play the ones that just did. It never catches clicks.
"""
import secrets
import time

from models import StageSet
from services.errors import BadRequest
from set_types.base import RenderContext, SetType
from set_types.efx import FULL_SCREEN

PLACES = ("caster", "center")
KEEP, FRESH = 6, 90  # uses kept; seconds a use is still worth playing (a browser that just arrived)
NUMBERS = {"size": (20, 100, 60), "film": (0, 95, 80), "seconds": (1, 15, 3)}
FLAGS = {"sigil": True, "animate": True, "particles": True, "names": True}


class AbilityEfx(SetType):
    key, name = "ability_efx", "EFX: abilities and spells"
    default_size = (1600, 900)
    depth = 4
    default_transparent = True
    default_screen = FULL_SCREEN
    template_settings = (*FLAGS, "place", *NUMBERS)

    def default_config(self) -> dict:
        return {**FLAGS, "place": "caster", **{k: v[2] for k, v in NUMBERS.items()}, "uses": []}

    def validate_config(self, config: dict, current: dict | None = None) -> dict:
        out = {**self.default_config(), **(current or {})}
        for key in FLAGS:
            if key in config:
                if not isinstance(config[key], bool):
                    raise BadRequest(f"{key}: on or off")
                out[key] = config[key]
        if "place" in config:
            if config["place"] not in PLACES:
                raise BadRequest(f"place: one of {list(PLACES)}")
            out["place"] = config["place"]
        for key, (low, high, _) in NUMBERS.items():
            if key in config:
                value = config[key]
                if isinstance(value, bool) or not isinstance(value, (int, float)) or not low <= value <= high:
                    raise BadRequest(f"{key}: from {low} to {high}")
                out[key] = int(value)
        return out

    def command(self, ctx: RenderContext, stage_set: StageSet, name: str, args: dict):
        config = {**self.default_config(), **(stage_set.config or {})}
        if name == "clear":
            stage_set.config = {**config, "uses": []}
            return None
        if name == "test":  # the DM trying the Set's settings: a spell of the Saga's, if it has one with a sigil
            sample = next((a for a in ctx.ruleset.archetypes.values() if isinstance((a.data or {}).get("sigil"), dict)), None)
            self.ability_used(ctx, stage_set, {
                "by": "A caster", "player": None, "resource_id": None, "actor_ids": [], "color": None,
                "name": sample.name if sample else "An ability", "note": sample.description if sample else "",
                "level": (sample.data or {}).get("level") if sample else None, "spell": spell_of(sample) if sample else None})
            return None
        return super().command(ctx, stage_set, name, args)

    def ability_used(self, ctx: RenderContext, stage_set: StageSet, event: dict) -> bool:
        config = {**self.default_config(), **(stage_set.config or {})}
        use = {"id": secrets.randbelow(2**31), "at": time.time(), **{k: event.get(k) for k in (
            "by", "player", "resource_id", "actor_ids", "color", "name", "note", "level", "spell")}}
        stage_set.config = {**config, "uses": [*(config.get("uses") or []), use][-KEEP:]}
        return True

    def render(self, ctx: RenderContext, stage_set: StageSet, actors) -> dict:
        config = {**self.default_config(), **(stage_set.config or {})}
        now = time.time()
        uses = [{**{k: v for k, v in use.items() if k != "at"}, "age": round(now - use["at"], 2)}
                for use in config.get("uses") or [] if now - use.get("at", 0) < FRESH]
        from services import spellbook_page

        # `player`: the sigil player's version (its page is asked by it, so browsers keep it)
        return {**{k: config[k] for k in self.template_settings}, "uses": uses, "player": spellbook_page.page("sigil")[1]}


def spell_of(archetype) -> dict | None:
    """What the sigil player needs of a spell: its sigil's parameters (an archetype's `data.sigil`), at the sigil's
    own level when it says one (plan 137), else the spell's."""
    data = archetype.data or {}
    if not isinstance(data.get("sigil"), dict):
        return None
    level = data["sigil"].get("level") if isinstance(data["sigil"].get("level"), int) else data.get("level")
    return {"id": data.get("id") or archetype.key, "name": archetype.name, "level": level or 0,
            "school": data.get("school") or data["sigil"].get("school") or "", "sigil_params": data["sigil"]}
