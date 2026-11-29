"""Paint the Epic Fantasy catalog as recolorable SVGs, with deterministic material marks."""

from math import cos, sin, tau
from random import Random

from build_lowpoly_sprites import A, B, C, INK, Art, STYLES, block, gable, masonry, point, polygon, sprite, stone_arch, turret


def contains(points, x, y):
    crossings = 0
    for a, b in zip(points, (*points[1:], points[0])):
        if (a[1] > y) != (b[1] > y) and x < a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]):
            crossings += 1
    return crossings % 2 == 1


class Painting(Art):
    masonry_courses = 8
    roof_courses = 8

    def path(self, d, fill='none', stroke='none', width=1, opacity=1):
        self.day.append(f'<path d="{d}" fill="{fill}" stroke="{stroke}" stroke-width="{width:g}" '
                        f'stroke-linecap="round" opacity="{opacity:g}"/>')

    def face(self, points, material, light=0):
        self.day.append(polygon(points, material))
        if abs(light) >= .01:
            wash = 'gold-light' if light > 0 else 'cool-shade'
            self.day.append(polygon(points, f'url(#{wash})', min(.68, abs(light) * 1.28)))
        xs, ys = zip(*points)
        left, top, right, bottom = min(xs), min(ys), max(xs), max(ys)
        extent = (right - left) * (bottom - top)
        if extent < 85 or material == INK:
            return
        rng = Random(':'.join(point(*p) for p in points))
        shallow, deep = [], []
        for i in range(min(36, int(extent / 21))):
            x, y = rng.uniform(left, right), rng.uniform(top, bottom)
            dx = rng.uniform(1.5, 4.0)
            dy = rng.uniform(.25, 1.5)
            if contains(points, x, y) and contains(points, x + dx, y - dy):
                marks = shallow if i % 3 else deep
                marks.append(f'M{point(x, y)}q{point(dx * .42, -dy * .22)} {point(dx, -dy)}')
        for marks, color, alpha in ((shallow, '#e6c99c', .27), (deep, '#172c37', .39)):
            if marks:
                self.path(' '.join(marks), stroke=color, width=.62, opacity=alpha)

    def opening(self, x, y, width, height, color=INK, *, lit=False, arch=False):
        # A recessed surround and carved sill show even after the smallest openings simplify at map zoom.
        if height >= 4 and width >= 2.5:
            w = min(.85, width * .16)
            self.path(f'M{point(x-w,y+height)}V{y+width*.33:.2f}Q{point(x-w,y-w)} {point(x+width*.5,y-w)}'
                      f'Q{point(x+width+w,y-w)} {point(x+width+w,y+width*.33)}V{y+height:.2f}', stroke=A, width=w)
        super().opening(x, y, width, height, color, lit=lit, arch=arch)
        if height >= 4 and width >= 2.5:
            self.path(f'M{point(x-.65,y+height)}h{width+1.3:.2f}', stroke='#d8bb8e', width=.54, opacity=.77)
            if lit and width > 4:
                self.path(f'M{point(x+width*.51,y+height*.32)}v{height*.59:.2f}', stroke='#74645a', width=.45, opacity=.63)

    def svg(self):
        fills = ['<defs>']
        for name, color, end in (('gold-light', '#ffe3a4', '#c6a56f'), ('cool-shade', '#182738', '#352924')):
            reverse = name == 'cool-shade'
            fills.append(f'<linearGradient id="{name}" x1="0" y1="0" x2="1" y2="1">'
                         f'<stop stop-color="{color}" stop-opacity="{.50 if reverse else 1}"/>'
                         f'<stop offset="1" stop-color="{end}" stop-opacity="{1 if reverse else .22}"/></linearGradient>')
        for name, color in (('lit-canopy', A), ('shaded-canopy', B)):
            fills.append(f'<radialGradient id="{name}" cx="32%" cy="25%" r="80%">'
                         f'<stop stop-color="{color}"/><stop offset=".72" stop-color="{color}"/>'
                         f'<stop offset="1" stop-color="{B}"/></radialGradient>')
        fills.append('<radialGradient id="sun-leaves" cx="26%" cy="21%" r="64%">'
                     '<stop stop-color="#eac256" stop-opacity=".65"/><stop offset=".75" stop-color="#eac256" stop-opacity=".12"/>'
                     '<stop offset="1" stop-color="#eac256" stop-opacity="0"/></radialGradient>')
        fills.append(f'<radialGradient id="cloud-mist" cx="38%" cy="26%" r="68%"><stop stop-color="{C}"/>'
                     f'<stop offset=".56" stop-color="{A}"/><stop offset=".83" stop-color="{B}" stop-opacity=".88"/>'
                     f'<stop offset="1" stop-color="{B}" stop-opacity="0"/></radialGradient>')
        fills.append('</defs>')
        return super().svg().replace('\n', '\n' + ''.join(fills) + '\n', 1)


def lobe(art, rng, x, y, rx, ry, dark):
    shape = []
    for i in range(21):
        angle = tau * i / 21
        radius = rng.uniform(.82, 1.11)
        shape.append((x + rx * cos(angle) * radius, y + ry * sin(angle) * radius))
    d = 'M' + point(*shape[0])
    for i, (u, v) in enumerate(shape):
        a, b = shape[(i + 1) % len(shape)]
        d += 'Q' + point((u+a)*.51 + (u-x)*.04, (v+b)*.51 + (v-y)*.07) + ' ' + point(a, b)
    art.path(d+'Z', 'url(#shaded-canopy)' if dark else 'url(#lit-canopy)')
    if not dark:
        art.path(d+'Z', 'url(#sun-leaves)')
    marks = [[], [], []]
    for i in range(30):
        angle = rng.uniform(0, tau)
        radius = rng.uniform(.05, .83)
        a, b = x+cos(angle)*rx*radius, y+sin(angle)*ry*radius
        tone = 2 if a < x and b < y else i % 2
        marks[tone].append(f'M{point(a,b)}q{point(rng.uniform(.4,1.4),-1.0)} {point(rng.uniform(1.0,2.7),-.38)}')
    for paths, color, alpha in zip(marks, (B, A, '#e5cb76'), (.74, .66, .57 if not dark else .25)):
        art.path(' '.join(paths), stroke=color, width=.95, opacity=alpha)


def canopy(n, rng):
    art = Painting(118, 112, (.5, .915))
    art.foot_fade = .095
    bend = (-6, 3, 8)[n-1]
    art.path(f'M34 104Q49 92 50 77Q51 58 {32+bend} 42L37 36Q55 48 60 61Q68 47 {83+bend} 39L89 44'
             'Q74 63 69 80Q68 97 84 104L73 102L70 99L61 98L54 105L44 103Z', C)
    art.path('M38 102Q59 93 57 76Q56 62 46 52M49 101Q62 89 63 80Q65 65 76 56M75 102Q65 92 66 86', stroke='#382419', width=2.0)
    art.path('M45 101Q61 91 60 75Q60 64 53 57M57 97Q65 83 66 74M34 99Q44 97 47 90', stroke='#e4ac62', width=1.4, opacity=.83)
    parts = ((23,57,19,13), (90,56,22,15), (57,58,27,16), (30,33,22,15), (57,19,22,14),
             (82,30,22,15), (50,41,26,17), (80,47,19,12), (23,45,17,12), (51,28,18,11))
    for i, (x, y, rx, ry) in enumerate(parts):
        lobe(art, rng, x+bend*.39+rng.uniform(-1.5,1.5), y+rng.uniform(-2.3,2.3), rx, ry, i<3)
    for x, y in ((26,102),(31,99),(88,101),(93,99)):
        art.path(f'M{x} {y}q-1 -5 -4 -7m4 7q1 -4 4 -6m-4 6l3 -2', stroke='#758044', width=.82)
    return art


def conifer(name, n, rng):
    art = Painting(78, 110, (.5, .925))
    art.foot_fade = .08
    x = 39 + (-2, 3, -4)[n-1]
    art.path(f'M31 103Q37 95 {x-2} 39L{x+2} 37Q44 91 47 101L41 99L39 104Z', C)
    art.path('M39 102Q41 91 40 72', stroke='#be9462', width=1.3)
    for i in range(5):
        foot = 90 - i * 13
        width = (23 if name == 'redwood' else 31) * (1 - i * .14)
        top = foot - (33 if name == 'redwood' else 40) + i * 2.1
        outline = [(x, top), (x-width*.22, top+11), (x-width*.43, foot-12)]
        outline += [(x+width*j/7, foot+rng.uniform(-5,4)) for j in range(-7,8)]
        outline += [(x+width*.48,foot-12),(x+width*.28,top+14)]
        art.face(tuple(outline), B, -.16)
        art.face(tuple(outline[:11] + [(x+width*.13,foot-6),(x+2,top+7)]), A, .22)
        lit = []
        for k in range(23):
            dx = rng.uniform(-.74,.45) * width
            y = foot - rng.uniform(3, 12)
            if contains(tuple(outline), x+dx, y):
                lit.append(f'M{point(x+dx,y)}l{point(dx*.08,2.5+rng.random()*2.5)}')
        art.path(' '.join(lit), stroke='#c6b45c', width=.84, opacity=.59)
    return art


def range_landform(name, n, rng):
    height = 62 if name == 'hill' else 120
    art = Painting(162, height, (.5, .925))
    art.foot_fade = .21 if name == 'hill' else .13
    def massif(x, y, width, high):
        tip = x + rng.uniform(-.2,.13)*width
        crest = [(tip, y-high),(tip+width*.075,y-high*.89),(tip+width*.16,y-high*.83),
                 (tip+width*.24,y-high*.63),(x+width*.38,y-high*.35),(x+width*.49,y)]
        left = [(x-width*.49,y-1),(x-width*.35,y-high*.32),(x-width*.26,y-high*.58),
                (tip-width*.09,y-high*.81),(tip-width*.041,y-high*.91)]
        fore = [(x+width*.24,y+2),(x+width*.05,y-2),(x-width*.12,y+4),(x-width*.31,y+2)]
        art.face(tuple(left+crest+fore), A, .18)
        ridge = [(tip+width*.034,y-high*.73),(tip+width*.10,y-high*.59),(x+width*.1,y-high*.42),(x+width*.14,y-2)]
        art.face(tuple(crest+fore[:2]+list(reversed(ridge))), B, -.39)
        for i in range(1, len(crest)-1):
            a, end = crest[i], crest[i+1]
            fold = (a[0]*.46 + end[0]*.54 - width*.16, end[1] + high*.13)
            art.face((a, end, fold, (fold[0]-width*.052,fold[1]-high*.13)), B, (.26, -.21)[i%2])
        for i in range(9):
            t = (i+.35)/9
            rx = tip + (x-tip)*t
            ry = y-high+high*t
            spread = width * (.09 + t * .17)
            face = ((rx,ry),(rx-spread,ry+high*.28*(1-t)),(rx-spread*.53,ry+high*.36*(1-t)),(rx+spread*.23,ry+high*.22*(1-t)))
            art.face(face, A if i%3 else (C if name != 'peak' else B), (.11,.26,-.11)[i%3])
        if name == 'peak':
            snow = (crest[0], crest[1], crest[2], (tip+width*.12,y-high*.71), (tip+width*.07,y-high*.77),
                    (tip+width*.034,y-high*.68),(tip-width*.04,y-high*.76),(tip-width*.11,y-high*.66),left[-1])
            art.face(snow, C, .28)
            art.face((crest[0],crest[1],crest[2],snow[3],snow[4], (tip+width*.027,y-high*.89)),C,-.29)
            # Snow follows the larger gullies into the blue shadow, with exposed dark ribs between drifts.
            for i, fraction in enumerate((.26, .41, .57, .69)):
                a = tip + (x-tip)*fraction
                b = y-high+high*fraction
                length = width * (.13 + fraction * .16)
                snow_run = ((a,b),(a+width*.078,b+high*.066),(a+width*.145,b+high*.116),
                            (a+width*.075,b+high*.21),(a+width*.045,b+high*.109),(a-length*.35,b+high*.15))
                art.face(snow_run, C, -.25 if i%2 else -.10)
        for i in range(23):
            k = rng.uniform(.24,.94)
            a = tip + (x-tip)*k + rng.uniform(-.27,.27)*width*k
            b = y-high+high*k
            dx = rng.choice((-1,1))*rng.uniform(1,5)
            art.path(f'M{point(a,b)}l{point(dx,high*.046)}l{point(dx*.3,high*.025)}', stroke='#182934' if i%2 else '#edd2a6', width=.71, opacity=.57)
    base = height - 13
    massif((108, 60, 113)[n-1], base-12, 71, height*(.45 if name == 'hill' else .67))
    massif((61, 91, 71)[n-1], base-4, 98, height*(.61 if name == 'hill' else .82))
    massif((105, 40, 36)[n-1], base+2, 64, height*.40)
    if name != 'hill':
        # Low ribs and scree merge the separate peaks into a single range.
        for i in range(11):
            x = rng.uniform(23,139)
            y = base+rng.uniform(-8, 3)
            r = rng.uniform(3,8)
            art.face(((x-r,y),(x-r*.26,y-r*.81),(x+r*.38,y-r*.93),(x+r,y-.44*r),(x+r*.42,y+1)), A, .19)
            art.face(((x+r*.38,y-r*.93),(x+r,y-r*.44),(x+r*.42,y+1),(x+r*.12,y-.28*r)), B, -.24)
    return art


def fortress(n):
    # Terraced keep with three rear spires, side wings and a closer arched gatehouse.
    art = Painting(150, 137, (.5, .927))
    turret(art, 62, 105, 30, 65, flag=True)
    turret(art, 100, 109, 20, 55 if n == 1 else 64, flag=True)
    turret(art, 29, 111, 23, 56 if n == 1 else 45, flag=True)
    gable(art, 44, 117, 28, 23, 10)
    gable(art, 84, 117, 24, 25, 12)
    block(art, 28, 127, 91, 34, 13, A)
    masonry(art, 29, 126, 88, 34)
    turret(art, 15, 127, 22, 42, flag=True)
    turret(art, 109, 127, 20, 42, crenels=n == 2)
    block(art, 50, 127, 50, 42, 8, A, .06)
    masonry(art, 52, 127, 45, 40)
    for x in (48, 65, 83, 99):
        block(art, x, 90, 7, 8, 5, A, .18)
    stone_arch(art, 74, 127, 19, 28, '#775035')
    for x in (56,94):
        art.opening(x, 98, 3.1, 7.8, lit=True, arch=True)
        art.face(((x-2,109),(x+6,109),(x+6,121),(x+2,119),(x-2,121)), C, .13)
    return art


def cloud(n):
    art = Painting(128, 53, (.5, .5))
    for x, y, rx, ry in ((31,29,27,15),(91,30,31,16),(58,23,27,20),(78,21 if n == 1 else 31,24,15),(49,34,30,15)):
        art.day.append(f'<ellipse cx="{x}" cy="{y}" rx="{rx}" ry="{ry}" fill="url(#cloud-mist)"/>')
    return art


def epic(name):
    group, _, index = name.rpartition('-')
    if index.isdigit():
        n, rng = int(index), Random('epic:' + name)
        if group == 'broadleaf':
            return canopy(n, rng)
        if group in ('pine','redwood'):
            return conifer(group, n, rng)
        if group in ('hill','mountain','peak'):
            return range_landform(group, n, rng)
        if group == 'keep':
            return fortress(n)
        if group == 'cloud':
            return cloud(n)
    return sprite(name, Painting)


if __name__ == '__main__':
    output = STYLES / 'epic_fantasy' / 'sprites'
    output.mkdir(parents=True, exist_ok=True)
    names = sorted(p.stem for p in output.glob('*.svg'))
    for name in names:
        (output / f'{name}.svg').write_text(epic(name).svg(), encoding='utf-8', newline='\n')
    print(f'Wrote {len(names)} Epic Fantasy sprites')
