import { item, system, type Being, type Thing } from '@uojs/server/scripting';
import { Sheet, previews } from '../../_ui/index.ts';

/**
 * The Strange Contraption in the Solen hives, from Age of Shadows on: a
 * water purifier on a table by a pool, deep in the hives (5668, 1925), under
 * Felucca and under Trammel alike.
 *
 * - **Its book**, double-clicked within two tiles, opens a page saying what
 *   the device is for and what it takes (1055141): a plague beast core, some
 *   moonfire brew and a fragment of obsidian. Further away: "I can't reach
 *   that." (1019045), over oneself.
 * - **Its switch** (the lever, 0x1922) has "Use this device" (3006190) on its
 *   menu, from up to sixteen tiles. Chosen more than two tiles from it: "I
 *   can't reach that.". Thrown again within an hour of working for someone:
 *   1060001. With a plague beast mutation core (the plague beast lord's
 *   dissection), a bottle of magical moonfire brew (the Hag's) and a section
 *   of an obsidian statue (the Collector's) anywhere in the pack, it takes all
 *   three (the obsidian whole, however many sections it holds), rumbles
 *   (0x21E), says 1055143 and gives 500 karma, straight, as a locked karma
 *   or a high one does not lessen. Without them: 1055142, in its green.
 * - The rest of it (the lens, the pipes, the crystal, the brazier) is named
 *   "a strange contraption"; the table, the book and the pool are as the
 *   client names them. None of it can be moved.
 *
 * Its clilocs sit beside the Hag's (1055xxx), and what it takes is to be had
 * only from Age of Shadows on, so it stands from then. Placed by itself on
 * each of the two maps that is open; staff may take it away and place it
 * again from the panel (it stays away until they do). The hour between uses
 * is not saved, like any timer: a restart clears it. Offered as
 * "strange-contraption".
 */

export const CONTRAPTION_AT = { x: 5668, y: 1925, z: 0 } as const;
/** The maps it stands on: Felucca and Trammel. */
const MAPS = [0, 1] as const;
const SWITCH = 6434; // 0x1922
const BOOK = 0x0ff4;
const KIND = 'strange contraption';
const BOOK_KIND = 'strange contraption book';
const COOLDOWN_SECONDS = 3600;
const KARMA = 500;
/** The kinds of the three ingredients. */
const CORE = 'plague beast mutation core';
const BREW = 'moonfire brew';
const OBSIDIAN = 'obsidian';

/** Its pieces, each from the add-on's spot: plain ones by graphic, the contraption's own by `named`. */
const PIECES: readonly {
  graphic: number;
  dx: number;
  dy: number;
  dz: number;
  hue?: number;
  named?: boolean;
  book?: boolean;
}[] = [
  // The table.
  { graphic: 2923, dx: 1, dy: 2, dz: 1 },
  { graphic: 2924, dx: 1, dy: 1, dz: 1 },
  // The book.
  { graphic: BOOK, dx: 1, dy: 2, dz: 7, book: true },
  // The water.
  { graphic: 6063, dx: -1, dy: 0, dz: 1 },
  { graphic: 6066, dx: 0, dy: 0, dz: 1 },
  { graphic: 6064, dx: -1, dy: 1, dz: 1 },
  { graphic: 6065, dx: 0, dy: 1, dz: 1 },
  // The contraption.
  { graphic: 4758, dx: 0, dy: -1, dz: 1, named: true },
  { graphic: 4758, dx: 0, dy: 0, dz: 1, named: true },
  { graphic: 2813, dx: 2, dy: 0, dz: 19, named: true },
  { graphic: 2815, dx: 1, dy: 0, dz: 19, named: true },
  { graphic: 2816, dx: 2, dy: 0, dz: 16, named: true },
  { graphic: 2818, dx: 1, dy: 0, dz: 16, named: true },
  { graphic: 4715, dx: 1, dy: 0, dz: 1, named: true },
  { graphic: 2643, dx: 1, dy: 0, dz: 3, named: true },
  { graphic: SWITCH, dx: 2, dy: 0, dz: 1, named: true },
  { graphic: 4758, dx: -1, dy: 0, dz: 0, hue: 1545, named: true },
  { graphic: 4272, dx: -1, dy: 0, dz: 1, hue: 1545, named: true },
  { graphic: 6039, dx: 2, dy: 0, dz: 20, hue: 999, named: true },
  { graphic: 6040, dx: 1, dy: 0, dz: 20, hue: 999, named: true },
];

/** The book's page: a book open, and what the device is for. */
export function contraptionBookWindow(): Sheet<never> {
  return new Sheet<never>({ width: 360, height: 240, frame: 0, at: [35, 70] })
    .picture(0, 0, 500)
    .cliloc(40, 17, 150, 220, 1055141); // This device is used to purify water. ...
}

previews('strange contraption book', { 'the page': () => contraptionBookWindow() });

/** What this system offers under the name "strange-contraption". */
export interface StrangeContraption {
  /** Its book double-clicked. */
  readBook(book: Thing, by: Being): void;
  /** Its switch's menu: Use this device. */
  thingMenu(viewer: Being, thing: Thing): { cliloc: number; range: number; run: () => void }[];
  /** The switch thrown: purifies the water, or says why not. */
  use(by: Being, lever: Thing): void;
  /** Places it where it is missing on its maps (not where staff took it away, unless `byStaff`): how many pieces were made. */
  place(byStaff?: boolean): number;
  /** Takes it away from its maps; by staff, it stays away until staff place it. How many pieces went. */
  remove(byStaff?: boolean): number;
  status(): ContraptionStatus;
}

export interface ContraptionStatus {
  placed: { map: number; pieces: number; x: number; y: number; z: number }[];
  removedByStaff: boolean;
  /** Those who may not throw the switch again yet, and the seconds until they may. */
  waiting: { serial: number; seconds: number }[];
}

interface Placed {
  maps: Record<string, number[]>;
}

const contraption = system(
  'strange-contraption',
  ({ engine, shard, store, provide, api, after, every }) => {
    /** When each who threw the switch may throw it again, in seconds by the game's clock. Not saved, as a timer is not. */
    const nextUse = new Map<number, number>();
    const placed = (): Placed => store.get<Placed>('placed') ?? { maps: {} };
    const removedByStaff = (): boolean => store.get<boolean>('removed') === true;
    const openMaps = (): number[] =>
      MAPS.filter((id) => {
        const map = engine.maps().find((one) => one.id === id);
        return (
          map !== undefined &&
          map.open &&
          CONTRAPTION_AT.x + 2 < map.width &&
          CONTRAPTION_AT.y + 2 < map.height
        );
      });
    const piecesOn = (map: number): Thing[] =>
      (placed().maps[String(map)] ?? [])
        .map((serial) => shard.thing(serial))
        .filter((one): one is Thing => one !== undefined && one.exists);

    function placeOn(map: number): number {
      const serials: number[] = [];
      for (const piece of PIECES) {
        const spot = {
          map,
          x: CONTRAPTION_AT.x + piece.dx,
          y: CONTRAPTION_AT.y + piece.dy,
          z: CONTRAPTION_AT.z + piece.dz,
        };
        const made = shard.create(
          piece.book ? BOOK_KIND : piece.named ? KIND : piece.graphic,
          spot,
        );
        if (!made) continue;
        made.place(spot);
        made.setFixed(true);
        if (piece.named && made.graphic !== piece.graphic) engine.setGraphic(made, piece.graphic);
        if (piece.hue) made.setHue(piece.hue);
        serials.push(made.serial);
      }
      const all = placed();
      store.set('placed', { maps: { ...all.maps, [String(map)]: serials } } satisfies Placed);
      return serials.length;
    }

    function takeFrom(map: number): number {
      let taken = 0;
      for (const thing of piecesOn(map)) {
        thing.remove();
        taken++;
      }
      const maps = { ...placed().maps };
      delete maps[String(map)];
      store.set('placed', { maps } satisfies Placed);
      return taken;
    }

    function place(byStaff = false): number {
      if (byStaff) store.delete('removed');
      else if (removedByStaff()) return 0;
      let made = 0;
      for (const map of openMaps()) {
        const pieces = piecesOn(map);
        // Whole, or set up afresh: a piece lost (its switch, say) leaves it no use.
        if (pieces.length === PIECES.length) continue;
        takeFrom(map);
        made += placeOn(map);
      }
      if (made > 0) shard.emit('placed', { made });
      return made;
    }

    function remove(byStaff = true): number {
      if (byStaff) store.set('removed', true);
      let taken = 0;
      for (const map of Object.keys(placed().maps)) taken += takeFrom(Number(map));
      if (taken > 0) shard.emit('removed', { taken });
      return taken;
    }

    const reach = (by: Being, thing: Thing): boolean => {
      const at = thing.spot;
      return (
        at !== undefined &&
        thing.map === by.map &&
        by.distanceTo({ map: by.map, x: at.x, y: at.y, z: at.z ?? by.z }) <= 2
      );
    };

    function readBook(book: Thing, by: Being): void {
      if (!reach(by, book)) return by.tellCliloc(1019045, by, { hue: 0x3b2 }); // I can't reach that.
      contraptionBookWindow().showThen(by, () => undefined);
    }

    /** The first of a kind anywhere in a container, however deep. */
    function findIn(container: Thing, kind: string): Thing | undefined {
      const inside = container.contents();
      const here = inside.find((one) => (one.madeAs ?? one.kind) === kind);
      if (here) return here;
      for (const one of inside) {
        if (one.contents().length === 0) continue;
        const deeper = findIn(one, kind);
        if (deeper) return deeper;
      }
      return undefined;
    }

    function use(by: Being, lever: Thing): void {
      if (!lever.exists || by.dead) return;
      if (!reach(by, lever)) return by.tellCliloc(1019045, by, { hue: 0x3b2 }); // I can't reach that.
      const now = engine.now();
      const until = nextUse.get(by.serial);
      if (until !== undefined && until > now) return by.tellCliloc(1060001); // You throw the switch, but the mechanism cannot be engaged again so soon.
      nextUse.delete(by.serial);
      const pack = by.pack;
      if (!pack) return;
      const core = findIn(pack, CORE);
      const obsidian = findIn(pack, OBSIDIAN);
      const brew = findIn(pack, BREW);
      if (!core || !obsidian || !brew) return by.tellCliloc(1055142, undefined, { hue: 0x59 }); // You do not have the necessary ingredients. ...
      by.sound(0x21e);
      by.tellCliloc(1055143); // You add the required ingredients and activate the contraption. ...
      const karma = Number(by.saved['karma'] ?? 0);
      by.save('karma', karma + KARMA);
      core.remove();
      obsidian.remove();
      brew.remove();
      nextUse.set(by.serial, now + COOLDOWN_SECONDS);
      shard.emit('used', { who: by.serial, name: by.name, map: by.map });
    }

    function thingMenu(
      viewer: Being,
      thing: Thing,
    ): { cliloc: number; range: number; run: () => void }[] {
      if (thing.madeAs !== KIND || thing.graphic !== SWITCH) return [];
      return [{ cliloc: 3006190, range: 16, run: () => use(viewer, thing) }]; // Use this device
    }

    function status(): ContraptionStatus {
      const now = engine.now();
      return {
        placed: Object.keys(placed().maps).map((map) => ({
          map: Number(map),
          pieces: piecesOn(Number(map)).length,
          ...CONTRAPTION_AT,
        })),
        removedByStaff: removedByStaff(),
        waiting: [...nextUse.entries()]
          .filter(([, until]) => until > now)
          .map(([serial, until]) => ({ serial, seconds: Math.ceil(until - now) })),
      };
    }

    after(1, () => place());
    every(300, () => place());

    api({
      reads: {
        status: {
          summary:
            'The Strange Contraption: the maps it stands on and how many of its pieces are there, whether staff took it away, and who must wait to throw its switch again.',
          read: () => status(),
        },
      },
      actions: {
        place: {
          summary:
            'Places the Strange Contraption where it is missing or broken, on Felucca and Trammel.',
          run: () => {
            const made = place(true);
            return made > 0
              ? `Placed the Strange Contraption: ${made} pieces.`
              : { error: 'The Strange Contraption stands whole already.' };
          },
        },
        remove: {
          summary: 'Takes the Strange Contraption away; it stays away until placed again.',
          run: () => {
            const taken = remove(true);
            return taken > 0
              ? `Took the Strange Contraption away: ${taken} pieces.`
              : { error: 'The Strange Contraption is not placed.' };
          },
        },
      },
      events: {
        used: 'Someone purified the water with the Strange Contraption: `who` (serial), `name` and `map`.',
        placed: 'The Strange Contraption was placed: `made`, its pieces.',
        removed: 'The Strange Contraption was taken away: `taken`, its pieces.',
      },
    });

    provide('strange-contraption', {
      readBook,
      thingMenu,
      use,
      place,
      remove,
      status,
    } satisfies StrangeContraption);
  },
  {
    about:
      'The Strange Contraption in the Solen hives: a plague beast core, moonfire brew and obsidian put in purify the water, for 500 karma, once an hour.',
    since: 'aos',
  },
);

const service = (thing: Thing): StrangeContraption | undefined =>
  thing.engine.service<StrangeContraption>('strange-contraption');

export default [
  contraption,
  item(KIND, {
    name: 'a strange contraption',
    graphic: SWITCH,
    since: 'aos',
  }),
  item(BOOK_KIND, {
    name: 'book',
    graphic: BOOK,
    since: 'aos',
    // Double-clicked from as far as it is seen; further than two tiles, it says so itself.
    reach: 18,
    onUse: (book, by) => service(book)?.readBook(book, by),
  }),
];
