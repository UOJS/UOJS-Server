import { spell } from '@uojs/server/scripting';
import { aos, dice } from '../_makers.ts';

/** Shakes everyone around the caster for six tenths of the life they have left. A spell of the eighth circle. */
export default spell('Earthquake', {
  book: 57,
  circle: 8,
  words: 'In Vas Por',
  reagents: ['bloodmoss', 'ginseng', 'mandrake root', 'sulfurous ash'],
  gesture: 233,
  notInTown: true,
  cast: (caster, _target, magic) => {
    magic.soundAt(caster, 0x2f3);
    for (const one of magic.around(caster, 1 + Math.floor(magic.magery / 15))) {
      if (aos(caster)) {
        // From Age of Shadows on: half the life they have left (fifteen to a hundred for a creature), and a little more; physical, and at once.
        let damage = Math.floor(one.hits / 2);
        if (!one.isPlayer) damage = Math.min(100, Math.max(15, damage));
        magic.strike(one, damage + dice(0, 16), { kinds: { physical: 100 }, scaled: false });
        continue;
      }
      // Six tenths of the life they have left, within limits; nothing resists the ground itself.
      let damage = Math.floor((one.hits * 6) / 10);
      if (!one.isPlayer && damage < 10) damage = 10;
      else if (damage > 75) damage = 75;
      magic.after(0.5, () => !one.dead && one.damage(damage, caster));
    }
  },
});
