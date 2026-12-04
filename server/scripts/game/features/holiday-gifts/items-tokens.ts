import { item, type Being, type ItemScript, type Thing } from '@uojs/server/scripting';
import type { HolidayGifts } from './index.ts';
import {
  GARLAND,
  HOLIDAY_YEARS,
  JEWELRY_BOX,
  SIGN,
  TILES,
  TOKEN_GRAPHIC,
  WALL_ART,
} from './_data.ts';

/**
 * The holiday gifts' things of Time of Legends and Endless Journey
 * (game/features/holiday-gifts/index.ts says how each is given and what using it
 * does; 2014's are features/holiday-gifts/items.ts):
 *
 * - The tokens of 2015 to 2019 (1156386, 1157157, 1157971, 1158831,
 *   1159257), blessed, each choosing its year's gift.
 * - 2015's: the sweet cocoa butter (1156401) a chocolate nutcracker is made
 *   of, and the dark, milk and white nutcrackers, wrapped in gold foil
 *   (1156387 to 1156389) until they are unwrapped (1156390 to 1156392, each
 *   its chocolate's colour) and eaten.
 * - 2016's: the boxes of grass, snow and sand tiles (1157127 to 1157129),
 *   each holding three tiles of the four looks of its sort.
 * - 2017's: the Holiday Bells (1124407), the Holiday Ribbon (1124409), the
 *   Candy Cane (1124411), the Firefly Garland (1124978) and the Jewelry Box
 *   (1157694, a container).
 * - 2018's: the wreath (1029004), the candlelit holiday sign (1024759), the
 *   Town Cryer's special edition; and the poinsettia, of the client's look.
 * - 2019's: the holiday wall art (1126181), the dove cage (1126185), and
 *   the Jolly Holiday Tree's deed (1159256) and the tree (1124426).
 *
 * The recipe book is game/crafting/recipe-books.ts's.
 */

const gifts = (thing: Thing): HolidayGifts | undefined =>
  thing.engine.service<HolidayGifts>('holiday-gifts');
const made = (thing: Thing): void =>
  thing.engine.service<{ made(thing: Thing): void }>('holiday-gifts')?.made(thing);
const lines = (thing: Thing) => gifts(thing)?.tooltip(thing) ?? [];

function named(
  key: string,
  graphic: number,
  cliloc: number,
  more: Partial<ItemScript> & { blessed?: boolean; weight?: number } = {},
) {
  const { blessed, weight, ...script } = more;
  return item(key, {
    graphic,
    since: 'tol',
    tooltip: lines,
    ...script,
    onCreate(thing) {
      if (cliloc && thing.data['cliloc'] === undefined) thing.set('cliloc', cliloc);
      if (blessed) thing.set('blessed', true);
      if (weight !== undefined) thing.set('weight', weight);
      if (script.hue !== undefined && thing.hue === 0) thing.setHue(script.hue);
      script.onCreate?.(thing);
      made(thing);
    },
    onLook: script.onLook ?? ((thing) => ({ cliloc: Number(thing.data['cliloc'] ?? cliloc) })),
  });
}

const tokens = HOLIDAY_YEARS.map((gift) =>
  named(gift.token, TOKEN_GRAPHIC, gift.tokenCliloc, {
    since: gift.since,
    blessed: true,
    weight: 1,
    ...(gift.tokenHue ? { hue: gift.tokenHue } : {}),
    onUse: (token: Thing, by: Being) => gifts(token)?.useToken(token, by),
  }),
);

const nutcracker = (key: string, wrapped: number) =>
  named(key, 0x9c10, wrapped, {
    alsoGraphics: [0x9c11, 0x9c12, 0x9c13],
    onCreate: (nut) => {
      if (nut.data['wrapped'] === undefined) nut.set('wrapped', true);
      nut.set('fill', 1);
    },
    onUse: (nut, by) => gifts(nut)?.useNutcracker(nut, by),
  });

const tileBoxes = Object.entries(TILES).flatMap(([box, tiles], i) => [
  named(box, 0x46a5, 1157127 + i, { alsoGraphics: [0x46a6] }),
  named(tiles.kind, tiles.graphics[0]!, 0, {
    alsoGraphics: tiles.graphics.slice(1),
    onLook: () => ['a grass tile', 'a snow tile', 'a sand tile'][i]!,
  }),
]);

/** A light toggled by double-clicking it: the garland and the wall art. */
const light = (key: string, looks: readonly number[], cliloc: number, since: 'tol' | 'ej') =>
  named(key, looks[0]!, cliloc, {
    since,
    alsoGraphics: looks.slice(1),
    weight: 1,
    onUse: (thing, by) => gifts(thing)?.toggleLight(thing, by),
  });

export default [
  ...tokens,
  named('sweet cocoa butter', 0x103d, 1156401, { weight: 1 }),
  nutcracker('dark chocolate nutcracker', 1156387),
  nutcracker('milk chocolate nutcracker', 1156388),
  nutcracker('white chocolate nutcracker', 1156389),
  ...tileBoxes,
  named('holiday bells', 0x9dbf, 1124407, { alsoGraphics: [0x9dc0], blessed: true }),
  named('holiday ribbon', 0x9dc1, 1124409, { alsoGraphics: [0x9dc2], blessed: true }),
  named('holiday candy cane', 0x9dc3, 1124411, { alsoGraphics: [0x9dc4], blessed: true }),
  light('firefly garland', GARLAND, 1124978, 'tol'),
  named('jewelry box', JEWELRY_BOX.graphics[0], 1157694, {
    alsoGraphics: [JEWELRY_BOX.graphics[1]],
    weight: 10,
    onCreate: (box) => box.set('weightReduction', JEWELRY_BOX.lighter),
    onUse: (box, by) => gifts(box)?.useJewelryBox(box, by),
    onReceive: (box, given, by) => gifts(box)?.receiveJewel(box, given, by),
  }),
  named('holiday wreath', 0xa12e, 1029004, { since: 'ej', alsoGraphics: [0xa12f], weight: 1 }),
  named('candlelit holiday sign', SIGN.south[0], 1024759, {
    since: 'ej',
    alsoGraphics: [SIGN.south[1], SIGN.east[0], SIGN.east[1]],
    weight: 1,
    onUse: (sign, by) => gifts(sign)?.useSign(sign, by),
  }),
  named('town cryer special edition', 0x9fb4, 1158805, {
    since: 'ej',
    weight: 1,
    onUse: (paper, by) => gifts(paper)?.useSpecialEdition(paper, by),
  }),
  light('holiday wall art', WALL_ART.flat(), 1126181, 'ej'),
  named('dove cage', 0xa4b2, 1126185, {
    since: 'ej',
    alsoGraphics: [0xa4b1],
    weight: 1,
    onUse: (cage, by) => gifts(cage)?.useDoveCage(cage, by),
  }),
  named('jolly holiday tree deed', 0x14f0, 1159256, {
    since: 'ej',
    blessed: true,
    onUse: (deed, by) => gifts(deed)?.useTreeDeed(deed, by),
  }),
  named('jolly holiday tree', 0xa4d0, 1124426, { since: 'ej' }),
];
