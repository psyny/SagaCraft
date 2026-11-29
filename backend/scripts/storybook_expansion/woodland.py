"""Tree silhouettes, wetland cover, and cultivated ground."""

from random import Random

from build_storybook_sprites import crown
from storybook_expansion.ink import A, B, C, Figure, grass


def trunk(art, d, shade, grain):
    art.path(d, C, .85)
    art.wash(shade, shaded=True, opacity=.51)
    art.path(grain, width=.68, opacity=.73)


def willow(lean=0):
    art = Figure(140, 114, (.5, .93), .07)
    trunk(art, 'M51 106Q70 96 63 70L43 52L48 48L69 62Q79 54 92 49L95 54L76 73Q70 93 87 105'
          'L98 109L82 107L72 103L59 107L42 109Z',
          'M69 65Q78 58 94 51L76 73Q70 93 89 107L72 101Q72 86 67 75Z',
          'M52 105Q73 95 69 73L52 55M76 102Q70 91 73 82')
    rng = Random(20 + lean)
    for x, y, rx, ry in [(29+lean, 49, 21, 17), (109+lean, 47, 19, 15),
                         (50+lean, 34, 27, 22), (89+lean, 34, 27, 22), (71+lean, 25, 26, 19)]:
        crown(art, rng, x, y, rx, ry, 12, A if x < 74 else B)
    for x, y, drop in [(16, 49, 31), (29, 52, 36), (45, 49, 29), (52, 47, 21),
                       (81, 41, 34), (97, 49, 37), (112, 51, 32), (123, 49, 22)]:
        x += lean
        art.path(f'M{x-6} {y}q-8 {drop*.53:.2f} -2 {drop:.2f}q1 {-drop*.44:.2f} 7 {-drop*.62:.2f}'
                 f'q-3 {drop*.46:.2f} 1 {drop*.67:.2f}q5 {-drop*.65:.2f} 10 {-drop-2:.2f}Z', A if x < 88 else B, .62)
        art.path(f'M{x+2} {y+3}q-7 {drop*.46:.2f} -5 {drop*.78:.2f}', width=.53, opacity=.64)
    return art


def birches():
    art = Figure(117, 125, (.51, .94), .08)
    rng = Random(4)
    for x, y, height, lean in ((81, 105, 76, 11), (36, 112, 84, -13), (63, 118, 105, 0)):
        top = y-height
        art.path(f'M{x-4} {y}Q{x-2} {top+23} {x+lean-1} {top}h3'
                 f'Q{x+4} {top+35} {x+5} {y}m-8-34l-18-20 3-1 17 15m3-17l16-21 2 2-17 26', C, .71)
        for k in range(5):
            mark_x = x + (lean*.65 if k >= 3 else 0)
            art.path(f'M{mark_x-2:g} {y-10-k*9}l{5-k%2} -1m-2 3l2-.5', width=1.1-(k%2)*.27)
        tip = x+lean
        for cx, cy, rx, ry in [(tip-10, top+16, 13, 10), (tip+11, top+10, 15, 13), (tip-2, top+2, 13, 14)]:
            crown(art, rng, cx, cy, rx, ry, 10, A if cx < 67 else B)
    return art


def cypresses():
    art = Figure(90, 124, (.52, .94), .07)
    for x, y, h in [(69, 110, 73), (23, 112, 88), (46, 116, 107)]:
        art.path(f'M{x-3} {y-3}l2-15h5l1 16', C, .54)
        art.path(f'M{x-8} {y-11}q-8 {-h*.2:g} -3 {-h*.48:g}Q{x-7} {y-h+15} {x+1} {y-h}'
                 f'Q{x+10} {y-h+17} {x+9} {y-h*.64:g}q7 {h*.37:g} 1 {h*.52:g}q-7 7-18 0Z', B)
        art.path(f'M{x+1} {y-h+2}q-9 {h*.26:g} -8 {h*.55:g}q-4 {h*.22:g} 4 {h*.31:g}'
                 f'q4 {-h*.4:g} 8 {-h*.69:g}Z', A, 0)
        for j in range(1, 5):
            art.path(f'M{x-5+j%2*4} {y-h+j*(h//6+2)}q2-7 5-9m1 13q1-5 4-8', width=.49, opacity=.63)
    return art


def mangrove(wide=False):
    art = Figure(143, 116, (.52, .90), .10)
    trunk(art, 'M67 78Q69 61 52 49L57 45L75 60Q88 48 104 44L107 48'
          'Q83 62 80 81L81 91L73 84L68 91Z',
          'M76 57L106 46Q83 63 81 88L75 82Q77 72 76 57Z',
          'M74 75Q72 62 58 52M80 71Q86 56 101 49')
    legs = ((30, 100), (48, 103), (62, 106), (82, 108), (101, 104), (119, 99))
    for k, (x, y) in enumerate(legs):
        root = 73 + (k - 2)*1.8
        arch = (root + x)*.5 + (k-3)*1.4
        art.path(f'M{root-3:g} 72Q{arch:g} {y-35} {x} {y}q6-1 7-4'
                 f'Q{arch+6:g} {y-35} {root+4:g} 74Z', C, .72)
        art.path(f'M{arch+3:g} {y-27}Q{x+13} {y-10} {x+4} {y-4}', width=.53)
    rng = Random(22 if wide else 17)
    offset = 9 if wide else 1
    for x, y, rx, ry in ((27, 55, 17, 13), (110, 53, 19, 12), (43, 40, 23, 15),
                         (82, 47, 30, 18), (59, 30, 23, 15), (93, 31, 24, 14)):
        crown(art, rng, x + (offset if x > 70 else -offset), y, rx, ry, 12, A if x < 67 else B)
    return art


def rainforest():
    art = Figure(176, 137, (.50, .91), .11)
    rng = Random(41)
    trunk(art, 'M45 123Q67 109 73 69L70 52L81 49L85 69Q91 52 112 45L117 51Q93 65 88 87'
          'Q91 108 114 123L127 129L108 128L93 121L84 128L75 121L55 129L29 131Z',
          'M83 69Q99 55 113 49Q90 69 88 86Q93 111 114 125L93 120L84 127Q87 105 81 89Z',
          'M42 128Q81 116 79 74M62 125Q83 117 83 96M101 126Q91 115 88 104')
    for x, y, rx, ry, color in ((28, 93, 23, 14, B), (134, 89, 31, 16, B),
                                (47, 76, 30, 17, A), (122, 71, 33, 18, A), (77, 65, 29, 18, B),
                                (51, 42, 30, 15, B), (120, 37, 30, 15, B),
                                (72, 29, 36, 18, A), (103, 23, 34, 16, A)):
        crown(art, rng, x, y, rx, ry, 12, color)
    art.path('M127 85q-9 24-4 35m9-33q6 16-4 29M37 82q5 12 0 30', width=.92, opacity=.66)
    return art


def bamboo():
    art = Figure(112, 126, (.49, .93), .07)
    for x, y, top, slant in ((28, 108, 26, -17), (71, 109, 17, 19), (54, 117, 8, 1),
                             (40, 114, 21, -9), (64, 116, 32, 15), (79, 114, 41, 20)):
        art.path(f'M{x} {y}q{slant*.37:g} {-y*.46:g} {slant:g} {top-y}l4 1'
                 f'Q{x+slant*.35+5:g} {y*.56:g} {x+4:g} {y}Z', C, .7)
        h = y-top
        for fraction in (.25, .45, .65, .83):
            tx, ty = x+slant*fraction**1.2, y-h*fraction
            side = -1 if (x+int(fraction*10))%2 else 1
            art.path(f'M{tx:g} {ty:g}l5 -1m-3 0l{side*9} -9', width=.75)
            if fraction > .4:
                for j in (0, 1, 2):
                    tip = max(4, min(108, tx+side*(16-j*3)))
                    art.path(f'M{tx+side*j*2:g} {ty-j*3:g}Q{tip-side*6:g} {ty-14-j*2:g} {tip:g} {ty-12-j*4:g}'
                             f'q{-side*2} 6 {-side*(8-j)} 10Z', A if x < 60 else B, .52)
    return art


def acacia():
    art = Figure(143, 101, (.51, .93), .075)
    trunk(art, 'M56 94Q67 88 64 71L49 58L23 52L24 47L53 49L67 61L85 48L112 45L114 49'
          'L88 56L76 70Q71 90 85 96L91 99L73 95L61 99L49 98Z',
          'M67 65L84 50L111 46L90 55L74 72Q70 90 83 98L72 94Z',
          'M53 96Q74 86 70 69L86 54M66 65L51 54L34 50')
    rng = Random(34)
    for x, y, rx, ry in ((28, 46, 23, 11), (66, 44, 28, 11), (111, 44, 24, 11),
                         (49, 34, 26, 11), (91, 32, 28, 11)):
        crown(art, rng, x, y, rx, ry, 12, A if x < 91 else B)
    return art


def baobab():
    art = Figure(128, 113, (.50, .94), .075)
    trunk(art, 'M34 103Q42 94 41 75Q42 53 48 42L31 26L32 21L53 35L59 24L55 13L60 9'
          'L67 28L81 17L85 21L75 43L94 35L100 40L81 56Q89 79 86 91Q91 102 102 105'
          'L90 109L77 104L68 110L58 107L43 112L27 109Z',
          'M74 38L91 35L81 56Q90 80 86 92Q92 104 100 107L83 105Q75 96 75 81L70 62Z',
          'M44 104Q51 81 50 68Q50 53 57 43M57 103Q63 83 61 51M72 102Q69 93 72 80'
          'M40 67q5-5 7-12M75 76q5 7 5 13')
    rng = Random(101)
    for x, y, rx in ((26, 25, 20), (55, 13, 19), (86, 20, 20), (103, 37, 17)):
        crown(art, rng, x, y, rx, 9, 10, A if x < 75 else B)
    return art


def cactus():
    art = Figure(113, 92, (.53, .93), .08)
    for x, y, h in ((84, 69, 46), (23, 78, 49), (54, 85, 69)):
        top = y-h
        art.path(f'M{x-6} {y}v{-h*.39:g}q-17 0-17 -14v-10q4-7 8 0v7q0 8 9 7'
                 f'V{top+6}q6-14 13 0v{h*.40:g}q13 2 13 -10v-8q5-8 9 0v10q0 15-22 17'
                 f'V{y}q-5 4-13 0Z', A, .94)
        art.wash(f'M{x+1} {top+2}q6 1 6 7v{h-11}l-4 2Q{x+4} {top+22} {x+1} {top+2}Z', shaded=True, opacity=.50)
        for j in range(4):
            art.path(f'M{x-3} {top+15+j*8}l2-1m-1 3l1-2', width=.56, opacity=.72)
    return art


def shrub(kind):
    art = Figure(128, 71, (.5, .91), .19)
    rng = Random(kind)
    if kind == "thorn":
        for x, y, side in ((23, 60, -1), (47, 65, 1), (72, 62, -1), (94, 60, 1)):
            for offset in (-12, 0, 10):
                end, tip = x+offset+side*11, y-rng.randrange(18, 37)
                art.path(f'M{x} {y}q{offset:g} -14 {end-x:g} {tip-y:g}q{side*6} 8 {side*5} 14'
                         f'q{-side*5} -8 {-side*7} -7q{side*2} 13 {-offset:g} 29', C, .83)
            crown(art, rng, x-5, y-16, 13, 7, 10, A if x < 55 else B)
    elif kind == "hummock":
        for x, y, width in ((37, 53, 24), (90, 54, 29), (59, 64, 30)):
            art.path(f'M{x-width} {y}q8-4 11-11q8-21 24-10q7 5 {width-13} 22'
                     f'Q{x} {y+8} {x-width} {y}Z', A)
            art.wash(f'M{x-2} {y-24}q12 0 15 13l{width-10} 13q-11 2-19 0Z', shaded=True, opacity=.48)
            grass(art, x, y-13, 9, B)
    elif kind == "heath":
        for x, y, rx, ry in ((23, 50, 17, 10), (98, 49, 22, 12), (54, 56, 29, 14), (79, 59, 17, 8)):
            crown(art, rng, x, y, rx, ry, 12, B if x > 69 else A)
            for j in range(3):
                art.oval(x+rx*(j*.35-.4), y-ry*(.3+j%2*.25), 2.2, 1.5, C, width=.34)
    else:
        for x, y in ((23, 60), (47, 64), (73, 63), (99, 60)):
            grass(art, x, y, 35 if x % 2 else 26, A)
            for dx in (-7, 4, 10):
                tip = y-rng.randrange(29, 48)
                art.line(f'M{x} {y-1}l{dx} {tip-y}', B, 1.1)
                art.oval(x+dx, tip, 2.1, 5, C, width=.45)
    return art


def orchard_tree():
    art = Figure(78, 91, (.5, .88), .10)
    art.path('M29 82q9-10 8-34h7q-3 24 8 32l-9-2-5 4-9 1Z', C, .75)
    rng = Random(71)
    for x, y, rx, ry in ((22, 49, 15, 13), (54, 51, 17, 14), (36, 37, 22, 16)):
        crown(art, rng, x, y, rx, ry, 12, A if x < 40 else B)
    for x, y in ((18, 46), (31, 39), (42, 50), (56, 48), (32, 56)):
        art.oval(x, y, 2.7, 2.5, '#b9663d', width=.40)
    return art


def vineyard():
    art = Figure(134, 83, (.50, .88), .15)
    rng = Random(33)
    for y, dx in ((40, 19), (55, 12), (69, 3)):
        for x in (16+dx, 49+dx, 83+dx):
            art.path(f'M{x} {y}v-21l3-2v22Z', C, .66)
        art.line(f'M{14+dx} {y-19}l74 -8', C, 1.8)
        art.line(f'M{14+dx} {y-12}l74 -8', C, 1.25)
        for x in range(20+dx, 85+dx, 12):
            crown(art, rng, x, y-13-(x-20-dx)*.09, 9, 7, 8, A if x < 62 else B)
    return art


def terraces():
    art = Figure(151, 90, (.5, .89), .17)
    for x, y, w in ((56, 35, 78), (37, 49, 96), (21, 64, 106), (9, 78, 113)):
        art.path(f'M{x} {y}q{w*.48:g} 12 {w} -6l13 -10q{-w*.60:g} 9 {-w+5:g} 3Z', A, .8)
        art.path(f'M{x} {y}q{w*.48:g} 12 {w} -6l-1 4q{-w*.53:g} 20 {-w+1:g} 6Z', C, .63)
        for j in (0, 1, 2):
            art.line(f'M{x+8+j*5} {y-4-j*2}q{w*.43:g} 9 {w-11-j*6} -3', B, .72, .81)
    return art


def elder_tree():
    art = Figure(196, 160, (.52, .92), .09)
    rng = Random(108)
    trunk(art, 'M49 145Q78 130 78 100Q75 80 48 59L27 43L31 38L58 54L83 77'
          'Q93 66 91 43L86 21L94 19L102 56Q113 48 121 30L129 34Q114 66 99 83'
          'Q121 79 143 61L161 48L169 53L147 72Q119 94 108 105Q109 130 134 140'
          'L162 150L142 151L113 143L117 154L105 149L95 139L83 149L68 154L78 143L55 150L33 153Z',
          'M104 82Q135 73 167 52L145 73Q116 98 108 107Q109 130 139 143L157 149L137 149'
          'L105 139Q95 127 96 100Z',
          'M41 150Q90 129 87 100Q87 83 56 61M67 149Q96 130 94 101Q93 83 98 73'
          'M109 147Q101 133 100 119M119 142Q109 135 108 123M83 105q10-9 15-5t-9 10-5-2')
    layout = [(34, 74, 24, 15), (158, 77, 30, 14), (46, 54, 29, 19), (149, 54, 31, 18),
              (65, 40, 30, 22), (119, 44, 31, 23), (91, 26, 34, 22)]
    for x, y, rx, ry in layout:
        crown(art, rng, x, y+12, rx, ry+4, 14, A if x < 92 else B)
    for x, y in ((27, 148), (65, 146), (137, 145), (167, 146)):
        grass(art, x, y, 12, A)
    return art


def world_tree():
    art = Figure(222, 196, (.51, .92), .105)
    rng = Random(109)
    trunk(art,
          'M14 181Q44 178 67 163Q91 153 83 130Q63 119 38 118l-10-9 29-2 31 10'
          'Q102 98 77 76L49 58l12-5 24 12 19 15Q103 54 119 38l6-18 12 2-8 24'
          'q-14 16-10 39l20-18 31-13 9 7-27 10-22 23q18 3 48-6l15-12 7 7-14 15'
          'q-23 13-63 12-15 21 0 42 20 14 46 15l20 9-24-3-14 2-31-7-6-7 1 16'
          'q-22-4-26-18-9 15-32 18l16-10-29 4-11 6-37 1Z',
          'M126 56q-9 27-3 45 11 3 41-3l-7 9-35 5-11 17q-6 26 17 36l18 14-20-5-13-10'
          'q-10 8-10 20l-8-19q16-18 7-42l9-25q-7-25 15-42Z',
          'M32 180Q91 164 93 137Q97 105 91 93L65 70M64 180Q95 167 98 146Q106 117 104 104'
          'M148 174Q111 168 112 144q-1-12 9-26M110 102Q126 86 148 74M95 128q12-14 14-4q0 8-6 10-6-2-8-6')
    for x, y, rx, ry in ((36,100,30,16),(58,60,38,21),(167,84,44,19),(177,51,33,21),
                         (91,49,31,21),(122,28,38,22),(151,36,32,19)):
        crown(art, rng, x, y, rx, ry, 17, A if x < 130 else B)
    for x, y in ((31,181),(60,171),(134,178),(171,182)):
        grass(art, x, y, 15, A)
    art.path('M61 94q3 17 12 23m-6-23q2 13 7 14m73-54q-5 8-6 17m34-7q-4 7-11 12',
             width=.60, opacity=.74)
    return art


ART = {
    "willow": willow, "willow-leaning": lambda: willow(-7), "birches": birches, "cypresses": cypresses,
    "rainforest-canopy": rainforest, "bamboo": bamboo, "mangrove": mangrove,
    "mangrove-wide": lambda: mangrove(True), "acacia": acacia, "baobab": baobab, "cacti": cactus,
    "thorn-scrub": lambda: shrub("thorn"), "reed-bed": lambda: shrub("reeds"),
    "marsh-hummocks": lambda: shrub("hummock"), "heath": lambda: shrub("heath"),
    "orchard-tree": orchard_tree, "vineyard": vineyard, "terraced-fields": terraces,
    "ancient-oak": elder_tree, "world-tree": world_tree,
}
