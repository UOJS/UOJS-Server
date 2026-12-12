import { creature } from '@uojs/server/scripting';
import { aura } from '../../_monster-abilities.ts';

// Its cold (game/creatures/_monster-abilities.ts).
const COLD = aura('cold');

/**
 * Frost Mite. Goes for people on sight.
 * It can be tamed, by a tamer of 102 or better. Its body yields 5 meat.
 * Its cold hurts those near it (game/creatures/_monster-abilities.ts).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('frost mite', {
  name: 'Frost Mite',
  since: 'tol',
  bodies: [1424],
  hits: [800, 1000],
  damage: [21, 28],
  str: 1017,
  dex: 164,
  int: 283,
  stepSeconds: 0.4,
  wrestling: 90,
  tactics: 88,
  skills: { 'Resisting Spells': 67.5, 'Detecting Hidden': 70 },
  resists: {
    physical: [60, 70],
    fire: [15, 25],
    cold: [90, 100],
    poison: [50, 70],
    energy: [40, 45],
  },
  damageTypes: { physical: 0, cold: 100 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  taming: 102,
  petSlots: 3,
  carves: { meat: 5 },
  sounds: { idle: 0x4e7, anger: 0x4e8, attack: 0x4e6, hurt: 0x4e9, death: 0x4e5 },
  onThink: (self) => COLD.think(self),
  abilities: [COLD.ability],
});
