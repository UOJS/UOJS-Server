import { item } from '@uojs/server/scripting';

/** Something that acts when stepped on. Staff walk over it unharmed. */
export default item('rusty trap', {
  name: 'a rusty trap',
  graphic: 0x1125,
  onStep(thing, who) {
    if (who.isStaff || !who.isPlayer) return;
    who.tell('A trap snaps shut on your leg!');
    who.sound(0x3d);
    who.damage(8 + Math.floor(Math.random() * 8));
    who.paralyze(3);
    // It has done what it was for.
    thing.remove();
  },
});
