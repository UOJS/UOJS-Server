import { item } from '@uojs/server/scripting';
import { SPELLBOOK, blessBook } from './spellbook.ts';

/**
 * A mystic's things, from Stygian Abyss on.
 *
 * - The mysticism book (0x2D9D), which opens to its owner and takes a
 *   mystic's scroll dropped on it by writing the spell in, as every
 *   spellbook does; its tooltip says how many spells it holds. The client
 *   shows it as its seventh kind of book.
 * - A mystic's scroll, one for each of the sixteen spells (0x2D9E to 0x2DAD,
 *   in the order of the book): read, it casts its spell as from two circles
 *   lower, and is used up only if the spell comes off.
 * - The healing stone (0x4078) Healing Stone makes: blessed, its tooltip
 *   says its life force; used by its maker, it heals them or cures their
 *   poison (mysticism.ts).
 * - The spell stone (0x4079) Spell Trigger makes: blessed, its tooltip says
 *   the spell it holds; used, it casts it at once (mysticism.ts).
 *
 * Neither stone may be given away: put anywhere but its owner's pack, it is gone.
 */

const mysticismBook = item('mysticism book', {
  graphic: 0x2d9d,
  since: 'sa',
  onCreate: blessBook,
  ...SPELLBOOK,
});

const [first = 0x2d9e, ...rest] = Array.from({ length: 16 }, (_, i) => 0x2d9e + i);
const mysticScroll = item('mystic scroll', {
  graphic: first,
  alsoGraphics: rest,
  everyOne: true,
  since: 'sa',
  onUse: (scroll, by) => by.engine.readScroll(by, scroll),
});

interface Stones {
  useHealingStone(by: unknown, stone: unknown): void;
  useSpellStone(by: unknown, stone: unknown): void;
}

const healingStone = item('healing stone', {
  graphic: 0x4078,
  everyOne: true,
  since: 'sa',
  onUse: (stone, by) => by.engine.service<Stones>('mysticism')?.useHealingStone(by, stone),
  tooltip: (stone) => [{ cliloc: 1115274, args: String(Number(stone.data['lifeForce'] ?? 0)) }], // Life Force: ~1_val~
});

const spellStone = item('spell stone', {
  graphic: 0x4079,
  everyOne: true,
  since: 'sa',
  onUse: (stone, by) => by.engine.service<Stones>('mysticism')?.useSpellStone(by, stone),
  tooltip: (stone) => [{ cliloc: 1080166, args: String(stone.data['spellName'] ?? '') }], // Use: ~1_spellName~
});

export default [mysticismBook, mysticScroll, healingStone, spellStone];
