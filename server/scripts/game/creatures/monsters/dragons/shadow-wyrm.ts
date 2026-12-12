import { creature, castsSpells, fireBreath, lootPack, poisonBite } from '@uojs/server/scripting';

/**
 * A shadow wyrm. Goes for people on sight, casts spells (from Age of Shadows a necromancer's too), breathes fire, poisons with its blows (deadly), sends back what is summoned against it.
 * No poison up to deadly harms it. It can be tamed, by a tamer of 105 or better. Its body yields 19 meat, 20 hides.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('shadow wyrm', {
  name: 'a shadow wyrm',
  bodies: [106],
  hits: [558, 599],
  damage: [29, 35],
  str: 964,
  dex: 134,
  int: 554,
  stepSeconds: 0.4,
  wrestling: 99,
  tactics: 99,
  skills: {
    'Evaluating Intelligence': 90.1,
    Magery: 90.1,
    Meditation: 63.8,
    'Resisting Spells': 115.2,
    'Detecting Hidden': 95,
    Necromancy: 85,
    'Spirit Speak': 102.5,
  },
  armor: 70,
  resists: {
    physical: [65, 75],
    fire: [50, 60],
    cold: [45, 55],
    poison: [20, 30],
    energy: [50, 60],
  },
  damageTypes: { physical: 75, cold: 25 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  dispels: true,
  taming: 105,
  petSlots: 5,
  poisonImmune: 3,
  carves: { meat: 19, hides: 20, scales: { amount: 10, colour: 'black' } },
  sound: 362,
  sounds: { idle: 0x2d5, hurt: 0x2d1 },
  abilities: [castsSpells(), fireBreath(), poisonBite({ level: 3, chance: 0.5 })],
  loot: [...lootPack('filthy rich', 3), ...lootPack('gems', 5)],
});
