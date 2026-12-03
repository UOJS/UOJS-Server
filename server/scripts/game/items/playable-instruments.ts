import { item, system, type Being, type Thing } from '@uojs/server/scripting';

/**
 * The instruments a house holds as add-ons, from the King's Collection
 * (Publish 82, High Seas) on: the cello, the cowbell, the trumpet, and the
 * wall-mounted bells facing south and east. Each is played by using it from within two paces: it sounds its
 * own note, heard by everyone near, and its player can play again a second
 * later ("You must wait to perform another action", 500119, before then).
 * From further off: "I can't reach that" (1019045).
 *
 * The pieces stand in a house from their deeds (game/housing/addons.ts), and
 * play wherever staff place one too.
 */

/** Each piece's graphics, both ways it may face, with its name (the client's) and its note. */
export const PLAYABLE_INSTRUMENTS = [
  { kind: 'cello component', graphics: [0x4c3e, 0x4c3f], cliloc: 1098390, sound: 0x66d },
  { kind: 'cow bell component', graphics: [0x4c5a, 0x4c5b], cliloc: 1098418, sound: 0x66e },
  { kind: 'trumpet component', graphics: [0x4c3c, 0x4c3d], cliloc: 1098388, sound: 0x66f },
  { kind: 'wall mounted bell south component', graphics: [0x4c5c], cliloc: 1154162, sound: 0x66c },
  { kind: 'wall mounted bell east component', graphics: [0x4c5d], cliloc: 1154163, sound: 0x66c },
] as const;

const REACH = 2;
/** How long, in seconds, before its player may play again. */
const PLAYED_SECONDS = 1;

interface Playing {
  play(piece: Thing, by: Being, sound: number): void;
}

const pieces = PLAYABLE_INSTRUMENTS.map(({ kind, graphics, cliloc, sound }) => {
  const [graphic, ...also] = graphics;
  return item(kind, {
    graphic,
    alsoGraphics: also,
    everyOne: true,
    since: 'hs',
    onCreate(piece) {
      piece.set('cliloc', cliloc);
    },
    onUse(piece, by) {
      by.engine.service<Playing>('playable-instruments')?.play(piece, by, sound);
    },
  });
});

const playing = system(
  'playable-instruments',
  ({ engine, provide, onLogout }) => {
    /** Until when (the game's seconds) each player is busy playing, by serial. */
    const busy = new Map<number, number>();
    onLogout((who) => void busy.delete(who.serial));

    function play(piece: Thing, by: Being, sound: number): void {
      const spot = piece.spot;
      if (!spot || piece.map !== by.map || by.distanceTo(spot) > REACH)
        return by.tellCliloc(1019045); // I can't reach that.
      const now = engine.now();
      if ((busy.get(by.serial) ?? 0) > now) return by.tellCliloc(500119); // You must wait to perform another action.
      busy.set(by.serial, now + PLAYED_SECONDS);
      engine.soundAt({ x: by.x, y: by.y, z: by.z, map: by.map }, sound);
    }

    provide('playable-instruments', { play } satisfies Playing);
  },
  {
    about:
      'The cello, cowbell, trumpet and wall-mounted bells sound their note when used from within two paces (High Seas on, Publish 82).',
    since: 'hs',
  },
);

export default [...pieces, playing];
