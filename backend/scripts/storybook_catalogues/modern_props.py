"""Regional vessels for the Modern atlas."""

from storybook_catalogues.drawing import boards, prism, window
from storybook_expansion.ink import A, B, C, Figure, waterlines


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
