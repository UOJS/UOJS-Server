import { item, type Being, type Thing } from '@uojs/server/scripting';
import type { Crafting } from './crafting.ts';
import type { Recipes } from './recipes.ts';
import { RECIPE_SCROLLS } from './_recipes.ts';

/**
 * A recipe scroll, from Mondain's Legacy on: it teaches the one who reads it
 * how to make one thing (game/crafting/_recipes.ts says which, by the number
 * it keeps as `recipe`; game/crafting/recipes.ts keeps what is learnt).
 *
 * Its tooltip names what it teaches. Double-clicked by a player who has not
 * learnt it, and who has the skill to try the thing (every skill it takes,
 * as much of each as it asks), it is learnt and the scroll is used up: "You
 * have learned a new recipe: ...". One who knows it already is told so, and
 * one without the skill that they lack it; the scroll stays either way.
 *
 * Made by its name, it teaches one of Mondain's Legacy's 95 at random; staff
 * may set `recipe` to choose (Stygian Abyss's rotworm stew, 500, is Jaacar's
 * to give).
 */

const crafting = (thing: Thing): Crafting | undefined => thing.engine.service<Crafting>('crafting');
const recipes = (thing: Thing): Recipes | undefined => thing.engine.service<Recipes>('recipes');

/** What a scroll teaches, if it teaches anything known. */
const teaches = (scroll: Thing) => {
  const id = scroll.data['recipe'];
  return typeof id === 'number' ? RECIPE_SCROLLS.get(id) : undefined;
};

/** A scroll read: what it teaches learnt, if it may be (a vendor's own scroll of one recipe reads so too: game/features/aquariums/items.ts). */
export function readRecipe(scroll: Thing, by: Being): void {
  const taught = teaches(scroll);
  const kept = recipes(scroll);
  if (!taught || !kept || !by.isPlayer) return;
  if (kept.knows(by, taught.label)) return by.tellCliloc(1073427); // You already know this recipe.
  const making = crafting(scroll);
  const recipe = making?.recipes(taught.trade).find((one) => one.recipe === taught.id);
  if (!making || !recipe || !making.canTry(by, taught.trade, recipe)) return by.tellCliloc(1044153); // You don't have the required skills to attempt this item.
  kept.set(by, taught.id, true, { scroll: true });
  by.tellCliloc(1073451, undefined, { args: `#${taught.cliloc}` }); // You have learned a new recipe: ~1_RECIPE~
  scroll.consume(1);
}

export default item('recipe scroll', {
  graphic: 0x2831,
  since: 'ml',
  onCreate(scroll) {
    scroll.set('cliloc', 1074560); // recipe scroll
    if (teaches(scroll)) return;
    const all = [...RECIPE_SCROLLS.values()]
      .filter((one) => one.since === 'ml')
      .map((one) => one.id);
    scroll.set('recipe', all[Math.floor(Math.random() * all.length)]);
  },
  onUse: readRecipe,
  tooltip(scroll) {
    const taught = teaches(scroll);
    return taught ? [{ cliloc: 1049644, args: `#${taught.cliloc}` }] : []; // [~1_stuff~]
  },
});
