import { spell, type Being } from '@uojs/server/scripting';
import { byMagery, pets } from '../_summons.ts';

/**
 * Calls up a beast to serve the caster: which one is chance. A spell of the
 * fifth circle. The beasts are the pre-AOS spell's list, as far as this shard
 * has creatures of those kinds.
 */
const BEASTS = [
  'polar bear',
  'grizzly bear',
  'black bear',
  'horse',
  'walrus',
  'chicken',
  'scorpion',
  'giant serpent',
  'llama',
  'alligator',
  'grey wolf',
  'slime',
  'eagle',
  'gorilla',
  'snow leopard',
  'pig',
  'hind',
  'rabbit',
];
const key = (kind: string): string => kind.toLowerCase().replaceAll(' ', '');
const known = (caster: Being): string[] => {
  const kinds = new Set(caster.engine.creatureKinds());
  return BEASTS.filter((beast) => kinds.has(key(beast)));
};

export default spell('Summon Creature', {
  book: 40,
  circle: 5,
  words: 'Kal Xen',
  reagents: ['bloodmoss', 'mandrake root', "spiders' silk"],
  gesture: 266,
  canCast: (caster) => pets(caster)?.summonProblem(caster, known(caster)[0] ?? 'nothing'),
  cast(caster) {
    const beasts = known(caster);
    const beast = beasts[Math.floor(Math.random() * beasts.length)];
    const made =
      beast === undefined ? undefined : pets(caster)?.summon(caster, beast, byMagery(caster));
    if (made) made.sound(0x215);
  },
});
