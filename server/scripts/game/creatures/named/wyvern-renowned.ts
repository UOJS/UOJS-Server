import { creature, castsSpells, lootPack, poisonBite } from '@uojs/server/scripting';
import { renowned } from './_renowned.ts';

/**
 * Wyvern, from Stygian Abyss on. Goes for people on sight, casts spells, poisons with its blows (deadly), sends back what is summoned against it.
 * No poison up to deadly harms it. Its body yields 10 meat, 20 hides.
 *
 * It sees eighteen tiles about it, and as it dies an artifact may go to one who fought it
 * (game/creatures/named/_renowned.ts).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('wyvern renowned', {
  name: 'Wyvern',
  since: 'sa',
  bodies: [62],
  hue: 0xf3,
  hits: [2412, 2734],
  damage: [29, 35],
  str: 1396,
  dex: 127,
  int: 919,
  stepSeconds: 0.2,
  wrestling: 109,
  tactics: 118,
  skills: {
    Magery: 108.4,
    Meditation: 71.1,
    'Evaluating Intelligence': 109,
    'Resisting Spells': 126.7,
  },
  armor: 70,
  resists: {
    physical: [60, 70],
    fire: [80, 90],
    cold: [70, 80],
    poison: [60, 70],
    energy: [60, 70],
  },
  damageTypes: { physical: 75, fire: 25 },
  aggroRange: 18,
  flees: 0.2,
  fleesByChance: true,
  // Its artifacts: its own, and those it shares with others.
  ...renowned([], ['animated legs of the insane tinker', 'pillar of strength', 'storm caller']),
  poisonImmune: 3,
  carves: { meat: 10, hides: 20 },
  sound: 362,
  sounds: { idle: 0x2d5, anger: 0x2ce, attack: 0x2c9, hurt: 0x2d1, death: 0x2cc },
  dispels: true,
  abilities: [castsSpells(), poisonBite({ level: 3, chance: 0.5 })],
  loot: [...lootPack('ultra rich')],
});
