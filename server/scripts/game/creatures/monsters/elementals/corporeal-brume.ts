import { creature, lootPack } from '@uojs/server/scripting';
import { aura } from '../../_monster-abilities.ts';

// Its cold (game/creatures/_monster-abilities.ts).
const COLD = aura('cold');

/**
 * A corporeal brume. Goes for people on sight.
 * Its cold hurts those near it (game/creatures/_monster-abilities.ts).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('corporeal brume', {
  name: 'a corporeal brume',
  bodies: [260],
  hits: [1150, 1250],
  damage: [21, 25],
  str: 425,
  dex: 125,
  int: 55,
  stepSeconds: 0.4,
  wrestling: 113,
  tactics: 113,
  anatomy: 105,
  skills: { 'Resisting Spells': 87.5 },
  resists: {
    physical: [100, 100],
    fire: [40, 50],
    cold: [40, 50],
    poison: [50, 60],
    energy: [30, 40],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  sound: 1387,
  abilities: [COLD.ability],
  onThink: (self) => COLD.think(self),
  loot: [...lootPack('filthy rich'), ...lootPack('rich')],
});
