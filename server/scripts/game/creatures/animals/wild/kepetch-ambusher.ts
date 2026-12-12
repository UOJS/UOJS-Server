import { creature, lootPack } from '@uojs/server/scripting';
import { ambush, ambushThink } from '../../_stygian-creatures.ts';

/**
 * A kepetch ambusher, from Stygian Abyss on. Goes for people on sight.
 * Its body yields 7 meat, 12 hides; it carries five raw ribs.
 * Out of a fight it hides now and then, to take its prey by surprise.
 * One in ten carries kepetch wax.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('kepetch ambusher', {
  name: 'a kepetch ambusher',
  since: 'sa',
  bodies: [726],
  hits: [533, 544],
  damage: [7, 17],
  str: 443,
  dex: 242,
  int: 46,
  stepSeconds: 0.4,
  wrestling: 111,
  tactics: 117,
  anatomy: 109,
  skills: { 'Resisting Spells': 96, Stealth: 125, Hiding: 125 },
  resists: {
    physical: [73, 95],
    fire: [57, 70],
    cold: [50, 60],
    poison: [55, 65],
    energy: [70, 95],
  },
  damageTypes: { physical: 80, poison: 20 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  carves: { meat: 7, hides: 12, dragonBlood: 8, fur: { amount: 15, hue: 343 } },
  sounds: { idle: 0x609, anger: 0x606, hurt: 0x608, death: 0x607 },
  abilities: [ambush()],
  onThink: ambushThink,
  loot: [
    ...lootPack('average', 2),
    { item: 0x09f1, amount: 5 },
    { item: 'kepetch wax', chance: 0.1 },
  ],
});
