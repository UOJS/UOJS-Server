import { item, system, type Being, type Thing, type TooltipLine } from '@uojs/server/scripting';
import { Sheet, previews, windowKind } from '../_ui/index.ts';
import type { Beverages } from '../items/beverages.ts';
import type { Houses } from '../housing/houses.ts';

/**
 * The distillery, from High Seas: liquor making, with the Rustic Theme Pack
 * of June 2011 (uo.com's Distilling: "introduced June 2011"), New Magincia's
 * years.
 *
 * - The distillery itself (1150640) is a tinker's add-on of a house, facing
 *   south or east (1150663, 1150664: 90 Tinkering, two metal kegs, four
 *   heating stands and a copper wire); the metal keg (1150675) a smith's of
 *   85, the heating stand a tinker's, the empty liquor barrel (1150816) a
 *   carpenter's of 60 (fifty boards), and wheat wort (1150275) a cook's (a
 *   bottle, water and flour). Yeast is had from orcs (game/features/bulk-orders/rewards.ts).
 * - Used within two paces by a co-owner of its house, it opens the
 *   distillery menu (1150682): the group (wheat based, water based, other),
 *   the liquor, its ingredients and what of them is in the pack, the options
 *   (standard or double distillation, the distiller's name marked or not, a
 *   label of up to fifteen letters, 1150734), and Execute Distillation, which
 *   asks for an empty liquor barrel in the pack (1150810).
 * - The liquors, as uo.com lists them: whiskey (three wheat wort), bourbon
 *   (and three bowls of corn), spirytus (three bowls of potatoes), cassis
 *   (three potatoes, three tribal berries), melon liqueur (three potatoes,
 *   three honeydew melons) and mist (three jars of honey), each with three
 *   yeast; akvavit (half a pitcher of water, three potatoes), arak (half a
 *   pitcher, three dates) and corn whiskey (half a pitcher, three corn), each
 *   with one yeast; and brandy, of four pitchers of wine and no yeast. Double
 *   distillation takes twice of everything but the yeast (a whole pitcher of
 *   water where half was asked) and makes the strong liquor of each kind
 *   (1150719 on in place of 1150443 on). Each yeast is chosen from the pack
 *   in turn (1150437).
 * - The attempt succeeds by Cooking, half of Alchemy and twelve for each
 *   point of the chosen yeasts' bacterial resistance, over two and a half, in
 *   a hundred (1150772); failed, half the ingredients are lost and all the
 *   yeast (1150745).
 * - The barrel then matures for forty-eight hours, akvavit not at all
 *   (uo.com: "All recipes except Akvavit need time to mature"), and holds ten
 *   bottles, twenty if it was an exceptional barrel. Used from the pack once
 *   matured, it pours a bottle of its liquor into the pack (1150815), named
 *   by its label or its liquor, with its distiller; before that it says how
 *   long is left (1150806, 1150813, 1150814). A bottle is drunk as any
 *   bottle of liquor (game/items/beverages.ts). The last bottle poured, the barrel is
 *   empty and may be filled again.
 *
 * Evaluated against the reference server: it has spirytus mature at once (the
 * game's page says only akvavit does), its ingredient counts are off from
 * the page's (one wheat wort, one bowl, three whole pitchers of water), and a
 * barrel poured dry is kept full of nothing, never to be filled again; the
 * game's page is followed in each. The page gives no count of yeast: the
 * reference server's (three, or one for the water based) is taken, as its
 * menu has a line for each.
 *
 * Offered as "distillery".
 */

const SINCE = 'hs';
/** Forty-eight hours, in milliseconds. */
export const MATURING_MS = 48 * 60 * 60 * 1000;
/** Of a standard barrel, and an exceptional one. */
export const BOTTLES = 10;
export const FINE_BOTTLES = 20;
const LABEL_MOST = 15;

/** The distillery's four pieces: south, its west piece, east, its south piece. */
export const DISTILLERY_PARTS = [15800, 15801, 15802, 15803] as const;
const LIQUOR_BARREL = 0x0fae;
const BOTTLE = 0x099b;

export type Group = 'wheat' | 'water' | 'other';
export type Liquor =
  | 'whiskey'
  | 'bourbon'
  | 'spirytus'
  | 'cassis'
  | 'melon liqueur'
  | 'mist'
  | 'akvavit'
  | 'arak'
  | 'corn whiskey'
  | 'brandy';

/** What a recipe asks for beside its yeast: a thing by kind or by look, so many; or so many uses of a drink in pitchers. */
interface Ingredient {
  readonly cliloc: number;
  readonly amount: number;
  readonly is?: (thing: Thing) => boolean;
  /** Pitchers of a drink, counted by the uses in them: water by the use, wine by the full pitcher. */
  readonly drink?: 'water' | 'wine';
}
export interface Recipe {
  readonly liquor: Liquor;
  readonly group: Group;
  /** Its place in the game's own list, from 1: its name is 1150442 and that (1150718 and that when strong). */
  readonly number: number;
  readonly yeast: number;
  readonly ingredients: readonly Ingredient[];
  /** Whether it matures in its barrel, as all but akvavit do. */
  readonly matures: boolean;
}

const ofKind = (kind: string) => (thing: Thing) => thing.kind === kind;
const ofLook =
  (...graphics: number[]) =>
  (thing: Thing) =>
    graphics.includes(thing.graphic) && thing.madeAs === undefined;
const WHEAT_WORT: Ingredient = { cliloc: 1150275, amount: 3, is: ofKind('wheat wort') };
// A pewter bowl of corn, or a wooden one.
const CORN: Ingredient = { cliloc: 1025631, amount: 3, is: ofLook(0x15ff, 0x15fa) };
const POTATOES: Ingredient = { cliloc: 1025634, amount: 3, is: ofLook(0x1602) };
const TRIBAL_BERRIES: Ingredient = { cliloc: 1040001, amount: 3, is: ofKind('tribal berry') };
const MELONS: Ingredient = { cliloc: 1023189, amount: 3, is: ofLook(0x0c74, 0x0c75) };
const HONEY: Ingredient = { cliloc: 1022540, amount: 3, is: ofLook(0x09ec) };
const DATES: Ingredient = { cliloc: 1025927, amount: 3, is: ofLook(0x1727) };
/** Half a pitcher of water: three of its five uses. */
const HALF_A_PITCHER: Ingredient = { cliloc: 1024088, amount: 3, drink: 'water' };

export const RECIPES: readonly Recipe[] = (
  [
    { liquor: 'whiskey', group: 'wheat', number: 1, yeast: 3, ingredients: [WHEAT_WORT] },
    { liquor: 'bourbon', group: 'wheat', number: 2, yeast: 3, ingredients: [WHEAT_WORT, CORN] },
    {
      liquor: 'spirytus',
      group: 'wheat',
      number: 3,
      yeast: 3,
      ingredients: [WHEAT_WORT, POTATOES],
    },
    {
      liquor: 'cassis',
      group: 'wheat',
      number: 4,
      yeast: 3,
      ingredients: [WHEAT_WORT, POTATOES, TRIBAL_BERRIES],
    },
    {
      liquor: 'melon liqueur',
      group: 'wheat',
      number: 5,
      yeast: 3,
      ingredients: [WHEAT_WORT, POTATOES, MELONS],
    },
    { liquor: 'mist', group: 'wheat', number: 6, yeast: 3, ingredients: [WHEAT_WORT, HONEY] },
    {
      liquor: 'akvavit',
      group: 'water',
      number: 7,
      yeast: 1,
      ingredients: [HALF_A_PITCHER, POTATOES],
    },
    { liquor: 'arak', group: 'water', number: 8, yeast: 1, ingredients: [HALF_A_PITCHER, DATES] },
    {
      liquor: 'corn whiskey',
      group: 'water',
      number: 9,
      yeast: 1,
      ingredients: [HALF_A_PITCHER, CORN],
    },
    {
      liquor: 'brandy',
      group: 'other',
      number: 10,
      yeast: 0,
      ingredients: [{ cliloc: 1028091, amount: 4, drink: 'wine' }],
    },
  ] satisfies Omit<Recipe, 'matures'>[]
).map((recipe) => ({ ...recipe, matures: recipe.liquor !== 'akvavit' }));

/** A liquor's name, by number: the strong one's from double distillation. */
export const liquorCliloc = (recipe: Recipe, strong: boolean): number =>
  (strong ? 1150718 : 1150442) + recipe.number;
const GROUP_CLILOCS: Readonly<Record<Group, number>> = {
  wheat: 1150736, // WHEAT BASED
  water: 1150737, // WATER BASED
  other: 1077435, // Other
};
const GROUPS: readonly Group[] = ['wheat', 'water', 'other'];
const recipeOf = (liquor: unknown): Recipe | undefined =>
  RECIPES.find((recipe) => recipe.liquor === liquor);

/** What a liquor barrel holds, kept with it. */
export interface Barrel {
  liquor: Liquor;
  strong: boolean;
  /** When it was filled, and when it is matured (the same for akvavit), in milliseconds. */
  began: number;
  matured: number;
  bottles: number;
  label?: string;
  distiller?: string;
}
export const barrelOf = (barrel: Thing): Barrel | undefined => {
  const kept = barrel.data['liquor'] as Barrel | undefined;
  return kept && recipeOf(kept.liquor) ? kept : undefined;
};

/** Each player's choices in the menu, while they are in the game. */
interface Choices {
  group: Group;
  liquor: Liquor;
  strong: boolean;
  mark: boolean;
  label?: string;
  /** The yeast chosen for each of the recipe's lines, by serial. */
  yeast: (number | undefined)[];
}

export interface Distillery {
  /** Opens the menu, for one beside a distillery who may use it. */
  useDistillery(piece: Thing, by: Being): void;
  /** Sets someone's choices, as the menu does: the liquor (and so its group), the options, and the yeast, in turn. */
  choose(
    by: Being,
    choice: {
      liquor?: Liquor;
      strong?: boolean;
      mark?: boolean;
      label?: string;
      yeast?: readonly Thing[];
    },
  ): void;
  /** Distills by someone's choices into an empty liquor barrel in their pack, as Execute Distillation does. */
  distill(by: Being, barrel: Thing | undefined): void;
  /** A liquor barrel used: a bottle poured, or how long it has to mature. */
  useBarrel(barrel: Thing, by: Being): void;
  /** The chance, from 0 to 1, of a distillation by someone with yeasts of these resistances. */
  chance(by: Being, resistances: readonly number[]): number;
}

const LABEL = 0x7fff;

/** How much a distillation asks of an ingredient: twice as much doubled, and a whole pitcher of water for half. */
const wanted = (ingredient: Ingredient, strong: boolean): number =>
  !strong ? ingredient.amount : ingredient.drink === 'water' ? 5 : ingredient.amount * 2;

/** What the distillery menu shows: the liquor chosen (and so its group), which of its yeasts are chosen, how much of each ingredient is had, and the options. */
interface DistilleryView {
  liquor: Liquor;
  /** For each of the recipe's yeasts, whether one is chosen (and still in the pack). */
  yeast: readonly boolean[];
  /** How much of each of the recipe's ingredients is in the pack. */
  have: readonly number[];
  strong: boolean;
  mark: boolean;
  label?: string;
}

/** What the menu's buttons stand for. */
type DistilleryPress =
  | { group: Group }
  | { liquor: Liquor }
  | { yeast: number }
  | 'strong'
  | 'mark'
  | 'label'
  | 'distill'
  | 'close';

/** The distillery menu's kind of window, its own: it may stay open beside others. */
const DISTILLERY_WINDOW = windowKind(0x7d48, import.meta.url, 'the distillery menu');

/**
 * The distillery menu, as the game's: on a dark see-through backing, the
 * groups, the group's liquors, the liquor's yeasts and ingredients (what is
 * had of what is asked), the options, the label, Execute Distillation and
 * CLOSE.
 */
function menuSheet(view: DistilleryView): Sheet<DistilleryPress> {
  const recipe = recipeOf(view.liquor) ?? RECIPES[0]!;
  const sheet = new Sheet<DistilleryPress>({
    width: 500,
    height: 500,
    kind: DISTILLERY_WINDOW,
    at: [35, 35],
  })
    .tiled(10, 10, 480, 30, 2624)
    .tiled(10, 50, 230, 120, 2624)
    .tiled(10, 180, 230, 200, 2624)
    .tiled(250, 50, 240, 200, 2624)
    .tiled(250, 260, 240, 120, 2624)
    .tiled(10, 390, 480, 60, 2624)
    .tiled(10, 460, 480, 30, 2624)
    .alpha(10, 10, 480, 480)
    .cliloc(10, 16, 480, 20, 1150682, LABEL) // <center>DISTILLERY MENU</center>
    .cliloc(10, 55, 230, 20, 1150683, LABEL) // <center>Select the group</center>
    .cliloc(10, 184, 230, 20, 1150684, LABEL); // <center>Select the liquor type</center>
  const button = (x: number, y: number, value: DistilleryPress): void =>
    void sheet.button(x, y, value, [4005, 4007]);
  const line = (x: number, y: number, cliloc: number, args?: string): void =>
    void sheet.cliloc(x, y, 200, 20, cliloc, {
      color: LABEL,
      ...(args !== undefined ? { args } : {}),
    });
  GROUPS.forEach((group, i) => {
    button(15, 80 + i * 26, { group });
    line(55, 80 + i * 26, GROUP_CLILOCS[group]);
  });
  let y = 210;
  for (const one of RECIPES.filter((r) => r.group === recipe.group)) {
    button(15, y, { liquor: one.liquor });
    line(55, y, liquorCliloc(one, false));
    y += 26;
  }
  // <center>Ingredients of ~1_NAME~</center>
  sheet.cliloc(250, 54, 240, 20, 1150735, {
    color: LABEL,
    args: `#${liquorCliloc(recipe, false)}`,
  });
  y = 80;
  for (let slot = 0; slot < recipe.yeast; slot++) {
    // Yeast: ~1_VAL~, chosen or not.
    button(255, y, { yeast: slot });
    line(295, y, view.yeast[slot] ? 1150779 : 1150778, '#1150453');
    y += 26;
  }
  recipe.ingredients.forEach((ingredient, i) => {
    const most = wanted(ingredient, view.strong);
    // ~1_NAME~ : ~2_NUMBER~
    line(295, y, 1150733, `#${ingredient.cliloc}\t${Math.min(most, view.have[i] ?? 0)}/${most}`);
    y += 26;
  });
  sheet.cliloc(250, 264, 240, 20, 1150770, LABEL); // <center>Distillery Options</center>
  button(255, 290, 'strong');
  line(295, 290, view.strong ? 1150730 : 1150729); // Double Distillation / Standard Distillation
  button(255, 316, 'mark');
  line(295, 320, view.mark ? 1150731 : 1150732); // Mark Distiller Name / Do Not Mark
  button(15, 395, 'label');
  line(55, 395, 1150733, `Label\t${view.label ?? 'None'}`);
  button(15, 465, 'distill');
  line(55, 465, 1150771); // Execute Distillation
  return sheet.button(455, 465, 'close', [4017, 4019]).cliloc(400, 465, 100, 20, 1060675, LABEL); // CLOSE
}

previews(
  'distillery',
  {
    'whiskey, nothing had': {
      draw: () =>
        menuSheet({
          liquor: 'whiskey',
          yeast: [false, false, false],
          have: [0],
          strong: false,
          mark: false,
        }),
      leads: (pressed) =>
        typeof pressed === 'object' &&
        pressed !== null &&
        'group' in pressed &&
        pressed.group === 'water'
          ? 'arak, doubled and labelled'
          : undefined,
    },
    'cassis, all had': () =>
      menuSheet({
        liquor: 'cassis',
        yeast: [true, true, true],
        have: [3, 3, 3],
        strong: false,
        mark: true,
      }),
    'arak, doubled and labelled': () =>
      menuSheet({
        liquor: 'arak',
        yeast: [true],
        have: [4, 1],
        strong: true,
        mark: true,
        label: 'Moonglow Fire',
      }),
    brandy: () => menuSheet({ liquor: 'brandy', yeast: [], have: [4], strong: false, mark: false }),
  },
  {
    description:
      "High Seas' distillery menu: a liquor chosen by group, its yeasts and ingredients, and how it is distilled.",
    file: import.meta.url,
  },
);

const distillerySystem = system(
  'distillery',
  ({ engine, provide, use, onLogout }) => {
    const chosen = new Map<number, Choices>();
    // Kept only while they are in the game.
    onLogout(({ serial }) => void chosen.delete(serial));
    const choicesOf = (by: Being): Choices => {
      let choices = chosen.get(by.serial);
      if (!choices) {
        choices = { group: 'wheat', liquor: 'whiskey', strong: false, mark: false, yeast: [] };
        chosen.set(by.serial, choices);
      }
      return choices;
    };
    const recipeFor = (choices: Choices): Recipe =>
      RECIPES.find((one) => one.liquor === choices.liquor && one.group === choices.group) ??
      RECIPES.find((one) => one.group === choices.group)!;

    /** Everything in someone's pack, however deep. */
    const packed = (by: Being): Thing[] => {
      const found: Thing[] = [];
      const search = (container: Thing): void => {
        for (const thing of container.contents()) {
          found.push(thing);
          if (thing.isContainer) search(thing);
        }
      };
      if (by.pack) search(by.pack);
      return found;
    };
    const inPack = (thing: Thing, by: Being): boolean =>
      by.pack !== undefined && thing.exists && thing.isWithin(by.pack);

    /** The pitchers of a drink in the pack, with the uses in each. */
    const pitchersOf = (by: Being, drink: 'water' | 'wine'): { thing: Thing; uses: number }[] => {
      const beverages = use<Beverages>('beverages');
      return packed(by).flatMap((thing) => {
        const state = beverages?.stateOf(thing);
        return state?.vessel.name === 'pitcher' && state.drink === drink && state.quantity > 0
          ? [{ thing, uses: state.quantity }]
          : [];
      });
    };
    /** How much of an ingredient someone has: wine by the full pitcher, water by the use, anything else by the piece. */
    const amountOf = (by: Being, ingredient: Ingredient): number => {
      if (ingredient.drink === 'wine')
        return pitchersOf(by, 'wine').filter(
          (one) => one.uses >= (use<Beverages>('beverages')?.stateOf(one.thing)?.vessel.most ?? 5),
        ).length;
      if (ingredient.drink === 'water')
        return pitchersOf(by, 'water').reduce((sum, one) => sum + one.uses, 0);
      return packed(by)
        .filter((thing) => ingredient.is?.(thing) === true)
        .reduce((sum, thing) => sum + thing.amount, 0);
    };
    /** Takes so much of an ingredient from the pack. */
    function take(by: Being, ingredient: Ingredient, amount: number): void {
      let left = amount;
      const beverages = use<Beverages>('beverages');
      if (ingredient.drink === 'wine') {
        for (const one of pitchersOf(by, 'wine')) {
          if (left <= 0) break;
          if (one.uses < (beverages?.stateOf(one.thing)?.vessel.most ?? 5)) continue;
          beverages?.fill(one.thing, undefined, 0);
          left--;
        }
        return;
      }
      if (ingredient.drink === 'water') {
        for (const one of pitchersOf(by, 'water')) {
          if (left <= 0) break;
          const used = Math.min(left, one.uses);
          beverages?.fill(one.thing, 'water', one.uses - used);
          left -= used;
        }
        return;
      }
      for (const thing of packed(by)) {
        if (left <= 0) break;
        if (ingredient.is?.(thing) !== true) continue;
        const used = Math.min(left, thing.amount);
        thing.consume(used);
        left -= used;
      }
    }

    /** The yeast someone has chosen that is still in their pack, by serial. */
    const yeastOf = (by: Being, serial: number | undefined): Thing | undefined =>
      serial === undefined
        ? undefined
        : packed(by).find((thing) => thing.serial === serial && thing.kind === 'yeast');
    const resistanceOf = (yeast: Thing): number =>
      Math.max(1, Math.min(5, Number(yeast.data['resistance'] ?? 1)));

    const chance = (by: Being, resistances: readonly number[]): number => {
      const resist = resistances.reduce((sum, one) => sum + one, 0);
      return Math.min(
        1,
        Math.max(0, (by.skill('Cooking') + by.skill('Alchemy') / 2 + resist * 12) / 2.5 / 100),
      );
    };

    // ---- the menu --------------------------------------------------------------------------

    /** What the menu shows someone, from their choices and their pack. */
    function viewOf(by: Being): DistilleryView {
      const choices = choicesOf(by);
      const recipe = recipeFor(choices);
      return {
        liquor: recipe.liquor,
        yeast: Array.from(
          { length: recipe.yeast },
          (_, slot) => yeastOf(by, choices.yeast[slot]) !== undefined,
        ),
        have: recipe.ingredients.map((ingredient) => amountOf(by, ingredient)),
        strong: choices.strong,
        mark: choices.mark,
        ...(choices.label !== undefined ? { label: choices.label } : {}),
      };
    }

    function openMenu(by: Being): void {
      const choices = choicesOf(by);
      // The liquor chosen is one of the group's.
      choices.liquor = recipeFor(choices).liquor;
      menuSheet(viewOf(by)).showThen(by, (answer) => {
        if (!answer || answer.pressed === 'close') return;
        answered(by, answer.pressed);
      });
    }

    function answered(by: Being, pressed: DistilleryPress): void {
      const choices = choicesOf(by);
      if (typeof pressed === 'object') {
        if ('group' in pressed) {
          if (GROUPS.includes(pressed.group) && pressed.group !== choices.group) {
            choices.group = pressed.group;
            choices.liquor = RECIPES.find((one) => one.group === pressed.group)!.liquor;
          }
        } else if ('liquor' in pressed) {
          const recipe = recipeOf(pressed.liquor);
          if (recipe && recipe.group === choices.group) choices.liquor = recipe.liquor;
        } else if (pressed.yeast >= 0 && pressed.yeast < recipeFor(choices).yeast)
          return chooseYeast(by, pressed.yeast);
      } else if (pressed === 'strong') choices.strong = !choices.strong;
      else if (pressed === 'mark') choices.mark = !choices.mark;
      else if (pressed === 'label') {
        // Please enter the text with which you wish to label the liquor that you will distill. ...
        by.tellCliloc(1150734);
        return by.promptThen((text) => {
          // Put away unanswered, the label stays as it was; answered with nothing, there is none.
          if (text === undefined) return openMenu(by);
          const label = text.trim().replaceAll('<', '(').replaceAll('>', ')');
          if (!label) delete choices.label;
          else if (label.length > LABEL_MOST)
            by.tell('That label is unacceptable. Please try again.');
          else choices.label = label;
          openMenu(by);
        });
      } else if (pressed === 'distill') {
        // Target an empty liquor barrel in your backpack. If you don't have one already, you can use the Carpentry skill to make one.
        by.tellCliloc(1150810);
        return by.pickThen(
          (picked) => {
            distill(by, picked?.thing);
            engine.later(1.5, () => {
              if (!by.gone) openMenu(by);
            });
          },
          undefined,
          { ground: false },
        );
      }
      openMenu(by);
    }

    function chooseYeast(by: Being, slot: number): void {
      const choices = choicesOf(by);
      // Target the yeast in your backpack that you wish to toggle distillation item status on.  Hit <ESC> to cancel.
      by.tellCliloc(1150437);
      by.pickThen(
        (picked) => {
          const yeast = picked?.thing;
          if (!yeast) {
            if (choices.yeast[slot] !== undefined) {
              choices.yeast[slot] = undefined;
              by.tellCliloc(1150743); // You no longer choose this yeast.
            }
          } else if (yeast.kind !== 'yeast')
            by.tellCliloc(1150741); // That is not yeast.
          else if (!inPack(yeast, by))
            by.tellCliloc(1054107); // This item must be in your backpack.
          else if (choices.yeast.some((one, i) => i !== slot && one === yeast.serial))
            by.tellCliloc(1150742); // You have already chosen other yeast.
          else {
            choices.yeast[slot] = yeast.serial;
            by.tellCliloc(1150740); // You have chosen the yeast.
          }
          openMenu(by);
        },
        undefined,
        { ground: false },
      );
    }

    /** A distillation into an empty liquor barrel in the pack. */
    function distill(by: Being, barrel: Thing | undefined): void {
      if (!barrel || barrel.kind !== 'liquor barrel')
        return by.tell('That is not a liquor barrel.');
      if (!inPack(barrel, by)) return by.tellCliloc(1054107); // This item must be in your backpack.
      const held = barrelOf(barrel);
      if (held && Date.now() >= held.matured) return by.tellCliloc(1150811); // This liquor barrel already contains liquor.
      if (held) return by.tellCliloc(1150802); // You realize that the liquor is on the process of maturation so you leave it alone.
      const choices = choicesOf(by);
      const recipe = recipeFor(choices);
      const yeasts = Array.from({ length: recipe.yeast }, (_, slot) =>
        yeastOf(by, choices.yeast[slot]),
      );
      if (
        yeasts.some((one) => one === undefined) ||
        recipe.ingredients.some(
          (ingredient) => amountOf(by, ingredient) < wanted(ingredient, choices.strong),
        )
      )
        return by.tellCliloc(1150747); // You don't have enough ingredients.
      const odds = chance(
        by,
        yeasts.map((one) => resistanceOf(one!)),
      );
      by.sound(0x2d6);
      for (const yeast of yeasts) yeast!.consume(1);
      choices.yeast = [];
      if (Math.random() >= odds) {
        // Half of the rest is lost with the yeast.
        for (const ingredient of recipe.ingredients)
          take(by, ingredient, Math.floor(wanted(ingredient, choices.strong) / 2));
        return by.tellCliloc(1150745); // You have failed your distillation attempt and ingredients have been lost.
      }
      for (const ingredient of recipe.ingredients)
        take(by, ingredient, wanted(ingredient, choices.strong));
      by.tellCliloc(1150772); // You succeed at your distillation attempt.
      const now = Date.now();
      const filled: Barrel = {
        liquor: recipe.liquor,
        strong: choices.strong,
        began: now,
        matured: recipe.matures ? now + MATURING_MS : now,
        bottles: barrel.data['quality'] === 'exceptional' ? FINE_BOTTLES : BOTTLES,
        ...(choices.label ? { label: choices.label } : {}),
        ...(choices.mark ? { distiller: by.name } : {}),
      };
      barrel.set('liquor', filled);
      barrel.rename('liquor barrel');
      engine.announce('distillery.distilled', {
        ...engine.describe(by),
        liquor: recipe.liquor,
        strong: choices.strong,
        barrel: barrel.serial,
      });
    }

    function useDistillery(piece: Thing, by: Being): void {
      if (by.dead) return;
      const spot = piece.spot;
      if (!spot || by.map !== piece.map || by.distanceTo(spot) > 2) return;
      // Only a co-owner of the house it stands in, if it stands in one.
      const house = engine.houseAt({ ...spot, map: piece.map ?? by.map });
      if (house && !by.isStaff && !(use<Houses>('houses')?.coOwns(by, house.serial) ?? false))
        return;
      openMenu(by);
    }

    function useBarrel(barrel: Thing, by: Being): void {
      const held = barrelOf(barrel);
      if (!inPack(barrel, by) || !held || held.bottles <= 0) return;
      const now = Date.now();
      if (now < held.matured) {
        by.tellCliloc(1150806); // You need to wait until the liquor in the barrel has matured.
        const hours = Math.ceil((held.matured - now) / 3_600_000);
        if (hours >= 24)
          by.tellCliloc(1150814, undefined, { args: `${Math.floor(hours / 24)}\t${hours % 24}` }); // days and hours
        else by.tellCliloc(1150813, undefined, { args: String(hours) }); // hours
        return;
      }
      if (!by.pack?.fits(BOTTLE, 1)) return by.tellCliloc(500720); // You don't have enough room in your backpack!
      const bottle = by.pack.add('bottle of distilled liquor', 1, { apart: true });
      if (!bottle) return by.tellCliloc(500720);
      bottle.set('liquor', held.liquor);
      bottle.set('strong', held.strong);
      if (held.label) bottle.set('label', held.label);
      if (held.distiller) bottle.set('distiller', held.distiller);
      by.sound(0x240);
      by.tellCliloc(1150815); // You have poured matured liquid into the bottle.
      const left = held.bottles - 1;
      // Poured dry, it is an empty barrel again.
      barrel.set('liquor', left > 0 ? { ...held, bottles: left } : undefined);
    }

    function choose(by: Being, choice: Parameters<Distillery['choose']>[1]): void {
      const choices = choicesOf(by);
      const recipe = choice.liquor ? recipeOf(choice.liquor) : undefined;
      if (recipe) {
        choices.group = recipe.group;
        choices.liquor = recipe.liquor;
      }
      if (choice.strong !== undefined) choices.strong = choice.strong;
      if (choice.mark !== undefined) choices.mark = choice.mark;
      if (choice.label !== undefined) {
        const label = choice.label.trim().slice(0, LABEL_MOST);
        if (label) choices.label = label;
        else delete choices.label;
      }
      if (choice.yeast) choices.yeast = choice.yeast.map((one) => one.serial);
    }

    provide('distillery', {
      useDistillery,
      choose,
      distill,
      useBarrel,
      chance,
    } satisfies Distillery);
  },
  {
    since: SINCE,
    about:
      "High Seas' distillery (the Rustic Theme Pack, June 2011): the distillery a tinker makes, its menu of ten liquors, standard and double distillation, the yeast's part in it, and liquor barrels that mature forty-eight hours and pour ten bottles, twenty from an exceptional barrel.",
  },
);

const distillery = (thing: Thing): Distillery | undefined =>
  thing.engine.service<Distillery>('distillery');
const beverages = (thing: Thing): Beverages | undefined =>
  thing.engine.service<Beverages>('beverages');

/** A liquor barrel's or a bottle's liquor, by name. */
const liquorName = (
  thing: Thing,
  kept: { liquor: unknown; strong?: unknown },
): string | undefined => {
  const recipe = recipeOf(kept.liquor);
  return recipe ? `#${liquorCliloc(recipe, kept.strong === true)}` : undefined;
};

export default [
  distillerySystem,
  item('distillery', {
    graphic: DISTILLERY_PARTS[0],
    alsoGraphics: DISTILLERY_PARTS.slice(1),
    everyOne: true,
    since: SINCE,
    onCreate: (piece) => piece.set('cliloc', 1150640), // distillery
    onLook: () => ({ cliloc: 1150640 }),
    onUse: (piece, by) => distillery(piece)?.useDistillery(piece, by),
  }),
  item('metal keg', {
    graphic: 0x0e7f,
    since: SINCE,
    onCreate: (keg) => keg.set('cliloc', 1150675), // metal keg
  }),
  item('wheat wort', {
    graphic: 0x1848,
    hue: 1281,
    since: SINCE,
    onCreate: (wort) => wort.set('cliloc', 1150275), // wheat wort
  }),
  item('liquor barrel', {
    graphic: LIQUOR_BARREL,
    since: SINCE,
    onUse: (barrel, by) => distillery(barrel)?.useBarrel(barrel, by),
    onLook: (barrel) => ({ cliloc: barrelOf(barrel) ? 1150807 : 1150816 }), // liquor barrel
    tooltip(barrel): TooltipLine[] {
      const held = barrelOf(barrel);
      if (!held) return [];
      const name = liquorName(barrel, held) ?? '';
      const mature = Date.now() >= held.matured;
      return [
        ...(mature ? [{ cliloc: 1060584, args: String(held.bottles) }] : []), // uses remaining: ~1_val~
        { cliloc: 1150805, args: new Date(held.began).toLocaleDateString('en-US') }, // start date: ~1_NAME~
        { cliloc: mature ? 1150804 : 1150812, args: held.label ?? name },
        { cliloc: 1150454, args: name }, // Liquor Type: ~1_TYPE~
        ...(held.distiller ? [{ cliloc: 1150679, args: held.distiller }] : []), // Distiller: ~1_NAME~
      ];
    },
  }),
  item('bottle of distilled liquor', {
    graphic: BOTTLE,
    since: SINCE,
    onCreate(bottle) {
      bottle.set('content', 'liquor');
      bottle.set('quantity', 5);
    },
    onUse: (bottle, by) => beverages(bottle)?.use(by, bottle),
    onLook(bottle) {
      const state = beverages(bottle)?.stateOf(bottle);
      if (!state || state.quantity <= 0) return beverages(bottle)?.nameOf(bottle);
      const label = bottle.data['label'];
      // a bottle of ~1_DRINK_NAME~
      return {
        cliloc: 1049519,
        args:
          typeof label === 'string' && label.length > 0
            ? label
            : (liquorName(bottle, {
                liquor: bottle.data['liquor'],
                strong: bottle.data['strong'],
              }) ?? 'liquor'),
      };
    },
    tooltip(bottle): TooltipLine[] {
      const name = liquorName(bottle, {
        liquor: bottle.data['liquor'],
        strong: bottle.data['strong'],
      });
      return [
        ...(name ? [{ cliloc: 1150454, args: name }] : []), // Liquor Type: ~1_TYPE~
        ...(typeof bottle.data['distiller'] === 'string'
          ? [{ cliloc: 1150679, args: String(bottle.data['distiller']) }] // Distiller: ~1_NAME~
          : []),
        ...(beverages(bottle)?.tooltip(bottle) ?? []),
      ];
    },
  }),
];
