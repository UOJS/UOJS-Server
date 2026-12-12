import { creature, castsSpells, lootPack } from '@uojs/server/scripting';

/**
 * Anshu. Goes for people on sight, casts spells (as a necromage: Necromancy and Magery), sends back what is
 * summoned against it.
 * No poison up to lethal harms it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('the master instructor', {
  name: 'Anshu',
  bodies: [78],
  hue: 0x504,
  hits: [700, 800],
  damage: [15, 27],
  str: 261,
  dex: 106,
  int: 1006,
  stepSeconds: 0.4,
  wrestling: 88,
  tactics: 95,
  skills: {
    'Evaluating Intelligence': 125.1,
    Magery: 125.1,
    Meditation: 100.6,
    Poisoning: 100.6,
    'Resisting Spells': 187.6,
    'Detecting Hidden': 100,
    Necromancy: 120,
    'Spirit Speak': 120,
  },
  armor: 60,
  resists: {
    physical: [55, 65],
    fire: [30, 40],
    cold: [50, 60],
    poison: [50, 60],
    energy: [50, 60],
  },
  damageTypes: { physical: 20, cold: 40, energy: 40 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  bleedImmune: true,
  poisonImmune: 4,
  sound: 412,
  sounds: { idle: 0x19d, anger: 0x175, attack: 0xe2, hurt: 0x28b, death: 0x108 },
  dispels: true,
  abilities: [castsSpells()],
  loot: [...lootPack('filthy rich', 3)],
  since: 'hs',
});
