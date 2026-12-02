import { creature } from '@uojs/server/scripting';
import { look, type Look } from '../_giver.ts';

/**
 * Ansella Gryen, who stands outside Zento on the Tokuno Islands, from Samurai
 * Empire on, and cannot be hurt: a woman with short pale hair in a kimono, an
 * obi, samurai tabi and a gold bracelet. Hers is the quest of the Terrible
 * Hatchlings; her look is here so that the quest's file can name her as its
 * giver (the kind is `ansellagryen`, as the world's spawn point names her).
 */
export const ANSELLA_GRYEN: Look = {
  name: 'Ansella Gryen',
  female: true,
  hue: 0x83ea,
  hair: [0x203b, 0x1bb],
  stats: [100, 100, 25],
  stands: true,
  since: 'se',
  wears: [
    [0x2796, 3, 0x8fd], // samurai tabi
    [0x2783, 22, 0x4b6], // a female kimono
    [0x27a0, 12, 0x526], // an obi
    [0x1086, 14, 0], // a gold bracelet
  ],
};

export default creature('ansella gryen', look(ANSELLA_GRYEN));
