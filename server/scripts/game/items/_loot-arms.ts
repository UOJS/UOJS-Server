import type { Engine, Spot } from '@uojs/server/scripting';

/**
 * The arms, hats and jewels loot is made of, era by era, each kind by the
 * graphic it is made with. A weapon, a ranged weapon, an armour or hat, a
 * shield or a jewel is picked, each kind alike, from the lists of the game's
 * era: before Age of Shadows the
 * first ones; from it on, with what it added (the scythe, the bone harvester,
 * the composite bow, the chaos and order shields, the flower garland and the
 * bear and deer masks); from Samurai Empire on, and only where the body lies
 * on Tokuno, Samurai Empire's arms and hats besides; from Mondain's Legacy
 * on, where the body lies in one of its dungeons (a region of the sort
 * 'mondain' among those below: not Heartwood), Mondain's Legacy's elven
 * weapons, bows and armour in place of Samurai Empire's; from Stygian Abyss
 * on, where the body lies on Ter Mur, the gargoyles' own: nine weapons, the
 * three thrown ones, the plate, stone and leather pieces with the necklace
 * and earrings, five shields, the ring and the bracelet. (The game lists
 * Mondain's Legacy's clothing for its dungeons too, and the gargoyles' cloth
 * for Ter Mur, but no creature's loot is ever clothing. Its own rule gives
 * the gargoyles' arms half the time anywhere but Tokuno and Mondain's
 * Legacy's dungeons as well as on Ter Mur, which reads as a slip and is not
 * followed: they are Ter Mur's, as the elves' are their dungeons'.)
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it (magic-items.ts, magic-items-pre-aos.ts).
 */

/** The weapons of every era. */
const WEAPONS = [
  0x0f49, // axe
  0x0f47, // battle axe
  0x0f4b, // double axe
  0x0f45, // executioner's axe
  0x0f43, // hatchet
  0x13fb, // large battle axe
  0x1443, // two-handed axe
  0x13b0, // war axe
  0x13b4, // club
  0x0f5c, // mace
  0x143b, // maul
  0x1439, // war hammer
  0x1407, // war mace
  0x0f4d, // bardiche
  0x143e, // halberd
  0x0f62, // spear
  0x1403, // short spear
  0x0e87, // pitchfork
  0x1405, // war fork
  0x0df0, // black staff
  0x13f8, // gnarled staff
  0x0e89, // quarter staff
  0x0f5e, // broadsword
  0x1441, // cutlass
  0x13ff, // katana
  0x1401, // kryss
  0x0f61, // longsword
  0x13b6, // scimitar
  0x13b9, // viking sword
  0x0e86, // pickaxe
  0x143d, // hammer pick
  0x13f6, // butcher knife
  0x0ec3, // cleaver
  0x0f52, // dagger
  0x0ec4, // skinning knife
  0x0e81, // shepherd's crook
];
/** The weapons Age of Shadows added. */
const AOS_WEAPONS = [
  0x26ba, // scythe
  0x26bb, // bone harvester
  0x26bc, // scepter
  0x26bd, // bladed staff
  0x26be, // pike
  0x26bf, // double bladed staff
  0x26c0, // lance
  0x26c1, // crescent blade
  0x13e3, // smithy hammer
  0x0fb5, // sledge hammer
];
/** Of the weapons above, those that look like a plain tool: what loot makes of them is marked as the weapon (`asWeapon`). */
export const TOOL_WEAPONS: ReadonlySet<number> = new Set([0x13e3, 0x0fb5]);
/** The weapons Samurai Empire added. */
const SE_WEAPONS = [
  0x27a8, // bokuto
  0x27a9, // daisho
  0x27ad, // kama
  0x27a7, // lajatang
  0x27a2, // no-dachi
  0x27ae, // nunchaku
  0x27af, // sai
  0x27ab, // tekagi
  0x27a3, // tessen
  0x27a6, // tetsubo
  0x27a4, // wakizashi
];
/** The ranged weapons of every era, and those Age of Shadows and Samurai Empire added. */
const RANGED = [0x13b2, 0x0f50, 0x13fd]; // bow, crossbow, heavy crossbow
const AOS_RANGED = [0x26c2, 0x26c3]; // composite bow, repeating crossbow
const SE_RANGED = [0x27a5]; // yumi
/** The armour of every era. */
const ARMOUR = [
  0x144e, // bone arms
  0x144f, // bone chest
  0x1450, // bone gloves
  0x1452, // bone legs
  0x1451, // bone helm
  0x13bf, // chain chest
  0x13be, // chain legs
  0x13bb, // chain coif
  0x140c, // bascinet
  0x1408, // close helm
  0x140a, // helmet
  0x140e, // norse helm
  0x1f0b, // orc helm
  0x1c06, // female leather chest
  0x13cd, // leather arms
  0x1c0a, // leather bustier
  0x13cc, // leather chest
  0x13c6, // leather gloves
  0x13c7, // leather gorget
  0x13cb, // leather legs
  0x1c00, // leather shorts
  0x1c08, // leather skirt
  0x1db9, // leather cap
  0x1c04, // female plate chest
  0x1410, // plate arms
  0x1415, // plate chest
  0x1414, // plate gloves
  0x1413, // plate gorget
  0x1412, // plate helm
  0x1411, // plate legs
  0x13ee, // ringmail arms
  0x13ec, // ringmail chest
  0x13eb, // ringmail gloves
  0x13f0, // ringmail legs
  0x1c02, // female studded chest
  0x13dc, // studded arms
  0x1c0c, // studded bustier
  0x13db, // studded chest
  0x13d5, // studded gloves
  0x13d6, // studded gorget
  0x13da, // studded legs
];
/** The armour Samurai Empire added. */
const SE_ARMOUR = [
  0x2774, // chain hatsuburi
  0x27c6, // leather do
  0x278a, // leather haidate
  0x277e, // leather hiro sode
  0x2776, // leather jingasa
  0x277a, // leather mempo
  0x278e, // leather ninja hood
  0x2793, // leather ninja jacket
  0x2792, // leather ninja mitts
  0x2791, // leather ninja pants
  0x2786, // leather suneate
  0x2778, // decorative plate kabuto
  0x2777, // heavy plate jingasa
  0x2781, // light plate jingasa
  0x2785, // plate battle kabuto
  0x277d, // plate do
  0x278d, // plate haidate
  0x2775, // plate hatsuburi
  0x2780, // plate hiro sode
  0x2779, // plate mempo
  0x2788, // plate suneate
  0x2784, // small plate jingasa
  0x2789, // standard plate kabuto
  0x27c7, // studded do
  0x278b, // studded haidate
  0x277f, // studded hiro sode
  0x279d, // studded mempo
  0x27d2, // studded suneate
];
/** The shields of every era, and those Age of Shadows added. */
const SHIELDS = [
  0x1b72, // bronze shield
  0x1b73, // buckler
  0x1b76, // heater shield
  0x1b7b, // metal shield
  0x1b74, // metal kite shield
  0x1b78, // wooden kite shield
  0x1b7a, // wooden shield
];
const AOS_SHIELDS = [0x1bc3, 0x1bc4]; // chaos shield, order shield
/** The hats of every era, and those Age of Shadows and Samurai Empire added. */
const HATS = [
  0x1544, // skull cap
  0x1540, // bandana
  0x1713, // floppy hat
  0x1715, // cap
  0x1714, // wide-brim hat
  0x1717, // straw hat
  0x1716, // tall straw hat
  0x1718, // wizard's hat
  0x1719, // bonnet
  0x171a, // feathered hat
  0x171b, // tricorne hat
  0x171c, // jester hat
  0x141b, // orc mask
  0x154b, // tribal mask
];
const AOS_HATS = [0x2306, 0x1545, 0x1547]; // flower garland, bear mask, deer mask
const SE_HATS = [0x278f, 0x2798]; // cloth ninja hood, kasa
/** The weapons, ranged weapons and armour Mondain's Legacy added, found only in its dungeons. */
const ML_WEAPONS = [
  0x2d21, // assassin spike
  0x2d24, // diamond mace
  0x2d35, // elven machete
  0x2d20, // elven spellblade
  0x2d22, // leafblade
  0x2d28, // ornate axe
  0x2d33, // radiant scimitar
  0x2d32, // rune blade
  0x2d2f, // war cleaver
  0x2d25, // wild staff
];
const ML_RANGED = [0x2d1e, 0x2d2b]; // elven composite longbow, magical shortbow
const ML_ARMOUR = [
  0x2b6e, // circlet
  0x2b70, // gemmed circlet
  0x2fca, // leaf tonlet
  0x2b71, // raven helm
  0x2b6f, // royal circlet
  0x2b72, // vulture helm
  0x2b73, // winged helm
  0x2fc8, // leaf arms
  0x2fc5, // leaf chest
  0x2fc6, // leaf gloves
  0x2fc7, // leaf gorget
  0x2fc9, // leaf legs
  0x2b6c, // woodland arms
  0x2b67, // woodland chest
  0x2b6a, // woodland gloves
  0x2b69, // woodland gorget
  0x2b6b, // woodland legs
  0x2b74, // hide chest
  0x2b75, // hide gloves
  0x2b76, // hide gorget
  0x2b78, // hide pants
  0x2b77, // hide pauldrons
];
/** Stygian Abyss's: the gargoyles' weapons (disc mace, talwar, shortblade, dual pointed spear, glass staff, stone war sword, dual short axes, glass sword, dagger). */
const SA_WEAPONS = [0x0903, 0x0908, 0x0907, 0x0904, 0x0905, 0x0900, 0x08fd, 0x090c, 0x0902];
/** Their thrown weapons: the boomerang, the cyclone and the soul glaive. */
const SA_RANGED = [0x08ff, 0x0901, 0x090a];
/** Their armour (the males' leather, stone and plate chest, legs, arms and kilt, the necklace and the earrings). */
const SA_ARMOUR = [
  0x0304, 0x0306, 0x0302, 0x0311, 0x0286, 0x028a, 0x0284, 0x0288, 0x030a, 0x030e, 0x0308, 0x030c,
  0x4210, 0x4213,
];
/** Their shields (chaos, kite, order, wooden, large stone) and jewels (the ring and the bracelet). */
const SA_SHIELDS = [0x4228, 0x4201, 0x422a, 0x4200, 0x4205];
export const SA_JEWELS = [0x4212, 0x4211];
/** Ter Mur's map, where the gargoyles' arms are found. */
const TER_MUR = 5;

/** Mondain's Legacy's dungeons, by their regions' names: where its arms are found. */
const ML_REGIONS: ReadonlySet<string> = new Set([
  'Twisted Weald',
  'Sanctuary',
  'Prism of Light',
  'TheCitadel',
  'Bedlam',
  'Blighted Grove',
  'Painted Caves',
  'Palace of Paroxysmus',
  'Labyrinth',
]);

/** Whether a spot is in one of Mondain's Legacy's dungeons, in a world of that era or after. */
export function inMondain(engine: Engine, spot: Spot | undefined): boolean {
  if (!spot || !engine.era.atLeast('ml')) return false;
  const place = engine.placeAt(spot);
  return place?.type === 'mondain' && ML_REGIONS.has(place.name);
}

/** The jewels: gold and silver rings and bracelets. */
export const JEWELS = [0x108a, 0x1086, 0x1f09, 0x1f06];

/**
 * The instruments a creature's loot may hold, by kind: drums, a harp, a lap harp, a lute and the
 * two tambourines in every era, and from Samurai Empire on the bamboo flute besides.
 */
export function lootInstruments(engine: Engine): readonly string[] {
  const all = ['drums', 'harp', 'lap harp', 'lute', 'tambourine', 'tambourine tassel'];
  return engine.era.atLeast('se') ? [...all, 'bamboo flute'] : all;
}

/** Tokuno's map. */
const TOKUNO = 4;

/** What loot may be made of, by sort: hats apart from the armour they are drawn with. */
export interface LootArms {
  weapon: number[];
  ranged: number[];
  armour: number[];
  hat: number[];
  shield: number[];
  jewel: number[];
}

/**
 * The lists for the game's era, for a body lying where `into` is (`tokuno`
 * false for what is never Samurai Empire's or Mondain's Legacy's, a treasure
 * chest's arms; `spot`, where it lies, for Mondain's Legacy's dungeons). Arms
 * the content does not know as such are left out, so that what is made is
 * always what it is meant to be.
 */
export function lootArms(
  engine: Engine,
  map: number | undefined,
  tokuno = true,
  spot?: Spot,
): LootArms {
  const aos = engine.era.atLeast('aos');
  // Mondain's Legacy's arms in its dungeons come before Samurai Empire's, which are then not drawn.
  const ml = tokuno && inMondain(engine, spot);
  const se = !ml && engine.era.atLeast('se') && tokuno && map === TOKUNO;
  // Stygian Abyss's on Ter Mur alone.
  const sa = tokuno && engine.era.atLeast('sa') && map === TER_MUR;
  const known = engine.armsGraphics();
  const of = (list: readonly number[], kinds: readonly number[]): number[] => {
    const there = new Set(kinds);
    return list.filter((graphic) => there.has(graphic));
  };
  return {
    weapon: of(
      [
        ...WEAPONS,
        ...(aos ? AOS_WEAPONS : []),
        ...(se ? SE_WEAPONS : []),
        ...(ml ? ML_WEAPONS : []),
        ...(sa ? SA_WEAPONS : []),
      ],
      known.weapons,
    ),
    ranged: of(
      [
        ...RANGED,
        ...(aos ? AOS_RANGED : []),
        ...(se ? SE_RANGED : []),
        ...(ml ? ML_RANGED : []),
        ...(sa ? SA_RANGED : []),
      ],
      known.ranged,
    ),
    armour: of(
      [...ARMOUR, ...(se ? SE_ARMOUR : []), ...(ml ? ML_ARMOUR : []), ...(sa ? SA_ARMOUR : [])],
      known.armour,
    ),
    hat: [...HATS, ...(aos ? AOS_HATS : []), ...(se ? SE_HATS : [])],
    shield: of([...SHIELDS, ...(aos ? AOS_SHIELDS : []), ...(sa ? SA_SHIELDS : [])], known.shields),
    jewel: [...JEWELS, ...(sa ? SA_JEWELS : [])],
  };
}
