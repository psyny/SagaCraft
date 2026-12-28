"""Request bodies. Responses are plain dicts built by the services (already filtered per viewer)."""
from typing import Any

from pydantic import BaseModel, Field


class LoginIn(BaseModel):
    login: str
    password: str


class SystemAdminIn(BaseModel):
    login: str
    password: str = ""
    permissions: list[str] = Field(default_factory=list)


class SagaActive(BaseModel):
    active: bool


class SagaDmIn(BaseModel):
    account: str | None = None  # "existing" or "new"
    login: str
    password: str | None = None
    display_name: str = ""


class AccountIn(BaseModel):
    login: str
    password: str


class AccountUpdate(BaseModel):
    login: str | None = None
    is_active: bool | None = None
    password: str | None = None  # a new password, set by a system admin


class SystemAdminUpdate(BaseModel):
    permissions: list[str]


class UploadLimitsIn(BaseModel):
    categories: dict[str, dict[str, float]]


class CleanupSettingsIn(BaseModel):
    """Days kept (plan 95): the undo history, and pictures nothing uses anymore."""
    data_days: int | None = None
    picture_days: int | None = None


class SagaIn(BaseModel):
    name: str
    ruleset_key: str = "dnd_lite"
    admin_login: str
    admin_password: str | None = None
    admin_display_name: str = ""  # the DM's display name in the new Saga
    admin_account: str | None = None  # "new": make the DM's account; "existing": an account that exists (plan 42)
    template: dict[str, Any] | None = None  # a Saga template file (instead of a built-in one)


class MemberIn(BaseModel):
    login: str
    password: str | None = None
    display_name: str = ""  # in this Saga (empty: the login)
    role: str = "player"
    account: str | None = None  # "new": make the account; "existing": add one (plan 42)


class MemberUpdate(BaseModel):
    role: str


class GroupIn(BaseModel):
    name: str
    member_ids: list[int] = Field(default_factory=list)


class Visibility(BaseModel):
    groups: list[int] = Field(default_factory=list)
    members: list[int] = Field(default_factory=list)
    owner: bool = False  # resources and folders: their owners see it (elsewhere ignored)


class ResourceIn(BaseModel):
    kind: str
    type: str | None = None  # a character's type also says if it's a player character (plan 40)
    instanceable: bool | None = None
    group_ids: list[int] | None = None
    attributes: dict[str, Any] = Field(default_factory=dict)
    visibility: Visibility | None = None
    presentation: dict[str, Any] | None = None  # {"alias": ..., "hide_name": ...}: the name players see
    tags: list[str] | None = None
    folder_id: int | None = None  # documents, items, locations: the folder it's filed in
    owners: list[int] | None = None  # kinds without Players in control: its owners (members)
    editors: Visibility | None = None  # characters: who can edit (default: its owners)
    active: bool | None = None  # characters: an inactive one stays out of Actor Sets and its groups
    archetypes: list[dict[str, Any]] | None = None  # characters: [{"key", "level"}] (the DM's)
    build: dict[str, Any] | None = None  # characters: their build (plan 100: picks, scores, archetypes by hand)
    done: bool = False  # ...and its building session ends: its choices are locked (plan 105)
    subject_id: int | None = None  # documents (plan 88): its main subject (a character, a location, an item)


class ResourceUpdate(BaseModel):
    attributes: dict[str, Any] | None = None
    type: str | None = None  # characters: move it to another type (the DM)
    instanceable: bool | None = None
    group_ids: list[int] | None = None
    visibility: Visibility | None = None
    presentation: dict[str, Any] | None = None
    tags: list[str] | None = None
    folder_id: int | None = None  # 0 takes it out of its folder
    owners: list[int] | None = None
    editors: Visibility | None = None
    active: bool | None = None
    archetypes: list[dict[str, Any]] | None = None  # characters: [{"key", "level"}] (the DM's)
    build: dict[str, Any] | None = None  # characters: their build (plan 100: picks, scores, archetypes by hand)
    done: bool = False  # ...and its building session ends: its choices are locked (plan 105)
    subject_id: int | None = None  # documents (plan 88): its main subject (null: none; left out: unchanged)


class FolderIn(BaseModel):
    kind: str = "document"
    name: str


class FolderRename(BaseModel):
    """A folder's name and/or who sees it (inherit: its resources keep theirs; else visibility overrides them)."""
    name: str | None = None
    inherit: bool | None = None
    visibility: Visibility | None = None


class FileIn(BaseModel):
    """Move resources into a folder (folder_id None or 0: out of folders)."""
    folder_id: int | None = None
    resource_ids: list[int] = Field(default_factory=list, max_length=500)


class MapCommand(BaseModel):
    name: str
    args: dict[str, Any] = Field(default_factory=dict)


class FogPresetIn(BaseModel):
    name: str | None = None
    look: dict[str, Any] | None = None
    copy_of: int | None = None  # start from another preset


class FogPresetUpdate(BaseModel):
    name: str | None = None
    changes: dict[str, Any] | None = None


class CounterChange(BaseModel):
    key: str
    delta: float | None = None
    current: float | None = None


class StageIn(BaseModel):
    name: str = ""


class StageUpdate(BaseModel):
    name: str | None = None
    layout: str | None = None  # canvas | interface
    environment_id: int | None = None  # EFX: its environment (null: none; leave it out to keep it)
    controls: dict[str, bool] | None = None  # its own controls: {"efx": bool, "actions": bool, "stages": bool}
    paused: bool | None = None  # paused by the DM (plan 58)


class LayersIn(BaseModel):
    """The Stage's Sets from the bottom layer to the top."""
    set_ids: list[int]


class LiveIn(BaseModel):
    stage_id: int | None


class SetIn(BaseModel):
    type: str
    name: str | None = None
    x: int | None = None
    y: int | None = None
    config: dict[str, Any] | None = None


class SetUpdate(BaseModel):
    name: str | None = None
    x: int | None = None
    y: int | None = None
    width: int | None = None
    height: int | None = None
    layer: int | None = None
    transparent: bool | None = None
    off: bool | None = None  # put away: drawn for no one until the DM brings it back
    screen: dict[str, Any] | None = None  # interface layout: {anchor, width, height, x, y} in % of the screen
    toolbars: dict[str, Any] | None = None  # {key: {anchor, vertical, x, y, size, hidden, outside} or null (default)}
    visibility: Visibility | None = None
    config: dict[str, Any] | None = None


class ActorsIn(BaseModel):
    resource_ids: list[int] = Field(default_factory=list)  # repeat an instanceable one for several instances
    group_ids: list[int] = Field(default_factory=list)  # a one-time shortcut for adding their creatures
    tab_id: int | None = None  # Actors Scene: the tab they go to (default: the active tab)
    take_id: int | None = None  # Actors Scene: the take they go to (default: the live take; plan 96)
    desk_id: int | None = None  # Desktop: the desktop they go on (default: the one players see; plan 113)
    hidden: bool = True


class ActorValues(BaseModel):
    attributes: dict[str, Any]


class SetCommand(BaseModel):
    name: str
    args: dict[str, Any] = Field(default_factory=dict)


class CharacterGroupIn(BaseModel):
    name: str | None = None
    player_party: bool | None = None
    active: bool | None = None
    favorite: bool | None = None
    color: str | None = None  # "#rrggbb"
    sort_order: int | None = None
    members: list[dict[str, int]] | None = None  # [{"resource_id": 3, "count": 2}]
    attributes: dict[str, Any] | None = None  # the template's group variables: {key: value}
    alliances: dict[str, str | None] | None = None  # plan 62: {other group id: "ally" | "enemy" | "neutral"}


class AttentionIn(BaseModel):
    set_id: int
    actor_id: int | None = None
    target: dict[str, Any] | None = None  # a Set type's own target, e.g. {"tiles": [[3, 4]]} on a map


class TemplateIn(BaseModel):
    name: str = ""
    copy_from: int | None = None
    kind: str = "character"  # characters or items


class TemplateUpdate(BaseModel):
    name: str | None = None
    color: str | None = None  # "#rrggbb"
    # Regions to replace: {"face": {"player": {"bottom": [{"key": "hp", "style": "discrete"}]}}}
    modes: dict[str, Any] | None = None
    token_style: str | None = None  # the token's border: gradient, simple, chip (plan 59: `visual`'s token style)
    visual: dict[str, Any] | None = None  # plan 59: each mode's border: {mode: {style, color, custom, width}}


class DisplayDefaultIn(BaseModel):
    kind: str = "character"
    type: str | None = None  # the type whose default it is
    template_id: int | None = None
