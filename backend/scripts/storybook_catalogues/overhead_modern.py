"""Vehicles and fixtures for an overhead Modern encounter."""

from random import Random

from storybook_catalogues.drawing import lamps
from storybook_catalogues.overhead_nature import lobe, plan
from storybook_catalogues.overhead_props import box, planks, pool, rect, slab
from storybook_expansion.ink import A, B, C, INK


def vehicle(kind, alternate=False):
    tall = kind in ('bus','truck','train')
    height = 126 if tall else 92
    art = plan(64, height)
    w = 34 if tall or kind in ('van','pickup') else 29
    x = (64-w)/2
    end = height-10
    if kind=='forklift':
        slab(art,17,24,30,58)
        rect(art,22,35,20,23,B,1.1)
        rect(art,14,20,36,9,C)
        for px in (23,38):
            rect(art,px,5,4.7,18,C,.88,.8)
        art.path('M18 42h29m-29 9h29',width=.91)
        lamps(art,[(20,23),(43,23)],2.2)
        return art
    for wheel_y in (22,end-16):
        for wheel_x in (x-2.8,64-x-2.2):
            rect(art,wheel_x,wheel_y,5,12,'#373835',.67,1.4)
    nose = 8 if kind not in ('train','sedan','compact') else 12
    body=f'M{x:g} {nose+9}q0 -9 7 -9h{w-14:g}q7 0 7 9v{end-nose-16:g}q0 7 -5 7h{-w+10:g}q-5 0 -5 -7Z'
    art.path(body,A,1.22)
    art.wash(body,opacity=.34)
    if tall or kind in ('van','pickup'):
        roof_end=end-7 if tall or kind=='van' else 52
        slab(art,x+3,32,w-6,roof_end-32,A,B)
        for y in range(37,int(roof_end-2),7):
            art.line(f'M{x+6:g} {y}h{w-12:g}',C,.58,.53)
        if kind=='pickup':
            rect(art,x+4,54,w-8,end-58,B,.82)
            for xx in range(int(x+8),int(63-x-7),5):
                art.line(f'M{xx} 58v{end-64:g}',C,.62,.72)
        if kind=='train':
            for y in (47,83):
                rect(art,22,y,20,15,B,.69,1)
                art.line(f'M23 {y+5}h18m-14 7h10',C,.83)
    else:
        art.path(f'M{x+2:g} 37l3 -9h{w-10:g}l3 9-3 25h{-w+10:g}Z',B,1)
        slab(art,x+5,39,w-10,16,A,B,3)
        art.path(f'M{x+6:g} 60h{w-12:g}l3 7h{-w+6:g}Z',B,.86)
        art.line(f'M{x+6:g} 31h{w-12:g}m-1 32h{-w+14:g}',C,1.06)
    art.path(f'M{x+2:g} 21l3 8h{w-10:g}l3-8Z',B,.84)
    art.line(f'M{x+7:g} 24h{w-14:g}',C,.98,.87)
    for px in (x+6,64-x-6):
        art.line(f'M{px:g} {nose+5}h4',C,2.15)
        art.line(f'M{px:g} {end-3}h4','#c8836b',2)
    lamps(art,[(x+6,nose+5),(64-x-6,nose+5)],1.8)
    if alternate:
        art.line(f'M32 {nose+3}v14m0 {end-nose-27}v7',C,2.2,.92)
    return art


def vessel(kind):
    art=plan(192,82)
    hull='M12 21Q30 15 151 18Q172 22 185 41Q173 62 150 65Q51 69 12 61L6 49v-18Z'
    art.path(hull,B,1.65)
    art.path('M16 25Q50 20 149 22Q169 26 179 41Q168 57 148 61Q53 64 16 57Z',A,1)
    art.line('M20 25q72-6 127-3q17 3 28 14m-157 20q74 9 133 3',C,1.31)
    if kind=='freighter':
        for col in range(6):
            for row in range(2):
                x,y=46+16*col,26+16*row
                rect(art,x,y,14,13,(A,B,C)[(col+row)%3],.66,1)
                art.line(f'M{x+2} {y+3}h10m-10 4h10m-10 4h10',C,.48,.59)
        slab(art,17,29,23,24,C)
    else:
        slab(art,37,26,113,31,C)
        for x in range(47,145,10):
            art.line(f'M{x} 28v3m0 20v4',B,1.38)
        slab(art,70,31,58,20,A)
    lamps(art,[(31,26),(31,55),(147,24),(145,59)],1.44)
    return art


def street_fixture(kind, alternate=False):
    art=plan(101,78)
    if kind=='streetlight':
        art.oval(26,55,7,7,B,width=1.1)
        art.path('M27 55Q33 52 43 35T69 22',width=4.5)
        art.line('M27 55Q33 51 43 35T69 22',A,2.8)
        art.path('M62 16q11-5 20 5l-2 10-17-4Z',B,1.12)
        art.oval(72,23,7,4,C)
        lamps(art,[(72,23)],4.1)
    elif kind=='stop':
        slab(art,14,17,73,45,B,C)
        rect(art,18,20,65,28,A,.96,3)
        art.line('M21 22l17 24m6-24 17 24m6-24 12 18',C,1.09,.75)
        art.path('M20 54h62m-2-34V51m-41-31v28m22-28v28',width=.87)
    elif kind=='bench':
        planks(art,14,25,73,29,4)
        for x in (19,79):
            rect(art,x,24,4.7,31,B)
        art.line('M18 26h65',C,1.5)
    elif kind=='planter':
        slab(art,16,14,69,51,B,A)
        rng=Random(82 + alternate)
        for x,y,r in ((32,30,12),(56,31,13),(44,46,12),(69,47,9)):
            lobe(art,x,y,r,rng,C,lobes=21,wash=.27)
    elif kind=='crosswalk':
        for x in range(11,94,12):
            art.path(f'M{x} 19l7 -1v40l-7 2Z',C,.50,.91)
    elif kind=='dumpster':
        slab(art,14,14,73,51,B)
        rect(art,19,20,29,33,A)
        rect(art,52,20,29,33,B if alternate else A)
        for x in range(25,80,9):
            art.line(f'M{x} 25v20',C,.84,.78)
        art.path('M19 56h61',width=1.1)
    elif kind=='fountain':
        pool(art,50,39,32,water='#67848a')
        art.oval(50,39,12,12,C)
        art.oval(50,39,5,5,A)
    else:
        for x,y in ((28,49),(52,23),(73,53)):
            art.oval(x,y,10,10,B,width=.94)
            art.oval(x,y,7,7,A)
            art.line(f'M{x-4} {y-3}q4-4 8 0',C,1.2,.94)
    return art


def industrial_prop(kind, alternate=False):
    art=plan(106,77)
    if kind=='container':
        slab(art,8,16,90,45)
        for x in range(13,94,6):
            art.path(f'M{x} 20v33',width=.81)
            art.line(f'M{x+1} 22v29',C,.69,.74)
        if alternate:
            rect(art,37,27,32,20,B,.66)
            art.line('M44 35h19m-19 5h10',C,.89)
    elif kind in ('pallets','concrete'):
        for x,y,w in ((17,14,70),(26,39,56)):
            if kind=='pallets':
                planks(art,x,y,w,26,4)
                for px in (x+5,x+w-8):
                    art.line(f'M{px} {y+2}v21',B,1.9)
            else:
                slab(art,x,y,w,15,A,B,3.4)
                art.line(f'M{x+6:g} {y+7:g}h{w-12:g}',C,1.3)
    elif kind=='tyres':
        for x,y,r in ((32,31,18),(67,43,21),(34,61,10)):
            art.oval(x,y,r,r,B,width=1)
            art.oval(x,y,r-5,r-5,A,width=.67)
            art.oval(x,y,r-9 if r>12 else 4,r-9 if r>12 else 4,INK,width=.58)
            art.line(f'M{x-r*.75:g} {y-4:g}q4 -11 {r:g} -10',C,.97,.86)
    elif kind=='cones':
        for x,y,r in ((33,25,13),(67,46,15),(43,55,10)):
            rect(art,x-r,y-r,r*2,r*2,B,.76,2)
            art.oval(x,y,r*.68,r*.68,A,width=.8)
            art.oval(x,y,r*.36,r*.36,C,width=.5)
    else:
        box(art,22,16,62,45,True)
        for y in range(23,55,5):
            art.line(f'M28 {y}h18',B,1.17)
        rect(art,53,23,23,18,B,.81)
        art.line('M57 30h15m-15 5h9',C,1)
        lamps(art,[(72,47),(67,47)],1.8)
    return art


def indoors(kind, alternate=False):
    art=plan(102,83)
    if kind in ('desk','counter'):
        slab(art,9,15,84,41 if kind=='desk' else 31)
        rect(art,37,21,28,10,B)
        art.line('M40 23h22',C,.94)
        rect(art,40,35,22,8,C,.57)
        art.oval(25,30,4,4,C)
        if kind=='desk':
            rect(art,37,59,29,16,B,.82,4)
    elif kind=='bed':
        slab(art,27,5,48,73,B,C)
        rect(art,31,8,40,64,C,1,5)
        rect(art,34,13,34,14,'#e0dbc9',.59,4)
        art.path('M32 32q19-4 38 0v34H32Z',A,.82)
        art.path('M32 43q19 5 38 0',width=.77)
    elif kind=='sofa':
        slab(art,11,20,80,43,B,C,8)
        for x in (22,51):
            rect(art,x,30,28,24,A,.81,5)
            art.line(f'M{x+4} 33h20',C,.89,.77)
        rect(art,11,28,9,32,A)
        rect(art,82,28,9,32,A)
    elif kind=='rack':
        y,h=(28,26) if alternate else (12,58)
        slab(art,14,y,74,h,B,C)
        for col in range(4):
            x=19+col*17
            box(art,x,y+4,14,16,True)
            if not alternate:
                rect(art,x,y+23,13,22,(C,A)[col%2],.63)
                art.line(f'M{x+2} {y+27}h9',B,.95)
    else:
        slab(art,25,14,52,55,B,C)
        rect(art,30,20,35,34,A,.81,3)
        for y in range(25,48,7):
            art.line(f'M34 {y}h26',C,1)
        rect(art,68,31,5,15,C,.65)
        lamps(art,[(69,31),(58,21)],1.6)
    return art
