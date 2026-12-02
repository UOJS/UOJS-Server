import { item, type ItemKind } from '@uojs/server/scripting';
import type { Food } from '../items/food.ts';

/**
 * What Cooking makes and uses: each prepared food a kind of its own, since many share a
 * graphic (every pie looks alike, baked or not), so that a recipe asks for
 * the one it means. What is eaten is eaten as any food is (game/items/food.ts).
 *
 * A sack of flour is opened by double-clicking it; Cooking takes the open
 * sack. A pitcher of water holds five uses (game/items/beverages.ts).
 *
 * A bowl of flour, which bakers sell for seven gold, weighs a stone and is
 * of no use: dough is made from the open sack by the Cooking list in every
 * era here, and the mixing of a bowl of flour with water or honey by hand
 * belongs to the time before that list.
 */

const eat: ItemKind['script']['onUse'] = (thing, by) =>
  void by.engine.service<Food>('food')?.eat(by, thing);

/** Prepared foods: those that are eaten say so. */
const PREPARED: readonly { name: string; graphic: number; eaten?: true }[] = [
  { name: 'dough', graphic: 0x103d },
  { name: 'sweet dough', graphic: 0x103d },
  { name: 'cake mix', graphic: 0x103f },
  { name: 'cookie mix', graphic: 0x103f },
  { name: 'unbaked quiche', graphic: 0x1042 },
  { name: 'unbaked meat pie', graphic: 0x1042 },
  { name: 'unbaked fruit pie', graphic: 0x1042 },
  { name: 'unbaked peach cobbler', graphic: 0x1042 },
  { name: 'unbaked apple pie', graphic: 0x1042 },
  { name: 'unbaked pumpkin pie', graphic: 0x1042 },
  { name: 'uncooked sausage pizza', graphic: 0x1083 },
  { name: 'uncooked cheese pizza', graphic: 0x1083 },
  { name: 'quiche', graphic: 0x1041, eaten: true },
  { name: 'meat pie', graphic: 0x1041, eaten: true },
  { name: 'fruit pie', graphic: 0x1041, eaten: true },
  { name: 'peach cobbler', graphic: 0x1041, eaten: true },
  { name: 'apple pie', graphic: 0x1041, eaten: true },
  { name: 'pumpkin pie', graphic: 0x1041, eaten: true },
  { name: 'sausage pizza', graphic: 0x1040, eaten: true },
  { name: 'cheese pizza', graphic: 0x1040, eaten: true },
];

const prepared: ItemKind[] = PREPARED.map((one) =>
  item(one.name, { name: one.name, graphic: one.graphic, ...(one.eaten ? { onUse: eat } : {}) }),
);

/** A sack of flour, opened: it becomes an open sack, which Cooking takes. */
const sackOfFlour = item('sack of flour', {
  graphic: 0x1039,
  everyOne: true,
  onUse(sack, by) {
    const into = sack.container;
    if (!into) return;
    into.add(0x103a, 1);
    sack.consume(1);
    by.sound(0x58);
  },
});

/** A bowl of flour, of no use. */
const bowlOfFlour = item('bowl of flour', {
  name: 'bowl of flour',
  graphic: 0x0a1e,
  onCreate(bowl) {
    bowl.set('weight', 1);
  },
});

export default [...prepared, sackOfFlour, bowlOfFlour];
