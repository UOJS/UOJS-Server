import { item, type Thing } from '@uojs/server/scripting';
import {
  BOOK_OF_MASTERIES,
  MASTERY_PRIMER,
  VOLUME_NAMES,
  masteries,
  masteryOf,
} from './_masteries.ts';

/** The abilities a Book of Masteries holds in its world's era, and the Spellweaving mastery's lent focus. */
type Kept = {
  bookSpells(): number[];
  markBooks(who: import('@uojs/server/scripting').Being): void;
  focusBonus(who: import('@uojs/server/scripting').Being): number;
};
const kept = (thing: Thing): Kept | undefined => thing.engine.service<Kept>('masteries');

/** A book made in an earlier era is given the abilities it lacks, as it is opened. */
function fill(book: Thing): void {
  const spells = kept(book)?.bookSpells();
  if (!spells) return;
  const have = book.engine.spellsIn(book);
  if (spells.some((spell) => !have.includes(spell)))
    book.engine.setSpells(book, [...new Set([...have, ...spells])]);
}

/**
 * The Book of Masteries (0x225A), from Stygian Abyss on: a mastery's
 * abilities, cast from it as spells are; each bard mastery's quest gives
 * one (quests/bard-masteries.ts). It holds the abilities of the
 * masteries of its world's era as it is made (the bard's six in Stygian
 * Abyss; from Time of Legends all forty-five, the passives among them), and
 * one made before is given the rest as it is opened; it takes no scrolls:
 * there are none. It opens to its owner; its tooltip says how many
 * abilities it holds and the mastery its holder is on, and for Spellweaving
 * the strength of the focus it lends. From Time of Legends its menu has
 * Switch Mastery (masteries.ts).
 */
const bookOfMasteries = item('book of masteries', {
  graphic: BOOK_OF_MASTERIES,
  since: 'sa',
  onCreate: (book) => {
    const spells = kept(book)?.bookSpells();
    if (spells) book.engine.setSpells(book, spells);
  },
  onUse: (book, by) => {
    fill(book);
    // Come from someone on another mastery, it is to say its new holder's.
    kept(book)?.markBooks(by);
    by.engine.openSpellbook(by, book);
  },
  tooltip: (book) => {
    const lines = [{ cliloc: 1042886, args: String(book.engine.spellsIn(book).length) }]; // ~1_NUMBERS_OF_SPELLS~ Spells
    const holder = book.holder;
    const skill = holder ? masteries(holder)?.current(holder) : undefined;
    const mastery = skill ? masteryOf(skill) : undefined;
    if (mastery) lines.push({ cliloc: mastery.cliloc, args: '' });
    const focus = holder && mastery?.skill === 'Spellweaving' ? kept(book)?.focusBonus(holder) : 0;
    if (focus) lines.push({ cliloc: 1060485, args: String(focus) }); // strength bonus ~1_val~
    return lines;
  },
});

/**
 * A mastery primer (0x1E22), from Time of Legends (Publish 90) on: one volume
 * of one of the sixteen masteries that are not a bard's ("Primer on
 * ~1_Skill~", "Volume ~1_Level~"), read from the pack to learn it
 * (masteries.ts). Cursed, as the game made it: it cannot be insured, and
 * at death it goes to the body, even from the young (corpses.ts,
 * game/economy/insurance.ts); its tooltip says so. Shard-bound in the game, which a
 * single shard need not enforce. Made with its mastery and volume
 * by `givePrimer`; one made bare is of a mastery and volume at random.
 */
const masteryPrimer = item('mastery primer', {
  name: 'a mastery primer',
  graphic: MASTERY_PRIMER,
  since: 'tol',
  onCreate: (primer) => {
    primer.set('cursed', true);
    if (primer.data['mastery'] !== undefined) return;
    // At random, as the drops are: volume I one time in two, II three in ten, III one in five.
    const roll = Math.random();
    const skills = [
      'Magery',
      'Mysticism',
      'Necromancy',
      'Spellweaving',
      'Bushido',
      'Chivalry',
      'Ninjitsu',
      'Archery',
      'Fencing',
      'Mace Fighting',
      'Swordsmanship',
      'Throwing',
      'Parrying',
      'Poisoning',
      'Wrestling',
      'Animal Taming',
    ];
    const skill = skills[Math.floor(Math.random() * skills.length)]!;
    primer.set('mastery', skill);
    primer.set('volume', roll <= 0.2 ? 3 : roll <= 0.5 ? 2 : 1);
    primer.rename(`Primer on ${skill}`); // 1155882
  },
  onUse: (primer, by) => {
    if (!primer.holder?.is(by)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
    masteries(by)?.readPrimer(by, primer);
  },
  tooltip: (primer) => {
    const volume = Number(primer.data['volume'] ?? 1);
    // Cursed is said where the game says it, by the tooltips (game/items/tooltips.ts).
    return [{ cliloc: 1155883, args: VOLUME_NAMES[volume] ?? 'I' }]; // Volume ~1_Level~
  },
});

export default [bookOfMasteries, masteryPrimer];
