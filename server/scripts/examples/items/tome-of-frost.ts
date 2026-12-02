import { item } from '@uojs/server/scripting';

/**
 * How a player comes by a spell that is not in the spellbook: this tome
 * teaches Frost Bolt to whoever reads it. Once learnt, the spell is theirs
 * for good and is cast from "[spells", with reagents and mana as any spell.
 *
 * (The wand of frost is the other way to hand a spell out: nothing is learnt,
 * the wand does the casting.)
 */
export default item('tome of frost', {
  name: 'a tome of frost',
  graphic: 0x0ff2,
  hue: 0x480,
  onUse(tome, by) {
    if (!by.isPlayer) return;
    if (by.skill('Magery') < 40)
      return by.tell('The writing means nothing to you. (It takes 40 Magery to read.)');
    if (!by.learn('frost bolt')) return by.tell('You know this spell already.');
    by.effect(0x376a, { speed: 9, duration: 32 });
    by.sound(0x1f2);
    by.tell('You have learnt Frost Bolt. Say "[spells" to cast it.');
    tome.consume();
  },
});
