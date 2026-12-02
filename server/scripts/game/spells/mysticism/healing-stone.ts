import { spell } from '@uojs/server/scripting';
import { mysticism } from './_mystic.ts';

/** A stone of life force in the caster's pack, which heals them and cures their poison. A mystic's spell of the first circle, from Stygian Abyss on. */
export default spell('Healing Stone', {
  book: 679,
  circle: 1,
  words: 'Kal In Mani',
  reagents: ['bone', 'garlic', 'ginseng', "spiders' silk"],
  castSeconds: 5,
  since: 'sa',
  cast: (caster) => mysticism(caster)?.healingStone(caster),
});
