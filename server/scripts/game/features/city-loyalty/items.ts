import { item, type Being, type Thing, type TooltipLine } from '@uojs/server/scripting';
import { CITIES } from './_data.ts';

/**
 * The things of City Loyalty, from High Seas on (game/features/city-loyalty/index.ts
 * does what each does): a loyalty city's stone, its bulletin board, the
 * guard captain's box of ropes and its guardsman's rope, and the captain's
 * city banner deed. They are the system's, which places the fixed ones in
 * each city.
 */

interface Own {
  useStone(stone: Thing, by: Being): void;
  stoneTooltip(stone: Thing): TooltipLine[];
  useBoard(board: Thing, by: Being): void;
  takeRope(box: Thing, by: Being): void;
  useRope(rope: Thing, by: Being): void;
  useBannerDeed(deed: Thing, by: Being): void;
}
const own = (thing: Thing): Own | undefined => thing.engine.service<Own>('city-loyalty');

export default [
  item('city stone', {
    name: 'a city stone',
    graphic: 0x0ed4,
    since: 'hs',
    onUse: (stone, by) => own(stone)?.useStone(stone, by),
    onLook(stone) {
      const city = CITIES.find((one) => one.key === stone.data['city']);
      return city ? { cliloc: 1153887, args: `#${city.nameCliloc}` } : undefined; // ~1_CITY~ City Stone
    },
    tooltip: (stone) => own(stone)?.stoneTooltip(stone) ?? [],
  }),
  item('city bulletin board', {
    name: 'a bulletin board',
    graphic: 0x1e5e,
    since: 'hs',
    onUse: (board, by) => own(board)?.useBoard(board, by),
  }),
  item('box of ropes', {
    name: 'a box of ropes', // 1152262
    graphic: 0x0e42,
    hue: 1944,
    since: 'hs',
    onUse: (box, by) => own(box)?.takeRope(box, by),
    onReceive: () => false,
  }),
  item('guardsmans rope', {
    name: "guardsman's rope", // 1152261
    graphic: 0x14f8,
    hue: 1944,
    since: 'hs',
    onUse: (rope, by) => own(rope)?.useRope(rope, by),
    tooltip(rope) {
      const until = Number(rope.data['until'] ?? 0);
      return until > 0
        ? [{ cliloc: 1072517, args: String(Math.max(0, Math.ceil((until - Date.now()) / 1000))) }] // Lifespan: ~1_val~ seconds
        : [];
    },
  }),
  item('city banner deed', {
    name: 'a city banner deed',
    graphic: 0x14f0,
    since: 'hs',
    onCreate: (deed) => deed.set('blessed', true),
    onUse: (deed, by) => own(deed)?.useBannerDeed(deed, by),
    onLook(deed) {
      const city = CITIES.find((one) => one.key === deed.data['city']);
      return city ? { cliloc: city.banner.cliloc } : undefined;
    },
    tooltip(deed) {
      const city = CITIES.find((one) => one.key === deed.data['city']);
      return city ? [{ cliloc: city.banner.cliloc }] : [];
    },
  }),
];
