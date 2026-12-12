import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import { fromEra, library } from '../../_monster-abilities.ts';

/**
 * A mantra effervescence, from Mondain's Legacy on. Goes for people on sight, casts spells and weaves them as an arcanist.
 * From High Seas its aura of energy burns those about it (game/creatures/_monster-abilities.ts).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('mantra effervescence', {
  name: 'a mantra effervescence',
  since: 'ml',
  bodies: [273],
  hits: [150, 250],
  damage: [21, 25],
  str: 140,
  dex: 125,
  int: 190,
  stepSeconds: 0.4,
  wrestling: 83,
  tactics: 83,
  skills: {
    'Resisting Spells': 110,
    Magery: 100,
    'Evaluating Intelligence': 85,
    Meditation: 95,
    Spellweaving: 93,
  },
  resists: {
    physical: [60, 65],
    fire: [40, 50],
    cold: [40, 50],
    poison: [50, 60],
    energy: [100, 100],
  },
  damageTypes: { physical: 30, energy: 70 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  sound: 1390,
  abilities: [castsSpells(), fromEra('hs', library('AuraOfEnergy'))],
  loot: [...lootPack('filthy rich'), ...lootPack('rich')],
});
