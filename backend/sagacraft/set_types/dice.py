"""Dice roller Set: roll types (from the Saga template, changed by the DM per Set), each member's tray, and 3D rolls
that stay on the Set. See docs/concepts/stages.md ("Dice roller") and domain/dice.py.

- Who can roll (`rollers`: None, everyone who sees it; or some groups and members; the DM always) acts on it on the live
  Stage (SetType.act): add a roll type's dice to their own tray, take one back, roll their tray, clear their row (their
  waiting dice and their rolls). A roll is a character's (plan 120): whoever rolls says which of their characters
  they roll as (`as`; `roll_as`: the ones they control, the first by default; the DM: any, or as themself), and
  the roll is named after it (`by`: the name players see; `player`: who threw it). The DM also clears every row, hides the rolled 3D dice for everyone (`rolled_hidden`:
  the results stay; a new roll shows them again) and picks, unseen, the number a die will land on (`forced`: never sent
  to players).
- A member's tray is theirs: players get only their own waiting dice (the DM gets everyone's).
- A roll: the server draws every value (honouring the DM's picks), reads each group by its roll type, and sends a seed
  so every screen animates the same throw (the frontend lands each die on its value). Rolls stay (a row each) until
  cleared; at most MAX_ROLLS (MAX_ROLLED dice), the oldest go.
- Each die carries its owner's colour and dice style (RenderContext.members), so screens without the Saga's members
  (the live link) draw them right.
- An action's dice (plan 37: the Saga's setting "roll an action's dice") land here too, rolled by the server when the
  action ran: a roll in the dice of the character's player, its result named after the action and its formula.
- Roll requests (plan 107): the DM asks characters for a roll (commands `request.create`, `request.force`,
  `request.dismiss`): one of the roll types, maybe a character variable whose value is added (a number, a counter's
  current value, a calculated value: the character's effective one, read when the roll is made), for some characters
  and character groups. Each character gets a prompt: its players in control (and the DM) see it and roll it (act
  `request.roll`); the roll is a row like any other, its result the dice read by the roll type plus the bonus. The DM
  may say what a prompt's dice land on (`forced`, one value per die: never sent to players). A request goes once its
  prompts are all rolled or dismissed.
- The spotlight (plans 107, 146; act `spotlight`, the DM's): how every screen marks the rolled dice while there are
  some to see: "off", "names" (who rolled them, by their dice), "ring" (and a ring of light around them) or "full"
  (and the Stage dark under them). It stays as the DM set it, roll after roll.
- Over the character (plan 147, setting `over_character`, on at first): a character's dice land by its card in an
  Actors Scene on the Stage (the browsers' work: each screen throws them where the card is on it).
"""
import copy
import math
import secrets
import time

from sqlalchemy import select

from domain import dice as rules
from domain.visibility import can_see
from models import Resource, StageActor, StageSet
from services.errors import BadRequest, Forbidden
from services.resources import controller_ids, player_name
from set_types.base import RenderContext, SetType, TemplateRefs

MAX_TRAY = 30  # one member's waiting dice
MAX_ROLLS, MAX_ROLLED = 12, 60  # rolls kept on the Set, and their dice
MAX_REQUESTS, MAX_PROMPTS, MAX_LABEL = 8, 30, 60  # roll requests waiting, one's prompts, its label's length
TRAY_EDGES = ("bottom", "top", "left", "right")  # where the tray sits; dice are thrown from it
MIN_SPEED, MAX_SPEED, INSTANT = 0.5, 5.0, 5.5  # the throw's speed (1: as first made); INSTANT: no animation
MIN_SIZE, MAX_SIZE = 0.6, 1.8


SPOTLIGHTS = ("off", "names", "ring", "full")  # how the rolled dice are marked on every screen


class DiceRoller(SetType):
    key = "dice"
    template_settings = ("roll_types", "speed", "dice_size", "tray_edge", "rollers", "spotlight", "over_character")
    name = "Dice roller"
    default_size = (900, 520)

    def default_config(self) -> dict:
        return {"roll_types": rules.default_roll_types(), "tray": [], "next_id": 1, "rolls": [], "rollers": None,
                "requests": [], "spotlight": "off", "rolled_hidden": False, "tray_edge": "bottom", "speed": 2.0, "dice_size": 1.0,
                "over_character": True}

    def initial_config(self, ctx: RenderContext) -> dict:
        starting = ctx.ruleset.saga_template.get("dice_rolls")
        return {**self.default_config(), "roll_types": copy.deepcopy(starting) if starting else rules.default_roll_types()}

    def normalize(self, config: dict | None) -> dict:
        config = {**self.default_config(), **copy.deepcopy(config or {})}
        # Before rolls stayed: one shown roll and a history
        old = config.pop("roll", None)
        config.pop("history", None)
        if old and not config["rolls"]:
            config["rolls"] = [{**old, "member_id": None}]
        if config["spotlight"] not in SPOTLIGHTS:  # a Set kept with a number there is fully lit; with nothing, not
            config["spotlight"] = "full" if config["spotlight"] else "off"
        return config

    # -- Saga templates (plan 41): who rolls, by member group key or name (members are the Saga's) -------------

    def template_config(self, config: dict, refs: TemplateRefs) -> dict:
        out = super().template_config(config, refs)
        if isinstance(out.get("rollers"), dict):
            out["rollers"] = {"groups": refs.names_of("member_group", out["rollers"].get("groups"))}
        return out

    def config_from_template(self, ctx: RenderContext, settings: dict, refs: TemplateRefs) -> dict:
        settings = dict(settings) if isinstance(settings, dict) else {}
        if isinstance(settings.get("rollers"), dict):
            settings["rollers"] = {"groups": refs.ids_of("member_group", settings["rollers"].get("groups")), "members": []}
        return super().config_from_template(ctx, settings, refs)

    def validate_config(self, config: dict, current: dict | None = None) -> dict:
        result = self.normalize(current)
        for key, value in (config or {}).items():
            if key == "roll_types":
                try:
                    result[key] = rules.clean_roll_types(value)
                except rules.DiceError as exc:
                    raise BadRequest(str(exc)) from None
                known = {r["id"] for r in result[key]}
                result["tray"] = [d for d in result["tray"] if d["type_id"] in known]
            elif key in ("speed", "dice_size"):
                low, high = (MIN_SPEED, INSTANT) if key == "speed" else (MIN_SIZE, MAX_SIZE)
                if isinstance(value, bool) or not isinstance(value, (int, float)) or not low <= value <= high:
                    raise BadRequest(f"{key}: {low} to {high}")
                result[key] = round(float(value), 2)
            elif key == "over_character":
                if not isinstance(value, bool):
                    raise BadRequest("over_character: true or false")
                result[key] = value
            elif key == "rollers":  # None: everyone who sees it; else some groups and members (the DM always)
                result[key] = None if value is None else _visibility(value)
            elif key == "tray_edge":
                if value not in TRAY_EDGES:
                    raise BadRequest(f"tray_edge: one of {list(TRAY_EDGES)}")
                result[key] = value
            else:
                raise BadRequest(f"Unknown setting '{key}': the tray changes through acts")
        return result

    # -- acts (players and the DM) ---------------------------------------------------

    def can_roll(self, ctx: RenderContext, config: dict) -> bool:
        viewer = ctx.viewer
        if viewer.is_admin:
            return True
        if viewer.role != "player":
            return False
        return config["rollers"] is None or can_see(viewer, config["rollers"])

    def act(self, ctx: RenderContext, stage_set: StageSet, member_id: int, name: str, args: dict) -> None:
        config = self.normalize(stage_set.config)
        admin = ctx.viewer.is_admin
        tray = config["tray"]
        mine = [d for d in tray if d["member_id"] == member_id]
        if name in ("tray.add", "tray.take", "roll", "variable.roll") and not self.can_roll(ctx, config):
            raise Forbidden("You don't roll on this dice roller")
        if name == "tray.add":
            # One roll type (`type_id`) or several at once, in order (`type_ids`: the dice a member added in a row)
            type_ids = args.get("type_ids") if isinstance(args.get("type_ids"), list) else [args.get("type_id")]
            if not type_ids or len(type_ids) > MAX_TRAY:
                raise BadRequest(f"At most {MAX_TRAY} dice at once: roll first")
            for type_id in type_ids:
                roll_type = next((r for r in config["roll_types"] if r["id"] == type_id), None)
                if roll_type is None:
                    raise BadRequest("That roll isn't on this dice roller")
                count = sum(d["count"] for d in roll_type["dice"])
                if len(mine) + count > MAX_TRAY:
                    raise BadRequest(f"At most {MAX_TRAY} dice at once: roll first")
                # The same roll again joins your group of it: its dice are read (summed) together
                same = next((d["group"] for d in mine if d["type_id"] == roll_type["id"]), None)
                group = same if same is not None else config["next_id"]
                if same is None:
                    config["next_id"] += 1
                for line in roll_type["dice"]:
                    for _ in range(line["count"]):
                        die = {"id": config["next_id"], "group": group, "type_id": roll_type["id"], "sides": line["sides"],
                               "member_id": member_id, "forced": None}
                        tray.append(die)
                        mine.append(die)
                        config["next_id"] += 1
        elif name == "tray.take":  # one of a roll type back out of your tray (its last dice)
            roll_type = next((r for r in config["roll_types"] if r["id"] == args.get("type_id")), None)
            ours = [d for d in mine if d["type_id"] == args.get("type_id")]
            if roll_type is None or not ours:
                raise BadRequest("None of those to take back")
            per = sum(d["count"] for d in roll_type["dice"]) or 1
            gone = {d["id"] for d in ours[-per:]}
            config["tray"] = [d for d in tray if d["id"] not in gone]
        elif name == "tray.remove":
            group = [d for d in tray if d["group"] == args.get("group")]
            if not group:
                raise BadRequest("Those dice aren't in the tray")
            if not admin and group[0]["member_id"] != member_id:
                raise Forbidden("Only whoever added them (or the DM) takes them back")
            config["tray"] = [d for d in tray if d["group"] != args.get("group")]
        elif name == "tray.force":  # the DM's unseen pick of where a die lands
            if not admin:
                raise Forbidden("Only the DM picks")
            die = next((d for d in tray if d["id"] == args.get("die_id")), None)
            if die is None:
                raise BadRequest("That die isn't in the tray")
            value = args.get("value")
            if value is not None and (isinstance(value, bool) or not isinstance(value, int) or not 1 <= value <= die["sides"]):
                raise BadRequest(f"A d{die['sides']} lands on 1 to {die['sides']}")
            die["forced"] = value
        elif name == "roll":  # your own tray
            if not mine:
                raise BadRequest("Your tray is empty: add dice first")
            config["rolls"].append(self._roll(ctx, config, mine, member_id, self._as(ctx, member_id, args.get("as"))))
            config["tray"] = [d for d in tray if d["member_id"] != member_id]
            config["rolled_hidden"] = False  # a new row: every rolled die shows again
            _keep_latest(config)
        elif name == "tray.clear":  # plan 63: your waiting dice back out (the roll called off); your rolls stay
            config["tray"] = [d for d in tray if d["member_id"] != member_id]
        elif name == "clear":  # your row: your waiting dice and your rolls
            config["tray"] = [d for d in tray if d["member_id"] != member_id]
            config["rolls"] = [r for r in config["rolls"] if r.get("member_id") != member_id]
        elif name == "clear.all":
            if not admin:
                raise Forbidden("The DM clears every row")
            config["tray"], config["rolls"], config["rolled_hidden"] = [], [], False
        elif name == "request.roll":  # a prompt: its character's players in control, or the DM for them
            request, prompt = _prompt(config, args.get("prompt_id"))
            resource = _characters(ctx, [prompt["resource_id"]]).get(prompt["resource_id"])
            if resource is None:
                raise BadRequest("That character is gone")
            if not admin and member_id not in _controllers(ctx, resource):
                raise Forbidden("That roll isn't yours")
            choice = _choice(request.get("choices"), args.get("roll"))
            config["rolls"].append(self._request_roll(ctx, config, request, prompt, resource, member_id, choice))
            _drop_prompts(config, {prompt["id"]})
            config["rolled_hidden"] = False
            _keep_latest(config)
        elif name == "variable.roll":  # plan 112: one of a variable's named rolls, for a character you control
            resource = _characters(ctx, _ids([args.get("resource_id")], "resource_id")).get(args.get("resource_id"))
            if resource is None:
                raise BadRequest("Character not found")
            if not admin and member_id not in _controllers(ctx, resource):
                raise Forbidden("That character isn't yours")
            key = str(args.get("variable") or "")
            choices = _named(ctx, config, key)
            if not choices:
                raise BadRequest("This dice roller has no roll for that")
            thing = ctx.ruleset.character_variable(key).name
            request = {"label": thing, "roll": choices[0]["roll"], "variable": key, "thing": thing}
            config["rolls"].append(self._request_roll(ctx, config, request, {"forced": None}, resource, member_id,
                                                      _choice(choices, args.get("roll"))))
            config["rolled_hidden"] = False
            _keep_latest(config)
        elif name == "spotlight":  # how every screen marks the rolled dice, until the DM says otherwise
            if not admin:
                raise Forbidden("The DM lights the dice")
            if args.get("mode") not in SPOTLIGHTS:
                raise BadRequest(f"mode: one of {list(SPOTLIGHTS)}")
            config["spotlight"] = args["mode"]
        elif name == "rolls.hide":  # the DM hides (or shows) the rolled 3D dice for everyone; the results stay
            if not admin:
                raise Forbidden("The DM hides the rolled dice")
            config["rolled_hidden"] = bool(args.get("hidden", True))
        else:
            raise BadRequest(f"Unknown act '{name}'")
        stage_set.config = config

    # -- roll requests (plan 107): the DM's commands --------------------------------------

    def command(self, ctx: RenderContext, stage_set: StageSet, name: str, args: dict) -> None:
        config = self.normalize(stage_set.config)
        if name == "request.create":
            if len(config["requests"]) >= MAX_REQUESTS:
                raise BadRequest(f"At most {MAX_REQUESTS} roll requests at once: dismiss one first")
            config["requests"].append(self._request(ctx, config, args))
        elif name == "request.force":  # the DM's unseen pick of what a prompt's dice land on (values None: random)
            request, prompt = _prompt(config, args.get("prompt_id"))
            prompt["forced"] = _forced(request["roll"], args.get("values"))
        elif name == "request.dismiss":  # one prompt, or a whole request
            if args.get("prompt_id") is not None:
                gone = {_prompt(config, args["prompt_id"])[1]["id"]}
            else:
                request = next((r for r in config["requests"] if r["id"] == args.get("request_id")), None)
                if request is None:
                    raise BadRequest("That roll request is over")
                gone = {p["id"] for p in request["prompts"]}
            _drop_prompts(config, gone)
        else:
            raise BadRequest(f"Unknown command '{name}'")
        stage_set.config = config

    def _request(self, ctx: RenderContext, config: dict, args: dict) -> dict:
        """A new request: {type_id, variable (None: no bonus), label, resource_ids, group_ids (character groups: their
        characters), values (what the dice land on, for every prompt)}."""
        variables = ctx.ruleset.sort_variables("character")  # numbers, counters, calculated values: what adds up
        key = args.get("variable")
        if key is not None and key not in variables:
            raise BadRequest("The bonus is a number, a counter or a calculated value of the Saga's characters")
        # Plan 112: no roll type picked, for a variable with named rolls: whoever rolls picks one of them
        choices = _named(ctx, config, key) if args.get("type_id") is None and key is not None else None
        if choices and args.get("roll") is not None:  # plan 120: one of them, asked for by name (from a sheet)
            choices = [_choice(choices, args.get("roll"))]
        roll_type = choices[0]["roll"] if choices else next((r for r in config["roll_types"] if r["id"] == args.get("type_id")), None)
        if roll_type is None:
            raise BadRequest("That roll isn't on this dice roller")
        ids = list(_ids(args.get("resource_ids"), "resource_ids"))
        for group_id in _ids(args.get("group_ids"), "group_ids"):
            group = ctx.displays.groups_by_id.get(group_id)
            if group is None:
                raise BadRequest("Group not found")
            ids += [link.resource_id for link in group.members]
        found = _characters(ctx, ids)
        ids = [i for i in dict.fromkeys(ids) if i in found]
        if not ids:
            raise BadRequest("Pick who rolls")
        if len(ids) > MAX_PROMPTS:
            raise BadRequest(f"At most {MAX_PROMPTS} characters in one request")
        forced = _forced(roll_type, args.get("values"))
        thing = variables[key][0] if key is not None else None
        label = " ".join(str(args.get("label") or "").split())[:MAX_LABEL] or thing or roll_type["name"]
        if choices and len(choices) == 1 and not args.get("label"):
            label = f"{thing} ({choices[0]['name']})"[:MAX_LABEL]
        first = config["next_id"]
        config["next_id"] += len(ids) + 1
        return {"id": first, "label": label, "roll": copy.deepcopy(roll_type), "variable": key, "thing": thing,
                "choices": choices or None,
                "prompts": [{"id": first + 1 + n, "resource_id": i, "forced": copy.copy(forced)} for n, i in enumerate(ids)]}

    def _request_roll(self, ctx: RenderContext, config: dict, request: dict, prompt: dict, resource: Resource,
                      member_id: int, choice: dict | None = None) -> dict:
        """A prompt rolled: its dice (the DM's picks honoured), read by its roll type, plus the character's bonus. In
        the dice of whoever rolled; the DM rolling for a player's character throws that player's (its row is theirs).
        `choice`: the named roll picked (plan 112): its roll type, its bonus or none."""
        roll_type = choice["roll"] if choice else request["roll"]
        owner_id = member_id
        if ctx.viewer.is_admin:
            players = sorted(i for i in _controllers(ctx, resource) if ctx.members.get(i)["role"] == "player")
            owner_id = players[0] if players else member_id
        owner = ctx.members.get(owner_id)
        sides = _sides(roll_type)
        forced = prompt.get("forced") or []
        if choice and forced and len(forced) < len(sides):  # the DM's pick, whichever named roll: every die of it
            forced = [forced[i % len(forced)] for i in range(len(sides))]
        values = [(forced[i] if i < len(forced) and forced[i] is not None and forced[i] <= s else None) or rules.roll_value(s)
                  for i, s in enumerate(sides)]
        marks = rules.counted(roll_type["read"], roll_type.get("x", 0), values)
        natural = rules.read_result(roll_type, values)
        adds = not choice or choice["add"]
        bonus = _bonus(ctx, resource, request["variable"]) if adds else 0
        told = {"character": player_name(resource) or "Someone", "thing": request["thing"] if adds else None, "natural": natural,
                "bonus": bonus}
        if choice:
            told["named"] = choice["name"]
        if owner_id != member_id:
            told["rolled_by"] = ctx.members.get(member_id)["name"]
        first = config["next_id"]
        config["next_id"] += len(sides) + 1
        group = {"group": first, "type_id": roll_type["id"], "label": rules.label(roll_type),
                 "name": f"{request['label']} ({choice['name']})" if choice and len(request.get("choices") or [0, 0]) > 1
                 else request["label"],
                 "times": 1, "member": owner["name"], "color": owner["color"], "style": owner["style"],
                 "dice": [{"id": first + 1 + n, "sides": s, "value": v, "counted": m}
                          for n, (s, v, m) in enumerate(zip(sides, values, marks))],
                 "result": natural + bonus, "request": told}
        return {"id": secrets.randbelow(2**31), "seed": secrets.randbelow(2**31), "member_id": owner_id,
                **_who(owner, resource), "color": owner["color"], "groups": [group], "at": int(time.time())}

    def action_rolled(self, ctx: RenderContext, stage_set: StageSet, roll: dict) -> bool:
        """An action's dice, already rolled (their values the action's): thrown here in their owner's dice, one result
        per formula ("Short rest (1d8 + con)": its value), on a row of their owner's."""
        config = self.normalize(stage_set.config)
        owner = ctx.members.get(roll["member_id"])
        groups, thrown = [], 0
        for formula in roll.get("formulas") or []:
            # Dice the tray can draw (a d3 can't be thrown), and not too many at once
            dice = [d for d in formula.get("dice") or [] if d.get("sides") in rules.SIDES][:max(0, MAX_TRAY - thrown)]
            if not dice:
                continue
            thrown += len(dice)
            group_id = config["next_id"]
            config["next_id"] += 1
            out_dice = []
            for die in dice:
                out_dice.append({"id": config["next_id"], "sides": die["sides"], "value": int(die["value"]), "counted": True})
                config["next_id"] += 1
            groups.append({"group": group_id, "type_id": "action", "name": f"{roll['action']} ({formula['formula']})",
                           "label": formula["formula"], "times": 1, "member": owner["name"], "color": owner["color"],
                           "style": owner["style"], "dice": out_dice, "result": formula["value"],
                           **({"icon": roll["icon"]} if roll.get("icon") else {})})
        if not groups:
            return False
        config["rolls"].append({"id": secrets.randbelow(2**31), "seed": secrets.randbelow(2**31), "member_id": roll["member_id"],
                                "by": roll.get("character") or owner["name"], "player": owner["name"],
                                "color": owner["color"], "groups": groups, "at": int(time.time()),
                                **({"resource_id": roll["resource_id"]} if roll.get("resource_id") else {}),
                                **({"actor_id": roll["actor_id"]} if roll.get("actor_id") else {})})
        config["rolled_hidden"] = False
        _keep_latest(config)
        stage_set.config = config
        return True

    def _as(self, ctx: RenderContext, member_id: int, resource_id) -> Resource | None:
        """Plan 120: the character a member rolls as (one they control; the DM: any). None: as themself."""
        if resource_id is None:
            return None
        resource = _characters(ctx, _ids([resource_id], "as")).get(resource_id)
        if resource is None:
            raise BadRequest("Character not found")
        if not ctx.viewer.is_admin and member_id not in _controllers(ctx, resource):
            raise Forbidden("That character isn't yours")
        return resource

    def _roll(self, ctx: RenderContext, config: dict, dice_in: list[dict], member_id: int,
              character: Resource | None = None) -> dict:
        types = {r["id"]: r for r in config["roll_types"]}
        groups: dict[int, list[dict]] = {}
        for die in dice_in:
            groups.setdefault(die["group"], []).append(die)
        out_groups = []
        for group_id, dice in groups.items():
            roll_type = types[dice[0]["type_id"]]
            values = [d["forced"] or rules.roll_value(d["sides"]) for d in dice]
            marks = rules.counted(roll_type["read"], roll_type.get("x", 0), values)
            owner = ctx.members.get(dice[0]["member_id"])
            per = sum(d["count"] for d in roll_type["dice"]) or 1
            times = max(1, len(dice) // per)
            out_groups.append({
                "group": group_id, "type_id": roll_type["id"], "name": roll_type["name"] + (f" ×{times}" if times > 1 else ""),
                "label": rules.label(roll_type), "times": times,
                "member": owner["name"], "color": owner["color"], "style": owner["style"],
                "dice": [{"id": d["id"], "sides": d["sides"], "value": v, "counted": m} for d, v, m in zip(dice, values, marks)],
                "result": rules.read_result(roll_type, values),
            })
        me = ctx.members.get(member_id)
        return {"id": secrets.randbelow(2**31), "seed": secrets.randbelow(2**31), "member_id": member_id,
                **_who(me, character), "color": me["color"], "groups": out_groups, "at": int(time.time())}

    # -- render ----------------------------------------------------------------

    def render(self, ctx: RenderContext, stage_set: StageSet, actors) -> dict:
        config = self.normalize(stage_set.config)
        admin = ctx.viewer.is_admin
        tray = []
        for die in config["tray"]:
            if not admin and die["member_id"] != ctx.viewer.member_id:
                continue  # someone else's roll in the making: theirs
            owner = ctx.members.get(die["member_id"])
            item = {"id": die["id"], "group": die["group"], "type_id": die["type_id"], "sides": die["sides"],
                    "member_id": die["member_id"], "member": owner["name"], "color": owner["color"], "style": owner["style"]}
            if admin:
                item["forced"] = die["forced"]  # the DM's pick: players never get it
            tray.append(item)
        out = {"roll_types": [{**r, "label": rules.label(r)} for r in config["roll_types"]], "tray": tray,
               "tray_edge": config["tray_edge"], "speed": config["speed"], "dice_size": config["dice_size"],
               "over_character": bool(config["over_character"]),
               "rolls": _rolls_seen(ctx, stage_set, config["rolls"]), "rolled_hidden": config["rolled_hidden"], "can_roll": self.can_roll(ctx, config),
               "requests": self._requests(ctx, config), "spotlight": config["spotlight"], "roll_as": _roll_as(ctx)}
        if admin:
            out["rollers"] = config["rollers"]
            out["ask"] = _ask(ctx, config)
        return out

    def _requests(self, ctx: RenderContext, config: dict) -> list[dict]:
        """The roll requests as this viewer gets them: the prompts of the characters they control (the DM: every
        prompt, with what its dice will land on), each with the bonus its character has now."""
        requests = config["requests"]
        found = _characters(ctx, [p["resource_id"] for r in requests for p in r["prompts"]])
        admin = ctx.viewer.is_admin
        out = []
        for request in requests:
            prompts = []
            for prompt in request["prompts"]:
                resource = found.get(prompt["resource_id"])
                mine = resource is not None and ctx.viewer.member_id in _controllers(ctx, resource)
                if not admin and not mine:
                    continue
                item = {"id": prompt["id"], "resource_id": prompt["resource_id"], "mine": mine,
                        "name": resource.name if resource is not None else "Someone who's gone",
                        "bonus": _bonus(ctx, resource, request["variable"]) if resource is not None else 0}
                if admin:
                    item["forced"] = prompt.get("forced")  # the DM's pick: players never get it
                prompts.append(item)
            if prompts:
                item = {"id": request["id"], "label": request["label"], "thing": request["thing"],
                        "dice": rules.label(request["roll"]), "sides": _sides(request["roll"]), "prompts": prompts}
                if request.get("choices"):  # plan 112: whoever rolls picks one
                    item["choices"] = [{"key": c["key"], "name": c["name"], "dice": rules.label(c["roll"]), "add": c["add"]}
                                       for c in request["choices"]]
                out.append(item)
        return out


def _who(member: dict, character: Resource | None) -> dict:
    """Plan 120: whose roll it is: the character's (by the name players see), its player kept beside it; a roll as
    nobody is the member's own."""
    if character is None:
        return {"by": member["name"], "player": member["name"]}
    return {"by": player_name(character) or "Someone", "player": member["name"], "resource_id": character.id}


def _roll_as(ctx: RenderContext) -> list[dict]:
    """Plan 120: the characters this viewer rolls as, the first one theirs by default: a player's own (the ones
    they control); the DM's: the ones a roll can be asked of."""
    if ctx.viewer.is_admin:
        return []  # the DM picks among `ask.characters`
    names = ctx.members.character_names()
    return [{"id": i, "name": names[i]} for i in ctx.members.get(ctx.viewer.member_id)["characters"] if i in names]


def _keep_latest(config: dict) -> None:
    """The latest rolls only (and not too many dice on the Set): the oldest go."""
    while len(config["rolls"]) > MAX_ROLLS or (
            len(config["rolls"]) > 1 and sum(len(g["dice"]) for r in config["rolls"] for g in r["groups"]) > MAX_ROLLED):
        config["rolls"].pop(0)


def _sides(roll_type: dict) -> list[int]:
    """A roll type's dice, one by one."""
    return [line["sides"] for line in roll_type["dice"] for _ in range(line["count"])]


def _ids(value, label: str) -> list[int]:
    if value is None:
        return []
    if not isinstance(value, list) or any(isinstance(i, bool) or not isinstance(i, int) for i in value):
        raise BadRequest(f"{label}: a list of ids")
    return value


def _forced(roll_type: dict, raw) -> list | None:
    """What a roll's dice land on, one value per die in order (None: that die rolls); None: they all roll."""
    sides = _sides(roll_type)
    if raw is None:
        return None
    if not isinstance(raw, list) or len(raw) > len(sides):
        raise BadRequest(f"One number per die ({len(sides)})")
    out = []
    for value, s in zip(raw, sides):
        if value is not None and (isinstance(value, bool) or not isinstance(value, int) or not 1 <= value <= s):
            raise BadRequest(f"A d{s} lands on 1 to {s}")
        out.append(value)
    return out if any(v is not None for v in out) else None


def _prompt(config: dict, prompt_id) -> tuple[dict, dict]:
    for request in config["requests"]:
        for prompt in request["prompts"]:
            if prompt["id"] == prompt_id:
                return request, prompt
    raise BadRequest("That roll was made or called off")


def _drop_prompts(config: dict, gone: set[int]) -> None:
    """Prompts rolled or dismissed; a request with none left is over."""
    for request in config["requests"]:
        request["prompts"] = [p for p in request["prompts"] if p["id"] not in gone]
    config["requests"] = [r for r in config["requests"] if r["prompts"]]


def _characters(ctx: RenderContext, ids: list[int]) -> dict[int, Resource]:
    """The Saga's characters among these ids."""
    if not ids:
        return {}
    book = ctx.displays
    rows = book.db.scalars(select(Resource).where(Resource.saga_id == book.saga_id, Resource.kind == "character",
                                                  Resource.id.in_(set(ids)))).all()
    return {r.id: r for r in rows}


def _rolls_seen(ctx: RenderContext, stage_set: StageSet, rolls: list[dict]) -> list[dict]:
    """Plan 148: the rolls this viewer gets. The DM: all. A player: not those of a character whose cards on this
    Stage are all hidden from them (an instance: its own card), unless the character is theirs. A character with no
    card here rolls in the open, as ever."""
    if ctx.viewer.is_admin or not any(r.get("resource_id") for r in rolls):
        return rolls
    book = ctx.displays
    ids = {r["resource_id"] for r in rolls if r.get("resource_id")}
    cards: dict[int, list[StageActor]] = {}
    for actor in book.db.scalars(select(StageActor).join(StageSet, StageSet.id == StageActor.set_id)
                                 .where(StageSet.stage_id == stage_set.stage_id, StageActor.resource_id.in_(ids))).all():
        cards.setdefault(actor.resource_id, []).append(actor)
    characters = _characters(ctx, list(ids)) if cards else {}

    def seen(roll: dict) -> bool:
        own = cards.get(roll.get("resource_id") or 0)
        if not own:
            return True
        own = [a for a in own if a.id == roll.get("actor_id")] or own
        if any(can_see(ctx.viewer, a.visibility) for a in own):
            return True
        character = characters.get(roll["resource_id"])
        return character is not None and ctx.viewer.member_id in _controllers(ctx, character)

    return [r for r in rolls if seen(r)]


def _controllers(ctx: RenderContext, resource: Resource) -> set[int]:
    """The members in control of a character (the viewer among them, when one of their groups edits it)."""
    return controller_ids(ctx.ruleset, resource, ctx.viewer)


def _bonus(ctx: RenderContext, resource: Resource, key: str | None) -> int:
    """What a character adds to a roll: its effective value of the variable now (a counter: its current value), whole."""
    if key is None:
        return 0
    from services.calculated import resource_values
    from services.conditions import effective

    values, _ = effective(ctx.ruleset, resource, dict(resource.attributes or {}), list(resource.conditions or []))
    value = {**values, **resource_values(ctx.displays.db, ctx.ruleset, resource, values)}.get(key)
    if isinstance(value, dict):
        value = value.get("current")
    return math.floor(value) if isinstance(value, (int, float)) and not isinstance(value, bool) else 0


def _named(ctx: RenderContext, config: dict, key: str) -> list[dict]:
    """A variable's named rolls (plan 112) this dice roller can make: each with its roll type."""
    types = {r["id"]: r for r in config["roll_types"]}
    return [{"key": n["key"], "name": n["name"], "add": n["add"], "roll": copy.deepcopy(types[n["roll"]])}
            for n in ctx.ruleset.named_rolls(key) if n["roll"] in types]


def _choice(choices: list[dict] | None, key) -> dict | None:
    """The named roll picked (the first when none is named); None: the request has no choices."""
    if not choices:
        return None
    if key is None:
        return choices[0]
    found = next((c for c in choices if c["key"] == key), None)
    if found is None:
        raise BadRequest("That roll isn't one of its rolls")
    return found


def _ask(ctx: RenderContext, config: dict) -> dict:
    """What the DM makes a roll request from: the variables that can add up, the character groups (with their
    characters) and the characters to pick one by one (player characters, and those in a group)."""
    book = ctx.displays
    grouped = {link.resource_id for g in book.groups for link in g.members}
    rows = book.db.execute(select(Resource.id, Resource.name, Resource.type).where(
        Resource.saga_id == book.saga_id, Resource.kind == "character").order_by(Resource.name)).all()
    player_types = {t for (kind, t), d in ctx.ruleset.types.items() if kind == "character" and d.player}
    characters = [{"id": r.id, "name": r.name, "player": r.type in player_types} for r in rows
                  if r.type in player_types or r.id in grouped]
    known = {c["id"] for c in characters}
    categories = {c["key"]: c["name"] for c in ctx.ruleset.variable_categories}
    variables = []
    for k, (name, _) in ctx.ruleset.sort_variables("character").items():
        attr = ctx.ruleset.character_variable(k)
        variables.append({"key": k, "name": name, "category": categories.get(attr.of_category) if attr is not None else None,
                          "rolls": [n["name"] for n in _named(ctx, config, k)]})
    return {"variables": variables,
            "groups": [{"id": g.id, "name": g.name, "color": g.color, "party": bool(g.player_party and g.active),
                        "resource_ids": [link.resource_id for link in g.members if link.resource_id in known]}
                       for g in book.groups if g.members],
            "characters": characters}


def _visibility(value) -> dict:
    """Some groups and members (ids; ids from elsewhere simply never match a viewer)."""
    if not isinstance(value, dict):
        raise BadRequest("rollers: {groups, members}")
    out = {}
    for key in ("groups", "members"):
        ids = value.get(key, [])
        if not isinstance(ids, list) or any(isinstance(i, bool) or not isinstance(i, int) for i in ids):
            raise BadRequest(f"rollers.{key}: a list of ids")
        out[key] = sorted(set(ids))
    return out
