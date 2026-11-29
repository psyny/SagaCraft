"""Regional buildings, terminals and infrastructure in the Modern atlas."""

from math import cos, sin, tau

from storybook_catalogues.drawing import boards, lamps, prism, rim, window
from storybook_expansion.ink import A, B, C, Figure, grass, rubble, waterlines


def apartment(art, x, y, w, h, floors=5, *, shops=False):
    depth = max(9, w*.32)
    prism(art,x,y,w,h,depth)
    prism(art,x-1,y-h+1,w+2,3,depth)
    for floor in range(floors):
        yy = y - 6 - (floor+1) * (h-10)/(floors+1)
        for i in range(3):
            if shops and floor == 0 and i < 2:
                continue
            window(art,x+4+i*(w-4)/3,yy,w*.17,max(3,h/(floors+2)*.52))
        art.line(f'M{x+2:g} {yy+5:g}h{w-4:g}', A, .46, .55)
    if shops:
        for i in range(2):
            window(art,x+5+i*w*.42,y-12,w*.33,9)
        art.path(f'M{x-2:g} {y-15:g}l5-5h{w-1:g}l-3 5Z', B, .65)
    prism(art,x+depth*.7,y-h-depth*.14,w*.34,max(4,h*.08),depth*.42,A,C,B)


def district(kind, alternate=False):
    art = Figure(168, 142, (.51,.88), .06)
    if kind == "apartments":
        for x,y,w,h,floors in ((110,104,37,89,7),(55,110,41,101,8),(19,118,50,61,5),(81,127,41,66 if alternate else 48,4)):
            apartment(art,x,y,w,h,floors,shops=w>42)
    elif kind == "suburb":
        for x,y,w,h in ((87,70,40,29),(39,88,38,33),(99,110,41,32),(27,124,44,27)):
            if alternate and x==39:
                continue
            prism(art,x,y,w,h,13,A,C,B)
            rise = 13 if w<41 else 18
            art.path(f'M{x-4} {y-h+3}l{w/2+4:g} {-rise:g}l{w/2+4:g} {rise:g}Z', C, .9)
            art.path(f'M{x+w/2:g} {y-h-rise+3}l14-8 {w/2+3:g} {rise-2}l-14 10Z', B, .73)
            for j in (4,w-16):
                window(art,x+j,y-h+10,10,7)
            art.path(f'M{x+w*.47:g} {y:g}v-11h9v11', width=.69)
            grass(art,x+w+4,y+3,10,"#849056")
    elif kind == "warehouses":
        for x,y,w,h in ((42,107,103,37),(14,75,67,34),(82,127,58,27)):
            if alternate and y==127:
                continue
            prism(art,x,y,w,h,22)
            art.path(f'M{x} {y-h+2}l14-18 {w-14} 2 22-13-17 30Z', C, .91)
            for j in range(4):
                xx=x+4+j*w/4
                art.path(f'M{xx:g} {y-2}v{-h*.57:g}h{w*.175:g}v{h*.57:g}', B, .62)
                boards(art,xx,y-3,w*.175,h*.5,3)
            art.line(f'M{x+2} {y-h+5}h{w-2}', C, .92)
    else:
        # Slender office towers on a podium with different roof profiles.
        prism(art,20,124,111,18,19)
        for x,y,w,h,floors in ((26,109,35,52,4),(98,117,37,62,4),(59,110,36,92 if alternate else 98,7)):
            apartment(art,x,y,w,h,floors)
        art.path("M72 10l3-7 2 7m13 1v-6", width=.83)
    return art


def tank(art, x, y, width, height, *, silo=False):
    art.path(f'M{x-width/2:g} {y-height:g}v{height:g}q{width/2:g} {width*.36:g} {width:g} 0'
             f'v{-height:g}Z', A, .85)
    art.path(f'M{x+width*.18:g} {y-height:g}h{width*.32:g}v{height:g}q{-width*.18:g} {width*.13:g} {-width*.32:g} {width*.16:g}Z', B, .54)
    art.oval(x,y-height,width*.5,width*.20,C,width=.9)
    if silo:
        art.path(f'M{x-width/2:g} {y-height:g}l{width*.46:g} {-width*.32:g} {width*.54:g} {width*.32:g}Z', C, .70)
    else:
        art.path(f'M{x-width*.17:g} {y-height+3:g}q{width*.37:g} 1 {width*.47:g} -2', width=.58)
    for step in range(1, max(2,int(height/6))):
        yy=y-step*6
        art.path(f'M{x+width*.25:g} {yy:g}h4m-4 3h4', width=.57, opacity=.76)


def solar(alternate=False):
    art = Figure(161, 99, (.49,.84))
    for x, y, w in ((28,51,49),(95,59,40),(48,81,62),(104,87,40)):
        if alternate and x==48:
            continue
        prism(art,x+7,y+10,5,21,5,B,C,A)
        art.path(f'M{x} {y}l17-32h{w}l-14 32Z', A, .94)
        for row in (1,2,3):
            art.line(f'M{x+4.25*row:g} {y-row*8:g}h{w+2:g}', C, .60,.80)
        for i in range(1,5):
            px=x+w*i/5
            art.line(f'M{px:g} {y}l16 -32', B,.66)
        rim(art,((x,y),(x+17,y-32),(x+17+w,y-32)),C,.91)
    return art


def wind_tower():
    art = Figure(100, 143, (.5,.94))
    art.oval(50,132,22,5,A,width=.83)
    art.path("M41 131l6-105h8l9 105q-13 7-23 0Z", A, .89)
    art.wash("M53 27h2l9 104q-5 4-11 4Z", shaded=True, opacity=.55)
    art.path("M44 127l5-9v-12h6v21Zm-3-102 8-7h20l7 5-5 10L51 32Z", B, .76)
    lamps(art,((68,23),),2.1)
    return art


def rotor():
    art = Figure(128,128,(.5,.5))
    for i in range(3):
        angle = i*tau/3
        pts = []
        for x,y in ((0,-4),(-4,-21),(-5,-55),(-2,-59),(3,-35),(5,-5)):
            pts.append((64+x*cos(angle)-y*sin(angle),64+x*sin(angle)+y*cos(angle)))
        art.face(tuple(pts),C,.17)
        rim(art,pts[:4],A,.72)
    art.oval(64,64,5.6,5.5,A,width=.93)
    art.oval(63,62,2,2,C,width=.65)
    return art


def gantry(art,x,y,w,h):
    art.path(f'M{x} {y}v{-h}h{w}v8H{x+8}v{h-8}Z M{x+w-8} {y}v{-h+4}h8v{h-4}Z', A, .91)
    art.path(f'M{x+4} {y-h+1}l{w-6} 5m-4 -6l-17 7m-7-7l-17 7', width=.71)
    art.path(f'M{x+w*.58:g} {y-h+7}v{h*.56:g}l4 4q5 0 4-5', width=.92)
    lamps(art,((x+2,y-h+3),(x+w-4,y-h+3)),1.7)


def facility(kind, alternate=False):
    art = Figure(185, 135, (.50,.88), .06)
    if kind in ("tanks","plant","silos"):
        if kind == "plant":
            for x,y,h in ((64,91,73),(111,101,78)):
                art.path(f'M{x-21} {y}q17-32 9 {-h}h27q-6 42 9 {h}q-24 11-45 0Z', A, .93)
                art.oval(x+1,y-h,14,4.7,C,width=.79)
                art.path(f'M{x-13} {y-8}q8-23 8-42m20 0q-2 24 8 38', width=.75, opacity=.78)
        else:
            full = kind=="silos"
            for x,y,w,h in ((55,91,41,65),(106,89,45,55),(143,106,46,58)):
                tank(art,x,y,w,h if full else h*.61,silo=full)
        prism(art,29,119,99,23,19,A,C,B)
        for x in (36,61,89,110):
            window(art,x,104,12,6)
        art.path("M28 112H9V93h24m95 15h33V93", width=1.2)
    elif kind == "port":
        art.path("M10 95l39-26 124 17-31 33-105 3Z", B, .92)
        art.path("M10 93l40-27 123 17-31 31-106 4Z", C, .87)
        for x, y, w, h in ((27,99,33,13),(50,85,41,14),(100,99,43,12),(119,87,33,12)):
            prism(art,x,y,w,h,11,"#9e5847" if (x%2) else A,C,B)
            boards(art,x+1,y-2,w-2,h-2,3)
        gantry(art,53,84,39,60)
        gantry(art,116,109,43,71)
        waterlines(art,82,122,132,"#95b8ba")
    elif kind in ("airfield","junction"):
        if kind=="airfield":
            art.path("M10 94l119-70 25 5-117 75Z", B, .91)
            art.path("M46 76l12-4 76 34-16 9Z", B, .81)
            art.line("M19 95L143 28M52 76l74 34", C, 1.4, .93)
            for i in range(8):
                art.line(f'M{28+i*14} {89-i*8}l7-4',C,1.35)
            prism(art,108,105,42,15,16)
            for x in range(113,148,7):
                window(art,x,95,5,5)
            prism(art,151,75,7,34,5,A,C,B)
            prism(art,146,45,15,10,7,C,A,B)
        else:
            art.path("M11 77q43-26 83-26 52-2 79 19l-7 13q-31-22-80-20-41 5-70 28Z", B, .9)
            art.path("M37 109q29-40 48-52l65-37 5 12-62 35q-18 12-46 50Z", A, .88)
            art.path("M54 90q-25 7-30-10t19-26q36-15 68 9m-24 6q31 19 43 27t24-11q9-16-12-41", width=4.8, opacity=.65)
            rim(art,((14,84),(45,70),(76,61),(107,59),(140,66),(162,76)),C,1.15)
            art.line("M42 115q23-34 47-51l60-37",C,1.1)
    elif kind=="station":
        art.path("M14 104l15-18 148 2-15 22Z", B, .83)
        for i in range(8):
            art.path(f'M{22+i*17} 108l7-15', width=.88)
        art.line("M17 103l147 4m-139-11 146 3", C, 1.25)
        prism(art,29,98,107,28,28)
        art.path("M24 69l52-34 92 0-31 35Z", C, .93)
        art.path("M27 70l52-25 79-4M40 69l53-25m-29 25 53-25m-26 25 52-27", width=.79)
        for x in range(36,129,16):
            window(art,x,80,11,7)
    elif kind=="stadium":
        art.oval(92,89,73,34,A,width=1)
        art.oval(92,75,72,35,B,width=.95)
        art.oval(92,75,53,27,C,width=.86)
        art.oval(92,75,41,20,"#748c5d",width=.82)
        art.path("M65 77l12-13 37 1 10 12-10 12-38-1Z", "none", .61)
        for x,y in ((30,75),(150,77),(63,102),(124,102)):
            art.path(f'M{x} {y}v-32l17-4', width=1.22)
        lamps(art,((47,39),(167,41),(80,66),(141,66)),2.3)
    else:  # an open-pit quarry with successive benches
        art.path("M10 82l22-38 47-25 53 10 33 27 12 24-27 31-75 9-47-11Z", A, .99)
        for i in range(4):
            x=23+i*14; y=83-i*2
            art.path(f'M{x} {y}l{21-i*3} {-32+i*6} {37-i*6} {-16+i*3} {59-i*14} {13-i}'
                     f' {16-i*2} {28-i*5} {-27+i*4} {19-i*3} {-64+i*13} {3-i}Z', B if i%2==0 else A,.72)
        art.path("M42 86l22-24 47-10 28 8m-85 36 31-15 48 0 18-7", width=.75)
        rubble(art,119,110,38,18,stone=C)
    return art
