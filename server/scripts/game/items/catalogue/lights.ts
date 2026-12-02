import { item } from '@uojs/server/scripting';

/**
 * The game's plain lights, by name: made by its name, each is the
 * plain item of its graphic, as if made by the graphic, and is whatever every
 * item of that graphic is. A kind of item described by hand under the same
 * name is that one instead.
 *
 * Written by tools/content-extract (--item-scripts), afresh each time.
 */
export default [
  item('candle', { graphic: 0xa28, plain: true }),
  item('lantern', { graphic: 0xa25, plain: true }),
  item('torch', { graphic: 0xf6b, plain: true }),
];
