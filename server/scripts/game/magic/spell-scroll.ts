import { client, item } from '@uojs/server/scripting';

/**
 * A scroll, read from the pack, casts the spell written on it, which uses it up.
 *
 * - A mage's: one for each of the book's sixty-four spells.
 * - A necromancer's, from Age of Shadows on: one for each of the sixteen
 *   spells (0x2260 to 0x226F, in the order of the book), cast at the skill
 *   the spell takes and without reagents; and Exorcism's (0x2270) from
 *   Samurai Empire on. Dropped on a necromancer's book, each writes its
 *   spell in (spellbook.ts).
 *
 * An arcanist's and a mystic's are arcanist-items.ts and mysticism-items.ts;
 * a paladin's, a samurai's and a ninja's arts have no scrolls.
 */
const [first = 0x1f2d, ...rest] = client.scrolls;

const spellScroll = item('spell scroll', {
  graphic: first,
  alsoGraphics: rest,
  everyOne: true,
  onUse: (scroll, by) => by.engine.readScroll(by, scroll),
});

const necromancerScroll = item('necromancer scroll', {
  graphic: 0x2260,
  alsoGraphics: Array.from({ length: 15 }, (_, i) => 0x2261 + i),
  everyOne: true,
  since: 'aos',
  onUse: (scroll, by) => by.engine.readScroll(by, scroll),
});

const exorcismScroll = item('exorcism scroll', {
  graphic: 0x2270,
  everyOne: true,
  since: 'se',
  onUse: (scroll, by) => by.engine.readScroll(by, scroll),
});

export default [spellScroll, necromancerScroll, exorcismScroll];
