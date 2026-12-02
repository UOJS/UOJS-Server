import { spell } from '@uojs/server/scripting';
import { roomFor, spellweaving } from './_arcanist.ts';

/** Calls up a swarm of stinging fury at a spot, which serves nobody and stings the harder the longer it lives. An arcanist's spell, from Mondain's Legacy on. */
export default spell("Nature's Fury", {
  book: 606,
  circle: 1,
  words: 'Rauvvrae',
  skill: 0,
  mana: 24,
  castSeconds: 1.5,
  since: 'ml',
  target: 'spot',
  notInTown: true,
  canCast: (caster) => roomFor(caster, 'You have too many followers to summon that creature.'), // 1049645
  canTarget: (caster, { spot }) =>
    spot ? spellweaving(caster)?.furyProblem(caster, spot) : undefined,
  cast(caster, { spot }, magic) {
    if (spot) spellweaving(caster)?.naturesFury(caster, spot, magic.focus);
  },
});
