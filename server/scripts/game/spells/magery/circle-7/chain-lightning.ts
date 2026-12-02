import { spell } from '@uojs/server/scripting';
import { storm } from '../_makers.ts';

/** Twenty-seven to forty-eight, split among everyone around a spot. A spell of the seventh circle. */
export default spell('Chain Lightning', {
  book: 49,
  circle: 7,
  words: 'Vas Ort Grav',
  reagents: ['black pearl', 'bloodmoss', 'mandrake root', 'sulfurous ash'],
  gesture: 209,
  target: 'spot',
  notInTown: true,
  cast: storm((magic, _caster, struck) => magic.lightning(struck, 0x29), { energy: 100 }),
});
