import { item } from '@uojs/server/scripting';

/** Something used up by being used. One every ten seconds, as with any potion. */
export default item('healing potion', {
  name: 'a healing potion',
  graphic: 0x0f0c,
  onUse(thing, by) {
    if (by.poisoned) return by.tell('You can not heal yourself in your current state.');
    if (by.hits >= by.hitsMax)
      return by.tell('You decide against drinking this potion, as you are already at full health.');
    const now = Date.now();
    if (now < Number(by.data['nextPotion'] ?? 0))
      return by.tell('You must wait a moment before drinking another.');
    by.data['nextPotion'] = now + 10_000;
    by.heal(13 + Math.floor(Math.random() * 4));
    by.effect(0x376a, { speed: 9, duration: 32 });
    by.sound(0x031);
    thing.consume();
  },
});
