import { spell } from '@uojs/server/scripting';
import { necromancy } from './_necro.ts';

/**
 * Poison Strike from Mondain's Legacy on: as before (poison-strike.ts), but
 * two seconds to cast, not a second and a half, and so dearer in karma; its
 * harm rolls from 32 rather than 36 (game/magic/necromancy.ts).
 */
export default spell('Poison Strike', {
  book: 110,
  circle: 1,
  words: 'In Vas Nox',
  reagents: ['nox crystal'],
  skill: 50,
  mana: 17,
  castSeconds: 2,
  target: 'harmful',
  since: 'ml',
  cast(caster, { being }, magic) {
    if (!being) return;
    magic.blame(being);
    necromancy(caster)?.poisonStrike(caster, being);
  },
});
