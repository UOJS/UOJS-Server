import {
  item,
  type Being,
  type ItemKind,
  type ItemScript,
  type Thing,
} from '@uojs/server/scripting';
import { ALL_CREATURES, AQUARIUM_TYPES, DECORATIONS, VACATION_DAYS } from './_data.ts';
import type { Aquariums } from './index.ts';
import { readRecipe } from '../../crafting/recipe-scroll.ts';

/**
 * The aquariums and what goes in them (game/features/aquariums/index.ts):
 *
 * - From Mondain's Legacy: the large aquarium's deeds, north and east
 *   (1074497, 1074501), sold by fishermen; the pieces it stands as; its
 *   creatures, each by its own name, alive or dead; the fish bowl (1074499),
 *   which holds one creature alive; aquarium food (1074819); the aquarium
 *   flake sphere (1074431, "Vacation days: 7"); the aquarium fishing net
 *   (1074463), cast into shallow water; and the decorations a tank kept well
 *   gives ("An aquarium decoration", 1073634): fish bones, waterlogged boots,
 *   Captain Blackheart's fishing pole (which fishes as any pole does),
 *   Crafty's fishing hat, a message in a bottle, an island statue, a shell
 *   and a toy boat.
 * - From Endless Journey (Publish 106): the elegant aquariums' deeds, small,
 *   wall mounted and large (1159134 to 1159136), of the carpenter's recipes
 *   the fisherman sells (153 to 155); the ancient aquarium net (1159078),
 *   found in an ancient SOS's chest; and the 53 ancient creatures.
 */

const tanks = (thing: Thing): Aquariums | undefined => thing.engine.service<Aquariums>('aquariums');

function named(key: string, graphic: number, cliloc: number, more: Partial<ItemScript> = {}) {
  return item(key, {
    graphic,
    since: 'ml',
    ...more,
    onCreate(thing) {
      thing.set('cliloc', cliloc);
      if (more.hue !== undefined) thing.setHue(more.hue);
      more.onCreate?.(thing);
    },
    onLook: more.onLook ?? ((thing) => ({ cliloc: Number(thing.data['cliloc'] ?? cliloc) })),
  });
}

// ---- the tanks --------------------------------------------------------------------------------------

const deeds: ItemKind[] = AQUARIUM_TYPES.map((type) =>
  named(type.deed, 0x14f0, type.cliloc, {
    since: type.since,
    onUse: (deed, by) => tanks(deed)?.useDeed(deed, by),
  }),
);

/** Every piece of every tank, each the one kind: the first of a tank holds what is in it. */
const pieceGraphics = [
  ...new Set(
    AQUARIUM_TYPES.flatMap((type) => type.facings.flatMap((f) => f.parts.map((p) => p.graphic))),
  ),
];
const piece = item('aquarium piece', {
  graphic: pieceGraphics[0]!,
  alsoGraphics: pieceGraphics.slice(1),
  since: 'ml',
  onUse: (thing, by) => tanks(thing)?.examine(thing, by),
  onReceive: (thing, given, by) => tanks(thing)?.receive(thing, given, by) ?? false,
  onLook: (thing) => ({ cliloc: Number(thing.data['cliloc'] ?? 1125918) }), // aquarium
  tooltip: (thing) => tanks(thing)?.tooltip(thing) ?? [],
});

// ---- the creatures -----------------------------------------------------------------------------------

const creatures: ItemKind[] = ALL_CREATURES.map((one) =>
  item(one.key, {
    graphic: one.graphic,
    ...(one.graphics ? { alsoGraphics: one.graphics.filter((g) => g !== one.graphic) } : {}),
    since: one.graphic >= 0xa35f ? 'ej' : 'ml',
    onCreate(fish) {
      fish.set('cliloc', one.cliloc);
      if (one.graphics)
        fish.engine.setGraphic(
          fish,
          one.graphics[Math.floor(Math.random() * one.graphics.length)]!,
        );
      if (one.hue !== undefined) fish.setHue(one.hue);
      tanks(fish)?.caught(fish);
    },
    onLook: (fish) => ({ cliloc: Number(fish.data['cliloc'] ?? one.cliloc) }),
    tooltip: (fish) => tanks(fish)?.fishTooltip(fish) ?? [],
  }),
);

// ---- what goes with them ----------------------------------------------------------------------------

const supplies = [
  named('fish bowl', 0x241c, 1074499, {
    hue: 0x482,
    onCreate: (bowl) => bowl.set('weight', 2),
    onReceive: (bowl, given, by) => tanks(bowl)?.intoBowl(bowl, given, by) ?? false,
    tooltip: (bowl) => tanks(bowl)?.bowlTooltip(bowl) ?? [],
  }),
  named('aquarium food', 0x0efc, 1074819),
  named('aquarium flake sphere', 0x0973, 1074431, {
    alsoGraphics: [0x0971],
    tooltip: () => [{ cliloc: 1074432, args: String(VACATION_DAYS) }], // Vacation days: ~1_DAYS~
  }),
  named('aquarium fishing net', 0x0dc8, 1074463, {
    hue: 0x240,
    onUse: (net, by) => tanks(net)?.useNet(net, by),
    tooltip: () => [{ cliloc: 1073634 }], // An aquarium decoration
  }),
  named('ancient aquarium fishing net', 0x0dc8, 1159078, {
    hue: 2967,
    since: 'ej',
    onUse: (net, by) => tanks(net)?.useNet(net, by),
  }),
];

/** The decorations a tank gives, each "An aquarium decoration". */
const decorations: ItemKind[] = DECORATIONS.filter((one) => one.key !== 'aquarium fishing net').map(
  (one) =>
    named(one.key, one.graphic, one.cliloc, {
      ...(one.key === 'waterlogged boots' ? { alsoGraphics: [0x170b] } : {}),
      ...(one.key === 'aquarium shell' ? { alsoGraphics: [0x3b13] } : {}),
      ...(one.key === 'craftys fishing hat' ? { gargoyles: false } : {}),
      onCreate(thing) {
        if (one.key === 'waterlogged boots' && Math.random() < 0.5)
          thing.engine.setGraphic(thing, 0x170b);
        if (one.key === 'aquarium shell' && Math.random() < 0.5)
          thing.engine.setGraphic(thing, 0x3b13);
      },
      // Captain Blackheart's fishing pole fishes as any pole does.
      ...(one.key === 'captain blackhearts fishing pole'
        ? {
            onUse: (pole, by) =>
              by.engine
                .service<{ begin(by: Being, pole: Thing): void }>('fishing')
                ?.begin(by, pole),
          }
        : {}),
      tooltip: () => [{ cliloc: 1073634 }], // An aquarium decoration
    }),
);

/** The fisherman's recipe scrolls of the elegant aquariums (Publish 106), each of one recipe. */
const recipeScrolls: ItemKind[] = (
  [
    ['small elegant aquarium recipe', 153, 1159134],
    ['wall mounted aquarium recipe', 154, 1159135],
    ['large elegant aquarium recipe', 155, 1159136],
  ] as const
).map(([key, recipe, cliloc]) =>
  named(key, 0x2831, 1074560, {
    since: 'ej',
    onCreate: (scroll) => scroll.set('recipe', recipe),
    onUse: readRecipe,
    tooltip: () => [{ cliloc: 1049644, args: `#${cliloc}` }], // [~1_stuff~]
  }),
);

export default [...deeds, piece, ...creatures, ...supplies, ...decorations, ...recipeScrolls];
