import { skill, type Being } from '@uojs/server/scripting';
import type { SpiritSpeak } from '../combat/spirit-speak.ts';

/**
 * Spirit Speak. What it does is
 * the "spirit-speak" system's: before Age of Shadows, contact with the
 * netherworld, so that the living hear the dead for a while; from it on,
 * channelling to heal. See game/combat/spirit-speak.ts.
 */
export default skill('Spirit Speak', {
  use(by) {
    const spirits = by.engine.service<SpiritSpeak>('spirit-speak');
    // From Endless Journey, beside Sage Humbolt's ghost, Going Gumshoe's last clue (features/going-gumshoe/index.ts).
    if (by.engine.service<{ spiritSpeak(by: Being): boolean }>('going-gumshoe')?.spiritSpeak(by))
      return 5;
    if (!spirits) return 0;
    if (by.engine.era.atLeast('aos')) {
      if (by.casting) {
        by.tellCliloc(502642); // You are already casting a spell.
        return 0;
      }
      return spirits.channel(by) ? 5 : 0;
    }
    by.reveal();
    if (by.checkSkill('Spirit Speak', by.skill('Spirit Speak') / 100)) {
      // Fifteen seconds to three minutes; contact already made runs its course.
      if (!spirits.inContact(by))
        spirits.contact(by, Math.max(15, (by.skill('Spirit Speak') / 50) * 90));
      by.sound(0x24a);
      by.tellCliloc(502444); // You contact the neitherworld.
    } else {
      by.tellCliloc(502443); // You fail to contact the neitherworld.
      spirits.contact(by, 0);
    }
    return 1;
  },
});
