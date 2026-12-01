"""A random environment described in words (plan 93): what the DM says or types, in English or Brazilian Portuguese,
read into the matrix's eight choices and refinements (`efx_random.TAGS`). Pure and deterministic: no model.

- The text is normalised (case, accents, punctuation; clause marks kept) into words.
- A curated lexicon of phrases (both languages; `*` ends a word's stem, plurals are allowed) is matched, longest first
  and exact forms before plurals, each word used once ("thunder and lightning" before "lightning").
- Each phrase gives points to rows' options (3: the thing itself, 2: a strong cue, 1: a hint) and refinements.
- A phrase after a negation in its clause ("no", "without"; "sem", "não") gives its negated meaning when it has one
  ("no lightning" → no_lightning, "sem nuvens" → a clear sky); otherwise it counts against what it would give.
- A row's option is the one with the most points; a tie goes to the more specific phrase ("Miami vice" over "neon"),
  then to the one said last (a scale, Energy, takes the middle of its tied options). A row nothing spoke of keeps the
  DM's previous choice (or a default). Of two refinements that clash, the one said last stays.
"""
from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass, field
from typing import Any

from domain import efx_random

LANGUAGES = ("en", "pt")
DEFAULTS = {"setting": "fantasy", "place": "countryside", "palette": "natural", "mood": "calm", "time": "afternoon",
            "weather": "clear", "magic": "mundane", "energy": "gentle"}
MAX_TEXT = 1000

NEGATORS = {"en": {"no", "not", "without", "never", "none", "nor", "zero", "dont", "isnt", "arent", "wont", "cant", "doesnt",
                   "lacking", "minus"},
            "pt": {"sem", "nao", "nenhum", "nenhuma", "nunca", "nem", "jamais", "zero"}}
# A clause ends at punctuation (normalised to "|") and at these
BREAKS = {"but", "though", "although", "however", "mas", "porem", "contudo", "entretanto", "enquanto", "while"}
_EN_WORDS = {"the", "with", "and", "of", "at", "in", "on", "a", "an", "is", "over", "under", "by", "from", "into", "some"}
_PT_WORDS = {"o", "os", "as", "com", "e", "de", "do", "da", "dos", "das", "no", "na", "nos", "nas", "um", "uma", "ao",
             "em", "sobre", "pelo", "pela", "muito", "muita", "cheio", "cheia"}

# Rows that are a scale: a tie between their options is the middle of them
ORDINAL = ("energy",)
# Refinements that can't be together: the one said last stays
CLASHES = [("clear_sky", "cloudy_sky"), ("heavy_rain", "light_rain"), ("heavy_rain", "no_rain"), ("light_rain", "no_rain"),
           ("distant_storm", "heavy_rain"), ("thick_fog", "no_fog"), ("strong_wind", "still_air"), ("full_moon", "no_moon"),
           ("warm_windows", "dark_windows"), ("no_water", "river"), ("no_water", "lake"), ("no_water", "waterfalls"),
           ("no_trees", "palms"), ("no_trees", "pines"), ("palms", "pines"), ("river", "lake"), ("snowy_peaks", "volcano")]
# One kind of cloud, one colour of cloud (and a clear sky has none)
_KINDS = ("wispy_clouds", "fluffy_clouds", "flat_clouds")
_COLOURS = ("clouds_white", "clouds_grey", "clouds_pink", "clouds_purple", "clouds_gold", "clouds_orange", "clouds_red", "clouds_blue")
CLASHES += [(a, b) for group in (_KINDS, _COLOURS) for i, a in enumerate(group) for b in group[i + 1:]]
CLASHES += [("clear_sky", c) for c in _COLOURS + _KINDS]


@dataclass
class _Entry:
    phrases: list[list[str]]
    gives: list[tuple[str, str, int]]
    negated: list[tuple[str, str, int]] = field(default_factory=list)
    lang: str | None = None


def _targets(specs: tuple[str, ...]) -> list[tuple[str, str, int]]:
    out = []
    for spec in specs:
        parts = spec.split(":")
        out.append((parts[0], parts[1], int(parts[2]) if len(parts) > 2 else 1))
    return out


def E(phrases: str, *gives: str, neg: tuple[str, ...] = (), lang: str | None = None) -> _Entry:
    """A lexicon entry: phrases ("a|b c|d*"), what they give ("row:option:points", "tag:key") and, negated, what
    they give instead."""
    return _Entry([normalise(p).split() for p in phrases.split("|") if p.strip()], _targets(gives), _targets(neg), lang)


def normalise(text: str) -> str:
    """Lower case, no accents, clause marks as "|", words only."""
    t = unicodedata.normalize("NFKD", str(text).lower())
    t = "".join(ch for ch in t if not unicodedata.combining(ch))
    t = t.replace("'", "").replace("’", "")
    t = re.sub(r"[.,;:!?()\[\]\"“”…]+", " | ", t)
    t = re.sub(r"[^a-z0-9|*\s]+", " ", t)
    return re.sub(r"\s+", " ", t).strip()


LEXICON: list[_Entry] = [
    # -- Setting
    E("fantasy|fantastic|fantastical|fantasia|fantastico|fantastica|sword and sorcery|espada e feiticaria", "setting:fantasy:3"),
    E("elves|elf|elfos|elfico|elfica|dwarves|anoes|orcs|orc", "setting:fantasy:2"),
    E("fairy tale|fairytale|conto de fadas|contos de fadas|storybook|livro de historias|livro ilustrado|picture book", "setting:fantasy:2", "tag:flat_clouds"),
    E("medieva*|middle ages|idade media|feudal|knight*|cavaleiro*|kingdom*|reino*|peasant*|campones*", "setting:medieval:3"),
    E("ancient|antiquity|antiguidade|classical|roman|romano|romana|greek|grego|grega|egypt*|egito|egipcio*|pharaoh*|farao*|temple ruins|templo antigo", "setting:ancient:3"),
    E("old|antigo|antiga|antigos|antigas", "setting:ancient:1"),
    E("myth*|mitic*|mitolog*|legendary|lendari*|olympus|olimpo|titan*|gods|deuses|deities|divindades", "setting:mythic:3"),
    E("dragon*|dragao|dragoes|griffin*|grifo*|giants|gigantes", "setting:mythic:2"),
    E("modern*|moderno|moderna|contemporary|contemporane*|nowadays|present day|dias de hoje|atualmente", "setting:modern:3"),
    E("skyscraper*|arranha ceu*|arranhaceu*|cars|carros|office*|escritorio*|subway|metro|highway*|rodovia*|apartments|predios|predio", "setting:modern:2", "place:city:2"),
    E("post apocalyptic|postapocalyptic|post apocalypse|pos apocaliptic*|posapocaliptic*|apocalyp*|apocalips*|apocalipt*|wasteland*|terra devastada|terras devastadas|fallout", "setting:post_apocalyptic:3"),
    E("zombie*|zumbi*|nuclear|radioactive|radioativ*|mutant*|mutante*|scavenger*|catador*", "setting:post_apocalyptic:2"),
    E("futur*|sci fi|scifi|science fiction|ficcao cientifica|high tech|alta tecnologia", "setting:future:3"),
    E("cyberpunk", "setting:future:3", "palette:neon:2", "place:city:1"),
    E("robot*|robo|robos|android*|androide*|hologra*|laser*|cyborg*|ciborgue*|spacecraft|space station|estacao espacial", "setting:future:2"),
    E("spaceship*|starship*|nave espacial|naves espaciais|nave*", "setting:future:2", "place:space:2"),
    E("dream*|sonho*|onirico|onirica|surreal*|imaginary|imaginari*|psychedelic|psicodelic*|fever dream|delirio*", "setting:dream:3"),
    # -- Place
    E("city|cities|cidade*|metropolis|metropole*|urban*|urbano|urbana|downtown|centro da cidade|streets|street|rua|ruas|alley*|beco*|rooftops|telhados", "place:city:3"),
    E("town|towns|cidadezinha|burgo", "place:city:2"),
    E("countryside|campo|campos|rural|farm*|fazenda*|sitio|meadow*|prado*|pasture*|pasto*|field*|plains|planicie*|valley*|vale|vales", "place:countryside:3"),
    E("hill|hills|colina*|morro*|coxilha*", "place:countryside:2"),
    E("village*|vila|vilas|vilarejo*|aldeia*|hamlet*|povoado*", "place:countryside:2", "tag:village"),
    E("forest*|floresta*|woods|wood|bosque*|mata|matas|selva*|jungle*|grove*|arvoredo*", "place:forest:3"),
    E("trees|tree|arvores|arvore", "place:forest:1", neg=("tag:no_trees",)),
    E("mountain*|montanha*|montanhos*|peak*|pico*|cume*|summit*|serra*|cordilheira*|alps|alpes|highlands|terras altas|mountain pass|desfiladeiro*", "place:mountains:3"),
    E("cliff*|penhasco*|rocky|rochos*|crag*|rochedo*", "place:mountains:2"),
    E("coast*|costa|litoral|beach*|praia*|sea|seas|mar|mares|ocean*|oceano*|shore*|orla|harbour*|harbor*|port|ports|porto|portos|bay|baia|cais|docks|pier|seaside|beira mar|beira do mar", "place:coast:3"),
    E("island*|ilha*|ship*|navio*|barco*|boats|boat|sailing|velejando|lighthouse*|farol", "place:coast:2"),
    E("desert*|deserto*|dune*|duna*|oasis|oase*|sahara|arid|arido|arida", "place:desert:3"),
    E("sand|sands|areia*|cactus|cacto*", "place:desert:2"),
    E("space|outer space|espaco|espaco sideral|cosmos|galax*|nebula*|nebulosa*|asteroid*|asteroide*|orbit*|orbita*", "place:space:3"),
    E("planet*|planeta*|cosmic|cosmico|cosmica|interstellar|interestelar", "place:space:2"),
    E("abstract*|abstrat*|abstrato|abstrata|kaleidoscop*|caleidoscop*|pure colou*|cores puras|light patterns|padroes de luz|limbo|nowhere|lugar nenhum", "place:abstract:3"),
    E("astral|ethereal|etereo|eterea|other plane|outro plano|plano astral|dimension*|dimensao|dimensoes", "place:abstract:2"),
    # -- Colours
    E("natural colou*|cores naturais|realistic|realista|realistico|true to life|natural", "palette:natural:3"),
    E("pastel*|pasteis|tons pasteis|soft colou*|cores suaves|candy colou*|cotton candy|algodao doce|baby pink|rosa bebe|light pink|rosa claro", "palette:pastel:3"),
    E("sober|sobrio|sobria|muted|apagad*|desaturated|dessaturad*|monochrom*|monocromatic*|dull|bland|washed out|desbotad*", "palette:sober:3"),
    E("grey|gray|greyish|grayish|cinza|cinzento|cinzenta|acinzentad*", "palette:sober:2"),
    E("earthy|terroso*|terrosa*|earth tones|tons terrosos|brown*|marrom|marrons|ochre|ocre|rust|rusty|ferrugem|sepia|warm tones|tons quentes", "palette:earthy:3"),
    E("icy|ice|gelo|gelad*|glacial|glacier*|geleira*|frost*|geada*|cold colou*|cores frias|arctic|artico|artica|polar|tundra|blue tones|tons azuis", "palette:icy:3"),
    E("frozen|congelad*|cold|frio|fria|freezing|gelido|gelida", "palette:icy:2"),
    E("high fantasy|alta fantasia|jewel tones|tons de joia|vivid|vivido|vivida|vibrant|vibrante*|saturated|saturad*|rich colou*|cores ricas|purple and gold|roxo e dourado|regal|royal", "palette:high_fantasy:3"),
    E("neon|neons|fluorescent*|fluorescente*|glowing signs|letreiros*|electric colou*|cores eletricas", "palette:neon:3"),
    E("miami|miami vice|vaporwave|retrowave|outrun|synthwave|eighties|80s|anos 80|anos oitenta|pink and teal|rosa e turquesa|rosa e azul", "palette:miami:3"),
    # Colour words: hints for the palette
    E("pink|rosa|rosado|rosada|magenta|hot pink|rosa choque", "palette:miami:1"),
    E("lilac|lilas|lavender|lavanda|peach|pessego|mint|menta", "palette:pastel:1"),
    E("purple|roxo|roxa|violet|violeta|purpura|gold|golden|dourado|dourada|ouro|emerald|esmeralda", "palette:high_fantasy:1"),
    E("teal|turquoise|turquesa|aqua", "palette:miami:1"),
    E("orange|laranja|alaranjad*|amber|ambar|beige|bege", "palette:earthy:1"),
    E("green|verde|verdes", "palette:natural:1"),
    E("blue|azul|azuis|cyan|ciano", "palette:icy:1"),
    E("black|preto|preta|negro|negra", "mood:dark:1"),
    # -- Mood
    E("calm|calmo|calma|quiet|quieto|quieta|peaceful|pacific*|paz|tranquil*|serene|serena|sereno|relax*|cozy|aconchegante*|idyllic|idilic*|bucolic*", "mood:calm:3", "energy:gentle:1"),
    E("silent|silence|silencio*|hushed|soft|suave*", "mood:calm:1", "energy:gentle:1"),
    E("joy*|alegr*|happy|feliz|felizes|cheerful|festive|festiv*|celebration*|celebrac*|festa*|playful|whimsical|fun|divertid*", "mood:joyful:3"),
    E("bright|claro|clara|luminos*|colorful|colourful|colorid*", "mood:joyful:1"),
    E("wondrous|wonder*|maravilh*|awe*|majestic|majestos*|breathtaking|deslumbrant*|magnificent|magnific*|enchanting|encantador*|stunning|sublime", "mood:wondrous:3"),
    E("beautiful|lindo|linda|belo|bela|epic|epico|epica|grandeur|grandeza", "mood:wondrous:1"),
    E("myster*|misterio*|enigmat*|eerie|strange|estranh*|uncanny|secret*|segredo*|occult*|ocult*|cryptic|cript*", "mood:mysterious:3"),
    E("haunted|assombrad*|ghost*|fantasma*|spooky|spirits|espiritos", "mood:mysterious:2", "mood:dark:1"),
    E("melanchol*|melancoli*|sad|sadness|triste*|sorrow*|tristeza|lonely|solitari*|gloomy|nostalgic|nostalgi*|mournful|luto|grief|desolate|desolad*|forgotten|esquecid*", "mood:melancholy:3"),
    E("abandoned|abandonad*|empty|vazio|vazia|deserted|deserta", "mood:melancholy:2"),
    E("tense|tensa|tenso|tension|tensao|anxious|ansios*|uneasy|nervous|nervos*|suspense*|danger*|perig*|threat*|ameac*|ominous|agourent*|foreboding|ambush|emboscada|chase|perseguicao", "mood:tense:3"),
    E("dramatic|dramatico|dramatica|drama|intense|intens*|grandios*|climax|climatic|climactic|heroic|heroico|heroica|battle*|batalha*|war|guerra", "mood:dramatic:3"),
    E("dark|escur*|grim|sombri*|sinister|sinistr*|evil|malign*|cursed|amaldicoad*|horror|terror|terrifying|aterroriz*|bleak|morbid*|macabr*|doom*|death|morte|blood*|sangue|sangrent*", "mood:dark:3"),
    # -- Time of day
    E("dawn|amanhecer|daybreak|first light|primeira luz|primeiras luzes|sunrise|nascer do sol|alvorada|raiar do dia|aurora", "time:dawn:3", lang="pt"),
    E("dawn|amanhecer|daybreak|first light|primeira luz|sunrise|nascer do sol|alvorada|raiar do dia", "time:dawn:3", lang="en"),
    E("madrugada", "time:midnight:2", "time:dawn:1"),
    E("morning*|manha|manhas|de manha|pela manha|early|cedo|breakfast|cafe da manha", "time:morning:3"),
    E("noon|midday|meio dia|meiodia|high sun|sol a pino|scorching|escaldante|blazing sun|zenith|zenite", "time:noon:3"),
    E("afternoon*|tarde|de tarde|a tarde|daytime|durante o dia|broad daylight|plena luz do dia", "time:afternoon:3"),
    E("day|dia|daylight|luz do dia", "time:afternoon:1"),
    E("sunny|ensolarad*|sunshine|luz do sol|sun|sol", "time:afternoon:1", "weather:clear:2"),
    E("golden hour|hora dourada|golden light|luz dourada|late afternoon|fim de tarde|final da tarde|setting sun|sol poente", "time:golden:3"),
    E("sunset|por do sol|sundown|ocaso", "time:golden:2", "time:dusk:1"),
    E("dusk|twilight|crepusculo|crepuscular|entardecer|anoitecer|nightfall|cair da noite|evening|noitinha|blue hour|hora azul|gloaming|lusco fusco|ao cair da tarde", "time:dusk:3"),
    E("night*|noite*|noturn*|nocturnal|after dark|depois de escurecer|tarde da noite|late night", "time:night:3"),
    E("moonlight|moonlit|luar|luz da lua|enluarad*", "time:night:3"),
    E("starlit|starry|estrelad*|ceu estrelado|starry sky", "time:night:2", "tag:starry"),
    E("stars|estrelas|milky way|via lactea|starfield", "tag:starry", "time:night:1"),
    E("midnight|meia noite|meianoite|dead of night|calada da noite|witching hour|hora das bruxas|pitch black|breu", "time:midnight:3"),
    # -- Weather
    E("clear|limpo|limpa|fair weather|tempo bom|bom tempo|blue sky|ceu azul", "weather:clear:3"),
    E("clear sky|clear skies|ceu limpo|cloudless|sem nuvens|without clouds|no clouds|sem uma nuvem", "weather:clear:3", "tag:clear_sky"),
    E("breez*|brisa*|windy|ventos*|wind|vento|ventos|gust*|rajada*|blowing|soprando", "weather:breezy:3", neg=("tag:still_air",)),
    E("strong wind*|vento forte|ventos fortes|ventania|gale|vendaval|howling wind|vento uivante", "weather:breezy:3", "tag:strong_wind"),
    E("still air|ar parado|windless|sem brisa|calmaria|dead calm", "tag:still_air", "energy:still:1"),
    E("overcast|cloudy|nublad*|grey sky|gray sky|ceu cinza|ceu cinzento|encoberto|encoberta|tempo fechado", "weather:overcast:3"),
    E("clouds|cloud|nuvens|nuvem", "weather:overcast:1", neg=("tag:clear_sky", "weather:clear:2")),
    E("heavy clouds|nuvens pesadas|nuvens carregadas|ceu carregado|dark clouds|nuvens escuras", "weather:overcast:3", "tag:cloudy_sky"),
    E("fog*|foggy|nevoa*|neblin*|nevoeir*|cerracao|mist|misty|bruma*|haze|hazy|enevoad*|smog", "weather:fog:3", neg=("tag:no_fog",)),
    E("thick fog|dense fog|fog bank|heavy fog|neblina densa|nevoa densa|nevoeiro denso|nevoeiro espesso|neblina espessa|cerracao densa", "weather:fog:3", "tag:thick_fog"),
    E("rain*|chuv*|shower*|wet|molhad*|aguaceiro*", "weather:rain:3", neg=("tag:no_rain",)),
    E("heavy rain|pouring rain|downpour|torrential*|chuva forte|chuva pesada|chuva torrencial|chuvarada|toro|torrent", "weather:rain:3", "tag:heavy_rain"),
    E("light rain|drizzl*|garoa*|chuvisc*|chuva fraca|chuva fina|chuva leve|sprinkle", "weather:rain:3", "tag:light_rain"),
    E("dry|seco|seca|estiagem|drought", "tag:no_rain"),
    E("storm*|thunderstorm*|tempest*|tempestuos*|temporal|temporais|tormenta*|trovoad*|thunder*|trovao|trovoes|trovejando|hurricane*|furacao|furacoes|typhoon|tufao", "weather:storm:3"),
    E("thunder and lightning|raios e trovoes|trovoes e raios", "weather:storm:3"),
    E("lightning|relampag*|raio|raios", "weather:storm:2", neg=("tag:no_lightning",)),
    E("storm offshore|storm out at sea|distant storm|storm in the distance|storm on the horizon|storm far away|storm far off|tempestade ao longe|tempestade distante|tempestade no horizonte|tempestade em alto mar|tempestade no mar|tempestade la longe|tempestade la fora", "weather:storm:3", "tag:distant_storm"),
    E("snow*|neve|nevando|nevasca*|nevado|nevada|flocos de neve|snowfall|winter|inverno", "weather:snow:3"),
    E("blizzard*", "weather:snow:3", "tag:strong_wind"),
    E("dust*|poeir*|empoeirad*|sandstorm*|sand storm|tempestade de areia|tempestades de areia|dust storm", "weather:dust:3"),
    E("ash|ashes|cinzas|cinza vulcanica|chuva de cinzas|smoke|fumaca|smoky|esfumacad*", "weather:dust:3"),
    # -- Magic
    E("mundane|mundan*|no magic|sem magia|ordinary|comum|everyday|cotidian*|historical|historic*|realistic magic", "magic:mundane:3"),
    E("subtle|sutil|suteis|a touch of magic|um toque de magia|faint magic|magia sutil|hint of magic|leve magia|dust motes|motes", "magic:subtle:3"),
    E("fey|fae|faerie*|fairy|fairies|fada*|feerico|feerica|pixie*|sprite*|duende*|will o wisp|fogo fatuo|glowing mushrooms|cogumelos brilhantes", "magic:fey:3"),
    E("enchanted forest|enchanted woods|floresta encantada|bosque encantado|fairy forest|floresta das fadas", "magic:fey:3", "place:forest:3"),
    E("arcane|arcan*|wizard*|mago|magos|maga|feitic*|sorcer*|spell*|runes|runas|runic|runico|portal*|summoning|invocac*|constellation*|constelac*|mystic*|mistic*", "magic:arcane:3"),
    E("magic|magia|magical|magico|magica|magicos|magicas|enchanted|encantad*", "magic:arcane:2"),
    E("divine|divin*|holy|sagrad*|sacred|santo|santa|heaven*|paradise|paraiso|celestial|celeste|angel*|anjo*|goddess|deusa|blessed|abencoad*|church|igreja|cathedral|catedral|paladin*|paladino*", "magic:divine:3"),
    E("infernal|inferno*|hell*|demon*|demonio*|diabo*|devil*|brimstone|enxofre|lava|magma", "magic:infernal:3"),
    E("fire|fogo|flames|chamas|burning|queimando|em chamas|ablaze", "magic:infernal:1", "tag:embers"),
    E("embers|brasas|fagulha*|sparks|faiscas", "tag:embers"),
    E("volcano*|vulcao|vulcoes|volcanic|vulcanic*", "tag:volcano", "magic:infernal:1", "place:mountains:1"),
    E("primal|primitiv*|primordial|primev*|druid*|druida*|nature magic|magia da natureza|wild magic|magia selvagem|shaman*|xama*|totem*|beasts|feras", "magic:primal:3"),
    E("eldritch|lovecraft*|cosmic horror|horror cosmico|tentacle*|tentaculo*|cthulhu|abyss*|abismo*|otherworldly|alien*|alienigena*|aberration*|aberrac*|madness|loucura|insanity|insanidade|corrupt*|corromp*|corrupcao", "magic:eldritch:3"),
    # -- Energy
    E("still|parad*|motionless|imovel|static|estatic*|frozen in time|congelado no tempo|no movement|sem movimento|nothing moves|nada se move", "energy:still:3"),
    E("slow*|lent*|devagar|lazy|preguic*|drowsy|sonolent*|languid*|sluggish", "energy:slow:3"),
    E("gentle|gently|delicad*|softly|mild|ameno|amena|brisa suave|calm breeze", "energy:gentle:3"),
    E("steady|steadily|constante*|regular|continuous|continu*|persistent|persistente*|ongoing", "energy:steady:3"),
    E("lively|bustling|movimentad*|busy|energetic|energetic*|energico|energica|dynamic|dinamic*|vivo|viva|animad*", "energy:lively:3"),
    E("restless|inquiet*|agitad*|unsettled|turbulen*|choppy|rough|revolt*|shifting", "energy:restless:3"),
    E("wild|selvagem|selvagens|furious|furios*|raging|violent*|violento|violenta|fierce|feroz|ferozes|untamed|indomad*|savage|bravo|brava", "energy:wild:3"),
    E("frenz*|frenetic*|frenetico|frenetica|frenesi|chaotic|caotic*|chaos|caos|frantic|maelstrom|redemoinho*|whirlwind", "energy:frenzied:3"),
    # -- Refinements
    E("warm windows|warm lights|warm light|lit windows|cozy windows|glowing windows|janelas quentes|janelas iluminadas|janelas acesas|luzes quentes|luz quente|luz de velas|candlelight|lamplight|lanterns|lanternas|lamparinas|lights in the windows|luzes nas janelas", "tag:warm_windows"),
    E("dark windows|unlit|no lights|lights out|janelas escuras|sem luzes|luzes apagadas|blackout|apagao", "tag:dark_windows"),
    E("castle*|castelo*|citadel*|cidadela*|fortress*|fortaleza*|tower|towers|torre|torres|keep and walls|muralhas", "tag:castle", "setting:medieval:1"),
    E("ruin*|ruina|ruinas|destroyed|destruid*|crumbling|desmoronand*|rubble|escombros", "tag:ruins"),
    E("cottages|chales|casinhas|cabins|cabanas", "tag:village", "place:countryside:1"),
    E("river*|rio|rios|stream*|riacho*|corrego*|creek*|ribeirao", "tag:river"),
    E("lake*|lago|lagos|lagoa*|pond*|tarn", "tag:lake"),
    E("waterfall*|cachoeira*|cascata*|cascade*|queda d agua|quedas d agua", "tag:waterfalls", "place:mountains:1"),
    E("water|agua|aguas", neg=("tag:no_water",)),
    E("snowy peaks|snow capped|snowcapped|snowy mountains|picos nevados|cumes nevados|montanhas nevadas|neve nos picos|alpine|alpino|alpina", "tag:snowy_peaks", "place:mountains:2"),
    E("palm*|palmeira*|coqueir*|coconut*|tropical|tropico*", "tag:palms"),
    E("pine*|pinheir*|pinhal|conifer*|conifera*|fir|firs|abeto*|spruce|taiga", "tag:pines", "place:forest:1"),
    E("treeless|sem arvores|bare|barren|esteril|desolado de arvores", "tag:no_trees"),
    E("full moon|lua cheia|bright moon|lua brilhante|harvest moon", "tag:full_moon", "time:night:2"),
    E("new moon|lua nova|moonless|sem lua", "tag:no_moon", "time:midnight:1"),
    E("moon|lua", "time:night:1", neg=("tag:no_moon",)),
    E("big moon|huge moon|giant moon|lua enorme|lua gigante|lua grande|blood moon|lua de sangue|big sun|huge sun|sol enorme|sol gigante", "tag:big_moon"),
    # The clouds' kind and colour
    E("wispy clouds|wispy|cirrus|cirro|cirros|thin clouds|nuvens finas|nuvens esfiapadas|streaks of cloud", "tag:wispy_clouds"),
    E("fluffy clouds|puffy clouds|cumulus|cumulo|cumulos|cotton clouds|nuvens fofas|nuvens de algodao|nuvens fofinhas", "tag:fluffy_clouds"),
    E("flat clouds|cartoon clouds|storybook clouds|flat colou*|flat style|cartoon|desenho animado|nuvens chapadas|nuvens planas|nuvens de desenho|cores chapadas|estilo chapado", "tag:flat_clouds"),
    E("white clouds|nuvens brancas|nuvem branca", "tag:clouds_white", "weather:clear:1"),
    E("grey clouds|gray clouds|nuvens cinzas|nuvens cinza|nuvens cinzentas", "tag:clouds_grey", "weather:overcast:1"),
    E("pink clouds|pink cloud|pink sky|nuvens rosa|nuvens rosas|nuvem rosa|nuvens cor de rosa|ceu rosa|ceu cor de rosa", "tag:clouds_pink"),
    E("purple clouds|violet clouds|lilac clouds|purple sky|nuvens roxas|nuvens roxo|nuvens violeta|nuvens lilas|ceu roxo|ceu lilas", "tag:clouds_purple"),
    E("golden clouds|gold clouds|golden sky|nuvens douradas|nuvens de ouro|ceu dourado", "tag:clouds_gold"),
    E("orange clouds|orange sky|nuvens laranja|nuvens alaranjadas|ceu laranja|ceu alaranjado", "tag:clouds_orange"),
    E("red clouds|crimson clouds|red sky|blood red sky|nuvens vermelhas|ceu vermelho|ceu vermelho sangue", "tag:clouds_red"),
    E("blue clouds|nuvens azuis", "tag:clouds_blue"),
    E("northern lights|southern lights|luzes do norte|aurora borealis|aurora boreal|aurora australis|aurora austral", "tag:aurora"),
    E("aurora|auroras", "tag:aurora", lang="en"),
    E("sunbeam*|sun rays|god rays|light rays|rays of light|shafts of light|crepuscular rays|raios de sol|raios de luz|feixes de luz|luz atravessando", "tag:sunbeams"),
    E("falling leaves|leaves|folhas|folhas caindo|autumn|outono|fall foliage|folhagem", "tag:falling_leaves"),
    E("petals|petalas|cherry blossom*|sakura|cerejeira*|flowers|flores|blossoms|spring|primavera", "tag:petals"),
    E("fireflies|firefly|vaga lume*|vagalume*|pirilampo*", "tag:fireflies", "magic:fey:1"),
]


@dataclass
class _Match:
    start: int
    end: int
    entry: _Entry
    words: str
    exact: bool
    negated: bool = False


def _word_matches(pattern: str, word: str) -> tuple[bool, bool]:
    """(matches, exactly)."""
    if pattern.endswith("*"):
        return word.startswith(pattern[:-1]), False
    if word == pattern:
        return True, True
    return word in (pattern + "s", pattern + "es") or (pattern.endswith("ao") and word == pattern[:-2] + "oes"), False


def detect_language(words: list[str]) -> str:
    en = sum(w in _EN_WORDS for w in words)
    pt = sum(w in _PT_WORDS for w in words)
    return "pt" if pt > en else "en"


def _matches(words: list[str], language: str) -> list[_Match]:
    found: list[_Match] = []
    for entry in LEXICON:
        if entry.lang and entry.lang != language:
            continue
        for phrase in entry.phrases:
            n = len(phrase)
            for i in range(len(words) - n + 1):
                exact = True
                for pattern, word in zip(phrase, words[i:i + n]):
                    ok, same = _word_matches(pattern, word)
                    if not ok:
                        break
                    exact = exact and same
                else:
                    found.append(_Match(i, i + n, entry, " ".join(words[i:i + n]), exact))
    # Longest first, then exact forms, then earliest: each word used once
    found.sort(key=lambda m: (-(m.end - m.start), not m.exact, m.start))
    used: set[int] = set()
    chosen = []
    for m in found:
        span = set(range(m.start, m.end))
        if span & used:
            continue
        used |= span
        chosen.append(m)
    negators = NEGATORS[language]
    for m in chosen:
        for j in range(m.start - 1, max(-1, m.start - 4), -1):
            if words[j] == "|" or words[j] in BREAKS:
                break
            if words[j] in negators:
                m.negated = True
                break
    return sorted(chosen, key=lambda m: m.start)


def interpret(text: Any, language: str | None = None, previous: Any = None) -> dict:
    """What a description says: {choices (all eight: inferred, else the previous ones, else defaults), inferred
    ({row: {option, words}}), tags (refinements, in the generator's order), language}."""
    if not isinstance(text, str):
        raise efx_random.RecipeError("A description is text")
    words = [w for w in normalise(text[:MAX_TEXT]).split() if w]
    lang = language if language in LANGUAGES else detect_language(words)
    scores: dict[str, dict[str, int]] = {row: {} for row in efx_random.KEYS}
    evidence: dict[tuple[str, str], list[str]] = {}
    strength: dict[tuple[str, str], tuple[int, int]] = {}  # its most specific phrase (words), and where it was said last
    said: dict[str, int] = {}  # refinement -> where it was said (the last wins a clash)
    for m in _matches(words, lang):
        targets = m.entry.negated if m.negated else m.entry.gives
        if m.negated and not m.entry.negated:  # no meaning of its own negated: what it would give counts against it
            for row, option, points in m.entry.gives:
                if row in scores:
                    scores[row][option] = scores[row].get(option, 0) - 2 * points
        for row, option, points in targets:
            if row == "tag":
                said[option] = m.start
            elif row in scores:
                scores[row][option] = scores[row].get(option, 0) + points
                evidence.setdefault((row, option), []).append(m.words)
                was = strength.get((row, option), (0, -1))
                strength[(row, option)] = (max(was[0], m.end - m.start), max(was[1], m.start))
    previous = previous if isinstance(previous, dict) else {}
    choices, inferred = {}, {}
    for row, options in scores.items():
        ranked = sorted(((p, o) for o, p in options.items() if p > 0), reverse=True)
        option = None
        if ranked and (len(ranked) == 1 or ranked[0][0] > ranked[1][0]):
            option = ranked[0][1]
        elif ranked and row in ORDINAL:  # a scale: a tie is its middle ("wild and chaotic"), rounded up
            keys = efx_random.KEYS[row]
            tied = [keys.index(o) for p, o in ranked if p == ranked[0][0]]
            option = keys[-(-sum(tied) // len(tied))]
        elif ranked:  # a tie: the more specific phrase ("miami vice" over "neon"), then the one said last
            tied = [o for p, o in ranked if p == ranked[0][0]]
            option = max(tied, key=lambda o: strength.get((row, o), (0, -1)))
        if option:
            choices[row] = option
            inferred[row] = {"option": option, "words": evidence.get((row, option)) or [
                w for o in options for w in evidence.get((row, o), []) if options[o] == ranked[0][0]]}
        else:
            choices[row] = previous.get(row) if previous.get(row) in efx_random.KEYS[row] else DEFAULTS[row]
    for a, b in CLASHES:
        if a in said and b in said:
            del said[a if said[a] < said[b] else b]
    tags = [t for t in efx_random.TAGS if t in said]
    return {"choices": choices, "inferred": inferred, "tags": tags, "language": lang}
