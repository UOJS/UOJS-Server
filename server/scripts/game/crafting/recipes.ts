import { system, type Being } from '@uojs/server/scripting';
import { RECIPE_SCROLLS, type RecipeScrollKind } from './_recipes.ts';

/**
 * What a player has learnt to make from the recipe scrolls, Mondain's
 * Legacy's and from Stygian Abyss on its rotworm stew's
 * (crafting/recipe-scroll.ts; _recipes.ts says what each teaches), kept with
 * them for good as `recipes`, by the label each trade lists the thing under.
 * Jamal's bone machete (quests/ml-by-hand.ts) is kept the same way.
 *
 * - The trades list every such thing to everyone, saying of one not learnt
 *   "You have not learned this recipe.", and refuse to make it ("You must
 *   learn that recipe from a scroll."). Staff make them all (crafting.ts).
 * - Staff teach or take away one, or all of them: `[learnallrecipes` and
 *   `[forgetallrecipes` on whoever they target, or the panel and
 *   `POST /api/characters/recipe`, whether the character is in the game or
 *   not. `recipe.learned` and `recipe.forgotten` are told of each change.
 *
 * Offered to the rest of the game as "recipes".
 */

export interface Recipes {
  /** Whether someone has learnt how to make a thing, by its label. */
  knows(who: Being, label: string): boolean;
  /** The labels someone has learnt, from what is kept of them. */
  known(saved: Readonly<Record<string, unknown>>): readonly string[];
  /**
   * Teaches someone (in the game, or by serial) a recipe by its scroll's
   * number, or every one of them, or takes it away: how many changed. `by`
   * names the staff member who did it; `scroll` says it was learnt from a scroll.
   */
  set(
    who: Being | number,
    recipe: number | 'all',
    learned: boolean,
    how?: { by?: string; scroll?: boolean },
  ): number;
  /** Every scroll there is in the world's era, in order. */
  scrolls(): readonly RecipeScrollKind[];
}

/** What a set of saved things says of the recipes learnt: a list of labels. */
const knownOf = (saved: Readonly<Record<string, unknown>>): string[] => {
  const kept = saved['recipes'];
  return Array.isArray(kept) ? kept.filter((one): one is string => typeof one === 'string') : [];
};

export default system(
  'recipes',
  ({ engine, shard, provide, command }) => {
    /** The scrolls of the world's era: Stygian Abyss's only from it. */
    const ofEra = (): RecipeScrollKind[] =>
      [...RECIPE_SCROLLS.values()].filter((one) => engine.era.atLeast(one.since));

    function set(
      who: Being | number,
      recipe: number | 'all',
      learned: boolean,
      how: { by?: string; scroll?: boolean } = {},
    ): number {
      const online = typeof who === 'number' ? shard.being(who) : who;
      const serial = typeof who === 'number' ? who : who.serial;
      const books = online?.isPlayer ? undefined : engine.character(serial);
      if (!online?.isPlayer && !books) return 0;
      const saved = online?.isPlayer ? online.saved : books!.saved;
      const known = knownOf(saved);
      const scrolls = ofEra();
      const chosen = recipe === 'all' ? scrolls : scrolls.filter((one) => one.id === recipe);
      const changed = chosen.filter((one) => known.includes(one.label) !== learned);
      if (changed.length === 0) return 0;
      const labels = new Set(changed.map((one) => one.label));
      const next = learned
        ? [...known, ...changed.map((one) => one.label)]
        : known.filter((label) => !labels.has(label));
      const value = next.length > 0 ? next : undefined;
      if (online?.isPlayer) online.save('recipes', value);
      else books!.save('recipes', value);
      const whom = online?.isPlayer ? engine.describe(online) : { serial, name: books?.name ?? '' };
      for (const one of changed)
        engine.announce(learned ? 'recipe.learned' : 'recipe.forgotten', {
          ...whom,
          recipe: one.id,
          trade: one.trade,
          item: one.label,
          ...(how.scroll ? { scroll: true } : {}),
          ...(how.by ? { by: how.by } : {}),
        });
      return changed.length;
    }

    provide('recipes', {
      knows: (who, label) => knownOf(who.saved).includes(label),
      known: knownOf,
      set,
      scrolls: ofEra,
    } satisfies Recipes);

    for (const [name, learned] of [
      ['learnallrecipes', true],
      ['forgetallrecipes', false],
    ] as const)
      command(name, {
        help: learned
          ? 'teaches whoever you target every recipe of the recipe scrolls'
          : 'takes from whoever you target every recipe of the recipe scrolls',
        access: 'gm',
        async run(by) {
          const picked = await by.pick(
            learned ? 'Whom would you teach every recipe?' : 'Who is to forget every recipe?',
          );
          const who = picked?.being;
          if (!who?.isPlayer) return by.tell('That is not a player.');
          const changed = set(who, 'all', learned, { by: by.name });
          by.tell(
            learned
              ? `${who.name} has learnt ${changed} recipes.`
              : `${who.name} has forgotten ${changed} recipes.`,
          );
        },
      });
  },
  {
    about:
      "What players have learnt from Mondain's Legacy's recipe scrolls, and staff's teaching and taking away of them.",
    since: 'ml',
  },
);
