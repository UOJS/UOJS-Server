import { creature } from '@uojs/server/scripting';
import { townsperson } from '../_townsperson.ts';

/**
 * The boat painter of the Sea Market, from High Seas: boat paint of eight
 * colours at 6,256 gold, and the paint remover at the same (the paint is
 * the boats system's, game/world/boats.ts). It buys lobster traps back,
 * when there are lobster traps.
 */
const PAINTS = [276, 396, 516, 1900, 251, 246, 2213, 36];

export default creature(
  'boat painter',
  townsperson('the boat painter', 0, {
    since: 'hs',
    skills: { Carpentry: 52 },
    sells: [
      ...PAINTS.map((hue) => ({ item: 'boat paint', price: 6256, stock: 20, hue })),
      { item: 'boat paint remover', price: 6256, stock: 20 },
    ],
  }),
);
