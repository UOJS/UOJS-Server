import { creature } from '@uojs/server/scripting';

/**
 * A shopkeeper. What it sells is a list of names: things with scripts of
 * their own (the potion, the flask) and plain things the server knows by
 * name (an empty bottle, the reagents) side by side. `buys` is what it pays
 * for one, where it buys them back at all.
 */
export default creature('herbalist', {
  name: 'the herbalist',
  bodies: [400, 401],
  hue: 0x83ea,
  hits: [100, 100],
  damage: [1, 1],
  invulnerable: true,
  stepSeconds: 0.8,
  givenNames: ['Edda', 'Fenwick', 'Galen', 'Hesper'],
  // A robe and a pair of sandals.
  wears: [
    [0x1f03, 22, 0x48e],
    [0x170d, 3, 0],
  ],
  sells: [
    { item: 'healing potion', price: 15, buys: 7 },
    { item: "traveller's flask", price: 40, stock: 5 },
    { item: 'empty bottle', price: 5, buys: 3 },
    { item: 'ginseng', price: 3, buys: 2 },
    { item: 'garlic', price: 3, buys: 2 },
  ],
  alsoBuys: { nightshade: 2, 'mandrake root': 2 },
});
