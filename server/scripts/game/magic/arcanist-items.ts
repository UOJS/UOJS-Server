import { item } from '@uojs/server/scripting';
import { blessBook } from './spellbook.ts';

/**
 * An arcanist's things, from Mondain's Legacy on.
 *
 * - The spellweaving book (0x2D50, in green), which opens to its owner and
 *   takes an arcanist's scroll dropped on it by writing the spell in, as
 *   every spellbook does; its tooltip says how many spells it holds.
 * - An arcanist's scroll, one for each of the sixteen spells (0x2D51 to
 *   0x2D60, in the order of the book): read, it casts its spell, which uses
 *   it up only if the spell comes off.
 * - The arcane focus (0x3155), woven by Arcane Circle (spellweaving.ts):
 *   blessed; its tooltip says its strength and how many seconds it has
 *   left. Put anywhere but its owner's pack it disappears, and it fades
 *   when its time is up.
 */

/** Made by its name, the book is green; any book of its look opens and takes scrolls as a spellbook does (spellbook.ts). */
const spellweavingBook = item('spellweaving book', {
  graphic: 0x2d50,
  hue: 0x8a2,
  since: 'ml',
  onCreate: blessBook,
  onUse: (book, by) => by.engine.openSpellbook(by, book),
  tooltip: (book) => [{ cliloc: 1042886, args: String(book.engine.spellsIn(book).length) }],
  onReceive(book, scroll, by) {
    const written = book.engine.inscribe(book, scroll);
    if (written === 'present') by.tell('That spell is already present in that spellbook.');
    if (written !== 'added') return false;
    by.sound(0x249);
    return true;
  },
});

const [first = 0x2d51, ...rest] = Array.from({ length: 16 }, (_, i) => 0x2d51 + i);
const arcanistScroll = item('arcanist scroll', {
  graphic: first,
  alsoGraphics: rest,
  everyOne: true,
  since: 'ml',
  onUse: (scroll, by) => by.engine.readScroll(by, scroll),
});

const arcaneFocus = item('arcane focus', {
  graphic: 0x3155,
  everyOne: true,
  since: 'ml',
  tooltip: (focus) => [
    {
      cliloc: 1072517, // Lifespan: ~1_val~ seconds
      args: String(
        Math.max(0, Math.trunc((Number(focus.data['expires'] ?? 0) - Date.now()) / 1000)),
      ),
    },
    { cliloc: 1060485, args: String(Number(focus.data['strength'] ?? 0)) }, // strength bonus ~1_val~
  ],
});

export default [spellweavingBook, arcanistScroll, arcaneFocus];
