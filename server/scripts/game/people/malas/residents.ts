import { creature } from '@uojs/server/scripting';
import { look } from '../_giver.ts';

/**
 * Two who stand in Malas and give no quest here, neither able to be hurt:
 *
 * - Nythalia the student, an elf, from Mondain's Legacy on: page-boy hair, a
 *   robe and sandals.
 * - Jedah Entille the Silent, from Age of Shadows on, who stands in her spot
 *   and has nothing to say to anyone: long hair, a plain dress, thigh boots
 *   and a floppy hat.
 */
export default [
  creature(
    'nythalia',
    look({
      name: 'Nythalia',
      title: 'the student',
      female: true,
      race: 'elf',
      hue: 0x840c,
      hair: [0x2045, 0x453],
      stats: [100, 100, 25],
      wears: [
        [0x170d, 3, 0x74a], // sandals
        [0x1f03, 22, 0x498], // a robe
      ],
    }),
  ),
  creature(
    'jedah entille',
    look({
      name: 'Jedah Entille',
      title: 'the Silent',
      female: true,
      hue: 0x83fe,
      hair: [0x203c, 0x6be],
      stats: [100, 100, 25],
      stands: true,
      since: 'aos',
      wears: [
        [0x1f01, 22, 0x528], // a plain dress
        [0x1711, 3, 0], // thigh boots
        [0x1713, 6, 0], // a floppy hat
      ],
    }),
  ),
];
