import { creature, lootPack } from '@uojs/server/scripting';

/**
 * An acid slug, from Stygian Abyss on. Goes for people on sight.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('acid slug', {
  name: 'an acid slug',
  since: 'sa',
  bodies: [51],
  hits: [333, 370],
  damage: [21, 28],
  str: 254,
  dex: 81,
  int: 20,
  stepSeconds: 0.4,
  wrestling: 55,
  tactics: 40,
  skills: { 'Resisting Spells': 25 },
  resists: { physical: [10, 15], fire: [0, 0], cold: [10, 15], poison: [60, 70], energy: [10, 15] },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  sounds: { idle: 0x5db, anger: 0x5d8, hurt: 0x5da, death: 0x5d9 },
  loot: [
    ...lootPack('average'),
    { item: 'congealed slug acid' },
    { item: 'acid sac', chance: 0.75 },
  ],
});
