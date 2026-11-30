"""Register SVG art and the standard layer files the painter uses."""

import json

from build_lowpoly_sprites import STYLES


def palette(colors, roles):
    return colors.split(), roles.split("|")


def pattern(kind, color, scale, density=.8, size=.5, strength=.45):
    return dict(kind=kind, color=color, scale=scale, density=density, size=size, strength=strength)


class Catalogue:
    def __init__(self, key, theme):
        self.key = key
        self.theme = theme
        self.layers = {}
        self.sprites = {}
        self.local_art = {}

    def layer(self, layer):
        return self.layers.setdefault(layer, {"categories": [], "types": []})

    def category(self, layer, key, title, scale=None, **options):
        category = dict(key=key, name=title, themes=[self.theme], **options)
        if scale:
            category["map_kinds"] = [scale]
        self.layer(layer)["categories"].append(category)

    def add(self, layer, category, key, title, pigments, art, **options):
        colors, roles = pigments
        self.layer(layer)["types"].append(dict(key=key, category=category, name=title,
                                              colors=colors, roles=roles, art=art, **options))

    def sprite(self, name, drawing):
        name = f"{self.key}-{name}"
        if name in self.sprites:
            raise ValueError(f"Duplicate Storybook sprite {name}")
        self.sprites[name] = drawing
        return name

    def variations(self, name, drawings):
        return [drawing if isinstance(drawing, str) else self.sprite(f"{name}-{i+1}" if len(drawings) > 1 else name, drawing)
                for i, drawing in enumerate(drawings)]

    def feature(self, category, key, title, pigments, height, drawings, *, short=None, size=1, part=None, attachments=()):
        names = self.variations(key, drawings)
        art = {"height": height, "variants": [[dict(sprite=name, **(part or {})), *attachments] for name in names]}
        if short:
            drawing, reduced_height = short
            art["short"] = dict(sprite=self.sprite(f"{key}-short", drawing), height=reduced_height)
        self.add("features", category, f"feature.{self.key}-{key}", title, pigments, art, size=size)

    def scenery(self, category, key, title, pigments, drawings, spacing, height, *, keep=.85, **options):
        layer = dict(sprites=self.variations(key, drawings), spacing=spacing, height=height, keep=keep, **options)
        self.add("scenery", category, f"scenery.{self.key}-{key}", title, pigments, {"layers": [layer]})

    def one_a_tile(self, category, key, title, pigments, height, drawings, *, jitter, sway=0, short=None):
        """Plan 78: what was placed one by one but covers ground more than it stands alone, as scenery painted one a
        tile (at its centre, a little off it; Density thins it). Its sprites keep their feature names."""
        self.scenery(category, key, title, pigments, drawings, 1, (round(height * .9, 2), height), keep=1,
                     placement="tile", jitter=jitter, **({"sway": sway} if sway else {}))
        item = self.layer("scenery")["types"][-1]
        if short:
            drawing, reduced_height = short
            item["art"]["short"] = dict(sprite=self.sprite(f"{key}-short", drawing), height=reduced_height)
        return item

    def emit(self, folder):
        additions = folder / "additions" / self.key
        additions.mkdir(exist_ok=True, parents=True)
        for layer, definitions in self.layers.items():
            # Keep each brush on a single line in painter JSON, like the core files.
            groups = []
            for group, items in definitions.items():
                rows = ",\n".join("    " + json.dumps(item, ensure_ascii=False) for item in items)
                groups.append(f'  "{group}": [\n{rows}\n  ]')
            (additions / f"{layer}.json").write_text("{\n" + ",\n".join(groups) + "\n}\n", encoding="utf-8", newline="\n")
        for name, drawing in self.sprites.items():
            (folder / "sprites" / f"{name}.svg").write_text(drawing.svg(), encoding="utf-8", newline="\n")
        if self.local_art:
            (folder / "local-art.json").write_text(json.dumps(self.local_art, ensure_ascii=False, indent=2) + "\n",
                                                  encoding="utf-8", newline="\n")


def build(catalogue):
    catalogue.emit(STYLES / "storybook")
    return sum(len(layer["types"]) for layer in catalogue.layers.values()), len(catalogue.sprites)
