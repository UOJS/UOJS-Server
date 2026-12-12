import { creature, lootPack } from '@uojs/server/scripting';
import { reflectsSpells } from '../../../magic/_spell-wards.ts';
import { giveBack, noteHurt } from './_ore-elementals.ts';

/**
 * A copper elemental. Goes for people on sight, sends back what is summoned against it.
 * It carries two copper ore.
 * Every spell cast at it is turned back on its caster, and half of every blow
 * struck at it is given back to the striker, as harm nothing resists (_ore-elementals.ts).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('copper elemental', {
  name: 'a copper elemental',
  bodies: [109],
  hits: [136, 153],
  damage: [9, 16],
  str: 241,
  dex: 136,
  int: 82,
  stepSeconds: 0.4,
  wrestling: 80,
  tactics: 80,
  skills: { 'Resisting Spells': 72.6 },
  armor: 26,
  resists: {
    physical: [30, 40],
    fire: [30, 40],
    cold: [30, 40],
    poison: [20, 30],
    energy: [10, 20],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  bleedImmune: true,
  sound: 268,
  dispels: true,
  abilities: [reflectsSpells()],
  loot: [...lootPack('average'), ...lootPack('gems', 2), { item: 'copper ore', amount: 2 }],
  onHurt: noteHurt,
  onOrder(self, what, about) {
    if (what === 'got melee attack') giveBack(self, about, true);
  },
  since: 'uor',
});
