import { creature, lootPack } from '@uojs/server/scripting';
import { arcanistScrolls } from '../../named/_arcanist-scrolls.ts';

/**
 * A minotaur general, from Mondain's Legacy on. Goes for people on sight.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('minotaur general', {
  name: 'a minotaur general',
  bodies: [280],
  hits: [1006, 1041],
  damage: [16, 22],
  str: 604,
  dex: 138,
  int: 90,
  stepSeconds: 0.4,
  wrestling: 115,
  tactics: 98,
  anatomy: 3,
  skills: {
    Meditation: 0,
    'Evaluating Intelligence': 0,
    Magery: 0,
    Poisoning: 0,
    'Resisting Spells': 86.5,
  },
  armor: 28,
  resists: {
    physical: [77, 80],
    fire: [59, 64],
    cold: [63, 68],
    poison: [61, 66],
    energy: [63, 66],
  },
  damageTypes: { physical: 40, cold: 20, poison: 20, energy: 20 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  sounds: { idle: 0x596, anger: 0x597, attack: 0x599, hurt: 0x59a, death: 0x59c },
  since: 'ml',
  loot: [arcanistScrolls(0, 1), ...lootPack('ultra rich', 2)],
});
