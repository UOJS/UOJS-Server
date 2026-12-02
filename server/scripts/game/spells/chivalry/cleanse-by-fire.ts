import { spell } from '@uojs/server/scripting';
import { chivalry } from './_paladin.ts';

/** Cures poison, by a chance that falls with its strength, and burns the paladin for it. A paladin's spell, from Age of Shadows on. */
export default spell('Cleanse by Fire', {
  book: 201,
  circle: 1,
  words: 'Expor Flamus',
  skill: 5,
  mana: 10,
  tithing: 10,
  castSeconds: 1,
  target: 'helpful',
  disturbable: true,
  since: 'aos',
  canTarget: (_caster, { being }) =>
    being && being.poisonLevel === undefined ? 'That creature is not poisoned!' : undefined,
  cast(caster, { being }) {
    if (being) chivalry(caster)?.cleanse(caster, being);
  },
});
