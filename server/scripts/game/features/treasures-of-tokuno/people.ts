import { creature } from '@uojs/server/scripting';
import { LAYER } from '../../people/_people.ts';
import { townsperson } from '../../people/_townsperson.ts';

/**
 * Ihara Soko, the Imperial Minister of Trade, in Zento, from Samurai Empire
 * on, for the Treasures of Tokuno: who takes
 * the minor treasures of Tokuno and gives a greater one for every ten. He wears
 * waraji and a light plate jingasa of hue 0x711 and a kamishimo of 0x483; he
 * cannot be hurt, sells nothing and stands where he is, within the blockers
 * the Treasures of Tokuno set about him. What he says and takes is the
 * treasures-of-tokuno system's.
 */
export default creature(
  'ihara soko',
  townsperson('the Imperial Minister of Trade', 0, {
    givenNames: ['Ihara Soko'],
    bodies: [400],
    hue: 0x8403,
    since: 'se',
    wears: [
      [0x2796, LAYER.shoes, 0x711], // waraji
      [0x2799, LAYER.outerTorso, 0x483], // kamishimo
      [0x2781, LAYER.helm, 0x711], // light plate jingasa
    ],
  }),
);
