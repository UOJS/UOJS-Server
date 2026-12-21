import { creature } from '@uojs/server/scripting';
import { colossalBlow, fromEra } from '../../_monster-abilities.ts';

/**
 * A golem, of the halls the golem controllers keep: a thing of metal that
 * goes for anyone near, is hurt by neither fire nor any poison, sends back
 * what is summoned against it, and is deaf to bards (a golem is, unless it is
 * someone's, and no golem here is). It carries thirteen to twenty-one iron
 * ingots and, now and then, gears (a quarter of the time), an arcane gem
 * (a fifth of the time), a clockwork assembly (fifteen times in a hundred)
 * and a power crystal (a tenth of the time).
 *
 * From Samurai Empire its colossal blows stun (game/creatures/_monster-abilities.ts),
 * and from Mondain's Legacy one in twenty leaves a music box's gear
 * (game/features/heritage-items/index.ts).
 */
export default creature('golem', {
  name: 'a golem',
  bodies: [752],
  hits: [151, 210],
  damage: [13, 24],
  str: 300,
  dex: 88,
  int: 125,
  stepSeconds: 0.8,
  wrestling: 170,
  tactics: 80,
  skills: { 'Resisting Spells': 80, 'Detecting Hidden': 47 },
  resists: {
    physical: [40, 60],
    fire: [100, 100],
    cold: [20, 30],
    poison: [10, 25],
    energy: [30, 45],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  bleedImmune: true,
  poisonImmune: 4,
  dispels: true,
  fame: 3500,
  karma: -3500,
  sound: 541,
  sounds: { anger: 0x21d, attack: 0x232 },
  loot: [
    { item: 'iron ingot', amount: [13, 21] },
    { item: 0x1053, chance: 0.25 },
    { item: 'arcane gem', chance: 0.2 },
    { item: 'clockwork assembly', chance: 0.15 },
    { item: 'power crystal', chance: 0.1 },
  ],
  abilities: [fromEra('se', colossalBlow())],
  // A made thing: it takes no food from the hand.
  eats: [],
});
