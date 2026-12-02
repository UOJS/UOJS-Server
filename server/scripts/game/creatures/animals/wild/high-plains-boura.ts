import { creature } from '@uojs/server/scripting';
import { tailSwipe } from '../../_stygian-creatures.ts';
import { colossalBlow } from '../../_monster-abilities.ts';

/**
 * A high plains boura, from Stygian Abyss on. Fights only when it is attacked, runs when badly hurt.
 * It can be tamed, by a tamer of 47.1 or better. Its body yields 10 meat, 22 hides.
 * Its tail swipe stuns or confuses, and its colossal blows stun
 * (game/creatures/_monster-abilities.ts).
 * One in two hundred carries the boura tail shield.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('high plains boura', {
  name: 'a high plains boura',
  since: 'sa',
  bodies: [715],
  hits: [555, 618],
  damage: [20, 25],
  str: 418,
  dex: 93,
  int: 28,
  stepSeconds: 0.4,
  wrestling: 110,
  tactics: 101,
  anatomy: 100,
  skills: { 'Resisting Spells': 65.4 },
  armor: 16,
  resists: {
    physical: [50, 60],
    fire: [35, 40],
    cold: [10, 20],
    poison: [30, 40],
    energy: [30, 40],
  },
  aggroRange: 0,
  taming: 47.1,
  eats: ['fruits and vegetables'],
  petSlots: 3,
  flees: 0.2,
  carves: { meat: 10, hides: 22, dragonBlood: 8, fur: { amount: 30, hue: 153 } },
  sounds: { idle: 0x5e3, anger: 0x5e0, hurt: 0x5e2, death: 0x5e1 },
  abilities: [tailSwipe(), colossalBlow()],
  loot: [{ item: 'boura skin' }, { item: 'boura tail shield', chance: 0.005 }],
});
