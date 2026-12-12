import { creature, castsSpells, fireBreath, lootPack } from '@uojs/server/scripting';
import { aura } from '../../_monster-abilities.ts';

// Its heat (game/creatures/_monster-abilities.ts).
const HEAT = aura('heat');

/**
 * A fire daemon, from Stygian Abyss on. Goes for people on sight, casts spells, breathes fire.
 * No poison up to regular harms it. Its body yields 1 meat. Its heat burns those near it
 * (game/creatures/_monster-abilities.ts). It rummages through corpses.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('fire daemon', {
  name: 'a fire daemon',
  since: 'sa',
  bodies: [9],
  hue: 0x664,
  hits: [1026, 1174],
  damage: [7, 14],
  str: 522,
  dex: 136,
  int: 347,
  stepSeconds: 0.4,
  wrestling: 59,
  tactics: 90,
  anatomy: 80,
  skills: {
    'Resisting Spells': 102.8,
    'Evaluating Intelligence': 97.8,
    Magery: 98.2,
    Meditation: 96.9,
    'Detecting Hidden': 66,
  },
  armor: 58,
  resists: {
    physical: [45, 60],
    fire: [100, 100],
    cold: [-10, 0],
    poison: [20, 30],
    energy: [30, 40],
  },
  damageTypes: { physical: 20, fire: 80 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  rummages: true,
  poisonImmune: 1,
  carves: { meat: 1 },
  sound: 1149,
  abilities: [castsSpells(), fireBreath(), HEAT.ability],
  onThink: (self) => HEAT.think(self),
  loot: [...lootPack('filthy rich'), ...lootPack('rich')],
});
