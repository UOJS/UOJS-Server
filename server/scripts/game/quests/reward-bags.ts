import { item, type ItemScript, type Thing } from '@uojs/server/scripting';
import { SATCHEL_RECIPES, satchelRecipe } from '../crafting/_recipes.ts';
import { runicFletcherKind, runicSawKind } from '../crafting/_materials.ts';

/**
 * What Mondain's Legacy's quests give in a bag, from that expansion on
 * (game/quests/ml-quests.ts): each made full, its things magic.
 *
 * - A small trinket bag holds one thing; a trinket bag two; a treasure bag
 *   three; a large treasure bag four. Each is a bag of one of eight runs of
 *   colour (one time in two hundred of none), and each thing in it is, as
 *   likely as each other, a piece of armour, a bow or crossbow, a weapon or
 *   a jewel, with one to five properties, each anywhere between a tenth and
 *   the whole of its strongest.
 * - A reward box, the strongbox of the Twisted Weald's givers: a wooden box
 *   of a run of grey-greens with six such things in it.
 * - A craftsman's satchel, a backpack of one of twelve bright colours, for
 *   the trade of the quest's giver: one thing in it (one time in about
 *   seventy, two), each of them, by chance and none twice, the trade's own
 *   (a bow or crossbow for an alchemist and a fletcher, armour for a tailor,
 *   a weapon for a smith, a tinker and a carpenter) or a jewel, as magic as
 *   a bag's.
 *
 * Each thing a bag holds is, one time in twenty, a talisman in place of the
 * rest (game/items/talismans.ts); a box holds one besides, one time in
 * four; and a satchel's first try at each of its things is a talisman a
 * third of the time, at most one.
 *
 * A satchel that holds only one thing then holds, by chance, a recipe scroll
 * of its trade (game/crafting/_recipes.ts says which, and how likely: of most
 * trades a lesser recipe 32 times in a hundred and a greater one once, of
 * the tinker's one of its four once). A carpenter's holds besides, one time
 * in two hundred, the deed of a piece of elven furniture or a statue: a
 * warrior or a squirrel, an elven dresser, a tall elven bed or a stone anvil
 * either way, or an ornate elven chest facing east.
 *
 * A fletcher's satchel holds besides, one time in a hundred, runic fletcher's
 * tools, and a carpenter's a runic dovetail saw: of oak (45 uses), ash (35),
 * yew (25) or heartwood (15), each as likely (game/crafting/runic-tools.ts).
 * From High Seas one time in two hundred, the rarer woods rarer: heartwood
 * one in ten thousand, yew four, ash twenty and oak twenty-five.
 */

interface MagicItems {
  make(
    into: Thing,
    magic: {
      properties: number;
      intensity: readonly [number, number];
      kinds?: { weapon: number; ranged: number; armour: number; shield: number; jewel: number };
    },
    killer?: undefined,
    exact?: boolean,
    tokunoArms?: boolean,
  ): Thing | undefined;
}

interface Talismans {
  random(into: Thing): Thing | undefined;
}
/** A random talisman in a container, as loot and rewards make them. */
const talisman = (into: Thing): void =>
  void into.engine.service<Talismans>('talismans')?.random(into);

const random = (n: number): number => Math.floor(Math.random() * n);
const between = (least: number, most: number): number => least + random(most - least + 1);

/** The runs of colour a reward bag is of. */
const BAG_HUES: readonly (readonly [number, number])[] = [
  [0x385, 0x3e9],
  [0x4b0, 0x4e6],
  [0x514, 0x54a],
  [0x578, 0x5ae],
  [0x5dc, 0x612],
  [0x640, 0x676],
  [0x6a5, 0x6da],
  [0x708, 0x774],
];
export const SATCHEL_HUES = [0x1c, 0x37, 0x71, 0x3a, 0x62, 0x44, 0x59, 0x13, 0x21, 0x3, 0xd, 0x3f];

const bagHue = (): number => {
  if (Math.random() < 0.005) return 0;
  const [least, most] = BAG_HUES[random(BAG_HUES.length)]!;
  return between(least, most);
};

/** The sorts of thing a reward is of, each as likely: armour, a bow, a weapon, a jewel. Never a shield. */
const ANY = { weapon: 1, ranged: 1, armour: 1, shield: 0, jewel: 1 } as const;
const ONLY = (kind: 'weapon' | 'ranged' | 'armour' | 'jewel') => ({
  weapon: 0,
  ranged: 0,
  armour: 0,
  shield: 0,
  jewel: 0,
  [kind]: 1,
});

/** Makes one magic thing in a container, of the sorts weighed: one to five properties of a tenth to the whole of their strength. */
function reward(
  into: Thing,
  kinds: { weapon: number; ranged: number; armour: number; shield: number; jewel: number },
): void {
  into.engine
    .service<MagicItems>('magic-items')
    ?.make(
      into,
      { properties: between(1, 5), intensity: [10, 100], kinds },
      undefined,
      true,
      false,
    );
}

/** A bag of so many things. */
const bag = (things: number): ItemScript => ({
  graphic: 0x0e76,
  since: 'ml',
  onCreate(made) {
    made.setHue(bagHue());
    for (let i = 0; i < things; i++) {
      if (0.05 > Math.random()) talisman(made);
      else reward(made, ANY);
    }
  },
});

/** The elven furniture a carpenter's satchel may hold: the deeds of ten of its recipes, and the east-facing ornate chest's. */
const ELVEN_FURNITURE = [
  'warrior statue south deed',
  'warrior statue east deed',
  'squirrel statue south deed',
  'squirrel statue east deed',
  'elven dresser deed south',
  'elven dresser deed east',
  'tall elven bed south deed',
  'tall elven bed east deed',
  'stone anvil south deed',
  'stone anvil east deed',
  'ornate elven chest east deed',
];

/** The woods of the runic tools a satchel may hold, and the uses each has. */
const RUNIC_WOODS: readonly (readonly [string, number])[] = [
  ['oak', 45],
  ['ash', 35],
  ['yew', 25],
  ['heartwood', 15],
];
/**
 * The runic tool a woodworker's satchel holds, if any, by a roll from 0 to 1: before High Seas one
 * in a hundred, of any wood alike (`pick`, 0 to 1, chooses it); from High Seas one in two hundred,
 * the rarer the wood the less often: heartwood one in ten thousand, yew four, ash twenty, oak
 * twenty-five.
 */
export function runicWood(
  roll: number,
  highSeas: boolean,
  pick: number,
): readonly [wood: string, uses: number] | undefined {
  if (!highSeas)
    return roll <= 0.01
      ? RUNIC_WOODS[Math.min(RUNIC_WOODS.length - 1, Math.floor(pick * RUNIC_WOODS.length))]
      : undefined;
  if (roll <= 0.0001) return RUNIC_WOODS[3];
  if (roll <= 0.0005) return RUNIC_WOODS[2];
  if (roll <= 0.0025) return RUNIC_WOODS[1];
  if (roll <= 0.005) return RUNIC_WOODS[0];
  return undefined;
}

/** A craftsman's satchel, of the sort of thing its trade's own is, with by chance a recipe scroll of its trade. */
const satchel = (kind: string, trade: 'weapon' | 'ranged' | 'armour'): ItemScript => ({
  graphic: 0x0e75,
  since: 'ml',
  onCreate(made) {
    made.setHue(SATCHEL_HUES[random(SATCHEL_HUES.length)]!);
    const count = Math.random() < 0.015 ? 2 : 1;
    let tradeThing = false;
    let jewel = false;
    let charm = false;
    // As many as it is to hold, each by chance a talisman, the trade's own thing or a jewel, none twice.
    for (
      let tries = 0;
      tries < 100 && Number(tradeThing) + Number(jewel) + Number(charm) < count;
      tries++
    ) {
      if (!charm && Math.random() < 0.33) {
        talisman(made);
        charm = true;
      } else if (!tradeThing && Math.random() < 0.4) {
        reward(made, ONLY(trade));
        tradeThing = true;
      } else if (!jewel && Math.random() < 0.88) {
        reward(made, ONLY('jewel'));
        jewel = true;
      }
    }
    // A satchel of one thing may hold a recipe scroll besides. The hovering wisp's wants none from Endless Journey on (Publish 103).
    if (made.contents().length < 2) {
      const pool = (SATCHEL_RECIPES[kind] ?? []).filter(
        (id) => id !== 454 || !made.engine.era.atLeast('ej'),
      );
      const id = satchelRecipe(kind, pool, Math.random(), Math.random());
      if (id !== undefined) made.add('recipe scroll')?.set('recipe', id);
    }
    // A woodworker's satchel may hold a runic tool of a wood.
    const runic =
      kind === 'fletcher craftsman satchel'
        ? runicFletcherKind
        : kind === 'carpenters craftsman satchel'
          ? runicSawKind
          : undefined;
    const runicOf = runic
      ? runicWood(Math.random(), made.engine.era.atLeast('hs'), Math.random())
      : undefined;
    if (runic && runicOf) {
      const [wood, uses] = runicOf;
      made.add(runic(wood))?.set('uses', uses);
    }
    if (kind === 'carpenters craftsman satchel' && Math.random() <= 0.005)
      made.add(ELVEN_FURNITURE[random(ELVEN_FURNITURE.length)]!);
  },
});

export default [
  item('small trinket bag', bag(1)),
  item('trinket bag', bag(2)),
  item('treasure bag', bag(3)),
  item('large treasure bag', bag(4)),
  item('reward box', {
    graphic: 0x09aa,
    since: 'ml',
    onCreate(made) {
      made.setHue(between(0x898, 0x8b0));
      for (let i = 0; i < 6; i++) reward(made, ANY);
      if (0.25 > Math.random()) talisman(made);
    },
  }),
  ...(
    [
      ['alchemist craftsman satchel', 'ranged'],
      ['fletcher craftsman satchel', 'ranged'],
      ['tailors craftsman satchel', 'armour'],
      ['smiths craftsman satchel', 'weapon'],
      ['tinkers craftsman satchel', 'weapon'],
      ['carpenters craftsman satchel', 'weapon'],
    ] as const
  ).map(([kind, trade]) => item(kind, satchel(kind, trade))),
];
