"""Fantasy's encounter scale, from woodland clearings to dungeons and furnished rooms."""

from storybook_catalogues.catalogue import Catalogue, palette, pattern
from storybook_catalogues.overhead_props import beam_steps, doorway, fixture, furnishing, shelter, supplies
from storybook_catalogues.overhead_nature import brush, log, rock_outcrop, stump
from storybook_catalogues.overhead_shared import add_shared_views

WOOD = palette("#ac8252 #604736 #d2b181", "Wood|Shade|Grain")
STONE = palette("#a79c86 #6c6257 #c9b897", "Stone|Shade|Edges")
IRON = palette("#909097 #4b4b56 #c3b7a6", "Iron|Shade|Fittings")
CLOTH = palette("#b76547 #704839 #e9cda3", "Cloth|Shade|Trim")
LEAVES = palette("#819355 #4c6948 #ac855a", "Leaves|Shade|Wood")
WATER = palette("#91c2c5 #456f7d #def0e5", "Water|Banks|Ripples")
MOSS_ROCK = palette("#a79c86 #6c6257 #82905a", "Rock|Fissures|Moss")
SHALE = palette("#8f8d92 #58565c #b1ad9a", "Stone|Fissures|Edges")
ALL_THEMES = ["fantasy", "modern", "future"]
CANOPIES = {
    "oak": ("canopy-oak", "canopy-oak-ochre"),
    "pine": ("canopy-pine", "canopy-cedar"),
    "birch": ("canopy-birch", "canopy-birch-copper"),
    "willow": ("canopy-willow",),
    "palm": ("canopy-palm",),
    "snag": ("canopy-snag",),
}


def painted(key):
    return f"local-painted-{key}"


def ground(cat):
    cat.category("terrain", "local-floors", "Room floors", "local")
    cat.category("terrain", "local-ground", "Outdoor footing", "local")
    cat.category("terrain", "local-rock", "Bedrock and scree", "local")
    for key, name, colors, marks in (
        ("glade", "Sunlit glade", "#8d9d58 #536741 #b9bd70",
         [pattern("strokes","b",.14,.51,.30,.59), pattern("flecks","c",.072,.50,.53,.33)]),
        ("forest", "Deep forest floor", "#647951 #3d5541 #9c995b",
         [pattern("tufts","b",.22,.42,.55,.62), pattern("flecks","c",.090,.51,.41,.40)]),
        ("turf", "Scrubby turf", "#788564 #52583e #a4a16c",
         [pattern("stipple","b",.086,.68,.57,.33), pattern("strokes","c",.19,.56,.65,.41)]),
    ):
        cat.add("terrain","local-ground",f"ground.local-{key}",name,palette(colors,"Ground|Undergrowth|Sunlight"),
                dict(edge="turf",patches=.73,patterns=marks),themes=ALL_THEMES)
    for key, name, pigments, scale, patch in (
        ("strata", "Fractured limestone bedrock", STONE, .70, .29),
        ("shale", "Split slate pavement", SHALE, .53, .24),
        ("moss-shelf", "Mossy rock shelf", MOSS_ROCK, .84, .53),
    ):
        cat.add("terrain","local-rock",f"ground.local-{key}",name,pigments,
                dict(patches=patch,patterns=[pattern("strata","b",scale,1,.64,.92),
                                             pattern("flecks","c",.096,.47,.66,.46)]),themes=ALL_THEMES)
    for key, title, category, colors, patterns in (
        ("dungeon", "Uneven dungeon slabs", "local-floors", "#aba089 #6e6657 #bdb49b",
         [pattern("tiles","b",.48,0,.56,.65), pattern("flecks","c",.044,.43,.35,.20)]),
        ("planks", "Wide timber boards", "local-floors", "#b28b60 #796044 #cfab7a",
         [pattern("boards","b",.17,.88,.4,.70)]),
        ("crypt", "Worn crypt mosaic", "local-floors", "#8f918e #625b64 #c5b3a3",
         [pattern("tiles","b",.24,1,.55,.66), pattern("flecks","c",.058,.56,.5,.36)]),
        ("cottage", "Hearth brick", "local-floors", "#b08061 #745642 #cbaa88",
         [pattern("bricks","b",.22,1,.61,.62), pattern("stipple","c",.046,.5,.45,.22)]),
        ("clay", "Packed courtyard clay", "local-ground", "#b59269 #806448 #c6ad80",
         [pattern("flecks","b",.065,.67,.53,.38), pattern("cracks","c",.46,.18,.26,.32)]),
        ("gravel", "Fine gravel path", "local-ground", "#b6a88e #746c5d #ccc1a7",
         [pattern("flecks","b",.047,.68,.32,.53), pattern("stipple","c",.062,.83,.42,.44)]),
        ("moss", "Mossy flagstones", "local-ground", "#a29f7c #64744b #c9bf9c",
         [pattern("tiles","b",.41,.32,.61,.62), pattern("flecks","b",.07,.62,.43,.48)]),
        ("leaf-loam", "Leaf-covered loam", "local-ground", "#9c815c #664e37 #c99b62",
         [pattern("flecks","c",.079,.72,.52,.55), pattern("stipple","b",.055,.55,.64,.39)]),
        ("shingle", "Riverside shingle", "local-ground", "#b7ad97 #7c7768 #d0c5a5",
         [pattern("cobbles","b",.103,.62,.68,.59), pattern("flecks","c",.043,.56,.43,.22)]),
    ):
        cat.add("terrain", category, f"ground.local-{key}", title, palette(colors, "Surface|Joints|Grain"),
                dict(patches=.35, patterns=patterns, grid_edges=category=="local-floors"),
                themes=["fantasy", "modern", "future"] if key in ("gravel","clay","shingle") else ["fantasy"])


def connections(cat):
    cat.category("routes", "local-passages", "Paths and passages", "local")
    for key, name, kind, look, w, pigments in (
        ("woodland","Broad woodland path","road","dirt",.27,palette("#b79b6a #786548 #d6bc83","Trail|Verge|Worn earth")),
        ("walkway","Paved walkway","road","paved",.21,STONE),
        ("boards","Timber footbridge","road","rope_bridge",.19,WOOD),
        ("runnel","Shallow runnel","river","river",.13,WATER),
        ("creek","Woodland creek","river","river",.28,WATER),
        ("gully","Eroded ditch","road","dry_wash",.21,STONE),
        ("stairs","Continuous stone steps","road","mountain_steps",.21,STONE),
    ):
        cat.add("routes", "local-passages", f"{kind}.local-{key}", name, pigments, dict(look=look, width=w, wobble=.18), kind=kind)
    cat.category("boundaries", "local-walls", "Local walls and partitions", "local")
    for key, title, look, h, width, pigments, short in (
        ("ashlar", "Dressed dungeon wall", "stone", .54, .105, STONE, .21),
        ("brick", "Interior brick wall", "brick", .49, .079, palette("#b87d63 #795545 #d5aa8d","Brick|Mortar|Coping"), .20),
        ("timber", "Timber stockade", "palisade", .52, .088, WOOD, .23),
        ("iron", "Iron railings", "fence", .37, .043, IRON, .17),
        ("ruin", "Broken masonry wall", "stone", .31, .10, STONE, .14),
        ("hedge", "High garden hedge", "hedge", .42, .152, LEAVES, .17),
    ):
        art = dict(look=look, height=h, thickness=width, short={"height": short}, falls=False)
        if key == "ruin":
            art["gaps"] = .32
        cat.add("boundaries", "local-walls", f"wall.local-{key}", title, pigments, art,
                themes=["fantasy","modern"] if key in ("iron","hedge","brick","ruin") else ["fantasy"])
    cat.category("boundaries","local-ledges","Rock ledges and cuts","local")
    for key,title,look,reach,pigments in (
        ("mossy-ledge","Layered mossy escarpment","slope",1.10,MOSS_ROCK),
        ("slate-ledge","Fractured slate ledge","cliff",.59,SHALE),
        ("stream-bank","Low broken stream bank","slope",.26,palette("#999178 #64604e #879560","Bank|Fissures|Turf")),
    ):
        art = dict(look=look,height=min(.60,reach),thickness=.12,falls=True)
        if look == "slope":
            art["run"] = reach
        cat.add("boundaries","local-ledges",f"wall.local-{key}",title,pigments,art,themes=ALL_THEMES)


def vegetation(cat):
    cat.category("scenery", "local-understory", "Vegetation and wet ground", "local", per_tile=32)
    cat.category("scenery", "local-debris", "Ground clutter", "local", per_tile=32)
    cat.category("scenery","local-rock-fields","Large rock formations","local",per_tile=3)
    cat.category("scenery","local-groves","Woodland canopy","local",per_tile=3)
    for key,name,pigments,cutouts in (
        ("boulder-field","Mossy boulder field",MOSS_ROCK,["mossy-boulders","limestone-shelf"]),
        ("stone-shelf","Interlocking limestone shelves",STONE,["limestone-shelf","shale-outcrop"]),
        ("slate-field","Shale slabs and loose scree",SHALE,["shale-outcrop","limestone-shelf"]),
    ):
        cat.scenery("local-rock-fields",key,name,pigments,[painted(n) for n in cutouts],1.17,(1.02,1.57),
                    keep=.94,jitter=.62)
        cat.layer("scenery")["types"][-1]["themes"] = ALL_THEMES
    for species,name,colors in (
        ("oak","Broadleaf canopy","#8e9d58 #566b44 #a87850"),
        ("pine","Fir and pine canopy","#6d8b58 #425e47 #88623f"),
        ("birch","Golden birch canopy","#a1a864 #698054 #dbd2b9"),
    ):
        key = f"{species}-grove"
        cat.scenery("local-groves",key,name,palette(colors,"Canopy|Shade|Bark"),[painted(n) for n in CANOPIES[species]],1.75,(1.34,2.07),
                    keep=.9,jitter=.68,sway=.25)
        thicket = cat.layer("scenery")["types"][-1]
        thicket["themes"] = ALL_THEMES
        thicket["art"]["short"] = dict(sprite=cat.sprite(f"{key}-short",stump(species)),height=.44)
    for key, name, colors, spacing, h, category in (
        ("fern","Fern clumps","#6b8752 #496149 #9eac69",.55,(.27,.54),"local-understory"),
        ("bramble","Bramble and berries","#748253 #4e6242 #ab6e58",.63,(.34,.62),"local-understory"),
        ("flowers","Wildflower stems","#758c58 #4d624a #dcac9e",.31,(.11,.20),"local-understory"),
        ("reeds","Bankside cattails","#89925d #596946 #926841",.36,(.16,.30),"local-understory"),
        ("lilies","Floating lily pads","#768c58 #4f705d #e5a7a7",.37,(.08,.15),"local-understory"),
        ("litter","Fallen leaves","#a58455 #6d5942 #c59c64",.31,(.071,.12),"local-debris"),
        ("gravel","Loose stones","#aaa187 #74695e #c1b79c",.42,(.13,.28),"local-debris"),
        ("rubble","Broken masonry","#aaa395 #71675c #c7baa6",.59,(.23,.43),"local-debris"),
        ("bones","Scattered bones","#d9cbb2 #897a68 #eee1bd",.46,(.09,.17),"local-debris"),
        ("puddles","Rain puddles","#91aeb2 #5f7785 #d2e1da",.48,(.12,.30),"local-debris"),
    ):
        raster = {"fern": "fern-rosette", "bramble": "berry-thicket"}.get(key)
        alternate = painted("huckleberry") if key=="bramble" else brush(key,True)
        cat.scenery(category,key,name,palette(colors,"Main|Shade|Detail"), [painted(raster) if raster else brush(key), alternate], spacing,h,
                    sway=.4 if key in ("fern","flowers","reeds") else 0)
        if key in ("fern","flowers","reeds","lilies","litter","gravel","puddles","rubble"):
            cat.layer("scenery")["types"][-1]["themes"] = ["fantasy","modern","future"]
    cat.scenery("local-understory","fungi","Woodland mushrooms",palette("#a46754 #70463f #e5c99e","Caps|Shade|Stems"),
                [brush("fungi")], .56, (.18,.36))
    cat.scenery("local-debris","crystals","Loose crystal clusters",palette("#ad90b4 #685a80 #e6c5d2","Crystal|Shade|Highlights"),
                [brush("crystals"),brush("crystals",True)], .59, (.21,.37))


def furnishings(cat):
    cat.category("scenery", "local-trees", "Trees and rocks", "local", per_tile=1)
    for key, name, colors, h in (
        ("oak","Spreading oak","#8e9d58 #566b44 #a87850",2.08),
        ("pine","Pine crown","#6d8b58 #425e47 #88623f",1.83),
        ("birch","Golden birch","#a1a864 #698054 #dbd2b9",1.71),
        ("willow","Weeping willow","#94a35c #58744e #987657",1.91),
        ("palm","Fan palm","#739857 #456d4d #ab8859",1.62),
        ("snag","Dead snag","#8c9474 #656455 #a4896d",1.17),
    ):
        cat.one_a_tile("local-trees", key, name, palette(colors,"Leaves|Shade|Bark"), h,
                   [painted(name) for name in CANOPIES[key]], jitter=.3, sway=.3 if key != "snag" else 0,
                   short=(stump(key), .55 if key == "oak" else .43))
    cat.one_a_tile("local-trees","stump","Old tree stump",LEAVES,.55,[painted("rooted-stump"),painted("cut-stump")],jitter=.3)
    cat.one_a_tile("local-trees","log","Fallen log",WOOD,.63,[log(),log(True)],jitter=.3)
    cat.one_a_tile("local-trees","boulder","Large outcrop",STONE,1.48,[painted("mossy-boulders")],jitter=.3,
               short=(rock_outcrop(True),.72))
    cat.one_a_tile("local-trees","low-rock","Low rock shelf",STONE,.83,[painted("limestone-shelf")],jitter=.3)
    cat.one_a_tile("local-trees","rock-mass","Massive shale formation",SHALE,2.33,
               [painted("shale-outcrop"), rock_outcrop(False,True)],jitter=.3)
    for item in cat.layer("scenery")["types"]:
        if item["category"] == "local-trees":
            item["themes"] = ALL_THEMES

    for category, name in (("local-furniture","Room furnishings"),
                           ("local-structures","Doors, steps and shelters"),("local-sites","Sites and fixtures")):
        cat.category("features",category,name,"local")
    for key,title,pigments,h in (
        ("table","Heavy wooden table",WOOD,1.39), ("bench","Wooden bench",WOOD,.94), ("bed","Bed and blankets",CLOTH,1.78),
        ("shelves","Bookshelves",WOOD,1.15), ("throne","Carved throne",CLOTH,1.05), ("carpet","Woven carpet",CLOTH,1.16),
        ("altar","Stone altar",STONE,.96),
    ):
        options = {"short": (furnishing("shelves-low"), .38)} if key == "shelves" else {}
        cat.feature("local-furniture",key,title,pigments,h,
                    [furnishing(key),furnishing(key,True)] if key not in ("bench","throne") else [furnishing(key)], **options)
    cat.category("scenery", "local-supplies", "Supplies and remains", "local", per_tile=1)
    for key,title,h in (("barrels","Coopered barrels",.62),("crates","Wooden crates",.78),
                        ("sacks","Sacks and bundles",.51),("chest","Ironbound chest",.58)):
        if key == "chest":
            cat.feature("local-furniture",key,title,WOOD,h,[supplies(key),supplies(key,True)])
        else:
            cat.one_a_tile("local-supplies",key,title,WOOD,h,[supplies(key),supplies(key,True)],jitter=.25)
    cat.feature("local-structures","door","Planked doorway",WOOD,1.04,[doorway("door"),doorway("door",True)])
    cat.feature("local-structures","grate","Iron grate doorway",IRON,1.02,[doorway("grate"),doorway("grate",True)])
    cat.feature("local-structures","arch","Stone archway",STONE,1.08,[doorway("archway")])
    cat.feature("local-structures","stairs","Stone stair flight",STONE,.76,[beam_steps("stairs")])
    cat.feature("local-structures","platform","Timber footbridge",WOOD,.67,[beam_steps("bridge")])
    cat.feature("local-structures","stall","Market stall",CLOTH,1.56,[shelter("stall"),shelter("stall",True)])
    cat.feature("local-structures","tent","Canvas field tent",CLOTH,1.68,[shelter("tent"),shelter("tent",True)])
    for key,title,pigments,h in (
        ("lantern","Lantern post",palette("#ac8358 #614333 #ffd394","Post|Shade|Light"),1.17),
        ("torch","Torch stand",palette("#9e855e #564539 #ffc15d","Metal|Shade|Fire"),1.06),
        ("well","Roofed well",STONE,.86),("fountain","Carved fountain",STONE,.82),
        ("grave","Old gravestones",STONE,.64),("sarcophagus","Stone sarcophagus",STONE,.70),
        ("debris","Debris and broken timber",WOOD,.45),
    ):
        if key in ("grave", "debris"):
            # (gravestones stand in rows: hardly off their tile's centre)
            cat.one_a_tile("local-supplies",key,title,pigments,h,[fixture(key)],jitter=.06 if key == "grave" else .35)
            continue
        part = {"flame": {"at":[0,.02],"size":.26,"sparks":2}} if key == "torch" else None
        cat.feature("local-sites",key,title,pigments,h,[fixture(key)],part=part)


def effects(cat):
    cat.category("effects", "local-ambient", "Local atmosphere", "local")
    for key, title, colors, particle in (
        ("dust","Dust motes","#d9c2a1 #b5a082 #eee0c2",
         dict(shape="mote",density=12,size=[.014,.032],lift=[.04,.27],motion="wander",amount=.14,speed=.41,opacity=.73)),
        ("low-fog","Creeping ground fog","#c8c9c1 #9ea9a6 #f2ebe1",
         dict(shape="puff",density=4,size=[.10,.19],stretch=3.2,lift=[.02,.10],motion="drift",amount=.35,speed=.15,opacity=.44)),
        ("candle","Candle sparks","#ffd792 #b47747 #fff1cb",
         dict(shape="spark",density=5,size=[.016,.039],lift=[.04,.10],motion="rise",amount=.33,speed=.53,night=True,glow=True)),
        ("pollen","Pollen in the glade","#ebd096 #b8aa76 #fff1ba",
         dict(shape="mote",density=8,size=[.018,.039],lift=[.08,.33],motion="wander",amount=.20,speed=.36,opacity=.77)),
    ):
        cat.add("effects","local-ambient",f"effect.local-{key}",title,palette(colors,"Light|Shade|Core"),
                {"particles":[particle]}, themes=["fantasy","modern","future"] if key in ("dust","low-fog","pollen") else ["fantasy"])


def catalogue():
    cat = Catalogue("local", "fantasy")
    ground(cat)
    connections(cat)
    vegetation(cat)
    furnishings(cat)
    effects(cat)
    add_shared_views(cat)
    return cat
