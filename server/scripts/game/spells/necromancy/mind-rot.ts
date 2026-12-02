import { spell } from '@uojs/server/scripting';
import { necromancy } from './_necro.ts';

/** Spells and special moves cost the target more mana (a quarter more for a player, twice as much for a creature) for a while. A necromancer's spell, from Age of Shadows on. */
export default spell('Mind Rot', {
  book: 108,
  circle: 1,
  words: 'Wis An Ben',
  reagents: ['bat wing', 'pig iron', 'daemon blood'],
  skill: 30,
  mana: 17,
  castSeconds: 1.75,
  target: 'harmful',
  since: 'aos',
  cast(caster, { being }, magic) {
    if (!being) return;
    magic.blame(being);
    const problem = necromancy(caster)?.mindRot(caster, being);
    if (problem) caster.tell(problem);
  },
});
