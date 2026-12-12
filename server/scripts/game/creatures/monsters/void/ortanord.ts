import { creature, lootPack } from '@uojs/server/scripting';

/**
 * Ortanord, from Stygian Abyss on. Goes for people on sight.
 * No poison up to lethal harms it.
 * One in four carries ten daemon bones.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('ortanord', {
  name: 'Ortanord',
  since: 'sa',
  bodies: [58],
  hue: 0x817,
  hits: [100, 100],
  damage: [5, 8],
  str: 50,
  dex: 50,
  int: 51,
  stepSeconds: 1,
  wrestling: 16,
  tactics: 19,
  anatomy: 16,
  skills: { 'Resisting Spells': 106.2, Magery: 106, Meditation: 20 },
  armor: 40,
  resists: {
    physical: [80, 90],
    fire: [80, 90],
    cold: [80, 90],
    poison: [80, 90],
    energy: [80, 90],
  },
  damageTypes: { energy: 100 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 4,
  sound: 466,
  loot: [...lootPack('average', 2), { item: 'daemon bone', amount: 10, chance: 0.25 }],
});
