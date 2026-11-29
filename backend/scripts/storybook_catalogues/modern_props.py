"""Street vehicles, fixtures and interiors at encounter scale."""

from storybook_catalogues.drawing import boards, lamps, prism, rim, window
from storybook_expansion.ink import A, B, C, Figure, grass, rubble, waterlines


def vehicle(kind, alternate=False):
    art = Figure(170, 102, (.5,.87))
    long_body = kind in ("bus","train","truck","van")
    offsets = ((51,77,11),(94,78,8)) if kind == "forklift" else (
        ((44,78,10),(131,82,11)) if long_body else ((52,79,10),(123,81,9)))
    for x,y,r in offsets:
        art.oval(x,y,r,r*.94,"#373938",width=.98)
        art.oval(x,y,4.1,4.2,B,width=.63)
    if kind in ("bus","train"):
        art.path("M24 70V38l15-17 105 2 14 14v42l-19 5-10-12-19 4-47-1-7-8-20 7Z", A, 1)
        art.face(((24,38),(39,21),(144,23),(158,37),(145,46),(36,48)), C, .16)
        art.path("M36 49l109-3 10-10v13l-10 9-109 1Z", B, .74)
        for x in (42,57,76,94,113,133):
            window(art,x,45,11,13)
        art.path("M35 65l110 3M36 70l110 3m-35-17v13", width=.82)
        if kind=="train":
            prism(art,70,31,37,8,11,A,C,B)
            art.path("M32 82l130-2m-8 9L28 92m42-67l23-12 15 1", width=.88)
        else:
            art.path("M95 58v15m22-16v16m16-12v15", width=.61)
    elif kind=="truck":
        prism(art,19,73,84,48,25)
        boards(art,20,71,81,45,6)
        art.path("M102 78V53l9-24 35 1 15 23v26l-19 4-4-13-17-2-6 13Z", A, .94)
        art.path("M113 33h25l14 18h-46Z", C, .83)
        art.path("M115 53l4-16h20l10 15-6 10-28-2Z", B, .74)
        art.path("M105 69l45-1m-18 5 27 2m-29-14h4", width=.68)
    elif kind=="van":
        art.path("M26 72l-4-41 15-12h87l12 13 16 22v22l-15 5-12-12-64-1-8 10Z", A, .98)
        art.face(((22,31),(37,19),(124,19),(136,32),(121,43),(33,43)), C,.18)
        art.path("M92 44h26l5-9 21 22-18 6H92Z", B, .81)
        art.path("M37 53h45v17H36m5-13h30m11-12v27", width=.75)
        if alternate:
            art.path("M38 49h41l-2 10H37Z", C, .68)
    elif kind=="forklift":
        art.path("M38 75l-11-18 12-16 47 1 20 19v15l-22 5-10-9Z", A,.92)
        art.path("M57 47V23h43v42h-7V31H65v17Z", B,.87)
        art.path("M108 76V17h9v52l39 1 3 5-38 6-12 4Z", B, .82)
        art.path("M62 48h22v12H62m66 10 6-10 25 2-7 8", width=.72)
        lamps(art,((91,23),(105,55)),2.4)
    else:
        profiles = {
            "sedan": ("M28 74l-4-13 21-12 18-23 55 1 19 20 18 8 4 17-17 9-10-11-23 5-46-3-11 8Z",
                      "M45 49l18-23 55 1 19 20-16 13-63-2Z","M53 47l18-17 38 1 12 16-16 8-43-4Z"),
            "pickup": ("M24 74l-3-22 48-2 10-24h38l18 28 20 8 2 13-17 7-11-13-20 6-54 1-10 6Z",
                       "M69 50l10-24h38l18 28-21 8-39-1Z","M81 46l5-16h27l11 20-14 7-26-2Z"),
            "compact": ("M31 72l-5-19 20-28 63-4 26 21 19 18v15l-16 8-13-13-46 1-18 10Z",
                        "M31 47l15-22 63-4 26 21-14 12-68 2Z","M46 46l12-17 47-3 18 14-11 8-50 4Z"),
        }
        body, roof, glass = profiles[kind]
        art.path(body, A, .97)
        art.path(roof, C, .85)
        art.path(glass, B, .84)
        art.line("M43 60l12-6 67 6m-65 3 48 4", C, .85)
        if kind=="pickup":
            art.path("M23 54l43-4 9 10-31 6Z", B, .73)
        if alternate:
            art.path("M76 29l3-6h21l3 7Z", C, .68)
            lamps(art,((82,26),(97,26)),1.9)
    lamps(art,((144,65),(154,61)),3)
    return art


def ship(kind):
    art = Figure(171, 106, (.50,.88), .07)
    art.path("M12 64q27-1 51 0l69-11 28 13-18 23Q82 104 36 96L18 84Z", A, .98)
    art.path("M18 75q48 23 117 5l24-14-17 23Q82 104 36 96L18 84Z", B, .76)
    if kind=="freighter":
        for x,y,w,h,mat in ((38,71,40,15,A),(75,77,35,14,C),(58,62,32,11,"#a95f49"),(98,71,35,13,"#9b6a54")):
            prism(art,x,y,w,h,12,mat,C,B)
            boards(art,x+1,y-2,w-2,h-2,3)
        prism(art,111,59,20,26,10)
        for x in (115,124):
            window(art,x,39,7,7)
    else:
        prism(art,42,74,89,17,14)
        prism(art,61,58,59,17,12,A,C,B)
        for x in range(64,116,9):
            window(art,x,46,7,6)
        art.path("M115 41l3-14h10l-1 16Z M43 80l81-2v5l-78 3Z", C, .72)
    waterlines(art,80,98,149,"#d5e4d9")
    return art


def street_fixture(kind, alternate=False):
    art = Figure(155, 120, (.5,.88))
    if kind=="streetlight":
        art = Figure(77, 149, (.48,.94))
        prism(art,28,136,19,10,10,B,A,B)
        art.path("M34 126V33q0-13 19-17h16v6H53q-12 4-12 12v92Z", A, .92)
        art.path("M51 23l5-6 15 1 2 7-4 5H54Z", B, .79)
        lamps(art,((61,28),(66,28)),3.4)
    elif kind=="bollards":
        for x,y in ((32,97),(77,85),(120,74)):
            art.path(f'M{x-5} {y}v-27q4-8 10 0v27Z', A, .78)
            art.path(f'M{x-5} {y-17}h10v6h-10Z', C, .64)
            art.path(f'M{x-5} {y-5}h10', width=.69)
    elif kind=="crosswalk":
        art = Figure(154, 68, (.5,.58))
        for x in range(21,119,16):
            art.path(f'M{x} 46l17-30 9 1-15 30Z', C, .33, .89)
        art.line("M10 49l113 5m-103-44 116 8", A, .72, .62)
    elif kind=="stop":
        prism(art,36,101,68,8,24)
        for x in (43,107):
            prism(art,x,96,5,69,6,B,C,A)
        art.path("M35 39l25-19h76l-26 24Z", A, .84)
        art.path("M41 44l18-16v49l-18 14Z M61 30h64v48H61Z", "#99b7b4", .69, .52)
        prism(art,66,89,52,8,12,A,C,B)
        lamps(art,((47,42),(101,42)),1.65)
    elif kind=="planter":
        art.oval(72,92,40,13,B,width=.88)
        art.oval(72,78,40,13,A,width=.91)
        for x,y in ((44,77),(66,78),(83,72),(107,77)):
            grass(art,x,y,23+(x%8),C)
        art.path("M38 84l4 10m15-6 2 12m20-10-1 12m19-17-4 13", width=.62)
    elif kind=="bench":
        for x in (35,114):
            art.path(f'M{x} 100V64l11-9h6l-11 12v33Z',B,.75)
        art.path("M25 69l16-16h93l-20 17Z", A, .91)
        art.path("M40 57l7-25 92 2-7 25Z", C, .78)
        art.path("M46 39l89 1M44 47l88 1m-98 15 88 1", width=.69)
    elif kind=="fountain":
        art.oval(75,89,55,17,A,width=.94)
        art.oval(75,76,54,17,C,width=.88)
        art.oval(75,76,44,12,"#6d9fa6",width=.83)
        for x,y in ((51,67),(68,82),(97,74)):
            art.line(f'M{x} {y}q3-27 7 -20', "#d4e8e0",1.55)
        waterlines(art,76,85,88,"#cae3d9")
    else:  # dumpsters and curbed refuse
        prism(art,35,93,78,43,19)
        art.path("M35 50l21-16 72 2-15 17Z", C, .91)
        for x in range(44,109,10):
            art.path(f'M{x} 55v31', width=.70)
        art.path("M67 43l16-4h11l-10 5Z", B, .70)
        if alternate:
            art.path("M18 91l-4-16 9-8 12 7v19Z", B, .72)
        lamps(art,((41,81),(104,81)),1.5,color="#b6734f")
    return art


def indoors(kind, alternate=False):
    art = Figure(158, 127, (.5,.89))
    if kind in ("desk","counter"):
        for x in (34,115):
            prism(art,x,106,11,30,9)
        prism(art,26,75,99,11,24)
        if kind=="desk":
            prism(art,79,66,24,31,6,B,A,B)
            window(art,82,40,18,15)
            art.path("M55 65l7-13 11-1 2 12Z", C, .63)
        else:
            prism(art,89,64,22,17,8,B,A,B)
            window(art,93,50,13,8)
            boards(art,29,82,86,19,3)
    elif kind=="bed":
        prism(art,25,100,100,18,23,B,C,A)
        prism(art,28,80,96,13,24,C,"#decfba",B)
        art.path("M68 71l23-14h53l-20 15v13l-56 2Z", A, .79)
        art.path("M32 99V67l24-13v5L36 73v26Zm83 0V79l25-15v6l-20 14v16Z",B,.81)
        art.path("M41 71l27-14h18L66 71Z",C,.74)
    elif kind=="rack":
        width = 83
        foot = 113
        height = 43 if alternate else 89
        prism(art,31,foot,width,height,20,B,C,A)
        for y in ((92,109) if alternate else (47,68,89,109)):
            prism(art,38,y,68,4,15,A,C,B)
            for i in range(3):
                x=40+i*22
                prism(art,x,y-3,17,10+(x%5),8,C,A,B)
    elif kind=="sofa":
        prism(art,25,101,98,22,25)
        prism(art,40,74,91,38,14)
        art.path("M38 85l19-16 74 1-24 18Z", C, .91)
        for x in (56,82,105):
            art.path(f'M{x} 86l21-17', width=.72)
        prism(art,23,92,15,37,19,A,C,B)
        prism(art,107,98,15,36,14,A,C,B)
    else:  # vending machine
        prism(art,39,112,64,88,21)
        art.path("M46 37h42v50H46Z", B, .84)
        for y in (46,59,73):
            for x in (52,62,72,81):
                window(art,x,y,5,7)
        window(art,92,59,7,12)
        art.path("M50 94h31v11H50Z", B, .74)
        art.path("M46 31h51", C, .82)
    return art


def industrial_prop(kind, alternate=False):
    art = Figure(163, 110, (.51,.87), .07)
    if kind in ("container","pallets"):
        boxes = ((24,92,96,55,29),) if kind=="container" else ((25,89,52,12,21),(78,96,49,15,20),(32,74,47,14,23))
        for x,y,w,h,d in boxes:
            prism(art,x,y,w,h,d)
            for j in range(1,8 if kind=="container" else 5):
                xx=x+j*w/(8 if kind=="container" else 5)
                art.path(f'M{xx:g} {y-3:g}v{-h+6:g}',width=.63)
            art.path(f'M{x+2} {y-4}h{w-4}m{-w+4} {-h+9}h{w-4}',width=.65)
        if alternate and kind=="container":
            art.path("M25 39l26 5v50l-26-7Zm74 1l20-3v54l-20 6Z", C, .77)
    elif kind=="cones":
        for x,y in ((35,80),(76,91),(104,67)):
            art.path(f'M{x-13} {y}l9-10 23 4-10 11Z', B, .65)
            art.path(f'M{x-8} {y-3}l9-29 4-1 8 27-9 7Z', A, .77)
            art.path(f'M{x-4} {y-14}l3-7 10-2 2 7Z', C, .56)
    elif kind=="concrete":
        for x,y in ((20,90),(87,80)):
            art.path(f'M{x} {y}l8-8 9-27h37l10 28 8 7-17 10H{x+8}Z', A, .9)
            art.path(f'M{x+15} {y-39}l11-7h30l-4 8Z',C,.68)
            art.path(f'M{x+21} {y-15}l9-11h23l4 11Z',B,.69)
    elif kind=="generator":
        prism(art,30,95,95,59,21)
        art.path("M37 47h55v40H37Z", B,.85)
        for y in (53,59,65,71,78):
            art.line(f'M42 {y}h45', C,.70)
        window(art,102,57,16,12)
        lamps(art,((103,78),(111,78)),1.8)
    elif kind=="utility":
        prism(art,45,97,54,68,18)
        art.path("M54 37h39v51H54Z", A, .76)
        art.path("M67 66h16m-2 7h7", width=.87)
        window(art,64,45,17,8)
        rim(art,((46,41),(99,40),(114,28)),C,.93)
    else:  # tyre piles and discarded metal
        for x,y,r in ((38,77,19),(77,93,23),(114,83,20)):
            art.oval(x,y,r,r*.47,B,width=1.02)
            art.oval(x,y-7,r,r*.47,A,width=.87)
            art.oval(x,y-7,r*.54,r*.24,B,width=.66)
            art.path(f'M{x-r+3} {y-3}l8 5m14-4 7 4', width=.67)
        rubble(art,52,98,26,13,stone=C)
    return art
