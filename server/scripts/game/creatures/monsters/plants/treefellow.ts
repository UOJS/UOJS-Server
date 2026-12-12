import { creature, lootPack } from '@uojs/server/scripting';

/**
 * A treefellow. Goes on sight only for those whose karma is below nothing.
 * It carries 23 to 34 logs.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('treefellow', {
  name: 'a treefellow',
  bodies: [301],
  hits: [118, 132],
  damage: [12, 16],
  str: 208,
  dex: 43,
  int: 78,
  stepSeconds: 0.4,
  wrestling: 75,
  tactics: 78,
  skills: { 'Resisting Spells': 47.6 },
  armor: 24,
  resists: { physical: [20, 25], cold: [50, 60], poison: [30, 35], energy: [20, 30] },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  goesFor: 'evil',
  sounds: { idle: 0x1bb, attack: 0x2a0, death: 0x1f },
  bleedImmune: true,
  loot: [...lootPack('average'), { item: 'log', amount: [23, 34] }],
});
