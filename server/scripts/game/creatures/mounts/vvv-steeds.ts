import { creature } from '@uojs/server/scripting';

/**
 * Vice vs Virtue's war steeds, from High Seas (game/features/vice-vs-virtue/index.ts): a war
 * horse and a war ostard, brought out of their statuettes bonded to their
 * buyer, in Vice's or Virtue's colour. Fights only when it is attacked; its
 * master may ride it. Its battle readiness, kept by the Essence of Courage,
 * runs down a point a day, and at none it is gone; let go, it is gone too,
 * and it may not be given to another.
 */
const steed = (kind: string, name: string, body: number) =>
  creature(kind, {
    name,
    bodies: [body],
    hits: [240, 240],
    damage: [5, 8],
    str: 350,
    dex: 125,
    int: 60,
    stepSeconds: 0.2,
    wrestling: 60,
    tactics: 60,
    resists: {
      physical: [40, 50],
      fire: [30, 40],
      cold: [30, 40],
      poison: [30, 40],
      energy: [30, 40],
    },
    aggroRange: 0,
    sound: body === 0xe2 ? 168 : 624,
    ridable: true,
    since: 'hs',
  });

export default [
  steed('vvv war horse', 'a war horse', 0xe2),
  steed('vvv war ostard', 'a war ostard', 0xda),
];
