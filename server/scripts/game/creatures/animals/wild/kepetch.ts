import { creature, lootPack } from '@uojs/server/scripting';
import { viciousBite } from '../../_stygian-creatures.ts';

/**
 * A kepetch, from Stygian Abyss on. Goes for people on sight.
 * Its body yields 5 meat, 14 hides.
 * Its bite festers: 5 at once, 5 more each twenty seconds after, to 50 a time.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('kepetch', {
  name: 'a kepetch',
  since: 'sa',
  bodies: [726],
  hits: [300, 400],
  damage: [7, 17],
  str: 359,
  dex: 189,
  int: 40,
  stepSeconds: 0.4,
  wrestling: 111,
  tactics: 120,
  anatomy: 122,
  skills: { 'Resisting Spells': 93.7, 'Detecting Hidden': 25, Parrying: 65 },
  resists: {
    physical: [55, 75],
    fire: [40, 60],
    cold: [40, 50],
    poison: [50, 70],
    energy: [60, 70],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  carves: { meat: 5, hides: 14, dragonBlood: 8, fur: { amount: 15, hue: 343 } },
  sounds: { idle: 0x609, anger: 0x606, hurt: 0x608, death: 0x607 },
  abilities: [viciousBite()],
  loot: [...lootPack('average', 2)],
});
