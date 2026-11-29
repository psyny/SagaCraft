"""Original inked assets for the Storybook Fantasy catalogue."""

from functools import cache


@cache
def drawings():
    from storybook_expansion import landforms, places, water, woodland, wonders

    return {f"fantasy-{name}": draw for family in (woodland, water, landforms, places, wonders)
            for name, draw in family.ART.items()}
