"""Small drawing primitives shared by the new Storybook subjects."""

from build_storybook_sprites import InkArt
from build_lowpoly_sprites import A, B, C, INK


class Figure(InkArt):
    def __init__(self, width=128, height=96, anchor=(.5, .93), fade=0):
        super().__init__(width, height, anchor)
        self.foot_fade = fade

    def oval(self, x, y, rx, ry, pigment, *, width=.66, opacity=1):
        self.day.append(
            f'<ellipse cx="{x:g}" cy="{y:g}" rx="{rx:g}" ry="{ry:g}" fill="{pigment}" '
            f'stroke="{INK}" stroke-width="{width:g}" opacity="{opacity:g}"/>'
        )

    def line(self, d, pigment, width=.9, opacity=1):
        self.day.append(
            f'<path d="{d}" fill="none" stroke="{pigment}" stroke-width="{width:g}" '
            f'stroke-linecap="round" stroke-linejoin="round" opacity="{opacity:g}"/>'
        )

    def wash(self, d, *, shaded=False, opacity=.44):
        pigment = "ink-wash" if shaded else "paper-wash"
        self.path(d, f"url(#{pigment})", 0, opacity)

    def mount(self, drawing, x, y, scale, colors=None):
        """Put another drawing's ground anchor here, preserving its separate light layers."""
        dx = x - drawing.width * drawing.anchor[0] * scale
        dy = y - drawing.height * drawing.anchor[1] * scale
        for layer in ("day", "night", "glow"):
            parts = getattr(drawing, layer)
            if not parts:
                continue
            body = "\n".join(parts)
            if colors:
                for role, color in zip((A, B, C), colors):
                    body = body.replace(role, color)
            getattr(self, layer).append(f'<g transform="translate({dx:.2f} {dy:.2f}) scale({scale:g})">{body}</g>')


def waterlines(art, x, y, width, color=C):
    art.line(f'M{x-width*.43:g} {y:g}q{width*.15:g} 3 {width*.32:g} 1'
             f'm{width*.14:g} 1q{width*.16:g} 2 {width*.28:g} -1', color, 1.1, .78)
    art.line(f'M{x-width*.22:g} {y+4:g}q{width*.09:g} 1 {width*.16:g} .3'
             f'm{width*.15:g} -.5l{width*.16:g} -.2', color, .72, .65)


def rubble(art, x, y, width, height, *, stone=A):
    art.face(((x, y), (x+width*.16, y-height*.63), (x+width*.54, y-height),
              (x+width*.86, y-height*.69), (x+width, y-height*.19), (x+width*.62, y+height*.09)), stone, .12)
    art.face(((x+width*.54, y-height), (x+width*.86, y-height*.69), (x+width, y-height*.19),
              (x+width*.62, y+height*.09), (x+width*.52, y-height*.45)), stone, -.29)
    art.path(f'M{x+width*.54:g} {y-height:g}l{-width*.02:g} {height*.55:g} {width*.10:g} {height*.48:g}', width=.65)


def grass(art, x, y, height, color=C):
    art.path(f'M{x-5:g} {y:g}q-2 {-height*.48:g} -5 {-height*.65:g}'
             f'q5 0 8 {height*.35:g}q-1 {-height*.61:g} 1 {-height*.70:g}'
             f'q3 {height*.45:g} 3 {height*.72:g}q4 {-height*.28:g} 7 {-height*.32:g}'
             f'q-4 {height*.39:g} -4 {height*.69:g}', color, .56)
