import {
  item,
  type Being,
  type ItemKind,
  type ItemScript,
  type Thing,
} from '@uojs/server/scripting';
import { dressArtifact } from '../items/_artifacts.ts';
import { runicMalletKind } from '../crafting/_materials.ts';
import type { Artifact } from '../creatures/_paragon-artifacts.ts';
import type { SaQuests } from './sa-quests.ts';

/**
 * What Stygian Abyss's quests give and ask for that is more than a name and
 * a look (game/quests/sa; what each does is the "sa-quests" system's,
 * game/quests/sa-quests.ts):
 *
 * - The quests' arms and jewels, artifacts each: the Abyss Reaver (a cyclone:
 *   Throwing 5 to 10, 25 to 35% Damage Increase, an exorcism slayer), the
 *   Necklace of Diligence (Mana Regeneration 1, Intelligence 5), Barreraak's
 *   old beat up ring and Xenrr's fishing pole (blessed; worn, their wearer
 *   takes a gray goblin's or a green goblin's shape, not while riding,
 *   flying or in another shape already; the pole channels spells, a step
 *   slower to cast), and the candlewood torch (blessed, worn as a shield,
 *   channelling spells a step slower; lit, the Underworld's rotworms shy
 *   from it); and the two that Xeninlor and Prassel give for the void
 *   crystals from High Seas on, each in a gargoyle's make and a human's: the Resonant Shield
 *   of Vengeance (a gargish wooden shield or a bronze one: Spell Channeling,
 *   Reflect Physical Damage 20%, Defense Chance Increase 8%, ten of one
 *   resonance and ten more of one resistance, each by chance as it is made)
 *   and the Wind of Corruption (a cyclone or a bow: Hit Stamina Leech 40%,
 *   Swing Speed Increase 30%, Damage Increase 50%, Hit Lower Defense 40%,
 *   all its harm chaos, a fey slayer).
 * - The museum bags of Axem's quests: 3,000, 6,000 or 10,000 gold, one of
 *   Ter Mur's reward books, five to seven, seven to nine or ten to fifteen
 *   gems, and one to three, three to five or five to seven of Mondain's
 *   Legacy's rare gems and plants.
 * - The dusty backpacks of Percolem's tiers: 2,000 gold a tier, a reward
 *   book, three magic things (five at the third), two or three gems (of the
 *   rare ones from the second), and twenty of magical residue, ten of
 *   enchanted essence or a relic fragment.
 * - The reward scroll boxes of the soulforge's three masters: a power scroll
 *   of Imbuing (105 or 110, 115, 120), and one time in twenty a runic mallet
 *   and chisel; Sliem's essence box, one of the
 *   eleven essences.
 * - A reward book: one of thirty-six titles of Ter Mur's library, with its
 *   words where the content extractor has them, its edition by its colour (a
 *   collector's, a first or a limited one, 1113207 to 1113209).
 * - Elixirs of conversion, each turning exactly five hundred ingots in the
 *   pack into another metal (gold of dull copper, agapite of shadow iron,
 *   verite of copper, valorite of bronze, and of iron one of dull copper,
 *   shadow iron, copper or bronze); tasty, deliciously tasty and
 *   irresistibly tasty treats and the vial of armor essence for a pet; the
 *   infused alchemist's gem, a point of Alchemy.
 * - Gretchen's exploding tar potion, Vernix's acid popper (which burns away
 *   a spider's web), Tobin's goblin floor trap kit and the trap it sets,
 *   Quartermaster Flint's bottle and keg of pungent brew.
 * - Things asked for that need more than a name: floor trap components,
 *   a pile of inspected ingots (one for each colour), an inspected keg.
 */

const sa = (by: Being | Thing): SaQuests | undefined => by.engine.service<SaQuests>('sa-quests');

/** A thing of Stygian Abyss's named by its client's words: its number, look and colour. */
const named = (
  kind: string,
  cliloc: number,
  graphic: number,
  more: Partial<ItemScript> & { weight?: number } = {},
): ItemKind => {
  const { weight, onCreate, ...rest } = more;
  return item(kind, {
    graphic,
    since: 'sa',
    ...rest,
    onCreate(thing) {
      thing.set('cliloc', cliloc);
      if (weight !== undefined) thing.set('weight', weight);
      onCreate?.(thing);
    },
  });
};

const random = (n: number): number => Math.floor(Math.random() * n);
const between = (least: number, most: number): number => least + random(most - least + 1);
const oneOf = <T>(list: readonly T[]): T => list[random(list.length)]!;

// ---- the artifacts -----------------------------------------------------------------

const LASTING = 255;
const GOLD = 0x0eed;

/** The quests' artifacts, as their makers dress them (game/items/_artifacts.ts). */
export const SA_QUEST_ARTIFACTS: readonly Artifact[] = [
  {
    key: 'necklace of diligence',
    cliloc: 1113137,
    graphic: 0x1f08, // a silver necklace
    hues: [221],
    properties: { regenMana: 1, intBonus: 5 },
    durability: LASTING,
  },
  {
    key: 'barreraaks ring',
    cliloc: 1095049, // Barreraak's Old Beat Up Ring
    graphic: 0x108a, // a gold ring
    hues: [0],
  },
  {
    key: 'xenrr fishing pole',
    cliloc: 1095066,
    graphic: 0x0dc0, // a fishing pole
    hues: [0],
    properties: { spellChanneling: 1, castSpeed: -1 },
  },
  {
    key: 'candlewood torch',
    cliloc: 1094957,
    graphic: 0x0f6b, // a torch, unlit
    hues: [0],
    properties: { spellChanneling: 1, castSpeed: -1 },
  },
];
const ARTIFACT = new Map(SA_QUEST_ARTIFACTS.map((one) => [one.key, one]));

/** The Abyss Reaver: Throwing and Damage Increase each a little different, as it is made. */
const abyssReaver = item('abyss reaver', {
  graphic: 0x0901, // a cyclone
  since: 'sa',
  onCreate(thing) {
    dressArtifact(thing, {
      key: 'abyss reaver',
      cliloc: 1112694,
      graphic: 0x0901,
      hues: [0],
      properties: { damageIncrease: between(25, 35) },
      skillBonuses: { Throwing: between(5, 10) },
      slayer: 'exorcism',
    });
  },
});

const RESONANCES = [
  'resonanceKinetic',
  'resonanceFire',
  'resonanceCold',
  'resonancePoison',
  'resonanceEnergy',
] as const;
const RESISTS = ['physical', 'fire', 'cold', 'poison', 'energy'] as const;

/** The Resonant Shield of Vengeance, of a shield's look: one resonance and one resistance the more, each by chance. */
const resonantShield = (key: string, graphic: number): ItemKind =>
  item(key, {
    graphic,
    since: 'hs',
    onCreate(thing) {
      dressArtifact(thing, {
        key,
        cliloc: 1150357,
        graphic,
        hues: [2076],
        properties: {
          [oneOf(RESONANCES)]: 10,
          spellChanneling: 1,
          reflectPhysical: 20,
          defendChance: 8,
        },
        resists: { [oneOf(RESISTS)]: 10 },
        durability: LASTING,
      });
    },
  });

/** The Wind of Corruption, of a weapon's look. */
const windOfCorruption = (key: string, graphic: number): ItemKind =>
  item(key, {
    graphic,
    since: 'hs',
    onCreate(thing) {
      dressArtifact(thing, {
        key,
        cliloc: 1150358,
        graphic,
        hues: [1171],
        properties: { hitLeechStam: 40, swingSpeed: 30, damageIncrease: 50, hitLowerDefend: 40 },
        damageKinds: { chaos: 100 },
        slayer: 'fey',
        durability: LASTING,
      });
    },
  });

const namedArtifact = (key: string, more: Partial<ItemScript> = {}): ItemKind => {
  const found = ARTIFACT.get(key)!;
  return item(key, {
    graphic: found.graphic,
    since: 'sa',
    ...more,
    onCreate(thing) {
      dressArtifact(thing, found);
      if (key !== 'necklace of diligence') thing.set('blessed', true);
      if (key === 'candlewood torch') thing.set('weight', 1);
      more.onCreate?.(thing);
    },
  });
};

const artifacts: ItemKind[] = [
  abyssReaver,
  resonantShield('resonant shield of vengeance', 0x4200), // a gargish wooden shield
  resonantShield('resonant shield of vengeance human', 0x1b72), // a bronze shield
  windOfCorruption('wind of corruption', 0x0901), // a cyclone
  windOfCorruption('wind of corruption human', 0x13b2), // a bow
  namedArtifact('necklace of diligence'),
  namedArtifact('barreraaks ring', {
    onEquip: (thing, by) => sa(by)?.takeShape(thing, by),
    onUnequip: (thing, by) => sa(by)?.loseShape(thing, by),
  }),
  namedArtifact('xenrr fishing pole', {
    onEquip: (thing, by) => sa(by)?.takeShape(thing, by),
    onUnequip: (thing, by) => sa(by)?.loseShape(thing, by),
  }),
  namedArtifact('candlewood torch', {
    alsoGraphics: [0x0a12],
    onUse: (thing, by) => sa(by)?.lightTorch(thing, by),
  }),
];

// ---- bags, backpacks and boxes ------------------------------------------------------------

export const GEMS = [
  'amber',
  'amethyst',
  'citrine',
  'diamond',
  'emerald',
  'ruby',
  'sapphire',
  'star sapphire',
  'tourmaline',
] as const;
export const RARE_GEMS = [
  'blue diamond',
  'dark sapphire',
  'ecru citrine',
  'fire ruby',
  'perfect emerald',
  'turquoise',
  'white pearl',
  'brilliant amber',
] as const;
/** Mondain's Legacy's rare gems and its plants' and trees' gatherings, as a museum bag holds them. */
export const ML_RESOURCES = [
  ...RARE_GEMS,
  'luminescent fungi',
  'bark fragment',
  'switch item',
  'parasitic plant',
] as const;
export const ESSENCES = [
  'essence precision',
  'essence achievement',
  'essence balance',
  'essence control',
  'essence diligence',
  'essence direction',
  'essence feeling',
  'essence order',
  'essence passion',
  'essence persistence',
  'essence singularity',
] as const;

/** Puts so many of a list's things into a container, each one at random, piling those that pile. */
function fillWith(into: Thing, list: readonly string[], count: number): void {
  for (let i = 0; i < count; i++) into.add(oneOf(list), 1);
}

/** A museum bag: its gold, a reward book, gems and rare things. */
const namedMuseumBag = (
  kind: string,
  cliloc: number,
  gold: number,
  gems: readonly [number, number],
  rare: readonly [number, number],
): ItemKind =>
  named(kind, cliloc, 0x0e76, {
    onCreate(bag) {
      bag.add(GOLD, gold);
      bag.add('ter mur reward book', 1);
      fillWith(bag, GEMS, between(...gems));
      fillWith(bag, ML_RESOURCES, between(...rare));
    },
  });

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
const ANY_ARMS = { weapon: 1, ranged: 1, armour: 1, shield: 1, jewel: 1 } as const;

/** A dusty backpack of a tier: gold, a reward book, magic things, gems, and an ingredient of Imbuing. */
const namedBackpack = (kind: string, cliloc: number, level: 1 | 2 | 3): ItemKind =>
  named(kind, cliloc, 0x0e75, {
    hue: 1127,
    onCreate(pack) {
      pack.add(GOLD, level * 2000);
      pack.add('ter mur reward book', 1);
      const magic = pack.engine.service<MagicItems>('magic-items');
      for (let i = level === 3 ? 5 : 3; i > 0; i--)
        magic?.make(
          pack,
          { properties: between(1, 5), intensity: [10, 100], kinds: ANY_ARMS },
          undefined,
          true,
          false,
        );
      fillWith(pack, level === 1 ? GEMS : RARE_GEMS, between(2, 3));
      if (level === 1) pack.add('magical residue', 20);
      else if (level === 2) pack.add('enchanted essence', 10);
      else pack.add('relic fragment', 1);
    },
  });

/**
 * A reward scroll box: a power scroll of Imbuing, and one time in twenty a
 * runic mallet and chisel (game/crafting/runic-tools.ts): dull copper a quarter of those
 * times with 50 uses, shadow iron 15 in a hundred (45), copper 15 (40),
 * bronze 10 (35), gold 10 (30), agapite 10 (25), verite 13 (20) and
 * valorite 2 (15).
 */
const MALLETS: readonly (readonly [metal: string, upTo: number, uses: number])[] = [
  ['dull copper', 0.25, 50],
  ['shadow iron', 0.4, 45],
  ['copper', 0.55, 40],
  ['bronze', 0.65, 35],
  ['golden', 0.75, 30],
  ['agapite', 0.85, 25],
  ['verite', 0.98, 20],
  ['valorite', 1, 15],
];
const namedScrollBox = (kind: string, hue: number, values: readonly number[]): ItemKind =>
  item(kind, {
    name: 'Reward Scroll Box',
    graphic: 0x09aa, // a wooden box
    hue,
    since: 'sa',
    onCreate(box) {
      const scroll = box.add('power scroll', 1);
      scroll?.set('skill', 'Imbuing');
      scroll?.set('value', oneOf(values));
      if (Math.random() < 0.05) {
        const roll = Math.random();
        const [metal, , uses] = MALLETS.find(([, upTo]) => roll <= upTo) ?? MALLETS[0]!;
        box.add(runicMalletKind(metal), 1)?.set('uses', uses);
      }
    },
  });

const containers: ItemKind[] = [
  namedMuseumBag('meager museum bag', 1112993, 3000, [5, 7], [1, 3]),
  namedMuseumBag('dusty museum bag', 1112994, 6000, [7, 9], [3, 5]),
  namedMuseumBag('bulging museum bag', 1112995, 10000, [10, 15], [5, 7]),
  namedBackpack('dusty adventurers backpack', 1113189, 1),
  namedBackpack('dusty explorers backpack', 1113190, 2),
  namedBackpack('dusty hunters backpack', 1113191, 3),
  namedScrollBox('scroll box', 1151, [115]),
  namedScrollBox('scroll box2', 1266, [120]),
  namedScrollBox('scroll box3', 1159, [105, 110]),
  named('essence box', 1113770, 0x09aa, {
    hue: 2306,
    onCreate: (box) => void box.add(oneOf(ESSENCES), 1),
  }),
];

// ---- the reward books -----------------------------------------------------------------

/**
 * Ter Mur's reward books: each title and author. Their words come of the
 * content extractor (decoration.json's books, "TerMurQuestRewardBook:" and the
 * title, laid out on twenty pages); a book is one of those whose words are
 * there, or of any title, its pages blank, where none are.
 */
export const REWARD_BOOKS: readonly (readonly [title: string, author: string])[] = [
  ['Alice In Wonderland', 'Lewis Carroll'],
  ['A Treatise On The Lore Of Gargoyles', 'Norlick the Elder'],
  ["Baldwin's Big Book Of Baking", 'Baldwin'],
  ['Crossbow Marksmanship', 'Iolo Fitzowen'],
  ["Dilzal's Almanac Of Good Advice", 'Dilzal'],
  ["Hubert's Hair Raising Adventure", 'Bill Peet'],
  ['Knights of Legend, Volume I', 'Unknown'],
  ['Kodeks Benmontas', 'Unknown'],
  ['Kodeks Benommani', 'Unknown'],
  ['Kodeks Destermur', 'Unknown'],
  ['Kodeks Kir', 'Unknown'],
  ['Kodeks Rit', 'Naxatilor'],
  ['Kodeks Xen', 'Unknown'],
  ['Logbook Of The Empire', 'Captain Hawkins'],
  ['Of Dreams And Visions', 'Unknown'],
  ['Plans For The Construction Of A Hot Air Balloon', 'Unknown'],
  ['Plant Lore', 'Unknown'],
  ["Snilwit's Big Book Of Boardgame Strategy", 'Snilwit'],
  ['Tangled Tales', 'Unknown'],
  ['The Book of Administration', 'Unknown'],
  ['The Book of Family', 'Unknown'],
  ['The Book of Prosperity', 'Unknown'],
  ['The Book of Ritual', 'Unknown'],
  ['The Book Of Spirituality', 'Unknown'],
  ['The Book of The Underworld', 'Unknown'],
  ['The Caverns of Freitag', 'Unknown'],
  ['The Codex of Infinite Wisdom', 'Unknown'],
  ['The First Age of Darkness', 'Unknown'],
  ['The Lost Book Of Mantras', 'Unknown'],
  ['The Quest of the Avatar', 'Unknown'],
  ['The Second Age of Darkness', 'Unknown'],
  ['The Third Age of Darkness', 'Unknown'],
  ['The Wizard Of Oz', 'Frank L. Baum'],
  ['Warriors Of Destiny', 'Unknown'],
  ['Windwalker', 'Unknown'],
  ['Ye Lost Art Of Ballooning', 'Unknown'],
];
/** A reward book's edition, by how likely it is: its words (1113207 + edition) and colour. */
const EDITIONS: readonly (readonly [chance: number, edition: number, hue: number])[] = [
  [0.01, 0, 1150], // a collector's edition
  [0.03, 2, 1254], // a first edition
  [0.1, 1, 427], // a limited edition
];

interface Books {
  write(
    book: Thing,
    contents: {
      title?: string;
      author?: string;
      writable?: boolean;
      pages?: readonly (readonly string[])[];
    },
  ): void;
}

const rewardBook = item('ter mur reward book', {
  graphic: 0x0ff2,
  since: 'sa',
  onCreate(book) {
    const known = book.engine.decoration().books;
    const worded = REWARD_BOOKS.filter(([title]) => known[`TerMurQuestRewardBook:${title}`]);
    const [title, author] = oneOf(worded.length > 0 ? worded : REWARD_BOOKS);
    const words = known[`TerMurQuestRewardBook:${title}`];
    const roll = Math.random();
    const edition = EDITIONS.find(([chance]) => roll <= chance);
    if (edition) {
      book.set('edition', edition[1]);
      book.setHue(edition[2]);
    } else book.setHue(between(200, 600));
    book.engine.service<Books>('books')?.write(book, {
      title,
      author,
      writable: false,
      ...(words ? { pages: words.pages } : {}),
    });
  },
  tooltip: (book) =>
    typeof book.data['edition'] === 'number'
      ? [{ cliloc: 1113207 + (book.data['edition'] as number) }]
      : [],
});

// ---- the elixirs, treats, essence and gem -------------------------------------------------

/** The elixirs of conversion: what each turns into what (by metal: iron is the plain ingot), and its words and colour. */
export const ELIXIRS: Readonly<
  Record<string, { cliloc: number; hue: number; from: string; to: readonly string[] }>
> = {
  'elixir of gold conversion': { cliloc: 1113007, hue: 2213, from: 'dull copper', to: ['golden'] },
  'elixir of agapite conversion': {
    cliloc: 1113008,
    hue: 2425,
    from: 'shadow iron',
    to: ['agapite'],
  },
  'elixir of verite conversion': { cliloc: 1113009, hue: 2207, from: 'copper', to: ['verite'] },
  'elixir of valorite conversion': { cliloc: 1113010, hue: 2219, from: 'bronze', to: ['valorite'] },
  'elixir of metal conversion': {
    cliloc: 1113011,
    hue: 1159,
    from: 'iron',
    to: ['dull copper', 'shadow iron', 'copper', 'bronze'],
  },
};

/** The treats a pet is fed: how much it gains, for how long, how long before another, and how much harder it strikes. */
export const TREATS: Readonly<
  Record<
    string,
    {
      cliloc: number;
      share: number;
      minutes: number;
      cooldown: number;
      damage: number;
      words: number;
    }
  >
> = {
  'tasty treat': {
    cliloc: 1113003,
    share: 0.05,
    minutes: 20,
    cooldown: 2,
    damage: 0,
    words: 1113214,
  },
  'deliciously tasty treat': {
    cliloc: 1113004,
    share: 0.1,
    minutes: 10,
    cooldown: 60,
    damage: 0,
    words: 1113215,
  },
  'irresistibly tasty treat': {
    cliloc: 1113005,
    share: 0.15,
    minutes: 20,
    cooldown: 120,
    damage: 10,
    words: 1113216,
  },
};
/** The vial of armor essence: a tenth less harm taken for ten minutes, two hours before another. */
export const ARMOR_ESSENCE = { cliloc: 1113018, share: 0.1, minutes: 10, cooldown: 120 } as const;

const petsOnly = (words: number, minutes: number, cooldown: number) => () => [
  { cliloc: 1113213 }, // * For Pets Only *
  { cliloc: words }, // Stats Increased by ~%
  { cliloc: 1113212, args: String(minutes) }, // Duration: ~1_val~ minutes
  { cliloc: 1113218, args: String(cooldown) }, // Cooldown: ~1_val~ minutes
];

/** An elixir of conversion, by its kind in the table. */
const namedElixir = (kind: string): ItemKind => {
  const one = ELIXIRS[kind]!;
  return named(kind, one.cliloc, 0x099b, {
    hue: one.hue,
    onUse: (thing, by) => sa(by)?.convert(thing, by),
  });
};
/** A treat, by its kind in the table. */
const namedTreat = (kind: string): ItemKind => {
  const one = TREATS[kind]!;
  return named(kind, one.cliloc, 0x0978, {
    onUse: (thing, by) => sa(by)?.feed(thing, by),
    tooltip: petsOnly(one.words, one.minutes, one.cooldown),
  });
};

const consumables: ItemKind[] = [
  namedElixir('elixir of gold conversion'),
  namedElixir('elixir of agapite conversion'),
  namedElixir('elixir of verite conversion'),
  namedElixir('elixir of valorite conversion'),
  namedElixir('elixir of metal conversion'),
  namedTreat('tasty treat'),
  namedTreat('deliciously tasty treat'),
  namedTreat('irresistibly tasty treat'),
  named('vial of armor essence', ARMOR_ESSENCE.cliloc, 0x5722, {
    onUse: (thing, by) => sa(by)?.feed(thing, by),
    tooltip: petsOnly(1113219, ARMOR_ESSENCE.minutes, ARMOR_ESSENCE.cooldown),
  }),
  named('infused alchemists gem', 1113006, 0x1ea7, {
    weight: 1,
    onUse: (thing, by) => sa(by)?.useGem(thing, by),
    tooltip: () => [{ cliloc: 1070722, args: 'Alchemy Skill Increaser + 1' }],
  }),
];

// ---- the Underworld's givers' rewards ---------------------------------------------------

const rewards: ItemKind[] = [
  named('exploding tar potion', 1095147, 0x0f06, {
    hue: 1109,
    onUse: (thing, by) => sa(by)?.throwTar(thing, by),
  }),
  named('acid popper', 1095058, 0x2808, {
    hue: 0x3f,
    onUse: (thing, by) => sa(by)?.usePopper(thing, by),
  }),
  named('goblin floor trap kit', 1113293, 0x4140, {
    onUse: (thing, by) => sa(by)?.setTrap(thing, by),
  }),
  named('goblin floor trap', 1113296, 0x4004, {
    onStep: (thing, who) => sa(who)?.stepTrap(thing, who),
  }),
  named('bottle of flints pungnent brew', 1094967, 0x099f, {
    onUse: (thing, by) => sa(by)?.drinkBrew(thing, by),
    onLook: (thing) =>
      Number(thing.data['quantity'] ?? 5) <= 0 ? { cliloc: 1113607 } : { cliloc: 1094967 },
  }),
  named('keg of flints pungnent brew', 1113608, 0x1ad6, {
    alsoGraphics: [0x1ad7],
    weight: 25,
    onUse: (thing, by) => sa(by)?.refillBrew(thing, by),
  }),
];

// ---- what the quests ask for that needs more than a name -----------------------------------

/** The metals Thepem and Zosilem inspect twenty ingots of, and the pile each makes. */
export const INSPECTED_PILES: Readonly<Record<string, string>> = {
  'dull copper': 'pile of inspected dull copper ingots',
  'shadow iron': 'pile of inspected shadow iron ingots',
  copper: 'pile of inspected copper ingots',
  bronze: 'pile of inspected bronze ingots',
  golden: 'pile of inspected gold ingots',
  agapite: 'pile of inspected agapite ingots',
  verite: 'pile of inspected verite ingots',
  valorite: 'pile of inspected valorite ingots',
};
/** The piles' colours, by the metal's (each is named in words: "Pile of Inspected Gold Ingots"). */
const PILE_HUES: Readonly<Record<string, number>> = {
  'pile of inspected dull copper ingots': 2419,
  'pile of inspected shadow iron ingots': 2406,
  'pile of inspected copper ingots': 2413,
  'pile of inspected bronze ingots': 2418,
  'pile of inspected gold ingots': 2213,
  'pile of inspected agapite ingots': 2425,
  'pile of inspected verite ingots': 2207,
  'pile of inspected valorite ingots': 2219,
};
const titled = (kind: string): string =>
  kind.replace(/\b\w/g, (c) => c.toUpperCase()).replace(/ Of /g, ' of ');
/** The kegs Zosilem inspects, by what the keg holds. */
export const INSPECTED_KEGS: Readonly<Record<string, string>> = {
  'total refresh potion': 'inspected keg of total refreshment',
  'greater poison potion': 'inspected keg of greater poison',
};

/** A pile of inspected ingots, by its kind. */
const namedPile = (kind: string): ItemKind =>
  item(kind, { name: titled(kind), graphic: 0x1bea, hue: PILE_HUES[kind]!, since: 'sa' });

const wanted: ItemKind[] = [
  namedPile('pile of inspected dull copper ingots'),
  namedPile('pile of inspected shadow iron ingots'),
  namedPile('pile of inspected copper ingots'),
  namedPile('pile of inspected bronze ingots'),
  namedPile('pile of inspected gold ingots'),
  namedPile('pile of inspected agapite ingots'),
  namedPile('pile of inspected verite ingots'),
  namedPile('pile of inspected valorite ingots'),
  item('inspected keg of total refreshment', {
    name: 'Inspected Keg of Total Refreshment',
    graphic: 0x1940,
    hue: 2418,
    since: 'sa',
  }),
  item('inspected keg of greater poison', {
    name: 'Inspected Keg of Greater Poison',
    graphic: 0x1940,
    hue: 2425,
    since: 'sa',
  }),
  named('floor trap component', 1095001, 0x0c2d, { alsoGraphics: [0x0c2e, 0x0c2f, 0x0c30] }),
];

export default [...artifacts, ...containers, rewardBook, ...consumables, ...rewards, ...wanted];
