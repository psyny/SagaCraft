"""Future maps from inhabited planets to the rooms of an outpost."""

from storybook_catalogues.catalogue import Catalogue, palette, pattern
from storybook_catalogues.future_landmarks import collector, habitat, installation
from storybook_catalogues.future_props import anomaly, biosphere as world_biosphere, vehicle as world_vehicle
from storybook_catalogues.overhead_future import biosphere, cargo_props, electronics, gate, landing, projection, vehicle

METAL = palette("#a6adaf #576473 #c2d5cd","Panels|Shade|Trim")
LIGHT = palette("#879aab #48576e #8de0d0","Metal|Shade|Light")
GLASS = palette("#7dadaa #536e7d #d5e6c5","Glazing|Frame|Light")
TECH = palette("#a6a7bb #594e69 #b8e4d3","Hull|Shade|Emitters")
FLORA = palette("#89937d #526965 #b4d9a8","Growth|Shade|Bioluminescence")
MINERALS = palette("#a59ab0 #565a79 #c3d4ec","Stone|Shade|Light")


def surfaces(cat):
    cat.category("terrain","future-outside","Planetary surfaces")
    cat.category("terrain","future-interiors","Facility decks","local")
    for key,title,cat_key,colors,square,patterns,scale in (
        ("regolith","Regolith","future-outside","#9f9594 #6b6779 #c6b2a0",False,
         [pattern("flecks","c",.077,.65,.52,.35),pattern("stipple","b",.043,.64,.43,.49)],None),
        ("vitrified","Vitrified basin","future-outside","#766e81 #514f69 #ac99b3",False,
         [pattern("cracks","b",.48,.62,.28,.61),pattern("sparkle","c",.085,.43,.26,.51)],None),
        ("growth","Alien soil","future-outside","#8b9277 #596c64 #aeb48e",False,
         [pattern("flecks","b",.11,.64,.41,.48),pattern("tufts","c",.08,.42,.42,.32)],None),
        ("colony","Colony platforms","future-outside","#8e9a9c #626a7e #b4bead",True,
         [pattern("tiles","b",.26,.21,.34,.62),pattern("stipple","c",.063,.39,.54,.35)],"world"),
        ("pad","Landing apron","future-outside","#85929a #555e70 #b1bfbb",True,
         [pattern("tiles","b",.45,.16,.28,.42),pattern("flecks","c",.04,.37,.44,.28)],None),
        ("white","Clean room tiles","future-interiors","#bec9bf #778e8f #dae5cd",True,
         [pattern("tiles","b",.26,.10,.33,.70)],"local"),
        ("deck","Ribbed metal decking","future-interiors","#9ba3a6 #646a7d #c2c7be",True,
         [pattern("boards","b",.141,.63,.45,.58),pattern("stipple","c",.046,.28,.49,.28)],"local"),
        ("bay","Cargo bay panels","future-interiors","#8893a1 #596478 #b6b2ac",True,
         [pattern("bricks","b",.45,.38,.62,.56),pattern("flecks","c",.045,.32,.31,.24)],"local"),
        ("weathered","Scorched plating","future-interiors","#777584 #514e61 #9f938d",True,
         [pattern("tiles","b",.31,.51,.43,.53),pattern("cracks","c",.33,.49,.30,.32)],"local"),
    ):
        kwargs={"map_kinds":[scale]} if scale else {}
        cat.add("terrain",cat_key,f"ground.future-{key}",title,palette(colors,"Surface|Joints|Light"),
                dict(patches=.25,grid_edges=square,patterns=patterns),**kwargs)
    for key,title,colors,depth,waves in (
        ("coolant","Coolant pool","#77aeb3 #426775 #9bd4cd",.74,.26),
        ("brine","Alien brine","#a292b1 #685874 #d7b7c2",.85,.32),
    ):
        cat.add("terrain","future-outside",f"water.future-{key}",title,palette(colors,"Liquid|Deep|Edges"),
                dict(fluid=True,liquid="lake",depth=depth,waves=waves))


def networks(cat):
    cat.category("routes","future-transport","Future transport and conduits")
    dark=palette("#526479 #475b75 #9adacb","Surface|Rails|Lights")
    for key,title,kind,look,width,pigments,scale in (
        ("maglev","Elevated maglev","road","stone_viaduct",.064,METAL,"world"),
        ("express","Express lane","road","highway",.098,dark,"world"),
        ("tube","Transit tube","road","aqueduct",.074,GLASS,"world"),
        ("guide","Illuminated guide lane","road","light",.069,dark,None),
        ("service","Service tracks","road","rail",.088,METAL,"local"),
        ("power","Power conduit","road","light",.041,palette("#56647b #77b5ae #b0eed7","Casing|Glow|Pulse"),"local"),
        ("coolant","Coolant channel","river","river",.09,palette("#78b9b5 #466f7a #bce9d9","Coolant|Bank|Foam"),None),
    ):
        kwargs={"map_kinds":[scale]} if scale else {}
        cat.add("routes","future-transport",f"{kind}.future-{key}",title,pigments,
                dict(look=look,width=width,wobble=.03),kind=kind,**kwargs)
    cat.category("boundaries","future-walls","Future barriers")
    for key,title,look,h,w,pigments,low,scale in (
        ("blast","Blast panels","concrete",.57,.124,METAL,.24,None),
        ("shield","Shield curtain","barrier",.51,.071,LIGHT,.21,None),
        ("glass","Pressure glass","glass",.49,.08,GLASS,.22,"local"),
        ("bulkhead","Facility bulkhead","concrete",.54,.102,TECH,.22,"local"),
        ("catwalk","Service guardrail","mesh",.34,.039,METAL,.16,"local"),
    ):
        kwargs={"map_kinds":[scale]} if scale else {}
        cat.add("boundaries","future-walls",f"wall.future-{key}",title,pigments,
                dict(look=look,height=h,thickness=w,short={"height":low},falls=False),**kwargs)


def scenery(cat):
    cat.category("scenery","future-colonies","Colony districts","world",per_tile=28)
    cat.category("scenery","future-wilderness","Alien vegetation and geology",per_tile=35)
    cat.category("scenery","future-details","Deck and yard clutter","local",per_tile=26)
    for key,title,pigments,spacing,h in (
        ("arcology","Arcology skyline",METAL,.62,(.38,.63)),
        ("domes","Habitat domes",GLASS,.62,(.31,.52)),
        ("gardens","Dome gardens",GLASS,.55,(.27,.43)),
        ("prefabs","Prefab district",METAL,.59,(.30,.45)),
        ("collector","Energy collector rows",LIGHT,.51,(.24,.37)),
    ):
        drawings = [collector(),collector(True)] if key=="collector" else [habitat(key),habitat(key,True)]
        cat.scenery("future-colonies",key,title,pigments,drawings,spacing,h)
    for key,title,pigments,spacing,h in (
        ("polyps","Luminous polyp thickets",FLORA,.53,(.17,.31)),
        ("fan","Alien fan plants",palette("#9b929d #62667d #d1bfdc","Fronds|Shade|Light"),.42,(.12,.25)),
        ("minerals","Mineral outgrowths",MINERALS,.46,(.12,.27)),
    ):
        drawings=[world_biosphere(key)] if key=="fan" else [world_biosphere(key),world_biosphere(key,True)]
        cat.scenery("future-wilderness",key,title,pigments,drawings,spacing,h,sway=.45 if key=="polyps" else 0)
        local_names=cat.variations(f"{key}-overhead",[biosphere(key)] if key=="fan" else [biosphere(key),biosphere(key,True)])
        item=cat.layer("scenery")["types"][-1]
        item["local_art"]=dict(layers=[{**item["art"]["layers"][0],"sprites":local_names,"height":[h[0]*1.5,h[1]*1.8]}])
    for key,title,pigments,spacing,h in (
        ("scrap","Broken plating",TECH,.44,(.12,.26)),
        ("vent","Floor grates",METAL,.58,(.11,.22)),
        ("cables","Cable bundles",LIGHT,.51,(.13,.25)),
    ):
        art=[cargo_props(key),cargo_props(key,True)] if key=="scrap" else [cargo_props(key)]
        cat.scenery("future-details",key,title,pigments,art,spacing,h)


def landmarks(cat):
    for key,title,scale in (
        ("future-infrastructure","Regional infrastructure","world"),
        ("future-landers","Spacecraft and anomalies",None),
        ("future-vehicles","Local vehicles","local"),
        ("future-equipment","Control and research","local"),
        ("future-supply","Facility fittings","local"),
    ):
        cat.category("features",key,title,scale)
    for key,title,pigments,h in (
        ("spaceport","Spaceport and tower",TECH,.66),("uplink","Uplink array",METAL,.75),
        ("elevator","Orbital elevator",METAL,1.12),("reactor","Reactor complex",LIGHT,.86),
        ("extractor","Surface extraction rig",METAL,.73),("floating","Floating station",GLASS,.97),
        ("relay","Shield relay",LIGHT,.82),
    ):
        cat.feature("future-infrastructure",key,title,pigments,h,[installation(key)],
                    part={"drift":.07} if key=="floating" else None)
    cat.feature("future-infrastructure","colony","Arcology complex",METAL,.90,[habitat("arcology"),habitat("arcology",True)])
    cat.feature("future-infrastructure","habitat","Domed settlement",GLASS,.78,[habitat("domes"),habitat("gardens")])
    cat.feature("future-landers","shuttle","Survey shuttle",TECH,.76,[world_vehicle("shuttle")])
    cat.layer("features")["types"][-1]["local_art"]=dict(height=3.2,
        variants=[[dict(sprite=cat.sprite("shuttle-overhead",vehicle("shuttle")))]])
    cat.feature("future-landers","anomaly","Spatial anomaly",palette("#9489b3 #545975 #bfe1d6","Field|Stone|Light"),.91,[anomaly()])
    cat.layer("features")["types"][-1]["local_art"]=dict(height=1.65,
        variants=[[dict(sprite=cat.sprite("anomaly-overhead",projection()),spin=.019)]])
    for key,title,h in (
        ("rover","Survey rover",2.23),("hover","Hovercar",2.24),("speeder","Speeder",1.42),
        ("cargo","Cargo sled",2.04),("drone","Scout drone",.76),
    ):
        art=[vehicle(key),vehicle(key,True)] if key in ("rover","hover","speeder") else [vehicle(key)]
        cat.feature("future-vehicles",key,title,TECH,h,art,part={"fly":.13} if key=="drone" else None)
    # Plan 78: alien growth covers ground: scenery painted one a tile (its sprites keep their feature names)
    cat.category("scenery","future-growth","Alien growth","local",per_tile=1)
    cat.one_a_tile("future-growth","tree","Bioluminescent tree",FLORA,1.88,[biosphere("tree"),biosphere("tree",True)],
               jitter=.3,sway=.49,short=(biosphere("roots"),.38))
    cat.one_a_tile("future-growth","fans","Alien fan cluster",FLORA,.67,[biosphere("fan")],jitter=.3)
    cat.one_a_tile("future-growth","outcrop","Radiant mineral outcrop",MINERALS,.77,[biosphere("minerals"),biosphere("minerals",True)],jitter=.3)
    cat.feature("future-supply","landing","Service landing pad",TECH,3.48,[landing()])
    cat.feature("future-supply","airlock","Airlock doorway",LIGHT,.65,[gate(),gate(raised=True)],short=(gate(short=True),.42))
    for key,title,h in (("crates","Sealed cargo crates",.64),("pylon","Illuminated power pylon",1.03),("scrap","Wrecked hull plating",.53)):
        # The placed wreck has a wider silhouette than a brush of scattered scrap.
        name="wreck" if key=="scrap" else key
        cat.feature("future-supply",name,title,LIGHT,h,[cargo_props(key,True)])
    for key,title,h in (
        ("console","Operations console",.66),("terminal","Standing terminal",.81),("rack","Server rack",1.06),
        ("tank","Specimen chamber",.95),("pod","Cryosleep pod",.62),("bed","Medical bay pod",.66),
        ("fabricator","Fabrication station",1.04),("core","Reactor core",.94),
    ):
        art = [electronics(key), electronics(key,True)] if key=="pod" else [electronics(key)]
        extra={"short":(electronics(key,True),.45)} if key=="rack" else {}
        cat.feature("future-equipment",key,title,LIGHT,h,art,**extra)
    projection_frames = cat.variations("projection",[projection(),projection(True)])
    cat.feature("future-equipment","hologram","Hologram table",LIGHT,.59,[electronics("projector")],
                attachments=[dict(sprite=projection_frames[0],frames=projection_frames,at=[0,0],size=1.15,fps=2.4)])


def atmosphere(cat):
    cat.category("effects","future-atmosphere","Future atmosphere")
    for key,title,colors,particle,scale in (
        ("plasma","Plasma motes","#9fd1cb #687d9e #c9ebd5",
         dict(shape="mote",density=11,size=[.015,.041],lift=[.04,.30],motion="wander",amount=.25,speed=.56,glow=True,opacity=.87),None),
        ("spores","Floating spores","#b6bd9a #637d70 #dfe4b2",
         dict(shape="spark",density=6,size=[.015,.042],lift=[.03,.12],motion="rise",amount=.39,speed=.22,night=True,glow=True,opacity=.75),None),
        ("vapor","Condensing coolant","#acd0ce #7d9eaa #d1e7de",
         dict(shape="puff",density=5,size=[.081,.185],stretch=1.6,lift=[.01,.10],motion="drift",amount=.32,speed=.19,opacity=.55),None),
        ("beacon","Pulsing bay beacons","#9bd8c3 #68799c #d9eac0",
         dict(shape="glow",density=2,size=[.024,.049],lift=[.01,.05],motion="pulse",speed=.44,glow=True,opacity=.8),"local"),
        ("charged","Electrostatic sparks","#c0b3eb #737397 #e3f1e7",
         dict(shape="spark",density=6,size=[.022,.042],lift=[.05,.10],motion="fall",amount=.31,speed=.89,glow=True,opacity=.92),"local"),
    ):
        cat.add("effects","future-atmosphere",f"effect.future-{key}",title,palette(colors,"Tint|Shade|Light"),
                {"particles":[particle]},**({"map_kinds":[scale]} if scale else {}))


def catalogue():
    cat=Catalogue("future","future")
    surfaces(cat)
    networks(cat)
    scenery(cat)
    landmarks(cat)
    atmosphere(cat)
    return cat
