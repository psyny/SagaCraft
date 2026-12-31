"""Estimated sigil vectors: what a spell nobody authored is made of, worked out from the authored ones.

The authored vectors (lib/authored.py) are judgments an AI made reading each spell. This estimates the same answer
for a spell that has none (a new spell before it is authored, a spell a user makes), with no model to install: it
finds the authored spells whose text is most like the new one's and lets them vote.

    essence, intent   the nearest authored spells' weights, each counted by how alike its text is; the spells of each
                      symbol as a whole add to it (a spell like most Fire spells is Fire); a damage type named in the
                      text counts for its essence; the words the authoring conventions tie to a symbol count for it
                      (CUES: "teleport" for Space and for Movement); Burst counts little for a spell that rolls no
                      damage (a ward names damage too)
    reach             read from the range line and the areas and distances the text names
    flow              the neighbours' vote, with the shapes the text names counting for theirs

`measure` says how often the estimate agrees with the author, leaving each spell (and its other editions) out in
turn. The estimate is a fallback: an authored vector always wins (lib/catalog.py).

Plain Python: no third-party package.
"""
from __future__ import annotations

import math
import re
from collections import Counter, defaultdict

from . import authored
from .sigil_params import parse_spell_flow, parse_spell_reach

NEIGHBOURS = 50        # how many of the nearest authored spells vote for the essences and the intents
LIKENESS_POWER = 1.0   # a vote counts by its likeness to this power
FLOW_NEIGHBOURS = 20   # the flow is voted by fewer, nearer spells
FLOW_POWER = 2.0       # ... the nearest counting much more
FAMILY_SHARE = 1.0     # how much "like the spells of this symbol as a whole" adds, as a share of the top vote
NAME_BOOST = 4         # how many times the words of the name, the school and the damage types count
DAMAGE_SHARE = 0.6     # how much a named damage type adds to its essence, as a share of the top vote
FLOW_RULE_SHARE = 0.8  # how much the shape the text names adds to its flow, as a share of the top vote
SHARPEN = 2.0          # estimated weights are spread thin by voting: this power gathers them again
KEEP_FROM = 2.0        # a weight under this is left out
MOST = {"essence": 4, "intent": 3}
CUE_SHARE = {"essence": 0.7, "intent": 0.7}  # how much the words of a symbol's cue add to it, as a share of the top vote
CUE_FULL = 2           # a cue found this many times counts whole
NO_DICE_BURST = 0.25   # what is left of Burst's votes when the text rolls no damage (a ward names damage too)

# A damage type names an essence (authored/PROMPT.md)
DAMAGE = {"fire": "Fire", "cold": "Cold", "lightning": "Lightning", "thunder": "Thunder", "acid": "Acid",
          "poison": "Poison", "force": "Force", "radiant": "Radiance", "necrotic": "Necrosis", "psychic": "Mind"}

# The words that speak of a symbol, from the conventions an author follows (authored/PROMPT.md)
CUES = {
    "essence": {name: re.compile(r"\b(?:" + words + ")") for name, words in {
        "Space": r"teleport|plane of existence|planes?\b|extradimension|portal|banish|demiplane|ethereal|astral",
        "Life": r"regains? \w*\s?hit points|heal|cure|disease|returns? to life|beast|polymorph|body|bodies",
        "Time": r"time\b|haste|slow|future|aged?\b|initiative|moment",
        "Shadow": r"shadow|darkness|dark\b|gloom",
        "Sound": r"sound|audible|voice|silen|whisper|music|noise|hear\b|speak|word of power",
        "Light": r"light\b|illusion|invisib|image|visible|color|glow|shimmer",
        "Soul": r"spirit|soul|possess|ghost|celestial|fiend|fey\b",
        "Plant": r"plant|vine|tree|thorn|root|wood|grass|leaf|leaves|flower|bark",
        "Magic": r"dispel|counterspell|antimagic|spell slot|magical effect|glyph|spell of|identify",
        "Metal": r"weapon|armor\b|blade|metal|sword|ammunition",
        "Air": r"wind|air\b|fly|flying|gust|cloud|fog",
        "Earth": r"earth|ground|mud|sand|dust|tremor",
        "Stone": r"stone|rock|boulder|crystal|gem\b|petrif",
        "Water": r"water|wave|sea\b|rain|flood|swim",
        "Mind": r"charmed|frightened|telepath|mind|thoughts?|sleep|confus|psychic",
        "Necrosis": r"undead|necrotic|corpse|wither|decay|zombie|skeleton",
        "Radiance": r"radiant|holy|divine|deity|sacred|celestial",
    }.items()},
    "intent": {name: re.compile(r"\b(?:" + words + ")") for name, words in {
        "Movement": r"teleport|fly|flying speed|speed (?:increases|is|becomes)|push|pull|move[sd]?\b|restrained|transport",
        "Transformation": r"transform|polymorph|becomes?\b|blinded|paralyzed|petrified|size|shape|form\b",
        "Protection": r"resistance|immun|armor class|\bac\b|temporary hit points|regains?|ward|protect|can't be",
        "Creation": r"you create|conjure|summon|appears?\b|wall\b|you call",
        "Knowledge": r"you learn|you know|detect|sense\b|understand|locate|reveal",
        "Influence": r"charmed|frightened|command|persua|compel|obey|disadvantage on",
    }.items()},
}

_STOP = frozenset("""the a an of to and or in on at for with by from that this it its is are be as you your can may
each one any all not no if when until which who whose have has had will would than then there their they them into
within during while also such other more most up out against per must""".split())
_FEET = re.compile(r"(\d+)[- ](?:foot|feet)")
# Damage the spell rolls: dice, then "damage" within a few words
_ROLLED = re.compile(r"\d+d\d+[^.]{0,40}?\bdamage")


def features(spell: dict) -> Counter:
    """What of a spell's text is compared: its words and pairs of words, with its name, school and damage types
    counted several times."""
    text = authored.spell_text(spell)
    described = (text["description"] or "").lower()
    words = [word for word in re.findall(r"[a-z]+", described) if word not in _STOP and len(word) > 2]
    found = Counter(words)
    found.update(f"{first}_{second}" for first, second in zip(words, words[1:]))
    for word in re.findall(r"[a-z]+", str(text["name"] or "").lower()):
        if len(word) > 2:
            found[word] += NAME_BOOST
            found["name_" + word] += NAME_BOOST
    for kind in re.findall(r"([a-z]+) damage", described):
        found["dmg_" + kind] += NAME_BOOST
    found["school_" + str(text["school"] or "").lower()] += NAME_BOOST
    return found


def reach_of(spell: dict) -> str:
    """A spell's reach from its range line and its text: how far from the caster its effect gets (the model's
    reading of the range, plus the areas and distances of a spell cast on oneself)."""
    read = parse_spell_reach(spell)
    spread = str(spell.get("range") or "").lower()
    if "self" not in spread:
        return read
    feet = [int(number) for number in _FEET.findall(spread)]
    if not feet:  # "Self": the text may still carry the caster or the effect away
        described = authored.plain(spell.get("description")).lower()
        if re.search(r"\bteleport|\bemanat|\bradius\b|\bcone\b|\bline\b|\bcube\b", described):
            feet = [int(number) for number in _FEET.findall(described)][:1]
    if not feet:
        return "touch"
    far = max(feet)
    return "close" if far <= 30 else "medium" if far <= 120 else "far"


class Estimator:
    """The authored spells, ready to be compared with."""

    def __init__(self, spells: list[dict], vectors: dict):
        self.entries, counts = [], []
        for spell in spells:
            entry = vectors.get(str(spell["id"]))
            if entry is not None:
                self.entries.append((spell["name"], entry))
                counts.append(features(spell))
        self.frequency = Counter(word for found in counts for word in found)
        self.vectors = [self._vector(found) for found in counts]
        self.index = defaultdict(list)
        for position, vector in enumerate(self.vectors):
            for word, value in vector.items():
                self.index[word].append((position, value))

    def _vector(self, found: Counter) -> dict:
        total = max(1, len(self.entries))
        vector = {word: (1 + math.log(count)) * math.log(total / self.frequency[word])
                  for word, count in found.items() if self.frequency.get(word, 0) > 1}
        size = math.sqrt(sum(value * value for value in vector.values())) or 1.0
        return {word: value / size for word, value in vector.items()}

    def alike(self, spell: dict, without: str | None = None) -> list[tuple[float, int]]:
        """(likeness, which authored spell) for every authored spell sharing a word with this one, but the ones
        named `without`."""
        scores = defaultdict(float)
        for word, value in self._vector(features(spell)).items():
            for position, other in self.index.get(word, ()):
                scores[position] += value * other
        return [(score, position) for position, score in scores.items() if self.entries[position][0] != without]

    def _weights(self, field: str, near, every, spell: dict) -> dict:
        votes = defaultdict(float)
        for likeness, position in near:
            for name, weight in self.entries[position][1][field].items():
                votes[name] += (likeness ** LIKENESS_POWER) * weight
        if not votes:
            return {}
        top = max(votes.values())
        family, members = defaultdict(float), defaultdict(int)
        for likeness, position in every:
            first = next(iter(self.entries[position][1][field]))
            family[first] += likeness
            members[first] += 1
        if family:
            mean = {name: family[name] / members[name] for name in family}
            best = max(mean.values()) or 1.0
            for name, value in mean.items():
                votes[name] += FAMILY_SHARE * top * value / best
        if field == "essence":
            described = authored.plain(spell.get("description")).lower()
            named = Counter(kind for kind in re.findall(r"([a-z]+) damage", described) if kind in DAMAGE)
            most = max(named.values(), default=0)
            for kind, count in named.items():
                votes[DAMAGE[kind]] += DAMAGE_SHARE * top * count / most
        if CUE_SHARE[field]:
            words = f"{str(spell.get('name') or '').lower()} {authored.plain(spell.get('description')).lower()}"
            for name, cue in CUES[field].items():
                found = len(cue.findall(words))
                if found:
                    votes[name] += CUE_SHARE[field] * top * min(found, CUE_FULL) / CUE_FULL
        if field == "intent" and "Burst" in votes and not _ROLLED.search(authored.plain(spell.get("description")).lower()):
            votes["Burst"] *= NO_DICE_BURST
        top = max(votes.values())
        weights = {name: round(authored.MAX_WEIGHT * (value / top) ** SHARPEN, 1) for name, value in votes.items()}
        kept = sorted(((name, weight) for name, weight in weights.items() if weight >= KEEP_FROM), key=lambda item: -item[1])
        return dict(kept[:MOST[field]])

    def estimate(self, spell: dict, without: str | None = None) -> dict | None:
        """An answer as an author would give it ({essence, intent, reach, flow, note}), or None with nothing to
        compare with."""
        every = self.alike(spell, without)
        near = sorted(every, reverse=True)[:NEIGHBOURS]
        if not near:
            return None
        flows = defaultdict(float)
        for likeness, position in near[:FLOW_NEIGHBOURS]:
            flows[self.entries[position][1]["flow"]] += likeness ** FLOW_POWER
        flows[parse_spell_flow(spell)] += FLOW_RULE_SHARE * max(flows.values())
        nearest = ", ".join(self.entries[position][0] for _, position in near[:3])
        return {"essence": self._weights("essence", near, every, spell),
                "intent": self._weights("intent", near, every, spell),
                "reach": reach_of(spell), "flow": max(flows, key=flows.get),
                "note": f"Estimated from the authored spells most like it: {nearest}."}


def measure(spells: list[dict], vectors: dict) -> dict:
    """How often the estimate agrees with the author, each spell estimated without itself and its other editions:
    {"spells", "essence", "essence_drawn", "intent", "intent_drawn", "reach", "flow"} (shares; `_drawn`: the
    estimate's first symbol is one the author's sigil draws)."""
    estimator = Estimator(spells, vectors)
    agree, total = Counter(), 0
    for spell in spells:
        entry = vectors.get(str(spell["id"]))
        guess = estimator.estimate(spell, without=spell["name"]) if entry else None
        if not guess or not guess["essence"] or not guess["intent"]:
            continue
        total += 1
        for field in ("essence", "intent"):
            first = next(iter(guess[field]))
            agree[field] += first == next(iter(entry[field]))
            agree[field + "_drawn"] += first in authored.top(entry[field], 0.5, 3)
        agree["reach"] += guess["reach"] == entry["reach"]
        agree["flow"] += guess["flow"] == entry["flow"]
    return {"spells": total, **{key: round(agree[key] / max(1, total), 3)
                                for key in ("essence", "essence_drawn", "intent", "intent_drawn", "reach", "flow")}}
