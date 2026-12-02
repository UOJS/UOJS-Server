import { spell } from '@uojs/server/scripting';
import { chivalry } from './_paladin.ts';

/** The first creature struck names the enemy, every one of its kind (or one person alone): blows land harder on them, and anyone else's twice as hard on the paladin. A paladin's spell, from Age of Shadows on; from High Seas' Publish 71, cast again while it holds, it ends, at no cost. */
export default spell('Enemy of One', {
  book: 206,
  circle: 1,
  words: 'Forul Solum',
  skill: 45,
  mana: 20,
  tithing: 10,
  castSeconds: 0.5,
  walking: true,
  since: 'aos',
  ends: (caster) => chivalry(caster)?.endEnemyOfOne(caster) ?? false,
  cast: (caster) => chivalry(caster)?.enemyOfOne(caster),
});
