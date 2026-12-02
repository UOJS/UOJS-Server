import { creature } from '@uojs/server/scripting';
import { colossalBlow } from '../../_monster-abilities.ts';

/**
 * A lowland boura, from Stygian Abyss on. Fights only when it is attacked, runs when badly hurt.
 * It can be tamed, by a tamer of 19.1 or better. Its body yields 10 meat, 20 hides. Its colossal
 * blows stun (game/creatures/_monster-abilities.ts).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('lowland boura', {
  name: 'a lowland boura',
  since: 'sa',
  bodies: [715],
  hits: [438, 553],
  damage: [18, 23],
  str: 374,
  dex: 88,
  int: 24,
  stepSeconds: 0.4,
  wrestling: 96,
  tactics: 85,
  anatomy: 83,
  skills: { 'Resisting Spells': 72.9 },
  armor: 16,
  resists: {
    physical: [50, 60],
    fire: [35, 40],
    cold: [10, 20],
    poison: [30, 40],
    energy: [30, 40],
  },
  aggroRange: 0,
  taming: 19.1,
  eats: ['fruits and vegetables'],
  petSlots: 3,
  flees: 0.2,
  carves: { meat: 10, hides: 20, dragonBlood: 8, fur: { amount: 30, hue: 58 } },
  sounds: { idle: 0x5e3, anger: 0x5e0, hurt: 0x5e2, death: 0x5e1 },
  abilities: [colossalBlow()],
  loot: [{ item: 'boura skin' }],
});
