"""Regional alien ecology and spaceflight for the Future atlas."""

from math import cos, sin, tau
from random import Random

from storybook_catalogues.drawing import lamps, panel, prism, rim, window
from storybook_catalogues.future_landmarks import deck
from storybook_expansion.ink import A, B, C, Figure, rubble


def vehicle(kind, alternate=False):
    art = Figure(176,119,(.50,.87))
    if kind=="rover":
        for x, y, r in ((50,91,15),(79,96,16),(130,92,15)):
            art.oval(x,y,r,r*.86,"#40454a",width=.96)
            art.path(f'M{x-r+3} {y-4}l9-4m-7 11l9-4m5 2l9-4',width=.79)
            art.oval(x,y,5,5,A,width=.66)
        art.path("M28 85l6-23 19-8 19-27 42-3 29 22 17 4 9 26-17 13-18-14-42 11-36-11Z",A,.94)
        art.path("M52 56l24-31 38-1 28 22-24 12-44 6Z",B,.78)
        art.path("M69 51l14-21 24-1 18 15-12 9-32 4Z",C,.79)
        art.path("M39 71l35-7 59-9 24 9m-32 1l7 12m-80 0l6-9",width=.74)
        if alternate:
            art.path("M72 28l-6-19 4-1 9 19Zm28-2l7-17 5 1-5 15Z",B,.67)
        lamps(art,((147,66),(158,62)),2.55)
    elif kind in ("hover","speeder"):
        if kind=="hover":
            art.path("M15 86l18-37 38-7 27-15 34 14 25 4 12 21-20 18-45 12-53 4Z",A,.99)
            art.path("M34 50l38-8 25-15 35 14 19 13-32 21-51 6-31-9Z",B,.80)
            art.path("M68 61l11-19 20-10 28 13-8 15-25 10Z",C,.87)
            art.path("M20 85l10-19 16 8-2 18-17 4Zm115 0l16-23 13-7v15l-17 13Z",B,.82)
            glow = ((26,87),(47,92),(114,85),(148,75))
            rim(art,((27,84),(53,92),(102,89),(148,77)),C,1.31)
        else:
            art.path("M16 76l64-31 42-18 18-8 19 12-10 16 6 18-28 18-49-6-33 17Z",A,.98)
            art.path("M57 69l25-18 47-14 11 10-9 9-48 17Z",B,.83)
            art.path("M107 49l19-13 14-17 19 12-10 16-19 16Z",C,.81)
            art.path("M35 70l10-26 17-5 5 13-7 14Zm50 7l10-21 12-4 6 10-3 17Z",B,.86)
            glow = ((28,78),(58,81),(113,73),(150,45))
            rim(art,((21,76),(68,72),(109,64),(149,49)),C,1.29)
        if alternate:
            art.path("M95 55l18-12 6 3-11 13-14 8Z",A,.63)
        lamps(art,glow,2.9,steady=True)
    elif kind=="cargo":
        art.path("M20 79l13-27 87-19 27 10 12 25-24 25-93 9Z", B,1.01)
        art.path("M20 79l13-27 87-19 14 12-24 33-69 12Z",A,.91)
        for x,y,w in ((36,74,31),(65,65,30),(96,59,35)):
            prism(art,x,y,w,22,15,A,C,B)
            art.path(f'M{x+7} {y-19}v16m7-10v10m7-11v10',width=.71)
        art.path("M126 65l11-18 14-4 8 25-23 23-18-8Z",A,.89)
        art.path("M130 64l11-14 9-1 5 12-14 10Z", C,.73)
        lamps(art,((24,80),(58,92),(123,84),(151,65)),2.45,steady=True)
    elif kind=="drone":
        art = Figure(156,118,(.5,.55))
        art.path("M19 58l19-19 21 9 17-24 22 14 12 18 29-15 9 18-20 20-22-2-15 23-24-3-11-20-24 1Z", A,.94)
        art.face(((38,39),(59,48),(76,24),(98,38),(110,56),(85,64),(63,61)), B,-.22)
        art.path("M63 62l22-17 17 16-13 21-23-4Z", C,.84)
        for x,y in ((31,58),(79,38),(128,59),(77,88)):
            art.oval(x,y,8,4,B,width=.71)
        lamps(art,((78,65),(128,59),(32,59)),2.6,steady=True)
    else:  # a broad delta shuttle with landing gear and broken upper edges
        art.path("M14 91l27-49 24 10L98 12l23 10 1 28 43 21-14 13-14-2-20 24-13-2-24-12-41 8Z",A,1)
        art.face(((40,43),(65,52),(98,12),(121,22),(122,50),(106,66),(71,67)),B,-.22)
        art.path("M79 60l15-25 8-15 12 7-2 17-9 17-16 6Z",C,.86)
        art.path("M15 91l26-48 8 18-13 23 15 1-12 15Z M121 53l44 18-14 13-13-1-17-16Z",C,.73)
        for x,y in ((47,90),(99,96),(140,86)):
            art.path(f'M{x} {y-8}v14l12 2v-5l-7-2v-12Z',B,.74)
        lamps(art,((31,85),(79,81),(139,75),(147,75)),2.15,steady=True)
    return art


def biosphere(kind, alternate=False):
    art = Figure(149, 117 if kind!="tree" else 166, (.5,.89 if kind!="tree" else .93), .12)
    rng=Random(f"{kind}{alternate}")
    if kind in ("polyps","tree","roots"):
        if kind=="roots":
            layout=((35,101,29),(73,100,35),(106,103,22))
        else:
            layout=((34,96,51),(111,97,65),(77,99,86)) if kind=="polyps" else ((37,144,74),(110,149,115),(72,154,132))
        for x,y,h in layout:
            lean=rng.randrange(-18,19)
            art.path(f'M{x-7} {y}q11 {-h*.42:g} {lean-2} {-h+9}l8 -5'
                     f'q{-lean+13} {h*.57:g} 6 {h-3}l-5 5Z',B,.82)
            for fork in (1,2):
                yy=y-h*(.22+fork*.19)
                dx=-18 if fork==1 else 17
                art.path(f'M{x} {yy:g}q{dx*.8:g} -7 {dx:g} -26l5 -2q{dx*.37:g} 13 {-dx+4} 33Z',A,.66)
            art.path(f'M{x+lean-16} {y-h+11}q-7-12 10-17q29-12 37 8l-9 12-18 3Z',A,.87)
            art.line(f'M{x+lean-9} {y-h+7}q9 -7 26 -6',C,1.08)
            lamps(art,((x+lean-4,y-h+9),(x+lean+11,y-h+8),(x-12,y-h*.43-21)),2,steady=True)
    elif kind=="fan":
        for x,y,h,w in ((36,97,42,31),(74,103,70,49),(117,99,48,34)):
            art.path(f'M{x-7} {y}q-23-18 {-w*.65:g} {-h*.69:g}q{w*.33:g} {-h*.4:g} {w:g} {-h*.24:g}'
                     f'q18 {h*.45:g} {-w*.12:g} {h*.76:g}l-5 4Z',A,.91)
            for i in range(4):
                dx=(i-1.5)*w*.17
                art.line(f'M{x-4} {y-3}q{dx*.4:g} {-h*.55:g} {dx:g} {-h*.88:g}',C,.67,.76)
            lamps(art,((x-3,y-h*.77),(x+9,y-h*.82)),1.8,steady=True)
    else:  # mineral growths scattered on the surface
        for x,y,w,h in ((22,87,29,27),(68,100,29,52),(93,86,36,54),(118,101,22,22)):
            lean=rng.randrange(-11,12)
            tip=(x+lean,y-h)
            art.face(((x-w*.4,y), (x-w*.25,y-h*.59),tip,(x+w*.46,y-11),(x+w*.19,y+3)),A,.12)
            art.face((tip,(x+w*.46,y-11),(x+w*.19,y+3),(x+2,y-12)),B,-.29)
            art.path(f'M{tip[0]} {tip[1]}l4 15-3 17-5 10',width=.74)
            lamps(art,((x+lean+1,y-h+16),),2.1,steady=True)
    return art


def anomaly():
    art=Figure(146,146,(.5,.82),.10)
    for x,y,w,h in ((19,116,30,18),(110,118,26,22),(55,122,32,14)):
        rubble(art,x,y,w,h,stone=B)
    art.path("M26 108l19-19 11-54 19-17 31 12 10 40-9 29-28 22-39 2Z", A,.91,.65)
    for i in range(3):
        path = []
        for j in range(35):
            t=j/34
            angle=tau*(t*1.55+i*.34)
            radius = 42-t*34
            path.append((73+cos(angle)*radius,71+sin(angle)*radius*.87))
        rim(art,path,C,1.55-i*.24,.81)
    lamps(art,((77,64),(59,74),(91,84),(64,88)),2.15,steady=True)
    return art
