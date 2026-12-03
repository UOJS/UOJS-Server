import { item, type ItemScript, type Thing } from '@uojs/server/scripting';
import type { Addons } from './addons.ts';

/**
 * Mondain's Legacy's elven furniture that holds things, placed from the
 * deeds of the carpenters' recipe scrolls (game/housing/addons.ts): the
 * ornate elven chest, the elven dresser and the arcane bookshelf, each two
 * pieces. Its first piece is the container (a container whatever the client
 * data says); this is its other piece, which opens the first when used and
 * puts into it what is dropped on it, as far as the first has room. Either
 * is as the first itself: whoever may not open the first (secured in a house,
 * and not theirs to use) opens it from neither, and what may not go into the
 * first (past the house's storage) goes in by neither.
 * The fancy elven armoire, made whole, is a container of its own look.
 */

/** The piece of the same add-on that holds things: its first, which is not this one. */
const holderOf = (piece: Thing): Thing | undefined =>
  piece.engine
    .service<Addons>('addons')
    ?.piecesOf(piece)
    .find((one) => one.serial !== piece.serial);

const piece = (graphic: number, cliloc?: number): ItemScript => ({
  graphic,
  since: 'ml',
  ...(cliloc !== undefined ? { onCreate: (thing: Thing) => thing.set('cliloc', cliloc) } : {}),
  onUse(thing, by) {
    const holder = holderOf(thing);
    if (!holder?.exists) return;
    // Whatever keeps them from opening the first piece by hand keeps them from it here.
    const problem = thing.engine.forbidden('use', by, holder);
    if (problem !== undefined) return void (problem.trim() && by.tell(problem));
    by.lookIn(holder);
  },
  onReceive(thing, given, by) {
    const holder = holderOf(thing);
    if (!holder?.exists) return false;
    // Whatever keeps it out of the first piece, dropped there, keeps it out here.
    const problem = thing.engine.forbidden('put', by, { thing: given, into: holder });
    // A rule that has said why already hands back a blank.
    if (problem !== undefined) {
      if (problem.trim()) by.tell(problem);
      return false;
    }
    if (!holder.fits(given.graphic, given.amount)) {
      by.tellCliloc(1080017); // That container cannot hold more items.
      return false;
    }
    return given.putIn(holder);
  },
});

export default [
  item('arcane bookshelf south piece', piece(0x3085)),
  item('arcane bookshelf east piece', piece(0x3087)),
  item('ornate elven chest south piece', piece(0x3099, 1072862)), // ornate elven chest (south)
  item('ornate elven chest east piece', piece(0x309b, 1073383)), // ornate elven chest (east)
  item('elven dresser south piece', piece(0x30e5)),
  item('elven dresser east piece', piece(0x30e3)),
];
