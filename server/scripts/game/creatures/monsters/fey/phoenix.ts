import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import { aura } from '../../_monster-abilities.ts';

// Its heat (game/creatures/_monster-abilities.ts).
const HEAT = aura('heat');

/**
 * A phoenix. Fights only when it is attacked, casts spells.
 * It can be tamed, by a tamer of 102 or better. Its body yields 1 meat, 36 feathers.
 * Its heat burns those near it (game/creatures/_monster-abilities.ts).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('phoenix', {
  name: 'a phoenix',
  bodies: [832],
  hits: [340, 383],
  damage: [20, 25],
  str: 602,
  dex: 251,
  int: 602,
  stepSeconds: 0.4,
  wrestling: 95,
  tactics: 85,
  skills: {
    'Evaluating Intelligence': 95.1,
    Magery: 95.1,
    Meditation: 87.6,
    'Resisting Spells': 110.5,
    'Detecting Hidden': 75,
  },
  armor: 60,
  resists: { physical: [45, 55], fire: [60, 70], poison: [25, 35], energy: [40, 50] },
  damageTypes: { physical: 50, fire: 50 },
  aggroRange: 0,
  flees: 0.2,
  fleesByChance: true,
  taming: 102,
  petSlots: 4,
  carves: { meat: 1, feathers: 36, meatKind: 'bird' },
  sound: 143,
  abilities: [castsSpells(), HEAT.ability],
  onThink: (self) => HEAT.think(self),
  loot: [...lootPack('filthy rich'), ...lootPack('rich')],
});
