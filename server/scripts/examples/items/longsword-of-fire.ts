import { item } from '@uojs/server/scripting';

/**
 * A weapon with numbers of its own and something extra when it lands. It
 * looks like any longsword, tinted; what makes it this sword is its kind.
 */
export default item('longsword of fire', {
  name: 'a longsword of fire',
  graphic: 0x0f61,
  hue: 0x489,
  weapon: { skill: 'Swordsmanship', damage: [8, 36], speed: 35, strength: 25 },
  onEquip(_thing, by) {
    by.tell('The blade is warm in your hand.');
  },
  onHit(_thing, _wielder, target, damage) {
    target.effect(0x3709, { speed: 10, duration: 30 });
    target.sound(0x208);
    // Five to ten points of fire on top of the blow.
    return damage + 5 + Math.floor(Math.random() * 6);
  },
});
