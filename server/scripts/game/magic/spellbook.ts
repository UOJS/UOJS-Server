import { client, item, type ItemScript, type Thing } from '@uojs/server/scripting';

/**
 * A spellbook opens to its owner, and takes a scroll dropped on it by writing
 * the spell in: a mage's, and from Age of Shadows on a necromancer's and a
 * paladin's. From Samurai Empire on, a Book of Bushido and a Book of
 * Ninjitsu, which hold all their school's abilities and take no scrolls.
 * From Mondain's Legacy on, an arcanist's spellweaving book (arcanist-items.ts).
 * Every one is blessed, so it stays with its owner through death.
 */

/** What a spellbook does, for a book of a kind of its own too (Scrapper's Compendium, game/crafting/recipe-artifacts.ts). */
export const SPELLBOOK: Pick<ItemScript, 'onUse' | 'tooltip' | 'onReceive'> = {
  onUse: (book, by) => by.engine.openSpellbook(by, book),
  // From Age of Shadows on its tooltip says how many spells are written in it.
  tooltip: (book) => [{ cliloc: 1042886, args: String(book.engine.spellsIn(book).length) }],
  onReceive(book, scroll, by) {
    const written = book.engine.inscribe(book, scroll);
    if (written === 'present') by.tell('That spell is already present in that spellbook.');
    if (written !== 'added') return false;
    by.sound(0x249);
    return true;
  },
};

/** Every school's spellbook is blessed: its owner keeps it through death. */
export const blessBook = (book: Thing): void => book.set('blessed', true);

export default item('spellbook', {
  graphic: client.spellbook,
  alsoGraphics: [0x2253, 0x2252, 0x238c, 0x23a0, 0x2d50],
  everyOne: true,
  onCreate: blessBook,
  ...SPELLBOOK,
});
