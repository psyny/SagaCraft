"""Storybook furnishings, dungeon fixtures and small structures."""

from build_storybook_sprites import ink_courses
from storybook_catalogues.drawing import lamps, prism
from storybook_expansion.ink import A, B, C, Figure, grass, rubble, waterlines


def barrel(art, x, y, w, h):
    top = y - h
    art.path(f'M{x-w/2:g} {top:g}Q{x-w*.63:g} {y-h*.47:g} {x-w*.37:g} {y:g}'
             f'q{w*.37:g} {h*.22:g} {w*.74:g} 0Q{x+w*.62:g} {y-h*.56:g} {x+w*.5:g} {top:g}Z', A, .87)
    art.oval(x, top, w*.5, w*.23, C, width=.81)
    for ratio in (.28, .69):
        yy = top + h*ratio
        art.path(f'M{x-w*.5:g} {yy:g}q{w*.50:g} {h*.25:g} {w:g} 0v3q{-w*.5:g} {h*.23:g} {-w:g} 0Z', B, .60)
    art.path(f'M{x-w*.22:g} {top+4:g}q-3 {h*.47:g} 0 {h-4:g}m{w*.42:g} {-h+2:g}q3 {h*.47:g} 0 {h-4:g}', width=.62)


def supplies(kind, alternate=False):
    art = Figure(149, 105, (.49,.87))
    if kind == "barrels":
        barrel(art, 93, 73, 39, 47)
        barrel(art, 57, 86, 48, 54)
        if alternate:
            barrel(art, 104, 93, 30, 34)
    elif kind == "crates":
        if alternate:
            prism(art, 24, 90, 65, 41, 28)
            prism(art, 65, 65, 47, 28, 22)
        else:
            prism(art, 40, 88, 79, 56, 23)
            prism(art, 18, 97, 48, 31, 16)
        art.path("M24 84l32-15-7 22ZM75 71l40-34-1 7-39 36Z", C, .68, .78)
        art.path("M48 58h42m-19 12h38m-26 10h26", width=.65)
    elif kind == "sacks":
        for x,y,w,h in ((93,77,46,45),(55,85,48,41),(91,93,43,35)):
            if alternate:
                h += 3 if x < 80 else -6
            art.path(f'M{x-w/2:g} {y:g}q-8-14 3 {-h*.53:g}l{w*.35:g} {-h*.48:g}h{w*.26:g}'
                     f'l{w*.32:g} {h*.51:g}q14 15 3 {h*.57:g}q{-w*.5:g} 8 {-w*.94:g} -3Z', A, .80)
            art.wash(f'M{x+4} {y-h:g}q14 14 20 {h*.72:g}q-7 11-25 11q16-10 5 {-h*.53:g}Z', shaded=True, opacity=.63)
            art.path(f'M{x-11} {y-h+7:g}q11 3 20 0m-19 5l-6 10m24-7l5 8', width=.73)
    else:
        prism(art, 30, 88, 74, 41, 23)
        art.path("M30 47q8-23 23-29h64q-3 12-13 29Z", A, .95)
        art.path("M30 47h74l20-22-6-7H52q-14 7-22 29Z", C, .77)
        art.path("M46 47q9-24 24-29h6q-20 19-22 29v40H46ZM87 47q7-20 20-29h7q-18 17-19 29v40h-8Z", B, .85)
        if alternate:
            art.path("M30 48l73 3 20-23-20 12-68-3Z", B, .73)
        art.path("M64 51h12v14H64Z", C, .78)
        art.oval(70, 59, 2, 3, B, width=.56)
    return art


def furnishing(kind, alternate=False):
    art = Figure(151, 117, (.50,.88))
    if kind in ("table", "bench"):
        seat = kind == "bench"
        x, y, w = (26, 70, 91) if seat else (23, 69, 88)
        for dx, dy in ((8,0),(w-11,0),(35,-19),(w+19,-19)):
            prism(art, x+dx, y+30+dy, 6, 29, 4, A, C, B)
        prism(art, x, y, w, 8, 28 if seat else 31)
        art.path(f'M{x+10} {y-8}h{w}m-8 4h{w+3}m-2-12h{-w}', width=.64)
        if not seat and alternate:
            art.oval(75, 49, 18, 5, C, width=.74)
            art.oval(75, 48, 6, 3, A, width=.50)
            art.path("M43 49l7-6 12 2-8 5Z", "#e4d0a2", .58)
    elif kind == "bed":
        prism(art, 22, 93, 87, 16, 27)
        prism(art, 24, 78, 83, 9, 27, "#bca681", "#ecdbba", B)
        art.path("M58 69l28-18h47l-26 18v13l-49 2Z", C if alternate else A, .80)
        art.path("M57 70h50l25-18m-67 18l23-17m-10 18 25-16m-11 15 20-14", width=.61)
        art.path("M33 66q-3-8 13-13l19 1-13 12Z", C, .62)
        prism(art, 21, 86, 7, 40, 27)
        prism(art, 104, 92, 6, 23, 29)
    elif kind in ("shelves", "shelves-low"):
        if kind == "shelves-low":
            art = Figure(148, 66, (.5,.87))
        foot = 58 if kind == "shelves-low" else 101
        height = 41 if kind == "shelves-low" else 81
        prism(art, 36, foot, 76, height, 15, B, C, A)
        for y in (foot-31, foot-7) if kind == "shelves-low" else (46,70,94):
            art.path(f"M39 {y}h69v4H39Z", A, .75)
            for i,x in enumerate((43,51,60,73,80,91,98)):
                h = min(9+(i*3+y)%12, y - (foot-height) - 2)
                if alternate and i in (1,6):
                    continue
                art.path(f'M{x} {y-1}v{-h}l{5+i%2} 1v{h-1}Z', (C,A,"#947758")[i%3], .58)
        art.path(f"M38 {foot-height+5}h71M38 {foot-3}h71M109 {foot-height+2}v{height-2}", width=.95)
    elif kind == "throne":
        prism(art, 32, 104, 76, 9, 22, A, C, B)
        prism(art, 53, 96, 45, 22, 14)
        art.path("M53 79V49l4-24 15-13 6 8 10-9 12 14 6 26-7 29Z", A, 1)
        art.path("M60 66V43l8-13 10-7 14 7 8 17-4 19Z", C, .83)
        art.path("M68 47l10-10 10 10-10 10Z", B, .71)
        for x in (43,100):
            prism(art, x, 88, 10, 19, 9)
    elif kind == "carpet":
        art.path("M17 92q25-4 31-39l-8-7 61-14 37 13q-1 30-24 48l-15 4-68 2Z", A, .89)
        art.path("M29 91l78-2q16-13 24-41l-29-12-53 13q-1 23-20 42Z", C, .72, .86)
        art.path("M48 83l54-1 20-28-21-10-44 10Z", A, .72)
        for x,y in ((66,67),(83,63),(102,60)):
            art.path(f'M{x-8} {y}l9-8 12 6-10 10Z', B if alternate else C, .67)
        art.path("M23 94l-3 5m12-6-3 7m14-6-3 8m17-8-3 6m18-7-4 9m19-9-1 7", width=.71)
    else:  # an altar with a cloth or an open stone sacrificial basin
        prism(art, 31, 97, 85, 12, 21)
        prism(art, 43, 86, 58, 22, 16)
        prism(art, 29, 66, 86, 10, 23)
        if alternate:
            art.oval(82, 50, 23, 7, B, width=1)
            art.oval(82, 49, 15, 4.2, C, width=.61)
        else:
            art.path("M69 59l15-10 13 1-14 11v29l-7-3-7 5Z", C, .78)
            art.path("M72 69l4-5 4 6-4 7Z", B, .60)
        ink_courses(art, 44, 85, 53, 19)
    return art


def doorway(kind, open_door=False):
    art = Figure(132, 142, (.50,.92))
    if kind == "archway":
        art.path("M14 130V66q0-42 45-53q50-9 60 42v75H97V67q-1-36-34-29Q39 43 39 68v62Z", A, 1)
        art.path("M119 130l8-8V55q-10-42-54-43q36 8 46 43Z", B, .72)
        for x,y in ((22,85),(20,105),(106,79),(107,96),(105,113)):
            art.path(f'M{x-5} {y}h18', width=.75)
        art.path("M22 58l19 9m-6-33l17 15m10-31 4 22m23-18-8 18m26-6-20 24", width=.77)
        return art
    art.path("M22 130V31l15-10h63l15 17v92H95V46H43v84Z", A, .94)
    art.path("M22 31l15-10h63l15 17-17-1-14-3H42Z", C, .75)
    if open_door:
        art.path("M43 46l-26 13v71l26-6Z", B, .82)
        art.path("M22 59v65m8-71v67m7-69v68", width=.61)
        art.oval(35, 92, 3, 3, C, width=.62)
    else:
        art.path("M45 46h48v83H45Z", B, .95)
        if kind == "grate":
            for x in (51,60,69,78,87):
                art.path(f'M{x} 47v80', width=1.4)
            art.path("M46 72h47M46 106h47", C, 1.1)
        else:
            for x in (54,67,80):
                art.path(f'M{x} 47v80', width=.63)
            for y in (66,105):
                art.path(f'M46 {y}h46v5H46Z', A, .70)
                for x in (50,89):
                    art.oval(x, y+2.5, 1.5, 1.5, C, width=.49)
            art.oval(81, 90, 4, 5, C, width=.83)
    return art


def beam_steps(kind):
    art = Figure(156, 108, (.5,.86))
    if kind == "stairs":
        for i in range(6):
            y = 91 - i*10
            prism(art, 17 + i*10, y, 77, 8, 10)
            art.line(f'M{20+i*10} {y-7}h68', C, .89)
    else:
        for x,y in ((25,66),(106,79),(51,52),(134,63)):
            prism(art, x, y+18, 5, 30, 3)
        art.path("M22 65l25-18 91 15-29 23Z", A, .97)
        art.path("M22 65l87 20 29-23-1 6-27 25-88-21Z", B, .80)
        for i in range(8):
            x = 27+i*10
            art.path(f'M{x} {66+i*2.25:g}l27 -19', width=.67)
        art.path("M26 52q50 7 83 17l26-20M49 38q51 8 86 11", width=.68)
    return art


def fixture(kind):
    art = Figure(148, 115, (.49,.88))
    if kind in ("lantern", "torch"):
        art = Figure(74, 124, (.5,.94))
        prism(art, 30, 115, 12, 10, 5)
        art.path("M33 105V27h7v78Z", B, .90)
        art.path("M32 31l4-12 7 1 12 6v5l-12-3Z", A, .83)
        if kind == "lantern":
            art.path("M43 35l6-7h12l4 7-4 15H47Z", A, .82)
            art.path("M48 36h12l-2 12h-8Z", B, .69)
            lamps(art, ((54,41),), 4.2)
        else:
            art.path("M43 41l5 9h9l7-10-3-6H46Z", A, .79)
            art.path("M47 40h15m-12 4h10", width=.68)
        return art
    if kind in ("well","fountain"):
        art.oval(75, 87, 51, 15, B, width=.92)
        art.oval(75, 79, 51, 15, A, width=.93)
        art.oval(75, 79, 38, 10, "#66999a", width=.78)
        if kind == "well":
            prism(art, 36, 80, 7, 45, 5)
            prism(art, 102, 78, 7, 45, 5)
            art.path("M22 39l28-24 44 1 28 25-17 6-21-14-42 10Z", C, .91)
            art.path("M23 39l27-24 44 1-34 9-17 18Z", A, .68)
            art.path("M40 27l31-7m-33 12 41-8m-34 12 33-8m-3 8v34", width=.73)
            art.path("M68 69h13l-2 11h-9Z", A, .67)
        else:
            prism(art, 70, 80, 11, 43, 9)
            art.oval(77, 44, 23, 8, A, width=.88)
            art.oval(77, 41, 21, 6, "#77a8a9", width=.51)
            art.line("M59 47q-7 9-9 25m45-26q10 8 13 25M77 41q-3-12 4-15", "#c9e5d8", 1.5, .84)
            waterlines(art, 75, 78, 76, "#c9e5d8")
        for x in range(33,121,14):
            art.path(f'M{x} {89-((x-70)/21)**2:g}v5', width=.62)
    elif kind in ("grave", "sarcophagus"):
        if kind == "grave":
            art.path("M34 91V51q0-19 24-23q22 1 25 24v40Z", A, .96)
            art.path("M82 92l11-7V50q-5-19-22-19q13 7 11 21Z", B, .73)
            art.path("M51 62h19m-10-11v23M44 80h25m-20 4h18", width=.79)
            rubble(art, 78, 99, 24, 11)
            grass(art,29,99,16,C)
        else:
            prism(art, 37, 95, 82, 27, 18)
            art.path("M38 67l16-23 16-3 12-18 25 1 20 22-10 26Z", A, .89)
            art.path("M54 65l12-18 17-4 6-11 13 2 13 12-12 20Z", C, .69)
            art.oval(91, 42, 6, 6, B, width=.56)
            art.path("M64 58l42-9m-29 8l-6 8m17-8l-6 7", width=.64)
    else:
        for x,y,w,h in ((25,83,27,12),(85,80,31,17),(43,92,30,13),(76,96,22,11),(100,90,17,9)):
            rubble(art,x,y,w,h,stone=A)
        art.path("M51 82l28-28 15 4-27 28-18 6Z", B, .79)
        art.path("M41 68l8-9 37 29-7 8Z", A, .76)
        art.oval(71,78,12,6,B,width=.78)
    return art


def shelter(kind, alternate=False):
    art = Figure(161, 117, (.5,.87))
    if kind == "stall":
        for x,y in ((28,97),(112,97),(53,83),(135,83)):
            prism(art,x,y,5,67,3,B,C,A)
        prism(art,31,85,85,13,23)
        art.path("M15 52l30-32 103 5-18 35Z", C if alternate else A, .94)
        for i,x in enumerate((26,49,73,98)):
            art.path(f'M{x} 53l{28-i*2} {-32+i:g}l10 1-18 {33-i:g}Z', B, .54, .88)
        art.path("M15 52l115 8v7l-20 1-12-5-12 3-11-6-13 4-11-4-12 2-14-6-10 2Z", C, .67)
        for x in (53,75,96):
            art.oval(x,74,6.3,2.9,A,width=.63)
    else:
        art.path("M19 93L68 24l34-6 45 66-23 19-68-1Z", A, .97)
        art.path("M19 93L68 24l23 70-35 8Z", C, .84)
        art.path("M68 24l34-6 45 66-23 19-33-9Z", B, .80)
        art.path("M44 96l25-48 17 48-22-3Z", B if alternate else A, .81)
        art.path("M67 33q-8 37-20 57m53-66l29 67m-58-7 11 7M24 89l-9 14m122-13 13 11", width=.82)
        art.path("M54 74l9-7-4 20-9 4Z", C, .64)
    return art
