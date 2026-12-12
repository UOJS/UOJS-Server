import { creature, lootPack } from '@uojs/server/scripting';

/**
 * A feral treefellow. Fights only when it is attacked.
 * It carries twenty-three to thirty-four logs.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('feral treefellow', {
  name: 'a feral treefellow',
  bodies: [301],
  hits: [1170, 1320],
  damage: [26, 35],
  str: 1476,
  dex: 426,
  int: 776,
  stepSeconds: 0.4,
  wrestling: 75,
  tactics: 78,
  skills: { 'Resisting Spells': 47.6 },
  armor: 24,
  resists: { physical: [60, 70], cold: [70, 80], poison: [60, 70], energy: [40, 60] },
  aggroRange: 0,
  flees: 0.2,
  fleesByChance: true,
  sounds: { idle: 0x1bb, attack: 0x2a0, death: 0x1f },
  bleedImmune: true,
  loot: [...lootPack('average'), { item: 'log', amount: [23, 34] }],
});
