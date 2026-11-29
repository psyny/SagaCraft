"""Distinct terrain profiles and natural landmarks drawn as Storybook cutouts."""

from random import Random

from build_storybook_sprites import illustrated
from storybook_expansion.ink import A, B, C, Figure, grass, rubble, waterlines


def mesa():
    art = Figure(163, 105, (.50, .88), .18)
    art.path('M12 85l14-13 13-29 22-4 6-13 35-4 12 7 18-1 5 11 14 40-17 14-86 5Z', A, .94)
    art.path('M39 43L61 39L67 26L102 22L114 29L132 28L137 39L115 46L82 43L65 49Z', C, .83)
    art.face(((115,46), (137,39), (151,79), (134,93), (108,95), (116,75), (103,62)), B, -.24)
    art.path('M28 72q39-6 64-2l24 5 28-9M34 62q37-11 74-3l30-8M53 48l-5 15m29-15l-4 20m14 4l-6 17'
             'M126 52l4 11m11 7l4 9', width=.73)
    rubble(art, 24, 91, 25, 14)
    rubble(art, 123, 92, 17, 12)
    return art


def columns(kind):
    art = Figure(153, 110, (.50, .89), .13)
    layout = {
        "needles": [(19, 91, 26, 57), (102, 88, 32, 71), (56, 95, 27, 84), (80, 99, 29, 52)],
        "karst": [(15, 84, 38, 40), (74, 86, 54, 72), (44, 93, 41, 59), (105, 96, 32, 36)],
        "basalt": [(30, 91, 19, 50), (51, 86, 19, 72), (72, 83, 20, 69), (95, 87, 20, 55),
                   (112, 94, 20, 33), (19, 98, 23, 29), (47, 97, 24, 43), (73, 100, 22, 34)],
        "stalagmites": [(26, 81, 26, 41), (72, 79, 24, 62), (105, 89, 22, 43), (47, 94, 29, 58), (83, 96, 30, 37)],
        "stacks": [(101, 84, 33, 41), (34, 83, 31, 67), (68, 97, 41, 66)],
    }
    for i, (x, y, w, h) in enumerate(layout[kind]):
        top = y-h
        if kind == "basalt":
            art.path(f'M{x} {y}v{-h}l{w*.4:g} -6 {w*.6:g} 3v{h+2}l{-w*.6:g} 6Z', A, .82)
            art.face(((x+w*.4, top+3), (x+w, top-3), (x+w, y-1), (x+w*.4, y+5)), B, -.17)
            art.face(((x,top), (x+w*.40,top-6), (x+w,top-3), (x+w*.40,top+3)), C, .18)
            art.path(f'M{x+w*.4:g} {top+3}v{h}M{x+1} {top+h*.54:g}l{w*.34:g} 3', width=.64)
        elif kind == "stalagmites":
            art.path(f'M{x} {y}q{w*.24:g} {-h*.28:g} {w*.44:g} {-h*.88:g}q3-9 6 0'
                     f'q{w*.17:g} {h*.44:g} {w*.49:g} {h*.87:g}q{-w*.45:g} 7 {-w-6:g} 1Z', A, .81)
            art.wash(f'M{x+w*.51:g} {top+6}q6 26 {w*.5:g} {h-5}q-7 5-13 2Q{x+w*.61:g} {top+20} {x+w*.51:g} {top+6}Z',
                     shaded=True, opacity=.53)
            art.path(f'M{x+4} {y-8}q{w*.45:g} 2 {w*.72:g} 1m{-w*.57:g} -9q7 2 14 0', width=.56)
        else:
            tip_x = x+w*(.43 if i % 2 else .58)
            if kind == "needles":
                cap = f'L{tip_x:g} {top}l{w*.16:g} 11'
            else:
                cap = f'Q{x+w*.22:g} {top-8} {tip_x:g} {top}l{w*.21:g} 3'
            art.path(f'M{x} {y}l{w*.22:g} {-h*.32:g}l-1 {-h*.22:g}{cap}l{w*.10:g} {h*.31:g}'
                     f'l-2 {h*.15:g}L{x+w} {y-3}Q{x+w*.40:g} {y+8} {x} {y}Z', A, 1.01)
            art.face(((tip_x, top), (x+w*.76, top+10), (x+w*.86, y-h*.35), (x+w, y-3),
                      (x+w*.54, y), (x+w*.62, y-h*.49)), B, -.20)
            art.path(f'M{x+w*.46:g} {top+13}l-4 {h*.33:g} 3 {h*.19:g} -6 {h*.20:g}'
                     f'M{x+w*.76:g} {y-h*.39:g}l6 {h*.22:g}', width=.64)
            if kind == "karst":
                grass(art, tip_x-3, top+7, 10, C)
    if kind == "stacks":
        for x, y in [(43, 89), (85, 102), (117, 95)]:
            waterlines(art, x, y, 54, C)
    return art


def arch(sea=False):
    art = Figure(163, 104, (.51, .88), .14 if not sea else .06)
    # The reverse inner contour cuts a genuinely transparent opening.
    art.day.append(f'<path fill="{A}" fill-rule="evenodd" d="M15 89L28 63L28 50L48 27L71 18L93 20L126 31'
                   'L142 56L147 89L127 95L21 96Z M49 97Q55 85 51 71Q52 58 63 50Q81 39 97 52'
                   'Q114 61 113 78L119 99Z"/>')
    art.path('M19 91L29 61V51l20-24 22-9 22 2 33 11 16 25 5 32M50 91Q52 80 51 71'
             'Q52 58 63 50Q81 39 97 52Q114 61 113 78L118 92', width=1.04)
    art.face(((93,20), (126,31), (142,56), (147,89), (128,95), (120,71), (106,43)), B, -.24)
    art.face(((29,51), (49,27), (71,18), (93,20), (80,32), (56,39)), A, .26)
    art.path('M33 58l12-4 10-10M30 77l15-9 4-8M121 45l8 16-2 10 10 14M73 33l12-7 13 5', width=.64, opacity=.79)
    if sea:
        waterlines(art, 42, 95, 62, C)
        waterlines(art, 130, 94, 47, C)
    else:
        grass(art, 27, 94, 13)
        rubble(art, 128, 94, 25, 10)
    return art


def cavern():
    art = Figure(153, 104, (.51, .88), .15)
    art.path('M9 90l13-27 17-10 6-18 27-18 19-3 11 13 19 7 13 26 10 29-35 9-63-1Z', A, 1.14)
    art.face(((91,14), (102,27), (121,34), (134,60), (144,89), (109,98), (108,74), (100,53)), A, -.30)
    art.path('M36 94Q37 66 51 52Q73 30 94 50Q109 63 116 92Q87 105 36 94Z', B, .96)
    art.wash('M45 94Q48 60 72 49Q95 45 106 87Q70 101 45 94Z', shaded=True, opacity=.91)
    art.path('M41 70Q52 52 70 43L66 62L76 51L83 68L90 49L99 66L100 57L108 72'
             'Q96 45 86 43Q67 34 55 47Z', A, .70)
    art.path('M20 78l13-8 3-9M52 37l13-4 12-8M111 39l9 10 3 14m-5 7l6 16', width=.64, opacity=.77)
    rubble(art, 14, 96, 29, 12)
    rubble(art, 118, 93, 21, 9)
    return art


def sea_cave():
    art = Figure(175, 105, (.52, .87), .075)
    art.path('M10 84l15-39 22-9 12-13 28-3 12 6 42-1 20 23 6 33-20 12-24 2-36-7-65 4Z', A, .96)
    art.face(((26,45),(47,36),(59,23),(87,20),(99,26),(141,25),(125,43),(87,49),(54,47)), A, .25)
    art.face(((141,25),(161,48),(167,81),(147,93),(122,95),(128,80),(134,56)), A, -.25)
    art.path('M41 91l8-19 2-20 32-10 26 5 11 17-2 29-25-8-28 3Z', B, .94)
    art.wash('M53 81l8-19 24-12 22 6 7 23-24-6-27 12Z', shaded=True, opacity=.75)
    art.path('M41 91l17-13 32-5 25 9 15 10q-27 10-61 5Z', '#6e9d9b', .46)
    art.line('M15 93q15 3 29-3m11-3q21 5 39-2m6 8q14 3 32 1m11-5q14 1 22-4', C, 1.15)
    art.path('M22 67l15-5 8-10M18 78l21-5M57 32l14-4 17 1M101 37l18-4-4 10M132 50l11 5 4 24m12-18-5 21',
             width=.67, opacity=.84)
    return art


def ridge(saddle=False):
    art = Figure(187, 110, (.5, .89), .19)
    if saddle:
        silhouette = 'M8 89l14-21 14-19L56 16l19 30 13 17q10 11 20 3l13-21 16-20 16 26 27 40q-30 17-63 6-54 7-109-8Z'
        right = ((137,25), (153,51), (180,91), (147,101), (142,75), (126,62))
        left = ((56,16), (75,46), (88,63), (110,87), (95,92), (71,70), (64,56))
    else:
        silhouette = 'M8 90l22-25 14-10 9-18 18-8L89 12l20 30 10 2 8-16 17 15 17 23 19 25-42 12-48-8-50 7Z'
        right = ((127,28), (144,43), (161,66), (180,91), (137,102), (144,78), (130,62))
        left = ((89,12), (109,42), (119,44), (131,72), (138,92), (108,94), (94,63), (90,45))
    art.path(silhouette, A, .94)
    art.face(right, B, -.18)
    art.face(left, B, -.21)
    art.path('M18 87q22-15 36-15m-11 12l14-8 12 4m62-4l-11 12m36-13l14 14', width=.71)
    if saddle:
        art.path('M66 87q28-15 42-12l21 4-21 5-22 13Z', C, 0, .76)
    else:
        art.path('M34 71l12-10 6-14 14-7 7 2-9 12-6 14Z', C, .52)
        art.path('M66 50l11-9 11-23 9 18-5 8-6-10-7 9-6-2Z', C, .62)
    return art


def cold(kind):
    art = Figure(168, 108, (.50, .87), .16)
    if kind == "glacier":
        art.path('M21 38q15-23 46-25q29-4 49 20q11 17 18 20q19 14 18 32'
                 'q-12 15-43 12q-28-2-48-20q-34-8-40-39Z', A, 1)
        art.path('M25 38q30-15 47-11q23 3 31 22q9 22 37 33q-13 7-36 3q-21-1-37-23Q33 58 25 38Z', B, .87)
        art.path('M28 41q18 10 44 4l10 8-11 10m17-27l-8 12m-20 9l7 12 17 2 9 14m14-43l-8 16 17 9-4 9'
                 'm16-16l-5 13 14 7-7 9', width=.82)
        art.path('M25 33q36-18 60-7q30 14 31 33l-10-7Q83 30 68 33Q43 31 25 39Z', C, .62)
    else:
        art.path('M14 63L24 41Q54 25 81 33q26-13 53-12l22 11q-3 17-22 21l-4 24-6-17-11 9-4 15'
                 'l-7-17-14 11-5-13-17 9-6-9-13 11-8-8Z', A, 1.04)
        art.path('M15 62Q28 44 56 44q27-2 42-11q28-11 57-1q-13 5-25 18q-24-3-49 9q-19-6-26 4Z', C, .82)
        art.path('M31 64q20-17 50-5l7 17-6-13-17 12-7-12-20 7ZM98 54l32-4-1 24-5-14-12 6-5 14Z', B, .74)
        art.path('M50 57q13-9 28-8m16-5l18-5m-12 22l6 9-1 8', width=.62)
    return art


def depression(kind):
    art = Figure(160, 98, (.50, .83), .18)
    if kind == "caldera":
        art.path('M10 81l20-16 11-26 19-19 23-6 25 10 10 15 12 15 19 28-18 11-41-1-29 4Z', A, 1.03)
        art.face(((96,20),(108,24),(118,39),(130,54),(149,82),(131,93),(106,90),(110,67),(92,46)), B, -.25)
        art.path('M42 39Q54 16 81 15Q110 15 119 39Q104 56 82 52Q53 52 42 39Z', B, 1.05)
        art.path('M56 42Q72 36 83 37Q102 34 108 41Q93 51 82 49Q64 49 56 42Z', C, .66)
        art.path('M42 42l10 9-8 16-8 6m40-19l-4 14 6 11m29-24l9 16 2 10', width=.75)
    elif kind == "sinkhole":
        art.path('M8 65l13-20 36-13 23-7 38 8 21 11 14 19-20 17-41 9-47-5Z', A, .98)
        art.path('M25 61l8-16 23-11 24-4 31 9 23 13-8 17-29 11-23 0-30-10Z', B, .86)
        art.wash('M38 61l22-13 31-8 34 15-13 13-30 11-23-3Z', shaded=True, opacity=.83)
        art.path('M27 62l16-16 9 1-5 10 10 8-1 9m67-17l-19 10-5 10', width=.82)
        grass(art, 124, 78, 11, C)
    elif kind == "salt":
        art.path('M11 67l11-19 29-13 30-9 20 7 25 2 22 17 1 19-23 11-37 6-40-8Z', C, .76)
        art.path('M21 63l13-15 22-10 19-3 17 9 28-6 17 13 1 16-22 9-33 6-17-8-23 2Z', A, .62)
        art.path('M25 62l26-8 19 4 9-20m-8 20l8 21m6-35l11 12 22 3 15-9m-23 10l5 14m-68-20-5 18', width=.57, opacity=.72)
        art.path('M71 60q22-9 40 0l7 13-34 6Z', B, 0, .59)
    else:
        art.path('M10 65l13-13 14-15 22 3 17-7 18 4 18-8 21 16 14 8 7 15-15 14-25 6-37 3-37-7Z', A, .96)
        art.path('M25 64Q42 50 67 44l35-6q20 5 34 20Q108 82 78 82Q46 77 25 64Z', B, .82)
        art.face(((34,58),(66,46),(102,38),(127,49),(111,53),(94,54),(75,61),(53,65)), A, -.18)
        art.path('M76 75l13-24 7 11 13 9-15 10Z', C, .86)
        art.path('M17 67l25 4-4 9m86-2l10-11 14 1M32 45l17 4m56-10l10-6', width=.71)
    return art


def stones(scree=False):
    art = Figure(132, 86, (.50, .89), .20)
    rng = Random(150 if scree else 104)
    if scree:
        art.path('M13 66L53 33L81 26L96 39L116 75L86 82L52 77Z', A, 0, .51)
        for i in range(16):
            x = 22+(i%6)*13+rng.randint(-5,6)
            y = 51+(i//6)*13+rng.randint(-8,7)
            rubble(art, x, y, rng.randint(7,18), rng.randint(4,10), stone=B if i%4==1 else A)
    else:
        for x, y, w, h in ((19, 53, 42, 30), (73, 55, 32, 23), (47, 74, 49, 35), (11, 73, 27, 12), (99, 76, 21, 18)):
            rubble(art, x, y, w, h, stone=B if x==73 else A)
        grass(art, 43, 77, 10)
        grass(art, 105, 75, 10)
    return art


def oasis():
    art = Figure(177, 120, (.51, .85), .14)
    art.path('M19 83Q26 65 53 62Q73 51 101 57Q131 56 153 70Q165 83 145 96Q123 107 90 100'
             'Q67 111 37 99Q21 96 19 83Z', A, .8)
    art.path('M28 81Q44 68 66 68Q80 61 106 65Q133 62 146 77Q158 85 139 92Q116 101 88 93'
             'Q53 107 34 93Q24 90 28 81Z', B, .83)
    art.line('M33 87q23 8 39 6m29-1q24 5 41-9M52 78l11-4m18 8l19-3', '#b5d5bc', 1)
    for x, y, scale in [(41, 83, .79), (124, 68, .51), (69, 70, .68)]:
        art.mount(illustrated('palm-1' if x%2 else 'palm-2'), x, y, scale, (C, '#536746', '#90613c'))
    rubble(art, 127, 94, 17, 8, stone=A)
    return art


def ledge():
    art = Figure(167, 101, (.50, .88), .13)
    art.path('M7 42l27-15 34 5 19-8 18 5 43-7 12 12-32 18-26 2-21 12-33-4Z', A, .9)
    art.path('M7 42l41 20 33 4 21-12 26-2 32-18-6 36-29 14-27 1-15 15-27-9-10-13L14 64Z', B, .82)
    art.face(((7,42),(48,62),(56,91),(24,75),(14,65)), A, -.18)
    art.path('M37 61l13 15 19 5 15 9 16-17 18 0 28-10M100 55l-5 14m38-20l-4 18', width=.73)
    waterlines(art, 85, 92, 155, C)
    return art


ART = {
    "mesa": mesa, "stone-needles": lambda: columns("needles"), "karst-towers": lambda: columns("karst"),
    "basalt-columns": lambda: columns("basalt"), "stalagmites": lambda: columns("stalagmites"),
    "sea-stacks": lambda: columns("stacks"), "stone-arch": arch, "sea-arch": lambda: arch(True),
    "cavern-mouth": cavern, "sea-cave": sea_cave, "serrated-ridge": ridge,
    "mountain-saddle": lambda: ridge(True), "glacier": lambda: cold("glacier"),
    "snow-cornice": lambda: cold("cornice"), "caldera": lambda: depression("caldera"),
    "sinkhole": lambda: depression("sinkhole"), "impact-crater": lambda: depression("crater"),
    "salt-pan": lambda: depression("salt"), "boulder-field": stones, "scree": lambda: stones(True),
    "oasis": oasis, "cavern-ledge": ledge,
}
