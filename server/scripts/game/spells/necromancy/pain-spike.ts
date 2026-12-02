import { spell } from '@uojs/server/scripting';
import { necromancy } from './_necro.ts';

/** Harm through every resistance, by Spirit Speak against Resisting Spells; ten seconds later it is given back. A necromancer's spell, from Age of Shadows on. */
export default spell('Pain Spike', {
  book: 109,
  circle: 1,
  words: 'In Sar',
  reagents: ['grave dust', 'pig iron'],
  skill: 20,
  mana: 5,
  castSeconds: 1.25,
  target: 'harmful',
  since: 'aos',
  cast(caster, { being }, magic) {
    if (!being) return;
    magic.blame(being);
    necromancy(caster)?.painSpike(caster, being);
  },
});
