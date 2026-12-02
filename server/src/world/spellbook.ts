import { Layer, type ItemRecord } from './item.ts';
import type { Mobile } from './mobile.ts';
import type { World } from './world.ts';

/**
 * Spellbooks and scrolls as items. A book holds up to 64 spells as a set of
 * bits; a scroll is one spell, read once or written into a book.
 *
 * There is a book for each school of spells, and the client numbers each
 * school's spells from its own first: Magery's from 1, Necromancy's from 101,
 * Chivalry's from 201 (from Age of Shadows on), Bushido's from 401 and
 * Ninjitsu's from 501 (from Samurai Empire on), Spellweaving's from 601
 * (from Mondain's Legacy on), Mysticism's from 678 (from Stygian Abyss on:
 * ServUO numbers its spells from 677 and tells the client one more, as it
 * does every school's), and the Book of Masteries' from 701 (from Stygian
 * Abyss on: the bard masteries are 701 to 706; the book has room for the
 * forty-five abilities of every school's mastery). A spell is known everywhere
 * by that number; bit 0 of a book is its school's first spell.
 *
 * A Book of Bushido and a Book of Ninjitsu hold every one of their school's
 * abilities from the start (ServUO's BookOfBushido is made with 0x3F, its
 * BookOfNinjitsu with 0xFF): there are no scrolls to write into them. Such a
 * book that has never been given a set of its own holds them all.
 */

export const SPELLBOOK = 0x0efa;
export const NECROMANCER_SPELLBOOK = 0x2253;
export const BOOK_OF_CHIVALRY = 0x2252;
export const BOOK_OF_BUSHIDO = 0x238c;
export const BOOK_OF_NINJITSU = 0x23a0;
/** An arcanist's book, from Mondain's Legacy on: its sixteen spells' scrolls are 0x2D51 to 0x2D60, in order. */
export const SPELLWEAVING_BOOK = 0x2d50;
const ARCANIST_SCROLL = 0x2d51;
/** A mystic's book, from Stygian Abyss on: its sixteen spells' scrolls are 0x2D9E to 0x2DAD, in order. */
export const MYSTICISM_BOOK = 0x2d9d;
const MYSTIC_SCROLL = 0x2d9e;
/** The Book of Masteries, from Stygian Abyss on: a mastery's abilities, from 701 (Inspire); there are no scrolls for them. */
export const BOOK_OF_MASTERIES = 0x225a;
export const RUNE = 0x1f14;

export type School =
  | 'magery'
  | 'necromancy'
  | 'chivalry'
  | 'bushido'
  | 'ninjitsu'
  | 'spellweaving'
  | 'mysticism'
  | 'masteries';

/** The books there are: each by its graphic, with the number of its school's first spell, how many it holds, and whether it starts with them all. */
export const SPELLBOOKS: readonly {
  readonly graphic: number;
  readonly first: number;
  readonly count: number;
  readonly school: School;
  readonly startsFull?: true;
}[] = [
  { graphic: SPELLBOOK, first: 1, count: 64, school: 'magery' },
  { graphic: NECROMANCER_SPELLBOOK, first: 101, count: 17, school: 'necromancy' },
  { graphic: BOOK_OF_CHIVALRY, first: 201, count: 10, school: 'chivalry' },
  { graphic: BOOK_OF_BUSHIDO, first: 401, count: 6, school: 'bushido', startsFull: true },
  { graphic: BOOK_OF_NINJITSU, first: 501, count: 8, school: 'ninjitsu', startsFull: true },
  { graphic: SPELLWEAVING_BOOK, first: 601, count: 16, school: 'spellweaving' },
  { graphic: MYSTICISM_BOOK, first: 678, count: 16, school: 'mysticism' },
  { graphic: BOOK_OF_MASTERIES, first: 701, count: 45, school: 'masteries' },
];

/** The book an item is, if it is one. */
export const bookKind = (itemId: number) => SPELLBOOKS.find((book) => book.graphic === itemId);
/** Whether an item is a spellbook of any school. */
export const isSpellbook = (itemId: number): boolean => bookKind(itemId) !== undefined;
/** The school a spell is of, by its number: within the spells its book holds (Spellweaving's end at 616, before Mysticism's 678). */
export const schoolOf = (spell: number) =>
  SPELLBOOKS.find((book) => spell >= book.first && spell < book.first + book.count);
/** The book a new mage is given: Heal, Magic Arrow, Night Sight, Cure, Harm, Strength, Fireball, Poison, Teleport, Fire Field, Greater Heal, Lightning. */
export const STARTING_SPELLS = 0x382a8c38n;

/** The spells written in a book, as a 64-bit set where bit 0 is the first spell. */
export function spellsIn(book: ItemRecord): bigint {
  const hex = book.data?.spells;
  if (hex && /^[0-9a-f]{1,16}$/i.test(hex)) return BigInt(`0x${hex}`);
  const kind = bookKind(book.itemId);
  return hex === undefined && kind?.startsFull ? (1n << BigInt(kind.count)) - 1n : 0n;
}

export function hasSpell(book: ItemRecord, spell: number): boolean {
  const kind = bookKind(book.itemId) ?? SPELLBOOKS[0]!;
  const bit = spell - kind.first;
  return bit >= 0 && bit < kind.count && (spellsIn(book) & (1n << BigInt(bit))) !== 0n;
}

/** The spells in a book, by their numbers (a necromancer's from 101). */
export function spellList(book: ItemRecord): number[] {
  const kind = bookKind(book.itemId) ?? SPELLBOOKS[0]!;
  const set = spellsIn(book);
  const found: number[] = [];
  for (let bit = 0; bit < kind.count; bit++)
    if ((set & (1n << BigInt(bit))) !== 0n) found.push(kind.first + bit);
  return found;
}

/** The set of bits a book of a school holds for so many of its spells, by their numbers. */
export function spellSet(spells: readonly number[]): bigint {
  let set = 0n;
  for (const spell of spells) {
    const kind = schoolOf(spell);
    if (kind && spell - kind.first < kind.count) set |= 1n << BigInt(spell - kind.first);
  }
  return set;
}

export function withSpells(set: bigint): { spells: string } {
  return { spells: set.toString(16).padStart(16, '0') };
}

/**
 * The spell a scroll holds, or undefined if the item is not a scroll. The
 * graphics run in order of spell from 0x1F2E, except that the seventh spell's
 * scroll sits one before the first.
 */
export function scrollSpell(itemId: number): number | undefined {
  // A necromancer's scrolls, from Age of Shadows on: one for each of the sixteen spells, in order, and Samurai Empire's Exorcism after them.
  if (itemId >= 0x2260 && itemId <= 0x2270) return 101 + itemId - 0x2260;
  // An arcanist's, from Mondain's Legacy on: one for each of the sixteen, in order.
  if (itemId >= ARCANIST_SCROLL && itemId < ARCANIST_SCROLL + 16)
    return 601 + itemId - ARCANIST_SCROLL;
  // A mystic's, from Stygian Abyss on: one for each of the sixteen, in order.
  if (itemId >= MYSTIC_SCROLL && itemId < MYSTIC_SCROLL + 16) return 678 + itemId - MYSTIC_SCROLL;
  if (itemId === 0x1f2d) return 7;
  if (itemId >= 0x1f2e && itemId <= 0x1f33) return itemId - 0x1f2e + 1;
  if (itemId >= 0x1f34 && itemId <= 0x1f6c) return itemId - 0x1f2d + 1;
  return undefined;
}

export function scrollOf(spell: number): number {
  if (spell >= 101 && spell <= 117) return 0x2260 + spell - 101;
  if (spell >= 601 && spell <= 616) return ARCANIST_SCROLL + spell - 601;
  if (spell >= 678 && spell <= 693) return MYSTIC_SCROLL + spell - 678;
  if (spell === 7) return 0x1f2d;
  return spell <= 6 ? 0x1f2e + spell - 1 : 0x1f2d + spell - 1;
}

/** The spellbooks a caster may cast from: one in hand, or lying directly in their pack. */
export function booksOf(world: World, caster: Mobile): ItemRecord[] {
  const books: ItemRecord[] = [];
  const held = world.items.equippedOn(caster.serial, Layer.oneHanded);
  // What only looks like a spellbook (a runebook before Age of Shadows) is none.
  const book = (item: ItemRecord): boolean =>
    isSpellbook(item.itemId) && world.looksOnly?.(item) !== true;
  if (held && book(held)) books.push(held);
  const pack = world.items.equippedOn(caster.serial, Layer.backpack);
  if (pack) books.push(...world.items.childrenOf(pack.serial).filter(book));
  // And a book in a spellbook strap in the pack (Endless Journey's veteran's reward, Publish 110:
  // "spellbooks can be used to cast spells from inside it").
  for (const strap of pack ? world.items.childrenOf(pack.serial) : [])
    if (SPELLBOOK_STRAPS.has(strap.itemId))
      books.push(...world.items.childrenOf(strap.serial).filter(book));
  return books;
}
/** The spellbook strap's art, either way it lies. */
const SPELLBOOK_STRAPS: ReadonlySet<number> = new Set([0xa71f, 0xa720]);

/**
 * Writes a scroll into a book. Returns what happened: the scroll's spell was
 * added (and the caller removes one scroll), it was there already, or the
 * item is not a scroll at all.
 */
export function inscribe(
  world: World,
  book: ItemRecord,
  scroll: ItemRecord,
): 'added' | 'present' | 'not a scroll' {
  const spell = scrollSpell(scroll.itemId);
  const kind = bookKind(book.itemId);
  // A scroll goes only into a book of its own school.
  if (!kind || spell === undefined || schoolOf(spell)?.school !== kind.school)
    return 'not a scroll';
  if (hasSpell(book, spell)) return 'present';
  world.items.setData(book, {
    ...book.data,
    ...withSpells(spellsIn(book) | (1n << BigInt(spell - kind.first))),
  });
  return 'added';
}
