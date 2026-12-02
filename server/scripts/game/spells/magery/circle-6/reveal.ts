import { spell } from '@uojs/server/scripting';
import { aos } from '../_makers.ts';

/** Shows everyone hidden around a spot. A spell of the sixth circle. */
export default spell('Reveal', {
  book: 48,
  circle: 6,
  words: 'Wis Quas',
  reagents: ['bloodmoss', 'sulfurous ash'],
  gesture: 206,
  target: 'spot',
  cast: (caster, { spot }, magic) => {
    if (!spot) return;
    // Everyone hidden within reach of it is shown: the greater the mage, the wider the reach. From Age of Shadows on, only those hidden by
    // magic for certain; anyone else as Magery and Detecting Hidden together weigh against their Hiding and Stealth.
    const later = aos(caster);
    for (const one of magic.hiddenNear(spot, 1 + Math.floor(magic.magery / 20))) {
      if (later && !magic.veiled(one)) {
        const hiding = one.skill('Hiding') + one.skill('Stealth');
        const chance =
          hiding > 0 ? (50 * (magic.magery + caster.skill('Detecting Hidden'))) / hiding : 100;
        if (Math.floor(Math.random() * 100) >= chance) continue;
      }
      one.reveal('You have been revealed!');
      magic.glow(one, 0x375a, 9, 20, 0x1fd);
    }
  },
});
