/**
 * Names for the plain things of the game.
 *
 * To the client an item is a graphic number. People who run a shard should
 * not have to write 0x0f52 when they mean a dagger, so the things the server
 * itself deals in are named here, once, and everything that lists items (a
 * vendor's stock, a creature's loot, a script giving something) can say the
 * name. A scripted kind of the same name comes first (see scripting/); this
 * is what a name means when no script says otherwise.
 *
 * It is not every item in the game: the client's data has tens of thousands
 * of graphics, many unnamed and many sharing a name. It is the ones that mean
 * something on this server, and it grows as the server learns about more.
 */

/** The sixty-four spells in the order of the book, as scrolls are named for them. */
const SPELL_NAMES: readonly string[] = [
  'clumsy',
  'create food',
  'feeblemind',
  'heal',
  'magic arrow',
  'night sight',
  'reactive armor',
  'weaken',
  'agility',
  'cunning',
  'cure',
  'harm',
  'magic trap',
  'magic untrap',
  'protection',
  'strength',
  'bless',
  'fireball',
  'magic lock',
  'poison',
  'telekinesis',
  'teleport',
  'unlock',
  'wall of stone',
  'arch cure',
  'arch protection',
  'curse',
  'fire field',
  'greater heal',
  'lightning',
  'mana drain',
  'recall',
  'blade spirits',
  'dispel field',
  'incognito',
  'magic reflection',
  'mind blast',
  'paralyze',
  'poison field',
  'summon creature',
  'dispel',
  'energy bolt',
  'explosion',
  'invisibility',
  'mark',
  'mass curse',
  'paralyze field',
  'reveal',
  'chain lightning',
  'energy field',
  'flamestrike',
  'gate travel',
  'mana vampire',
  'mass dispel',
  'meteor swarm',
  'polymorph',
  'earthquake',
  'energy vortex',
  'resurrection',
  'air elemental',
  'summon daemon',
  'earth elemental',
  'fire elemental',
  'water elemental',
];

/** The graphic of the scroll for a spell, by its number from 1. The seventh comes first in the client's art; the rest follow in order. */
const scrollGraphic = (spell: number): number =>
  spell === 7 ? 0x1f2d : spell <= 6 ? 0x1f2e + spell - 1 : 0x1f2d + spell - 1;

const NAMED: Readonly<Record<string, number>> = {
  // Money and gems.
  gold: 0x0eed,
  amber: 0x0f25,
  amethyst: 0x0f16,
  citrine: 0x0f15,
  diamond: 0x0f26,
  emerald: 0x0f10,
  ruby: 0x0f13,
  sapphire: 0x0f11,
  'star sapphire': 0x0f0f,
  tourmaline: 0x0f18,
  // Things to carry things in.
  backpack: 0x0e75,
  pouch: 0x0e79,
  bag: 0x0e76,
  'wooden box': 0x0e7d,
  // A traveller's needs.
  candle: 0x0a28,
  torch: 0x0f6b,
  lantern: 0x0a25,
  bedroll: 0x0a59,
  kindling: 0x0de1,
  'empty bottle': 0x0f0e,
  bandage: 0x0e21,
  // Food.
  'loaf of bread': 0x103b,
  'leg of lamb': 0x160a,
  'chicken leg': 0x1608,
  apple: 0x09d0,
  pear: 0x0994,
  'french bread': 0x098c,
  cake: 0x09e9,
  muffins: 0x09ea,
  cookies: 0x160b,
  'cheese wheel': 0x097e,
  'cooked bird': 0x09b7,
  'roast pig': 0x09bb,
  bacon: 0x0979,
  ham: 0x09c9,
  sausage: 0x09c0,
  peach: 0x09d2,
  grapes: 0x09d1,
  lemon: 0x1728,
  lime: 0x172a,
  pumpkin: 0x0c6a,
  cabbage: 0x0c7b,
  carrot: 0x0c78,
  onion: 0x0c6d,
  lettuce: 0x0c70,
  squash: 0x0c72,
  watermelon: 0x0c5c,
  cantaloupe: 0x0c79,
  'honeydew melon': 0x0c74,
  'green gourd': 0x0c66,
  'yellow gourd': 0x0c64,
  'sheaf of hay': 0x0f36,
  eggs: 0x09b5,
  'jar of honey': 0x09ec,
  'wheat sheaf': 0x1ebd,
  // What a cook cooks, and a cook's tools.
  'raw ribs': 0x09f1,
  'raw bird': 0x09b9,
  'raw chicken leg': 0x1607,
  'raw leg of lamb': 0x1609,
  'raw fish steak': 0x097a,
  'open sack of flour': 0x103a,
  'empty pitcher': 0x0ff6,
  skillet: 0x097f,
  'rolling pin': 0x1043,
  'flour sifter': 0x103e,
  'butcher knife': 0x13f6,
  cleaver: 0x0ec3,
  'skinning knife': 0x0ec4,
  // Reagents.
  'black pearl': 0x0f7a,
  bloodmoss: 0x0f7b,
  garlic: 0x0f84,
  ginseng: 0x0f85,
  'mandrake root': 0x0f86,
  nightshade: 0x0f88,
  "spiders' silk": 0x0f8d,
  'sulfurous ash': 0x0f8c,
  // A necromancer's reagents, from Age of Shadows on.
  'bat wing': 0x0f78,
  'daemon blood': 0x0f7d,
  'pig iron': 0x0f8a,
  'nox crystal': 0x0f8e,
  'grave dust': 0x0f8f,
  // Potions (each a kind of its own: game/items/potions-items.ts).
  'refresh potion': 0x0f0b,
  'total refresh potion': 0x0f0b,
  'agility potion': 0x0f08,
  'greater agility potion': 0x0f08,
  'night sight potion': 0x0f06,
  'lesser heal potion': 0x0f0c,
  'heal potion': 0x0f0c,
  'greater heal potion': 0x0f0c,
  'strength potion': 0x0f09,
  'greater strength potion': 0x0f09,
  'lesser poison potion': 0x0f0a,
  'poison potion': 0x0f0a,
  'greater poison potion': 0x0f0a,
  'deadly poison potion': 0x0f0a,
  'lesser cure potion': 0x0f07,
  'cure potion': 0x0f07,
  'greater cure potion': 0x0f07,
  'lesser explosion potion': 0x0f0d,
  'explosion potion': 0x0f0d,
  'greater explosion potion': 0x0f0d,
  // A mage's things.
  spellbook: 0x0efa,
  'blank scroll': 0x0e34,
  'recall rune': 0x1f14,
  'necromancer spellbook': 0x2253,
  'book of chivalry': 0x2252,
  'book of bushido': 0x238c,
  'book of ninjitsu': 0x23a0,
  // A craftsman's tools, and what is dug, cut and made into things.
  tongs: 0x0fbb,
  "smith's hammer": 0x13e3,
  "fletcher's tools": 0x1022,
  saw: 0x1034,
  'sewing kit': 0x0f9d,
  "tinker's tools": 0x1eb8,
  "scribe's pen": 0x0fbf,
  'mortar and pestle': 0x0e9b,
  'heating stand': 0x1849,
  pickaxe: 0x0e86,
  shovel: 0x0f39,
  hatchet: 0x0f43,
  anvil: 0x0faf,
  forge: 0x0fb1,
  'iron ingot': 0x1bf2,
  'iron ore': 0x19b9,
  log: 0x1bdd,
  board: 0x1bd7,
  feather: 0x1bd1,
  shaft: 0x1bd4,
  'cut cloth': 0x1766,
  'cut leather': 0x1081,
  // Weapons.
  dagger: 0x0f52,
  club: 0x13b4,
  mace: 0x0f5c,
  maul: 0x143b,
  'war hammer': 0x1439,
  'war mace': 0x1407,
  'quarter staff': 0x0e89,
  'short spear': 0x1403,
  spear: 0x0f62,
  'war fork': 0x1405,
  kryss: 0x1401,
  cutlass: 0x1441,
  katana: 0x13ff,
  broadsword: 0x0f5e,
  longsword: 0x0f61,
  'viking sword': 0x13b9,
  scimitar: 0x13b6,
  'battle axe': 0x0f47,
  axe: 0x0f49,
  halberd: 0x143e,
  bow: 0x13b2,
  crossbow: 0x0f50,
  'heavy crossbow': 0x13fd,
  arrow: 0x0f3f,
  'crossbow bolt': 0x1bfb,
  // Shields.
  buckler: 0x1b73,
  'wooden shield': 0x1b7a,
  'bronze shield': 0x1b72,
  'wooden kite shield': 0x1b78,
  'metal shield': 0x1b7b,
  'metal kite shield': 0x1b74,
  'heater shield': 0x1b76,
};

/** An arcanist's sixteen spells, from Mondain's Legacy on, in the order of their book: their scrolls run from 0x2D51. */
const ARCANIST_SPELLS = [
  'arcane circle',
  'gift of renewal',
  'immolating weapon',
  'attune weapon',
  'thunderstorm',
  "nature's fury",
  'summon fey',
  'summon fiend',
  'reaper form',
  'wildfire',
  'essence of wind',
  'dryad allure',
  'ethereal voyage',
  'word of death',
  'gift of life',
  'arcane empowerment',
] as const;

/** A mystic's sixteen spells, from Stygian Abyss on, in the order of their book: their scrolls run from 0x2D9E. */
const MYSTIC_SPELLS = [
  'nether bolt',
  'healing stone',
  'purge magic',
  'enchant',
  'sleep',
  'eagle strike',
  'animated weapon',
  'stone form',
  'spell trigger',
  'mass sleep',
  'cleansing winds',
  'bombard',
  'spell plague',
  'hail storm',
  'nether cyclone',
  'rising colossus',
] as const;

const ITEM_NAMES: ReadonlyMap<string, number> = new Map([
  ...Object.entries(NAMED),
  ...SPELL_NAMES.map((name, i): [string, number] => [`${name} scroll`, scrollGraphic(i + 1)]),
  ...ARCANIST_SPELLS.map((name, i): [string, number] => [`${name} scroll`, 0x2d51 + i]),
  ...MYSTIC_SPELLS.map((name, i): [string, number] => [`${name} scroll`, 0x2d9e + i]),
]);

/** How a name is written is forgiven: capitals, and spaces at either end. */
const plain = (name: string): string => name.trim().toLowerCase();

/** The graphic of a plain item by its name, or undefined if the server knows nothing by that name. */
export function graphicNamed(name: string): number | undefined {
  return ITEM_NAMES.get(plain(name));
}

/** Every name the server knows a plain item by, for lists and for saying what was meant when a name is wrong. */
export function itemNames(): string[] {
  return [...ITEM_NAMES.keys()];
}

/** The name the server knows a graphic by, if it has one: the first, where several names share a graphic. */
export function nameOfGraphic(graphic: number): string | undefined {
  for (const [name, known] of ITEM_NAMES) if (known === graphic) return name;
  return undefined;
}

/**
 * Graphics the client has no words for (its own number for the graphic is blank), by the number of
 * the words the game shows for them: Time of Legends' blood of the Dark Father.
 */
const UNNAMED_GRAPHICS: Readonly<Record<number, number>> = {
  0x9d7f: 1157343, // Blood of the Dark Father
};

/** The client's number for the words that name an item of a graphic. */
export function clientLabel(graphic: number): number {
  return UNNAMED_GRAPHICS[graphic] ?? (graphic < 0x4000 ? 1020000 : 1078872) + graphic;
}
