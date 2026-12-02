import { spell } from '@uojs/server/scripting';
import { necromancy } from './_necro.ts';

/** Chokes the target with poison, a few times at shortening intervals, the more the more winded they are. A necromancer's spell, from Age of Shadows on. */
export default spell('Strangle', {
  book: 111,
  circle: 1,
  words: 'In Bal Nox',
  reagents: ['daemon blood', 'nox crystal'],
  skill: 65,
  mana: 29,
  castSeconds: 2.25,
  target: 'harmful',
  gesture: 209,
  since: 'aos',
  cast(caster, { being }, magic) {
    if (!being) return;
    magic.blame(being);
    necromancy(caster)?.strangle(caster, being);
  },
});
