import { creature, castsSpells, lootPack } from '@uojs/server/scripting';

/**
 * A skree, from Stygian Abyss on. Goes for people on sight, casts spells (a mage's and, half the time, a mystic's).
 * It can be tamed, by a tamer of 95.1 or better. Its body yields 3 meat, 5 hides.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('skree', {
  name: 'a skree',
  since: 'sa',
  bodies: [733],
  hits: [205, 300],
  damage: [5, 7],
  str: 314,
  dex: 110,
  int: 224,
  stepSeconds: 0.4,
  wrestling: 110,
  tactics: 22,
  skills: {
    'Evaluating Intelligence': 102.8,
    Magery: 102.2,
    Meditation: 70.2,
    Mysticism: 92.5,
    'Resisting Spells': 82.6,
    Parrying: 80,
  },
  resists: {
    physical: [55, 65],
    fire: [45, 55],
    cold: [25, 40],
    poison: [55, 65],
    energy: [25, 40],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  taming: 95.1,
  eats: ['meat'],
  petSlots: 4,
  carves: { meat: 3, hides: 5, meatKind: 'bird' },
  sounds: { idle: 0x631, anger: 0x62e, hurt: 0x630, death: 0x62f },
  abilities: [castsSpells()],
  loot: [...lootPack('average')],
});
