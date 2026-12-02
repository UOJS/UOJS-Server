import { item, type Thing } from '@uojs/server/scripting';
import { HARPSICHORD_PIECES, SONGS, songName, type Harpsichords } from './harpsichords.ts';

/**
 * The harpsichord's pieces, each of which plays its songs, and the
 * harpsichord roll that gives it one (game/items/harpsichords.ts), from
 * High Seas.
 */
const harpsichords = (thing: Thing): Harpsichords | undefined =>
  thing.engine.service<Harpsichords>('harpsichords');

export default [
  item('harpsichord', {
    graphic: HARPSICHORD_PIECES[0]!,
    alsoGraphics: HARPSICHORD_PIECES.slice(1),
    everyOne: true,
    since: 'hs',
    onUse: (piece, by) => harpsichords(piece)?.use(piece, by),
  }),
  item('harpsichord roll', {
    graphic: 0x4ba1,
    since: 'hs',
    onCreate(roll) {
      roll.set('cliloc', 1098233); // Harpsichord Roll
      if (typeof roll.data['song'] !== 'number')
        roll.set('song', SONGS[Math.floor(Math.random() * SONGS.length)]);
    },
    onLook: () => ({ cliloc: 1098233 }),
    onUse: (roll, by) => harpsichords(roll)?.useRoll(roll, by),
    tooltip: (roll) => [{ cliloc: songName(Number(roll.data['song'] ?? SONGS[0])) }],
  }),
];
