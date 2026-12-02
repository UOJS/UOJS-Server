import { spell } from '@uojs/server/scripting';
import { necromancy } from './_necro.ts';

/** Poison on the target and on those within two paces of it, less the farther they stand. A necromancer's spell, from Age of Shadows until Mondain's Legacy (poison-strike-ml.ts). */
export default spell('Poison Strike', {
  book: 110,
  circle: 1,
  words: 'In Vas Nox',
  reagents: ['nox crystal'],
  skill: 50,
  mana: 17,
  castSeconds: 1.5,
  target: 'harmful',
  since: 'aos',
  until: 'ml',
  cast(caster, { being }, magic) {
    if (!being) return;
    magic.blame(being);
    necromancy(caster)?.poisonStrike(caster, being);
  },
});
