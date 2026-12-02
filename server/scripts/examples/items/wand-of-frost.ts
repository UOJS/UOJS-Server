import { item } from '@uojs/server/scripting';

/**
 * A wand that casts a scripted spell. It needs no spellbook and no reagents
 * (the wand has the spell in it), but the one holding it still speaks the
 * words, spends the mana and may fizzle. Each casting begun uses a charge.
 */
const CHARGES = 15;

export default item('wand of frost', {
  name: 'a wand of frost',
  graphic: 0x0df2,
  hue: 0x480,
  onUse(wand, by) {
    const left = Number(wand.data['charges'] ?? CHARGES);
    if (left <= 0) return by.tell('The wand is spent.');
    // False if it could not be begun, and they have been told why: no charge is lost.
    if (by.cast('frost bolt', { free: true })) wand.set('charges', left - 1);
  },
  onLook(wand) {
    return `a wand of frost (${Number(wand.data['charges'] ?? CHARGES)} charges)`;
  },
  // Dropped and forgotten, a wand with charges left does not rot away.
  onDecay: (wand) => Number(wand.data['charges'] ?? CHARGES) <= 0,
});
