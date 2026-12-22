import type { Being, Recipe, Thing } from '@uojs/server/scripting';

/**
 * A tinker's jewels set with a gem, in every era: a ring, a silver bead
 * necklace, a necklace, earrings, a bead necklace and a bracelet of gold,
 * each set with one of the nine gems (star sapphire, emerald, sapphire, ruby,
 * citrine, amethyst, tourmaline, amber, diamond), of two ingots and the gem,
 * from 40 to 90 Tinkering. What is made is its jewel, named for its gem
 * ("ruby ring", 1044176 onward) and keeping it (`gem`), which Time of
 * Legends' tinker's bulk orders ask for (game/features/bulk-orders/index.ts).
 *
 * crafting.ts offers them among the tinker's recipes; the content folder
 * leaves them out, since its maker writes them by a helper of its own.
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */

/** A sapphire's two looks: its own, and the one jewellers' shops show, which is as good. */
export const SAPPHIRE_LOOKS: readonly number[] = [0x0f11, 0x0f19];

/** The gems, in the client's order, each with its look. */
export const SET_GEMS: readonly (readonly [name: string, graphic: number])[] = [
  ['star sapphire', 0x0f0f],
  ['emerald', 0x0f10],
  ['sapphire', 0x0f11],
  ['ruby', 0x0f13],
  ['citrine', 0x0f15],
  ['amethyst', 0x0f16],
  ['tourmaline', 0x0f18],
  ['amber', 0x0f25],
  ['diamond', 0x0f26],
];

/** The jewels a gem is set in: each by its kind's name, its look, and the client's word for it with the first gem. */
const PIECES: readonly (readonly [name: string, graphic: number, cliloc: number])[] = [
  ['gold ring', 0x108a, 1044176],
  ['silver bead necklace', 0x1f05, 1044185],
  ['gold necklace', 0x1088, 1044194],
  ['gold earrings', 0x1087, 1044203],
  ['gold bead necklace', 0x1089, 1044212],
  ['gold bracelet', 0x1086, 1044221],
];

const INGOTS = [0x1bf2, 0x1bef];

/** A recipe of crafting.ts's, with what is done to what it makes. */
interface GemRecipe extends Recipe {
  made(thing: Thing, by: Being): void;
}

export const GEM_JEWEL_RECIPES: readonly GemRecipe[] = SET_GEMS.flatMap(([gem, look], offset) =>
  PIECES.map(([piece, graphic, cliloc]): GemRecipe => ({
    label: `${gem} ${piece}`,
    nameCliloc: cliloc + offset,
    graphic,
    group: 'Jewelry',
    skill: [40, 90],
    needs: [
      { label: 'ingots', graphics: INGOTS, amount: 2 },
      { label: gem, graphics: [look], amount: 1 },
    ],
    alsoSkills: [],
    all: false,
    plain: false,
    made(thing) {
      thing.set('gem', gem);
      thing.set('cliloc', cliloc + offset);
    },
  })),
);
