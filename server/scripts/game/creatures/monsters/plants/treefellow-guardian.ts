import { creature, lootPack } from '@uojs/server/scripting';

/**
 * A Treefellow Guardian, from Stygian Abyss on. Goes on sight only for those whose karma is below nothing.
 * It carries 23 to 34 logs.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('treefellow guardian', {
  name: 'a Treefellow Guardian',
  since: 'sa',
  bodies: [301],
  hits: [724, 900],
  damage: [12, 16],
  str: 603,
  dex: 43,
  int: 447,
  stepSeconds: 0.4,
  wrestling: 75,
  tactics: 78,
  skills: { 'Resisting Spells': 47.6 },
  armor: 24,
  resists: { physical: [30, 35], cold: [50, 60], poison: [20, 30], energy: [80, 90] },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  goesFor: 'evil',
  sounds: { idle: 0x1bb, attack: 0x2a0, death: 0x1f },
  bleedImmune: true,
  loot: [
    ...lootPack('average'),
    { item: 'treefellow wood', chance: 0.05 },
    { item: 'log', amount: [23, 34] },
  ],
});
