import { creature, lootPack } from '@uojs/server/scripting';
import { arcanistScrolls } from '../../named/_arcanist-scrolls.ts';

/**
 * A minotaur scout, from Mondain's Legacy on. Goes for people on sight.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('minotaur scout', {
  name: 'a minotaur scout',
  since: 'ml',
  bodies: [281],
  hits: [354, 383],
  damage: [11, 20],
  str: 364,
  dex: 121,
  int: 42,
  stepSeconds: 0.4,
  wrestling: 95,
  tactics: 95,
  anatomy: 0,
  skills: { 'Resisting Spells': 64.1 },
  armor: 28,
  resists: {
    physical: [55, 65],
    fire: [25, 35],
    cold: [30, 40],
    poison: [30, 40],
    energy: [30, 40],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  sounds: { idle: 0x596, anger: 0x597, attack: 0x599, hurt: 0x59a, death: 0x59c },
  loot: [arcanistScrolls(0, 1), ...lootPack('rich')],
});
