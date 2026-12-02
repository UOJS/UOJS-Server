import { spell } from '@uojs/server/scripting';
import { storm } from '../_makers.ts';

/** Twenty-seven to forty-eight, split among everyone around a spot, seen to fly. A spell of the seventh circle. */
export default spell('Meteor Swarm', {
  book: 55,
  circle: 7,
  words: 'Flam Kal Des Ylem',
  reagents: ['bloodmoss', 'mandrake root', 'sulfurous ash', "spiders' silk"],
  gesture: 233,
  target: 'spot',
  notInTown: true,
  cast: storm((magic, caster, struck) => magic.fly(caster, struck, 0x36d4, 7, 0x160), {
    fire: 100,
  }),
});
