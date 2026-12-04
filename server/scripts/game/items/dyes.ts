import { item, type Being, type Thing } from '@uojs/server/scripting';
import { hueSheet, pickHueThen, previews, windowKind } from '../_ui/index.ts';

/**
 * Dyes and dye tubs.
 *
 * Dyes (sold by weavers and tailors) are used on a dye tub to colour it: the
 * client's own hue picker opens (packet 0x95 both ways), and the tub takes
 * the colour chosen. A tub is used within a pace of it on something within a
 * pace too, which takes the tub's colour (sound 0x23E): clothing that is not
 * being worn (500861), bags, bag balls and backpacks, cloth, bolts of cloth and
 * bandages, and the metal kite shield; anything else will not take it
 * (1042083).
 *
 * The special tubs are veterans' rewards (game/features/veteran-rewards/index.ts),
 * and staff may hand them out too. Those of a veteran's first two years came
 * with the rewards themselves, before Age of Shadows (here from Lord
 * Blackthorn's Revenge, as the first ethereal mounts are); the runebook and
 * statuette tubs, of the fourth and fifth years, from Age of Shadows:
 * - the black dye tub, of black (hue 1) and not to be dyed again (1010092);
 * - the furniture dye tub, for furniture (the pieces in FURNITURE) and
 *   potion kegs, in the pack or locked down in a house one co-owns (501023,
 *   501022, 1048135);
 * - the leather dye tub, for leather and studded armour, not worn and not
 *   locked down; dyed with the leather colours;
 * - the runebook dye tub, for runebooks and runes not locked down
 *   (1049776), in the same colours;
 * - the special dye tub, dyed with the special colours;
 * - the statuette dye tub, for monster statuettes not
 *   locked down (1049779), and nothing else (1049778), in the leather colours.
 * From High Seas, the fifth year's metallic dye tub (Publish 69), for chain,
 * ring and plate armour not worn (1080393, 1080394), and metallic leather dye
 * tub (Publish 79), for leather as the leather tub; each in the metallic
 * colours.
 * A veteran's reward cloak, robe or dress takes no dye at all: the tub says it
 * will not.
 */

const TUB = 0x0fab;
const DYES = 0x0fa9;
const SOUND = 0x23e;

/** Clothing is worn on these layers; jewels and arms are not clothing. */
const CLOTHING_LAYERS = new Set([3, 4, 5, 6, 7, 10, 12, 13, 17, 19, 20, 22, 23, 24]);
/** What else takes a dye, by graphic: bags and backpacks, cloth, uncut cloth, bolts of cloth, bandages, and the metal kite shield. */
const DYABLE = new Set([
  0x0e75, 0x09b2, 0x0e76, 0x1766, 0x175d, 0x1767, 0x0f95, 0x0f96, 0x0f97, 0x0f98, 0x0f99, 0x0f9a,
  0x0f9b, 0x0f9c, 0x0e21, 0x1b74, 0x1b75,
  // Age of Shadows' small and large bag balls (game/items/bags.ts).
  0x2256, 0x2257,
  // Endless Journey's Mystical Polymorph Totem, either way (Publish 103: "Can be dyed with regular, pigment, and natural dyes").
  0xa276,
  0xa20b,
]);
/** The furniture a furniture dye tub dyes, and the potion keg. */
const FURNITURE = new Set([
  0x1218, 0x1219, 0x121a, 0x121b, 0x232a, 0x232b, 0x24cb, 0x24cc, 0x24cd, 0x24ce, 0x24cf, 0x24d0,
  0x24d1, 0x24d2, 0x24d3, 0x24d4, 0x09a9, 0x09aa, 0x0a2c, 0x0a30, 0x0a34, 0x0a38, 0x0a4d, 0x0a4f,
  0x0a51, 0x0a53, 0x0a97, 0x0a98, 0x0a99, 0x0a9a, 0x0a9b, 0x0a9c, 0x0a9d, 0x0a9e, 0x0b2c, 0x0b2d,
  0x0b2e, 0x0b2f, 0x0b30, 0x0b31, 0x0b32, 0x0b33, 0x0b34, 0x0b35, 0x0b49, 0x0b4a, 0x0b4b, 0x0b4c,
  0x0b4e, 0x0b4f, 0x0b50, 0x0b51, 0x0b52, 0x0b53, 0x0b54, 0x0b55, 0x0b56, 0x0b57, 0x0b58, 0x0b59,
  0x0b5a, 0x0b5b, 0x0b5c, 0x0b5d, 0x0b7c, 0x0b7d, 0x0b8f, 0x0b90, 0x0e3c, 0x0e3d, 0x0e3e, 0x0e3f,
  0x0e42, 0x0e43, 0x0e7d, 0x0e7e, 0x1940,
  // The 17th anniversary's marble bar (Publish 86: "partially hueable with furniture dye tubs"): its countertops and sinks.
  0x99c8,
  0x99c9, 0x99ca, 0x99cb, 0x9a14, 0x9a15, 0x9a16, 0x9a17, 0x9a18, 0x9a19,
  // Rising Tide's pirate chest (Publish 110: "Dyeable with regular, furniture, promo, and pigment dyes"), shut and open.
  0xa639,
  0xa63a, 0xa63b, 0xa63c,
]);
/** The leather colours, with their default, plain. */
const LEATHER_HUES: readonly [string, readonly number[]][] = [
  ['Dull Copper', [2419, 2420, 2421, 2422, 2423, 2424]],
  ['Shadow Iron', [2406, 2407, 2408, 2409, 2410, 2411, 2412]],
  ['Copper', [2413, 2414, 2415, 2416, 2417, 2418]],
  ['Bronze', [2414, 2415, 2416, 2417, 2418]],
  ['Golden', [2213, 2214, 2215, 2216, 2217, 2218]],
  ['Agapite', [2425, 2426, 2427, 2428, 2429, 2430]],
  ['Verite', [2207, 2208, 2209, 2210, 2211, 2212]],
  ['Valorite', [2219, 2220, 2221, 2222, 2223, 2224]],
  ['Reds', [2113, 2114, 2115, 2116, 2117, 2118]],
  ['Blues', [2119, 2120, 2121, 2122, 2123, 2124]],
  ['Greens', [2126, 2127, 2128, 2129, 2130]],
  ['Yellows', [2213, 2214, 2215, 2216, 2217, 2218]],
];
/** The special colours, with no default. */
const SPECIAL_HUES: readonly [string, readonly number[]][] = [
  ['Violet', [1230, 1231, 1232, 1233, 1234, 1235]],
  ['Tan', [1501, 1502, 1503, 1504, 1505, 1506, 1507, 1508]],
  ['Brown', [2012, 2013, 2014, 2015, 2016, 2017]],
  ['Dark Blue', [1303, 1304, 1305, 1306, 1307, 1308]],
  ['Forest Green', [1420, 1421, 1422, 1423, 1424, 1425, 1426]],
  ['Pink', [1619, 1620, 1621, 1622, 1623, 1624, 1625, 1626]],
  ['Red', [1640, 1641, 1642, 1643, 1644]],
  ['Olive', [2001, 2002, 2003, 2004, 2005]],
];

/** The metallic colours, thirteen runs of twelve (the last after a gap of six), with their default, plain. */
const METALLIC_HUES: readonly [string, readonly number[]][] = [
  ...Array.from({ length: 12 }, (_, i) => 2501 + i * 12),
  2651,
].map((first, i): [string, readonly number[]] => [
  `Metallic ${i + 1}`,
  Array.from({ length: 12 }, (_, j) => first + j),
]);

interface TubKind {
  /** What it dyes, and the words for choosing it and for what it will not dye. */
  dyes: 'dyables' | 'furniture' | 'leather' | 'runebooks' | 'statuettes' | 'metal';
  select: number;
  fail: number;
  /** Colours of its own to be dyed with, in place of the client's picker; whether plain is one of them. */
  hues?: { groups: readonly [string, readonly number[]][]; plain: boolean };
  redyable: boolean;
}

const TUBS: Readonly<Record<string, TubKind>> = {
  'dye tub': { dyes: 'dyables', select: 500859, fail: 1042083, redyable: true }, // Select the clothing to dye. / You can not dye that.
  'black dye tub': { dyes: 'dyables', select: 500859, fail: 1042083, redyable: false },
  'furniture dye tub': { dyes: 'furniture', select: 501019, fail: 501021, redyable: true }, // Select the furniture to dye. / That is not a piece of furniture.
  'leather dye tub': {
    dyes: 'leather',
    select: 1042416,
    fail: 1042418,
    hues: { groups: LEATHER_HUES, plain: true },
    redyable: true,
  }, // Select the leather item to dye. / You can only dye leather with this tub.
  'runebook dye tub': {
    dyes: 'runebooks',
    select: 1049774,
    fail: 1049775,
    hues: { groups: LEATHER_HUES, plain: true },
    redyable: true,
  }, // Target the runebook or runestone to dye / You can only dye runestones or runebooks with this tub.
  'special dye tub': {
    dyes: 'dyables',
    select: 500859,
    fail: 1042083,
    hues: { groups: SPECIAL_HUES, plain: false },
    redyable: true,
  },
  // A pirate's or a merchant's prize from High Seas (Publish 69): it dyes cloth white, and is not dyed again.
  'white cloth dye tub': { dyes: 'dyables', select: 500859, fail: 1042083, redyable: false },
  // The 13th anniversary's gift (High Seas, Publish 68.3), and one of the 20th's: it dyes leather white (1149900), and is not dyed again.
  'white leather dye tub': { dyes: 'leather', select: 1042416, fail: 1042418, redyable: false },
  'statuette dye tub': {
    dyes: 'statuettes',
    select: 1049777,
    fail: 1049778,
    hues: { groups: LEATHER_HUES, plain: true },
    redyable: true,
  }, // Target the statuette to dye / You can only dye veteran reward statuettes with this tub.
  // A fifth year's veteran rewards of High Seas: the metallic dye tub (Publish 69), for chain, ring and plate armour,
  // and the metallic leather dye tub (Publish 79), for leather and studded; each dyed with the metallic colours.
  'metallic dye tub': {
    dyes: 'metal',
    select: 1080393,
    fail: 1080394,
    hues: { groups: METALLIC_HUES, plain: true },
    redyable: true,
  }, // Select the metal item to dye. / You can only dye metal with this tub.
  'metallic leather dye tub': {
    dyes: 'leather',
    select: 1042416,
    fail: 1042418,
    hues: { groups: METALLIC_HUES, plain: true },
    redyable: true,
  },
};
/** Since when each special tub is: the first two years' rewards before Age of Shadows, the rest from it. */
const SINCE: Readonly<Record<string, 'lbr' | 'aos' | 'hs'>> = {
  'black dye tub': 'lbr',
  'furniture dye tub': 'lbr',
  'special dye tub': 'lbr',
  'leather dye tub': 'lbr',
  'runebook dye tub': 'aos',
  'statuette dye tub': 'aos',
  'white cloth dye tub': 'hs',
  'white leather dye tub': 'hs',
  'metallic dye tub': 'hs',
  'metallic leather dye tub': 'hs',
};
/** What a leather tub dyes though it is no leather armour, and a metallic tub though it is no metal armour, by kind. */
const LEATHER_TOO = new Set(['barbed whip', 'bladed whip', 'spiked whip']);
const METAL_TOO = new Set(['brass orrery']);
/** A veteran's reward cloak and robe, which take no dye. */
const UNDYABLE = new Set([
  'reward cloak',
  'reward robe',
  'reward dress',
  'reward gargish robe',
  'reward gargish fancy robe',
]);

const kindOf = (tub: Thing): TubKind | undefined =>
  TUBS[tub.kind ?? ''] ?? (tub.graphic === TUB && !tub.kind ? TUBS['dye tub'] : undefined);
/** Within a pace: carried by them, or lying beside them, or in something that lies beside them. */
const near = (by: Being, thing: Thing): boolean => {
  if (thing.holder) return thing.holder.is(by);
  let outer = thing;
  while (outer.container) outer = outer.container;
  return outer.spot !== undefined && outer.map === by.map && by.distanceTo(outer.spot) <= 1;
};
const worn = (thing: Thing): boolean => thing.holder !== undefined && thing.container === undefined;

/** Whether a thing is what a plain tub dyes (and so a natural dye too, game/crafting/staining.ts). */
export function dyable(thing: Thing): boolean {
  if (UNDYABLE.has(thing.kind ?? '')) return false;
  if (DYABLE.has(thing.graphic)) return true;
  // Clothing: worn on a clothing layer, and not armour.
  return (
    thing.wornOn !== undefined && CLOTHING_LAYERS.has(thing.wornOn) && thing.arms === undefined
  );
}

/** A holiday gift's own dyeing: undefined if it is none that takes this dye (game/features/holiday-gifts/items.ts). */
const holidayDye = (
  thing: Thing,
  by: Being,
  hue: number,
  how: 'tub' | 'furniture',
): boolean | undefined =>
  by.engine
    .service<{
      dyePlaced(thing: Thing, by: Being, hue: number, how: string): boolean | undefined;
    }>('holiday-gifts')
    ?.dyePlaced(thing, by, hue, how);

function useTub(tub: Thing, by: Being): void {
  const kind = kindOf(tub);
  if (!kind) return;
  if (!near(by, tub)) return by.tellCliloc(500446); // That is too far away.
  by.tellCliloc(kind.select);
  by.pickThen(
    (picked) => {
      const thing = picked?.thing;
      if (!thing || !tub.exists) return by.tellCliloc(kind.fail);
      if (!near(by, tub) || !near(by, thing)) return by.tellCliloc(500446); // That is too far away.
      const hue = tub.hue;
      const done = (): void => {
        thing.setHue(hue);
        by.sound(SOUND);
      };
      switch (kind.dyes) {
        case 'dyables': {
          // A veteran's wall banner is dyed whole, by a co-owner of its house (game/features/veteran-rewards/items-addons.ts).
          const banner = by.engine
            .service<{ dyePlaced(thing: Thing, by: Being, hue: number): boolean | undefined }>(
              'reward-addons',
            )
            ?.dyePlaced(thing, by, hue);
          if (banner !== undefined) return void (banner && by.sound(SOUND));
          // A heritage item's curtains are dyed piece by piece, by whoever may redeed them (game/features/heritage-items/items.ts).
          const curtain = by.engine
            .service<{ dyePlaced(thing: Thing, by: Being, hue: number): boolean | undefined }>(
              'heritage-items',
            )
            ?.dyePlaced(thing, by, hue);
          if (curtain !== undefined) return void (curtain && by.sound(SOUND));
          // A holiday gift that takes a tub's dye, in the pack or where it stands in a house (game/features/holiday-gifts/items.ts).
          const gift = holidayDye(thing, by, hue, 'tub');
          if (gift !== undefined) return void (gift && by.sound(SOUND));
          // An enhanced bandage takes no dye.
          if (thing.kind === 'enhanced bandage') return by.tellCliloc(kind.fail);
          if (!dyable(thing)) return by.tellCliloc(kind.fail);
          if (worn(thing)) return by.tellCliloc(500861); // Can't Dye clothing that is being worn.
          return done();
        }
        case 'leather': {
          // And from Endless Journey the Krampus encounter's whips (Publish 103: "dyeable with a leather dye tub").
          const leathery =
            ['Leather', 'Studded'].includes(by.engine.armourMaterial(thing.graphic) ?? '') ||
            LEATHER_TOO.has(thing.kind ?? '');
          if (!leathery) return by.tellCliloc(kind.fail);
          if (!thing.movable) return by.tellCliloc(1042419); // You may not dye leather items which are locked down.
          if (worn(thing)) return by.tellCliloc(500861);
          return done();
        }
        case 'metal': {
          // From Endless Journey a placed ship cannon too, by its ship's officers (game/world/cannons-items.ts; Publish 104).
          const cannon = by.engine
            .service<{ dyeCannon(thing: Thing, by: Being, hue: number): boolean | undefined }>(
              'cannons',
            )
            ?.dyeCannon(thing, by, hue);
          if (cannon !== undefined) return void (cannon && by.sound(SOUND));
          // And from Endless Journey the brass orrery (Publish 101: "can be dyed with a metallic dyetub").
          const metal =
            ['Chainmail', 'Ringmail', 'Plate'].includes(
              by.engine.armourMaterial(thing.graphic) ?? '',
            ) || METAL_TOO.has(thing.kind ?? '');
          if (!metal) return by.tellCliloc(kind.fail);
          if (worn(thing)) return by.tellCliloc(500861); // Can't Dye clothing that is being worn.
          return done();
        }
        case 'statuettes':
          if (thing.data['statuette'] === undefined) return by.tellCliloc(kind.fail);
          if (!thing.movable) return by.tellCliloc(1049779); // You cannot dye statuettes that are locked down.
          return done();
        case 'runebooks':
          if (thing.kind !== 'runebook' && thing.kind !== 'recall rune' && !by.engine.isRune(thing))
            return by.tellCliloc(kind.fail);
          if (!thing.movable) return by.tellCliloc(1049776); // You cannot dye runes or runebooks that are locked down.
          return done();
        case 'furniture': {
          // The Horn of Plenty's formal dining table is dyed whole, by a co-owner of its house (game/features/huntmaster/items.ts).
          const table = by.engine
            .service<{ dyeTable(thing: Thing, by: Being, hue: number): boolean | undefined }>(
              'huntmaster',
            )
            ?.dyeTable(thing, by, hue);
          if (table !== undefined) return void (table && by.sound(SOUND));
          // The 2017 holiday gift's jewelry box (game/features/holiday-gifts/items.ts).
          const gift = holidayDye(thing, by, hue, 'furniture');
          if (gift !== undefined) return void (gift && by.sound(SOUND));
          if (!FURNITURE.has(thing.graphic)) return by.tellCliloc(kind.fail);
          if (by.pack && thing.isWithin(by.pack)) return done();
          if (!thing.spot) return by.tellCliloc(1048135); // The furniture must be in your backpack to be painted.
          const house = by.engine.houseAt({ map: thing.map ?? 0, ...thing.spot });
          const houses = by.engine.service<{ coOwns(by: Being, house: number): boolean }>('houses');
          if (!house || !houses?.coOwns(by, house.serial)) return by.tellCliloc(501023); // You must be the owner to use this item.
          if (thing.movable) return by.tellCliloc(501022); // Furniture must be locked down to paint it.
          return done();
        }
      }
    },
    undefined,
    { ground: false },
  );
}

/** Colours a tub, by the client's hue picker or the tub's own colours. */
function dyeTub(tub: Thing, by: Being): void {
  const kind = kindOf(tub);
  if (!kind) return;
  if (!kind.redyable) return by.tellCliloc(tub.kind === 'black dye tub' ? 1010092 : 1042083); // You can not use this on a black dye tub.
  if (!kind.hues) return by.pickHue(tub.graphic, (hue) => tub.exists && tub.setHue(hue));
  const hues = tubHues(kind.hues);
  pickHueThen(
    by,
    { title: 'Choose a colour', hues, now: tub.hue, swatch: tub.graphic, kind: COLOUR_WINDOW },
    (hue) => {
      if (hue !== undefined && hues.includes(hue) && tub.exists) tub.setHue(hue);
    },
  );
}

const COLOUR_WINDOW = windowKind(0x7d42, import.meta.url, "a dye tub's colours");

/** A tub's own colours to choose from, each once, in the order of its runs; plain (0) last where it is one. */
const tubHues = (hues: NonNullable<TubKind['hues']>): number[] => [
  ...new Set(hues.groups.flatMap(([, run]) => run)),
  ...(hues.plain ? [0] : []),
];

previews(
  'dye tub colours',
  {
    leather: () =>
      hueSheet(
        {
          title: 'Choose a colour',
          hues: tubHues(TUBS['leather dye tub']!.hues!),
          swatch: TUB,
          now: 2414,
        },
        0,
      ),
    'special, the last page': () =>
      hueSheet(
        { title: 'Choose a colour', hues: tubHues(TUBS['special dye tub']!.hues!), swatch: TUB },
        9,
      ),
    metallic: () =>
      hueSheet(
        { title: 'Choose a colour', hues: tubHues(TUBS['metallic dye tub']!.hues!), swatch: TUB },
        0,
      ),
  },
  { description: "A dye tub's own colours, chosen with dyes used on it.", file: import.meta.url },
);

const tubs = Object.keys(TUBS).map((key) =>
  item(key, {
    graphic: TUB,
    ...(key === 'dye tub' ? { everyOne: true } : { since: SINCE[key] ?? 'aos' }),
    ...(key === 'black dye tub' ? { hue: 0x0001 } : {}),
    ...(key === 'white cloth dye tub' || key === 'white leather dye tub' ? { hue: 2498 } : {}),
    ...(key !== 'dye tub'
      ? {
          onCreate: (tub: Thing) => {
            tub.set('blessed', true);
            if (key === 'white leather dye tub') tub.set('cliloc', 1149900); // White Leather Dye Tub
            if (key === 'metallic dye tub') tub.set('cliloc', 1150067); // Metallic Dye Tub
            if (key === 'metallic leather dye tub') tub.set('cliloc', 1153495); // Metallic Leather Dye Tub
          },
        }
      : {}),
    onUse: useTub,
  }),
);

const dyes = item('dyes', {
  graphic: DYES,
  everyOne: true,
  onUse(_dyes, by) {
    by.tellCliloc(500856); // Select the dye tub to use the dyes on.
    by.pickThen(
      (picked) => {
        const tub = picked?.thing;
        if (!tub || !kindOf(tub)) return by.tellCliloc(500857); // Use this on a dye tub.
        if (!near(by, tub)) return by.tellCliloc(500446); // That is too far away.
        dyeTub(tub, by);
      },
      undefined,
      { ground: false },
    );
  },
});

export default [...tubs, dyes];
