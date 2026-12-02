import { spell } from '@uojs/server/scripting';
import { dice } from './_mystic.ts';

/** Twenty to twenty-four of energy, an eagle seen to swoop. A mystic's spell of the third circle, from Stygian Abyss on. */
export default spell('Eagle Strike', {
  book: 683,
  circle: 3,
  words: 'Kal Por Xen',
  reagents: ['bloodmoss', 'bone', 'mandrake root', "spiders' silk"],
  target: 'harmful',
  since: 'sa',
  cast: (caster, { being, reflectedBy }, magic) => {
    if (!being) return;
    magic.fly(reflectedBy ?? caster, being, 0x407a, 8, 0x2ee);
    magic.after(0.5, () => magic.soundAt(being, 0x64d));
    magic.strike(being, dice(20, 5), { delayed: true, kinds: { energy: 100 } });
  },
});
