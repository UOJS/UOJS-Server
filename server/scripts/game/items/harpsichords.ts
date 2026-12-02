import { system, type Being, type Thing } from '@uojs/server/scripting';
import { Sheet, previews, windowKind } from '../_ui/index.ts';

/**
 * The harpsichord, from High Seas (the 15th anniversary's, Publish 78, and
 * one of the 20th anniversary token's gifts, game/features/anniversary-gifts/index.ts): an
 * add-on of a house (game/housing/addons.ts), facing south or east, in one of ten
 * colours, that plays its songs.
 *
 * - Used from within three paces by a friend of its house, or by whoever
 *   placed it, it shows its songs ("Harpsichord Song Selection", 1152961):
 *   each one chosen is played to its player as music (the client's own pieces
 *   88 to 102, named 1152998 to 1153012), and "Stop Song" (1075207) stops it.
 *   Another is told 502092; one too far, 1019045.
 * - It has no songs of its own: each comes from a harpsichord roll (1098233,
 *   one of the fifteen songs at random, shown on it), used from the pack and
 *   aimed at the harpsichord ("Which Harpsichord do you wish to use this on?",
 *   1153037): the roll is fed in (1153058), or it has that song already
 *   (1153059), or what was aimed at is no harpsichord (1153038). Its songs go
 *   with its deed when it is re-deeded ("Has ~1_count~ Songs", 1153057).
 * - The rolls: one creature in twenty slain on Ter Mur leaves one on its
 *   body, as it does Ter Mur's imbuing ingredients.
 *
 * Offered as "harpsichords".
 */

export interface Harpsichords {
  use(piece: Thing, by: Being): void;
  useRoll(roll: Thing, by: Being): void;
  songsOf(piece: Thing): number[];
}

interface Addons {
  piecesOf(piece: Thing): Thing[];
  placedBy(piece: Thing): number | undefined;
  deedDataOf(piece: Thing): Readonly<Record<string, unknown>> | undefined;
  keepWithDeed(piece: Thing, data: Record<string, unknown>): boolean;
}
interface Houses {
  befriends(by: Being, house: number): boolean;
}

/** The songs, by the client's music numbers, and their names (1152910 + the number). */
export const SONGS = Array.from({ length: 15 }, (_, i) => 88 + i);
export const songName = (song: number): number => 1152910 + song;
/** The harpsichord's pieces, south and east. */
export const HARPSICHORD_PIECES = Array.from({ length: 14 }, (_, i) => 25532 + i);
const ROLL_CHANCE = 0.05;
const TER_MUR = 5;
const SONG_WINDOW = 0x7f;
windowKind(SONG_WINDOW, import.meta.url, "a harpsichord's songs");

/** What the song window's buttons stand for: a song, by the client's music number, Stop Song, or CANCEL. */
type SongPress = { song: number } | 'stop' | 'cancel';

/** The song window, as the game sends it: each song fed in with its button, then Stop Song and CANCEL. */
function songSheet(songs: readonly number[]): Sheet<SongPress> {
  const sheet = new Sheet<SongPress>({
    width: 270,
    height: 370,
    at: [100, 100],
    frame: 0,
    kind: SONG_WINDOW,
  })
    .panel(0, 0, 270, 370, 0x2454)
    .cliloc(10, 10, 250, 18, 1152961, 0x4000); // Harpsichord Song Selection
  songs.forEach((song, i) =>
    sheet
      .button(10, 37 + i * 20, { song }, [0xfa5, 0xfa6])
      .cliloc(50, 37 + i * 20, 150, 20, songName(song), 0x90d),
  );
  return sheet
    .button(10, 340, 'stop', [0xfab, 0xfac])
    .cliloc(50, 340, 100, 20, 1075207, 0x10) // Stop Song
    .button(230, 340, 'cancel', [0xfb4, 0xfb5])
    .cliloc(120, 340, 100, 20, 1150300, 0x3e00); // CANCEL
}

previews(
  'harpsichord songs',
  {
    'no songs yet': () => songSheet([]),
    'three songs': () => songSheet([88, 91, 99]),
    'every song': () => songSheet(SONGS),
  },
  {
    description: 'A harpsichord of a house, used by a friend of it: the songs fed into it.',
    file: import.meta.url,
  },
);

export default system(
  'harpsichords',
  ({ engine, shard, provide, use, onDeath }) => {
    const addons = (): Addons | undefined => use<Addons>('addons');
    const songsOf = (piece: Thing): number[] => {
      const songs = addons()?.deedDataOf(piece)?.['songs'];
      return Array.isArray(songs)
        ? songs.filter((one): one is number => typeof one === 'number')
        : [];
    };
    const reach = (thing: Thing, by: Being): number =>
      thing.spot && thing.map === by.map ? by.distanceTo({ map: by.map, ...thing.spot }) : Infinity;

    function use_(piece: Thing, by: Being): void {
      if (reach(piece, by) > 3) return void by.tellCliloc(1019045); // I can't reach that.
      const house = engine.houseAt(by)?.serial;
      const may =
        by.isStaff ||
        (house !== undefined && use<Houses>('houses')?.befriends(by, house) === true) ||
        addons()?.placedBy(piece) === by.serial;
      if (!may) return void by.tellCliloc(502092); // You must be in your house to do this.
      songSheet(songsOf(piece)).showThen(by, (answer) => {
        const pressed = answer?.pressed;
        if (pressed === 'stop') return by.playMusic(undefined);
        if (typeof pressed === 'object' && songsOf(piece).includes(pressed.song))
          by.playMusic(pressed.song);
      });
    }

    function useRoll(roll: Thing, by: Being): void {
      if (!by.pack || !roll.isWithin(by.pack)) return void by.tellCliloc(1054107); // This item must be in your backpack.
      by.tellCliloc(1153037); // Which Harpsichord do you wish to use this on?
      by.pickThen(
        (picked) => {
          const piece = picked?.thing;
          if (!roll.exists || !by.pack || !roll.isWithin(by.pack)) return;
          if (
            !piece ||
            !HARPSICHORD_PIECES.includes(piece.graphic) ||
            addons()?.placedBy(piece) === undefined ||
            reach(piece, by) > 2
          )
            return void by.tellCliloc(1153038); // Use this on an Harpsichord.
          const song = Number(roll.data['song']);
          const songs = songsOf(piece);
          if (songs.includes(song)) return void by.tellCliloc(1153059, piece); // The Harpsichord already has this song.
          addons()?.keepWithDeed(piece, { songs: [...songs, song] });
          roll.remove();
          by.tellCliloc(1153058, piece); // You carefully feed the roll into the Harpsichord.
          engine.announce('harpsichords.song', { ...engine.describe(by), song });
        },
        undefined,
        { ground: false },
      );
    }

    // One creature in twenty slain on Ter Mur leaves a roll on its body.
    onDeath((victim) => {
      if (!engine.era.atLeast('hs') || victim.isPlayer || victim.map !== TER_MUR) return;
      if (victim.masterSerial !== undefined || victim.summoned) return;
      if (Math.random() >= ROLL_CHANCE) return;
      const body = shard
        .thingsAt({ map: victim.map, x: victim.x, y: victim.y, z: victim.z })
        .filter((thing) => thing.graphic === 0x2006)
        .at(-1);
      body?.add('harpsichord roll', 1);
    });

    provide('harpsichords', { use: use_, useRoll, songsOf } satisfies Harpsichords);
  },
  {
    about:
      "The harpsichord (from High Seas): a house's add-on that plays the songs fed into it from harpsichord rolls, which Ter Mur's creatures leave now and then.",
    since: 'hs',
  },
);
