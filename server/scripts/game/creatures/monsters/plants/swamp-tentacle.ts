import { creature, lootPack } from '@uojs/server/scripting';
import { REAGENTS } from '../../_tokuno-creatures.ts';

/**
 * A swamp tentacle. Goes for people on sight.
 * No poison up to greater harms it.
 * It carries three of a reagent.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('swamp tentacle', {
  name: 'a swamp tentacle',
  bodies: [66],
  hits: [58, 72],
  damage: [6, 12],
  str: 108,
  dex: 76,
  int: 23,
  stepSeconds: 0.4,
  wrestling: 73,
  tactics: 73,
  skills: { 'Resisting Spells': 17.6 },
  armor: 28,
  resists: {
    physical: [25, 35],
    fire: [10, 20],
    cold: [10, 20],
    poison: [60, 80],
    energy: [10, 20],
  },
  damageTypes: { physical: 40, poison: 60 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 2,
  sound: 352,
  loot: [...lootPack('average'), { item: REAGENTS, amount: 3 }],
});
