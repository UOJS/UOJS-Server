import type { Season } from '../seasonal-events/_data.ts';

/**
 * What Endless Journey's Forsaken Foes (Publish 106, 17 September 2019) is
 * made of, as data: its season, who is Soulbound, how a soul fills an
 * ethereal soulbinder and what the Fellowship pays for it, the Fellowship
 * Shop's rewards, the Mining Cooperative's ethereal sand, and the sea
 * bosses' new drops. The system is index.ts.
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */

/**
 * Its season: from the worldwide release (17 September 2019) to Publish 108
 * (24 March 2020), whose notes close the shop that pays for souls ("The
 * fellowship shop will be closing"): 189 days.
 */
export const FORSAKEN_FOES_SEASON: Season = { from: [9, 17], days: 189 };

/**
 * The creatures Soulbound whenever they stand while the event runs: "All
 * Rising Tide creatures, including Corgul, Scalis, and Charybdis" — the
 * pirate and merchant ships' captains and crews, Osiredon the Scalis
 * Enforcer, Charybdis and Corgul. (A plunder beacon's spawn and gunners and
 * a treasure chest's untameable guardians are made Soulbound as they come:
 * `soulbind`.) By their kinds without spaces.
 */
export const SOULBOUND_KINDS: ReadonlySet<string> = new Set([
  'piratecaptain',
  'orcishcrewmage',
  'orcishcrewbomber',
  'orcishcrewarcher',
  'merchantcaptain',
  'merchantcrew',
  'merchantcrewmage',
  'osiredon',
  'charydbis',
  'corgulthesoulbinder',
]);

/** "Soulbound", in its orange (1159188), on a Soulbound creature's tooltip. */
export const SOULBOUND_LINE = 1159188;

/**
 * How full a soulbinder is, in points of a hundred, and the soul it holds
 * by the notes' "tiers": Grand at least 1% full, Exalted 25%, Legendary 50%,
 * Mythical 90%; less than one point Meager (the client's 1159176), none an
 * empty one (1159177). Each tier is coloured as the reference servers have
 * it. (One of them counts each tier from just over its mark, which puts a
 * binder half full among the Exalted.)
 */
export const SOUL_MOST = 100;
export interface SoulTier {
  readonly from: number;
  readonly cliloc: number;
  readonly hue: number;
}
export const SOUL_TIERS: readonly SoulTier[] = [
  { from: 90, cliloc: 1159172, hue: 1919 }, // Mythical
  { from: 50, cliloc: 1159173, hue: 1922 }, // Legendary
  { from: 25, cliloc: 1159174, hue: 1914 }, // Exalted
  { from: 1, cliloc: 1159175, hue: 1916 }, // Grand
  { from: Number.MIN_VALUE, cliloc: 1159176, hue: 1910 }, // Meager
];
export const EMPTY_SOULBINDER = 1159177;
/** The tier of a soulbinder holding so many points: nothing for an empty one. */
export const tierOf = (points: number): SoulTier | undefined =>
  points > 0 ? SOUL_TIERS.find((tier) => points >= tier.from) : undefined;

/**
 * A soul's size, in points of a binder, by the creature's most hits: a
 * twentieth. The notes say only that "A pirate's soul fills an empty binder
 * completely" while "Sailor souls take many more captures to raise a binder
 * to Mythical": a pirate ship's crewman of 2,000 hits fills one, its captain
 * more than two, a merchant's sailor of 250 to 400 a sixth or so. (The
 * reference servers' sum, a thousandth of the hits, has a pirate fill a
 * fiftieth of one, and one of them gives nothing under a thousand hits.)
 */
export const soulOf = (hitsMax: number): number => Math.max(0, hitsMax) / 20;

/** What the Fellowship pays for a soulbinder: a hundred Fellowship Silver to the point, rounded down. */
export const SILVER_PER_POINT = 100;
export const silverFor = (points: number): number =>
  Math.floor(Math.max(0, Math.min(SOUL_MOST, points)) * SILVER_PER_POINT);

/** A reward of the Fellowship Shop: what it is, its look in the shop, and its price in Fellowship Silver. */
export interface FellowshipReward {
  readonly key: string;
  /** The kind made; a recipe scroll's number, or a title deed's title. */
  readonly kind: string;
  readonly recipe?: number;
  readonly title?: number;
  readonly graphic: number;
  readonly hue: number;
  readonly cliloc: number;
  readonly cost: number;
}

/**
 * The Fellowship Shop, at the uo.com page's prices ("Halloween – Treasures
 * of the Sea"): the Tincture of Silver, 10,000; the Pumpkin Cannon, 50,000;
 * the Pumpkin Rowboat, 250,000; Admiral Jack's Pumpkin Spice Ale, 50,000;
 * the Jack o' Lantern Helm, 150,000; the Exploding Jack o' Lantern, 40,000;
 * the title deeds of Ensign, Commander and Captain, 20,000, 40,000 and
 * 80,000; and the recipe scrolls of the Mage's Hood of Scholarly Insight and
 * the Cowl of the Mace & Shield, 150,000 each, of the Elegant Collar of
 * Fortune, 200,000, and of the three Crimson belts, 75,000 each.
 */
export const FELLOWSHIP_REWARDS: readonly FellowshipReward[] = [
  {
    key: 'tincture',
    kind: 'soulbound tincture of silver',
    graphic: 0x183b,
    hue: 1900,
    cliloc: 1155619,
    cost: 10000,
  },
  {
    key: 'pumpkin cannon',
    kind: 'pumpkin cannon deed',
    graphic: 0x14f2,
    hue: 1922,
    cliloc: 1159232,
    cost: 50000,
  },
  {
    key: 'pumpkin rowboat',
    kind: 'pumpkin rowboat deed',
    graphic: 0x14f2,
    hue: 0,
    cliloc: 1159233,
    cost: 250000,
  },
  {
    key: 'jack o lantern helm',
    kind: 'jack o lantern helm',
    graphic: 0xa3ea,
    hue: 0,
    cliloc: 1125986,
    cost: 150000,
  },
  {
    key: 'pumpkin spice ale',
    kind: 'admiral jacks pumpkin spice ale',
    graphic: 0xa40b,
    hue: 1922,
    cliloc: 1159230,
    cost: 50000,
  },
  {
    key: 'exploding jack o lantern',
    kind: 'exploding jack o lantern',
    graphic: 0xa407,
    hue: 1175,
    cliloc: 1159220,
    cost: 40000,
  },
  {
    key: 'captain',
    kind: 'forsaken foes title deed',
    title: 1159216,
    graphic: 0x14ef,
    hue: 0,
    cliloc: 1159216,
    cost: 80000,
  },
  {
    key: 'commander',
    kind: 'forsaken foes title deed',
    title: 1159215,
    graphic: 0x14ef,
    hue: 0,
    cliloc: 1159215,
    cost: 40000,
  },
  {
    key: 'ensign',
    kind: 'forsaken foes title deed',
    title: 1159214,
    graphic: 0x14ef,
    hue: 0,
    cliloc: 1159214,
    cost: 20000,
  },
  {
    key: 'cowl of the mace and shield recipe',
    kind: 'recipe scroll',
    recipe: 1110,
    graphic: 0x2831,
    hue: 0,
    cliloc: 1159228,
    cost: 150000,
  },
  {
    key: 'mages hood of scholarly insight recipe',
    kind: 'recipe scroll',
    recipe: 1111,
    graphic: 0x2831,
    hue: 0,
    cliloc: 1159229,
    cost: 150000,
  },
  {
    key: 'elegant collar of fortune recipe',
    kind: 'recipe scroll',
    recipe: 1107,
    graphic: 0x2831,
    hue: 0,
    cliloc: 1159225,
    cost: 200000,
  },
  {
    key: 'crimson dagger belt recipe',
    kind: 'recipe scroll',
    recipe: 1106,
    graphic: 0x2831,
    hue: 0,
    cliloc: 1159213,
    cost: 75000,
  },
  {
    key: 'crimson sword belt recipe',
    kind: 'recipe scroll',
    recipe: 1105,
    graphic: 0x2831,
    hue: 0,
    cliloc: 1159212,
    cost: 75000,
  },
  {
    key: 'crimson mace belt recipe',
    kind: 'recipe scroll',
    recipe: 1104,
    graphic: 0x2831,
    hue: 0,
    cliloc: 1159211,
    cost: 75000,
  },
];

/** The Tincture of Silver's hour (1155616: "The effects will fade in one hour"), in milliseconds. */
export const TINCTURE_MS = 3_600_000;
/** What it adds to a blow or a spell at a Soulbound creature: "200% Damage Increase towards" them (1155621), as a slayer does. */
export const TINCTURE_BONUS = 200;

/**
 * The Mining Cooperative at the Golden Pickaxe in Minoc: ethereal sand by
 * the commodity deed of five hundred at 112 gold each, to five thousand to
 * an account ("limited by account") until a new shipment, which comes
 * whenever Corgul is defeated ("The vendor restocks whenever Corgul is
 * defeated"; the reference servers never restock).
 */
export const SAND_PRICE = 112;
export const SAND_DEED = 500;
export const SAND_PER_ACCOUNT = 5000;

/** Corgul's ethereal sand, "Large quantities upon his death": fifty piles of 100 to 500 about where he fell, as the reference servers shower it. */
export const SAND_PILES = 50;
export const SAND_PILE: readonly [number, number] = [100, 500];

/**
 * The sea bosses' new drops ("NEW EQUIPMENT and REWARDS can be found on
 * SCALIS, CORGUL, and CHARYBDIS"), one time in ten: Scalis (Osiredon) the
 * generic mace belt's or assassin's cowl's recipe, Corgul the sword belt's or
 * mage's hood's, Charybdis the dagger belt's or elegant collar's, or the
 * Hungry Coconut Crab Statuette, the Captain's Hearty Rum or Leurocian's
 * Mempo of Fortune.
 */
export const BOSS_DROP_CHANCE = 0.1;
export const BOSS_DROPS: Readonly<Record<string, readonly (number | string)[]>> = {
  osiredon: [1100, 1108],
  corgulthesoulbinder: [1101, 1109],
  charydbis: [
    1102,
    1103,
    'hungry coconut crab statuette',
    'leurocians mempo of fortune',
    'captains hearty rum',
  ],
};

/**
 * Where the Fellowship stands, on Trammel and Felucca alike: its Adept at
 * the Fellowship Hall in East Britain, as the reference servers place him,
 * and the Ethereal Soulcleanser, "a chest for cleansing by the Adepts",
 * beside him (they put it on the floor of the hall's dressing the notes'
 * Publish 108 took away).
 */
export const ADEPT_SPOT = { x: 1711, y: 1570, z: 44 } as const;
export const CLEANSER_SPOT = { x: 1712, y: 1570, z: 44 } as const;
/** The Mining Cooperative's merchant, at the Golden Pickaxe in Minoc. */
export const COOPERATIVE_SPOT = { x: 2497, y: 432, z: 15 } as const;
