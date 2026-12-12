import { creature, lootPack } from '@uojs/server/scripting';
import { fromEra, library } from '../../_monster-abilities.ts';
import { reflectsSpells } from '../../../magic/_spell-wards.ts';
import { burst, giveBack, noteHurt } from './_ore-elementals.ts';

/**
 * A valorite elemental. Goes for people on sight, sends back what is summoned against it.
 * From Time of Legends its poison breath (game/creatures/_monster-abilities.ts).
 * It carries 25 valorite ore.
 * Every spell cast at it is turned back on its caster, half of every blow a
 * player strikes at it is given back as harm nothing resists, and it bursts as it dies,
 * burning those within four tiles (_ore-elementals.ts).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('valorite elemental', {
  name: 'a valorite elemental',
  bodies: [112],
  hits: [136, 153],
  damage: [28, 28],
  str: 241,
  dex: 136,
  int: 82,
  stepSeconds: 0.4,
  wrestling: 80,
  tactics: 80,
  skills: { 'Resisting Spells': 72.6 },
  armor: 38,
  resists: {
    physical: [65, 75],
    fire: [50, 60],
    cold: [50, 60],
    poison: [50, 60],
    energy: [40, 50],
  },
  damageTypes: { physical: 25, fire: 25, cold: 25, energy: 25 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  bleedImmune: true,
  sound: 268,
  dispels: true,
  abilities: [fromEra('tol', library('PoisonBreath')), reflectsSpells()],
  loot: [...lootPack('filthy rich'), ...lootPack('gems', 4), { item: 'valorite ore', amount: 25 }],
  onHurt: noteHurt,
  onOrder(self, what, about) {
    if (what === 'got melee attack') giveBack(self, about, false);
  },
  onDeath: (self) => burst(self),
  since: 'uor',
});
