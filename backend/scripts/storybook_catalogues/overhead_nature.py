"""Storybook nature cutouts drawn from overhead."""

from math import cos, pi, sin, tau
from random import Random

from storybook_expansion.ink import A, B, C, INK, Figure


def plan(width=100, height=100):
    return Figure(width, height, (.5, .5))


def polar(x, y, radius, angle):
    return x + radius * cos(angle), y + radius * sin(angle)


def loop(points):
    """Round a contour through the midpoints between its vertices."""
    start = tuple((a+b)*.5 for a, b in zip(points[-1], points[0]))
    path = [f'M{start[0]:.2f} {start[1]:.2f}']
    for (x, y), (nx, ny) in zip(points, points[1:] + points[:1]):
        path.append(f'Q{x:.2f} {y:.2f} {(x+nx)*.5:.2f} {(y+ny)*.5:.2f}')
    return ''.join(path) + 'Z'


def lobe(art, x, y, size, rng, fill=A, *, lobes=24, wash=0):
    rim = [polar(x, y, size * (1 + sin(3*a)*.12 + rng.uniform(-.20,.18)), a)
           for i in range(lobes) for a in (i*tau/lobes,)]
    shape = loop(rim)
    art.path(shape, fill, .55)
    if wash:
        art.wash(shape, shaded=wash < 0, opacity=abs(wash))


def leaf(art, x, y, length, angle, color=A, width=.38):
    dx, dy = cos(angle), sin(angle)
    tx, ty = x + length*dx, y + length*dy
    cx, cy = x + length*.48*dx, y + length*.48*dy
    bend = length*width
    art.path(f'M{x:g} {y:g}Q{cx-dy*bend:g} {cy+dx*bend:g} {tx:g} {ty:g}Q{cx+dy*bend:g} {cy-dx*bend:g} {x:g} {y:g}Z',
             color, .49 if length > 8 else .28)
    art.line(f'M{x:g} {y:g}L{tx-dx*length*.20:g} {ty-dy*length*.20:g}', B, .36, .65)


def frond(art, x, y, angle, length, color, *, narrow=False):
    tx, ty = polar(x, y, length, angle)
    art.line(f'M{x:g} {y:g}L{tx:g} {ty:g}', C, .82)
    for i in range(2, 11):
        t = i/11
        px, py = polar(x, y, length*t, angle)
        for side in (-1, 1):
            leaf(art, px, py, length*(.26*sin(pi*t)+.045), angle+side*.92, color if side < 0 else B, .29 if narrow else .49)


def tree(species, alternate=False):
    art = plan()
    rng = Random(sum(map(ord, species)) + 71*alternate)
    if species in ('pine', 'palm'):
        count = 11 if species == 'pine' else 8
        for row, scale in enumerate((1, .67, .40) if species == 'pine' else (1, .56)):
            for i in range(count):
                angle = (i + .47*row) * tau/count + rng.uniform(-.13, .13)
                frond(art, 50, 50, angle, scale*rng.uniform(33, 42), A if row else B, narrow=species == 'pine')
        return art
    if species == 'snag':
        for i in range(8):
            angle = (i + rng.uniform(-.26, .24))*tau/8
            jx, jy = polar(50,50,rng.uniform(17, 26), angle)
            tx, ty = polar(jx,jy,rng.uniform(13,19),angle+.24)
            fx, fy = polar(jx,jy,rng.uniform(10,16),angle-.51)
            d = f'M50 50Q{jx+4:g} {jy-1:g} {tx:g} {ty:g}M{jx:g} {jy:g}L{fx:g} {fy:g}'
            art.line(d, INK, 3.8)
            art.line(d, C, 2.65)
            art.line(d, A, .76, .76)
        art.oval(50, 50, 6, 5, C)
        return art
    lobe(art, 50, 53, 35, rng, B, lobes=39, wash=-.33)
    clumps = [(31,32,20), (54,25,20), (72,39,19), (72,59,20), (55,70,20), (31,62,19), (47,47,24)]
    if species == 'willow':
        clumps = [(50 + cos(a)*24, 50 + sin(a)*24, 13 + (i % 3)*3)
                  for i in range(11) for a in (i*tau/11,)] + [(48,46,24)]
    for i, (x, y, size) in enumerate(clumps):
        radius = size * rng.uniform(.84, 1.06)
        lobe(art, x, y, radius, rng, A if i in (0,1,6) or i % 4 == 3 else B, lobes=22, wash=.29 if i < 2 else -.10)
        for _ in range(11):
            px, py = polar(x, y, rng.uniform(2,radius*.8), rng.random()*tau)
            d = 'q3 1 4 4m-2 -5q3 1 4 3' if species == 'willow' else 'q-1 -1 .8 -1.5q.9 -.8 2 .4l1.2 -.6'
            art.path(f'M{px:g} {py:g}{d}', width=.48, opacity=.75)
    return art


def stump(species='oak'):
    art = plan(64, 64)
    rng = Random(sum(map(ord, species)))
    for i in range(8):
        a = (i+rng.uniform(-.21,.19))*tau/8
        root = [polar(32,32,r,a+k) for r,k in ((11,-.29), (20,-.14), (rng.uniform(23,28),.03), (17,.16),(11,.29))]
        art.face(root, C, -.23 if i < 5 else .16)
    lobe(art,32,32,16,rng,B)
    lobe(art,31,31,13,rng,C,wash=.41)
    for r in (2,3.7,5.8,8.1,10.2):
        art.oval(30,30,r,r*.89,'none',width=.52,opacity=.82)
    art.path('M31 18l-1.4 5.5 2.7 2.6-1.1 3.8M20 35l5-2 .5-3M38 40l-3.4-5', width=.72)
    return art


def stone(art, x, y, w, h, rng, moss=False):
    vertices = [(x + cos(a)*w*rng.uniform(.73,1.08), y + sin(a)*h*rng.uniform(.72,1.10))
                for i in range(9) for a in (i*tau/9+.11,)]
    d = loop(vertices)
    art.path(d, A, .81)
    art.wash(d, opacity=.38)
    side = [vertices[i] for i in (0,1,2,3)] + [(x-w*.40,y+h*.28),(x+w*.02,y+h*.10),(x+w*.49,y-h*.21)]
    art.path(loop(side), B, .65, .85)
    art.path(f'M{x-w*.58:g} {y+h*.22:g}q{w*.4:g} {-h*.14:g} {w*.64:g} {-h*.68:g}l{w*.38:g} {-h*.14:g}', width=.79)
    art.line(f'M{x-w*.50:g} {y-h*.21:g}l{w*.26:g} {-h*.24:g}m{w*.30:g} {-h*.12:g} {w*.25:g} {h*.14:g}', C, .91, .88)
    for _ in range(5):
        px, py = x+rng.uniform(-.44,.55)*w, y+rng.uniform(-.53,.49)*h
        art.path(f'M{px:g} {py:g}l{w*.12:g} {-h*.07:g}', width=.41, opacity=.68)
    if moss:
        lobe(art,x-w*.32,y-h*.2,min(w,h)*.28,rng,C,lobes=14,wash=-.2)


def rock_outcrop(flat=False, alternate=False):
    art = plan(106, 88)
    rng = Random(33 + 17*flat + 73*alternate)
    for x,y,w,h in ((69,26,22,14),(31,29,23,15),(51,45,37,20),(83,58,12,8),(24,59,16,11),(48,70,12,6)):
        stone(art,x,y,w,h if flat else h*1.15,rng,alternate and w>22)
    return art


def log(broken=False):
    art = plan(108, 62)
    d = 'M14 25Q28 21 41 21L50 12l5 2-2 6Q74 16 90 18L95 23l-3 7 5 6-7 4Q58 36 24 47l-11-5Z'
    art.path(d,C,.86)
    art.wash(d,shaded=True,opacity=.31)
    art.path('M16 31q24 1 53-8l20 1M16 40q15-4 28-5l12-5q15-4 33-1M26 42l11-3',width=.78)
    art.oval(13,34,7,9,A)
    art.oval(13,34,4.3,6,'none',width=.76)
    art.oval(12.5,34,2,3.3,'none',width=.49)
    if broken:
        art.path('M61 20l-4 8 6 2-7 10m24-22l-5 7 3 2-6 11',width=1.14)
    return art


def brush(species, alternate=False):
    art = plan(82, 73)
    rng = Random(sum(map(ord,species)) + 151*alternate)
    if species in ('gravel','rubble','crystals','fungi'):
        for _ in range(9):
            x,y = rng.uniform(14,66),rng.uniform(14,57)
            r = rng.uniform(3,7 if species=='gravel' else 11)
            if species=='fungi':
                lobe(art,x,y,r,rng,A,lobes=13,wash=.43)
                art.oval(x-1,y-1,r*.36,r*.31,C,width=.43)
            else:
                stone(art,x,y,r,r*.75,rng)
                if species=='crystals':
                    art.glow.append(f'<path d="M{x-1:g} {y:g}l2 -4 2 2-2 3Z" fill="{C}" opacity=".78"/>')
    elif species=='puddles':
        lobe(art,40,37,27,rng,B,lobes=18)
        lobe(art,40,36,23,rng,A,lobes=22,wash=.35)
        art.line('M20 34q14-6 27-2m-23 7q10-5 19-2m4 5q8-3 12-2',C,1.1,.83)
    elif species=='bones':
        for _ in range(6):
            x,y = rng.uniform(15,65),rng.uniform(15,57)
            tx,ty = polar(x,y,rng.uniform(7,16),rng.random()*tau)
            d=f'M{x:g} {y:g}L{tx:g} {ty:g}'
            art.line(d,B,3.4)
            art.line(d,A,2.2)
            for px,py in ((x,y),(tx,ty)):
                art.oval(px,py,1.8,2.1,C,width=.48)
    elif species=='lilies':
        for x,y,r in ((23,25,13),(48,46,15),(61,23,10),(21,52,7)):
            art.path(f'M{x:g} {y:g}l{r:g} {-r*.32:g}A{r:g} {r:g} 0 1 0 {x+r*.70:g} {y+r*.67:g}Z',A,.65)
            art.path(f'M{x-r*.61:g} {y-r*.23:g}q4 -5 {r*.80:g} -5',width=.61,opacity=.65)
        lobe(art,48,46,5.5,rng,C,lobes=12)
    else:
        count = 8 if species=='fern' else 13
        for i in range(count):
            angle = i*tau/count + rng.uniform(-.27,.26)
            if species in ('fern','reeds'):
                frond(art,40,36,angle,rng.uniform(18,28),A if i%3 else C)
            else:
                x,y = polar(40,36,rng.uniform(2,20),angle)
                leaf(art,x,y,rng.uniform(7,13),angle,A if i%3 else B,.56)
                if species in ('flowers','bramble') and i%3==0:
                    lobe(art,x,y,2.8 if species=='flowers' else 1.8,rng,C,lobes=9)
    return art
