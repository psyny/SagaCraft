"""Plan-view props with the Storybook palette roles and independent light layers."""

from math import tau
from random import Random

from storybook_catalogues.drawing import lamps
from storybook_catalogues.overhead_nature import lobe, plan, polar, rock_outcrop
from storybook_expansion.ink import A, B, C, INK


def rect(art, x, y, w, h, color=A, rim=1.1, radius=2):
    art.day.append(f'<rect x="{x:g}" y="{y:g}" width="{w:g}" height="{h:g}" rx="{radius:g}" '
                   f'fill="{color}" stroke="{INK}" stroke-width="{rim:g}"/>')


def slab(art, x, y, w, h, color=A, edge=B, radius=3):
    rect(art,x,y,w,h,edge,radius=radius)
    rect(art,x+2,y+1,w-4,h-4,color,.65,max(.4,radius-1))
    art.line(f'M{x+4:g} {y+3:g}H{x+w-5:g}',C,.98,.73)


def planks(art, x, y, width, height, count=5, fill=A):
    slab(art,x,y,width,height,fill)
    for i in range(1,count):
        row=y+i*height/count
        art.path(f'M{x+2:g} {row:g}h{width-4:g}',width=.66,opacity=.79)
        px=x+4+(i*13)%(max(5,int(width)-18))
        art.line(f'M{px:g} {row-3:g}q6-1 12 0m-4 1l6 .6',C,.61,.77)


def box(art,x,y,w,h,metal=False):
    slab(art,x,y,w,h)
    rect(art,x+4,y+4,w-8,h-9,'none',.67)
    if metal:
        for xx in (x+4,x+w-5):
            for yy in (y+4,y+h-5):
                art.oval(xx,yy,1.55,1.55,C,width=.52)
        art.line(f'M{x+w*.39:g} {y+h*.54:g}h{w*.22:g}',C,1.18)
    else:
        art.path(f'M{x+4:g} {y+4:g}L{x+w-4:g} {y+h-5:g}M{x+w-4:g} {y+4:g}L{x+4:g} {y+h-5:g}',width=.9)


def barrel(art,x,y,r):
    art.oval(x,y,r,r,B,width=.94)
    art.oval(x-1,y-1,r-2,r-2,A,width=.69)
    for offset, span in ((-.43,.75),(0,.86),(.43,.78)):
        art.path(f'M{x-r*span:g} {y+r*offset:g}q{r*span:g} -.5 {r*span*2:g} 0',width=.59)
    art.line(f'M{x-r*.52:g} {y-r*.58:g}q{r*.35:g} {-r*.15:g} {r*.74:g} 0',C,1.12,.82)


def supplies(kind, alternate=False):
    art=plan(96,77)
    if kind=='barrels':
        for x,y,r in ([(33,30,19),(60,47,16)] if alternate else [(32,28,15),(65,29,15),(46,54,16)]):
            barrel(art,x,y,r)
    elif kind=='crates':
        box(art,19,16,40,37)
        box(art,56,36,24,26)
        if alternate:
            box(art,47,10,24,20)
    elif kind=='chest':
        slab(art,18,19,60,40)
        for x in (25,65):
            rect(art,x,20,6,38,B)
            art.line(f'M{x+1:g} 23v30',C,1,.76)
        rect(art,44,40,9,11,C)
        art.oval(48.5,45,1.6,1.8,B,width=.38)
    else:
        rng=Random(173+alternate)
        for x,y in ((33,29),(63,37),(43,56)):
            lobe(art,x,y,15,rng,A,lobes=15,wash=.39)
            art.path(f'M{x-9:g} {y+3:g}q9 5 18-2m-9-4l4-4-1-3',width=.71)
    return art


def furnishing(kind, alternate=False):
    art=plan(96,86)
    if kind in ('table','bench','altar'):
        if kind=='altar':
            slab(art,15,21,66,44)
            rect(art,21,26,54,32,'none',.67)
            art.oval(48,42,11,11,C,width=.89)
            art.path('M48 31l10 11-10 10-10-10Z M48 35v14m-7-7h14',width=.72)
            art.oval(28,33,3,3,C)
            art.oval(68,33,3,3,C)
        else:
            y, h = (32,22) if kind=='bench' else (17,52)
            planks(art,14,y,68,h,3 if kind=='bench' else 5)
            if kind=='table':
                for x, yy in ((25,38),(70,42)):
                    art.oval(x,yy,6,6,C)
                    art.oval(x,yy,3.4,3.4,'none',width=.45)
                rect(art,39,34,13,16,C,.69,.7)
                if alternate:
                    art.path('M18 28h61l-5 4 3 4H18Z',B,.60)
    elif kind=='bed':
        slab(art,20,7,56,72)
        rect(art,24,11,48,63,C)
        rect(art,29,15,38,14,'#e5d4b2',.69,5)
        d='M25 31q26 8 46 0v39q-20 5-46 0Z' if alternate else 'M25 33q23-6 46 0v37H25Z'
        art.path(d,A,.94)
        art.path('M26 42q21 4 44-1h1m-33 5q-8 13-2 21m25-18q5 6 0 16',width=.76)
        art.line('M26 37q22 4 44 0',C,1.2,.82)
    elif kind.startswith('shelves'):
        shallow=kind.endswith('low')
        y,h=(33,20) if shallow else (18,50)
        planks(art,14,y,68,h,2 if shallow else 3)
        rows=(40,) if shallow else (24,44)
        for row in rows:
            for i in range(7):
                hh=8+((i*19)%6)
                rect(art,19+i*8,row,5.8,hh,(C,A,B)[i%3],.45,.7)
                art.line(f'M{20+i*8:g} {row+2:g}v{hh-3:g}',C,.46,.87)
    elif kind=='throne':
        slab(art,20,14,56,59,B,C,7)
        rect(art,29,22,38,40,A,.85,6)
        art.path('M31 32q18 8 35 0m-32 18q16-6 30 0M25 26v29m46-29v29',width=.70)
        for x in (25,71):
            art.oval(x,25,4.1,4.3,C,width=.78)
    else:
        rect(art,11,13,74,60,B,.83,3)
        rect(art,16,18,64,50,A,.74,2)
        rect(art,21,22,54,42,C,.65,1)
        for x in (32,48,64):
            art.path(f'M{x} 27l8 16-8 16-8-16Z',B,.65)
            art.path(f'M{x} 34l4 9-4 9-4-9Z',A,.47)
        for x in range(14,87,4):
            art.line(f'M{x} 13v-4m0 64v4',C,.8)
    return art


def doorway(kind, open_door=False):
    art=plan(96,64)
    slab(art,11,22,74,20,B,C)
    rect(art,21,27,54,10,A,.67,0)
    if kind=='archway':
        for x in range(17,81,11):
            rect(art,x,17,9,16,C if x%2 else A,.73,1)
        art.path('M29 22Q48 10 67 22',width=1.42)
    elif kind=='grate':
        for x in range(24,76,7):
            art.line(f'M{x} 23v16',C,.94)
        art.path('M23 25h50m-50 14h50',width=1.13)
    elif open_door:
        planks(art,21,28,11,27,3)
        art.path('M32 55q26-2 34-18',width=.64,opacity=.58)
    else:
        planks(art,21,26,54,13,3)
        art.oval(67,32,1.9,1.9,C,width=.65)
    for x in (13,74):
        slab(art,x,19,10,26,C,B)
    return art


def beam_steps(kind):
    art=plan(88,90)
    slab(art,14,6,60,78,B)
    for y in range(9,80,9):
        rect(art,18,y,52,8,A,.69,1)
        art.line(f'M21 {y+1}h46',C,.83,.88)
        if kind=='stairs':
            art.path(f'M44 {y+2}l3 3-1 3',width=.47)
    for x in (14,70):
        slab(art,x,7,5,75,C)
    return art


def shelter(kind, alternate=False):
    art=plan(102,90)
    for x,y in ((14,23),(89,22),(15,70),(87,69)):
        art.oval(x,y,2.3,2.3,C)
        art.path(f'M{x} {y}L{50+(x-50)*.71:g} {46+(y-46)*.72:g}',width=.73)
    if kind=='tent':
        art.path('M20 27Q53 15 83 27L89 68Q56 78 15 66Z',A,.96)
        art.path('M20 27L52 43 83 27 89 68 52 56 15 66Z',B,.63,.82)
        art.line('M20 27L52 43 83 27M52 43v13L16 66m36-10 36 12',C,1.16,.92)
        if alternate:
            art.path('M42 75l10-19 11 18Z',B,.83)
    else:
        slab(art,16,23,71,46,A,C)
        for i in range(7):
            x=18+i*9.6
            rect(art,x,26,8.5,39,(B,C)[(i+alternate)%2],.45,1.3)
        art.line('M17 45h70',A,1.28,.80)
    return art


def pool(art,x,y,r,*,water=A):
    art.oval(x,y,r,r,B,width=1.02)
    art.oval(x,y,r-4,r-4,water,width=.90)
    for i in range(12):
        angle=i*tau/12
        a=polar(x,y,r-4,angle)
        b=polar(x,y,r-.5,angle)
        art.path(f'M{a[0]:g} {a[1]:g}L{b[0]:g} {b[1]:g}',width=.62)
    for rr in (5,9,13):
        art.line(f'M{x-rr:g} {y-3:g}q{rr*.60:g} {-rr*.59:g} {rr*1.33:g} {-rr*.41:g}',C,.72,.82)


def fixture(kind):
    art=plan(88,78)
    if kind in ('torch','lantern'):
        art.oval(44,39,17,17,B,width=1.1)
        art.oval(44,39,13,13,A)
        for i in range(8):
            x,y=polar(44,39,11,i*tau/8)
            art.oval(x,y,2.25,2.25,C,width=.54)
        art.oval(44,39,7.2,7.2,C,width=.86)
        lamps(art,[(44,39)],5.6,steady=kind=='torch')
    elif kind in ('well','fountain'):
        pool(art,44,39,29,water='#5f838b')
        if kind=='well':
            planks(art,16,32,56,13,3,B)
            art.oval(44,39,6,6,C)
            art.path('M44 39q10 3 12 11',width=.86)
        else:
            art.oval(44,39,9,9,A)
            art.oval(44,39,5,5,C)
    elif kind in ('sarcophagus','grave'):
        d='M29 14Q44 6 59 14L61 46 54 68H34L27 46Z'
        art.path(d,A,1.1)
        art.wash(d,opacity=.43)
        art.path('M33 18q11-6 22 0l2 27-5 18H37l-5-18Z',C,.82)
        art.path('M44 24v27m-8-18h16M39 53h10',width=.91)
        if kind=='grave':
            slab(art,26,10,36,10,B)
    else:
        art.mount(rock_outcrop(True),45,39,.8)
        art.path('M16 52l54-18 4 7-54 18Z M28 27l18 35-7 2-17-34Z',B,.97)
        art.line('M20 53l36-13M26 32l11 19',C,.78)
    return art
