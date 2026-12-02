import { system, type Being, type Thing } from '@uojs/server/scripting';
import { poisonSortOf, poisonWith } from '../combat/_poison-sorts.ts';

/**
 * Eating, and hunger, in every era.
 *
 * Everyone has a hunger from 0 (starving) to 20 (full), which falls by one
 * every five minutes they are in the game. Double-clicking food within a
 * step eats one of it: it fills by what it is (an apple by one, a ham by
 * five, a pumpkin by eight, a roast pig by twenty), gives back some stamina, and says how full
 * they are now; one already full eats nothing. Food that was poisoned
 * (Poisoning) poisons whoever eats it.
 *
 * A character's hunger is kept with them (`hunger`). Offered as "food".
 */

/** How much each food fills, by graphic. */
export const FOODS: ReadonlyMap<number, number> = new Map([
  // Bread, and things baked.
  [0x103b, 3],
  [0x103c, 3],
  [0x098c, 3],
  [0x09e9, 10],
  [0x160b, 4],
  [0x09eb, 4],
  [0x09ea, 4],
  [0x1040, 6],
  [0x1041, 5],
  // Meat and fish.
  [0x0979, 1],
  [0x0976, 3],
  [0x097b, 3],
  [0x09b6, 4],
  [0x09b7, 5],
  [0x09b8, 5],
  [0x09bb, 20],
  [0x09c0, 4],
  [0x09c1, 4],
  [0x09c9, 5],
  [0x09f2, 5],
  [0x160a, 5],
  [0x1608, 4],
  // Cheese.
  [0x097e, 3],
  [0x097d, 3],
  [0x097c, 1],
  // Fruit and vegetables.
  [0x09d0, 1],
  [0x0994, 1],
  [0x09d1, 1],
  [0x09d2, 1],
  [0x09d3, 1],
  [0x171f, 1],
  [0x1720, 1],
  [0x1721, 1],
  [0x1722, 1],
  [0x1727, 1],
  [0x1728, 1],
  [0x172a, 1],
  [0x0c77, 1],
  [0x0c78, 1],
  [0x0c7b, 1],
  [0x0c7c, 1],
  [0x09ec, 1],
  // A pumpkin and a small one fill by eight, each way it lies (as the farmers' fields give them).
  [0x0c6a, 8],
  [0x0c6b, 8],
  [0x0c6c, 8],
  // An onion and a head of lettuce, each either way it lies.
  [0x0c6d, 1],
  [0x0c6e, 1],
  [0x0c70, 1],
  [0x0c71, 1],
  [0x0c72, 1],
  // A watermelon and a small one fill by five.
  [0x0c5c, 5],
  [0x0c5d, 5],
  [0x0c79, 1],
  [0x0c74, 1],
  [0x0c66, 1],
  [0x0c64, 1],
  // An ear of corn (either way about), a turnip, coconuts whole, split and open, lemons and limes.
  [0x0c7f, 1],
  [0x0c81, 1],
  [0x0d39, 1],
  [0x0d3a, 1],
  [0x1723, 1],
  [0x1725, 1],
  [0x1726, 1],
  [0x1729, 1],
  [0x172b, 1],
  // A fruit basket, which leaves its basket.
  [0x0993, 5],
  // An inn's bowls, each filling by two and leaving its bowl: wooden bowls of carrots, lettuce and peas;
  // pewter bowls of carrots, lettuce and peas; a wooden bowl of stew and one of tomato soup. Not the
  // bowls of corn (0x15FA, 0x15FF) or of potatoes (0x1602): those are a distiller's, who knows them
  // as plain things of their look (game/crafting/distillery.ts).
  [0x15f9, 2],
  [0x15fb, 2],
  [0x15fc, 2],
  [0x15fe, 2],
  [0x1600, 2],
  [0x1601, 2],
  [0x1604, 2],
  [0x1606, 2],
  // Samurai Empire's, each filling by two: wasabi clumps, a bento box (either
  // way about), sushi rolls, a sushi platter, green tea and the miso soups. Nothing makes or sells
  // them before that expansion.
  [0x24eb, 2],
  [0x2836, 2],
  [0x2837, 2],
  [0x283e, 2],
  [0x2840, 2],
  [0x284c, 2],
  [0x284d, 2],
  [0x284e, 2],
  [0x284f, 2],
  [0x2850, 2],
  // Stygian Abyss's bowl of rotworm stew, which a cook makes from its recipe scroll.
  [0x2dba, 1],
]);

/**
 * What is left of a food once it is eaten, by its graphic: a bento box leaves
 * its empty box, a fruit basket its basket, a bowl of vegetables its wooden or
 * pewter bowl, and stew or soup the larger wooden bowl it came in.
 */
const [EMPTY_BENTO, BASKET, WOODEN_BOWL, PEWTER_BOWL, LARGE_WOODEN_BOWL] = [
  0x2834, 0x0990, 0x15f8, 0x15fd, 0x1605,
];
const LEAVES: ReadonlyMap<number, number> = new Map([
  [0x2836, EMPTY_BENTO],
  [0x2837, EMPTY_BENTO],
  [0x0993, BASKET],
  ...[0x15f9, 0x15fb, 0x15fc].map((bowl): [number, number] => [bowl, WOODEN_BOWL]),
  ...[0x15fe, 0x1600, 0x1601].map((bowl): [number, number] => [bowl, PEWTER_BOWL]),
  [0x1604, LARGE_WOODEN_BOWL],
  [0x1606, LARGE_WOODEN_BOWL],
]);

const FULL = 20;
const BORN = 18;

export interface Food {
  isFood(thing: Thing): boolean;
  /** How hungry someone is, from 0 (starving) to 20 (full). */
  hungerOf(who: Being): number;
  /** Eats one of a food: false if they could not. */
  eat(who: Being, thing: Thing): boolean;
}

export default system(
  'food',
  ({ shard, provide, every }) => {
    const hungerOf = (who: Being): number => {
      const kept = who.saved['hunger'];
      return typeof kept === 'number' ? kept : BORN;
    };
    const isFood = (thing: Thing): boolean => FOODS.has(thing.graphic);

    function eat(who: Being, thing: Thing): boolean {
      // A food of its own kind may say how much it fills (High Seas' Thanksgiving dishes, game/features/huntmaster/index.ts).
      const own = thing.data['fill'];
      const fill = typeof own === 'number' ? own : FOODS.get(thing.graphic);
      if (fill === undefined || who.dead) return false;
      const hunger = hungerOf(who);
      if (hunger >= FULL) {
        who.tellCliloc(500867); // You are simply too full to eat any more!
        return false;
      }
      const now = Math.min(FULL, hunger + fill);
      if (who.stam < who.stamMax)
        who.setStam(
          Math.min(
            who.stamMax,
            who.stam + 6 + Math.floor(Math.random() * 3) + Math.floor(fill / 5),
          ),
        );
      who.save('hunger', now);
      who.tellCliloc(
        now >= FULL ? 500872 : now < 5 ? 500868 : now < 10 ? 500869 : now < 15 ? 500870 : 500871,
      );
      who.sound(0x3a + Math.floor(Math.random() * 3));
      if (who.body >= 400 && !who.worn().some(({ layer }) => layer === 25)) who.animate(34, 5);
      const poison = thing.data['poison'];
      if (typeof poison === 'number')
        poisonWith(who, poison, shard.being(Number(thing.data['poisoner'])), poisonSortOf(thing));
      // A dish of its own kind that says how much it fills leaves nothing of another's look behind.
      const leaves = typeof own === 'number' ? undefined : LEAVES.get(thing.graphic);
      thing.consume(1);
      if (leaves !== undefined && !who.give(leaves, 1)) who.drop(leaves, 1);
      return true;
    }

    // Everyone in the game grows a little hungrier every five minutes.
    every(300, () => {
      for (const who of shard.players()) {
        const hunger = hungerOf(who);
        if (hunger > 0) who.save('hunger', hunger - 1);
      }
    });

    provide('food', { isFood, hungerOf, eat } satisfies Food);
  },
  'Eating: food fills a hunger that falls over time and gives back stamina; poisoned food poisons.',
);
