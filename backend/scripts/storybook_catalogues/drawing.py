"""Palette-aware construction for the Storybook atlas at both scales."""

from build_lowpoly_sprites import point, polygon
from storybook_expansion.ink import A, B, C


def prism(art, x, y, width, height, depth, front=A, top=C, side=B):
    """A vertical front, foreshortened top, and shadowed side. y is the front's foot."""
    rise = depth * .57
    roof = y - height
    art.face(((x, roof), (x + depth, roof - rise), (x + width + depth, roof - rise), (x + width, roof)), top, .14)
    art.face(((x + width, roof), (x + width + depth, roof - rise), (x + width + depth, y - rise), (x + width, y)), side, -.24)
    art.face(((x, roof), (x + width, roof), (x + width, y), (x, y)), front, .06)
    art.path(f'M{x:g} {y:g}V{roof:g}l{depth:g} {-rise:g}h{width:g}V{y-rise:g}l{-depth:g} {rise:g}'
             f'M{x:g} {roof:g}h{width:g}v{height:g}m0 {-height:g}l{depth:g} {-rise:g}', width=.84)


def boards(art, x, y, width, height, rows, *, grain=C):
    for row in range(1, rows):
        yy = y - row * height / rows
        art.path(f'M{x:g} {yy:g}h{width:g}', width=.62, opacity=.76)
        start = 4 + (row * 17) % max(6, int(width * .49))
        art.line(f'M{x+start:g} {yy+height/rows*.38:g}q{width*.11:g} -1 {width*.26:g} 0', grain, .74, .68)


def window(art, x, y, width, height, *, light=C, steady=False, lit=True):
    art.path(f'M{x:g} {y:g}h{width:g}v{height:g}h{-width:g}Z', B, .74)
    art.line(f'M{x+1:g} {y+1:g}h{max(0, width-2):g}', light, .68, .62)
    if lit:
        layer = art.glow if steady else art.night
        layer.append(f'<rect x="{x+1:g}" y="{y+.85:g}" width="{max(.2,width-2):g}" height="{max(.2,height-1.6):g}" '
                     f'rx=".35" fill="{light}" opacity="{.84 if steady else .9}"/>')


def rim(art, points, color=C, width=1, opacity=.84):
    art.line("M" + "L".join(point(x, y) for x, y in points), color, width, opacity)


def lamps(art, points, radius=1.9, color=C, *, steady=False):
    layer = art.glow if steady else art.night
    for x, y in points:
        layer.append(f'<circle cx="{x:g}" cy="{y:g}" r="{radius:g}" fill="{color}" opacity=".87"/>')


def panel(art, points, color=C, *, steady=True, opacity=.76):
    (art.glow if steady else art.night).append(polygon(points, color, opacity))
