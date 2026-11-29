"""Enchanted terrain and the larger figures in the Storybook atlas."""

from build_lowpoly_sprites import polygon
from build_storybook_sprites import illustrated
from storybook_expansion.ink import A, B, C, INK, Figure, grass, rubble
from storybook_expansion.woodland import orchard_tree, willow
from storybook_expansion.water import turtle


def shard(art, x, y, w, h, lean=0):
    ax, ay = x+lean, y-h
    silhouette = ((x-w*.42,y), (ax-w*.43,ay+12), (ax,ay), (ax+w*.35,ay+11),
                  (x+w*.54,y-3), (x+w*.12,y+4))
    lit_facet = ((ax-w*.43,ay+12),(ax,ay),(ax+w*.07,ay+15),(ax-w*.2,ay+h*.49))
    art.face(silhouette, A, .09)
    art.face(((ax,ay),(ax+w*.35,ay+11),(x+w*.54,y-3),(x+w*.12,y+4),(ax+w*.07,ay+15)), B, -.20)
    art.face(lit_facet, C, .18)
    art.path(f'M{ax:g} {ay}l{w*.07:g} 15 {x+w*.12-ax-w*.07:g} {y-ay-12}'
             f'M{ax-w*.43:g} {ay+12}l{w*.50:g} 3', width=.77, opacity=.86)
    art.night.append(polygon(lit_facet, C, .86))
    art.night.append(polygon(((ax+w*.07,ay+15),(ax+w*.35,ay+11),(x+w*.17,y-3),(x+w*.12,y+4)), C, .46))
    art.night.append(
        f'<path d="M{ax-w*.37:g} {ay+11:g}L{ax:g} {ay+1:g}l{w*.066:g} 13" '
        'fill="none" stroke="#fff2f9" stroke-width="1.3" stroke-linejoin="round" opacity=".75"/>'
    )


def crystals(kind):
    art = Figure(128,112,(.5,.90),.12)
    if kind == "geode":
        art.path('M13 88l10-31 21-17 29-2 24 12 18 23-13 24-35 7-32-3Z', B, 1.02)
        art.path('M22 85l11-23 19-11 22-3 20 12 13 14-13 20-31 4-24-4Z', A, .83)
        art.path('M32 80l16-19 24-8 20 15 3 15-19 10-36-6Z', C, .73)
        for x,y,w,h,lean in ((45,84,13,23,8),(62,91,17,33,6),(76,91,13,21,-3),(87,82,13,22,-4)):
            shard(art,x,y,w,h,lean)
    else:
        layout = {
            "low": [(29,89,21,33,-12),(59,93,29,46,-2),(98,96,19,26,11),(72,103,18,27,10)],
            "fan": [(26,91,17,43,-15),(57,97,25,66,-16),(78,98,22,75,17),(102,93,18,44,13),
                    (63,103,19,31,-4)],
            "spire": [(27,93,22,35,-6),(61,101,39,90,4),(91,97,24,55,5),(70,107,16,32,2)],
        }
        rubble(art,14,98,36,15,stone=B)
        for x,y,w,h,lean in layout[kind]:
            shard(art,x,y,w,h,lean)
        rubble(art,95,103,22,12,stone=B)
    return art


def island_rock(art, x, y, w, h):
    art.path(f'M{x} {y}l{w*.13:g} -17 {w*.32:g} -8 {w*.24:g} 4 {w*.21:g} -3 {w*.1:g} 14'
             f'-5 14 {-w*.24:g} {h*.63:g} -9 9 {-w*.14:g} {h*.27:g} {-w*.16:g} {-h*.22:g}'
             f' -9 {-h*.31:g} {-w*.12:g} -1 {-w*.19:g} {-h*.49:g}Z', A, 1)
    art.face(((x+w*.45,y-11),(x+w*.9,y-10),(x+w-5,y+7),(x+w*.71,y+h*.63),
              (x+w*.52,y+h*.93),(x+w*.55,y+h*.29)), B, -.23)
    art.path(f'M{x} {y}l{w*.13:g} -17 {w*.32:g} -8 {w*.24:g} 4 {w*.21:g} -3 {w*.1:g} 14'
             f' -9 10 {-w*.22:g} 8 {-w*.22:g} -5 {-w*.24:g} 5 {-w*.28:g} -8Z', C, 1)
    art.path(f'M{x+w*.21:g} {y+11}l11 13 -3 8 14 15m{w*.24:g} -39l5 13 -10 9 6 10'
             f'M{x+w*.87:g} {y+1}l-9 15 -12 8 -4 12', width=.74, opacity=.78)


def island(kind):
    art = Figure(208,162,(.50,.94))
    if kind == "fractured":
        island_rock(art,15,63,53,37)
        island_rock(art,155,59,43,45)
        island_rock(art,59,69,89,69)
        island_rock(art,122,119,32,23)
        art.path('M78 66l2-27 9-6 6 3-2 26-7 5Z M104 64l4-17 6 2 3 13-6 4Z'
                 'M127 69l3-34 9-2 5 6-4 28-6 3Z', A, .79)
        art.path('M79 51l13-3M79 58l14-4M130 49l12-3m-13 10l12-3M91 73l21-6 18 2', width=.61)
        art.mount(orchard_tree(),64,56,.39,(C,'#4e704f','#936344'))
        return art
    if kind == "fall":
        art.path('M32 65l34-25 43-4 35 3 35 14 11 16-22 18-13 30-20 10-19 25-13-13-5-26'
                 '-23-7-5-16-20-8Z', A, 1)
        art.face(((109,36),(145,39),(179,53),(190,69),(168,87),(155,117),(135,127),(116,152),
                  (123,119),(111,108),(127,90),(121,69)), B, -.26)
        art.path('M32 65l34-25 43-4 35 3 35 14 11 16-29 3-20 13-35-8-25 1-20-9-22 3Z', C, .94)
        art.path('M108 50q20-4 35 5q6 7 23 8l10 6-20 5q-14-3-22-13-6-4-23-3Z', '#70aeb6', .68)
        art.path('M63 73l10 8 14 4 4 12m4-41l-8 10M148 81l-6 13 4 10-13 16m22-26l14-16', width=.72)
        art.mount(willow(),80,60,.49,(C,'#51704d','#845d41'))
        grass(art,128,69,14,C)
        grass(art,55,66,10,C)
        return art
    island_rock(art,23,68,166,80)
    if kind == "fortress":
        art.mount(illustrated("citadel"), 109,63,.57,('#d0bd97','#a75335','#9d432e'))
        grass(art,42,69,15,C)
        grass(art,165,65,12,C)
    else:
        art.mount(willow(),101,58,.58,(C,'#51704d','#845d41'))
        for x,y,s in ((58,63,.42),(131,62,.43),(151,70,.32)):
            art.mount(orchard_tree(),x,y,s,(C,'#486244','#815234'))
        for x,y in ((31,69),(89,73),(168,69)):
            art.path(f'M{x} {y}q4 12 6 20t3 15m-6-27q6 5 8 14', width=.78)
    return art


def fungi():
    art=Figure(150,119,(.50,.90),.085)
    for x,y,w,h in ((39,95,48,57),(116,103,42,60),(76,104,67,78),(40,108,34,36)):
        cap=y-h
        art.path(f'M{x-8} {y}Q{x-1} {y-h*.4:g} {x-3} {cap+14}h10q-4 31 5 {h-16}q-9 5-20 2Z', C, .84)
        art.path(f'M{x-w/2:g} {cap+19}q3-16 {w*.31:g} -24q{w*.4:g} -8 {w*.62:g} 15l6 11'
                 f'q{-w*.47:g} 20 {-w-2:g} -2Z', A, 1.16)
        art.path(f'M{x-w/2:g} {cap+19}q{w*.46:g} 12 {w+2:g} 2q{-w*.28:g} 20 {-w+1:g} -2Z', B, .77)
        for dx,dy,r in ((-w*.15,11,4),(w*.1,6,3),(w*.26,15,3.2)):
            art.oval(x+dx,cap+dy,r,2.5,C,width=.52)
        art.path(f'M{x-3} {cap+24}l-10 4m10-4l10 6m-11 9q-1 23 4 33', width=.60)
    return art


def petrified():
    art=Figure(137,110,(.5,.90),.13)
    for x,y,h in ((34,102,68),(97,96,69),(67,102,88)):
        top=y-h
        art.path(f'M{x-7} {y}l4 {-h*.61:g} -10 -13 4 -5 13 15 3 {-h*.22:g}'
                 f' 6 -5 7 7 -4 13 11 -7 4 4 -16 21 -4 {h*.47:g}Z', A, 1)
        art.face(((x+7,top+4),(x+12,top+12),(x+7,top+18),(x+4,y-3),(x-1,y-1),(x+3,top+13)),B,-.28)
        art.path(f'M{x-1} {top+24}l4 14-3 10 4 9m-5 11l8-2m-10 10l6-2',width=.62)
    for x,y,w,h in ((13,99,22,12),(49,106,30,14),(104,99,22,10)):
        rubble(art,x,y,w,h,stone=C)
    return art


def roots(thorn=False):
    art=Figure(163,108,(.51,.90),.13)
    if thorn:
        art.path('M12 98Q20 76 33 65Q40 47 33 36l-13-14 10 1 12 12 5-19 4 21'
                 'q16-15 28-11l-9 9-5 12q-21 4-23 34ZM97 95q1-64 23-67l17-15-6 19-9 10'
                 'q18-3 25 9l-20 1q-13 8-15 22l21-10 18 3-13 4-8 11-14 17Z', A, 1.1)
        art.path('M35 79Q65 43 101 55q20 5 25-17l-5 18-15 9-18-4q-29-2-47 28Z', B, .91)
        art.path('M47 62l-2-12 9 4 9-11-1 11m16-4l8-12 4 14m18 7l12-8-3 14M39 77q12-14 23-17',
                 C,.76)
    else:
        art.path('M15 94q20-5 31-24q15-18 37-13q25 4 45-16q10 2 4 10q-15 20-42 18'
                 'q-27-5-37 11q-13 19-35 19ZM35 57q17-24 43-23q28 3 35-18l10-4'
                 'q-2 31-35 32q-35-2-47 19Z', A, 1.01)
        art.path('M79 96q9-24 27-24q30-2 45-25q6 6 3 13q-16 24-43 22q-21 2-24 19Z'
                 'M13 79l16-19 11 3q-10 16-22 19Z', C, .91)
        art.path('M23 93q22-9 26-18m9-6q10-9 26-6m16 1q17 0 28-15m-29 40q8-10 23-13'
                 'M45 49q15-12 30-11m18 1q14-2 20-12', width=.76)
    return art


def impossible(kind):
    art=Figure(171,122,(.50,.90),.08 if kind in ("door","pool","bones","roost") else 0)
    if kind == "tower":
        art.path('M45 31l13-14 36-4 21 8 8 10-20 10-43-1Z', C, 1)
        art.path('M54 30q29 13 59-1l-10 48q-18 12-38 2Z', A, 1.05)
        art.face(((94,36),(113,29),(103,77),(94,81),(86,79)), B, -.22)
        art.path('M61 77q24 10 47-4l-25 43Z', B, .99)
        art.path('M70 76L82 111L89 84m-22-5l13 14 15-4M72 55v14q6 10 13 0V54Z', width=.83)
        for x,y in ((31,52),(124,64),(112,98)):
            rubble(art,x,y,18,12,stone=A)
    elif kind == "monoliths":
        for x,y,h in ((52,48,34),(111,46,38),(26,73,32),(131,76,47),(68,100,53),(105,96,38)):
            art.path(f'M{x} {y}l-5 {-h+8} 9-7 12 4 3 {h-12} -9 11Z', A, .99)
            art.face(((x+5,y-h+1),(x+16,y-h+5),(x+19,y-7),(x+10,y+4)),B,-.21)
            art.line(f'M{x+5} {y-21}l-2 8 6 5 4-7',C,1.14)
        art.line('M31 85q18 19 61 15q30-4 57-25M44 81q29 7 68-5',C,.96,.77)
    elif kind == "pool":
        art.oval(85,84,61,23,A,width=.95)
        art.oval(85,82,53,17,B,width=.75)
        for x,y,h in ((39,74,29),(61,65,32),(111,66,27),(137,78,23)):
            art.path(f'M{x-6} {y}l2 {-h+5} 9-5 5 3-2 {h-4}Z', A, .97)
            art.line(f'M{x-5} {y+4}l5 6h5', C, 1.03, .8)
        art.path('M45 88q21-6 41-3m13-8q25 4 38 0m-63 22q14 2 32-3',C,0,.77)
        art.line('M44 89q21-7 43-4m14-7q21 4 35 0M69 95l15-.4',C,1.2,.8)
    elif kind == "door":
        art.day.append(f'<path fill="{A}" fill-rule="evenodd" d="M30 109l9-27-2-22 17-28 17-9 15 4'
                       ' 13-10 25 14 12 28-1 28 12 22-25-8-60 6Z M61 110l4-34q-3-28 20-28q23-9 31 15l3 40Z"/>')
        art.path('M42 97Q64 83 55 67q0-24 21-29q22 4 32-6m23 62q-9-19-5-42q-8-14-17-18'
                 'M43 62l-14-14 9-16 6 14 9 4m66-10l17-14 13 4-11 6-7 13', width=1.08)
        art.line('M68 74q-1-22 18-26q21-6 29 16',C,2.05)
        for x,y in ((41,44),(58,31),(117,31),(130,48)):
            grass(art,x,y,14,C)
    elif kind == "bones":
        for i in range(5):
            x=45+i*17
            y=73+i*4
            h=54-i*3
            art.path(f'M{x-11} {y+19}q-23-17 1 {-h}q12-9 18 0q-19 0-15 24q2 15 12 27Z'
                     f'M{x+3} {y+14}q11-14 1 {-h+11}q10-1 13 15q3 16-7 29Z', A if i%2 else B, .94)
        art.path('M10 97l8-14 21-4 18 12-3 14-10 6-19-4-8 5-9-3Z', A,1.12)
        art.path('M26 91l7-4 7 5-2 6-9 2Z M14 105l15-1m6 5l11-3',INK,.77)
    else:
        art.path('M17 109l20-34 0-15 18-13 9-26 18-9 17 16 6 22 23 11 23 47-36 5-48-5Z',A,1)
        art.face(((82,12),(99,28),(105,50),(128,61),(151,108),(111,113),(103,88),(83,71)),B,-.24)
        art.path('M51 62q26-19 72-8q-5 19-32 24q-31 3-40-16Z','#865c3d', .91)
        art.path('M52 61q25 8 68-7m-62 12q28 6 48-2m-41 8l26-4',width=.76)
        for x,y in ((77,60),(89,58),(96,62)):
            art.oval(x,y,5,7,C,width=.78)
    return art


def dragon(flying=False):
    art=Figure(193,131,(.50,.86 if not flying else .68))
    if flying:
        art.path('M89 61Q71 38 32 34L11 14L26 55L18 67L49 67L58 87L85 75'
                 'M94 57Q116 32 154 34L183 20L173 53L182 62L152 67L139 86L109 75', B,1.18)
        art.path('M86 67Q65 43 19 23Q36 54 64 58Q73 63 86 67Z M104 66Q132 37 174 27'
                 'Q158 49 125 59Z', A, .74)
        art.path('M86 74Q80 59 87 49L93 32L89 23L98 26L104 22L106 33L118 36L115 45L103 45'
                 'L105 61Q121 76 110 88Q101 89 107 103Q122 117 162 111Q140 131 111 122Q85 114 87 91Z', A,1.09)
        art.path('M86 83l-13 13 2 10 7-6 9-5m16-6l14 8 8-2 1 6-11 3-10-4',C,.91)
        art.path('M89 67q9-9 15-1m-16 8q9-5 19 0m-12 11q4-4 13-2M30 56L80 71m89-21l-57 21',width=.77)
        art.oval(106,37,2.3,1.4,INK,width=.67)
    else:
        art.path('M11 109Q34 96 56 77Q70 62 86 64L118 52L132 32L144 15L145 28'
                 'L160 19L156 34L174 41L173 51Q162 58 146 55q-9 25-23 41q-30 20-56 16'
                 'q-15-1-31 4q-11 1-25-7Z', A,1.18)
        art.path('M57 92Q60 61 77 53L58 32q29 12 56 24l13 15-25 0-4 18Q74 81 57 92Z', B,1)
        art.path('M20 109q24-6 42-18q28-8 47 3q20-8 31-39l10 2Q138 92 116 102q-27 9-50 6Z',C,.73)
        art.path('M74 96l-6 17 13 4 17-4-3-5H84l8-14m34-17l-2 24 18 5 10-4-13-4 1-23',A,1)
        art.path('M132 38l-4-17 10 10m8 1l17-16-2 17M74 54q19 8 28 20M70 76q18-9 28 4m52-38l11 2',
                 width=.82)
        art.oval(155,42,2.45,2,C,width=.8)
    return art


def bird(griffin=False):
    art=Figure(178,118,(.50,.83 if griffin else .66))
    if griffin:
        art.path('M34 91q11-20 41-9q25 10 46-10q9-17 7-33l10-14 18 4 10 8-15 4'
                 'q-3 18-9 37l-7 24-11 1-2-19-13 10-8 15-14-2 4-19q-22 13-38 9l-12 7-12-2 8-10Z', A,1.03)
        art.path('M46 98q-23 9-32-5q-6-14 10-21q5-2 7 5q-17 6-10 16q9 7 18 1', B,.94)
        art.path('M76 83Q54 65 57 32Q42 23 28 19Q56 21 79 36q17 17 20 39'
                 'L86 92L85 83L76 91Z', C,1.06)
        art.path('M57 34q7 20 21 34m-17-9q12 13 23 18m29 4q18-17 22-37',width=.78)
        art.oval(147,35,1.8,1.7,INK,width=.66)
    else:
        art.path('M80 65Q76 48 55 47L16 25L6 25L23 48L18 50L32 58L27 61L48 64L42 69L65 73L76 88'
                 'L62 108L83 103L93 109L107 101L114 105L104 82L117 72L137 66L136 61L155 57L151 52'
                 'L166 48L162 43L175 29L163 25L141 36Q118 40 105 51L102 45Q93 32 84 46L80 54L68 55L81 61Z', A,1.03)
        art.path('M17 31q29 9 51 23q14 14 21 19l-19 8-9-12-17-11-16-10Z'
                 'M163 32q-18 15-39 23q-12 5-17 20l14 4l13-20 18-8Z', B,.84)
        art.path('M26 46q27 6 41 19m-31-8l24 12m-12-6l17 15M151 45q-22 10-32 23m18-6l-16 14M89 66l5 13-4 10',
                 width=.72)
        art.oval(85,51,1.3,1.5,INK,width=.59)
    return art


def giant():
    art=Figure(117,143,(.5,.89))
    art.path('M69 48q9 3 17 22l24 10-2 11-29-10-14-13M48 50q-19 1-26 24L7 89l8 9 19-10 12-16',A,1.03)
    art.path('M42 85q-1 18-14 25l-19 7h19l19-10 13-13m9-9q9 17 16 41l17 2-5 10-26-1-10-37',B,1.1)
    art.path('M45 45q14-8 28 0l8 38-8 14-39-4 2-28Z', C,1.05)
    art.path('M46 44q7 15 2 33l23 5-7-41M38 88q19 6 37 1',width=.79)
    art.path('M47 42q-1-8-4-14L49 16q12-7 20 2l4 10 7 4-7 4-2 11q-14 9-24-5Z',A,1)
    art.path('M42 30q-6-19 8-24q18-7 24 13q-18-5-18 10m-9 10q8 11 24 4l-3 13-11-3Z',B,.91)
    art.oval(66,27,1.8,1.2,INK,width=.4)
    return art


def walking_isle():
    art=Figure(204,149,(.52,.83))
    art.mount(turtle(), 103,121,1.14,(A,B,'#8b9160'))
    art.mount(illustrated("ruin-tower"), 118,89,.60,('#c6b48d','#71664b','#6c784a'))
    art.mount(illustrated("ruin-1"), 81,88,.40,('#c6b48d','#71664b','#6c784a'))
    art.mount(orchard_tree(),148,94,.34,(C,'#576249','#845c3c'))
    art.mount(orchard_tree(),69,94,.29,(C,'#576249','#845c3c'))
    return art


def pack_animals(caravan=False):
    art=Figure(161,103,(.51,.88),.06)
    for x,y,scale in ((38,67,.68),(80,69,.59),(124,83,.75),(64,86,.85)):
        animal=Figure(77,55,(.51,.88))
        animal.path('M9 38Q4 25 18 21q10-5 29-1l8-7 3-9 8 4 1 8 8 5-6 7-12-1-4 9'
                    'l-6 10-5 3-2-6 2-7-15 2-5 8-5 1-1-5 2-7Z',A,1.08)
        animal.path('M16 38q-8 3-12-6q-3-6 2-11l2 4-1 6 11 3',B,.73)
        animal.oval(65,20,1.1,1.2,INK,width=.55)
        if caravan:
            animal.path('M18 23l7-14 20 1 7 14-5 8-25-1Z', B, .81)
            animal.path('M17 27l11-8 10 1 9 7m-19-14v12m12-10v11',C,.67)
        else:
            animal.path('M54 18q-7-7 1-13m4 13q7-11 14-10',width=1.1)
            animal.path('M13 24q17-6 37 2q-10 10-25 7l-10-3Z',B,0,.49)
        art.mount(animal,x,y,scale)
    return art


ART={
    "crystal-shards": lambda: crystals("low"), "crystal-fan": lambda: crystals("fan"),
    "crystal-geode": lambda: crystals("geode"), "crystal-spire": lambda: crystals("spire"),
    "island-wooded": lambda: island("wooded"), "island-fractured": lambda: island("fractured"),
    "island-waterfall": lambda: island("fall"), "island-fortress": lambda: island("fortress"),
    "giant-fungi": fungi, "petrified-grove": petrified, "thorn-forest": lambda: roots(True), "root-labyrinth": roots,
    "inverted-tower": lambda: impossible("tower"), "floating-monoliths": lambda: impossible("monoliths"),
    "mirror-pool": lambda: impossible("pool"), "fey-door": lambda: impossible("door"),
    "giant-bones": lambda: impossible("bones"), "dragon-roost": lambda: impossible("roost"),
    "dragon-grounded": dragon, "dragon-flying": lambda: dragon(True), "roc": bird, "griffin": lambda: bird(True),
    "hill-giant": giant, "tortoise-ruins": walking_isle, "herd": pack_animals, "caravan": lambda: pack_animals(True),
}
