import { system, type Being, type EraKey, type Spot, type Thing } from '@uojs/server/scripting';
import type { Addons } from '../../housing/addons.ts';
import type { Houses } from '../../housing/houses.ts';
import type { EndlessAccounts } from '../../social/endless-accounts.ts';
import { Sheet, facingSheet, previews, sample, windowKind } from '../../_ui/index.ts';

/**
 * Veterans' rewards.
 *
 * An account earns a reward for each full stretch of its age, a month by default
 * (a setting): its level is how many it is old,
 * and it may choose two more rewards than its level, or from the sixth level on
 * nine and two more for each level after. Whoever enters the game on an account
 * with rewards still to choose is asked (1006046); "Ok" opens the list of what may
 * be had, by kind: monster statuettes, cloaks and robes, ethereal steeds, special
 * dye tubs and house add-ons. A reward is had once its year has come for the
 * account (the first year's after one stretch, the second's after two), and
 * chosen, confirmed and put in the pack of the character who chose it. The
 * count chosen is the account's. Cancelled, the question comes again at the
 * next entering.
 *
 * The rewards are each era's lists, each reward from the publish that brought
 * it (REWARDS says which):
 * - from the program's start (here from Lord Blackthorn's Revenge, as the
 *   first ethereal mounts are) the first three years'; from Age of Shadows the
 *   fourth's and fifth's, with the contest mini house of the first year;
 * - from Mondain's Legacy the sixth to the ninth years' and the red soulstone
 *   (Publish 42: the character statue makers, the decorative cannon, the weapon
 *   engraving tool, the rideable polar bear), the tenth year's and the plain
 *   dress of every year's colours (Publish 55, with the commodity deed box,
 *   the minotaur statue, the potted cactus, the bloody pentagram, the brazier,
 *   the tree stumps and the wall banners), and the Church at Night mini house;
 * - from Stygian Abyss the eleventh and twelfth years' (Publish 61), the crystal
 *   portal and the gargoyles' robes of every year's colours (Publish 66);
 * - from High Seas the thirteenth (Publish 69) and fifteenth (Publish 79)
 *   years', with the corrupted crystal portal, the metallic dye tubs, the rugs,
 *   the armoured boura, the greater bracelet of binding, the sheep statue and
 *   seed box (Publish 73), Davies' Locker, the garden shed, the Virtuebane,
 *   Navrey and Exodus statuettes (Publish 79), the lighthouse, the gadgetry
 *   table and the ethereal tiger (Publish 85), and the flesh renderer, crystal
 *   elemental, Dark Father and platinum dragon statuettes, the sewing machine,
 *   smithing press and ancient hellhound (Publish 88);
 * - from Time of Legends the auction safe (as three deeds), the dragon turtle,
 *   the spinning lathe and fletching station (Publish 91), the T-Rex,
 *   Zipactriotl and Myrmidex queen, the BBQ smoker, alchemy station and
 *   tarantula (Publish 95), and the four Primeval statuettes, the writing desk,
 *   the koi pond and the twentieth year's serpentine dragon (Publish 98.2);
 * - from Endless Journey the Krampus, Khal Ankur and Krampus minion
 *   statuettes, the embroidery tool, the repair bench, the tinker bench and
 *   the water wheel (Publish 104), the pig, goat and ice fiend statuettes,
 *   the enchanted granite cart, the glass kiln, the enchanted sculpting tool
 *   and the war boar (Publish 108), and the mummy, snow elemental, yew tree
 *   and Black Gate statuettes, the spellbook and runebook straps and the
 *   Gargish Totem of Essence (Publish 110).
 * The fourteenth year had only a shard transfer, which is no thing in the
 * game.
 *
 * A reward knows its year: before High Seas one of a later year than the first
 * is not to be used (nor a cloak worn) on an account not yet old enough for it
 * (1008126, with the months to wait); Publish 83 (12 September 2013) "Removed
 * account age limit to use vet reward items". Dye tubs and statuettes may be
 * used by anyone, and staff use anything. A soulstone or lighthouse is of the
 * account that chose it.
 *
 * From Mondain's Legacy (Publish 43, 26 October 2006, "6th Month Reward: +5
 * stat cap bump for all characters on accounts that are 6 months or older"):
 * a character on an account half a stretch old is offered it as it enters
 * (1076664), once; Ok raises its stat cap by five (1062312). A setting turns it.
 *
 * The veterans' titles (Publish 83: "New Titles: Veteran"), from High Seas: a
 * character of an account two stretches old has Explorer of Darkness among its
 * reward titles (the titles menu's Rewards), and one more each two to the
 * eighteenth's Ascendant of the Guardian; from Time of Legends the twentieth's
 * Wanderer of the Lost Odyssey (Publish 98.1), and from Endless Journey the
 * twenty-second's Pioneer of the Second Age (Publish 110). Given as it enters.
 *
 * Long-standing accounts may also hold more skill: on entering, a character may
 * hold 700 points and five more for each of the account's levels, up to 720
 * (a setting, and its bonus and levels too). From High Seas' Publish 82 (24
 * June 2013) 720 is every character's, new or old, and the veterans' skill
 * is no more: whoever enters may hold 720, whatever their account's age.
 *
 * The house decorations among the rewards: a banner, a flaming head, a
 * decorative shield, a hanging skeleton and a stone ankh. The deed is used from the pack: the banner,
 * shield and skeleton ask which look; the banner, head and skeleton must be used
 * inside a house one owns. Aimed at a spot in one's own house with a wall to the
 * north or west of it, the banner, shield and skeleton hang facing away from
 * that wall (asked which way, where there are both), and the head is set in
 * that wall, or in the corner. The stone ankh asks whether to face south or east
 * and stands as any add-on does (game/housing/addons.ts). Each is then an add-on of the house:
 * used from close by by the owner (the ankh by whoever placed it, too) it asks
 * whether to be re-deeded, and its deed goes back in the pack; chopped, the ankh
 * will not have the axe (500489) and the others ask the same. When the house
 * comes down each is left as its deed. A flaming head breathes fire, harmless,
 * as anyone but staff comes within two paces, as a harmless stone face does.
 * The mini house is an add-on as any other (game/housing/addons.ts).
 *
 * From Endless Journey an Endless Journey account "Cannot claim rewards in
 * game or gain new rewards" (Publish 99; game/social/endless-accounts.ts): it
 * is offered no reward, no stat reward and no new title, and its choosing is
 * refused (1071537); what it has kept.
 *
 * Offered as "veteran-rewards".
 */

/** A reward's kind. */
type Category = 'statues' | 'cloaks' | 'steeds' | 'tubs' | 'addons' | 'misc';
const CATEGORIES: readonly [Category, number][] = [
  ['statues', 1049750],
  ['cloaks', 1049752],
  ['steeds', 1049751],
  ['tubs', 1049753],
  ['addons', 1049754],
  ['misc', 1078596], // Miscellaneous: from Mondain's Legacy, the red soulstone and the weapon engraving tool
];
/**
 * From Endless Journey (Publish 108, whose pig, goat and yew tree are no monsters) the first two
 * kinds are called Statuettes and Equippables.
 */
const CATEGORY_NAMES_EJ: Partial<Record<Category, number>> = {
  statues: 1159427, // Statuettes
  cloaks: 1159428, // Equippables
};

/** One reward: its year, its kind, its name by number, and what is made. A cloak or robe has its colour and its own name. */
export interface Reward {
  readonly year: number;
  readonly category: Category;
  readonly cliloc: number;
  readonly what: string;
  readonly since: EraKey;
  /** The publish that brought it, where one is known and it came after the program's first years. */
  readonly publish?: string;
  readonly hue?: number;
  readonly label?: number;
  /** How many are given: the auction safe's three deeds. */
  readonly count?: number;
}

const Bronze = 0x972,
  Copper = 0x96d,
  Golden = 0x8a5,
  Agapite = 0x979,
  Verite = 0x89f,
  Valorite = 0x8ab;
const IceGreen = 0x47f,
  IceBlue = 0x482,
  DarkGray = 0x497,
  Fire = 0x489,
  IceWhite = 0x47e,
  JetBlack = 0x001;
const Pink = 0x490,
  Crimson = 0x485,
  GreenForest = 0x4a9,
  RoyalBlue = 0x538;

interface More {
  hue?: number;
  label?: number;
  since?: EraKey;
  publish?: string;
  count?: number;
}
const r = (
  year: number,
  category: Category,
  cliloc: number,
  what: string,
  more: More = {},
): Reward => ({
  year,
  category,
  cliloc,
  what,
  since: more.since ?? (year >= 4 ? 'aos' : 'lbr'),
  ...(more.publish !== undefined ? { publish: more.publish } : {}),
  ...(more.hue !== undefined ? { hue: more.hue, label: more.label! } : {}),
  ...(more.count !== undefined ? { count: more.count } : {}),
});
/**
 * A year's clothes of one colour: its cloak and robe, with the plain dress from
 * Mondain's Legacy (Publish 55) and the gargoyles' fancy robe and robe from
 * Stygian Abyss (Publish 66's entitlement check), each with its name by number.
 */
const clothes = (
  year: number,
  hue: number,
  cloak: readonly [number, number],
  robe: readonly [number, number],
  dress: number,
  gargish: readonly [number, number],
  more: More = {},
): Reward[] => [
  r(year, 'cloaks', cloak[0], 'reward cloak', { ...more, hue, label: cloak[1] }),
  r(year, 'cloaks', robe[0], 'reward robe', { ...more, hue, label: robe[1] }),
  r(year, 'cloaks', dress, 'reward dress', {
    since: more.since ?? 'ml',
    publish: more.publish ?? 'Publish 55',
    hue,
    label: dress,
  }),
  r(year, 'cloaks', gargish[0], 'reward gargish fancy robe', {
    since: 'sa',
    publish: more.since === 'sa' ? more.publish! : 'Publish 66',
    hue,
    label: gargish[0],
  }),
  r(year, 'cloaks', gargish[1], 'reward gargish robe', {
    since: 'sa',
    publish: more.since === 'sa' ? more.publish! : 'Publish 66',
    hue,
    label: gargish[1],
  }),
];
const statue = (year: number, cliloc: number, name: string, more: More = {}): Reward =>
  r(year, 'statues', cliloc, `${name} statuette`, more);
const ML = (publish: string): More => ({ since: 'ml', publish });
const SA = (publish: string): More => ({ since: 'sa', publish });
const HS = (publish: string): More => ({ since: 'hs', publish });
const TOL = (publish: string): More => ({ since: 'tol', publish });
const EJ = (publish: string): More => ({ since: 'ej', publish });

export const REWARDS: readonly Reward[] = [
  // ---- the first year ----
  r(1, 'tubs', 1006008, 'black dye tub'),
  r(1, 'tubs', 1006013, 'furniture dye tub'),
  r(1, 'tubs', 1006047, 'special dye tub'),
  ...clothes(1, Bronze, [1006009, 1041286], [1006010, 1041287], 1080366, [1113874, 1113875]),
  ...clothes(1, Copper, [1006011, 1041288], [1006012, 1041289], 1080367, [1113876, 1113877]),
  ...(
    [
      'crocodile',
      'daemon',
      'dragon',
      'earth elemental',
      'ettin',
      'gargoyle',
      'gorilla',
      'lich',
      'lizardman',
      'ogre',
      'orc',
      'ratman',
      'skeleton',
      'troll',
    ] as const
  ).map((name, i) => statue(1, 1006024 + i, name)),
  statue(1, 1155746, 'flesh renderer', HS('Publish 88')),
  statue(1, 1156367, 'dragon turtle', TOL('Publish 91')),
  statue(1, 1158875, 'krampus', EJ('Publish 104')),
  statue(1, 1159417, 'pig', EJ('Publish 108')),
  r(1, 'steeds', 1006019, 'ethereal horse'),
  r(1, 'addons', 1062692, 'contest mini house deed', { since: 'aos' }),
  // No publish names the second mini house; its words (1072216) are Mondain's Legacy's.
  r(1, 'addons', 1072216, 'church at night mini house deed', { since: 'ml' }),
  // Publish 91: "When claimed, players receive three deeds to an auction safe" (game/housing/auction-safe.ts).
  r(1, 'addons', 1156371, 'auction safe deed', { ...TOL('Publish 91'), count: 3 }),
  r(1, 'misc', 1076155, 'red soulstone', ML('Publish 42')),
  r(1, 'misc', 1080523, 'commodity deed box', ML('Publish 55')),
  // There already by Publish 62 (23 October 2009), whose notes let Siege's murderers use it.
  r(1, 'misc', 1113945, 'crystal portal', SA('Publish 62')),
  r(1, 'misc', 1150074, 'corrupted crystal portal', HS('Publish 69')),
  r(1, 'misc', 1151769, 'greater bracelet of binding', HS('Publish 73')),
  // No publish names Coral the Owl; her art is of Time of Legends' range.
  r(1, 'misc', 1123603, 'coral the owl', { since: 'tol' }),
  // ---- the second ----
  r(2, 'tubs', 1006052, 'leather dye tub'),
  ...clothes(2, Agapite, [1006014, 1041290], [1006015, 1041291], 1080369, [1113878, 1113879]),
  ...clothes(2, Golden, [1006016, 1041292], [1006017, 1041293], 1080368, [1113880, 1113881]),
  statue(2, 1155747, 'crystal elemental', HS('Publish 88')),
  statue(2, 1157078, 't-rex', TOL('Publish 95')),
  statue(2, 1158877, 'khal ankur', EJ('Publish 104')),
  statue(2, 1159418, 'goat', EJ('Publish 108')),
  statue(2, 1159553, 'mummy', EJ('Publish 110')),
  statue(2, 1159555, 'snow elemental', EJ('Publish 110')),
  r(2, 'addons', 1006048, 'banner deed'),
  r(2, 'addons', 1006049, 'flaming head deed'),
  r(2, 'addons', 1080409, 'minotaur statue deed', ML('Publish 55')),
  // ---- the third ----
  ...clothes(3, Verite, [1006020, 1041294], [1006021, 1041295], 1080370, [1113882, 1113883]),
  ...clothes(3, Valorite, [1006022, 1041296], [1006023, 1041297], 1080371, [1113884, 1113885]),
  statue(3, 1006038, 'cow'),
  statue(3, 1006039, 'zombie'),
  statue(3, 1006040, 'llama'),
  statue(3, 1155748, 'dark father', HS('Publish 88')),
  statue(3, 1157079, 'zipactriotl', TOL('Publish 95')),
  statue(3, 1158876, 'krampus minion', EJ('Publish 104')),
  statue(3, 1159419, 'ice fiend', EJ('Publish 108')),
  r(3, 'steeds', 1006051, 'ethereal llama'),
  r(3, 'steeds', 1006050, 'ethereal ostard'),
  r(3, 'addons', 1080407, 'potted cactus deed', ML('Publish 55')),
  r(3, 'misc', 1159677, 'spellbook strap', EJ('Publish 110')),
  r(3, 'misc', 1159676, 'runebook strap', EJ('Publish 110')),
  // ---- the fourth, from Age of Shadows ----
  r(4, 'tubs', 1049740, 'runebook dye tub'),
  ...clothes(4, DarkGray, [1049725, 1049757], [1049726, 1049756], 1080374, [1113886, 1113887]),
  ...clothes(4, IceGreen, [1049727, 1049759], [1049728, 1049758], 1080372, [1113888, 1113889]),
  ...clothes(4, IceBlue, [1049729, 1049761], [1049730, 1049760], 1080373, [1113890, 1113891]),
  statue(4, 1049742, 'ophidian'),
  statue(4, 1049743, 'reaper'),
  statue(4, 1049744, 'mongbat'),
  statue(4, 1155745, 'platinum dragon', HS('Publish 88')),
  // Publish 98.2: "Monster Statuettes 'Stratos,' 'Hydros,' 'Pyros,' and 'Lithos'".
  statue(4, 1157993, 'pyros', TOL('Publish 98.2')),
  statue(4, 1157994, 'lithos', TOL('Publish 98.2')),
  statue(4, 1157992, 'hydros', TOL('Publish 98.2')),
  statue(4, 1157991, 'stratos', TOL('Publish 98.2')),
  r(4, 'steeds', 1049746, 'ethereal ki-rin'),
  r(4, 'steeds', 1049745, 'ethereal unicorn'),
  r(4, 'steeds', 1049747, 'ethereal ridgeback'),
  r(4, 'addons', 1049737, 'decorative shield deed'),
  r(4, 'addons', 1049738, 'hanging skeleton deed'),
  // Publish 73: "Seed Box - This box will identify all seeds put into the box" (game/features/plants/seed-box.ts).
  r(4, 'misc', 1098160, 'seed box', HS('Publish 73')),
  r(4, 'misc', 1158880, 'embroidery tool', EJ('Publish 104')),
  // ---- the fifth ----
  r(5, 'tubs', 1049741, 'statuette dye tub'),
  r(5, 'tubs', 1153495, 'metallic leather dye tub', HS('Publish 79')),
  r(5, 'tubs', 1150067, 'metallic dye tub', HS('Publish 69')),
  ...clothes(5, JetBlack, [1049731, 1049763], [1049732, 1049762], 1080377, [1113892, 1113893]),
  ...clothes(5, IceWhite, [1049733, 1049765], [1049734, 1049764], 1080376, [1113894, 1113895]),
  ...clothes(5, Fire, [1049735, 1049767], [1049736, 1049766], 1080375, [1113896, 1113897]),
  statue(5, 1049768, 'gazer'),
  statue(5, 1049769, 'fire elemental'),
  statue(5, 1049770, 'wolf'),
  statue(5, 1157080, 'myrmidex queen', TOL('Publish 95')),
  r(5, 'steeds', 1049749, 'ethereal swamp dragon'),
  r(5, 'steeds', 1049748, 'ethereal beetle'),
  r(5, 'addons', 1049739, 'stone ankh deed'),
  r(5, 'addons', 1080384, 'bloody pentagram deed', ML('Publish 55')),
  r(5, 'addons', 1154582, 'lighthouse deed', HS('Publish 85')),
  r(5, 'addons', 1158860, 'repair bench deed', EJ('Publish 104')),
  // ---- the sixth to the ninth, from Mondain's Legacy (Publish 42, 23 August 2006) ----
  r(6, 'addons', 1076188, 'jade statue maker', ML('Publish 42')),
  r(6, 'addons', 1076189, 'marble statue maker', ML('Publish 42')),
  r(6, 'addons', 1076190, 'bronze statue maker', ML('Publish 42')),
  r(6, 'addons', 1080527, 'brazier deed', ML('Publish 55')),
  statue(6, 1159554, 'yew tree', EJ('Publish 110')),
  r(6, 'addons', 1159422, 'enchanted granite cart deed', EJ('Publish 108')),
  r(7, 'addons', 1076157, 'decorative cannon deed', ML('Publish 42')),
  r(7, 'addons', 1080550, 'tree stump deed', ML('Publish 55')),
  r(7, 'addons', 1151835, 'sheep statue deed', HS('Publish 73')),
  r(7, 'addons', 1123504, 'sewing machine deed', HS('Publish 88')),
  r(7, 'addons', 1123577, 'smithing press deed', HS('Publish 88')),
  r(7, 'addons', 1156369, 'spinning lathe deed', TOL('Publish 91')),
  r(7, 'addons', 1156370, 'fletching station deed', TOL('Publish 91')),
  r(7, 'addons', 1157071, 'bbq smoker deed', TOL('Publish 95')),
  r(7, 'addons', 1157070, 'alchemy station deed', TOL('Publish 95')),
  r(7, 'addons', 1157989, 'writing desk deed', TOL('Publish 98.2')),
  r(7, 'addons', 1125529, 'tinker bench deed', EJ('Publish 104')),
  r(7, 'addons', 1159420, 'glass kiln deed', EJ('Publish 108')),
  r(7, 'addons', 1159421, 'enchanted sculpting tool deed', EJ('Publish 108')),
  r(7, 'addons', 1159556, 'gargish totem of essence deed', EJ('Publish 110')),
  r(8, 'misc', 1076158, 'weapon engraving tool', ML('Publish 42')),
  r(8, 'addons', 1153535, 'davies locker deed', HS('Publish 79')),
  r(8, 'addons', 1154583, 'gadgetry table deed', HS('Publish 85')),
  statue(8, 1159552, 'black gate', EJ('Publish 110')),
  statue(9, 1153592, 'virtuebane', HS('Publish 79')),
  r(9, 'steeds', 1076159, 'rideable polar bear', ML('Publish 42')),
  r(9, 'addons', 1080549, 'wall banner deed', ML('Publish 55')),
  // ---- the tenth (Publish 55, 10 September 2008) ----
  statue(10, 1080520, 'harrower', ML('Publish 55')),
  statue(10, 1080521, 'efreet', ML('Publish 55')),
  ...clothes(10, Pink, [1080382, 1080382], [1080380, 1080380], 1080378, [1113898, 1113899], {
    ...ML('Publish 55'),
  }),
  ...clothes(10, Crimson, [1080383, 1080383], [1080381, 1080381], 1080379, [1113900, 1113901], {
    ...ML('Publish 55'),
  }),
  r(10, 'steeds', 1080386, 'ethereal cu sidhe', ML('Publish 55')),
  r(10, 'addons', 1080548, 'mining cart deed', ML('Publish 55')),
  r(10, 'addons', 1080397, 'ankh of sacrifice deed', ML('Publish 55')),
  r(10, 'addons', 1150120, 'skull rug deed', HS('Publish 69')),
  r(10, 'addons', 1150121, 'rose rug deed', HS('Publish 69')),
  r(10, 'addons', 1150122, 'dolphin rug deed', HS('Publish 69')),
  r(10, 'addons', 1157996, 'koi pond deed', TOL('Publish 98.2')),
  r(10, 'addons', 1158881, 'water wheel deed', EJ('Publish 104')),
  // ---- the eleventh and twelfth, from Stygian Abyss (Publish 61, 9 October 2009) ----
  r(11, 'steeds', 1113908, 'ethereal reptalon', SA('Publish 61')),
  ...clothes(11, GreenForest, [1113902, 1113902], [1113904, 1113904], 1113903, [1113905, 1113906], {
    ...SA('Publish 61'),
  }),
  statue(11, 1113800, 'terathan matriarch', SA('Publish 61')),
  statue(11, 1153593, 'navrey night-eyes', HS('Publish 79')),
  r(11, 'misc', 1113814, 'ethereal retouching tool', SA('Publish 61')),
  r(12, 'steeds', 1113813, 'ethereal hiryu', SA('Publish 61')),
  ...clothes(12, RoyalBlue, [1113910, 1113910], [1113912, 1113912], 1113911, [1113913, 1113914], {
    ...SA('Publish 61'),
  }),
  statue(12, 1113801, 'fire ant', SA('Publish 61')),
  // No publish names the allegiance pouch; its words (1113953) are Stygian Abyss's.
  r(12, 'addons', 1113954, 'allegiance pouch', { since: 'sa' }),
  // ---- the thirteenth, from High Seas (Publish 69, 16 December 2010) ----
  r(13, 'steeds', 1150006, 'ethereal boura', HS('Publish 69')),
  statue(13, 1153594, 'exodus', HS('Publish 79')),
  // ---- the fifteenth (Publish 79, 19 November 2012); the fourteenth's only reward was a shard transfer ----
  r(15, 'steeds', 1154589, 'ethereal tiger', HS('Publish 85')),
  r(15, 'steeds', 1155723, 'ethereal ancient hellhound', HS('Publish 88')),
  r(15, 'steeds', 1157081, 'ethereal tarantula', TOL('Publish 95')),
  r(15, 'steeds', 1159423, 'ethereal war boar', EJ('Publish 108')),
  r(15, 'addons', 1153491, 'garden shed deed', HS('Publish 79')),
  // ---- the twentieth (Publish 98.2, 17 October 2017) ----
  r(20, 'steeds', 1157995, 'ethereal serpentine dragon', TOL('Publish 98.2')),
];

/** What may be used by anyone, whatever its year: dye tubs and statuettes. */
const ANYONE = (thing: Thing): boolean =>
  thing.data['statuette'] !== undefined || /dye tub$/.test(thing.kind ?? '');

// ---- the decorations --------------------------------------------------------

/** A decoration that hangs on a wall: the looks it may be had in (each facing south, from a north wall), the one for a west wall, and its words. */
export interface WallDecoration {
  readonly deed: string;
  readonly deedName: string;
  readonly deedCliloc: number;
  /** The kind it is placed as. */
  readonly placed: string;
  readonly placedName: string;
  readonly looks: readonly number[];
  /** The look of one hung on a west wall, facing east, from the look facing south. */
  readonly west: (south: number) => number;
  /** How many looks a page of the choice shows, and where on it the first look and its button are, across. */
  readonly perPage: readonly number[];
  readonly firstAt: { readonly item: number; readonly button: number };
  /** Its choice window, as the game places it: where on the screen, how wide its frame, and where its page turns stand across. */
  readonly window: {
    readonly at: readonly [number, number];
    readonly width: number;
    readonly back: number;
    readonly next: number;
  };
  /** The art of the facing window's two buttons, where not the usual 0x868. */
  readonly facingArt?: readonly [number, number];
  /** Whether the deed may be used only inside a house its user owns. */
  readonly inHouse: boolean;
  readonly prompt: number;
  readonly noWall: number;
  readonly question: number;
  readonly refuse: number;
  readonly reach: number;
}

const BANNERS = Array.from({ length: (0x15f4 - 0x15ae) / 2 + 1 }, (_, i) => 0x15ae + i * 2);
const SHIELDS = [
  0x156c, 0x156e, 0x1570, 0x1572, 0x1574, 0x1576, 0x1578, 0x157a, 0x157c, 0x157e, 0x1580, 0x1582,
  0x1583, 0x1584, 0x1585,
];
const SHIELD_WEST: Readonly<Record<number, number>> = {
  0x1582: 0x1635,
  0x1583: 0x1634,
  0x1584: 0x1637,
  0x1585: 0x1636,
};
const SKELETON_WEST: Readonly<Record<number, number>> = { 0x1b1e: 0x1b1d, 0x1b7f: 0x1b7c };

export const WALL_DECORATIONS: readonly WallDecoration[] = [
  {
    deed: 'banner deed',
    deedName: 'a banner deed',
    deedCliloc: 1041007,
    placed: 'reward banner',
    placedName: 'a banner',
    looks: BANNERS,
    west: (south) => south + 1,
    perPage: [8, 8, 8, 8, 8],
    firstAt: { item: 50, button: 50 },
    window: { at: [100, 200], width: 520, back: 75, next: 475 },
    inHouse: true,
    prompt: 1042037,
    noWall: 1042039,
    question: 1018318,
    refuse: 1018330,
    reach: 2,
  },
  {
    deed: 'decorative shield deed',
    deedName: 'deed for a decorative shield wall hanging',
    deedCliloc: 1049771,
    placed: 'reward decorative shield',
    placedName: 'a decorative shield',
    looks: SHIELDS,
    west: (south) => SHIELD_WEST[south] ?? south + 1,
    perPage: [8, 7],
    firstAt: { item: 40, button: 60 },
    window: { at: [150, 50], width: 500, back: 70, next: 455 },
    facingArt: [0x867, 0x869],
    inHouse: false,
    prompt: 1049780,
    noWall: 1049781,
    question: 1049783,
    refuse: 1049784,
    reach: 2,
  },
  {
    deed: 'hanging skeleton deed',
    deedName: 'deed for a hanging skeleton decoration',
    deedCliloc: 1049772,
    placed: 'reward hanging skeleton',
    placedName: 'a hanging skeleton',
    looks: [0x1a03, 0x1a05, 0x1a09, 0x1b1e, 0x1b7f],
    west: (south) => SKELETON_WEST[south] ?? south + 1,
    perPage: [5],
    firstAt: { item: 130, button: 150 },
    window: { at: [100, 200], width: 500, back: 75, next: 475 },
    inHouse: true,
    prompt: 1049780,
    noWall: 1042039,
    question: 1049783,
    refuse: 1049784,
    reach: 3,
  },
];

/** The flaming head's looks, still and breathing, by the wall or walls it is set in, as a stone face's. */
export const HEADS = {
  northWest: [0x10f5, 0x10f7],
  north: [0x10fc, 0x10fe],
  west: [0x110f, 0x1111],
} as const;
export const HEAD_GRAPHICS: readonly number[] = Object.values(HEADS).flat();
/** The stone ankh's pieces, facing east or south, from where it was aimed. */
const ANKH = {
  east: [
    [0x2, 0, 0],
    [0x3, 0, -1],
  ],
  south: [
    [0x5, 0, 0],
    [0x4, -1, 0],
  ],
} as const;
export const ANKH_GRAPHICS: readonly number[] = [0x2, 0x3, 0x4, 0x5];

/** The veterans' titles: every second year from the second (Publish 83) to the eighteenth, the twentieth (Publish 98.1) and the twenty-second (Publish 110). */
export const VETERAN_TITLES: readonly { years: number; cliloc: number; since: EraKey }[] = [
  ...Array.from({ length: 9 }, (_, i) => ({
    years: (i + 1) * 2,
    cliloc: 1154341 + i, // Explorer of Darkness ... Ascendant of the Guardian
    since: 'hs' as const,
  })),
  { years: 20, cliloc: 1157676, since: 'tol' }, // Wanderer of the Lost Odyssey
  { years: 22, cliloc: 1159642, since: 'ej' }, // Pioneer of the Second Age
];

// ---- the windows, drawn from plain values ---------------------------------------------

const STAT_WINDOW = windowKind(0x193, import.meta.url, 'the half-stretch stat reward'),
  NOTICE_WINDOW = windowKind(0x7601, import.meta.url, 'rewards to choose'),
  CHOICE_WINDOW = windowKind(0x7602, import.meta.url, 'the rewards program'),
  CONFIRM_WINDOW = windowKind(0x7603, import.meta.url, 'a reward chosen'),
  LOOK_WINDOW = windowKind(0x7604, import.meta.url, "a wall decoration's look"),
  FACING_WINDOW = windowKind(0x7605, import.meta.url, "a wall decoration's facing"),
  ANKH_WINDOW = windowKind(0x7606, import.meta.url, "the stone ankh's facing"),
  REDEED_WINDOW = windowKind(0x7607, import.meta.url, 'a decoration re-deeded');

/** The half-stretch stat reward, offered: OK raises the stat cap; CANCEL asks again the next time. */
const statSheet = () =>
  new Sheet<'ok' | 'cancel'>({
    width: 291,
    height: 173,
    frame: 0,
    kind: STAT_WINDOW,
    at: [200, 200],
  })
    .panel(0, 0, 291, 173, 0x13be)
    .tiled(5, 5, 280, 140, 0xa40)
    .cliloc(9, 9, 272, 140, 1076664, 0x7fff) // <B>Ultima Online Rewards Program</B><BR>Thank you for being part of the Ultima Online community for over 6 months. ...
    .button(160, 147, 'ok', [0xfb7, 0xfb8])
    .cliloc(195, 149, 120, 20, 1006044, 0x7fff) // OK
    .button(5, 147, 'cancel', [0xfb1, 0xfb2])
    .cliloc(40, 149, 100, 20, 1060051, 0x7fff); // CANCEL

/** That rewards are waiting: Ok opens the list of them. */
const waitingSheet = () =>
  new Sheet<'ok' | 'cancel'>({ width: 520, height: 155, frame: 0, kind: NOTICE_WINDOW, at: [0, 0] })
    .panel(10, 10, 500, 135, 2600)
    .cliloc(52, 35, 420, 55, 1006046, { back: true, scroll: true }) // You have reward items available. Click 'ok' below to get the selection menu or 'cancel' to be prompted upon your next login.
    .button(60, 95, 'ok', [4005, 4007])
    .cliloc(95, 96, 150, 35, 1006044) // Ok
    .button(285, 95, 'cancel', [4017, 4019])
    .cliloc(320, 96, 150, 35, 1006045); // Cancel

/** The window of rewards to choose, as plain values. */
export interface ChoiceView {
  chosen: number;
  most: number;
  /** How long a stretch is, in words ("month", "two months", ...). */
  interval: string;
  /** Each kind with rewards open to them: its row on the main menu, its name, and its rewards (each by its place among all). */
  kinds: readonly {
    row: number;
    name: number;
    rewards: readonly { reward: number; cliloc: number }[];
  }[];
}

/**
 * The rewards program: the main menu (what may still be chosen, and a
 * button to each kind's pages) and each kind's rewards on pages of 24 the
 * client turns, each reward a button.
 */
function choiceSheet(view: ChoiceView): Sheet<'close' | { reward: number }> {
  const sheet = new Sheet<'close' | { reward: number }>({
    width: 620,
    height: 470,
    frame: 0,
    kind: CHOICE_WINDOW,
    at: [0, 0],
  });
  sheet
    .panel(10, 10, 600, 450, 2600)
    .button(530, 415, 'close', [4017, 4019])
    .turn(60, 415, 1, [4014, 4016])
    .cliloc(95, 415, 200, 20, 1049755) // Main Menu
    .page(1)
    .html(
      60,
      35,
      500,
      70,
      `<B>Ultima Online Rewards Program</B><BR>Thank you for being a part of the Ultima Online community for a full ${view.interval}.  As a token of our appreciation,  you may select from the following in-game reward items listed below.  The gift items will be attributed to the character you have logged-in with on the shard you are on when you chose the item(s).  The number of rewards you are entitled to are listed below and are for your entire account.`,
      { back: true, scroll: true },
    )
    .cliloc(60, 105, 300, 35, 1006006) // Your current total of rewards to choose:
    .text(370, 107, String(view.most - view.chosen), 50)
    .cliloc(60, 140, 300, 35, 1006007) // You have already chosen:
    .text(370, 142, String(view.chosen), 50);
  // Each kind's button on the main menu, then its pages.
  let page = 2;
  const first: number[] = [];
  for (const kind of view.kinds) {
    first.push(page);
    page += Math.max(1, Math.ceil(kind.rewards.length / 24));
  }
  view.kinds.forEach((kind, i) =>
    sheet
      .turn(100, 180 + kind.row * 40, first[i]!, [4005, 4005])
      .cliloc(135, 180 + kind.row * 40, 300, 20, kind.name),
  );
  view.kinds.forEach((kind, i) => {
    let at = first[i]!;
    sheet.page(at);
    kind.rewards.forEach((reward, n) => {
      const onPage = n % 24;
      if (n > 0 && onPage === 0) {
        sheet
          .turn(305, 415, at + 1, [0xfa5, 0xfa7])
          .cliloc(340, 415, 200, 20, 1011066) // Next page
          .page(++at)
          .turn(270, 415, at - 1, [0xfae, 0xfb0])
          .cliloc(185, 415, 200, 20, 1011067); // Previous page
      }
      const x = 55 + Math.floor(onPage / 12) * 250;
      const y = 80 + (onPage % 12) * 25;
      sheet
        .button(x, y, { reward: reward.reward }, [5540, 5541])
        .cliloc(x + 25, y, 250, 20, reward.cliloc);
    });
  });
  return sheet;
}

/** A reward chosen, to be sure of: its name, and whose it will be. */
const chosenSheet = (reward: number, name: string) =>
  new Sheet<'ok' | 'cancel'>({
    width: 520,
    height: 320,
    frame: 0,
    kind: CONFIRM_WINDOW,
    at: [0, 0],
  })
    .panel(10, 10, 500, 300, 2600)
    .cliloc(30, 55, 300, 35, 1006000) // You have selected:
    .cliloc(335, 55, 150, 35, reward)
    .cliloc(30, 95, 300, 35, 1006001) // This will be assigned to this character:
    .text(335, 95, name)
    .cliloc(35, 160, 450, 90, 1006002, { back: true, scroll: true }) // Are you sure you wish to select this reward for this character? ...
    .button(60, 265, 'ok', [4005, 4007])
    .cliloc(95, 266, 150, 35, 1006044) // Ok
    .button(295, 265, 'cancel', [4017, 4019])
    .cliloc(330, 266, 150, 35, 1006045); // Cancel

/** A wall decoration's looks, on pages the client turns, each a button. */
function lookSheet(wall: WallDecoration): Sheet<{ look: number }> {
  const sheet = new Sheet<{ look: number }>({
    width: 25 + wall.window.width + 15,
    height: 240,
    frame: 0,
    kind: LOOK_WINDOW,
    at: [...wall.window.at],
  });
  sheet.panel(25, 0, wall.window.width, 230, 0xa28);
  if (wall.deed === 'banner deed') sheet.text(70, 12, 'Choose a Banner:', 0x3e3);
  let at = 0;
  wall.perPage.forEach((count, i) => {
    sheet.page(i + 1);
    for (let j = 0; j < count && at < wall.looks.length; j++, at++) {
      const look = wall.looks[at]!;
      sheet
        .item(wall.firstAt.item + 60 * j, 70, look)
        .button(wall.firstAt.button + 60 * j, 50, { look }, [0x845, 0x846]);
    }
    if (i > 0) sheet.turn(wall.window.back, 198, i, [0x8af, 0x8af]);
    if (i < wall.perPage.length - 1) sheet.turn(wall.window.next, 198, i + 2, [0x8b0, 0x8b0]);
  });
  return sheet;
}

/** A wall decoration in a corner: which wall it hangs on, by its two looks. */
const facingOfWall = (wall: WallDecoration, look: number) =>
  facingSheet<'east' | 'south'>({
    look: 'pictures',
    kind: FACING_WINDOW,
    facings: [
      {
        value: 'east',
        button: [50, 35],
        ...(wall.facingArt ? { art: wall.facingArt } : {}),
        items: [{ graphic: wall.west(look), x: 90, y: 30 }],
      },
      {
        value: 'south',
        button: [145, 35],
        ...(wall.facingArt ? { art: wall.facingArt } : {}),
        items: [{ graphic: look, x: 180, y: 30 }],
      },
    ],
  });

/** The stone ankh: south or east, each by its two pieces. */
const ankhSheet = () =>
  facingSheet<'east' | 'south'>({
    look: 'pictures',
    kind: ANKH_WINDOW,
    inTurn: true,
    facings: [
      {
        value: 'south',
        button: [50, 35],
        art: [0x867, 0x869],
        items: [
          { graphic: 0x4, x: 90, y: 30 },
          { graphic: 0x5, x: 112, y: 30 },
        ],
      },
      {
        value: 'east',
        button: [145, 35],
        art: [0x867, 0x869],
        items: [
          { graphic: 0x2, x: 170, y: 30 },
          { graphic: 0x3, x: 192, y: 30 },
        ],
      },
    ],
  });

/** Whether to re-deed a placed decoration: the question (the client's words), CONTINUE and CANCEL. */
const redeedSheet = (question: number) =>
  new Sheet<'confirm' | 'cancel'>({
    width: 220,
    height: 170,
    frame: 0,
    kind: REDEED_WINDOW,
    at: [150, 50],
  })
    .panel(0, 0, 220, 170, 0x13be)
    .panel(10, 10, 200, 150, 0xbb8)
    .cliloc(20, 30, 180, 60, question)
    .cliloc(55, 100, 150, 25, 1011011) // CONTINUE
    .button(20, 100, 'confirm', [0xfa5, 0xfa7])
    .cliloc(55, 125, 150, 25, 1011012) // CANCEL
    .button(20, 125, 'cancel', [0xfa5, 0xfa7]);

const SAMPLE_CHOICE: ChoiceView = {
  chosen: 2,
  most: 7,
  interval: 'year',
  kinds: CATEGORIES.flatMap(([category, name], row) => {
    const rewards = REWARDS.flatMap((one, reward) =>
      one.category === category ? [{ reward, cliloc: one.cliloc }] : [],
    );
    return rewards.length > 0 ? [{ row, name, rewards }] : [];
  }),
};
previews(
  'veteran stat reward',
  { offered: statSheet },
  {
    description:
      "Offered to a character of an account half a stretch old as it enters, from Mondain's Legacy: OK raises its stat cap by five.",
    file: import.meta.url,
  },
);
previews(
  'veteran rewards',
  {
    waiting: { draw: waitingSheet, leads: { ok: 'the list' } },
    'the list': {
      draw: () => choiceSheet(SAMPLE_CHOICE),
      leads: (pressed) => (typeof pressed === 'object' ? 'chosen' : undefined),
    },
    'a new account': () =>
      choiceSheet({
        ...SAMPLE_CHOICE,
        chosen: 0,
        most: 3,
        interval: 'month',
        kinds: SAMPLE_CHOICE.kinds.slice(0, 2),
      }),
    chosen: () => chosenSheet(1006019, sample.name(4)),
  },
  {
    description:
      "The veterans' rewards: that some wait, the list of them by kind on pages the client turns, and the one chosen confirmed.",
    file: import.meta.url,
  },
);
previews(
  'veteran wall decoration',
  {
    ...Object.fromEntries(
      WALL_DECORATIONS.map((wall) => [
        wall.placedName.replace(/^an? /, ''),
        { draw: () => lookSheet(wall), leads: () => 'facing' },
      ]),
    ),
    facing: () => facingOfWall(WALL_DECORATIONS[0]!, WALL_DECORATIONS[0]!.looks[3]!),
  },
  {
    description:
      "A veteran's wall decoration deed (a banner, a decorative shield, a hanging skeleton): its looks to choose from, and, in a corner, which wall it hangs on.",
    file: import.meta.url,
  },
);
previews(
  'veteran stone ankh',
  { facing: ankhSheet },
  { description: "The stone ankh's deed: whether it faces south or east.", file: import.meta.url },
);
previews(
  'veteran decoration re-deeded',
  {
    banner: () => redeedSheet(1018318), // Do you wish to re-deed this banner?
    decoration: () => redeedSheet(1049783), // Do you wish to re-deed this decoration?
    skull: () => redeedSheet(1018329), // Do you wish to re-deed this skull?
  },
  {
    description:
      "A placed wall decoration, flaming head or stone ankh used by its house's owner: whether to take it down for its deed.",
    file: import.meta.url,
  },
);

const MONTH_DAYS = 30;
const DAY = 86_400_000;
/** UO's first day, beyond which no account's level may run: a year of it counts for each level at most. */
const LAUNCH = Date.UTC(1997, 8, 24);
const BREATH = 0x359;

export interface VeteranRewards {
  /** An account's rewards: its level, how many it has chosen, and how many it may. */
  rewardsOf(who: Being): { level: number; chosen: number; most: number };
  /** Opens the list of rewards for someone. */
  openChoice(who: Being): void;
  /** A decoration's deed used, and a placed decoration used. */
  useDeed(deed: Thing, by: Being): void;
  useDecoration(piece: Thing, by: Being): void;
  /** Asked by the add-ons system when one of these is chopped. */
  chopped(by: Being, piece: Thing): void;
  /** The program and its lists, for the API. */
  status(): VeteranRewardsStatus;
  /** A character's account in the program, for the API. */
  describe(who: Being): Record<string, unknown>;
  /** Staff: set the count chosen, give a reward by its id, offer the list, give the stat reward or the titles. */
  staff(action: string, who: Being, body?: Record<string, unknown>): string | { error: string };
}

export interface VeteranRewardsStatus {
  enabled: boolean;
  intervalDays: number;
  startingLevel: number;
  statReward: boolean;
  titles: boolean;
  years: number[];
  rewards: {
    id: number;
    year: number;
    category: string;
    cliloc: number;
    kind: string;
    since: EraKey;
    publish: string | null;
    ofEra: boolean;
    hue?: number;
    count?: number;
  }[];
}

export default system(
  'veteran-rewards',
  ({
    engine,
    shard,
    store,
    settings,
    provide,
    use,
    onLogin,
    onLogout,
    onArrive,
    forbid,
    after,
  }) => {
    const mine = settings({
      enabled: {
        label: "Veterans' rewards",
        help: 'Whether accounts earn rewards as they age, and are offered them on entering the game.',
        type: 'boolean',
        default: true,
      },
      interval: {
        label: 'Days to a reward',
        help: 'How old an account must grow for each reward.',
        type: 'number',
        default: MONTH_DAYS,
        min: 1,
        max: 3650,
        unit: 'days',
      },
      startingLevel: {
        label: 'Levels to begin with',
        help: 'Rewards every account is counted as having earned already.',
        type: 'number',
        default: 0,
        min: 0,
        max: 20,
      },
      skillCapRewards: {
        label: 'Veterans hold more skill',
        help: 'Whether a character may hold more skill points in all as its account ages. From High Seas every character holds 720, and this is not asked.',
        type: 'boolean',
        default: true,
      },
      skillCapBonus: {
        label: 'Most skill added',
        help: 'How many skill points in all the oldest accounts may hold beyond 700.',
        type: 'number',
        default: 20,
        min: 0,
        max: 300,
        unit: 'points',
      },
      skillCapBonusLevels: {
        label: 'Levels to the most skill',
        help: 'Over how many levels that is reached, a share at each.',
        type: 'number',
        default: 4,
        min: 1,
        max: 20,
      },
      statReward: {
        label: 'The half-year stat reward',
        help: "From Mondain's Legacy (Publish 43): whether a character of an account half a stretch old is offered five more points of stat cap, once.",
        type: 'boolean',
        default: true,
      },
      titles: {
        label: "Veterans' titles",
        help: "From High Seas (Publish 83): whether a character is given the veterans' reward titles its account's age has reached, every second stretch from the second (the twentieth's from Time of Legends).",
        type: 'boolean',
        default: true,
      },
    });
    const intervalMs = (): number => mine.interval * DAY;
    const houses = (): Houses | undefined => use<Houses>('houses');
    const addons = (): Addons | undefined => use<Addons>('addons');

    // ---- an account's age -----------------------------------------------------

    const ageOf = (who: Being): number | undefined => {
      const made = who.account ? engine.accountCreated(who.account) : undefined;
      return made === undefined ? undefined : Date.now() - made;
    };
    /** An account's level: how many stretches old, and what it begins with, but no more than UO is years old. */
    const levelOf = (who: Being): number => {
      const age = ageOf(who);
      if (age === undefined) return 0;
      const level = Math.max(0, Math.floor(age / intervalMs())) + mine.startingLevel;
      return Math.min(level, Math.floor((Date.now() - LAUNCH) / (365 * DAY)));
    };
    const chosenOf = (account: string): number => store.get<number>(`chosen:${account}`) ?? 0;
    /** Whether someone is held to Endless Journey's free account's limits, which earn no rewards. */
    const endless = (who: Being): boolean =>
      use<EndlessAccounts>('endless-accounts')?.isEndless(who) === true;
    function rewardsOf(who: Being): { level: number; chosen: number; most: number } {
      const level = levelOf(who);
      if (level === 0 || !who.account || endless(who)) return { level, chosen: 0, most: 0 };
      return {
        level,
        chosen: chosenOf(who.account),
        most: level >= 6 ? 9 + (level - 6) * 2 : 2 + level,
      };
    }
    /** How long until an account reaches a year's rewards; nothing or less when it has. */
    const waitFor = (who: Being, year: number): number | undefined => {
      const age = ageOf(who);
      return age === undefined
        ? undefined
        : year * intervalMs() - (age + mine.startingLevel * intervalMs());
    };
    const reached = (who: Being, year: number): boolean => (waitFor(who, year) ?? 1) <= 0;
    const mayHave = (who: Being, reward: Reward): boolean =>
      engine.era.atLeast(reward.since) && reached(who, reward.year);

    // ---- on entering ---------------------------------------------------------

    onLogin((who) => {
      if (who.dead || !who.isPlayer) return;
      // From High Seas' Publish 82, 720 points for everyone, the rewards on or off.
      const highSeas = engine.era.atLeast('hs');
      // What the shard's own scripts have set for someone stays as it is.
      if (highSeas && who.totalSkillCap !== 720) who.setTotalSkillCap(720, { usual: true });
      if (!mine.enabled) return;
      const { level, chosen, most } = rewardsOf(who);
      // The veterans' skill: a share of the bonus at each level, up to all of it.
      const levels = Math.min(Math.max(level, 0), mine.skillCapBonusLevels);
      const share = Math.floor((mine.skillCapBonus * 10) / mine.skillCapBonusLevels);
      const tenths = mine.skillCapRewards
        ? Math.min(7000 + levels * share, 7000 + mine.skillCapBonus * 10)
        : 7000;
      if (!highSeas && who.totalSkillCap * 10 !== tenths)
        who.setTotalSkillCap(tenths / 10, { usual: true });
      giveTitles(who);
      offerStatReward(who);
      if (chosen < most) notice(who);
    });

    // ---- the half-year stat reward and the veterans' titles ---------------------------------

    /** Whether an account is half a stretch old. */
    const halfLevel = (who: Being): boolean => {
      const age = ageOf(who);
      return age !== undefined && age + mine.startingLevel * intervalMs() >= intervalMs() / 2;
    };
    const mayHaveStatReward = (who: Being): boolean =>
      mine.statReward &&
      !endless(who) &&
      engine.era.atLeast('ml') &&
      who.isPlayer &&
      who.saved['statReward'] !== true &&
      halfLevel(who);

    /** Offered as a character enters, with Ok and Cancel; Cancel asks again the next time. */
    function offerStatReward(who: Being): void {
      if (!mayHaveStatReward(who)) return;
      statSheet().showThen(who, (answer) => {
        if (answer?.pressed === 'ok') giveStatReward(who);
      });
    }
    function giveStatReward(who: Being): boolean {
      if (!mayHaveStatReward(who)) return false;
      who.save('statReward', true);
      who.setStatCap(who.statCap + 5);
      who.tellCliloc(1062312); // Your stat cap has been increased.
      engine.announce('reward.stat', { ...engine.describe(who), statCap: who.statCap });
      return true;
    }

    /** The veterans' titles an account's level has reached in this era, by the client's numbers. */
    const titlesFor = (level: number): number[] =>
      VETERAN_TITLES.filter((title) => title.years <= level && engine.era.atLeast(title.since)).map(
        (title) => title.cliloc,
      );
    function giveTitles(who: Being): number[] {
      if (!mine.titles || !engine.era.atLeast('hs') || !who.isPlayer || endless(who)) return [];
      const held = Array.isArray(who.saved['rewardTitles'])
        ? (who.saved['rewardTitles'] as unknown[])
        : [];
      const fresh = titlesFor(levelOf(who)).filter((title) => !held.includes(title));
      if (fresh.length === 0) return [];
      const grant = use<{ grantTitle(who: Being, title: number): boolean }>('collections');
      for (const title of fresh)
        if (!grant?.grantTitle(who, title))
          who.save('rewardTitles', [
            ...((who.saved['rewardTitles'] as unknown[] | undefined) ?? []),
            title,
          ]);
      engine.announce('reward.titles', { ...engine.describe(who), titles: fresh });
      return fresh;
    }

    function notice(who: Being): void {
      waitingSheet().showThen(who, (answer) => {
        if (answer?.pressed === 'ok') openChoice(who);
      });
    }

    const intervalWords = (): string => {
      const days = mine.interval;
      return days === 30
        ? 'month'
        : days === 60
          ? 'two months'
          : days === 90
            ? 'three months'
            : days === 365
              ? 'year'
              : `${days} day${days === 1 ? '' : 's'}`;
    };

    /** The window of rewards to choose: the count, the kinds, and each kind's rewards on pages of its own. */
    function openChoice(who: Being): void {
      if (endless(who)) return who.tellCliloc(1071537); // Endless Journey account players cannot get reward items.
      const { chosen, most } = rewardsOf(who);
      const kinds = CATEGORIES.flatMap(([category, name], row) => {
        const rewards = REWARDS.flatMap((reward, at) =>
          reward.category === category && mayHave(who, reward)
            ? [{ reward: at, cliloc: reward.cliloc }]
            : [],
        );
        const called = engine.era.atLeast('ej') ? (CATEGORY_NAMES_EJ[category] ?? name) : name;
        return rewards.length > 0 ? [{ row, name: called, rewards }] : [];
      });
      choiceSheet({ chosen, most, interval: intervalWords(), kinds }).showThen(who, (answer) => {
        const pressed = answer?.pressed;
        // Closed with rewards still to choose, the notice of them comes again.
        if (pressed === 'close') {
          const now = rewardsOf(who);
          if (now.chosen < now.most) notice(who);
          return;
        }
        const reward = typeof pressed === 'object' ? REWARDS[pressed.reward] : undefined;
        if (!reward || !mayHave(who, reward)) return;
        confirm(who, reward);
      });
    }

    /** The choice confirmed: Ok puts it in the pack, if the account may still have it. */
    function confirm(who: Being, reward: Reward): void {
      chosenSheet(reward.cliloc, who.name).showThen(who, (answer) => {
        if (answer?.pressed === 'ok' && mayHave(who, reward)) claim(who, reward);
        const now = rewardsOf(who);
        if (now.chosen < now.most) notice(who);
      });
    }

    function claim(who: Being, reward: Reward): void {
      const { chosen, most } = rewardsOf(who);
      if (chosen >= most || !who.account) return;
      // The point is spent only once the reward is made.
      if (!give(who, reward)) return;
      store.set(`chosen:${who.account}`, chosen + 1);
      engine.announce('reward.claimed', {
        ...engine.describe(who),
        reward: reward.what,
        year: reward.year,
      });
    }

    /** Makes a reward's things for someone, in the pack or at their feet: the first made. */
    function give(who: Being, reward: Reward): Thing | undefined {
      let first: Thing | undefined;
      for (let i = 0; i < (reward.count ?? 1); i++) {
        const made = who.give(reward.what, 1) ?? who.drop(reward.what, 1);
        if (!made) return first;
        first ??= made;
        made.set('rewardYear', reward.year);
        made.set('blessed', true);
        // A soulstone and a lighthouse are the account's that chose them.
        if (reward.what === 'red soulstone' || reward.what === 'lighthouse deed')
          made.set('account', who.account);
        if (reward.hue !== undefined) {
          made.setHue(reward.hue);
          made.set('cliloc', reward.label);
        }
      }
      return first;
    }

    // ---- an account old enough to use it ---------------------------------------

    /** Not to be used: a reward of a later year than the first, on an account not yet old enough, with the months still to wait. */
    function tooYoung(by: Being, thing: Thing): boolean {
      const year = thing.data['rewardYear'];
      if (typeof year !== 'number' || year < 2 || by.isStaff || ANYONE(thing)) return false;
      // Publish 83: "Removed account age limit to use vet reward items".
      if (engine.era.atLeast('hs')) return false;
      const wait = waitFor(by, year);
      if (wait === undefined || wait <= 0) return false;
      by.tellCliloc(1008126, undefined, {
        affix: { text: String(Math.ceil(wait / DAY / MONTH_DAYS)) },
      }); // Your account is not old enough to use this item. Months until you can use this item :
      return true;
    }
    forbid('use', (by, thing) => (tooYoung(by, thing) ? ' ' : undefined));
    forbid('equip', (by, thing) => (tooYoung(by, thing) ? ' ' : undefined));

    // ---- the decorations --------------------------------------------------------

    const inPack = (deed: Thing, by: Being): boolean =>
      by.pack !== undefined && deed.isWithin(by.pack);
    const ownedHouseAt = (by: Being, at: Spot & { map: number }): number | undefined => {
      const house = engine.houseAt(at);
      return house && (houses()?.owns(by, house.serial) ?? false) ? house.serial : undefined;
    };
    /** Whether something fits on a spot, as far as this server knows it: floor there, and nothing fixed or anyone in the way. */
    const canFit = (at: Required<Spot>): boolean => {
      if (engine.standableZ(at) === undefined) return false;
      if (shard.at(at).some((who) => Math.abs(who.z - at.z) < 16)) return false;
      return !shard
        .thingsAt(at)
        .some((thing) => !thing.movable && Math.abs((thing.spot?.z ?? at.z) - at.z) < 16);
    };
    const walls = (at: Required<Spot>): { north: boolean; west: boolean } => ({
      north: engine.wallAt({ ...at, y: at.y - 1 }),
      west: engine.wallAt({ ...at, x: at.x - 1 }),
    });
    const rewardData = (deed: Thing): Record<string, unknown> | undefined =>
      typeof deed.data['rewardYear'] === 'number'
        ? { rewardYear: deed.data['rewardYear'] }
        : undefined;

    /** Puts a placed piece of a decoration up, an add-on of the house, and the deed is gone. */
    function put(
      by: Being,
      deed: Thing,
      kind: string,
      graphic: number,
      at: Required<Spot>,
      house: number,
    ): Thing | undefined {
      const piece = shard.create(kind, at);
      if (!piece) return undefined;
      if (piece.graphic !== graphic) engine.setGraphic(piece, graphic);
      const data = rewardData(deed);
      if (data) piece.set('rewardYear', data['rewardYear']);
      addons()?.adopt([piece], deed.kind ?? kind, house, by, {
        answers: 'veteran-rewards',
        ...(data ? { deedData: data } : {}),
      });
      deed.remove();
      return piece;
    }

    function useDeed(deed: Thing, by: Being): void {
      if (!inPack(deed, by)) return by.tellCliloc(1042038); // You must have the object in your backpack to use it.
      const wall = WALL_DECORATIONS.find((one) => one.deed === deed.kind);
      if (wall) {
        if (wall.inHouse && ownedHouseAt(by, by) === undefined) return by.tellCliloc(502092); // You must be in your house to do this.
        return chooseLook(deed, by, wall);
      }
      if (deed.kind === 'flaming head deed') {
        if (ownedHouseAt(by, by) === undefined) return by.tellCliloc(502115); // You must be in your house to do this.
        by.tellCliloc(1042264); // Where would you like to place this head?
        return by.pickThen((picked) => placeHead(deed, by, picked?.spot), undefined, {
          ground: true,
        });
      }
      if (deed.kind === 'stone ankh deed') return chooseAnkh(deed, by);
    }

    /** The looks of a wall decoration, on pages, each a button. */
    function chooseLook(deed: Thing, by: Being, wall: WallDecoration): void {
      lookSheet(wall).showThen(by, (answer) => {
        const look = answer?.pressed.look;
        if (look === undefined || !wall.looks.includes(look) || !deed.exists) return;
        by.tellCliloc(wall.prompt); // Where would you like to place this banner / decoration?
        by.pickThen((picked) => placeOnWall(deed, by, wall, look, picked?.spot), undefined, {
          ground: true,
        });
      });
    }

    function placeOnWall(
      deed: Thing,
      by: Being,
      wall: WallDecoration,
      look: number,
      spot: Spot | undefined,
    ): void {
      if (!spot || !deed.exists) return;
      if (!inPack(deed, by)) return by.tellCliloc(1042038);
      if (ownedHouseAt(by, by) === undefined) return by.tellCliloc(502092); // You must be in your house to do this.
      const at = {
        map: by.map,
        x: spot.x,
        y: spot.y,
        z: spot.z ?? engine.standableZ({ map: by.map, x: spot.x, y: spot.y }) ?? by.z,
      };
      if (!canFit(at)) return by.tellCliloc(500269); // You cannot build that there.
      const house = ownedHouseAt(by, at);
      if (house === undefined) return by.tellCliloc(1042036); // That location is not in your house.
      const { north, west } = walls(at);
      if (!north && !west) return by.tellCliloc(wall.noWall); // The banner / This decoration must be placed next to a wall.
      if (north && !west) return void put(by, deed, wall.placed, look, at, house);
      if (west && !north) return void put(by, deed, wall.placed, wall.west(look), at, house);
      // Both: which way it faces.
      facingOfWall(wall, look).showThen(by, (answer) => {
        if (!deed.exists || !answer) return;
        put(by, deed, wall.placed, answer.pressed === 'east' ? wall.west(look) : look, at, house);
      });
    }

    function placeHead(deed: Thing, by: Being, spot: Spot | undefined): void {
      if (!spot || !deed.exists) return;
      if (!inPack(deed, by)) return by.tellCliloc(1042038);
      if (ownedHouseAt(by, by) === undefined) return by.tellCliloc(502115);
      const at = {
        map: by.map,
        x: spot.x,
        y: spot.y,
        z: spot.z ?? engine.standableZ({ map: by.map, x: spot.x, y: spot.y }) ?? by.z,
      };
      const house = ownedHouseAt(by, at);
      if (house === undefined) return by.tellCliloc(1042036); // That location is not in your house.
      if (!canFit(at)) return by.tellCliloc(1042266); // The head must be placed next to a wall.
      const { north, west } = walls(at);
      const looks =
        north && west ? HEADS.northWest : north ? HEADS.north : west ? HEADS.west : undefined;
      if (!looks) return by.tellCliloc(1042266);
      const head = put(by, deed, 'reward flaming head', looks[0], at, house);
      if (head)
        store.set('heads', [
          ...heads().filter((serial) => shard.thing(serial)?.exists),
          head.serial,
        ]);
    }

    /** The stone ankh: south or east, then placed as an add-on is. */
    function chooseAnkh(deed: Thing, by: Being): void {
      ankhSheet().showThen(by, (answer) => {
        if (!deed.exists || !answer) return;
        const pieces = ANKH[answer.pressed];
        by.pickThen(
          (picked) => {
            const spot = picked?.spot;
            if (!spot || !deed.exists) return;
            if (!inPack(deed, by)) return by.tellCliloc(1042038);
            const z = spot.z ?? engine.standableZ({ map: by.map, x: spot.x, y: spot.y }) ?? by.z;
            let house: number | undefined;
            for (const [, dx, dy] of pieces) {
              // On whatever floor of the house was picked.
              const fit = addons()?.fitProblem(
                by,
                { map: by.map, x: spot.x + dx, y: spot.y + dy, z },
                undefined,
                0,
                true,
              );
              if (!fit) return;
              if ('problem' in fit) return by.tellCliloc(fit.problem);
              if (house !== undefined && fit.house !== house) return by.tellCliloc(500269);
              house = fit.house;
            }
            if (house === undefined) return;
            const made: Thing[] = [];
            for (const [graphic, dx, dy] of pieces) {
              const at = { map: by.map, x: spot.x + dx, y: spot.y + dy, z };
              const piece = shard.create('reward stone ankh', at);
              if (!piece) {
                for (const done of made) done.remove();
                return by.tellCliloc(500269);
              }
              piece.place(at);
              if (piece.graphic !== graphic) engine.setGraphic(piece, graphic);
              made.push(piece);
            }
            const data = rewardData(deed);
            for (const piece of made) if (data) piece.set('rewardYear', data['rewardYear']);
            addons()?.adopt(made, 'stone ankh deed', house, by, {
              answers: 'veteran-rewards',
              ...(data ? { deedData: data } : {}),
            });
            deed.remove();
          },
          'Where would you like to place it?',
          { ground: true },
        );
      });
    }

    /** What re-deeding a placed decoration asks, who may, and from how near. */
    const redeedOf = (
      piece: Thing,
    ): { question: number; refuse: number; reach: number; placerToo: boolean } | undefined => {
      const wall = WALL_DECORATIONS.find((one) => one.placed === piece.kind);
      if (wall)
        return {
          question: wall.question,
          refuse: wall.refuse,
          reach: wall.reach,
          placerToo: false,
        };
      if (piece.kind === 'reward flaming head')
        return { question: 1018329, refuse: 1018328, reach: 2, placerToo: false }; // Do you wish to re-deed this skull? / You can only re-deed a skull if you placed it or you are the owner of the house.
      if (piece.kind === 'reward stone ankh')
        return { question: 1049783, refuse: 1049784, reach: 2, placerToo: true };
      return undefined;
    };
    const houseOfPiece = (piece: Thing): number | undefined =>
      piece.spot && piece.map !== undefined
        ? engine.houseAt({ map: piece.map, ...piece.spot })?.serial
        : undefined;

    function useDecoration(piece: Thing, by: Being): void {
      const how = redeedOf(piece);
      if (!how || !piece.spot) return;
      if (by.distanceTo(piece.spot) > how.reach) return by.tellCliloc(1019045); // I can't reach that.
      const house = houseOfPiece(piece);
      const may =
        house !== undefined &&
        ((houses()?.owns(by, house) ?? false) ||
          (how.placerToo && addons()?.placedBy(piece) === by.serial));
      if (!may) return by.tellCliloc(how.refuse);
      // Asked whether to re-deed it.
      redeedSheet(how.question).showThen(by, (answer) => {
        if (answer?.pressed !== 'confirm' || !piece.exists || !piece.spot) return;
        // Who may is asked again, of the house they stand in.
        const standing = engine.houseAt(by)?.serial;
        const placer = addons()?.placedBy(piece) === by.serial;
        if (
          standing === undefined ||
          standing !== houseOfPiece(piece) ||
          !((houses()?.owns(by, standing) ?? false) || placer)
        )
          return by.tellCliloc(1049784); // You can only re-deed this decoration if you are the house owner or originally placed the decoration.
        if (by.distanceTo(piece.spot) > 2) return by.tellCliloc(1019045);
        const kept = addons()?.takeOff(piece);
        if (!kept) return;
        const deed = by.give(kept.deed, 1);
        for (const [key, value] of Object.entries(kept.deedData ?? {})) deed?.set(key, value);
        engine.announce('house.addon.redeeded', {
          ...engine.describe(by),
          addon: kept.deed.replace(/ deed$/, ''),
          house: kept.house,
        });
        if (piece.kind === 'reward flaming head')
          store.set(
            'heads',
            heads().filter((serial) => serial !== piece.serial),
          );
      });
    }

    function chopped(by: Being, piece: Thing): void {
      if (piece.kind === 'reward stone ankh') return by.tellCliloc(500489); // You can't use an axe on that.
      useDecoration(piece, by);
    }

    // ---- the flaming head breathes --------------------------------------------

    const heads = (): number[] => store.get<number[]>('heads') ?? [];
    const lastAt = new Map<number, Required<Spot>>();
    onLogout((who) => void lastAt.delete(who.serial));
    const breathing = new Map<number, () => void>();
    /** In range, as a trap's: within so many paces, and at about its height. */
    const inReach = (head: Thing, at: Required<Spot>): boolean => {
      const spot = head.spot!;
      const z = spot.z ?? 0;
      return (
        z + 8 >= at.z &&
        at.z + 16 > z &&
        Math.abs(spot.x - at.x) <= 2 &&
        Math.abs(spot.y - at.y) <= 2
      );
    };

    onArrive((who) => {
      const list = heads();
      if (list.length === 0) return;
      const now = { map: who.map, x: who.x, y: who.y, z: who.z };
      const before = lastAt.get(who.serial);
      const near = list
        .map((serial) => shard.thing(serial))
        .filter(
          (head): head is Thing =>
            head !== undefined &&
            head.exists &&
            head.map === now.map &&
            head.spot !== undefined &&
            Math.abs(head.spot.x - now.x) <= 18 &&
            Math.abs(head.spot.y - now.y) <= 18,
        );
      if (near.length === 0) return void lastAt.delete(who.serial);
      lastAt.set(who.serial, now);
      if (who.dead || who.isStaff) return;
      for (const head of near) {
        if (!inReach(head, now) || (before && before.map === now.map && inReach(head, before)))
          continue;
        const looks = Object.values(HEADS).find((pair) =>
          (pair as readonly number[]).includes(head.graphic),
        );
        if (!looks) continue;
        engine.soundAt(
          { map: now.map, x: head.spot!.x, y: head.spot!.y, z: head.spot!.z ?? 0 },
          BREATH,
        );
        if (head.graphic !== looks[1]) engine.setGraphic(head, looks[1]);
        breathing.get(head.serial)?.();
        breathing.set(
          head.serial,
          after(2, () => {
            breathing.delete(head.serial);
            if (head.exists && head.graphic === looks[1]) engine.setGraphic(head, looks[0]);
          }),
        );
      }
    });

    // ---- for staff ------------------------------------------------------------------------------

    /** The program as this world has it: its settings, and every reward with whether the era has it. */
    function status(): VeteranRewardsStatus {
      return {
        enabled: mine.enabled,
        intervalDays: mine.interval,
        startingLevel: mine.startingLevel,
        statReward: mine.statReward && engine.era.atLeast('ml'),
        titles: mine.titles && engine.era.atLeast('hs'),
        years: [
          ...new Set(REWARDS.filter((one) => engine.era.atLeast(one.since)).map((one) => one.year)),
        ],
        rewards: REWARDS.map((one, i) => ({
          id: i,
          year: one.year,
          category: one.category,
          cliloc: one.cliloc,
          kind: one.what,
          since: one.since,
          publish: one.publish ?? null,
          ofEra: engine.era.atLeast(one.since),
          ...(one.hue !== undefined ? { hue: one.hue } : {}),
          ...(one.count !== undefined ? { count: one.count } : {}),
        })),
      };
    }

    /** A character's account in the program: its level, its choices, and what it may choose now. */
    function describe(who: Being): Record<string, unknown> {
      const { level, chosen, most } = rewardsOf(who);
      return {
        level,
        chosen,
        most,
        left: Math.max(0, most - chosen),
        statReward: who.saved['statReward'] === true,
        statRewardDue: mayHaveStatReward(who),
        titles: engine.era.atLeast('hs') && mine.titles ? titlesFor(level) : [],
        mayChoose: REWARDS.flatMap((one, i) =>
          mayHave(who, one) ? [{ id: i, kind: one.what, year: one.year }] : [],
        ),
      };
    }

    function staff(
      action: string,
      who: Being,
      body: Record<string, unknown> = {},
    ): string | { error: string } {
      if (!who.isPlayer || !who.account) return { error: 'That is no player of an account.' };
      if (action === 'chosen') {
        const count = body['chosen'];
        if (typeof count !== 'number' || !Number.isInteger(count) || count < 0)
          return { error: 'The count chosen is a whole number, nothing or more.' };
        store.set(`chosen:${who.account}`, count);
        return `${who.account} has chosen ${count} rewards.`;
      }
      if (action === 'give') {
        const id = body['reward'];
        const reward = typeof id === 'number' ? REWARDS[id] : undefined;
        if (!reward) return { error: 'Say the reward by its id, as GET /api/world lists them.' };
        if (!engine.era.atLeast(reward.since))
          return { error: `That reward is from ${reward.since} on.` };
        const made = give(who, reward);
        return made ? `Gave ${who.name} the ${reward.what}.` : { error: 'Their pack has no room.' };
      }
      if (action === 'offer') {
        openChoice(who);
        return `Showed ${who.name} the rewards.`;
      }
      if (action === 'stat') {
        if (!giveStatReward(who))
          return { error: 'They have had it, or it is not of this era or account age.' };
        return `${who.name}'s stat cap is ${who.statCap}.`;
      }
      if (action === 'titles') {
        const given = giveTitles(who);
        return `Gave ${who.name} ${given.length} veterans' titles.`;
      }
      return { error: 'Say the action: chosen, give, offer, stat or titles.' };
    }

    provide('veteran-rewards', {
      rewardsOf,
      openChoice,
      useDeed,
      useDecoration,
      chopped,
      status,
      describe,
      staff,
    } satisfies VeteranRewards);
  },
  {
    about:
      "Veterans' rewards: an account's rewards by its age, chosen from each era's lists (years one to fifteen and the twentieth, each reward from its publish), the skill veterans may hold, Mondain's Legacy's half-year stat reward, High Seas' veterans' titles, and the house decorations among the first years' rewards.",
    since: 'lbr',
  },
);
