import { item, type ItemKind } from '@uojs/server/scripting';
import {
  LEATHERS,
  METALS,
  WOODS,
  boardKind,
  hidesKind,
  ingotKind,
  leatherKind,
  logKind,
  oreKind,
} from './_materials.ts';
import type { Gathering } from './gathering.ts';

/**
 * Coloured ore and ingots, spined, horned and barbed hides and leather, and
 * from Mondain's Legacy on the coloured woods' logs and boards: each a kind
 * of its own, with its colour (game/crafting/_materials.ts says what each is
 * worth). Coloured ore is smelted at a forge as iron ore is. A wood's logs
 * are as good as its boards to a carpenter or a bowyer, as plain logs are.
 */
const ORE = 0x19b9;
const INGOTS = 0x1bf2;
const HIDES = 0x1079;
const CUT_LEATHER = 0x1081;
const LOG = 0x1bdd;
const BOARD = 0x1bd7;

const ores: ItemKind[] = METALS.map((metal) =>
  item(oreKind(metal.name), {
    name: `${metal.name} ore`,
    graphic: ORE,
    hue: metal.hue,
    onUse(pile, by) {
      by.engine.service<Gathering>('gathering')?.smelt(by, pile);
    },
  }),
);
const ingots: ItemKind[] = METALS.map((metal) =>
  item(ingotKind(metal.name), { name: `${metal.name} ingots`, graphic: INGOTS, hue: metal.hue }),
);
// Spined, horned and barbed leather came with Age of Shadows.
const hides: ItemKind[] = LEATHERS.map((leather) =>
  item(hidesKind(leather.name), {
    name: `${leather.name} hides`,
    graphic: HIDES,
    hue: leather.hue,
    since: 'aos',
  }),
);
const leathers: ItemKind[] = LEATHERS.map((leather) =>
  item(leatherKind(leather.name), {
    name: `${leather.name} leather`,
    graphic: CUT_LEATHER,
    hue: leather.hue,
    since: 'aos',
  }),
);
// The coloured woods came with Mondain's Legacy.
const woods: ItemKind[] = WOODS.flatMap((wood) => [
  item(logKind(wood.name), {
    name: `${wood.name} logs`,
    graphic: LOG,
    hue: wood.hue,
    since: 'ml',
  }),
  item(boardKind(wood.name), {
    name: `${wood.name} boards`,
    graphic: BOARD,
    hue: wood.hue,
    since: 'ml',
  }),
]);

export default [...ores, ...ingots, ...hides, ...leathers, ...woods];
