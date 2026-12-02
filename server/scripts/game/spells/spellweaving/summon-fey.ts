import { spell } from '@uojs/server/scripting';
import { roomFor, spellweaving } from './_arcanist.ts';

/** Calls up a pixie to serve the caster, more with a focus, for some minutes. An arcanist's spell, from Mondain's Legacy on. */
export default spell('Summon Fey', {
  book: 607,
  circle: 1,
  words: 'Alalithra',
  skill: 38,
  mana: 10,
  castSeconds: 1.5,
  since: 'ml',
  canCast: (caster) => roomFor(caster, 'You have too many followers to summon another one.'), // 1074270
  cast: (caster, _target, magic) =>
    spellweaving(caster)?.summonArcane(caster, 'arcane fey', 0x217, magic.focus),
});
