import { item } from '@uojs/server/scripting';
import { SPECIALIZATION_BOOKS, type Specializations } from './specializations.ts';

/**
 * Publish 16's four specialization books, from Lord Blackthorn's Revenge's
 * last days on: "Crafting Glass With Glassblowing", "Making Valuables With
 * Stonecrafting", "Finding Glass-Quality Sand" and "Mining For Quality
 * Stone", and from Stygian Abyss on "Making valuables with Basket Weaving"
 * and Sutek's "Mechanical Life Manual" (game/skills/specializations.ts says
 * what each teaches). Read from
 * the pack by a grandmaster of its skill, a book is learnt for good, and
 * gone.
 */
export default SPECIALIZATION_BOOKS.map((book) =>
  item(book.kind, {
    name: book.title,
    graphic: book.graphic,
    since: book.since,
    onCreate(thing) {
      thing.set('weight', book.weight);
    },
    onUse(thing, by) {
      by.engine.service<Specializations>('specializations')?.read(by, thing);
    },
  }),
);
