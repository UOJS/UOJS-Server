import { creature, lootPack } from '@uojs/server/scripting';
import { namedFrom } from './_tribal-names.ts';

/**
 * An ophidian warrior. Goes for people on sight.
 * Its body yields 1 meat.
 * Each is called 'an ophidian warrior' or 'an ophidian enforcer', as the game names them.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('ophidian warrior', {
  name: 'an ophidian warrior',
  bodies: [86],
  hits: [128, 155],
  damage: [5, 11],
  str: 235,
  dex: 142,
  int: 112,
  stepSeconds: 0.4,
  wrestling: 0,
  tactics: 83,
  skills: { 'Resisting Spells': 77.6, Swordsmanship: 72.6 },
  armor: 36,
  resists: {
    physical: [35, 40],
    fire: [20, 30],
    cold: [25, 35],
    poison: [30, 40],
    energy: [25, 35],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  carves: { meat: 1 },
  sound: 634,
  loot: [...lootPack('meager'), ...lootPack('average'), ...lootPack('gems')],
  onSpawn: namedFrom(['an ophidian warrior', 'an ophidian enforcer']),
});
