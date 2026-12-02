import { spell } from '@uojs/server/scripting';
import { necromancy } from './_necro.ts';

/** Dries the target's skin: fire and poison find it easier, cold and blows harder, for forty seconds and more by Spirit Speak. A necromancer's spell, from Age of Shadows on. */
export default spell('Corpse Skin', {
  book: 103,
  circle: 1,
  words: 'In Agle Corp Ylem',
  reagents: ['bat wing', 'grave dust'],
  skill: 20,
  mana: 11,
  castSeconds: 1.75,
  target: 'harmful',
  since: 'aos',
  cast(caster, { being }, magic) {
    if (!being) return;
    magic.blame(being);
    necromancy(caster)?.corpseSkin(caster, being);
  },
});
