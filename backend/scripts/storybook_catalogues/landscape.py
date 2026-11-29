"""Close-up trees, roots, rubble, and ground vegetation."""

from math import cos, sin, tau
from random import Random

from build_storybook_sprites import crown
from storybook_expansion.ink import A, B, C, Figure, grass, rubble


def tree(species, alternate=False):
    art = Figure(156, 171, (.50, .93), .08)
    rng = Random(f"{species}{alternate}")
    if species == "pine":
        art.path("M70 154l5-50h9l4 48 10 7-14-1-4 5-8-5-12 2Z", C)
        for y, span, rise in ((144, 72, 75), (116, 59, 68), (92, 45, 60), (68, 33, 58)):
            offset = 5 if alternate else 0
            left, right = 79 - span + offset, 79 + span - offset
            art.path(f"M{left} {y}q{span*.64:g} -14 {span+offset} {-rise}q{span*.58:g} {rise*.76:g} {span-offset} {rise}"
                     f"l{-span*.27:g} -3 -13 6 -17-5 -14 4 -17-5Z", B, 1)
            art.path(f"M{left+5} {y-3}Q65 {y-26} 79 {y-rise+5}Q72 {y-14} 98 {y-9}l-20 8-18-4-11 3Z", A, .61)
            art.path(f"M{left+13} {y-8}q20-5 30-18m9 14 7-12m14 14 12 7m-2-14 15 13", width=.55, opacity=.7)
        return art
    if species == "palm":
        art.path("M49 155q24-28 22-79l6-38 11 3q-9 17-6 51 2 41-17 64l12 7-16-3-12 4Z", C, .96)
        for y in range(62, 150, 11):
            x = 65 + (152-y) * .11
            art.path(f'M{x:g} {y}q7 4 12 0m-5 4 4 1', width=.73)
        for x, y in ((17,59),(33,35),(41,14),(78,9),(117,17),(142,40),(146,75),(107,65)):
            if alternate:
                x += (79 - x) // 5
                y += 4
            dx, dy = (x - 82), (y - 39)
            art.path(f'M82 43q{dx*.53:g} {dy*.50-16:g} {dx:g} {dy:g}q{-dx*.31:g} -3 {-dx*.41:g} 5'
                     f'l{-dx*.10:g} -3 {-dx*.10:g} 5q{-dx*.21:g} -8 {-dx*.39:g} -3Z', A if x < 85 else B, .88)
            art.path(f'M82 40q{dx*.56:g} {dy*.39-13:g} {dx*.92:g} {dy*.83:g}', width=.63)
        art.oval(80, 46, 5, 5, C)
        art.oval(86, 50, 4, 5, C)
        return art
    if species == "birch":
        for x, y, h, lean in ((52,154,110,-13),(82,160,137,7),(102,151,92,13)):
            if alternate and lean > 10:
                continue
            art.path(f'M{x-6} {y}q5 -24 {lean-1} {-h}l4-3q{-lean+5} {h*.7:g} 11 {h+3}l-10-3-9 5Z', C, .68)
            for i in range(1, 9):
                art.path(f'M{x+lean*i/9-1:g} {y-h*i/9:g}l5 -1m-1 4l3 -1', width=.89)
            art.path(f'M{x+4} {y-h*.5:g}l-21 -19 3 -3 18 10l12-29 4 4-11 30Z', C, .70)
            for dx, dy, rx, ry in ((-12,13,22,16),(11,10,25,19),(0,-4,17,18)):
                crown(art, rng, x+lean+dx, y-h+dy, rx, ry, 13, A if dx < 4 else B)
        return art

    trunk = (
        "M33 157q27-14 28-36 3-22-14-42L28 64l6-7 20 12 15 20q6-10 1-40"
        "L64 24l8-10 9 28 5 40q13-4 21-26l7-22 7 6-7 23q-9 23-22 38"
        "q-5 30 5 44l29 13-16 3-19-8 5 13-18-10-17 7 5-11-31 9Z"
    )
    art.path(trunk, C, .97)
    art.wash("M73 154q15-16 9-37 0-15 19-36l18-40-6 27-20 34q-5 34 8 45l14 11-33-8-6 14Z", shaded=True, opacity=.8)
    art.path("M48 153q25-17 24-44-2-12-12-23m-3 69q19-12 21-31m8 24q-8-22-1-37m-3-9 17-28m-29 7-8-27"
             "M73 125q3-8 8-6 6 8-2 13-4-1-6-7m-1 18-8 9", width=.78, opacity=.82)
    if species == "snag":
        art.path("M27 64l-13 1-6-9 17 2-5-13 6-1 10 16m72-18 19-14 8-2-8 11-13 10m-48-24-3-13 4-5 7 18", C, .81)
        for x,y in ((42,146),(101,155),(62,156)):
            grass(art,x,y,10,A)
        return art
    canopy = ((34,63,29,20),(115,63,32,24),(41,46,32,21),(104,39,33,29),(73,27,34,23),(72,57,34,24))
    for x, y, rx, ry in canopy:
        dx = 5 if alternate and x < 60 else 0
        crown(art, rng, x+dx, y, rx, ry, 16, A if x < 78 else B)
    if species == "willow":
        for x, y, drop in ((17,66,37),(34,68,50),(48,76,34),(61,74,25),(96,73,27),(108,75,36),(126,66,42),(139,60,27)):
            art.path(f'M{x-5} {y}Q{x-11} {y+drop//2} {x-4} {y+drop}q2-10 7 {-drop*.63:g}'
                     f'q-3 {drop*.45:g} 1 {drop*.67:g}q7 {-drop*.53:g} 7 {-drop-1:g}Z', A if x < 80 else B, .61)
            art.path(f'M{x+2} {y+2}q-4 {drop*.43:g} -4 {drop*.72:g}', width=.54, opacity=.71)
    for x,y in ((43,156),(103,153),(119,158)):
        grass(art,x,y,12,A)
    return art


def stump(species="oak"):
    art = Figure(119, 62, (.49, .84), .12)
    width = {"oak": 28, "pine": 22, "willow": 25, "birch": 16, "palm": 17, "snag": 22}[species]
    x, left, right = 58, 58-width, 58+width
    art.path(f'M18 52q11-4 {left-26} -17l3-18 {width*2-3} 2 1 16q6 11 20 17l-15 3-22-8-7 9-16-9-20 7Z', C, .85)
    art.oval(x, 18, width, 11, C, width=.89)
    art.wash(f'M{left+2} 20q{width} 13 {width*2-3} -1v10q{-width*.84:g} 20 {-width*1.25:g} 14Z', shaded=True, opacity=.62)
    for scale in (.32, .55, .76):
        art.oval(x-2, 17, width*scale, 9*scale, "none", width=.67, opacity=.74)
    art.path(f'M{x+9} 22l10 6m{left+6-x-19} -4l-5 13m{right-left-11} -11l4 13-4 8m-18 0 7 4', width=.74)
    if species == "snag":
        art.path("M45 16l13-7 15 8-11 7-16-5Z", B, .68)
    return art


def brush(species, alternate=False):
    art = Figure(116, 77, (.5, .84), .13)
    rng = Random(f"{species}{alternate}")
    if species in ("fern", "bramble", "flowers", "reeds"):
        for x, y, h in ((30,59,26),(56,62,40),(83,63,30),(69,51,23)):
            x += rng.randrange(-4,5)
            spread = rng.randrange(-16,17)
            top = x+spread
            art.line(f'M{x} {y}Q{x+spread*.15:g} {y-h*.7:g} {top} {y-h}', B, 1.3)
            if species == "fern":
                for i in range(1,6):
                    px, py = x+spread*i/6, y-h*i/6
                    reach = (7-i)*2.1
                    art.path(f'M{px:g} {py:g}q{-reach*.8:g} 1 {-reach:g} -8q8 1 {reach:g} 8'
                             f'q{reach*.8:g} -6 {reach:g} -10q2 7 {-reach:g} 10Z', A, .54)
            elif species == "bramble":
                art.path(f'M{x} {y-3}q-14-5-16-18q11-3 16 12q-1-21 13-22q5 10-10 23'
                         'q17-6 20 4q-9 4-20 3Z', A, .62)
                art.oval(x+4, y-13, 2, 2.3, C, width=.5)
            elif species == "reeds":
                art.oval(top, y-h+2, 2.7, 6.3, C, width=.57)
                art.path(f'M{x} {y-3}q-12-8-9-20q7 9 9 14q3-12 15-18q-8 12-12 21Z', A, .61)
            else:
                for angle in range(5):
                    t = angle * tau/5
                    art.oval(top+cos(t)*3.9, y-h+sin(t)*3.9, 2.6, 2.7, C, width=.52)
                art.oval(top, y-h, 2, 2, A, width=.46)
    elif species in ("gravel", "rubble", "litter", "bones"):
        for x,y in ((22,49),(39,57),(56,45),(74,57),(87,60),(66,64)):
            x += rng.randrange(-4,5)
            h = rng.randrange(6,13)
            if species in ("gravel", "rubble"):
                rubble(art, x-7, y, h*1.6, h if species == "gravel" else h*1.42)
            elif species == "litter":
                art.path(f'M{x} {y}q-9 0-11-8q6-4 15-3q3 5-4 11Z M{x-9} {y-8}l12 5', A if x%2 else C, .62)
            else:
                art.path(f'M{x} {y}l-3-7q-5 1-5-3q2-3 5-1q4-2 6 0q1 2-2 4l5 6q5-1 5 2'
                         'q-1 3-4 2q-4 1-5-3Z', A, .67)
        if species == "bones":
            art.path("M42 43q-6-11 2-17 10-4 17 3 4 8-4 13v3H46v-3Z", A)
            art.oval(47, 34, 2.7, 2.1, B, width=.52)
            art.oval(54, 34, 2.7, 2.1, B, width=.52)
    elif species in ("lilies", "puddles"):
        if species == "puddles":
            art.path("M14 47q9-7 27-5t16-8q17-6 37 1t-3 15q-15 0-12 7q-8 8-29 1-14 5-29 0Z", A, .51, .81)
            art.line("M23 48q15-5 28-2m14-6q12-4 26-2m-35 14 13-1", C, 1.2, .74)
        else:
            for x,y,w in ((27,50,12),(57,55,16),(76,42,12),(83,62,9)):
                art.path(f'M{x} {y}l{-w*.78:g} 3q{-w*.7:g} -6 0 -9q{w*1.4:g} -7 {w*1.7:g} 5q{-w*.32:g} 9 {-w*1.15:g} 7Z', A, .68)
                art.path(f'M{x-5} {y-6}q4-9 7-8q6 3 5 9q-2 3-9 2Z', C, .62)
    return art


def rock_outcrop(flat=False):
    art = Figure(144, 84 if flat else 111, (.48, .88), .15)
    if flat:
        art.path("M11 73l14-19 37-11 31 5 34 16-18 11-53 5Z", A, .86)
        art.face(((62,43),(93,48),(127,64),(109,75),(69,78),(81,62)), B, -.24)
        art.path("M29 65l23-7 13-9m-9 22 20-8m24-7 11 8", width=.74)
    else:
        art.path("M8 94l14-22 8-26 21-12L67 10l39 6 18 22 13 20-5 27-28 13-48 3Z", A, .96)
        art.face(((67,10),(106,16),(124,38),(137,58),(132,85),(104,98),(84,76),(92,57),(75,45)), B, -.28)
        art.wash("M22 72l8-26 21-12L67 10l8 35-16 9-14 28Z", opacity=.55)
        art.path("M19 77l24-12 6-14 17-12m-3 45 12-9-3-17m19-35 16 8 10 13m-19 33 7 10 17-5", width=.71, opacity=.91)
    for x,y in ((22,art.height-9),(99,art.height-11),(124,art.height-13)):
        grass(art,x,y,16,C)
    return art


def log(broken=False):
    art = Figure(151, 86, (.5, .82), .125)
    art.path("M20 58Q45 37 71 35l51-18 16 18-47 25-55 17Z", A, .94)
    art.path("M31 65q30-12 54-17l49-20 4 7-47 25-55 17Z", B, .66)
    art.oval(30, 66, 13, 10, C, width=.94)
    for r in (4, 8, 10):
        art.oval(29, 65, r, r*.65, "none", width=.61, opacity=.74)
    art.path("M46 55l25-12 19-1m-49 18 45-15m-37 20 20-7m13-5 34-16m-24 17 19-5", width=.65, opacity=.87)
    if broken:
        art.path("M91 54l4-21 16-14 4 2-11 15 1 11-11 9Z", A, .84)
        art.path("M126 23l10-7 7 3-7 4 8 4-13 6Z", C, .66)
    else:
        art.path("M52 52q9-13 24-14q-2-8 7-8q18 1 21-7l14 5-10 9-16 6-37 17Z", "#738354", .60, .91)
    return art
