import { spell } from '@uojs/server/scripting';

/** Puts something to eat in the caster's pack. A spell of the first circle. */
export default spell('Create Food', {
  book: 2,
  circle: 1,
  words: 'In Mani Ylem',
  reagents: ['garlic', 'ginseng', 'mandrake root'],
  gesture: 224,
  cast: (_caster, _target, magic) => magic.createFood(),
});
