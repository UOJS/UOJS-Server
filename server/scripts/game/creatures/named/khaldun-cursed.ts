import { castsSpells, creature, type Creature, type Thing } from '@uojs/server/scripting';
import { HAIR, LAYER, between, wear } from '../../people/_people.ts';

/**
 * The Cursed of Khaldun: four of the expedition that opened the tomb, who
 * walk it still. Each is always reckoned a murderer and goes for anyone
 * near.
 *
 * - Morg Bergen, with a bardiche, in short pants, leather gloves and
 *   sleeves. Four tenths of his blows are physical and six cold.
 * - Tavara Sewel, with a kryss and a buckler, in a woman's plate chest,
 *   ringmail gloves, a kilt and sandals.
 * - Grimmoch Drummel, an archer, in a leather tunic and gloves, a sash and
 *   boots. He leaves forty arrows and, three times in a hundred, a fire
 *   horn.
 * - Lysander Gathenwale, who casts as a mage, in a studded tunic, plate
 *   arms, ringmail gloves, a cloak and boots, a spellbook in his hand.
 *
 * None leaves a body: struck down, each is gone in a shimmer, and what they
 * wore with them. Morg, Tavara and Grimmoch leave 190 to 230 gold on the
 * ground; Lysander leaves nothing.
 *
 * Their numbers can be changed from the panel's Scripts page without touching this file.
 */
const GOLD = 0x0eed;
const ARROW = 0x0f42;

/** Gone in a shimmer, with no body; gold on the ground where one is said. */
function vanish(self: Creature, corpse: Thing | undefined, gold: boolean): void {
  corpse?.remove();
  self.engine.sparkle(self, 0x376a, 0);
  if (gold) self.drop(GOLD, between(190, 230));
}

const morg = creature('morg bergen', {
  name: 'Morg Bergen',
  sounds: { idle: 0x1ce, anger: 0x263, hurt: 0x25e, death: 0x1d1 },
  bodies: [400],
  hue: 0x8596,
  hits: [180, 207],
  damage: [9, 17],
  str: 115,
  dex: 115,
  int: 55,
  stepSeconds: 0.4,
  wrestling: 95,
  tactics: 95,
  anatomy: 95,
  skills: { Swordsmanship: 95, 'Resisting Spells': 85 },
  resists: {
    physical: [35, 45],
    fire: [25, 30],
    cold: [50, 60],
    poison: [25, 35],
    energy: [25, 35],
  },
  damageTypes: { physical: 40, cold: 60 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  notoriety: 'murderer',
  fame: 5000,
  karma: -1000,
  onSpawn(self) {
    self.setTitle('the Cursed');
    wear(self, 'shortPants', 0x59c);
    self.dress(0x0f4d, LAYER.twoHanded, { hue: 0x96f }); // a bardiche
    wear(self, 'leatherGloves', 0x96f);
    wear(self, 'leatherArms', 0x96f);
  },
  onDeath(self, _killer, corpse) {
    vanish(self, corpse, true);
  },
});

const tavara = creature('tavara sewel', {
  name: 'Tavara Sewel',
  sounds: { idle: 0x27f, anger: 0x258, hurt: 0x257, death: 0x25b },
  bodies: [401],
  hue: 0x8838,
  hits: [180, 207],
  damage: [13, 16],
  str: 115,
  dex: 115,
  int: 115,
  stepSeconds: 0.4,
  wrestling: 95,
  tactics: 95,
  anatomy: 95,
  skills: { Fencing: 95, 'Resisting Spells': 85 },
  resists: {
    physical: [25, 30],
    fire: [25, 30],
    cold: [50, 60],
    poison: [25, 35],
    energy: [25, 35],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  notoriety: 'murderer',
  fame: 5000,
  karma: -1000,
  onSpawn(self) {
    self.setTitle('the Cursed');
    wear(self, 'kilt', 0x59c);
    wear(self, 'sandals', 0x599);
    wear(self, 'kryss', 0x96f);
    wear(self, 'buckler', 0x96f);
    wear(self, 'ringmailGloves', 0x599);
    wear(self, 'femalePlateChest', 0x96f);
  },
  onDeath(self, _killer, corpse) {
    vanish(self, corpse, true);
  },
});

const grimmoch = creature('grimmoch drummel', {
  name: 'Grimmoch Drummel',
  sounds: { idle: 0x178, anger: 0x1ac, hurt: 0x177, death: 0x27e },
  bodies: [400],
  hue: 0x8596,
  hits: [180, 207],
  damage: [13, 16],
  str: 115,
  dex: 155,
  int: 45,
  stepSeconds: 0.4,
  wrestling: 100,
  tactics: 95,
  anatomy: 95,
  skills: { Archery: 100, Swordsmanship: 65, 'Resisting Spells': 65 },
  resists: {
    physical: [35, 45],
    fire: [25, 30],
    cold: [45, 55],
    poison: [30, 40],
    energy: [20, 25],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  notoriety: 'murderer',
  fame: 5000,
  karma: -1000,
  ranged: { range: 10, effect: ARROW },
  onSpawn(self) {
    self.setTitle('the Cursed');
    self.dress(HAIR.krisna, LAYER.hair);
    wear(self, 'bow');
    wear(self, 'boots', 0x8a4);
    wear(self, 'bodySash', 0x8a4);
    wear(self, 'leatherGloves', 0x96f);
    wear(self, 'leatherChest', 0x96f);
  },
  onDeath(self, _killer, corpse) {
    vanish(self, corpse, true);
    self.drop('arrow', 40);
    if (Math.random() < 0.03) self.drop('fire horn');
  },
});

const lysander = creature('lysander gathenwale', {
  name: 'Lysander Gathenwale',
  sounds: { idle: 0x1ce, anger: 0x1ac, hurt: 0x28d, death: 0x182 },
  bodies: [400],
  hue: 0x8838,
  hits: [180, 207],
  damage: [5, 13],
  str: 115,
  dex: 75,
  int: 125,
  stepSeconds: 0.4,
  wrestling: 85,
  tactics: 95,
  skills: {
    'Evaluating Intelligence': 97.5,
    Magery: 95,
    Meditation: 95,
    'Resisting Spells': 85,
  },
  resists: {
    physical: [35, 45],
    fire: [25, 30],
    cold: [50, 60],
    poison: [25, 35],
    energy: [25, 35],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  notoriety: 'murderer',
  fame: 5000,
  karma: -10000,
  abilities: [castsSpells()],
  onSpawn(self) {
    self.setTitle('the Cursed');
    wear(self, 'boots', 0x599);
    wear(self, 'cloak', 0x96f);
    self.dress(0x0efa, LAYER.oneHanded, { hue: 0x599 }); // a spellbook
    wear(self, 'ringmailGloves', 0x599);
    wear(self, 'studdedChest', 0x96f);
    wear(self, 'plateArms', 0x599);
  },
  onDeath(self, _killer, corpse) {
    vanish(self, corpse, false);
  },
});

export default [morg, tavara, grimmoch, lysander];
