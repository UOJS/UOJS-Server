import { creature, lootPack } from '@uojs/server/scripting';
import { arcanistScrolls } from '../../named/_arcanist-scrolls.ts';

/**
 * A minotaur, from Mondain's Legacy on. Goes for people on sight.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('minotaur', {
  name: 'a minotaur',
  since: 'ml',
  bodies: [263],
  hits: [301, 340],
  damage: [11, 20],
  str: 321,
  dex: 101,
  int: 41,
  stepSeconds: 0.4,
  wrestling: 91,
  tactics: 96,
  anatomy: 0,
  skills: {
    Meditation: 0,
    'Evaluating Intelligence': 0,
    Magery: 0,
    Poisoning: 0,
    'Resisting Spells': 60.1,
  },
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
