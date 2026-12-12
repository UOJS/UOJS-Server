import { creature, type CreatureScript } from '@uojs/server/scripting';

/**
 * The enraged creatures of the forest: a rabbit, a great hart, a hind, a
 * black bear and an eagle such as a meer mage calls against one who harms
 * it. Each looks as the gentle beast does and is called as it is, but goes
 * for people on sight, cannot be tamed, and may be anywhere from frail to
 * strong. Called for the fight, they are never saved: a restart ends them.
 *
 * Their numbers can be changed from the panel's Scripts page without touching this file.
 */
const enraged = (name: string, body: number, sound: number, quiet = false): CreatureScript => ({
  name,
  bodies: [body],
  hits: [50, 200],
  damage: [1, 4],
  str: 125,
  dex: 125,
  int: 10,
  stepSeconds: 0.4,
  wrestling: 0,
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  karma: -1000,
  sound,
  // A rabbit and a deer make no sound until they fight.
  ...(quiet ? { sounds: { idle: 0, anger: 0 } } : {}),
});

export default [
  creature('enraged rabbit', enraged('a rabbit', 0xcd, 0xc7, true)),
  creature('enraged hart', enraged('a great hart', 0xea, 0x80, true)),
  creature('enraged hind', enraged('a hind', 0xed, 0x80, true)),
  creature('enraged black bear', enraged('a black bear', 0xd3, 0xa3)),
  creature('enraged eagle', enraged('an eagle', 0x5, 0x2ee)),
];
