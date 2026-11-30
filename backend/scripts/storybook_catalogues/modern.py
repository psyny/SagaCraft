"""Modern world infrastructure and local streets, yards and interiors."""

from storybook_catalogues.catalogue import Catalogue, palette, pattern
from storybook_catalogues.modern_landmarks import district, facility, rotor, solar, wind_tower
from storybook_catalogues.modern_props import ship
from storybook_catalogues.overhead_modern import industrial_prop, indoors, street_fixture, vehicle, vessel

CONCRETE = palette("#a6a49a #68675f #ccc7b2", "Concrete|Joints|Edges")
STEEL = palette("#929e9d #51565b #c9bb94", "Metal|Shade|Trim")
GLASS = palette("#99b4b6 #5a6972 #e3ddba", "Glass|Frame|Reflections")
ASPHALT = palette("#7d7f73 #4b4e43 #e0d2ac", "Surface|Edge|Markings")
RESIDENTIAL = palette("#cebb9e #7b6760 #b77960", "Walls|Shade|Roof and light")
COMMERCIAL = palette("#97a0a0 #5b6872 #e0cb9f", "Facade|Shade|Light")
RAIL = palette("#968575 #414849 #d0c19b", "Ballast|Rails|Sleepers")
VEHICLE = palette("#a55649 #48565d #cfba91", "Body|Glass and shade|Trim")


def surfaces(cat):
    cat.category("terrain","modern-world-ground","Built districts","world")
    cat.category("terrain","modern-paving","Paving and yards","local")
    cat.category("terrain","modern-interiors","Modern floors","local")
    layers = (
        ("urban","Urban blocks","modern-world-ground","#b6aa94 #777768 #c9bba1", True,
         [pattern("tiles","b",.18,.36,.36,.51),pattern("flecks","c",.036,.44,.42,.20)]),
        ("fill","Reclaimed industrial land","modern-world-ground","#aba08c #716d60 #c3b293", False,
         [pattern("cobbles","b",.14,.63,.55,.50),pattern("stipple","c",.061,.49,.47,.38)]),
        ("asphalt","Aged asphalt","modern-paving","#777973 #545650 #a9a795",True,
         [pattern("flecks","b",.042,.61,.55,.40),pattern("cracks","c",.48,.18,.42,.45)]),
        ("sidewalk","Sidewalk slabs","modern-paving","#bab4a5 #838075 #d5cfb9",True,
         [pattern("tiles","b",.33,.08,.43,.57)]),
        ("ballast","Rail ballast","modern-paving","#9a8d7b #625c50 #b5a893",False,
         [pattern("cobbles","b",.073,.67,.56,.67)]),
        ("yard","Concrete yard","modern-paving","#a5a49a #70736c #c4c1b1",True,
         [pattern("tiles","b",.56,.07,.42,.49),pattern("stipple","c",.050,.71,.37,.24)]),
        ("carpet","Office carpet","modern-interiors","#8e8f7f #61645c #aeaa90",True,
         [pattern("stipple","c",.031,.76,.68,.53),pattern("flecks","b",.059,.41,.41,.28)]),
        ("linoleum","Checker linoleum","modern-interiors","#acb2a2 #626f67 #d8cfb3",True,
         [pattern("tiles","b",.21,.85,.53,.53)]),
        ("ceramic","Ceramic floor","modern-interiors","#c5bcad #7d7b72 #e0d1ba",True,
         [pattern("tiles","b",.28,.16,.49,.70)]),
        ("screed","Workshop screed","modern-interiors","#9b9490 #66656a #bdb4a6",True,
         [pattern("flecks","b",.034,.64,.31,.35),pattern("cracks","c",.52,.25,.33,.32)]),
    )
    for key,title,category,colors,square,patterns in layers:
        cat.add("terrain",category,f"ground.modern-{key}",title,palette(colors,"Surface|Joints|Grain"),
                dict(grid_edges=square,patches=.26,patterns=patterns))


def networks(cat):
    cat.category("routes","modern-transit","Modern streets and transit")
    for key,title,look,width,pigments,scales in (
        ("avenue","Divided avenue","highway",.116,ASPHALT,["world"]),
        ("street","Marked street","highway",.113,ASPHALT,["local"]),
        ("cycle","Cycle lane","paved",.047,palette("#83927e #647163 #c5ca9c","Surface|Joint|Lines"),["local"]),
        ("freight-rail","Freight rail","rail",.074,RAIL,["world","local"]),
        ("tram","Street tram tracks","rail",.094,palette("#a19b8c #565952 #c5ae91","Trackbed|Steel|Sleepers"),["local"]),
        ("runway","Runway strip","highway",.14,palette("#666a65 #424847 #f0dec0","Tarmac|Edge|Markings"),["world","local"]),
        ("drain","Roadside drain","dry_wash",.058,CONCRETE,["local"]),
    ):
        cat.add("routes","modern-transit",f"road.modern-{key}",title,pigments,dict(look=look,width=width,wobble=.02),
                kind="road",map_kinds=scales)
    cat.category("boundaries","modern-boundaries","Modern barriers")
    for key,title,look,h,w,pigments,low,scale in (
        ("mesh","Chain-link fence","mesh",.49,.040,STEEL,.22,["local"]),
        ("divider","Concrete sound barrier","concrete",.52,.122,CONCRETE,.24,["world","local"]),
        ("rail","Metal guardrail","fence",.28,.047,STEEL,.13,["world","local"]),
        ("glass","Glass partition","glass",.55,.075,GLASS,.24,["local"]),
        ("brick","Cinder-block wall","concrete",.44,.096,palette("#98958a #6e6a65 #c0baa4","Block|Mortar|Cap"),.20,["local"]),
    ):
        cat.add("boundaries","modern-boundaries",f"wall.modern-{key}",title,pigments,
                dict(look=look,height=h,thickness=w,short={"height":low},falls=False),map_kinds=scale)


def scenery(cat):
    cat.category("scenery","modern-districts","Urban and industrial districts","world",per_tile=28)
    cat.category("scenery","modern-clutter","Street and yard clutter","local",per_tile=24)
    for key,title,pigments,spacing,h in (
        ("suburb","Suburban houses",RESIDENTIAL,.49,(.22,.36)),
        ("apartments","Apartment blocks",COMMERCIAL,.47,(.32,.52)),
        ("office","Office towers",COMMERCIAL,.63,(.41,.63)),
        ("warehouses","Warehouse district",STEEL,.52,(.27,.37)),
        ("solar","Solar panel rows",palette("#657c88 #3f515b #99acac","Panels|Posts|Rims"),.55,(.20,.31)),
    ):
        drawings = [solar(),solar(True)] if key=="solar" else [district(key),district(key,True)]
        cat.scenery("modern-districts",key,title,pigments,drawings,spacing,h)
    for key,title,pigments,spacing,h in (
        ("cones","Roadwork cones",palette("#c67550 #645340 #f0d5a7","Cone|Base|Stripe"),.51,(.11,.18)),
        ("pallets","Pallet stacks",palette("#af8f67 #635044 #c7ac7f","Wood|Shade|Ribs"),.59,(.13,.24)),
        ("tyres","Scrapped tyres",palette("#73736c #414745 #9a9684","Rubber|Shade|Edges"),.56,(.10,.21)),
        ("bollards","Road bollards",palette("#8a8980 #5e5f58 #dbc58a","Post|Shade|Bands"),.58,(.14,.25)),
        ("planters","Planted tubs",palette("#aaa292 #6b655a #768b60","Pot|Shade|Leaves"),.64,(.21,.35)),
    ):
        figure=street_fixture if key in ("bollards","planters") else industrial_prop
        brush_key = "pallet-stacks" if key=="pallets" else key
        cat.scenery("modern-clutter",brush_key,title,pigments,[figure("planter" if key=="planters" else key)],spacing,h)


def features(cat):
    for key,title,scale in (
        ("modern-world-sites","Regional infrastructure","world"),
        ("modern-vessels","Modern vessels",None),
        ("modern-vehicles","Vehicles","local"),
        ("modern-street","Street fixtures","local"),
        ("modern-industrial","Workshop and freight","local"),
        ("modern-furnishings","Modern furnishings","local"),
    ):
        cat.category("features",key,title,scale)
    for key,title,pigments,h in (
        ("tanks","Tank farm",STEEL,.65),("plant","Power station",CONCRETE,.81),
        ("silos","Grain terminal",STEEL,.79),("port","Cargo port",palette("#bd976b #646364 #c3b6a0","Cranes|Shade|Quay and lights"),.71),
        ("airfield","Airfield and control tower",ASPHALT,.68),("junction","Grade-separated interchange",ASPHALT,.54),
        ("station","Regional rail station",COMMERCIAL,.55),("stadium","Open stadium",CONCRETE,.57),("quarry","Open-pit quarry",CONCRETE,.53),
    ):
        cat.feature("modern-world-sites",key,title,pigments,h,[facility(key)])
    blade = cat.sprite("turbine-rotor",rotor())
    cat.feature("modern-world-sites","turbine","Wind turbine",palette("#d2c8b6 #737975 #e2d3b6","Mast|Shade|Blades and light"),.91,
                [wind_tower()],attachments=[dict(sprite=blade,at=[.0,-.76],size=.86,spin=.12)])
    wake={"sprite":"fantasy-wake","frames":["fantasy-wake","fantasy-wake-alternate"],"at":[-.67,.03],
          "size":.68,"fps":2,"colors":["#d7e9e4","#88a9a8","#b8d3d2"]}
    for key,title,h in (("freighter","Container freighter",.68),("ferry","Passenger ferry",.58)):
        cat.feature("modern-vessels",key,title,RESIDENTIAL,h,[ship(key)],attachments=[wake])
        hull = cat.sprite(f"{key}-overhead",vessel(key))
        cat.layer("features")["types"][-1]["local_art"] = dict(height=1.35 if key=="freighter" else 1.02,
            variants=[[dict(sprite=hull),{**wake,"at":[-1.12,.02],"size":.72}]])
    for key,name,h in (
        ("sedan","Sedan",2.38),("compact","Compact car",2.10),("pickup","Pickup truck",2.76),("van","Delivery van",2.65),
        ("truck","Box truck",3.42),("bus","City bus",3.92),("train","Tram car",4.03),("forklift","Forklift",1.38),
    ):
        art = [vehicle(key),vehicle(key,True)] if key in ("sedan","compact","van","pickup") else [vehicle(key)]
        cat.feature("modern-vehicles",key,name,VEHICLE,h,art)
    for key,title,pigments,h in (
        ("streetlight","Streetlight",palette("#8b918c #4f5858 #ffdd9e","Post|Shade|Light"),.82),
        ("stop","Bus shelter",GLASS,1.13),("bench","Park bench",STEEL,.72),
        ("planter","Stone planter",palette("#c1b39a #716759 #81975d","Stone|Shade|Leaves"),.54),
        ("crosswalk","Painted crosswalk",ASPHALT,1.31),("dumpster","Street dumpster",STEEL,.81),("fountain","Public fountain",CONCRETE,1.37),
    ):
        cat.feature("modern-street",key,title,pigments,h,[street_fixture(key),street_fixture(key,True)] if key=="dumpster" else [street_fixture(key)])
    for key,title,pigments,h in (
        ("container","Shipping container",VEHICLE,1.27),("pallets","Freight pallets",RESIDENTIAL,.67),
        ("concrete","Portable concrete dividers",CONCRETE,.46),
        ("generator","Ventilated generator cabinet",STEEL,.71),("utility","Utility cabinet",STEEL,.81),
    ):
        cat.feature("modern-industrial",key,title,pigments,h,[industrial_prop(key),industrial_prop(key,True)] if key=="container" else [industrial_prop(key)])
    for key,title,h in (("desk","Office desk",.68),("counter","Checkout counter",.62),("bed","Hospital bed",.62),
                        ("sofa","Upholstered sofa",.59),("rack","Warehouse shelving",1.03),("vending","Vending machine",.91)):
        extra={"short": (indoors("rack",True),.44)} if key=="rack" else {}
        cat.feature("modern-furnishings",key,title,COMMERCIAL,h,[indoors(key)],**extra)


def effects(cat):
    cat.category("effects","modern-atmosphere","Industrial atmosphere")
    for key,title,colors,particle,scale in (
        ("steam","Vent steam","#d3d3c6 #a8aeab #eeebe1",
         dict(shape="puff",density=4,size=[.074,.17],stretch=1.22,lift=[.04,.11],motion="rise",amount=.44,speed=.28,opacity=.59),None),
        ("exhaust","Industrial exhaust","#737a79 #4c5453 #a1a297",
         dict(shape="puff",density=5,size=[.10,.24],stretch=1.9,lift=[.09,.27],motion="rise",amount=.64,speed=.23,opacity=.54),None),
        ("marker","Street marker lights","#e1b879 #96775c #ffe1a1",
         dict(shape="mote",density=3,size=[.013,.027],lift=[.05,.11],motion="pulse",amount=.13,speed=.61,opacity=.90,night=True,glow=True),"local"),
        ("dust","Construction dust","#baad90 #8f826d #d5ccb5",
         dict(shape="puff",density=3,size=[.094,.18],stretch=2.2,lift=[.02,.06],motion="drift",amount=.38,speed=.17,opacity=.39),"local"),
    ):
        cat.add("effects","modern-atmosphere",f"effect.modern-{key}",title,palette(colors,"Tint|Shade|Light"),{"particles":[particle]},
                **({"map_kinds":[scale]} if scale else {}))


def catalogue():
    cat=Catalogue("modern","modern")
    surfaces(cat)
    networks(cat)
    scenery(cat)
    features(cat)
    effects(cat)
    return cat
