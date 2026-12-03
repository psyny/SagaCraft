"""character display templates place their @conditions: each view that didn't (and so showed them where the mode's
default put them) gets them there, so nothing changes until the DM moves or removes them

Revision ID: d4b8f2a6c915
Revises: a1d5c8e2f417
Create Date: 2026-12-07 10:00:00

"""
import copy
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'd4b8f2a6c915'
down_revision: Union[str, None] = 'a1d5c8e2f417'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

CONDITIONS = "@conditions"
# Where they showed (region, style), per mode (domain/display.CONDITIONS_PLACES when this ran)
PLACES = {"face": ("bottom", "icons"), "full": ("bottom", "icons"), "none": ("bottom", "icons"),
          "immersive": ("bottom_panel", "list"), "informative": ("body", "list"), "token": ("token", "icons")}
ELEMENT = {"bar": "round", "gradient": False, "value_shown": "current_max", "icon": "balls", "icons": 4, "icon_gap": 5,
           "logic": "full_variant", "hide_full": False, "color": "theme", "number_color": "theme", "show_label": True}
MAX_ELEMENTS = 40

templates = sa.table("display_templates", sa.column("id", sa.Integer), sa.column("kind", sa.String),
                     sa.column("config", sa.JSON))


def placed(config: dict) -> dict | None:
    """The config with its conditions placed (None: nothing to place). A mode or view it doesn't have is written as it
    reads (a mode: its default, the name only; a view: empty), then placed: they showed there too."""
    from domain.display import view_regions

    out = copy.deepcopy(config)
    modes = out.setdefault("modes", {})
    changed = False
    for mode, (region, style) in PLACES.items():
        if not isinstance(modes.get(mode), dict):
            modes[mode] = {}
        for view in ("player", "dm"):
            regions = modes[mode].get(view)
            if not isinstance(regions, dict):
                regions = modes[mode][view] = view_regions(config, mode, view)
            elements = [e for es in regions.values() for e in (es or []) if isinstance(e, dict)]
            if any(e.get("key") == CONDITIONS for e in elements) or len(elements) >= MAX_ELEMENTS:
                continue
            regions.setdefault(region, []).append({"key": CONDITIONS, "style": style, **ELEMENT})
            changed = True
    return out if changed else None


def upgrade() -> None:
    bind = op.get_bind()
    rows = bind.execute(sa.select(templates.c.id, templates.c.config).where(templates.c.kind == "character")).all()
    for template_id, config in rows:
        if not isinstance(config, dict):
            continue
        if config.get("version") != 3:
            from domain.display import upgrade as as_version_3  # an older config: as it's read, then placed

            config = as_version_3(config)
        new = placed(config)
        if new is not None:
            bind.execute(templates.update().where(templates.c.id == template_id).values(config=new))


def downgrade() -> None:
    pass  # placed conditions show as they did before
