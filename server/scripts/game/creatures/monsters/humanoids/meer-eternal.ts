import { creature, castsSpells, lootPack, type Being, type Creature } from '@uojs/server/scripting';
import { isFoeOf } from '../../_creature-abilities.ts';
import { harm, roll } from '../../_tokuno-creatures.ts';

/**
 * A meer eternal. Fights only when it is attacked, casts spells, sends back what is summoned against it.
 * No poison up to lethal harms it. It rummages through corpses.
 * It is named as the innocent are, and may be fought with no crime in it.
 * In a fight, every ten to fifteen seconds, with a foe within twelve tiles:
 * three times in four it leeches that foe (after a word and a second and a
 * half, 30 to 40 of their life, which mends it); otherwise it warns all about
 * it and, five seconds on, takes from every foe within six tiles three
 * quarters of the life they have (half from each of two, a quarter from each
 * of more), give or take five, and is mended by what it takes.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
const LEECH_WORDS = [
  'Thine essence will fill my withering body with strength!',
  'I rebuke thee, worm, and cleanse thy vile spirit of its tainted blood!',
  "I devour your life's essence to strengthen my resolve!",
];

/** Takes so much of a foe's life and gives the eternal what was truly taken. */
function leech(self: Creature, foe: Being, amount: number): void {
  const before = foe.hits;
  self.engine.harmed(self, foe);
  harm(self, foe, amount, { physical: 100 });
  const taken = Math.max(0, before - Math.max(0, foe.hits));
  if (taken > 0 && !self.dead) self.heal(taken);
}

const mayLeech = (self: Creature, foe: Being): boolean =>
  !self.gone &&
  !self.dead &&
  !foe.gone &&
  !foe.dead &&
  foe.map === self.map &&
  self.engine.forbidden('harm', self, foe) === undefined;

function focusedLeech(self: Creature, foe: Being): void {
  self.say(LEECH_WORDS[roll(0, LEECH_WORDS.length - 1)]!);
  self.engine.later(0.5, () => {
    if (!mayLeech(self, foe)) return;
    self.shoot(foe, 0x36fa, { speed: 1 });
    self.sound(0x1fb);
    self.engine.later(1, () => {
      if (!mayLeech(self, foe)) return;
      foe.effect(0x36f4, { speed: 1, duration: 32 });
      self.sound(0x209);
      leech(self, foe, roll(30, 40) - (self.engine.era.atLeast('aos') ? 0 : 10));
    });
  });
}

function areaLeech(self: Creature): void {
  self.data['nextLeech'] = Number(self.data['nextLeech'] ?? 0) + 2.5;
  self.say('Beware, mortals!  You have provoked my wrath!');
  self.effect(0x376a, { speed: 10, duration: 10 });
  self.engine.later(5, () => {
    if (self.gone || self.dead) return;
    const foes = self
      .nearby(6)
      .filter((one) => !one.dead && isFoeOf(self, one) && mayLeech(self, one));
    if (foes.length === 0)
      return void self.say('Bah! You have escaped my grasp this time, mortal!');
    const share = foes.length === 1 ? 0.75 : foes.length === 2 ? 0.5 : 0.25;
    for (const foe of foes) {
      foe.effect(0x36f4, { speed: 1, duration: 32 });
      leech(self, foe, Math.max(1, Math.floor(foe.hits * share) + roll(-5, 5)));
    }
    self.say('If I cannot cleanse thy soul, I will destroy it!');
  });
}

function meerEternalThink(self: Creature): void {
  const foe = self.fighting;
  if (!foe || self.dead || foe.dead || foe.map !== self.map || self.distanceTo(foe) > 12) return;
  const now = self.engine.now();
  if (now < Number(self.data['nextLeech'] ?? 0)) return;
  self.data['nextLeech'] = now + roll(10, 15);
  if (roll(0, 3) === 3) areaLeech(self);
  else focusedLeech(self, foe);
}

export default creature('meer eternal', {
  name: 'a meer eternal',
  bodies: [772],
  hits: [250, 303],
  damage: [11, 13],
  str: 461,
  dex: 156,
  int: 611,
  stepSeconds: 0.4,
  wrestling: 70,
  tactics: 60,
  skills: {
    'Evaluating Intelligence': 95.1,
    Magery: 95.1,
    Meditation: 95.1,
    'Resisting Spells': 175.3,
    Spellweaving: 95.1,
  },
  armor: 34,
  resists: {
    physical: [45, 55],
    fire: [15, 25],
    cold: [45, 55],
    poison: [30, 40],
    energy: [30, 40],
  },
  aggroRange: 0,
  flees: 0.2,
  fleesByChance: true,
  notoriety: 'innocent',
  initialInnocent: true,
  treasureLevel: 5,
  rummages: true,
  poisonImmune: 4,
  sounds: { attack: 0x28b, hurt: 0x167, death: 0xbc },
  dispels: true,
  abilities: [castsSpells()],
  loot: [
    ...lootPack('filthy rich', 2),
    ...lootPack('medium scrolls', 2),
    ...lootPack('high scrolls', 2),
  ],
  onSpawn(self) {
    self.data['nextLeech'] = self.engine.now() + roll(2, 5);
  },
  onThink: meerEternalThink,
  // The juka and meer came with Lord Blackthorn's Revenge (2002): the scenario that heralded it, then the expansion.
  since: 'lbr',
});
