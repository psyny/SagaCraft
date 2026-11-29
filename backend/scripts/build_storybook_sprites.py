"""Draw the colored-ink world-map pack from the StoryBook art direction."""

from math import cos, sin, tau
from random import Random

from build_lowpoly_sprites import A, B, C, INK, Art, STYLES, battlements, block, gable, masonry, point, polygon, sprite
from storybook_catalogues import CATALOGUES, get_catalogue


class InkArt(Art):
    masonry_courses = 5
    roof_courses = 5

    def path(self, d, fill='none', width=0.72, opacity=1):
        stroke = f' stroke="{INK}" stroke-width="{width}" stroke-linejoin="round" stroke-linecap="round"' if width else ''
        self.day.append(f'<path d="{d}" fill="{fill}"{stroke} opacity="{opacity}"/>')

    def face(self, points, material, light=0):
        self.day.append(polygon(points, material))
        if abs(light) >= .015:
            self.day.append(polygon(points, 'url(#paper-wash)' if light > 0 else 'url(#ink-wash)', min(abs(light), .48)))
        if light < -.12 and material not in (INK, '#151c29'):
            self.hatch(points, 3.6, .34, .45)

    def opening(self, x, y, width, height, color=INK, *, lit=False, arch=False):
        super().opening(x, y, width, height, color, lit=lit, arch=arch)
        d = f'M{x:.2f} {y+height:.2f}V{y+width*.36:.2f}Q{x+width*.5:.2f} {y-width*.39:.2f} {x+width:.2f} {y+width*.36:.2f}V{y+height:.2f}' if arch else (
            f'M{x:.2f} {y+height:.2f}V{y:.2f}h{width:.2f}v{height:.2f}')
        self.path(d, width=.62, opacity=.81)

    def hatch(self, points, spacing, opacity, width):
        # Clip each diagonal stroke against the colored face so hatching stays off the silhouette.
        slope = .43
        levels = [x - y * slope for x, y in points]
        low, high = min(levels), max(levels)
        if high - low < spacing * 1.15:
            return
        segments = []
        for i in range(int((high - low) / spacing)):
            level = low + (i + .55) * spacing
            hits = []
            for a, b, la, lb in zip(points, (*points[1:], points[0]), levels, (*levels[1:], levels[0])):
                if min(la, lb) <= level < max(la, lb):
                    t = (level - la) / (lb - la)
                    hits.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t))
            hits.sort(key=lambda p: p[1])
            for a, b in zip(hits[::2], hits[1::2]):
                length = b[1] - a[1]
                if length < 2.1:
                    continue
                start, end = .12 + (i % 3) * .07, .78 + (i % 2) * .11
                segments.append('M' + point(a[0] + length * slope * start, a[1] + length * start)
                                + 'L' + point(a[0] + length * slope * end, a[1] + length * end))
        if segments:
            self.path(' '.join(segments), width=width, opacity=opacity)

    def svg(self):
        width, height = self.width, self.height
        ax, ay = self.anchor
        fade = f' data-foot-fade="{self.foot_fade:g}"' if self.foot_fade else ''
        ink_height = height if ay < .6 else ay * height - min(3.5, height * .055)
        weight = min(.92, height * .012)
        # Expand only the outside edge of the completed color drawing. The ink stops above the foot.
        outline = (
            '<defs><linearGradient id="paper-wash" x1="0" x2="1" y1="0" y2="1"><stop stop-color="#ffefc7"/>'
            '<stop offset="1" stop-color="#ffefc7" stop-opacity=".16"/></linearGradient>'
            '<linearGradient id="ink-wash" x1="0" x2="1" y1="0" y2="1"><stop stop-color="#392337" stop-opacity=".32"/>'
            '<stop offset="1" stop-color="#392337"/></linearGradient>'
            f'<filter id="silhouette" x="-10%" y="-10%" width="120%" height="120%" primitiveUnits="userSpaceOnUse">'
            f'<feMorphology in="SourceAlpha" operator="dilate" radius="{weight:.2f}" result="wide"/>'
            '<feComposite in="wide" in2="SourceAlpha" operator="out" result="rim"/>'
            f'<feFlood x="0" y="0" width="{width}" height="{ink_height:.2f}" flood-color="{INK}" flood-opacity=".92" result="ink"/>'
            '<feComposite in="ink" in2="rim" operator="in" result="outline"/>'
            '<feMerge><feMergeNode in="outline"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>'
        )
        content = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height}" data-anchor="{ax:g} {ay:g}"{fade}>',
                   outline, '<g filter="url(#silhouette)">', *self.day, '</g>']
        for name, elements in (('night', self.night), ('glow', self.glow)):
            if elements:
                content += [f'<g class="{name}">', *elements, '</g>']
        return '\n'.join((*content, '</svg>', ''))


def crown(art, rng, x, y, rx, ry, count, color):
    lobes = []
    for i in range(count):
        angle = i / count * tau
        radius = rng.uniform(.86, 1.09)
        lobes.append((x + cos(angle) * rx * radius, y + sin(angle) * ry * radius))
    d = 'M' + point(*lobes[0])
    for i, (px, py) in enumerate(lobes):
        qx, qy = lobes[(i + 1) % count]
        cx, cy = (px + qx) * .5, (py + qy) * .5
        d += 'Q' + point(cx + (cx - x) * .22, cy + (cy - y) * .27) + ' ' + point(qx, qy)
    art.path(d + 'Z', color, .66)
    for i in (1, 3, 6):
        tx, ty = x + rx * (i / 5 - .63), y + ry * rng.uniform(-.13, .51)
        art.path(f'M{tx:.2f},{ty:.2f}q2 -2 4 -1.8m-1 2q1 -1 2 -.8', width=.54, opacity=.64)


def broadleaf(variant, rng):
    art = InkArt(90, 100, (.5, .925))
    bend = (-6, 3, 8)[variant - 1]
    art.path(f'M32 92 Q41 83 40 63 Q37 51 {24+bend} 40 L30 37 Q40 47 45 51 Q48 43 {54+bend} 37 L60 40 '
             'Q52 54 52 67 Q52 83 61 91 L68 94 L57 93 Q49 89 45 87 Q41 92 31 94 L21 94 Z', C, 0)
    art.path('M29 92 Q46 85 44 63 Q42 52 32 44 M40 91 Q48 79 47 64 Q49 55 55 48 M54 88 Q50 80 51 72', width=.91)
    layout = ((18, 55, 14, 11), (69, 54, 17, 14), (22, 34, 17, 13), (39, 21, 17, 16),
              (62, 27, 17, 14), (46, 46, 22, 14), (30, 39, 15, 11), (62, 44, 15, 11), (43, 34, 17, 14))
    for i, (x, y, rx, ry) in enumerate(layout):
        crown(art, rng, x + rng.uniform(-2.1, 2.1) + bend * .43, y + rng.uniform(-3, 3), rx, ry, 11, B if i < 2 or i == 5 else A)
    for x, y in ((24, 91), (66, 93), (73, 90)):
        art.path(f'M{x} {y}q-3 -2 -4 -4q3 1 4 3q1 -5 3 -5q-1 3 -1 4q3 -3 5 -2l-4 4', A, .59)
    return art


def evergreen(kind, variant):
    art = InkArt(72, 100, (.5, .92))
    x = 36 + (-3, 3, 0)[variant - 1]
    base = 87 if kind == 'redwood' else 81
    art.path(f'M32 91 Q35 72 {x-2} 55L{x+4} 55Q38 73 42 91L47 93L39 92L30 94L24 94Z', C, 0)
    art.path('M35 92Q38 86 37 75M40 92Q41 84 39 79', width=.75)
    for i in range(5 if kind == 'redwood' else 4):
        y = base - i * 12
        w = (20 if kind == 'redwood' else 27) * (1 - i * .14)
        h = (34 if kind == 'redwood' else 42) - i * 2.1
        art.path(f'M{x} {y-h:.2f}Q{x-w*.19:.2f} {y-h*.35:.2f} {x-w:.2f} {y-1}'
                 f'q{w*.14:.2f} 2 {w*.26:.2f} .5l{-w*.11:.2f} 3'
                 f'Q{x-w*.54:.2f} {y+4} {x-w*.27:.2f} {y+1}l{-w*.10:.2f} 3'
                 f'Q{x+w*.15:.2f} {y+3} {x+w*.30:.2f} {y}l{w*.09:.2f} 2'
                 f'Q{x+w*.61:.2f} {y+4} {x+w:.2f} {y-1}Q{x+w*.24:.2f} {y-h*.38:.2f} {x} {y-h:.2f}Z', B, .74)
        art.path(f'M{x} {y-h+3:.2f}Q{x-7} {y-h*.40:.2f} {x-w+3:.2f} {y-2}q7 -1 11 -6q-3 4 -1 5'
                 f'Q{x-2} {y-7} {x+2} {y-17}l-2 8Q{x+7} {y-14} {x} {y-h+3:.2f}Z', A, 0)
        art.path(f'M{x+w*.08:.2f} {y-12}q{w*.13:.2f} 5 {w*.31:.2f} 8M{x-w*.48:.2f} {y-4}q{w*.17:.2f} -2 {w*.22:.2f} -6', width=.55, opacity=.72)
    return art


def mountains(kind, variant, rng):
    height = 53 if kind == 'hill' else 91
    art = InkArt(128, height, (.5, .93))
    def peak(x, floor, w, h):
        top = x + rng.uniform(-.12, .1) * w
        crest = ((top, floor - h), (top - w*.19, floor - h*.71), (x - w*.34, floor - h*.40), (x - w*.5, floor - 1))
        right = ((top + w*.11, floor - h*.76), (x + w*.29, floor - h*.51), (x + w*.35, floor - h*.27), (x + w*.5, floor - 1))
        toe = ((x+w*.26, floor+1), (x+w*.08, floor-1), (x-w*.09, floor+2), (x-w*.29, floor+1))
        art.face((*reversed(crest), *right, *toe), A, .10)
        spine = ((top+w*.035, floor-h*.73), (top+w*.10, floor-h*.59), (top+w*.04, floor-h*.40), (x+w*.17, floor-3))
        art.face((crest[0], *right, *toe[:2], *reversed(spine)), B, -.19)
        art.path('M'+'L'.join(point(*p) for p in (crest[0], *spine[:-1], (spine[-1][0]-2, floor-9))), width=.86)
        for j in (1, 2):
            px, py = crest[j]
            art.path(f'M{px:.2f} {py:.2f}l{w*.055:.2f} {-h*.018:.2f}l{-w*.14:.2f} {h*.28:.2f}', width=.55, opacity=.77)
        if kind == 'peak':
            snow = (crest[0], right[0], (right[0][0]+w*.035, right[0][1]+h*.095), (top+w*.085, floor-h*.63),
                    (top+w*.015, floor-h*.74), (top-w*.10, floor-h*.57), crest[1])
            art.face(snow, C, .16)
            art.path('M'+'L'.join(point(*p) for p in (crest[0], spine[0], spine[1])), width=.63)
        elif kind == 'hill':
            art.path(f'M{x-w*.37:.2f} {floor-3}Q{x-w*.2:.2f} {floor-11} {x-w*.07:.2f} {floor-6}T{x+w*.37:.2f} {floor}', C, 0)
        art.hatch((crest[2], (x-w*.11,floor-h*.40), (x-w*.14,floor-7), (x-w*.36,floor-5)), 3.2, .33, .53)
    floor = height - 9
    peak((87, 34, 91)[variant-1], floor-4, 57, height*.62)
    peak((48, 69, 53)[variant-1], floor, 71, height*(.69 if kind == 'hill' else .83))
    peak((86, 31, 33)[variant-1], floor+4, 40, height*.35)
    return art


def glazed_window(art, x, y, width, height):
    art.path(f'M{x-.9} {y+height}v{-height*.7}q0 -2 {width*.5+.9} -3'
             f'q{width*.5+.9} 1 {width*.5+.9} 3v{height*.7}', '#c6a982', .56)
    art.opening(x, y, width, height, lit=True, arch=True)
    art.path(f'M{x+width/2} {y+2}v{height-2}M{x} {y+height*.58}h{width}', width=.48, opacity=.7)
    art.path(f'M{x-1} {y+height+.8}h{width+2}', width=.93, opacity=.82)


def archway(art, x, y, width, height, *, grille=False):
    """Open-bottom stone arch, with a recessed door or an iron grille."""
    left, right, spring = x - width/2, x + width/2, y - height * .60
    art.path(f'M{left-4} {y}V{spring}Q{left-4} {y-height*.92} {x} {y-height-4}'
             f'Q{right+4} {y-height*.92} {right+4} {spring}V{y}', A, 1.02)
    art.path(f'M{left} {y}V{spring}Q{left} {y-height*.85} {x} {y-height}'
             f'Q{right} {y-height*.85} {right} {spring}V{y}', '#594433' if grille else '#886240', .95)
    for sign in (-1, 1):
        edge = x + sign * width/2
        art.path(f'M{edge} {y-height*.34}h{4*sign}M{edge} {y-height*.12}h{4*sign}'
                 f'M{x+sign*width*.29} {y-height*.89}l{sign*2.5} -2.8', width=.65, opacity=.73)
    art.path(f'M{x-1.6} {y-height-3.4}l.6 3.8h2l.6-3.8', '#caa676', .58)
    for i in (-2, -1, 0, 1, 2):
        art.path(f'M{x+i*width*.15} {y-height*(.91-abs(i)*.073)}V{y-.4}', width=.84, opacity=.74)
    bars = (.27, .49, .67) if grille else (.31, .62)
    for t in bars:
        art.path(f'M{left+1} {y-height*t}q{width*.5-1} 1.3 {width-2} 0', width=.91)


def round_tower(art, x, y, w, h, *, roof=None, flag=False):
    top, side = y - h, x + w
    art.path(f'M{x} {y-2}Q{x-1} {y-h*.48} {x+1} {top}'
             f'Q{x+w*.52} {top-6} {side-1} {top}L{side} {y-3}'
             f'Q{x+w*.50} {y+4} {x} {y-2}Z', A, 0)
    shoulder = ((x+w*.61, top-2), (side-1, top), (side, y-3), (x+w*.62, y+.8))
    art.face(shoulder, A, -.32)
    art.path(f'M{x} {y-4}L{x+1} {top}M{side-1} {top}L{side} {y-5}', width=.95)
    for row in range(1, 5):
        course = y - row * h / 5.6
        offset = w * (.10 + row % 2 * .19)
        art.path(f'M{x+offset} {course}q{w*.16} 1.6 {w*.34} 1.3m{-w*.18} .2v3'
                 f'M{x+w*.70} {course-.45}l{w*.20} -1.5', width=.61, opacity=.68)
    art.path(f'M{x-2} {top+1}Q{x+w*.5} {top+7} {side+2} {top+1}v3'
             f'Q{x+w*.5} {top+11} {x-2} {top+4}Z', A, .83)
    if roof:
        tip = x + w * .46
        high = top - w*.77
        art.path(f'M{x-4} {top+2}Q{x+w*.14} {top-w*.44} {tip} {high}'
                 f'Q{x+w*.82} {top-w*.35} {side+4} {top+1}Q{x+w*.55} {top+9} {x-4} {top+2}Z', roof, 1.06)
        art.path(f'M{tip} {high+1}Q{x+w*.65} {top-w*.34} {x+w*.73} {top+4}'
                 f'Q{x+w*.88} {top+3} {side+3} {top+1}Q{x+w*.78} {top-w*.41} {tip} {high+1}Z',
                 'url(#ink-wash)', 0, .30)
        for stripe in (.26, .48, .71):
            extent = w * stripe
            row = high + (top - high) * stripe
            art.path(f'M{tip-extent*.51} {row}q{extent*.57} {w*.11} {extent*1.14} .9m{-extent*.35} .8l2 2.4',
                     width=.64, opacity=.71)
        if flag:
            art.path(f'M{tip} {high}v-9q5-3 9 0t9 0l-4 3 4 2q-4 3-9 0t-9 0', C, .86)
    else:
        art.day.append(f'<ellipse cx="{x+w*.5}" cy="{top}" rx="{w*.53}" ry="{w*.17}" fill="{A}" stroke="{INK}" stroke-width=".95"/>')
        for offset in (0, .32, .67, .91):
            lx = x + w*offset - w*.07
            parapet = top - 5 + (1 - abs(offset - .50)*2)*3.5
            block(art, lx, parapet + 6, w*.19, 7, 3, A, .08)
            art.path(f'M{lx} {parapet+5}v-6h{w*.19}', width=.76)
    glazed_window(art, x+w*.33, y-h*.53, w*.16, h*.17)


def ink_courses(art, x, y, w, h):
    for i in range(1, 5):
        row = y - i*h/5.5
        offset = x + w*(.07 + (i % 2)*.13)
        art.path(f'M{offset} {row}l{w*.16} .4m{-w*.07} 0v3'
                 f'M{x+w*.67} {row-.4}h{w*.22}m{-w*.09} 0v3', width=.66, opacity=.76)


def curtain_wall(art, x, y, w, h):
    block(art, x, y, w, h, 8, A)
    masonry(art, x, y, w, h)
    ink_courses(art, x, y, w, h)
    battlements(art, x, y-h+2, w, 6, max(3, round(w/10)))
    art.path(f'M{x} {y-h+3}h{w}m{-w} 4h{w}', width=.77, opacity=.78)


def town_building(art, x, y, w, h, *, timber=False, roof=B):
    gable(art, x, y, w, h, 11, roof=roof)
    cx, cy = x+w*.66+5, y-h*1.45
    art.path(f'M{cx} {cy}v-8l4 -1.5v8Z', '#a27958', .71)
    art.path(f'M{cx-.8} {cy-7.5}l5-.8 1-2-5 .6Z', roof, .61)
    art.path(f'M{x} {y-h}h{w}l11 -5.7M{x+w} {y-h}v{h-2}', width=.78, opacity=.83)
    if timber:
        eave, ridge = y-h, y-h*1.65
        art.path(f'M{x+w*.48} {ridge+3}V{eave}m{-w*.37} -1l{w*.37} {-h*.35}l{w*.37} {h*.35}'
                 f'M{x} {y-h*.49}h{w}M{x+3} {y-2}V{eave}M{x+w-3} {y-2}V{eave}', width=1.22)
    else:
        ink_courses(art, x, y, w, h)
        art.path(f'M{x+w*.43} {y-h*1.22}a2.1 2.5 0 1 0 4.2 0a2.1 2.5 0 1 0 -4.2 0Z', '#7a5f48', .55)
    glazed_window(art, x+w*.18, y-h*.77, w*.17, h*.17)
    glazed_window(art, x+w*.63, y-h*.77, w*.17, h*.17)
    art.opening(x+w*.38, y-h*.36, w*.24, h*.36, '#79563c', arch=True)


def settlement_art(name):
    if name.startswith('townhouse-') or name == 'tower-house':
        art = InkArt(118, 105, (.52, .915))
        if name == 'tower-house':
            round_tower(art, 75, 92, 27, 59, roof=C)
            town_building(art, 22, 96, 52, 39)
            for x in (28, 43, 59):
                art.opening(x, 80, 10, 16, '#72513c', arch=True)
            art.path('M19 91l8-10h45l5 10q-24 5-58 0Z', B, .86)
            for x in (30, 44, 58, 71):
                art.path(f'M{x-3} 82l-1 10', '#f4dfad', 1.9, .79)
        else:
            layouts = (
                ((10, 87, 25, 31, False), (51, 90, 33, 30, False), (34, 96, 26, 43, True)),
                ((19, 92, 32, 45, True), (52, 96, 43, 32, False)),
                ((54, 89, 32, 39, False), (12, 91, 32, 30, True), (43, 96, 27, 35, True)),
            )
            for x, y, w, h, timber in layouts[int(name[-1]) - 1]:
                town_building(art, x, y, w, h, timber=timber, roof=B if y > 90 else '#975b44')
        return art
    if name == 'citadel':
        art = InkArt(184, 136, (.50, .908))
        round_tower(art, 76, 97, 32, 61, roof=B, flag=True)
        town_building(art, 97, 107, 42, 42)
        round_tower(art, 31, 109, 24, 55, roof=B, flag=True)
        round_tower(art, 130, 113, 27, 51, roof=B)
        curtain_wall(art, 24, 120, 128, 31)
        round_tower(art, 12, 123, 24, 43)
        round_tower(art, 145, 124, 25, 50)
        block(art, 54, 124, 53, 42, 9, A)
        masonry(art, 54, 124, 53, 41)
        ink_courses(art, 54, 124, 53, 41)
        art.path('M53 87l8-10 49-2-1 11-8 5Z', B, 1)
        archway(art, 81, 124, 21, 30, grille=True)
        for x in (58, 97):
            art.path(f'M{x} 92h6v20l-3-3-3 3Z', C, .72)
            art.path(f'M{x+3} 95v11', '#e3ba70', .56)
        return art
    if name == 'castle-tower':
        art = InkArt(67, 104, (.49, .90))
        round_tower(art, 16, 94, 33, 68)
    elif name == 'castle-gate':
        art = InkArt(124, 110, (.50, .91))
        round_tower(art, 11, 99, 27, 56, roof=C)
        curtain_wall(art, 30, 100, 60, 43)
        round_tower(art, 84, 100, 28, 48)
        archway(art, 59, 100, 27, 37, grille=True)
        art.path('M38 64h7v20l-3-3-4 3ZM74 64h7v20l-4-3-3 3Z', C, .69)
    else:
        art = InkArt(127, 119, (.52, .92))
        if name == 'keep-1':
            town_building(art, 11, 102, 31, 31, timber=True)
            block(art, 41, 108, 49, 73, 19, A)
            masonry(art, 41, 108, 49, 74)
            ink_courses(art, 41, 108, 49, 74)
            battlements(art, 38, 37, 57, 19, 5)
            gable(art, 51, 32, 29, 13, 18)
            glazed_window(art, 48, 48, 8, 12)
            glazed_window(art, 77, 48, 8, 12)
            art.path('M42 40h48M42 67h15m17 0h15', width=.89, opacity=.80)
            art.path('M60 54h14v23l-7-5-7 5ZM64 60h6', C, .91)
            archway(art, 66, 108, 13, 21)
        else:
            round_tower(art, 21, 104, 29, 66, roof=B, flag=True)
            town_building(art, 50, 107, 52, 43)
            art.path('M50 76h53M52 94h45', width=.83)
            archway(art, 77, 108, 16, 22)
            curtain_wall(art, 11, 109, 37, 23)
    return art


SETTLEMENTS = {"citadel", "keep-1", "keep-2", "castle-gate", "castle-tower", "tower-house",
               "townhouse-1", "townhouse-2", "townhouse-3"}


def illustrated(name):
    if name.startswith('fantasy-'):
        from storybook_expansion import drawings

        return drawings()[name]()
    group = name.partition("-")[0]
    if group in CATALOGUES:
        return get_catalogue(group).sprites[name]
    if name in SETTLEMENTS:
        return settlement_art(name)
    group, separator, index = name.rpartition('-')
    rng = Random(name)
    if separator and index.isdigit():
        n = int(index)
        if group == 'broadleaf':
            return broadleaf(n, rng)
        if group in ('pine', 'redwood'):
            return evergreen(group, n)
        if group in ('hill', 'mountain', 'peak'):
            return mountains(group, n, rng)
    art = sprite(name, InkArt)
    if name.startswith(('tower-', 'house-')):
        # Interior ink marks suggest masonry or beams while the ground-facing contour stays open.
        if art.height < 95:
            x = art.width * .33
            y = art.height * .67
            art.path(f'M{x:.2f} {y:.2f}h5m-3 1.8v2m12 6h3m1 4.5h2m-18 1h3', width=.60, opacity=.65)
        else:
            art.path('M22 44h5m-2 1v2m7 7h4m-15 7h4m7 8h4m-10 6h3m3 5h4', width=.66, opacity=.62)
    return art


if __name__ == '__main__':
    from sys import argv
    from storybook_expansion import drawings

    folder = STYLES / 'storybook' / 'sprites'
    names = (sorted(drawings()) if argv[1:] == ['--fantasy'] else
             argv[1:] or sorted({path.stem for path in folder.glob('*.svg')} | SETTLEMENTS | drawings().keys()))
    for name in names:
        (folder / f'{name}.svg').write_text(illustrated(name).svg(), encoding='utf-8', newline='\n')
