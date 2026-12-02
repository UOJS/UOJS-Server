import { creature } from '@uojs/server/scripting';

/**
 * Lenley the snitch, a ratman of Sanctuary, from Mondain's Legacy on: the escort of
 * his own quest, Freedom! (game/quests/sanctuary.ts), and so of good standing.
 * Fights only when it is attacked.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('lenley', {
  name: 'Lenley',
  since: 'ml',
  bodies: [42],
  hits: [58, 72],
  damage: [4, 5],
  str: 108,
  dex: 91,
  int: 48,
  stepSeconds: 1,
  wrestling: 63,
  tactics: 63,
  skills: { 'Resisting Spells': 47.6, Hiding: 75 },
  armor: 28,
  resists: {
    physical: [25, 30],
    fire: [10, 20],
    cold: [10, 20],
    poison: [10, 20],
    energy: [10, 20],
  },
  aggroRange: 0,
  notoriety: 'innocent',
});
