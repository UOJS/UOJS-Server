import { creature } from '@uojs/server/scripting';
import { look } from '../_giver.ts';

/**
 * Vrulkax, the Exalted Artificer, of the Royal City's crafting plaza, from
 * Time of Legends' Doom rework (Publish 96): a gargoyle who stands where he
 * is, cannot be hurt, and makes the new Doom artifacts handed him whole into
 * their gargoyles' forms (game/features/doom/rework.ts places him and does
 * the work). He wears a gargoyle's cloth and holds a serpent stone staff.
 */
export default creature('vrulkax', {
  ...look({
    name: 'Vrulkax',
    title: 'the Exalted Artificer',
    race: 'gargoyle',
    hue: 0x86f1,
    hair: [0x4259, 0],
    stats: [100, 100, 25],
    stands: true,
    wears: [
      [0x0906, 2, 0], // serpent stone staff
      [0x0406, 13, 902], // gargish cloth chest
      [0x0404, 19, 902], // gargish cloth arms
      [0x0408, 24, 902], // gargish cloth kilt
    ],
    since: 'tol',
  }),
});
