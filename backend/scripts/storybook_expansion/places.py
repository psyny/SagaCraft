"""Built landmarks, ports, and ruined sites."""

from math import cos, sin, pi

from build_storybook_sprites import archway, curtain_wall, glazed_window, ink_courses, round_tower, town_building
from build_lowpoly_sprites import block, gable, masonry
from storybook_expansion.ink import A, B, C, INK, Figure, grass, rubble, waterlines
from storybook_expansion.woodland import orchard_tree


def cabin(art, x, y, width, height):
    town_building(art, x, y, width, height, timber=True)


def platform(art, x, y, w, legs=20):
    for dx, back in ((5,0), (w-8,0), (17,-10), (w+6,-10)):
        art.path(f'M{x+dx} {y+back}l4-1v{legs}l-4 1Z', C, .86)
    art.path(f'M{x} {y}l12-12h{w}l-12 12Z', A, .87)
    art.path(f'M{x} {y}h{w}l12-12v4l-12 12h{-w}Z', C, .78)
    for j in range(1, 5):
        sx = x+w*j/5
        art.path(f'M{sx:g} {y}l12 -12', width=.58, opacity=.74)


def stilt_village():
    art = Figure(178, 120, (.51, .88))
    platform(art, 63, 69, 91, 18)
    cabin(art, 76, 66, 27, 27)
    cabin(art, 115, 64, 29, 32)
    art.path('M47 89l46-21 23 4-44 24Z', C, .89)
    for x in (54, 64, 74, 84, 94):
        art.path(f'M{x} {88-(x-54)*.43:g}l18 5', width=.53)
    platform(art, 23, 90, 64, 18)
    cabin(art, 29, 85, 32, 34)
    waterlines(art, 89, 109, 155, '#c7ddd0')
    return art


def cliffside_town():
    art = Figure(179, 143, (.51, .9), .10)
    for x, y, w, h in ((76, 83, 73, 35), (42, 107, 93, 37), (13, 128, 118, 31)):
        art.path(f'M{x} {y-6}l23 {-h} {w-7} 3 14 11-1 {h-9}l{-w+1} 16Z', A, .91)
        art.face(((x+w+30,y-h+8),(x+w+29,y-1),(x+30,y+15),(x+52,y-3),(x+72,y-5)), A, -.23)
        art.path(f'M{x+13} {y-6}l24 6 17-9m12-3l20-5 9 2m8-11l13-6', width=.62)
    for x, y, w, h in ((107,65,28,31), (67,86,27,29), (104,93,24,26), (32,104,31,30), (73,119,29,32)):
        cabin(art, x, y, w, h)
    art.path('M129 117l-16 6M132 112l-15 5m19-10l-15 5m19-11l-14 6m17-11l-14 5m17-10l-14 5', width=.91)
    return art


def cut_stone():
    art = Figure(175, 128, (.51, .90), .14)
    art.path('M8 105l12-18 15-14-1-24 24-18 17-16 26 4 19 14 22 8 16 34 10 23-27 19-62 3-44-6Z', A, 1.07)
    art.face(((101,19),(120,33),(142,41),(158,75),(168,98),(141,117),(132,90),(116,59)), B, -.21)
    art.path('M37 108l6-46 30-18 33 1 25 17 9 50-31-3-39 6Z', A, .94)
    for x in (45, 112):
        block(art, x, 111, 13, 48, 8, C, .06)
        masonry(art, x+1, 109, 12, 46, C)
        glazed_window(art, x+4, 72, 4, 9)
    archway(art, 86, 113, 33, 50, grille=True)
    art.path('M49 61l31-19 24 3 24 16-26-4-20-5Z', C, .82)
    art.path('M30 70l11-9m-9 20l9-5M53 44l16-10 10-2m33 2l9 10 14 4m8 19l9 10 2 13', width=.66)
    return art


def rock_shrine():
    art = Figure(166, 135, (.49, .91), .13)
    art.path('M19 114l16-27 8-24 12-17 3-22 36-13 12 11 9 25 22 16 20 50-31 11-65 2Z', A, .95)
    art.face(((94,11),(106,22),(115,47),(137,63),(157,113),(126,124),(119,91),(114,76),(103,55)), B, -.25)
    art.path('M54 82l2-27 15-15 26-4 18 16 2 33-27 8-35-4Z', B, .76)
    art.path('M46 94l17-9 46-2 17 9-13 8-54 3ZM44 105l17-7 52-3 13 5-11 12-58 4Z', C, .69)
    for x in (57, 103):
        block(art, x, 90, 8, 37, 5, A)
        art.path(f'M{x-2} 55h13l-2-4h-9ZM{x-2} 90h13l2 4h-17Z', C, .63)
        art.path(f'M{x+3} 59v27', width=.62, opacity=.72)
    art.path('M51 52l17-12 16-10 15 7 18 13-19-2-20 2-27 5Z', C, .78)
    art.path('M74 83v-7l4-7 2-10 5-4 6 4 1 10 5 7v7Z', C, .68)
    art.path('M79 75l-2 5m8-10l-1 12m11-10l8-2m-63 8l7-10m77 13l9 17', width=.67)
    grass(art, 31, 111, 14)
    rubble(art, 133, 117, 22, 10)
    return art


def tree_platforms():
    art = Figure(185, 161, (.5, .91), .075)
    for x, y, scale in ((40,140,1.03), (134,139,.87), (90,151,.96)):
        art.mount(orchard_tree(), x,y,scale, ('#759252','#435d42','#97623c'))
        art.path(f'M{x-6} {y}q5-24 1-56l8-4q2 36 4 60Z', C, .79)
    for x,y, w in ((13,84,52),(108,86,55),(61,65,62)):
        platform(art, x,y,w,14)
        cabin(art, x+12,y-5,w-23,23)
    for x, y, dx, dy in ((56,81,19,-15),(112,63,23,19)):
        art.path(f'M{x} {y}q{dx*.32:g} 4 {dx} {dy}m{-dx} 5q{dx*.34:g} 5 {dx} {dy}', width=.84)
        for i in range(1,4):
            art.path(f'M{x+dx*i/4:g} {y+dy*i/4+2:g}v4', width=.71)
    return art


def nomad():
    art = Figure(161, 105, (.50, .89))
    for x,y,w,h in ((91,70,29,32),(31,78,38,39),(69,88,49,59),(113,94,35,37)):
        art.path(f'M{x-w/2:g} {y}Q{x-6} {y-h*.65:g} {x} {y-h}Q{x+7} {y-h*.56:g} {x+w/2:g} {y}'
                 f'Q{x} {y+10} {x-w/2:g} {y}Z', A if h>40 else B, 1)
        art.path(f'M{x} {y-h+3}q6 {h*.64-3:g} {w*.28:g} {h-4}l-10 2Q{x+4} {y-17} {x} {y-h+3}Z', C, .67)
        art.path(f'M{x-7} {y+4}q8 -7 9 -20q3 15 10 18Z', INK, .69)
        art.path(f'M{x-w/2:g} {y}l-9 4m{w+9} -4l7 3', width=.57)
    return art


def watermill():
    art = Figure(140, 112, (.5, .85))
    cabin(art, 31, 91, 57, 41)
    block(art, 16, 91, 23, 24, 8, A)
    art.path('M16 73l27-9 3 12-31 7Z', B)
    art.path('M93 91l18-19 11 2-15 21-37 3 3-6Z', C, .81)
    waterlines(art, 100, 100, 66, '#b9d8cf')
    return art


def mill_wheel():
    art = Figure(70, 70, (.5,.5))
    art.oval(35,35,28,29, 'none', width=4.1)
    art.oval(35,35,25,26, 'none', width=1)
    for i in range(12):
        t = 2*pi*i/12
        x,y = 35+28*cos(t),35+29*sin(t)
        art.line(f'M35 35L{x:.2f} {y:.2f}', C, 2.88)
        art.path(f'M{x:.2f} {y:.2f}l{5*cos(t+.5):.2f} {5*sin(t+.5):.2f}', width=1.3)
    art.oval(35,35,5,5,C,width=1.05)
    return art


def roadside(kind):
    art = Figure(159, 113, (.50, .89))
    if kind == "inn":
        cabin(art, 62, 97, 53, 45)
        gable(art, 19, 96, 42, 24, 8, roof=B)
        archway(art, 38, 96, 15, 15)
        art.path('M128 97V56h18v3h-14v11m4-6h11v13h-11Z', C, 1)
        art.path('M137 72h7m-4-3v5', width=.7)
    elif kind == "caravanserai":
        curtain_wall(art, 24, 69, 97, 29)
        for x,y in ((32,70),(102,68),(124,84)):
            gable(art,x,y,22,19,8)
        curtain_wall(art, 14, 99, 113, 23)
        block(art, 52, 100, 46, 39, 10, A)
        archway(art, 76, 101, 25, 28)
        art.path('M59 68l18-18 17 14-19-4Z', C, .81)
    elif kind == "market":
        for x,y, w in ((76,62,48),(25,78,44),(89,93,44),(31,97,39)):
            art.path(f'M{x} {y}v-23m{w} 23v-20m{-w+2} 15q{w*.45} 5 {w-4} -1', width=1.3)
            art.path(f'M{x-5} {y-17}l14-15 {w-4} -2 6 13q{-w*.6} 12 {-w-16} 4Z', B, .84)
            for offset in (4, 17, 30):
                art.path(f'M{x+offset-3} {y-17}l13-15 6-.5-12 15Z', C, .42)
            art.oval(x+w*.5, y-5, 6, 3, '#9d733e', width=.45)
    elif kind == "shrine":
        block(art, 45, 100, 66, 7, 11, A)
        block(art, 52, 92, 50, 43, 12, A)
        archway(art, 77, 91, 22, 27)
        art.path('M43 54l31-27 40 20-6 8-32-15-31 22Z', B, .95)
        art.path('M74 28v-9m-4 5h8', width=1.2)
        art.oval(76, 61, 2.6, 3.5, C, width=.66)
    else:
        art.oval(80,84,30,13,A,width=.86)
        art.path('M51 82q32 16 58-1v11q-28 16-56 2Z', A, 1)
        art.oval(80,82,22,8,B,width=.94)
        art.path('M53 80V42l5-1v41m44 0V42l6-1v41M47 43l30-18 36 14-11 9-52 5Z', C, .98)
        art.path('M77 49v23l-5 3 1 10 12-1 2-11-9-2', '#a77d4b', .73)
    return art


def port(kind):
    art = Figure(190, 122, (.53, .88))
    if kind == "jetty":
        platform(art, 35, 70, 118, 23)
        platform(art, 89, 97, 32, 15)
        art.path('M86 93l29-17 21 4-15 17Z', A, .92)
        art.path('M34 44v26m27-25v20m83-22v24m-109-20q12 9 25 1m83-1q15 8 21-3', width=1.2)
    elif kind == "ferry":
        platform(art, 48, 88, 86, 24)
        cabin(art, 67, 77, 34, 26)
        art.path('M45 103l16-21 46 2-18 21Z', C, .97)
        art.path('M46 90v-39q7-3 14 1l-2 12q-7-2-12 0M99 107V77', width=1.26)
    elif kind == "breakwater":
        art.path('M26 102l-14-9 12-26 1-19 29-23 23-5 42 5 41 21 8 26-11 18-20 5'
                 'l-8-16 15-13-9-12-21-10-30-3-29 11-5 22 5 12Z', A, 1)
        art.path('M15 91l11 12 29-17-5 17-26 13-12-13m128-9l26-13v10l-22 15-8-1Z', B, .76)
        art.path('M31 57l18 10m-17-20l16 8m14-22l6 16m13-21l2 12m23-10l-5 15m21-7l-6 10m17-2l-9 11', width=.81)
        round_tower(art, 145, 83, 16, 30, roof=C)
        round_tower(art, 26, 106, 16, 28, roof=C)
    else:  # timber ribs on an open slipway
        platform(art, 37, 88, 108, 15)
        art.path('M24 89Q77 100 157 65q-13 24-30 28-47 22-84 8Z', C, .97)
        for x,y,h in ((44,96,39),(61,99,48),(78,97,52),(95,91,50),(111,86,42),(131,77,35)):
            art.path(f'M{x} {y}q-12-9 {-13} {-h}l4-3q0 {h-6} 12 {h-2}q9-9 17 -29l3 2'
                     f'q-5 22-23 32Z', A, .85)
        art.path('M27 87l-1-33 41 8 2 36m72-22l3-36 22 5-6 35M25 71l37 10m80-19l19 4', width=1.3)
    waterlines(art, 91, 114, 155, '#ceded2')
    return art


def log_dam():
    art = Figure(146, 84, (.49, .81), .07)
    for x,y, dx in ((15,66,53),(51,73,53),(73,69,55),(30,62,79),(55,62,52),(10,73,62)):
        art.path(f'M{x} {y}l{dx} -23q8-2 10 3l{-dx} 25q-9 4-10-5Z', A, .9)
        art.oval(x+4,y+1,4,4,B,width=.76)
        art.path(f'M{x+7} {y-2}l{dx-5} -21', width=.67, opacity=.74)
    art.path('M43 62l-7-23 8-4 9 23M87 60l7-21 8 1-3 16', C, .78)
    waterlines(art, 76, 76, 132, '#b7d4c6')
    return art


def cliff_lift():
    art = Figure(144, 145, (.5,.91), .09)
    art.path('M10 124l15-45 13-14 29-2 18 30 6 37-56 8Z', A, .96)
    art.face(((38,65),(67,63),(85,93),(91,130),(66,137),(63,105)), A, -.28)
    platform(art, 27, 70, 56, 13)
    gable(art, 33, 65, 26, 22, 10, B)
    art.path('M84 72V28l8-2v48m-52-3V33l7-4v42M38 32l54-8 0 7-54 9Z', C, 1.05)
    art.oval(88,31,4,4,B,width=.72)
    art.path('M86 33L116 57v46m-21-52q10 7 14 12v37', width=1.05)
    art.path('M98 118v-18l17-11 15 8v20l-18 9Z', C, .98)
    art.path('M101 101l12 7 14-10m-14 10v14m-9-18v14m16-13v14', width=.70)
    return art


def sanctuary(kind):
    art = Figure(175, 126, (.5, .90))
    if kind == "step":
        for x,y,w,d in ((15,113,126,30),(30,102,99,28),(43,91,72,21),(53,80,50,18)):
            block(art, x,y,w,11,d,A)
            ink_courses(art,x,y,w,8)
        block(art, 67,72,37,28,15,A)
        archway(art,85,72,13,16)
        art.path('M65 48l10-12 28-2 18 8-13 12-43 2Z', B, .96)
        art.path('M69 110l7-37 18 0 7 38Z', C, .77)
        art.path('M73 104h25m-24-6h23m-22-6h21m-20-6h19m-18-6h17', width=.64)
    elif kind == "cloister":
        cabin(art, 76,77,43,38)
        round_tower(art, 119,80,23,43,roof=C)
        for x,y, w in ((28,87,106),(14,107,105)):
            block(art,x,y,w,16,17,A)
            for offset in (7,23,39,55,71,87):
                art.opening(x+offset,y-11,8,10,'#63513f',lit=True,arch=True)
            art.path(f'M{x-2} {y-15}l16-14h{w+4}l-17 17Z', B, .91)
        art.oval(88,91,10,4,'#6e9d9b',width=.64)
    else:
        art.path('M16 80l20-23 88-7 30 17-11 19m-127-6l1 18 40 15m86-27l-4 20-45 10',
                 A, .86, .88)
        for x,y,scale in ((45,78,.55),(122,80,.54),(65,98,.43),(108,101,.48)):
            art.mount(orchard_tree(), x,y,scale, (B,'#526744','#8b6444'))
        art.oval(85,89,22,10,A,width=.81)
        art.oval(85,87,16,6,C,width=.66)
        art.path('M85 86v-12m0 0q-8 1-8 8m8-8q10 3 9 8', width=.87)
    return art


def barrow():
    art=Figure(144,100,(.5,.88),.17)
    art.path('M12 86q12-12 21-30q14-24 41-25q30-1 39 25q12 14 21 30'
             'q-42 16-74 9Q32 100 12 86Z', C, .89)
    art.path('M40 89l5-23 18-9 23-3 19 12 6 23-22 6-34-2Z', A, .94)
    archway(art,76,92,25,24)
    rubble(art,39,93,18,10)
    rubble(art,99,93,20,11)
    for x,y in ((28,82),(49,56),(105,60),(118,84)):
        grass(art,x,y,12,C)
    return art


def ruins(kind):
    art=Figure(164,122,(.50,.91),.11)
    if kind == "abbey":
        art.path('M15 101l4-70 14 5 9-8 10 5 2 24 11-4 2 49-20 9Z', A, 1)
        art.face(((52,33),(65,40),(67,102),(48,113),(47,83)), B, -.22)
        art.opening(29,57,15,24,lit=False,arch=True)
        masonry(art,20,101,36,56)
        for x,y,h in ((69,107,32),(109,109,57),(138,110,39)):
            block(art,x,y,12,h,6,A)
            ink_courses(art,x,y,12,h)
        art.path('M104 78q15-31 31-15l11 6-5 13-13-8q-10 0-14 13Z',A,.90)
    elif kind == "bridge":
        art.path('M12 99l4-45 11-7 38 2 11 6-7 8 3 9-13 9-5 10q-2-15 2-20'
                 'Q35 72 31 98l-7 5Z', A, .99)
        art.path('M115 96q-3-15-19-20l5-8-3-9 11-5 7-9 26-1 6 51-16 7Z', A, .99)
        art.face(((16,54),(33,38),(73,42),(84,49),(76,55),(65,49),(27,47)), C, .21)
        art.face(((109,54),(115,43),(127,33),(151,34),(142,44),(116,45)), C, .17)
        art.face(((142,44),(151,34),(159,84),(148,95)), B, -.19)
        art.path('M30 95Q34 72 56 71l7-10M96 76q17 5 19 20M16 64l18 1 15-7 19 2'
                 'M16 79l14 1m-16 10l15 1M103 65l13 1 8-6 18 1m-24 17l23-2m-20 11l19-2',
                 width=.69)
        for x,y,w,h in ((56,99,14,11),(75,107,20,10),(101,101,10,7)):
            rubble(art,x,y,w,h)
        waterlines(art,84,107,148,C)
    elif kind == "temple":
        for x,y,h in ((35,91,52),(56,89,57),(92,102,45),(119,103,26)):
            block(art,x,y,12,h,7,A)
            art.path(f'M{x+5} {y-4}v{-h+7}m3 0v{h-7}', width=.61)
        art.path('M29 45l34-22 38 15-6 9-27-14-35 21Z',B,.94)
        art.path('M66 53l30-15 15 8-4 9-27 9Z',A,.87)
        waterlines(art,85,105,141,C)
    elif kind == "gate":
        for x,y,w in ((13,94,121),(28,109,112)):
            art.path(f'M{x} {y}q{w*.35:g} -31 {w} -6q{-w*.43:g} 26 {-w} 6Z', C, .68)
        art.path('M48 95l3-30 21-17 26-6 22 11 9 35-16 8-13-22-15-5-17 9-8 18Z', A, 1)
        art.path('M73 55l5 10-6 9m29-26l-2 15 10 5m-59 21q40-8 65 2', width=.78)
    else:
        # A fallen carved face and disjoint stone fingers frame the broken monument.
        art.path('M13 89l13-29 22-17 20 1 5 11 20 6 9 28-16 23-44 3Z', A, 1)
        art.face(((73,55),(93,61),(102,89),(86,112),(47,113),(65,99)), B, -.21)
        art.path('M25 69l13-6 13 2m7-4l14-1 14 4M53 64l2 13-9 4 19 2m-22 11q12 4 23 0', width=.87)
        art.path('M104 102l-3-20 5-15 9 0 5 21 1-30 7-7 8 4 2 25 4-17 9 1 3 24-21 19Z', A, 1)
        art.path('M108 83l9 1m6-18l11 2m-12 13l13 1m8-4l10 2', width=.7)
    if kind not in ("bridge","temple"):
        for x,y,w,h in ((12,111,24,10),(78,114,19,8),(131,114,21,13)):
            rubble(art,x,y,w,h)
    return art


ART = {
    "stilt-village": stilt_village, "cliffside-town": cliffside_town, "rock-stronghold": cut_stone,
    "treetop-settlement": tree_platforms, "nomad-camp": nomad, "watermill": watermill, "mill-wheel": mill_wheel,
    "roadside-inn": lambda: roadside("inn"), "caravanserai": lambda: roadside("caravanserai"),
    "market-square": lambda: roadside("market"), "road-shrine": lambda: roadside("shrine"), "pilgrim-well": lambda: roadside("well"),
    "jetty": lambda: port("jetty"), "ferry-landing": lambda: port("ferry"), "breakwater": lambda: port("breakwater"),
    "shipyard": lambda: port("shipyard"), "log-dam": log_dam, "cliff-lift": cliff_lift,
    "stepped-temple": lambda: sanctuary("step"), "cloister": lambda: sanctuary("cloister"),
    "rock-shrine": rock_shrine, "sacred-garden": lambda: sanctuary("garden"),
    "burial-barrow": barrow, "ruined-abbey": lambda: ruins("abbey"), "collapsed-bridge": lambda: ruins("bridge"),
    "sunken-temple": lambda: ruins("temple"), "buried-gate": lambda: ruins("gate"), "fallen-colossus": lambda: ruins("colossus"),
}
