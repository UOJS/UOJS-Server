import { creature, lootPack } from '@uojs/server/scripting';
import { arcanistScrolls } from '../../named/_arcanist-scrolls.ts';

/**
 * A minotaur captain, from Mondain's Legacy on. Goes for people on sight.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('minotaur captain', {
  name: 'a minotaur captain',
  since: 'ml',
  bodies: [280],
  hits: [401, 440],
  damage: [11, 20],
  str: 413,
  dex: 101,
  int: 41,
  stepSeconds: 0.4,
  wrestling: 100,
  tactics: 101,
  anatomy: 3,
  skills: {
    Meditation: 0,
    'Evaluating Intelligence': 0,
    Magery: 0,
    Poisoning: 0,
    'Resisting Spells': 69.9,
  },
  armor: 28,
  resists: {
    physical: [65, 75],
    fire: [35, 45],
    cold: [40, 50],
    poison: [40, 50],
    energy: [40, 50],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  sounds: { idle: 0x596, anger: 0x597, attack: 0x599, hurt: 0x59a, death: 0x59c },
  loot: [arcanistScrolls(0, 1), ...lootPack('rich')],
});
