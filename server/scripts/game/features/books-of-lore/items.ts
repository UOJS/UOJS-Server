import { item, type Thing } from '@uojs/server/scripting';
import type { BooksOfLore } from './index.ts';

/**
 * Endless Journey's Book of Lore and pages of lore (game/features/books-of-lore/index.ts
 * says what they do).
 */
const lore = (thing: Thing): BooksOfLore | undefined =>
  thing.engine.service<BooksOfLore>('books-of-lore');

export default [
  item('book of lore', {
    graphic: 0xa75f,
    since: 'ej',
    onCreate: (book) => book.set('cliloc', 1159520), // Book of Lore
    onUse: (book, by) => lore(book)?.useBook(book, by),
    tooltip: (book) => lore(book)?.bookTooltip(book) ?? [],
  }),
  item('page of lore', {
    graphic: 0x46b3,
    since: 'ej',
    onCreate: (page) => page.set('cliloc', 1159634), // Page of Lore
    onUse: (page, by) => lore(page)?.usePage(page, by),
    tooltip: (page) => lore(page)?.pageTooltip(page) ?? [],
  }),
];
