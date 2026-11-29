"""Sailing marks, creatures, and the small forms drawn at the waterline."""

from math import cos, sin, tau

from storybook_expansion.ink import A, B, C, INK, Figure, grass, rubble, waterlines

FOAM = "#d8e9dc"


def vessel(kind):
    art = Figure(178, 123, (.50, .82))
    hulls = {
        "skiff": ("M27 81Q63 90 132 76L121 96Q68 110 42 98Z", "M34 82Q76 72 128 77Q92 91 43 92Z"),
        "barge": ("M16 81L36 70L141 74L159 83L144 99Q79 106 28 99Z", "M23 82L37 75L139 78L152 84L140 91L34 91Z"),
        "longship": ("M18 63Q10 53 13 42Q27 53 29 77Q79 91 146 69L149 55Q153 49 166 52"
                     "L161 57L156 57Q161 72 149 87Q104 109 51 103Q26 100 18 63Z",
                     "M27 75Q96 79 151 67L148 77Q94 95 38 87Z"),
        "cog": ("M21 70L21 56L37 57L48 76Q101 88 155 72L147 92Q99 111 44 108Q26 101 21 70Z",
                "M23 70L41 66L53 78Q91 85 147 74L139 85Q81 99 30 82Z"),
        "tall-ship": ("M12 71L23 63L35 68L42 81Q92 95 156 74L169 69L151 93Q119 115 40 109Q20 105 12 71Z",
                      "M23 72L38 74Q93 87 155 73L151 85Q91 103 30 91Z"),
    }
    hull, deck = hulls[kind]
    art.path(hull, A, 1.3)
    art.wash(hull, shaded=True, opacity=.25)
    art.path(deck, '#b38c60', .96)
    art.path('M41 99q47 10 95-9m-91 13q15 3 36 1', width=.65, opacity=.74)
    if kind == "barge":
        for x, label in [(41, C), (61, C), (85, A), (107, C)]:
            art.path(f'M{x} 86v-13l17-4v14Z', label)
            art.path(f'M{x} 73l7 3 10-6M{x+7} 76v9', width=.71)
        art.path('M132 88l15-28 4 1-15 30', B)
        art.path('M27 86h112', width=.61, opacity=.69)
    else:
        sails = {
            "skiff": [(71, 28, 'M72 28Q94 38 111 75Q88 68 68 76Z', 'M74 36Q88 54 101 71L90 70Z')],
            "longship": [(78, 19, 'M51 30Q79 36 110 26Q104 48 117 65Q81 77 48 67Q52 54 51 30Z',
                          'M89 34Q95 53 87 70L97 69Q104 58 100 31Z')],
            "cog": [(79, 15, 'M48 29Q87 36 122 25Q116 43 127 64Q85 79 45 67Q52 47 48 29Z',
                     'M98 34Q104 49 94 70L110 66Q117 49 110 28Z')],
            "tall-ship": [(51, 23, 'M28 35Q51 40 75 30Q69 49 80 62Q55 72 26 65Q33 51 28 35Z',
                           'M55 39q10 11 3 29l12-3-4-30Z'),
                          (88, 10, 'M61 20Q88 25 113 17Q106 32 118 44Q92 53 60 48Q65 38 61 20Z'
                           'M59 48Q89 54 119 44Q114 59 123 70Q92 82 57 74Z',
                           'M97 23q9 9 5 26l11-3-7-25ZM100 51q6 10 3 26l15-5-7-24Z'),
                          (132, 23, 'M117 37Q135 40 151 31Q148 49 157 60Q135 69 113 66Z',
                           'M137 37q8 13 5 29l11-5-6-22Z')],
        }
        for x, top, sail, shade in sails[kind]:
            art.line(f'M{x} {top-4}L{x-4} 88', INK, 1.62)
            art.path(f'M{x} {top-4}q8-4 13 1l-4 3 6 2q-9 4-15-2Z', C, .71)
            art.path(sail, B, 1.04)
            art.wash(shade, shaded=True, opacity=.42)
            art.path(f'M{x-10} {top+16}q-3 16-8 26m15-22q0 12-6 22', width=.58, opacity=.73)
            art.path(f'M{x} {top+4}L{x-22} 80m21-76L{x+24} 76', width=.48, opacity=.76)
        if kind == "longship":
            for i in range(8):
                x = 43+i*12
                art.oval(x, 92-i*.35, 4.4, 4.6, C if i%2 else B, width=.78)
                art.path(f'M{x-2} {94-i*.35:g}l-8 13', width=.93)
        elif kind in ("cog", "tall-ship"):
            for x in (46, 62, 78, 95, 112):
                art.oval(x, 99-(x-46)*.044, 1.8, 1.9, INK, width=.35)
    waterlines(art, 89, 108 if kind in ("cog", "tall-ship") else 103, 142, FOAM)
    return art


def whale():
    art = Figure(173, 99, (.50, .83))
    art.path('M12 79Q9 65 26 53Q48 39 76 50q14 0 25-5l-5 9q16 19 36 20'
             'q8-17-2-31q12-4 23 9q9-9 17-6q0 16-20 31q-13 13-37 3Q67 70 37 83Q20 87 12 79Z', A, 1.25)
    art.path('M18 76Q42 70 69 69q24 2 42 10q-5 8-16 8q-14-8-23-7Q34 95 18 76Z', B, .82)
    art.wash('M15 70Q58 39 94 55Q74 52 42 64Q32 65 15 70Z', opacity=.40)
    art.path('M20 72q10 3 19 0M28 78q8 1 17-2M136 72q10-9 17-19', width=.73)
    art.oval(34, 66, 1.8, 2.05, INK, width=.45)
    waterlines(art, 85, 86, 156)
    return art


def sea_dragon():
    art = Figure(179, 115, (.50, .79))
    for x, y, rise, span in ((103, 85, 26, 42), (57, 83, 38, 49)):
        art.path(f'M{x} {y}q12 {-rise-9} {span} -6l-11 5q-13 {-rise+12} -21 7Z', A, 1.01)
        art.path(f'M{x+8} {y-14}l-5-8 9 4 5-12 4 9 9-7 2 9', C, .74)
        art.path(f'M{x+9} {y-6}q10 {-rise+10} {span-17} -6', width=.61, opacity=.74)
    art.path('M133 85q13-15 21-14q9-2 15-17q5 9-2 21q-9 13-22 16Z', A, .91)
    art.path('M19 88Q39 73 30 60Q20 51 11 54L5 47L13 39L23 36L31 22L34 34'
             'L44 22L43 39Q59 54 48 72L39 89Z', A, 1.19)
    art.path('M27 37L24 23L19 17L29 20L35 32m5 8l12-9-4 12', C, .82)
    art.path('M15 55q13-3 17 5q6 11-7 22l7 3q21-14 9-30l-9-8Z', B, .82)
    art.oval(29, 43, 2.6, 1.9, '#edbf62', width=.76)
    art.oval(29, 43, .72, 1.45, INK, width=.5)
    art.path('M7 47q12 2 17 0m4 19l9-3m-10 11l8-3', width=.71)
    for x in (30, 82, 131, 159):
        waterlines(art, x, 91 if x < 140 else 87, 40, FOAM)
    return art


def kraken():
    art = Figure(170, 114, (.50, .82))
    art.path('M52 83Q49 65 70 57Q93 47 114 61Q128 72 122 84Q104 98 52 83Z', A, 1.20)
    arms = (
        'M61 87Q32 87 24 69Q9 43 31 34Q41 33 41 43Q30 42 32 54Q35 70 68 79Z',
        'M79 78Q59 62 66 40Q70 23 82 21Q94 15 95 28Q80 26 78 38Q70 52 95 73Z',
        'M96 75Q112 64 112 43Q111 29 121 27Q132 25 132 40Q123 35 123 45Q130 67 111 86Z',
        'M118 84Q142 84 143 64Q143 53 151 49Q160 43 166 56Q156 52 157 62Q166 83 139 94Z',
    )
    for i, d in enumerate(arms):
        art.path(d, A if i%2 else B, 1.05)
        art.wash(d, shaded=True, opacity=.19)
    for x, y, r in ((24, 52, 1.5), (28, 58, 2), (32, 65, 2.7), (73, 42, 1.7),
                    (74, 49, 2.2), (78, 57, 2.8), (152, 62, 1.7), (151, 69, 2.2), (147, 75, 2.6)):
        art.oval(x, y, r, r*.72, C, width=.65)
    art.oval(69, 73, 3, 2, INK, width=.61)
    art.oval(103, 71, 2.8, 2, INK, width=.61)
    waterlines(art, 85, 93, 154, FOAM)
    return art


def turtle():
    art = Figure(161, 104, (.53, .81))
    art.path('M51 67Q37 70 21 65Q6 62 7 51Q12 40 29 44Q41 47 50 55'
             'M83 71Q58 73 37 91Q50 94 66 86L80 80M100 81Q119 95 129 96Q138 87 111 73'
             'M133 58Q146 54 157 60L139 70', B, 1.03)
    art.oval(18, 50, 2.2, 1.9, INK)
    art.path('M35 71Q34 48 61 36Q89 22 115 37Q139 49 143 70Q117 92 65 85Q44 82 35 71Z', A, 1.2)
    art.path('M37 72Q63 81 88 78Q116 77 141 67L143 71Q113 92 65 86Q43 83 37 72Z', B, .88)
    art.path('M49 61l12-17 22-5 15 7 14-6 18 12-1 13-20 7-16-8-17 10-19-9Z', C, .85)
    art.path('M83 39l-2 16 12 9M98 46l7 12 4 14M81 55l-20 9m45-7l24-5M60 44l-6-4', width=.67)
    art.wash('M37 68Q43 47 64 39Q84 28 109 35Q81 37 64 56Q54 67 37 68Z', opacity=.44)
    waterlines(art, 80, 88, 148, FOAM)
    return art


def dolphins():
    art = Figure(148, 99, (.5, .80))
    for x, y, scale in ((108, 52, .53), (24, 70, .70), (67, 77, .9)):
        creature = Figure(71, 56, (.65, .85))
        creature.path('M4 29Q10 15 23 14q5-9 15-10l-4 12q20 5 21 26l9-7 5 5-12 11'
                      'q-8-5-11-15q-10-11-27-9l-9 6Z', A, 1.0)
        creature.path('M21 24q15-2 24 10l-11 6 4-9z', B, .8)
        creature.oval(18, 19, 1.2, 1.1, INK, width=.5)
        art.mount(creature, x, y, scale)
        waterlines(art, x+6, y+4, 39, FOAM)
    return art


def wreck():
    art = Figure(155, 104, (.50, .82))
    art.path('M12 70Q44 75 75 67L82 73L89 68Q118 74 143 54L133 85Q114 99 53 96Q30 90 12 70Z', A, 1.08)
    art.path('M22 72L55 65L86 71L111 70L139 59L128 78Q92 97 41 84Z', B, .86)
    art.path('M65 84L49 20L52 17L56 22L58 19L73 84ZM104 79L114 46L117 43L121 49L110 82Z', A, .96)
    art.path('M41 38L80 26L79 51L70 47L66 57L53 50L45 55Z', C, .95)
    art.path('M54 29l24 33-16 5M47 81l10 10m12-9l10 10m19-13l13 9', width=.66, opacity=.77)
    waterlines(art, 79, 96, 143, FOAM)
    return art


def reef(kelp=False):
    art = Figure(145, 103, (.52, .88), .12)
    if kelp:
        for x, y, stretch in ((25, 86, 35), (116, 88, 39), (49, 91, 53), (82, 95, 63)):
            art.path(f'M{x} {y}q-17 -10-9 {-stretch*.40:g}q6 {-stretch*.27:g} 2 {-stretch*.57:g}'
                     f'q16 5 11 {stretch*.36:g}q-10 15 4 19q4-22 26-28q-6 9-10 19q-5 16-14 30Z', A, .91, .86)
            art.path(f'M{x+2} {y-3}q-9-8-4-19m4 16q8-13 16-21', width=.63, opacity=.68)
    else:
        for x, y, w, h in ((22, 83, 34, 18), (85, 88, 37, 25), (53, 89, 31, 17)):
            rubble(art, x, y, w, h, stone=B)
        for x, y, lean in ((37, 80, -7), (81, 79, 3), (110, 83, 7)):
            art.path(f'M{x-4} {y}q4-10-6-18l-8-11q0-8 6-6l11 13l{lean} -19q4-7 9-1l{-lean-2} 22'
                     f'l13-9q7 2 4 8l-14 12-4 13Z', A, .83, .92)
            art.path(f'M{x} {y-7}q2-12 10-20m-9 12l-11-12', width=.57, opacity=.66)
    waterlines(art, 73, 91, 131)
    return art


def ice(kind):
    art = Figure(164, 102, (.50, .86))
    if kind == "iceberg":
        art.path('M16 81L42 58L58 21L72 42L93 9L121 37L130 54L150 70L142 85'
                 'Q109 98 72 91Z', A, 1.2)
        art.face(((93, 9), (121, 37), (130, 54), (150, 70), (142, 85), (96, 92),
                  (108, 68), (86, 52)), B, -.22)
        art.face(((58, 21), (72, 42), (68, 62), (44, 68)), C, .19)
        art.path('M43 58l17-6 11 7 7-9M92 41l13 10-5 11 15 8m8-18l11 14', width=.73)
    else:
        for x, y, w, h in ((20, 45, 37, 7), (100, 52, 49, 11), (56, 67, 42, 7), (15, 82, 32, 9), (106, 85, 39, 8)):
            art.path(f'M{x} {y}l{w*.32:g} {-h:g} {w*.36:g} 2 {w*.32:g} {h-1}l{-w*.41:g} 6Z', A, .83)
            art.path(f'M{x} {y}l{w*.59:g} 7 {w*.41:g} -6v3l{-w*.41:g} 6Z', B, .64)
            art.path(f'M{x+w*.36:g} {y-h+1}l4 4-8 3 5 3', width=.58)
    waterlines(art, 85, 91, 140, C)
    return art


def shoal(kind):
    art = Figure(142, 68, (.50, .77), .13)
    if kind == "sandbar":
        art.path('M11 41Q16 20 50 13Q90 4 119 24Q135 36 130 47Q99 25 73 28Q46 27 31 49Z', C, .86, .77)
        art.path('M14 39Q39 15 71 18Q116 18 126 44Q104 26 76 25Q48 26 30 46Z', A, .67)
        art.line('M24 37q25-17 57-14m8 0q14 2 29 10', B, .71, .70)
    else:
        art.path('M9 40Q23 17 53 15q33-8 55 9l24 13-22 14-44 4Q34 61 9 40Z', A, .83)
        art.path('M12 38Q34 39 60 27q21-12 45-7q-20 6-33 17Q47 52 17 46'
                 'M57 56q36-16 63-19l-9 11-41 13Z', B, .62)
        for i in range(6):
            x, y = 30+i*12, 27+(i%3)*7
            art.path(f'M{x} {y}q6-4 10-2m-8 5l7-1', width=.49)
    waterlines(art, 71, 54, 120, C)
    return art


def pond(kind):
    art = Figure(150, 87, (.50, .80), .095)
    if kind == "hot":
        for x, y, w, h in ((93, 35, 38, 11), (73, 52, 50, 13), (63, 69, 54, 13)):
            art.path(f'M{x-w} {y}q0-9 {w*.8:g} -14q{w:g} -7 {w*1.19:g} 9v7'
                     f'q{-w*.57:g} 22 {-w*1.99:g} 5Z', A, .82)
            art.oval(x, y-3, w*.86, h, C, width=.76)
            art.line(f'M{x-w*.7:g} {y-1}q{w*.7:g} 7 {w*1.32:g} 1', B, .88, .70)
        return art
    art.path('M12 55Q10 42 37 34Q53 22 77 26Q111 20 130 38Q143 52 125 66'
             'Q106 77 79 72Q64 78 40 70Q21 71 12 55Z', A, .88)
    art.path('M20 53Q23 44 43 40Q58 30 76 31Q104 26 121 41Q136 50 119 60'
             'Q103 70 74 66Q62 71 41 64Q22 66 20 53Z', B, .76)
    art.line('M28 59q21 7 41 3m10 1q25 1 38-10', C, .92, .79)
    if kind == "lily":
        for x, y, radius in ((48, 54, 7), (64, 48, 9), (101, 48, 8), (88, 60, 6)):
            art.path(f'M{x} {y}l{radius} -3a{radius} {radius*.57:g} 0 1 1-2 -1Z', C, .62)
        art.path('M61 45q-9-4-6-11q7 4 8 7q2-9 6-7q3 6-3 11Z', '#da9c9f', .68)
    else:
        rubble(art, 29, 43, 28, 20, stone=A)
        art.line('M42 35q0 11 11 16m-7-12q2 7 8 9', C, 1.8, .96)
        art.oval(55, 54, 9, 2.3, B, width=.68)
    for x, y in ((22, 62), (128, 54), (117, 70)):
        grass(art, x, y, 12, '#859854')
    return art


def water_motion(kind, alternate=False):
    art = Figure(132, 104, (.5, .86))
    shift = 5 if alternate else 0
    if kind == "wake":
        for i in range(3):
            distance = 16+i*12+shift
            art.line(f'M{67-distance} {81-i*4}q{distance} 6 {distance*2} -6', A, 1.5-i*.3, .83-i*.14)
        art.line(f'M39 {86-shift*.2:g}q16 4 22 1m6 0q13 2 23-4', A, .88, .77)
    elif kind in ("spout", "geyser"):
        primary = kind == "geyser"
        top = (13 if primary else 38) + shift*2
        art.path(f'M62 91Q67 56 61 {top}Q71 {top-2} 73 {top+7}Q67 58 71 91Z', A, .64, .83)
        for i, (side, distance) in enumerate(((-1, 33), (1, 26), (-1, 17), (1, 16))):
            art.line(f'M67 {top+10+i*5}q{side*distance*.68:g} {-4+shift} {side*distance} {14+shift+i*3}', A, 1.7, .83)
            art.oval(67+side*distance, top+30+i*7+shift, 1.6, 2.2, A, width=.46, opacity=.83)
        waterlines(art, 67, 92, 56, A)
    else:  # a ribbon falling from a sky island's lip
        art.path('M53 9Q64 5 80 10Q75 24 76 46q0 19-2 41q-14 13-16-2q5-14-4-29Q43 36 53 9Z', B, .8, .91)
        for i in range(4):
            x = 54+i*6
            art.line(f'M{x} 14q{-4+i} 16 0 28t{-1+i} {28+shift+i*3}', A, 2.15-i*.35, .91)
        for i in range(5):
            art.oval(52+i*7, 83+(i%3)*4+shift, 1.8, 2.1, A, width=.32, opacity=.80)
    return art


def whirlpool():
    art = Figure(132, 84, (.5, .5))
    art.oval(66, 42, 53, 29.68, B, width=.4, opacity=.42)
    art.oval(66, 42, 34, 19.04, B, width=0, opacity=.26)
    # The water plane and the rotation use the same foreshortening.
    for start, stop, phase, thickness, pigment, opacity in (
        (0.00, .92, 0.0, 2.7, A, .93), (.09, .75, .15, .85, C, .87),
        (.04, .31, 2.0, 1.35, C, .60), (.34, .65, 2.0, 1.1, A, .58),
        (.01, .22, 4.2, .9, A, .55), (.53, .82, 2.8, .88, C, .72),
    ):
        points = []
        for i in range(41):
            progress = start + (stop - start) * i / 40
            radius = 52 - 49 * progress
            angle = tau * 2.14 * progress + phase
            points.append(f'{66 + radius * cos(angle):.2f} {42 + radius * .56 * sin(angle):.2f}')
        art.line("M" + "L".join(points), pigment, thickness, opacity)
    return art


ART = {kind: (lambda kind=kind: vessel(kind)) for kind in ("skiff", "barge", "longship", "cog", "tall-ship")}
ART.update({
    "whale": whale, "sea-dragon": sea_dragon, "kraken": kraken, "giant-turtle": turtle, "dolphins": dolphins,
    "shipwreck": wreck, "whirlpool": whirlpool, "reef": reef, "kelp": lambda: reef(True),
    "iceberg": lambda: ice("iceberg"), "drift-ice": lambda: ice("drift"),
    "sandbar": lambda: shoal("sandbar"), "tidal-flat": lambda: shoal("tidal"),
    "lily-pond": lambda: pond("lily"), "spring-pool": lambda: pond("spring"),
    "hot-springs": lambda: pond("hot"),
})
for motion in ("wake", "spout", "geyser", "sky-waterfall"):
    ART[motion] = lambda motion=motion: water_motion(motion)
    ART[f"{motion}-alternate"] = lambda motion=motion: water_motion(motion, True)
