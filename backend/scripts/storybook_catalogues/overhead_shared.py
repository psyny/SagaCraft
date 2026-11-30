"""Local views of brushes shared with the regional Storybook catalogue."""

from random import Random

from storybook_catalogues.catalogue import pattern
from storybook_catalogues.drawing import lamps
from storybook_catalogues.overhead_nature import brush, lobe, log, plan, polar, rock_outcrop, stump, tree
from storybook_catalogues.overhead_props import beam_steps, doorway, fixture, pool, rect, shelter
from storybook_expansion.ink import A, B, C, INK


def stone_site(kind):
    art = plan()
    rng = Random(sum(map(ord,kind)))
    if kind in ('cave','mine','barrow'):
        art.mount(rock_outcrop(False,True),50,46,.92)
        art.path('M26 57l8-12 14-4 21 8 5 14-12 7H42Z',INK,1.2)
        if kind=='mine':
            rect(art,32,45,7,23,B,.91)
            rect(art,63,47,7,22,A,.91)
            art.line('M36 49l29 1m-19 11v22m11-22v22',C,1.58,.91)
    elif kind=='crystal':
        art.mount(brush('crystals'),50,50,1.03)
        for angle in (-1.4,.8,2.8):
            x,y=polar(50,51,14,angle)
            art.path(f'M{x-6:g} {y:g}l5 -17 11 4 3 15-11 6Z',A,1)
            art.path(f'M{x-1:g} {y-17:g}l4 9 7 -5-10 0Z',C,.9)
            lamps(art,[(x+3,y-7)],3.3,steady=True)
    else:
        pool(art,50,50,36,water=B)
        for i in range(8):
            x,y=polar(50,50,35,i*.7854)
            lobe(art,x,y,rng.uniform(5,8),rng,A,lobes=9,wash=.22)
        if kind in ('portal','monument','statue'):
            art.path('M50 25l17 25-17 25-17-25Z',A,1.13)
            art.path('M50 33v34m-11-17h22',width=.96)
            if kind=='portal':
                lamps(art,[(50,50)],13,steady=True)
    return art


def camp():
    art = plan(116,96)
    art.mount(shelter('tent'),32,37,.59)
    art.mount(shelter('tent',True),84,66,.47)
    art.mount(stump(),37,73,.20)
    art.oval(75,36,10,10,A,width=1)
    art.oval(75,36,7,7,B,width=.83)
    art.path('M71 32l8 8m-8 0l8-8',C,.86)
    return art


def add_shared_views(cat):
    for key in ('ground.grass','ground.marsh','ground.fields','grass.low','grass.tall'):
        cat.local_art[key] = dict(edge='turf',patches=.78)
    for key in ('pavement.flagstones','pavement.tiles','pavement.bricks'):
        cat.local_art[key] = dict(grid_edges=True)
    cat.local_art["ground.rock"] = dict(patterns=[pattern('strata','b',.59,1,.66,.85)])
    for key,width in (
        ('road.dirt',.22),('road.paved',.21),('road.highway',.31),('road.rail',.20),
        ('road.light',.23),('river.river',.21),('river.lava',.18),('road.rope_bridge',.15),
        ('road.ford',.22),('road.mountain_steps',.17),('road.dry_wash',.25),
    ):
        cat.local_art[key] = dict(width=width)
    for key,motif,height,spacing in (
        ('wetland.reeds','reeds',.33,.63),('wetland.hummocks','bramble',.41,.71),('wetland.heath','flowers',.26,.56),
        ('coast.reef','rubble',.58,.68),('coast.kelp','fern',.42,.72),('coast.drift-ice','rubble',.61,.81),
        ('coast.sandbar','gravel',.31,.65),('coast.tidal-flat','puddles',.32,.69),
        ('enchanted.giant-fungi','fungi',.87,.93),('enchanted.petrified-grove','snag',1.17,1.38),
        ('enchanted.thorn-forest','bramble',.73,1.04),('enchanted.root-labyrinth','log',.86,1.13),
        ('enchanted.crystals','crystals',.77,.92),
    ):
        name=key.replace('.','-')
        drawing=tree('snag') if motif=='snag' else log() if motif=='log' else brush(motif)
        art=dict(layers=[dict(sprites=[cat.sprite(name,drawing)],height=[.77*height,height],spacing=spacing,keep=.79)])
        cat.local_art[key] = art

    for key,height,drawings in (
        ('mine',1.32,[stone_site('mine')]),('cave',1.44,[stone_site('cave')]),('camp',1.61,[camp()]),
        ('stones',1.37,[rock_outcrop()]),('portal',1.24,[stone_site('portal')]),
        ('monument',1.12,[stone_site('monument'),stone_site('statue')]),
        ('jetty',.94,[beam_steps('bridge')]),('log-dam',.82,[log(True)]),
        ('lily-pond',1.20,[brush('lilies')]),('spring-pool',1.31,[stone_site('spring')]),
        ('hot-springs',1.49,[stone_site('hot')]),('road-shrine',.83,[fixture('lantern')]),
        ('pilgrim-well',.83,[fixture('well')]),('burial-barrow',1.66,[stone_site('barrow')]),
        ('collapsed-bridge',.99,[fixture('debris')]),('crystal-spire',1.63,[stone_site('crystal')]),
        ('mirror-pool',1.37,[stone_site('mirror')]),('fey-door',.87,[doorway('archway')]),
        ('giant-bones',1.73,[brush('bones')]),
    ):
        sprites=cat.variations(f"shared-{key}",drawings)
        art=dict(height=height,variants=[[dict(sprite=sprite)] for sprite in sprites])
        if key=='camp':
            art['variants'][0][0]['flame']=dict(at=[.17,-.12],size=.19,sparks=3)
        cat.local_art[f"feature.{key}"]=art
