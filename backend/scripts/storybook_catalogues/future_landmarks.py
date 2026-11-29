"""Colony silhouettes and transport infrastructure for the Future atlas."""

from math import cos, sin, tau

from storybook_catalogues.drawing import lamps, panel, prism, rim, window
from storybook_expansion.ink import A, B, C, Figure, grass, rubble


def deck(art, x, y, w, d):
    points = ((x,y),(x-w*.43,y-5),(x-w*.52,y-d*.5),(x-w*.27,y-d),
              (x+w*.29,y-d),(x+w*.53,y-d*.52),(x+w*.40,y-4))
    art.face(tuple((a,b+7) for a,b in points), B, -.27)
    art.face(points, A, .14)
    rim(art, (*points, points[0]), B, 1.02, .95)
    rim(art, points[2:6], C, .88)


def dome(art, x, y, w, h, planted=False):
    art.oval(x,y,w,w*.24,B,width=.92)
    art.path(f'M{x-w:g} {y-3:g}q{w*.08:g} {-h*.91:g} {w:g} {-h:g}'
             f'q{w*.88:g} {-h*.03:g} {w:g} {h:g}q{-w:g} {w*.5:g} {-2*w:g} 0Z', A,.98)
    art.wash(f'M{x-w*.83:g} {y-5:g}q{w*.06:g} {-h*.7:g} {w*.73:g} {-h*.85:g}'
             f'q{-w*.29:g} {h*.39:g} {-w*.29:g} {h*.91:g}Z', opacity=.53)
    if planted:
        for dx, dy in ((-.53,3),(-.18,5),(.23,3),(.47,-.4)):
            grass(art,x+w*dx,y+dy,min(h*.63,15),"#709374")
    for dx in (-.61,-.27,.28,.63):
        art.path(f'M{x+w*dx:g} {y+4:g}q{-w*dx*.02:g} {-h*.60:g} {-w*dx*.87:g} {-h*.95:g}', width=.63, opacity=.76)
    art.path(f'M{x-w*.86:g} {y-h*.39:g}q{w*.90:g} {h*.33:g} {w*1.72:g} 0'
             f'M{x-w:g} {y-3:g}q{w:g} {h*.36:g} {2*w:g} 0', width=.82)
    rim(art,((x-w*.78,y-7),(x-w*.42,y-4),(x,y-3),(x+w*.42,y-5)),C,.92)
    lamps(art,((x-w*.60,y+4),(x+w*.60,y+4)),2)


def habitat(kind, alternate=False):
    art = Figure(177, 144, (.50,.9), .07)
    if kind in ("domes","gardens"):
        deck(art,89,126,151,59)
        dome(art,124,91,35,31 if alternate else 37,kind=="gardens")
        dome(art,66,90,42,52,kind=="gardens")
        prism(art,78,118,45,18,22,B,A,B)
        dome(art,63,112,27 if alternate else 33,26,kind=="gardens")
        window(art,91,107,23,7)
    elif kind=="prefabs":
        for x,y,w,h in ((119,90,35,38),(37,100,58,44),(82,119,64,48 if alternate else 31)):
            deck(art,x+w*.48,y+9,w*1.5,37)
            prism(art,x,y,w,h,19)
            art.path(f'M{x} {y-h:g}l9-12h{w-7:g}l20 6-18 8Z', C, .74)
            art.path(f'M{x+3} {y-4}l9-6h{w-19:g}l-6 6Z', B, .69)
            for xx in range(x+10,x+w-6,10):
                window(art,xx,y-h*.67,6,6)
    else:
        # A wide, connected building at the foot opens into a tapering tower.
        deck(art,89,129,145,52)
        for x,y,w,h in ((99,108,40,60),(28,118,44,60 if alternate else 41),(70,114,41,99)):
            art.path(f'M{x} {y}l2 {-h+12}l{w*.28:g} -14h{w*.50:g}l{w*.24:g} 18 4 {h-16}Z', A, .92)
            art.face(((x+w*.74,y-h),(x+w,y-h+16),(x+w+4,y),(x+w*.61,y)), B, -.27)
            for yy in range(y-h+18,y-4,9):
                window(art,x+6,yy,w*.58,4.8)
            for f in (.39,.69):
                yy=y-h*f
                art.path(f'M{x-3} {yy:g}l{w+14} -4-8 9-{w+6} 2Z', C, .73)
                art.path(f'M{x+2} {yy-1:g}q4-7 10-1q7-7 12-1l-7 3Z', "#778a56", .54)
        art.path("M85 17V7m10 11V8M54 75l50-6m-20 32l43-4", width=.83)
        lamps(art,((86,10),(95,9)),1.6)
    return art


def landing(large=False):
    art = Figure(179, 116, (.50,.88))
    deck(art,89,102,140,59)
    art.oval(89,72,54,26,B,width=.85)
    art.oval(89,72,46,22,A,width=.78)
    art.line("M58 71l16-11 11 2-13 10h31l10-9 10 3-20 16-11-3 7-5H72l-6 5Z", C, 1.1, .93)
    for x,y in ((45,63),(54,86),(83,93),(122,87),(135,73),(116,56),(81,51)):
        art.oval(x,y,2.4,1.5,C,width=.55)
    lamps(art,((45,63),(54,86),(83,93),(122,87),(135,73),(116,56),(81,51)),2)
    if large:
        prism(art,25,66,31,29,14)
        window(art,29,43,20,10)
        prism(art,134,80,17,47,9)
        prism(art,130,42,23,11,13)
        window(art,132,35,18,5)
        art.path("M142 15V28m7-10v9", width=.92)
    return art


def dish(art, x, y, w):
    prism(art,x+5,y,10,46,8,B,C,A)
    art.path(f'M{x-w*.48:g} {y-62:g}q{w*.55:g} {-22:g} {w:g} -2'
             f'q{-w*.18:g} 19 {-w*.49:g} 20q{-w*.32:g} -3 {-w*.51:g} -18Z', A,.93)
    art.oval(x+1,y-62,w*.48,10,C,width=.82)
    art.line(f'M{x-w*.38:g} {y-62:g}q{w*.30:g} 8 {w*.77:g} 1', B,.90)
    art.path(f'M{x+11} {y-27}l15-13L{x+12} {y-78}l-5 3 10 32-11 10Z', B,.77)
    lamps(art,((x+11,y-78),),2.25)


def installation(kind):
    art=Figure(187,158,(.50,.90),.07)
    if kind=="spaceport":
        art = landing(True)
    elif kind=="uplink":
        deck(art,96,141,142,53)
        dish(art,126,110,62)
        dish(art,61,119,72)
        prism(art,84,134,36,20,19)
        window(art,91,121,19,7)
    elif kind=="elevator":
        deck(art,93,141,124,55)
        art.path("M51 132l19-92 14-19h16l15 26 16 82-23 4-10-74-8-7-12 24-7 56Z", A,.98)
        art.face(((100,21),(115,47),(131,129),(108,133),(98,59),(95,41)), B,-.25)
        art.path("M75 130l8-92 13 3-3 91Z", C,.78)
        for y in (65,82,98,113):
            art.line(f'M80 {y}l13-2', B,.74)
        art.path("M58 51l8-16 57-5 17 14-9 16-53 1Z", A,.95)
        art.path("M60 50l17 9 55-2 8-13-15 2-43 5Z",B,.73)
        art.path("M92 35l2-31h7l-4 31Z", B, .78)
        lamps(art,((96,9),(87,73),(86,92),(84,109),(64,51),(128,49)),1.9)
    elif kind=="reactor":
        deck(art,94,143,139,63)
        for x,y in ((128,98),(53,104),(42,122),(141,126)):
            prism(art,x,y,10,69,11,B,A,B)
            art.path(f'M{x} {y-43}l15-2v11l-15 5Z', C,.76)
            lamps(art,((x+5,y-61),),1.9)
        art.path("M53 93l10-47 20-12 40 2 21 28-4 46-40 22-35-16Z", A,.95)
        art.path("M63 81l20-33 31-3 18 26-8 27-33 15-22-13Z", B,.89)
        art.path("M81 74l15-20 13 20-8 27-14 3Z", C,.84,.83)
        panel(art,((81,74),(96,55),(109,74),(101,101),(87,104)), C,opacity=.8)
        art.line("M94 65l9 10-6 21m-30-1l-5-13m64-8 8 9", "#d9f6ed",1.07)
    elif kind=="extractor":
        deck(art,90,142,146,59)
        for x,y in ((39,128),(143,111)):
            rubble(art,x-20,y,38,26,stone=B)
        for x,y in ((37,127),(61,103),(134,111),(152,126)):
            art.path(f'M{x} {y}l3-62 9-1 1 63Z', B,.72)
        art.path("M28 74l31-27 80 8 29 24-15 15-35-18-57-3-25 12Z", A,.94)
        art.path("M75 72l41 5-12 26-6 25-13-9-1-24Z", C,.91)
        art.path("M83 96l21-1m-18 11 15-2m-13 12 11-2", width=.85)
        lamps(art,((44,78),(145,80),(96,89)),2.1)
    elif kind=="floating":
        art = Figure(186,153,(.5,.94))
        art.path("M18 84l39-19 76 1 37 13-26 18-2 14-35 14-17 10-35-18-20-7Z", A,.97)
        art.face(((92,85),(170,79),(144,97),(142,111),(107,125),(90,135),(98,104)),B,-.28)
        deck(art,93,93,137,41)
        dome(art,101,64,41,41)
        dome(art,58,76,25,25)
        art.line("M33 91l23 5 75 2 27-10", C,1.55)
        lamps(art,((44,93),(67,97),(93,99),(119,97),(145,91)),2,color=C,steady=True)
        art.path("M55 125l17 18-1-14Zm60 1l21-10-11 19Z", C,.65,.85)
    else:  # a shield relay with a recessed ring
        deck(art,94,141,143,58)
        prism(art,57,138,74,29,16)
        art.oval(94,85,41,43,B,width=.94)
        art.oval(94,83,37,39,A,width=.87)
        art.oval(94,85,27,29,C,width=.74)
        art.oval(94,85,21,23,B,width=.79)
        for x,y in ((58,83),(68,56),(94,45),(120,56),(130,83),(119,111),(69,108)):
            art.oval(x,y,2.8,3.6,C,width=.66)
        lamps(art,((58,83),(68,56),(94,45),(120,56),(130,83),(119,111),(69,108)),2.5,steady=True)
        art.line("M76 96l11-18 13 12 8-19", C,1.48,.91)
    return art


def collector(alternate=False):
    art=Figure(162,104,(.5,.86))
    for x,y,w in ((31,60,34),(96,59,36),(76,87,38),(18,89,28)):
        if alternate and y==89:
            continue
        prism(art,x+7,y+10,13,21,8,B,A,B)
        art.path(f'M{x} {y}l-9-13 21-27h{w}l6 16-11 26Z',A,.9)
        art.path(f'M{x+7} {y-8}l-5-6 12-19h{w-9}l4 12-9 13Z',B,.72)
        art.line(f'M{x+9} {y-10}l12 -19h{w-10}',C,.94)
        lamps(art,((x+9,y-11),(x+20,y-28)),1.7)
    return art
