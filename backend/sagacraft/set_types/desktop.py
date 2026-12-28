"""Desktop Set: a desk where the DM lays pieces to show the players: characters (a card or a sheet, in the template
picked), items (an item card), documents (on the page the DM turns to) and pictures (uploaded on the spot, deleted
with their piece: actor.config["temp_file_id"], see services/stages.py). See docs/concepts/stages.md ("Desktop Set").

- config: {desks: [{id, name, layout: auto | free | focus, gap, background, focus_id, next_z}], desk, next_desk}.
  A Set holds a list of desktops (plan 113), each with its own pieces and arrangement; `desk` is the one players see
  (the DM switches it; in Build the DM prepares any of them). Auto packs the pieces in rows to use the desk (the
  frontend computes it); free keeps each piece's place; focus draws one piece (focus_id, else the first) big in the
  middle and the others in a row at the bottom, like the Actors Scene's turn bar.
- actor.config: {kind, mode, template_id, page, caption, shown, desk}; actor.position: {x, y, w, rot, z} in fractions
  of the Set (w: of its width), so the desk fits any size of screen.
Showing a piece shows it to whoever sees the Set (like revealing a card): a character or document they can't open
elsewhere still shows here.
"""
import copy

from domain import display
from models import Resource, StageActor, StageSet
from services.errors import BadRequest
from set_types.base import CommandResult
from services.resources import player_name
from services.security import signed_file_url
from set_types.base import RenderContext, SetType

LAYOUTS = ("auto", "free", "focus")
KINDS = ("character", "item", "document")
CHARACTER_MODES = display.CARD_MODES + display.SHEET_MODES  # face, full, none (cards); informative (the sheet)
MAX_PIECES = 60
MAX_GAP = 80
MAX_DESKS = 20
DESK_SETTINGS = ("layout", "gap", "background")


def desk_of(actor: StageActor) -> int:
    """The desktop a piece is on (pieces from before the list: the first)."""
    return int((actor.config or {}).get("desk") or 1)


def _new_desk(desk_id: int, name: str = "") -> dict:
    return {"id": desk_id, "name": name.strip()[:60] or f"Desktop {desk_id}", "layout": "auto", "gap": 16, "background": 78,
            "focus_id": None, "next_z": 1}


def _float(value, label: str, low: float, high: float) -> float:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise BadRequest(f"{label} must be a number")
    return round(max(low, min(high, float(value))), 4)


class Desktop(SetType):
    step_commands = {"image.add": "Picture added · {set}", "piece.set": "Piece changed · {set}", "pieces.place": "Pieces placed · {set}",  # plan 75
                     # Plan 113 (which desktop players see isn't a step, like the Actors Scene's live take)
                     "desk.add": "Desktop added · {set}", "desk.rename": "Desktop renamed · {set}", "desk.move": "Desktop moved · {set}",
                     "desk.delete": "Desktop deleted · {set}"}

    key = "desktop"
    template_settings = ("desks", "desk", "next_desk")
    name = "Desktop"
    default_size = (1000, 620)
    uses_actors = True
    actor_kinds = KINDS

    def default_config(self) -> dict:
        return {"desks": [_new_desk(1)], "desk": 1, "next_desk": 2}

    def normalize(self, config: dict | None) -> dict:
        """A desk from before the list becomes Desktop 1, with its arrangement."""
        raw = copy.deepcopy(config or {})
        given = raw.get("desks") if isinstance(raw.get("desks"), list) and raw.get("desks") else [{**raw, "id": 1, "name": ""}]
        desks: list[dict] = []
        for item in given[:MAX_DESKS]:
            if not isinstance(item, dict):
                continue
            desk_id = item.get("id")
            if isinstance(desk_id, bool) or not isinstance(desk_id, int) or desk_id < 1 or any(d["id"] == desk_id for d in desks):
                desk_id = max([d["id"] for d in desks] + [0]) + 1
            desk = _new_desk(desk_id, str(item.get("name") or ""))
            if item.get("layout") in LAYOUTS:
                desk["layout"] = item["layout"]
            for key, top in (("gap", MAX_GAP), ("background", 100)):
                if isinstance(item.get(key), (int, float)) and not isinstance(item.get(key), bool):
                    desk[key] = int(max(0, min(top, item[key])))
            desk["focus_id"] = item["focus_id"] if isinstance(item.get("focus_id"), int) else None
            desk["next_z"] = item["next_z"] if isinstance(item.get("next_z"), int) and item["next_z"] > 0 else 1
            desks.append(desk)
        desks = desks or [_new_desk(1)]
        ids = [d["id"] for d in desks]
        active = raw.get("desk") if raw.get("desk") in ids else ids[0]
        next_desk = raw.get("next_desk") if isinstance(raw.get("next_desk"), int) else 0
        return {"desks": desks, "desk": active, "next_desk": max(next_desk, max(ids) + 1)}

    @staticmethod
    def _desk(config: dict, desk_id) -> dict:
        """A desktop by id (None: the one players see)."""
        desk_id = config["desk"] if desk_id is None else desk_id
        desk = next((d for d in config["desks"] if d["id"] == desk_id), None) if isinstance(desk_id, int) and not isinstance(desk_id, bool) else None
        if desk is None:
            raise BadRequest("Unknown desktop")
        return desk

    def validate_config(self, config: dict, current: dict | None = None) -> dict:
        """A desktop's arrangement: {layout, gap, background}, of `desk_id` (without: the one players see)."""
        result = self.normalize(current)
        changes = dict(config or {})
        desk = self._desk(result, changes.pop("desk_id", None))
        for key, value in changes.items():
            if key == "layout":
                if value not in LAYOUTS:
                    raise BadRequest(f"layout: one of {list(LAYOUTS)}")
                desk[key] = value
            elif key == "gap":
                desk[key] = int(_float(value, "gap", 0, MAX_GAP))
            elif key == "background":  # the desk's panel opacity, %
                desk[key] = int(_float(value, "background", 0, 100))
            else:
                raise BadRequest(f"Unknown setting '{key}'")
        return result

    # -- pieces -----------------------------------------------------------------

    @staticmethod
    def _new_config(kind: str) -> dict:
        return {"kind": kind, "mode": "full" if kind == "character" else None, "template_id": None, "page": 0,
                "caption": "", "shown": True}

    def place_actors(self, ctx: RenderContext, stage_set: StageSet, resources: list[Resource],
                     options: dict) -> list[StageActor]:
        desk = self._desk(self.normalize(stage_set.config), options.get("desk_id"))["id"]
        if len(self._on(stage_set, desk)) + len(resources) > MAX_PIECES:
            raise BadRequest(f"At most {MAX_PIECES} pieces on a desk")
        return [StageActor(resource_id=r.id, resource=r, position={}, config={**self._new_config(r.kind), "desk": desk},
                           visibility={"groups": [], "members": []}) for r in resources]

    @staticmethod
    def _on(stage_set: StageSet, desk_id: int) -> list[StageActor]:
        return [a for a in stage_set.actors if desk_of(a) == desk_id]

    def after_change(self, ctx: RenderContext, stage_set: StageSet) -> None:
        """A piece's visibility follows its eye, on the desktop players see: shown to whoever sees the Set, or the
        DM's only."""
        active = self.normalize(stage_set.config)["desk"]
        for actor in stage_set.actors:
            seen = (actor.config or {}).get("shown", True) and desk_of(actor) == active
            wanted = dict(ctx.everyone) if seen else {"groups": [], "members": []}
            if actor.visibility != wanted:
                actor.visibility = wanted

    def forget_actor(self, config: dict, actor_id: int) -> dict:
        config = self.normalize(config)
        for desk in config["desks"]:
            if desk["focus_id"] == actor_id:
                desk["focus_id"] = None  # the first piece comes to the middle
        return config

    def copy_config(self, config: dict, id_map: dict[int, int]) -> dict:
        config = self.normalize(config)
        for desk in config["desks"]:
            desk["focus_id"] = id_map.get(desk["focus_id"])
        return config

    @staticmethod
    def _focus(config: dict, ordered: list[StageActor]) -> StageActor | None:
        """The piece in focus: the one picked, else the first."""
        return next((a for a in ordered if a.id == config.get("focus_id")), ordered[0] if ordered else None)

    def _actor(self, stage_set: StageSet, raw) -> StageActor:
        actor = next((a for a in stage_set.actors if a.id == raw), None) if isinstance(raw, int) else None
        if actor is None:
            raise BadRequest("That piece isn't on this desk")
        return actor

    def command(self, ctx: RenderContext, stage_set: StageSet, name: str, args: dict):
        full = self.normalize(stage_set.config)
        result = CommandResult()
        if name.startswith("desk."):
            self._desks(stage_set, full, name, args, result)
            stage_set.config = full
            return result
        # A piece's command: its own desktop's; the others: `desk_id`'s (without: the one players see)
        piece_id = args.get("actor_id") if name in ("piece.set", "piece.focus") and "actor_id" in args else None
        config = self._desk(full, desk_of(self._actor(stage_set, piece_id)) if piece_id is not None else args.get("desk_id"))
        pieces = self._on(stage_set, config["id"])
        if name == "pieces.place":  # {positions: {actor id: {x, y, w, rot}}}: one moved, or all when going Free
            positions = args.get("positions")
            if not isinstance(positions, dict) or not positions:
                raise BadRequest("positions: {piece: {x, y, w, rot}}")
            for raw_id, place in positions.items():
                actor = self._actor(stage_set, int(raw_id) if str(raw_id).isdigit() else None)
                if actor not in pieces:
                    raise BadRequest("That piece isn't on this desk")
                if not isinstance(place, dict):
                    raise BadRequest("A place is {x, y, w, rot}")
                old = actor.position or {}
                actor.position = {
                    "x": _float(place.get("x", old.get("x", 0)), "x", -0.5, 1.5),
                    "y": _float(place.get("y", old.get("y", 0)), "y", -0.5, 1.5),
                    "w": _float(place.get("w", old.get("w", 0.25)), "w", 0.03, 1.5),
                    "rot": _float(place.get("rot", old.get("rot", 0)), "rot", -180, 180),
                    "z": config["next_z"] if len(positions) == 1 else old.get("z", 0),
                }
            front = args.get("front")  # going Free by moving one: that one comes to the front
            if len(positions) > 1 and isinstance(front, int):
                actor = self._actor(stage_set, front)
                actor.position = {**(actor.position or {}), "z": config["next_z"]}
            if len(positions) == 1 or isinstance(front, int):
                config["next_z"] += 1  # the piece moved comes to the front
            if args.get("layout") in LAYOUTS:
                config["layout"] = args["layout"]
        elif name == "piece.set":
            actor = self._actor(stage_set, args.get("actor_id"))
            piece = dict(actor.config or {})
            kind = piece.get("kind")
            if "shown" in args:
                piece["shown"] = bool(args["shown"])
            if "mode" in args:
                if kind != "character" or args["mode"] not in CHARACTER_MODES:
                    raise BadRequest(f"A character shows as one of {list(CHARACTER_MODES)}")
                piece["mode"] = args["mode"]
            if "template_id" in args:
                if kind not in ("character", "item"):
                    raise BadRequest("Only characters and items have display templates")
                value = args["template_id"]
                if value is not None and (isinstance(value, bool) or not isinstance(value, int)
                                          or value not in ctx.displays.templates
                                          or ctx.displays.templates[value].kind != kind):
                    raise BadRequest("Pick a template of this kind")
                piece["template_id"] = value
            if "page" in args:
                if kind != "document":
                    raise BadRequest("Only documents have pages")
                pages = self._pages(ctx, actor.resource)
                piece["page"] = int(_float(args["page"], "page", 0, max(0, len(pages) - 1)))
            if "caption" in args:
                piece["caption"] = str(args["caption"] or "").strip()[:120]
            actor.config = piece
        elif name == "piece.focus":  # {actor_id} or {step: 1 | -1}: that piece in the middle (the layout: focus)
            ordered = sorted(pieces, key=lambda a: (a.sort_order, a.id))
            if "step" in args:
                step = args["step"]
                if step not in (1, -1):
                    raise BadRequest("step: 1 (next) or -1 (previous)")
                current = self._focus(config, ordered)
                if current is None:
                    raise BadRequest("The desk is empty")
                index = max(0, min(len(ordered) - 1, ordered.index(current) + step))
                config["focus_id"] = ordered[index].id
            else:
                config["focus_id"] = self._actor(stage_set, args.get("actor_id")).id
            config["layout"] = "focus"
        elif name == "image.add":
            if len(pieces) >= MAX_PIECES:
                raise BadRequest(f"At most {MAX_PIECES} pieces on a desk")
            file = ctx.files.get(args.get("file_id"), "desk")
            if file is None:
                raise BadRequest("Upload the picture first (Desktop pictures)")
            if any((a.config or {}).get("temp_file_id") == file.id for a in stage_set.actors):
                raise BadRequest("That picture is already on the desk")
            stage_set.actors.append(StageActor(
                resource_id=None, position={}, visibility={"groups": [], "members": []},
                config={**self._new_config("image"), "desk": config["id"], "temp_file_id": file.id, "ratio": round((file.width or 1) / (file.height or 1), 4),
                        "caption": str(args.get("caption") or "").strip()[:120]},
                sort_order=max((a.sort_order for a in stage_set.actors), default=0) + 1))
        else:
            raise BadRequest(f"Unknown command '{name}'")
        stage_set.config = full
        return None

    def _desks(self, stage_set: StageSet, config: dict, name: str, args: dict, result: CommandResult) -> None:
        """Plan 113: the list of desktops. desk.add {name}, desk.switch {desk_id} (the one players see),
        desk.rename {desk_id, name}, desk.move {desk_id, to}, desk.delete {desk_id} (its pieces go with it)."""
        if name == "desk.add":
            if len(config["desks"]) >= MAX_DESKS:
                raise BadRequest(f"At most {MAX_DESKS} desktops in a Set")
            desk = _new_desk(config["next_desk"], str(args.get("name") or ""))
            config["next_desk"] += 1
            config["desks"].append(desk)
            if args.get("show"):
                config["desk"] = desk["id"]
            return
        desk = self._desk(config, args.get("desk_id"))
        if name == "desk.switch":
            config["desk"] = desk["id"]
        elif name == "desk.rename":
            title = str(args.get("name") or "").strip()[:60]
            if not title:
                raise BadRequest("A desktop needs a name")
            desk["name"] = title
        elif name == "desk.move":
            to = args.get("to")
            if isinstance(to, bool) or not isinstance(to, int):
                raise BadRequest("to: a position in the list")
            config["desks"].remove(desk)
            config["desks"].insert(max(0, min(len(config["desks"]), to)), desk)
        elif name == "desk.delete":
            if len(config["desks"]) == 1:
                raise BadRequest("A Set keeps at least one desktop")
            config["desks"].remove(desk)
            if config["desk"] == desk["id"]:
                config["desk"] = config["desks"][0]["id"]
            result.delete_actor_ids.extend(a.id for a in self._on(stage_set, desk["id"]))  # its pieces (and their pictures) go
        else:
            raise BadRequest(f"Unknown command '{name}'")

    # -- render -----------------------------------------------------------------

    @staticmethod
    def _pages(ctx: RenderContext, resource: Resource | None) -> list:
        if resource is None:
            return []
        type_def = ctx.ruleset.def_for(resource)
        attr = next((a for a in type_def.attributes if a.type == "pages"), None)
        pages = (resource.attributes or {}).get(attr.key) if attr else None
        return pages if isinstance(pages, list) else []

    def _piece(self, ctx: RenderContext, actor: StageActor) -> dict | None:
        piece = actor.config or {}
        kind = piece.get("kind")
        out = {"id": actor.id, "kind": kind, "position": actor.position or {}, "caption": piece.get("caption") or ""}
        if ctx.viewer.is_admin:
            out["shown"] = piece.get("shown", True)
        if kind == "image":
            file_id = piece.get("temp_file_id")
            if not isinstance(file_id, int):
                return None
            out.update({"url": signed_file_url(file_id), "ratio": piece.get("ratio") or 1})
            return out
        resource = actor.resource
        if resource is None:
            return None
        book = ctx.displays
        if kind == "character":
            from set_types.actors_scene import ActorsScene, actor_values

            mode = piece.get("mode") or "full"
            mode = mode if mode in CHARACTER_MODES else display.SHEET_MODES[0]
            out["mode"] = mode
            if mode in display.CARD_MODES:
                template = book.template_for_id(resource, piece.get("template_id"))
                from services.conditions import applied_of_actor, ref_of

                out["card"] = {"id": actor.id, "position": {}, **ActorsScene()._card(ctx, resource, actor_values(actor), template, mode,
                                                                                    conditions=applied_of_actor(actor), creature=ref_of(actor))}
            else:
                out["sheet"] = book.sheet(ctx.viewer, resource, piece.get("template_id"))
        elif kind == "item":
            sheet = book.sheet(ctx.viewer, resource, piece.get("template_id"))
            out["sheet"] = sheet
            out["tier"] = self._tier(ctx, resource)
            type_def = ctx.ruleset.def_for(resource)
            icon_attr = type_def.icon()
            icon = (resource.attributes or {}).get(icon_attr.key) if icon_attr else None
            out["icon"] = {"url": signed_file_url(icon["file_id"])} if isinstance(icon, dict) and icon.get("file_id") else None
        elif kind == "document":
            pages = self._pages(ctx, resource)
            index = min(int(piece.get("page") or 0), max(0, len(pages) - 1))
            page = pages[index] if pages else None
            if isinstance(page, dict) and page.get("kind") == "image" and (page.get("image") or {}).get("file_id"):
                page = {**page, "image": {**page["image"], "url": signed_file_url(page["image"]["file_id"])}}
            out.update({"title": resource.name if ctx.viewer.is_admin else player_name(resource), "page": index,
                        "count": len(pages), "current": page})
        if ctx.viewer.is_admin:
            out["resource_id"] = resource.id
            out["template_id"] = piece.get("template_id")
        return out

    @staticmethod
    def _tier(ctx: RenderContext, resource: Resource) -> dict | None:
        """An item's tier: its first choice variable's value and its place in the options (DnD Lite: rarity). Data,
        not code: no option is named here."""
        type_def = ctx.ruleset.def_for(resource)
        attr = next((a for a in type_def.attributes if a.type == "choice" and a.options), None)
        value = (resource.attributes or {}).get(attr.key) if attr else None
        if attr is None or value not in attr.options:
            return None
        return {"key": attr.key, "label": value, "name": attr.name, "index": attr.options.index(value), "of": len(attr.options)}

    def render(self, ctx: RenderContext, stage_set: StageSet, actors: list[StageActor]) -> dict:
        """Players: the desktop they see, nothing of the others. The DM: that one at the top, with the list (`desks`)
        and which one players see (`desk`); plan 115: one other desktop's content in its `view`, the one their screen
        shows (`ctx.shown`), never all of them."""
        full = self.normalize(stage_set.config)
        active = self._desk(full, None)
        content = self._view(ctx, active, [a for a in actors if desk_of(a) == active["id"]])
        if ctx.viewer.is_admin:
            content["desk"] = active["id"]
            content["desks"] = []
            for desk in full["desks"]:
                mine = [a for a in actors if desk_of(a) == desk["id"]]
                entry = {"id": desk["id"], "name": desk["name"], "count": len(mine)}
                if desk is not active and desk["id"] == ctx.shown_of(stage_set.id, "desk"):
                    entry["view"] = self._view(ctx, desk, mine)
                content["desks"].append(entry)
        return content

    def _view(self, ctx: RenderContext, config: dict, actors: list[StageActor]) -> dict:
        admin = ctx.viewer.is_admin
        ordered = sorted(actors, key=lambda a: (a.sort_order, a.id))
        pieces = [p for p in (self._piece(ctx, a) for a in ordered if admin or (a.config or {}).get("shown", True)) if p]
        content = {"layout": config["layout"], "gap": config["gap"], "background": config["background"], "pieces": pieces,
                   "focus_id": None}
        if config["layout"] == "focus":
            focus = self._focus(config, ordered)
            # A piece only the DM sees isn't in focus for the players: they get no piece in the middle
            if focus is not None and any(p["id"] == focus.id for p in pieces):
                content["focus_id"] = focus.id
        if admin:
            content["config"] = config
            content["templates"] = {"character": ctx.displays.template_choices("character"),
                                    "item": ctx.displays.template_choices("item")}
        return content
