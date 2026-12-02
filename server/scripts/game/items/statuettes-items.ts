import { item, type Being, type EraKey, type ItemKind, type Thing } from '@uojs/server/scripting';

/**
 * Monster statuettes:
 * a little figure of a beast, blessed, to set about a house. Locked down and
 * turned on by the house's owner, it cries out in its beast's voice when
 * someone comes within two paces (game/items/statuettes.ts says how). The
 * statuette dye tub colours one (game/items/dyes.ts).
 *
 * Which there are: those a veteran's rewards give, each from the publish that
 * brought it (game/features/veteran-rewards/index.ts), and
 * those Age of Shadows' champions give (game/features/champion-spawns/_artifacts.ts). Each with the
 * client's name for it, its graphic, and its sounds: mostly the five that
 * follow its first. The Hydros's fifth sound is 0x11b, the run's own (not
 * 0x1119, which is no sound). The seasonal ones are left for those.
 *
 * Before Age of Shadows only the first veterans' statuettes are here: the
 * fourth and fifth years' came in Age of Shadows, as the champions did.
 */

export interface StatuetteType {
  /** Its kind, as made and as the rewards name it: "crocodile statuette". */
  readonly key: string;
  readonly cliloc: number;
  readonly graphic: number;
  readonly sounds: readonly number[];
  readonly since: EraKey;
  /** What it says over itself as it cries out, one of these at random by the client's numbers: the collections' statuettes and quotes. */
  readonly says?: readonly number[];
}

const five = (first: number): number[] => [first, first + 1, first + 2, first + 3, first + 4];
const one = (
  name: string,
  cliloc: number,
  graphic: number,
  sound: number,
  since: EraKey = 'lbr',
): StatuetteType => ({ key: `${name} statuette`, cliloc, graphic, sounds: five(sound), since });
/** One whose sounds are not five in a row. */
const sounding = (
  name: string,
  cliloc: number,
  graphic: number,
  sounds: readonly number[],
  since: EraKey,
): StatuetteType => ({ key: `${name} statuette`, cliloc, graphic, sounds, since });

export const STATUETTES: readonly StatuetteType[] = [
  one('crocodile', 1041249, 0x20da, 660),
  one('daemon', 1041250, 0x20d3, 357),
  one('dragon', 1041251, 0x20d6, 362),
  one('earth elemental', 1041252, 0x20d7, 268),
  one('ettin', 1041253, 0x20d8, 367),
  one('gargoyle', 1041254, 0x20d9, 372),
  one('gorilla', 1041255, 0x20f5, 158),
  one('lich', 1041256, 0x20f8, 1001),
  one('lizardman', 1041257, 0x20de, 417),
  one('ogre', 1041258, 0x20df, 427),
  one('orc', 1041259, 0x20e0, 1114),
  one('ratman', 1041260, 0x20e3, 437),
  one('skeleton', 1041261, 0x20e7, 1165),
  one('troll', 1041262, 0x20e9, 461),
  one('cow', 1041263, 0x2103, 120),
  one('zombie', 1041264, 0x20ec, 471),
  one('llama', 1041265, 0x20f6, 1011),
  one('ophidian', 1049742, 0x2133, 634, 'aos'),
  one('reaper', 1049743, 0x20fa, 442, 'aos'),
  one('mongbat', 1049744, 0x20f9, 422, 'aos'),
  one('gazer', 1049768, 0x20f4, 377, 'aos'),
  one('fire elemental', 1049769, 0x20f3, 838, 'aos'),
  one('wolf', 1049770, 0x2122, 229, 'aos'),
  // The later veterans' statuettes, each of the publish that brought it (game/features/veteran-rewards/items.ts): Mondain's Legacy's
  // Harrower and efreet (Publish 55); Stygian Abyss's Terathan matriarch and fire ant (the eleventh and twelfth years,
  // Publish 61); High Seas' Virtuebane, Navrey Night-Eyes and Exodus (Publish 79) and the flesh renderer, crystal
  // elemental, Dark Father and platinum dragon (Publish 88); Time of Legends' dragon turtle (Publish 91), T-Rex,
  // Zipactriotl and Myrmidex queen (Publish 95), and the four Primeval elementals (Publish 98.2).
  sounding('harrower', 1080520, 0x25bb, [0x289, 0x28a, 0x28b], 'ml'),
  one('efreet', 1080521, 0x2590, 0x300, 'ml'),
  one('terathan matriarch', 1113800, 0x212c, 599, 'sa'),
  one('fire ant', 1113801, 0x42a7, 1006, 'sa'),
  one('virtuebane', 1153592, 0x4c06, 357, 'hs'),
  sounding('navrey night-eyes', 1153593, 0x4c07, [0x61b, 0x61c, 0x61d, 0x61e], 'hs'),
  sounding('exodus', 1153594, 0x4c08, [0x301, 0x302, 0x303, 0x304], 'hs'),
  sounding('flesh renderer', 1155746, 0x262f, [0x34c, 0x354], 'hs'),
  one('crystal elemental', 1155747, 0x2620, 278, 'hs'),
  one('dark father', 1155748, 0x2632, 0x165, 'hs'),
  sounding('platinum dragon', 1155745, 0x2635, [0x2c1, 0x2c3], 'hs'),
  one('dragon turtle', 1156367, 0x9848, 362, 'tol'),
  one('t-rex', 1157078, 0x9ded, 278, 'tol'),
  one('zipactriotl', 1157079, 0x9de4, 609, 'tol'),
  one('myrmidex queen', 1157080, 0x9db6, 959, 'tol'),
  sounding('stratos', 1157991, 0x9f4c, five(0x108), 'tol'),
  sounding('hydros', 1157992, 0x9f49, five(0x117), 'tol'),
  sounding('pyros', 1157993, 0x9f4d, five(0x112), 'tol'),
  sounding('lithos', 1157994, 0x9fa1, five(0x10d), 'tol'),
  // Endless Journey's veterans' statuettes (game/features/veteran-rewards/items.ts): Krampus, Khal Ankur and the Krampus minion
  // (Publish 104); the pig, goat and ice fiend (Publish 108); the mummy, the snow elemental (an air elemental's
  // likeness, white as snow), the yew tree (the client's first ten sounds) and the Black Gate (Publish 110).
  sounding('krampus', 1158875, 0xa270, five(0x586), 'ej'),
  sounding('khal ankur', 1158877, 0xa1c6, five(0x301), 'ej'),
  sounding('krampus minion', 1158876, 0xa271, five(0x1c8), 'ej'),
  one('pig', 1159417, 0x2101, 0xc5, 'ej'),
  one('goat', 1159418, 0x2580, 0x9a, 'ej'),
  one('ice fiend', 1159419, 0x2587, 0x166, 'ej'),
  one('mummy', 1159553, 0x25a7, 0x1d8, 'ej'),
  one('snow elemental', 1159555, 0x20ed, 0x108, 'ej'),
  sounding('yew tree', 1159554, 0xa724, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], 'ej'),
  sounding('black gate', 1159552, 0xa723, [526, 1664], 'ej'),
  // The Ultima Store's Decorative Stable Set's horse (Publish 107; game/features/store-items/items.ts).
  one('horse', 1018263, 0xa511, 0xa9, 'ej'),
  // The champions': Barracoon's slime, Mephitis's spider, Rikktor's ophidians.
  one('slime', 1015246, 0x20e8, 456, 'aos'),
  one('spider', 1029668, 0x25c4, 1170, 'aos'),
  one('ophidian arch mage', 1029641, 0x25a9, 639, 'aos'),
  one('ophidian warrior', 1029645, 0x25ad, 634, 'aos'),
  // Stygian Abyss's, the Abyssal Infernal's: its own likeness and an arch demon's (hue 2021 as it is given).
  one('abyssal infernal', 1113628, 0x4287, 1492, 'sa'),
  one('arch demon', 1112411, 0x20d3, 357, 'sa'),
  // The rest of the monster statuettes, each from the expansion that brought it: Tokuno's two minor artifacts
  // (Phillip's Wooden Steed and the Seahorse); the plague beast and the ophidian knight and mage; Mondain's
  // Legacy's Dread Horn and minotaur (Twaulo's and Meraktus's); Stygian Abyss's Red Death, which is silent, and
  // its four bosses' likenesses; and the grey and green goblins.
  one('phillips wooden steed', 1063488, 0x3ffe, 168, 'se'),
  one('seahorse', 1070819, 0x25ba, 138, 'se'),
  one('plague beast', 1029747, 0x2613, 0x1bf, 'aos'),
  one('ophidian knight', 1029642, 0x25aa, 634, 'aos'),
  one('ophidian mage', 1029643, 0x25ab, 639, 'aos'),
  one('dread horn', 1031651, 0x2d83, 0xa8, 'ml'),
  one('minotaur', 1031657, 0x2d89, 0x596, 'ml'),
  sounding('red death', 1094932, 0x2617, [], 'sa'),
  one('slasher of veils', 1113624, 0x42a0, 0x632, 'sa'),
  one('stygian dragon', 1113625, 0x42a6, 0x63e, 'sa'),
  one('medusa', 1113626, 0x4298, 0x612, 'sa'),
  one('primeval lich', 1113627, 0x429a, 0x61e, 'sa'),
  one('grey goblin', 1125135, 0xa095, 0x45a, 'ej'),
  one('green goblin', 1125133, 0xa097, 0x45a, 'ej'),
  // Time of Legends' tiger cub, the Valley of One's: its pet statuette (features/valley-of-one/items.ts) is one of these once used.
  one('tiger cub', 1156517, 0x9ca7, 0x69, 'tol'),
  // The Myrmidex Threat's Sakkhran bird of prey (Publish 93): "Brown (Common), Greenish Pink (Less Common),
  // Muttled Green (Rare), and Blackrock (Uber Rare)", by the reference server's chances.
  one('sakkhran bird of prey', 1156699, 0x276a, 0x4fe, 'tol'),
];

/** The Sakkhran bird of prey's colours, by a roll from 0 to 1: blackrock one time in a hundred, mottled green nine, greenish pink fifteen, brown the rest. */
export const sakkhranHue = (roll: number): number =>
  roll < 0.01 ? 1907 : roll < 0.1 ? 2562 : roll < 0.25 ? 2525 : 2309;

/**
 * Statuettes that are not monster statuettes, which no statuette dye tub
 * colours, but which are turned on and cry out in the same way: Mondain's
 * Legacy's peerless leave them (their kinds are game/features/peerless/items-drops.ts,
 * each marked with its key as `figure`), and its Community Collections give
 * them (game/features/collections/items.ts). The Shimmering Effusion's three
 * helpers' statuettes have its voice.
 */
const effusion = [0x58d, 0x58e, 0x58f, 0x590, 0x591, 0x592, 0x593, 0x594, 0x595];
const run = (first: number, last: number): number[] =>
  Array.from({ length: last - first + 1 }, (_, i) => first + i);
/**
 * The Community Collections' (game/features/collections/items.ts): the Vesper
 * Museum's replicas, each saying one of the museum's lines (all but 1073282)
 * with one of its first sounds; the Moonglow Zoo's statuettes, each a line of
 * the zoo's with an animal's sound; and the Britain Library's books of quotes,
 * each its own author's lines, with a page turned or a voice.
 */
const VESPER_SAYS = run(1073266, 1073286).filter((one) => one !== 1073282);
const vesper = (key: string, cliloc: number, graphic: number) => ({
  key,
  cliloc,
  graphic,
  sounds: run(0, 0x16),
  says: VESPER_SAYS,
});
const zoo = (key: string, cliloc: number, graphic: number) => ({
  key,
  cliloc,
  graphic,
  sounds: run(0x5a, 0xe9),
  says: run(1073207, 1073216),
});
const quotes = (key: string, cliloc: number, says: readonly number[]) => ({
  key,
  cliloc,
  graphic: 0xfbd,
  sounds: [...run(0x30a, 0x313), ...run(0x419, 0x422)],
  says,
});
export const COLLECTION_STATUETTES = [
  vesper('vesper troll statuette', 1073242, 0x20e9),
  vesper('vesper crystal ball statuette', 1073244, 0xe2e),
  vesper('vesper devourer statuette', 1073245, 0x2623),
  vesper('vesper snow lady statuette', 1075016, 0x276c),
  vesper('vesper golem statuette', 1075017, 0x2610),
  vesper('vesper exodus overseer statuette', 1075018, 0x260c),
  vesper('vesper juka lord statuette', 1075019, 0x25fc),
  vesper('vesper meer captain statuette', 1075020, 0x25fa),
  vesper('vesper meer eternal statuette', 1075021, 0x25f8),
  vesper('vesper solen queen statuette', 1075022, 0x2602),
  vesper('vesper special achievement replica', 1073265, 0x2d4e),
  zoo('silver steed zoo statuette', 1073219, 0x259d),
  zoo('quagmire zoo statuette', 1074848, 0x2614),
  zoo('bake kitsune zoo statuette', 1074849, 0x2763),
  zoo('dire wolf zoo statuette', 1073196, 0x25d0),
  zoo('crane zoo statuette', 1073197, 0x2764),
  zoo('polar bear zoo statuette', 1074851, 0x20e1),
  zoo('changeling zoo statuette', 1074850, 0x2d8a),
  zoo('reptalon zoo statuette', 1074852, 0x2d95),
  zoo('special achievement zoo statuette', 1073226, 0x2ff6),
  quotes('sherry the mouse quotes', 1073300, run(1073301, 1073309)),
  quotes('wyrd beastmaster quotes', 1073310, run(1073311, 1073316)),
  quotes('mercenary justin quotes', 1073317, run(1073318, 1073325)),
  quotes('heigel of moonglow quotes', 1073327, [1073326, 1073328, 1073329, 1073330, 1073331]),
  quotes('trader horace quotes', 1073338, run(1073332, 1073337)),
];
export const OTHER_STATUETTES: readonly StatuetteType[] = [
  { key: 'shimmering effusion statuette', cliloc: 1074503, graphic: 0x2d87, sounds: effusion },
  { key: 'corporeal brume statuette', cliloc: 1074506, graphic: 0x2d94, sounds: effusion },
  { key: 'mantra effervescence statuette', cliloc: 1074505, graphic: 0x2d94, sounds: effusion },
  { key: 'fetid essence statuette', cliloc: 1074504, graphic: 0x2d94, sounds: effusion },
  {
    key: 'tragic remains of travesty',
    cliloc: 1074500,
    graphic: 0x122a,
    sounds: [0x314, 0x315, 0x316, 0x317],
  },
  ...COLLECTION_STATUETTES,
].map((type) => ({ ...type, since: 'ml' as const }));

/** The statuette a thing is, if it is one. */
export const statuetteOf = (thing: Thing): StatuetteType | undefined =>
  STATUETTES.find((type) => type.key === thing.data['statuette']) ??
  OTHER_STATUETTES.find((type) => type.key === thing.data['figure']);

/** What the statuettes system offers, as these ask it. */
interface Statuettes {
  use(statuette: Thing, by: Being): void;
}

const statuettes: ItemKind[] = STATUETTES.map((type) =>
  item(type.key, {
    name: `a ${type.key}`,
    graphic: type.graphic,
    since: type.since,
    onCreate(thing) {
      thing.set('statuette', type.key);
      thing.set('cliloc', type.cliloc);
      thing.set('blessed', true);
      // A slime is of a slime's colour, at random.
      if (type.key === 'slime statuette') thing.setHue(2201 + Math.floor(Math.random() * 24));
      if (type.key === 'sakkhran bird of prey statuette') thing.setHue(sakkhranHue(Math.random()));
      if (type.key === 'snow elemental statuette') thing.setHue(1150);
    },
    onUse(thing, by) {
      by.engine.service<Statuettes>('statuettes')?.use(thing, by);
    },
    tooltip(thing) {
      return [{ cliloc: thing.data['turnedOn'] === true ? 502695 : 502696 }]; // turned on / turned off
    },
  }),
);

export default statuettes;
