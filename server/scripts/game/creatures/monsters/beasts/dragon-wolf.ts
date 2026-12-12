import { creature, fireBreath, lootPack } from '@uojs/server/scripting';

/**
 * A dragon wolf, from Stygian Abyss on. Goes for people on sight, breathes fire.
 * It can be tamed, by a tamer of 102 or better. Its body yields 4 meat, 25 hides.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('dragon wolf', {
  name: 'a dragon wolf',
  since: 'sa',
  bodies: [719],
  hits: [800, 860],
  damage: [20, 25],
  str: 800,
  dex: 68,
  int: 53,
  stepSeconds: 0.4,
  wrestling: 98,
  tactics: 103,
  anatomy: 65,
  skills: { 'Resisting Spells': 132.5, 'Detecting Hidden': 60 },
  resists: {
    physical: [45, 55],
    fire: [30, 40],
    cold: [30, 40],
    poison: [40, 50],
    energy: [40, 50],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  taming: 102,
  petSlots: 4,
  carves: { meat: 4, hides: 25 },
  sound: 1517,
  abilities: [fireBreath()],
  loot: [...lootPack('average'), ...lootPack('rich')],
});
