import { spell } from '@uojs/server/scripting';
import { mysticism } from './_mystic.ts';

/** Puts everyone within three tiles of a spot to sleep, a second longer than Sleep. A mystic's spell of the fifth circle, from Stygian Abyss on. */
export default spell('Mass Sleep', {
  book: 687,
  circle: 5,
  words: 'Vas Zu',
  reagents: ['ginseng', 'nightshade', "spiders' silk"],
  target: 'spot',
  notInTown: true,
  since: 'sa',
  cast: (caster, { spot }, magic) => {
    if (spot) mysticism(caster)?.massSleep(caster, magic.around(spot, 3));
  },
});
