import { creature } from '@uojs/server/scripting';
import { hue, wear } from '../_people.ts';
import { townsperson } from '../_townsperson.ts';

/**
 * The scribe: sells and buys a scribe's wares, each ware by its graphic. A
 * member of the mages' guild; its bulk orders of Inscription are of a later
 * era. On Tokuno from Samurai Empire on, and on Ter Mur from Stygian Abyss
 * on, the Book of Ninjitsu (335) and the Book of Bushido (280) too.
 */

/** Tokuno's map and Ter Mur's. */
const TOKUNO = 4;
const TER_MUR = 5;
export default creature(
  'scribe',
  townsperson('the scribe', 0, {
    outfit: {
      feet: ['shoes', 'sandals'],
      then: (self) => {
        wear(self, 'robe', hue.neutral());
      },
    },
    skills: { 'Evaluating Intelligence': 71, Inscription: 95 },
    sells: [
      { item: 0x0fbf, price: 8, stock: 20, buys: 4 }, // scribe's pen
      { item: 0x0e34, price: 5, stock: 999, buys: 3 }, // blank scroll
      { item: 0x0fef, price: 15, stock: 10, buys: 7 }, // brown book
      { item: 0x0ff0, price: 15, stock: 10, buys: 7 }, // tan book
      { item: 0x0ff2, price: 15, stock: 10, buys: 7 }, // blue book
      { item: 'book of ninjitsu', price: 335, map: TOKUNO, since: 'se' },
      { item: 'book of bushido', price: 280, map: TOKUNO, since: 'se' },
      { item: 'book of ninjitsu', price: 335, map: TER_MUR, since: 'sa' },
      { item: 'book of bushido', price: 280, map: TER_MUR, since: 'sa' },
    ],
  }),
);
