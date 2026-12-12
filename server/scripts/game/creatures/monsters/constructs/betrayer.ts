import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import { colossalBlow, fromEra } from '../../_monster-abilities.ts';

/**
 * A betrayer. Goes for people on sight, casts spells.
 * No poison up to lethal harms it. Its body yields 1 meat.
 * From Samurai Empire its colossal blows stun (game/creatures/_monster-abilities.ts).
 * It carries a power crystal.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('betrayer', {
  name: 'a betrayer',
  bodies: [767],
  hits: [241, 300],
  damage: [16, 22],
  str: 451,
  dex: 91,
  int: 176,
  stepSeconds: 0.4,
  wrestling: 95,
  tactics: 95,
  anatomy: 95,
  skills: {
    'Evaluating Intelligence': 95.1,
    Magery: 75.1,
    Meditation: 95.1,
    'Resisting Spells': 125.1,
  },
  armor: 65,
  resists: {
    physical: [60, 70],
    fire: [60, 70],
    cold: [60, 70],
    poison: [30, 40],
    energy: [20, 30],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 4,
  carves: { meat: 1 },
  sounds: { attack: 0x23b, hurt: 0x140, death: 0x423 },
  abilities: [castsSpells(), fromEra('se', colossalBlow())],
  loot: [
    ...lootPack('filthy rich'),
    ...lootPack('rich'),
    ...lootPack('gems'),
    { item: 'power crystal' },
  ],
});
