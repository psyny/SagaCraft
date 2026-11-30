"""Alien ecology, spacecraft and equipment viewed from above."""

from math import tau
from random import Random

from storybook_catalogues.drawing import lamps, panel
from storybook_catalogues.overhead_nature import frond, lobe, plan, polar, stone, stump
from storybook_catalogues.overhead_props import box, rect, slab
from storybook_expansion.ink import A, B, C, INK


def vehicle(kind, alternate=False):
    art = plan(115, 132)
    if kind == 'drone':
        for x,y in ((30,30),(85,30),(30,98),(85,98)):
            arm=f'M57 64L{x} {y}'
            art.line(arm,INK,11)
            art.line(arm,A,7.8)
            art.oval(x,y,13,13,B,width=1.1)
            art.oval(x,y,8,8,A,width=.74)
            art.line(f'M{x-5} {y+3}l10 -6',C,.96)
        art.path('M57 38l24 24-24 28-24-28Z',A,1.22)
        art.path('M57 47l12 15-12 11-12-11Z',C,1)
        lamps(art,[(57,63),(30,30),(85,30),(30,98),(85,98)],3.1,steady=True)
        return art
    if kind == 'rover':
        for y in (29,60,91):
            for x in (23,78):
                rect(art,x,y,15,20,'#39414a',1,3)
                art.path(f'M{x+2} {y+5}l11 -2m-11 7l11 -2m-11 7l11 -2',width=.67)
        slab(art,34,21,47,89,A,B,7)
        rect(art,40,30,35,33,B,.96,5)
        art.line('M43 33h27m-24 24h20',C,1.37)
        slab(art,40,69,35,30,C,A,3)
        art.path('M46 79h22m-22 6h22m-22 6h22',width=.74)
    elif kind == 'cargo':
        slab(art,19,21,77,91,B,A,8)
        rect(art,41,26,34,19,C,1.1,3)
        for x,y in ((27,52),(60,52),(27,79),(60,79)):
            box(art,x,y,28,23,True)
    else:
        spread = 47 if kind=='shuttle' else 32 if kind=='hover' else 23
        x = 57.5
        d=f'M{x:g} 9Q{x+12:g} 21 {x+18:g} 51L{x+spread:g} 98l-3 16L{x+15:g} 99l-5 16H{x-10:g}l-5-16L{x-spread+3:g} 114l-3-16 28-47Q{x-12:g} 21 {x:g} 9Z'
        art.path(d,A,1.32)
        art.wash(d,opacity=.32)
        art.path(f'M{x:g} 26Q{x+9:g} 38 {x+12:g} 56l-4 22h-16l-4-22Q{x-9:g} 38 {x:g} 26Z',B,1.2)
        art.path(f'M{x:g} 34l8 23-4 10h-8l-4-10Z',C,.83)
        for side in (-1,1):
            px=x+side*(spread-7)
            art.path(f'M{px:g} 99l{side*-12:g} -24 {side*4:g} 20Z',B,.8)
            art.line(f'M{px:g} 100L{x+side*18:g} 66',C,2.14)
            lamps(art,[(px,100),(x+side*11,107)],2.3,steady=True)
    if alternate:
        art.oval(58,83,8,7,B,width=.86)
        art.line('M57 76v13m-6-6h13',C,1.1,.89)
    lamps(art,[(42,27),(74,27),(47,104),(69,104)],2.3,steady=True)
    return art


def gate(raised=False, short=False):
    art=plan(112,60)
    y,h=(20,20) if short else (13,33)
    slab(art,9,y,94,h,B,A)
    for x in (12,80):
        slab(art,x,y-3,20,h+6,A,B)
        rect(art,x+5,y+7,8,h-13,C,.8)
        lamps(art,[(x+9,y+10),(x+9,y+h-11)],2.4,steady=True)
    if raised:
        art.line(f'M34 {y+h*.55:g}h44',C,1.25,.55)
    else:
        for x in (34,57):
            slab(art,x,y+4,21,h-8,A,B)
            art.path(f'M{x+4} {y+8}l12 6-12 6',C,.7)
    return art


def electronics(kind, alternate=False):
    art=plan(97,99)
    if kind in ('tank','pod','bed'):
        w=56 if kind=='tank' else 46
        x=(97-w)*.5
        slab(art,x,10,w,77,B,A,10)
        rect(art,x+5,16,w-10,51,C,1.05,10)
        body='M49 25q8 7 7 15l5 15q-12 11-24 0l5-15q-1-7 7-15Z'
        art.path(body,B if not alternate else A,.84,.68)
        art.line(f'M{x+9:g} 28q10-10 {w-18:g} -3m-{w-18:g} 28q8 6 {w-19:g} 1',C,1.2,.86)
        panel(art,[(x+8,20),(x+w-8,20),(x+w-8,63),(x+8,63)],C,opacity=.19)
        rect(art,x+6,72,w-12,9,A,.8)
        lamps(art,[(44,76),(51,76),(59,76)],2,steady=True)
    elif kind=='rack':
        y,h=(33,30) if alternate else (14,70)
        slab(art,18,y,61,h,B)
        for r in range(2 if alternate else 5):
            for x in (24,43,62):
                yy = y+5+r*12
                rect(art,x,yy,14,8,A,.78,1)
                art.line(f'M{x+3} {yy+2}h7',C,.85)
                lamps(art,[(x+9,yy+4)],1.4,steady=True)
    elif kind in ('core','projector'):
        radius = 31 if kind=='core' else 26
        art.oval(48,49,radius,radius,B,width=1.22)
        art.oval(48,49,radius-5,radius-5,A)
        art.oval(48,49,radius*.46,radius*.46,C,width=1)
        for i in range(8):
            x,y=polar(48,49,radius-9,i*tau/8)
            art.oval(x,y,3.1,3.1,C,width=.72)
            lamps(art,[(x,y)],1.45,steady=True)
        lamps(art,[(48,49)],9 if kind=='core' else 3.8,steady=True)
    elif kind=='fabricator':
        slab(art,13,15,71,68)
        rect(art,18,22,44,48,B,1.03,3)
        art.path('M27 27h28m-28 10h28m-28 10h28m-28 10h28',width=.7)
        rect(art,31,34,19,19,C,.91,1)
        for y in (27,40,53,66):
            art.oval(73,y,3.4,3.4,C)
            lamps(art,[(73,y)],2,steady=True)
    else:
        if kind=='console':
            art.path('M11 32q37-27 74 0v28q-37-17-74 0Z',A,1.3)
        else:
            slab(art,20,22,57,56,A,B)
        for x,y in ((21,37),(40,31),(59,37)):
            rect(art,x,y,16,12,B,.71,2.6)
            art.line(f'M{x+3} {y+3}h9m-9 4h5',C,1.08)
            lamps(art,[(x+4,y+3),(x+8,y+3)],1.35,steady=True)
        art.line('M23 53q27-12 55 0',C,1.06,.9)
    return art


def projection(alternate=False):
    art=plan(82,82)
    for index,r in enumerate((12,23,34)):
        hue=(A,C,B)[(index+alternate)%3]
        art.oval(41,41,r,r,'none',width=.58,opacity=.56)
        d=f'M{41-r:g} 41a{r:g} {r:g} 0 0 1 {r:g} {-r:g}m{r:g} {r:g}a{r:g} {r:g} 0 0 1 {-r:g} {r:g}'
        art.glow.append(f'<path d="{d}" fill="none" stroke="{hue}" stroke-width="1.8" opacity=".74"/>')
    panel(art,[(41,21),(53,41),(41,61),(29,41)],C,opacity=.53 if alternate else .72)
    return art


def cargo_props(kind, alternate=False):
    art=plan(103,82)
    if kind=='crates':
        box(art,14,19,40,38,True)
        box(art,51,31,36,32,True)
    elif kind=='vent':
        slab(art,16,18,70,45,B,A)
        for y in range(24,59,5):
            art.line(f'M23 {y}h55',C,1.3,.88)
    elif kind=='cables':
        for i in range(6):
            d=f'M12 {23+i*4}q20 -14 37 1t15 22q-4 18 20 {i+1}l9 -2'
            art.line(d,INK,2.5)
            art.line(d,A if i%2 else C,1.5)
        lamps(art,[(89,36),(15,24)],2.5,steady=True)
    elif kind=='pylon':
        art.path('M50 8L84 22l11 18-15 26-30 9-30-9L7 40l10-18Z',B,1.1)
        art.path('M50 18l22 11 10 12-12 15-20 9-18-9-11-15 10-13Z',A,.87)
        art.oval(50,40,14,14,C,width=.93)
        lamps(art,[(50,40)],9,steady=True)
    else:
        rng=Random(123 + alternate)
        for i in range(7 if alternate else 5):
            x,y=rng.randrange(17,82),rng.randrange(19,62)
            art.path(f'M{x} {y}l13 -9 8 6-4 12-10 2Z',(A,B,C)[i%3],.80)
            art.path(f'M{x+4} {y-1}l10 -4 4 2',width=.65)
    return art


def biosphere(kind, alternate=False):
    if kind=='roots':
        return stump('alien')
    art=plan()
    rng=Random(179 + alternate + sum(map(ord,kind)))
    if kind in ('minerals','polyps'):
        for i in range(12):
            x,y=polar(50,50,rng.uniform(6,35),i*tau/12)
            r=rng.uniform(5,13)
            if kind=='minerals':
                stone(art,x,y,r,r*.76,rng)
            else:
                lobe(art,x,y,r,rng,A,lobes=16,wash=.27)
            art.oval(x,y,r*.36,r*.30,C,width=.5)
            lamps(art,[(x,y)],r*.36,steady=True)
        return art
    for i in range(10):
        a=i*tau/10 + rng.uniform(-.15,.15)
        length = rng.uniform(26, 42) if kind=='tree' else rng.uniform(19, 31)
        frond(art,50,50,a,length,A)
        x,y=polar(50,50,length*.86,a)
        lobe(art,x,y,rng.uniform(5,9),rng,B,lobes=14,wash=.22)
        lamps(art,[(x,y)],3.4,steady=True)
    lobe(art,50,50,13,rng,A,lobes=21)
    lamps(art,[(50,50)],4.5,steady=True)
    return art


def landing():
    art=plan(100,100)
    slab(art,7,7,86,86,B,A,10)
    art.oval(50,50,31,31,A,width=1.01)
    art.oval(50,50,27,27,'none',width=.75,opacity=.85)
    art.path('M37 33h5v14h16V33h5v34h-5V53H42v14h-5Z',C,.85)
    for x,y in ((16,16),(84,16),(84,84),(16,84),(50,13),(50,87)):
        art.oval(x,y,2.9,2.9,C)
        lamps(art,[(x,y)],2.9)
    return art
