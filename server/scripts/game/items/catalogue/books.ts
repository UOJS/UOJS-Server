import { item } from '@uojs/server/scripting';

/**
 * The game's plain books, by name: made by its name, each is the
 * plain item of its graphic, as if made by the graphic, and is whatever every
 * item of that graphic is. A kind of item described by hand under the same
 * name is that one instead.
 *
 * Written by tools/content-extract (--item-scripts), afresh each time.
 */
export default [
  item('blue book', { graphic: 0xff2, plain: true }),
  item('brown book', { graphic: 0xfef, plain: true }),
  item('gargish document book', { graphic: 0xff2, since: 'sa', plain: true }),
  item('gargoyle book100', { graphic: 0x42b7, since: 'sa', plain: true }),
  item('gargoyle book200', { graphic: 0x42b8, since: 'sa', plain: true }),
  item('note', { graphic: 0x14ed, plain: true }),
  item('red book', { graphic: 0xff1, plain: true }),
  item('tan book', { graphic: 0xff0, plain: true }),
];
