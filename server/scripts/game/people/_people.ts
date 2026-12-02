import type { Being, Creature, Thing } from '@uojs/server/scripting';

/**
 * What the people of the world are dressed in, and how they come to look as
 * they do: the clothes and arms put on the human creatures, each by its
 * graphic and the layer it is worn on, the runs of colour their skin, hair
 * and clothes are drawn from, their random hair and beards, and names for men
 * and women.
 *
 * Not a script itself (files that begin with an underscore are not read as
 * scripts): the brigands, savages, escorts and hirelings are made with this.
 */

/** Where on the body a thing is worn, in the client's numbers. */
export const LAYER = {
  oneHanded: 1,
  twoHanded: 2,
  shoes: 3,
  pants: 4,
  shirt: 5,
  helm: 6,
  gloves: 7,
  neck: 10,
  hair: 11,
  waist: 12,
  innerTorso: 13,
  facialHair: 16,
  middleTorso: 17,
  arms: 19,
  cloak: 20,
  backpack: 21,
  outerTorso: 22,
  outerLegs: 24,
  mount: 25,
} as const;

/** Clothes and arms by their graphic, with the layer each is worn on. */
export const WEAR = {
  shirt: [0x1517, LAYER.shirt],
  fancyShirt: [0x1efd, LAYER.shirt],
  doublet: [0x1f7b, LAYER.middleTorso],
  tunic: [0x1fa1, LAYER.middleTorso],
  surcoat: [0x1ffd, LAYER.middleTorso],
  bodySash: [0x1541, LAYER.middleTorso],
  fullApron: [0x153d, LAYER.middleTorso],
  halfApron: [0x153b, LAYER.waist],
  robe: [0x1f03, LAYER.outerTorso],
  fancyDress: [0x1f00, LAYER.outerTorso],
  plainDress: [0x1f01, LAYER.outerTorso],
  cloak: [0x1515, LAYER.cloak],
  longPants: [0x1539, LAYER.pants],
  shortPants: [0x152e, LAYER.pants],
  kilt: [0x1537, LAYER.outerLegs],
  skirt: [0x1516, LAYER.outerLegs],
  sandals: [0x170d, LAYER.shoes],
  shoes: [0x170f, LAYER.shoes],
  boots: [0x170b, LAYER.shoes],
  thighBoots: [0x1711, LAYER.shoes],
  bandana: [0x1540, LAYER.helm],
  skullCap: [0x1544, LAYER.helm],
  featheredHat: [0x171a, LAYER.helm],
  floppyHat: [0x1713, LAYER.helm],
  wideBrimHat: [0x1714, LAYER.helm],
  cap: [0x1715, LAYER.helm],
  strawHat: [0x1717, LAYER.helm],
  tricorneHat: [0x171b, LAYER.helm],
  jesterHat: [0x171c, LAYER.helm],
  wizardsHat: [0x1718, LAYER.helm],
  bearMask: [0x1545, LAYER.helm],
  deerMask: [0x1547, LAYER.helm],
  savageMask: [0x154b, LAYER.helm],
  orcishKinMask: [0x141b, LAYER.helm],
  boneHelm: [0x1451, LAYER.helm],
  boneArms: [0x144e, LAYER.arms],
  boneGloves: [0x1450, LAYER.gloves],
  boneChest: [0x144f, LAYER.innerTorso],
  boneLegs: [0x1452, LAYER.pants],
  leatherGloves: [0x13c6, LAYER.gloves],
  leatherCap: [0x1db9, LAYER.helm],
  leatherChest: [0x13cc, LAYER.innerTorso],
  leatherArms: [0x13cd, LAYER.arms],
  leatherLegs: [0x13cb, LAYER.pants],
  leatherGorget: [0x13c7, LAYER.neck],
  studdedChest: [0x13db, LAYER.innerTorso],
  studdedArms: [0x13dc, LAYER.arms],
  studdedLegs: [0x13da, LAYER.pants],
  studdedGloves: [0x13d5, LAYER.gloves],
  studdedGorget: [0x13d6, LAYER.neck],
  ringmailChest: [0x13ec, LAYER.innerTorso],
  ringmailArms: [0x13ee, LAYER.arms],
  ringmailLegs: [0x13f0, LAYER.pants],
  ringmailGloves: [0x13eb, LAYER.gloves],
  chainChest: [0x13bf, LAYER.innerTorso],
  chainLegs: [0x13be, LAYER.pants],
  chainCoif: [0x13bb, LAYER.helm],
  plateChest: [0x1415, LAYER.innerTorso],
  femalePlateChest: [0x1c04, LAYER.innerTorso],
  plateArms: [0x1410, LAYER.arms],
  plateLegs: [0x1411, LAYER.pants],
  plateGloves: [0x1414, LAYER.gloves],
  plateGorget: [0x1413, LAYER.neck],
  plateHelm: [0x1412, LAYER.helm],
  helmet: [0x140a, LAYER.helm],
  norseHelm: [0x140e, LAYER.helm],
  bascinet: [0x140c, LAYER.helm],
  closeHelm: [0x1408, LAYER.helm],
  necklace: [0x1085, LAYER.neck],
  longsword: [0x0f61, LAYER.oneHanded],
  cutlass: [0x1441, LAYER.oneHanded],
  broadsword: [0x0f5e, LAYER.oneHanded],
  vikingSword: [0x13b9, LAYER.oneHanded],
  katana: [0x13ff, LAYER.oneHanded],
  scimitar: [0x13b6, LAYER.oneHanded],
  axe: [0x0f49, LAYER.twoHanded],
  battleAxe: [0x0f47, LAYER.twoHanded],
  twoHandedAxe: [0x1443, LAYER.twoHanded],
  bronzeShield: [0x1b72, LAYER.twoHanded],
  executionersAxe: [0x0f45, LAYER.twoHanded],
  club: [0x13b4, LAYER.oneHanded],
  mace: [0x0f5c, LAYER.oneHanded],
  warHammer: [0x1439, LAYER.twoHanded],
  dagger: [0x0f52, LAYER.oneHanded],
  kryss: [0x1401, LAYER.oneHanded],
  spear: [0x0f62, LAYER.twoHanded],
  shortSpear: [0x1403, LAYER.twoHanded],
  quarterStaff: [0x0e89, LAYER.twoHanded],
  gnarledStaff: [0x13f8, LAYER.twoHanded],
  bow: [0x13b2, LAYER.twoHanded],
  crossbow: [0x0f50, LAYER.twoHanded],
  lute: [0x0eb3, LAYER.oneHanded],
  metalShield: [0x1b7b, LAYER.twoHanded],
  metalKiteShield: [0x1b74, LAYER.twoHanded],
  heaterShield: [0x1b76, LAYER.twoHanded],
  buckler: [0x1b73, LAYER.twoHanded],
  woodenShield: [0x1b7a, LAYER.twoHanded],
  woodenKiteShield: [0x1b78, LAYER.twoHanded],
  orderShield: [0x1bc4, LAYER.twoHanded],
  chaosShield: [0x1bc3, LAYER.twoHanded],
  halberd: [0x143e, LAYER.twoHanded],
  blackStaff: [0x0df0, LAYER.twoHanded],
  shepherdsCrook: [0x0e81, LAYER.twoHanded],
  smithHammer: [0x13e3, LAYER.oneHanded],
  cleaver: [0x0ec3, LAYER.oneHanded],
  pickaxe: [0x0e86, LAYER.oneHanded],
  fishingPole: [0x0dc0, LAYER.oneHanded],
  goldNecklace: [0x1088, LAYER.neck],
  monkRobe: [0x2687, LAYER.outerTorso],
  leatherSkirt: [0x1c08, LAYER.outerLegs],
  leatherShorts: [0x1c00, LAYER.pants],
  femaleLeatherChest: [0x1c06, LAYER.innerTorso],
  femaleStuddedChest: [0x1c02, LAYER.innerTorso],
  leatherBustier: [0x1c0a, LAYER.innerTorso],
  studdedBustier: [0x1c0c, LAYER.innerTorso],
} as const satisfies Record<string, readonly [graphic: number, layer: number]>;
export type Wear = keyof typeof WEAR;

const rand = (n: number): number => Math.floor(Math.random() * n);
/** One of some things, at random. */
export const oneOf = <T>(from: readonly T[]): T => from[rand(from.length)] as T;
/** A number from one to another, both included. */
export const between = (min: number, max: number): number => min + rand(max - min + 1);

/** The random colours, each by the run of hues it draws from. */
export const hue = {
  /** Skin, as the client draws it: 1002 to 1058 and the bit that keeps it from being lit. */
  skin: (): number => between(1002, 1058) | 0x8000,
  hair: (): number => between(1102, 1149),
  neutral: (): number => between(1801, 1908),
  dyed: (): number => between(2, 1001),
  blue: (): number => between(1301, 1354),
  green: (): number => between(1401, 1454),
  red: (): number => between(1601, 1654),
  yellow: (): number => between(1701, 1754),
  /** Undyed: one of the blues, greens, reds, yellows or neutrals. */
  nondyed: (): number => oneOf([hue.blue, hue.green, hue.red, hue.yellow, hue.neutral])(),
  /** Bright: one of ten colours, or one time in ten one of two others. */
  bright: (): number =>
    Math.random() < 0.1
      ? oneOf([0x62, 0x71])
      : oneOf([0x03, 0x0d, 0x13, 0x1c, 0x21, 0x30, 0x37, 0x3a, 0x44, 0x59]),
};

/** The hair a person may grow, and the beards a man may: the client's graphics. */
export const HAIR = {
  short: 0x203b,
  long: 0x203c,
  ponytail: 0x203d,
  mohawk: 0x2044,
  pageboy: 0x2045,
  buns: 0x2046,
  afro: 0x2047,
  receding: 0x2048,
  pigtails: 0x2049,
  krisna: 0x204a,
} as const;
export const BEARDS = {
  long: 0x203e,
  short: 0x203f,
  goatee: 0x2040,
  mustache: 0x2041,
  mediumShort: 0x204b,
  mediumLong: 0x204c,
  vandyke: 0x204d,
} as const;
/** Which hair a woman may have and a man may, by sex. */
const MEN_HAIR = [
  HAIR.short,
  HAIR.long,
  HAIR.ponytail,
  HAIR.mohawk,
  HAIR.pageboy,
  HAIR.afro,
  HAIR.receding,
  HAIR.pigtails,
  HAIR.krisna,
];
const WOMEN_HAIR = [
  HAIR.short,
  HAIR.long,
  HAIR.ponytail,
  HAIR.mohawk,
  HAIR.pageboy,
  HAIR.buns,
  HAIR.afro,
  HAIR.pigtails,
  HAIR.krisna,
];

export const MEN = [
  'Aldric',
  'Bertram',
  'Cedric',
  'Dunstan',
  'Edmund',
  'Godfrey',
  'Hugh',
  'Jasper',
  'Leofric',
  'Osric',
  'Piers',
  'Roland',
  'Tobias',
  'Wymond',
  'Garrick',
  'Alaric',
] as const;
export const WOMEN = [
  'Adela',
  'Beatrix',
  'Cecily',
  'Edith',
  'Elowen',
  'Gunnora',
  'Isolde',
  'Joan',
  'Mabel',
  'Odette',
  'Rohese',
  'Sibyl',
  'Thea',
  'Ysolt',
  'Gwen',
  'Kenna',
] as const;

/**
 * The names of the evil mages (the evil mage, and whoever else is called as one), as the game draws
 * them: a list cut at its commas, so that "Lord of the Mists" and "the Wizard-Lord" are names of
 * their own. A creature's name holds thirty letters once it is renamed: `named` chooses one that
 * fits before a title.
 */
export const EVIL_MAGE_NAMES = [
  'Ronlyn',
  'Merkul',
  'Zasfus',
  'Zain',
  'Doraghir',
  'Danaghir',
  'Staylin',
  'Kraylin',
  'Limnoch',
  'Kranor',
  'Kraenor',
  'Kranostil',
  'Kranostir',
  'Lilithack',
  'Terus',
  'Thaelin',
  'Thulack',
  'Jiltharis',
  'Garigor',
  'Banothil',
  'Bainothil',
  'Quain',
  'Ilzinias',
  'Mardis the Avenger',
  'Phalil the Unexpected',
  'Lord Adnoc',
  'Leje the Invincible',
  'Master Akris',
  'Sartan',
  'Zejron the Wild',
  'Pitt the Elder',
  'Puzilan the Puzzler',
  'Vantrom',
  'Singhe-Dul',
  'Tyrin Kuhl',
  'Xarot the Black',
  'Kwan Li',
  'Lord of the Mists',
  'Viktor Blackoak',
  'Odilion',
  'Raith',
  'Lord of Rats',
  'Bazerion',
  'the Wizard-Lord',
  'Tybevriat Varn',
  'Keldor the Modoc',
  'Magelord Varsan',
  'Izlay the Ebonheart',
  'Slirith Iceblood',
  'Alcor',
  'Vitar',
  'Feenark',
  'Sang Qui',
  'Lyticant',
  'Aegnor',
  'Aelfric',
  'Ainvar',
  'Arazion',
  'Ardarion',
  'Arkanis',
  'Athrax',
  'Barghest',
  'Baros',
  'Begarin',
  'Beynlore',
  'Burat',
  'Cairne',
  'Carthon',
  'Chamdar',
  'Ciric',
  'Cruzado',
  'Cyphrak',
  "D'Harun",
  'Daelon',
  'Daktar',
  'Darvain',
  'Dracus',
  'Dradar',
  'Draelin',
  'Draenor',
  'Durodund',
  'Eklor',
  'Elrak',
  'Fangorn',
  'Farynthane',
  'Galtor',
  'Gemma',
  'Gragus',
  'Irian',
  'Israfel',
  'Jaden',
  'Jefahn',
  "K'shar",
  'Kalimus',
  'Kallomane',
  'Kanax',
  'Kelnos',
  'Kharn',
  'Khir',
  'Kragon',
  'Kylnath',
  'Larac',
  'Lathis',
  'Lenroc',
  'Lonthorynthoryl',
  'Lorreck',
  'Mattrick',
  'Mazrim',
  'Modrei',
  'Morturus',
  'Muktar',
  'Murdon',
  'Murron',
  'Myndon',
  'Mythran',
  'Mytor',
  'Nabius',
  'Nalynkal',
  'Nazgul',
  'Paorin',
  'Quillan',
  'Rendar',
  'Scythyn',
  'Shilor',
  'Sobran',
  'Soltak',
  'Sorz',
  'Taban',
  'Telzar',
  'Teron',
  'Trethovian',
  'Tyrnar',
  'Ulath',
  'Vandor',
  'Vermithrax',
  'Vlade',
  'Volan',
  'Wydstrin',
  "X'calak",
  'Xaelin',
  'Xandor',
  'Xarthos',
  'Xaxtox',
  'Xenix',
  'Xiltanth',
  'Xylor',
  'Xystil',
  'Yazad',
  'Yllthane',
  'Ylthallynon',
  'Ythoryn',
  'Zalifar',
  'Zathrix',
  'Zunrek',
] as const;
/** The names of the evil mage lords. */
export const EVIL_MAGE_LORD_NAMES = [
  'Xarot the Black Archmage',
  'Kwan Li the Lord of the Mists',
  'Bazerion the Wizard-Lord',
  'Ylthallynon the Insane',
] as const;

/** One of some names that, with a title after it ("the evil mage"), fits in the thirty letters a creature's name holds; any of them if none does. */
export function named(names: readonly string[], title = ''): string {
  const fits = names.filter((name) => (title ? name.length + 1 + title.length : name.length) <= 30);
  return oneOf(fits.length > 0 ? fits : names);
}

/** Whether someone is a woman: by what they are known as, or by a woman's body (a human's 401, an elf's 606, a gargoyle's 667). */
export const isWoman = (who: Being): boolean =>
  who.female || who.body === 401 || who.body === 606 || who.body === 667;

/** Puts something on someone, by what it is: its colour if one is said. */
export function wear(self: Being, what: Wear, colour = 0): Thing {
  const [graphic, layer] = WEAR[what];
  for (const { thing, layer: on } of self.worn()) if (on === layer) thing.remove();
  return self.dress(graphic, layer, { hue: colour });
}

/** Gives someone hair of a style for their sex and a colour; and, for a man half the time if asked, a beard of the same colour. */
export function growHair(
  self: Being,
  options: { beard?: boolean | number; colour?: number } = {},
): number {
  const colour = options.colour ?? hue.hair();
  self.dress(oneOf(self.female ? WOMEN_HAIR : MEN_HAIR), LAYER.hair, { hue: colour });
  const chance = options.beard === true ? 1 : typeof options.beard === 'number' ? options.beard : 0;
  if (!self.female && Math.random() < chance)
    self.dress(oneOf(Object.values(BEARDS)), LAYER.facialHair, { hue: colour });
  return colour;
}

/**
 * Makes one of the world's people what they are on coming into it: a skin
 * of the skin colours (unless told to leave it), a name for a man or a woman
 * before their title ("Edith the brigand"), and their hair.
 */
export function bePerson(
  self: Creature,
  title: string | undefined,
  options: {
    names?: { men: readonly string[]; women: readonly string[] };
    skin?: boolean;
    beard?: boolean | number;
  } = {},
): void {
  if (options.skin !== false) self.setHue(hue.skin());
  growHair(self, { beard: options.beard ?? 0 });
  const names = options.names ?? { men: MEN, women: WOMEN };
  const given = oneOf(self.female ? names.women : names.men);
  self.rename(title ? `${given} ${title}` : given);
}

/**
 * What someone wore goes into their corpse when they die, as a creature's
 * clothes and arms are laid in its body: all but their hair, their pack and
 * what they ride. Called from a creature's onDeath.
 */
export function clothesToCorpse(self: Being, corpse: Thing | undefined): void {
  if (!corpse) return;
  for (const { thing, layer } of self.worn()) {
    if (
      layer === LAYER.hair ||
      layer === LAYER.facialHair ||
      layer === LAYER.backpack ||
      layer > 24 ||
      thing.data['keptOnDeath'] === true
    )
      continue;
    thing.putIn(corpse, { x: between(40, 100), y: between(50, 90) });
  }
}

/** A line of the client's own words said aloud by someone: every player who can see them hears it. */
export function sayCliloc(self: Being, number: number, args?: string): void {
  for (const listener of self.watchers())
    listener.tellCliloc(number, self, args === undefined ? undefined : { args });
}
