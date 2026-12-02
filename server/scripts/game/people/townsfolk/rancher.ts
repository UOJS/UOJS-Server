import { creature } from '@uojs/server/scripting';
import { townsperson, ware } from '../_townsperson.ts';

/**
 * The rancher: sells pack horses, made beside the buyer as their pet and
 * shown in the shop by its figurine.
 */
export default creature(
  'rancher',
  townsperson('the rancher', 0, {
    skills: { 'Animal Lore': 66, 'Animal Taming': 66, Herding: 82, Veterinary: 71 },
    sells: [{ ...ware('pack horse', 631, undefined, 10), shows: 0x2126 }],
  }),
);
