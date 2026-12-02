import { spell } from '@uojs/server/scripting';
import { roomFor, spellweaving } from './_arcanist.ts';

/** Calls up an imp to serve the caster, more with a focus, for some minutes. An arcanist's spell, from Mondain's Legacy on. */
export default spell('Summon Fiend', {
  book: 608,
  circle: 1,
  words: 'Nylisstra',
  skill: 38,
  mana: 10,
  castSeconds: 2,
  since: 'ml',
  canCast: (caster) => roomFor(caster, 'You have too many followers to summon another one.'), // 1074270
  cast: (caster, _target, magic) =>
    spellweaving(caster)?.summonArcane(caster, 'arcane fiend', 0x216, magic.focus),
});
