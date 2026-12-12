import { creature, castsSpells, fireBreath, lootPack } from '@uojs/server/scripting';
import { aura } from '../../_monster-abilities.ts';

// Its heat (game/creatures/_monster-abilities.ts).
const HEAT = aura('heat');

/**
 * A fire gargoyle. Goes for people on sight, casts spells, breathes fire.
 * Its body yields 1 meat. Its heat burns those near it
 * (game/creatures/_monster-abilities.ts).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('fire gargoyle', {
  name: 'a fire gargoyle',
  bodies: [130],
  hits: [211, 240],
  damage: [7, 14],
  str: 376,
  dex: 136,
  int: 238,
  stepSeconds: 0.4,
  wrestling: 60,
  tactics: 90,
  anatomy: 80,
  skills: {
    'Evaluating Intelligence': 97.6,
    Magery: 97.6,
    Meditation: 97.6,
    'Resisting Spells': 97.6,
  },
  armor: 32,
  resists: { physical: [30, 35], fire: [50, 60], poison: [20, 30], energy: [20, 30] },
  damageTypes: { physical: 20, fire: 80 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  carves: { meat: 1 },
  sound: 372,
  abilities: [castsSpells(), fireBreath(), HEAT.ability],
  onThink: (self) => HEAT.think(self),
  loot: [...lootPack('rich'), ...lootPack('gems')],
});
