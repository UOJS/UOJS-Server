import { spell } from '@uojs/server/scripting';
import { pets } from '../_summons.ts';

/**
 * Sends something summoned back where it came from, if the caster's Magery
 * is a match for it: the greater the thing, the harder. A spell of the sixth circle.
 */
export default spell('Dispel', {
  book: 41,
  circle: 6,
  words: 'An Ort',
  reagents: ['garlic', 'mandrake root', 'sulfurous ash'],
  gesture: 218,
  target: 'harmful',
  canTarget: (caster, { being }) =>
    being && pets(caster)?.dispelChance(caster, being) !== undefined
      ? undefined
      : 'That cannot be dispelled.',
  cast(caster, { being }, magic) {
    const chance = being && pets(caster)?.dispelChance(caster, being);
    if (!being || chance === undefined) return;
    if (chance > Math.random()) {
      magic.soundAt(being, 0x201);
      pets(caster)?.dismiss(being);
    } else {
      magic.glow(being, 0x3779, 10, 20, 0);
      caster.tell('The creature resisted the attempt to dispel it!');
    }
  },
});
