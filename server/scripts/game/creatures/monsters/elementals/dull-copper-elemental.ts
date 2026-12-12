import { creature, lootPack } from '@uojs/server/scripting';
import { burst } from './_ore-elementals.ts';

/**
 * A dull copper elemental. Goes for people on sight, sends back what is summoned against it.
 * It carries two dull copper ore.
 * It bursts as it dies, burning those within four tiles (_ore-elementals.ts).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('dull copper elemental', {
  name: 'a dull copper elemental',
  bodies: [110],
  hits: [136, 153],
  damage: [9, 16],
  str: 241,
  dex: 136,
  int: 82,
  stepSeconds: 0.4,
  wrestling: 80,
  tactics: 80,
  skills: { 'Resisting Spells': 72.6 },
  armor: 20,
  resists: {
    physical: [30, 40],
    fire: [30, 40],
    cold: [10, 20],
    poison: [20, 30],
    energy: [20, 30],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  bleedImmune: true,
  sound: 268,
  dispels: true,
  loot: [...lootPack('average'), ...lootPack('gems', 2), { item: 'dull copper ore', amount: 2 }],
  onDeath: (self) => burst(self),
  since: 'uor',
});
