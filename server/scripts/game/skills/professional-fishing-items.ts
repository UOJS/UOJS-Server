import { item, type Being, type Thing } from '@uojs/server/scripting';
import type { Books } from '../items/books.ts';
import type { ProfessionalFishing } from './professional-fishing.ts';

/**
 * What the fishmongers' orders use and give, from High Seas
 * (game/skills/professional-fishing.ts): the fishing crate an order is
 * filled in, in its ship's hold; and Captain Piddlewash's six fishing guides,
 * the guild's rare books, their words as the game has them.
 */
const fishing = (by: Being): ProfessionalFishing | undefined =>
  by.engine.service<ProfessionalFishing>('professional-fishing');

const crate = item('fishing crate', {
  name: 'a fishing crate',
  graphic: 0x09a9,
  since: 'hs',
  onUse: (thing, by) => fishing(by)?.useCrate(thing, by),
  onReceive: (thing, given, by) => fishing(by)?.fill(thing, given, by) ?? false,
  tooltip: (thing) =>
    thing.engine.service<ProfessionalFishing>('professional-fishing')?.crateLines(thing) ?? [],
});

/** The six guides: their titles, and the class whose words they are (decoration.json's books). */
export const GUIDES: readonly (readonly [key: string, title: string, words: string])[] = [
  ['fishing guide volume 1', 'Volume 1 - Uncommon Shore Fish', 'FishingGuideBook1'],
  ['fishing guide volume 2', 'Volume 2 - Uncommon Sea Fish', 'FishingGuideBook2'],
  ['fishing guide volume 3', 'Volume 3 - Uncommon Dungeon Fish', 'FishingGuideBook3'],
  ['fishing guide volume 4', 'Volume 4 - Uncommon Crustaceans', 'FishingGuideBook4'],
  ['fishing guide volume 5', 'Volume 5 - Enchanted Sea Creatures', 'FishingGuideBook5'],
  ['fishing guide volume 6', 'Volume 6 - Legendary Sea Creatures', 'FishingGuideBook6'],
];

const guides = GUIDES.map(([key, title, words]) =>
  item(key, {
    name: title,
    graphic: 0x0ff1,
    alsoGraphics: [0x0ff2],
    since: 'hs',
    onCreate(book: Thing) {
      if (Math.random() < 0.5) book.engine.setGraphic(book, 0x0ff2);
      const text = book.engine.decoration().books[words];
      book.engine.service<Books>('books')?.write(book, {
        title,
        author: text?.author ?? 'Cpt. Piddlewash',
        writable: false,
        ...(text ? { pages: text.pages.map((page) => [...page]) } : {}),
      });
    },
    onUse: (book, by) => by.engine.service<Books>('books')?.open(book, by),
  }),
);

export default [crate, ...guides];
