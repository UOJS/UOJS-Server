import {
  item,
  type Being,
  type ItemKind,
  type ItemScript,
  type Thing,
} from '@uojs/server/scripting';
import { dressArtifact } from '../../items/_artifacts.ts';
import type { Artifact } from '../../creatures/_paragon-artifacts.ts';
import type { Statuettes } from '../../items/statuettes.ts';
import { COLLECTION_STATUETTES } from '../../items/statuettes-items.ts';
import spellbook from '../../magic/spellbook.ts';
import shepherdsCrook from '../../items/shepherds-crook.ts';

/**
 * What the Community Collections give their donors, from Mondain's Legacy on
 * (game/features/collections/index.ts gives them; _data.ts says for how many
 * points). Each is made on the plain thing it is, with its name by the
 * client's words, its colour and its properties in this server's keys
 * (game/items/_properties.ts), what its armour resists in place of its kind's, and its
 * condition, as an artifact is (game/items/_artifacts.ts). Those given in a colour of
 * the donor's choosing are made in their own and coloured as they are given.
 *
 * The Vesper Museum's: Odric's robe, Malabelle's dress, Baron Lenshire's
 * cloak and Adranath's sash; the museum's ring, necklace, bracelet and
 * earrings; Lord British's throne (a deed, game/housing/addons.ts); eleven
 * replica statuettes; Minax's armour, Keeonean's chain mail, the gypsy's
 * headdress, Nystul's hat and the jester's hat of chuckles; Clainin's
 * spellbook (a spellbook still); the order and chaos shields of Vesper;
 * Blackthorn's kryss, the Sword of Justice and Geoffrey's axe, each a super
 * slayer of one of five kinds at random; and the Shepherd's Crook of Humility,
 * a shepherd's crook still, for the Cloak of Humility's quest.
 *
 * The Moonglow Zoo's: the zoo members' cloak, robe, skirt, sash, boots and
 * hats; seven statues and nine statuettes; the royal zoo's leather, studded
 * and plate armour; and the For the Life of Britannia sash, for the quest.
 *
 * The Britain Library's: its friends' sash, hat, surcoat, pants, cloak,
 * doublet and skirt; its reading lantern (lit and put out from within two
 * paces) and reading chair; five books of quotes (which speak, as a
 * statuette does); its seven talismans (game/items/talismans-items.ts); a pair of
 * glasses for each section; and the special printing of "Virtue", for the
 * quest.
 *
 * The statuettes and the books of quotes are blessed, turned on by the owner
 * of the house they are in, and, locked down, say a line and make a sound as
 * someone comes near (game/items/statuettes.ts).
 */

type Own = Omit<Artifact, 'key' | 'graphic' | 'hues'> & {
  hue?: number;
  weight?: number;
  blessed?: true;
};

const LASTING = 255;
const RESISTS = (physical: number, fire: number, cold: number, poison: number, energy: number) => ({
  physical,
  fire,
  cold,
  poison,
  energy,
});
/** The super slayers one of the museum's weapons may be, one at random: all but the reptiles' and the fey's. */
const MUSEUM_SLAYERS = ['repond', 'silver', 'elemental ban', 'exorcism', 'arachnid doom'];

/** A reward made on a plain thing: its name, colour, properties and the rest, as an artifact's. */
function dressed(key: string, graphic: number, own: Own, more: Partial<ItemScript> = {}): ItemKind {
  const artifact: Artifact = { key, graphic, hues: [own.hue ?? 0], ...own };
  return item(key, {
    graphic,
    since: 'ml',
    ...more,
    onCreate(thing) {
      dressArtifact(thing, artifact);
      if (own.weight !== undefined) thing.set('weight', own.weight);
      if (own.blessed) thing.set('blessed', true);
      more.onCreate?.(thing);
    },
  });
}
const named = (key: string, graphic: number, cliloc: number, own: Partial<Own> = {}): ItemKind =>
  dressed(key, graphic, { cliloc, ...own });

// ---- the Vesper Museum ----

const museum: ItemKind[] = [
  named('odrics robe', 0x1f03, 1073250),
  named('malabelles dress', 0x1516, 1073251),
  named('baron lenshires cloak', 0x1515, 1073252),
  named('adranath', 0x1541, 1073253),
  named('vesper collection ring', 0x108a, 1073234),
  named('vesper collection necklace', 0x1088, 1073234),
  named('vesper collection bracelet', 0x1086, 1073234),
  named('vesper collection earrings', 0x1087, 1073234),
  named('gypsy headdress', 0x1544, 1073254, {
    baseResists: RESISTS(15, 20, 20, 15, 15),
    durability: 100,
  }),
  named('nystuls wizards hat', 0x1718, 1073255, {
    baseResists: RESISTS(10, 10, 10, 10, 25),
    properties: { lowerManaCost: 15 },
    durability: 100,
  }),
  named('jester hat of chuckles', 0x171c, 1073256, {
    baseResists: RESISTS(12, 12, 12, 12, 12),
    properties: { luck: 150 },
    durability: 100,
  }),
  named('minaxs armor', 0x1c02, 1073257, {
    hue: 0x453,
    baseResists: RESISTS(15, 5, 10, 15, 25),
    properties: { regenMana: 2, mageArmour: 1 },
    durability: 150,
  }),
  named('keeoneans chain mail', 0x13bf, 1073264, {
    hue: 0x84e,
    baseResists: RESISTS(15, 20, 15, 10, 15),
    properties: { regenHits: 3, nightSight: 1, mageArmour: 1 },
    durability: 150,
  }),
  named('vesper order shield', 0x1bc4, 1073258, {
    hue: 0x835,
    properties: { spellChanneling: 1, luck: 80, castSpeed: -1, hitChance: 15, defendChance: 15 },
    durability: 80,
  }),
  named('vesper chaos shield', 0x1bc3, 1073259, {
    hue: 0xfa,
    properties: { spellChanneling: 1, castRecovery: 2, castSpeed: 1, selfRepair: 1 },
    durability: 80,
  }),
  named('blackthorns kryss', 0x1401, 1073260, {
    hue: 0x5e5,
    properties: { swingSpeed: 25, damageIncrease: 50, useBestSkill: 1, hitLeechHits: 22 },
    durability: 80,
  }),
  named('sword of justice', 0x13b9, 1073261, {
    hue: 0x47e,
    properties: {
      spellChanneling: 1,
      castSpeed: -1,
      damageIncrease: 50,
      luck: 100,
      useBestSkill: 1,
      hitLowerAttack: 60,
    },
    durability: 80,
  }),
  named('geoffreys axe', 0xf45, 1073263, {
    hue: 0x21,
    properties: {
      strBonus: 10,
      hitChance: 15,
      damageIncrease: 40,
      luck: 150,
      useBestSkill: 1,
      hitLowerAttack: 60,
    },
    resists: { fire: 10 },
    durability: 80,
  }),
];
/** The three weapons are each a super slayer, at random, as they are made. */
for (const key of ['blackthorns kryss', 'sword of justice', 'geoffreys axe']) {
  const index = museum.findIndex((one) => one.key === key);
  const kind = museum[index]!;
  museum[index] = item(key, {
    ...kind.script,
    onCreate(thing) {
      kind.script.onCreate?.(thing);
      thing.set('slayer', MUSEUM_SLAYERS[Math.floor(Math.random() * MUSEUM_SLAYERS.length)]);
    },
  });
}

// Clainin's spellbook is a spellbook still: it opens, and takes scrolls.
const { everyOne: _bookEveryOne, alsoGraphics: _bookLooks, ...bookScript } = spellbook.script;
museum.push(
  dressed(
    'clainins spellbook',
    0xefa,
    {
      cliloc: 1073262,
      hue: 0x84d,
      properties: { spellChanneling: 1, regenMana: 3, luck: 80, lowerReagentCost: 15 },
    },
    bookScript,
  ),
);
// The replica of the Shepherd's Crook of Humility herds as any shepherd's crook does.
const {
  everyOne: _crookEveryOne,
  alsoGraphics: _crookLooks,
  ...crookScript
} = shepherdsCrook.script;
museum.push(dressed('shepherds crook of humility', 0xe81, { cliloc: 1075856 }, crookScript));

// ---- the Moonglow Zoo ----

const ROYAL = 0x109;
const royal = (
  key: string,
  graphic: number,
  cliloc: number,
  properties: Record<string, number>,
): ItemKind =>
  named(key, graphic, cliloc, {
    hue: ROYAL,
    baseResists: RESISTS(10, 10, 10, 10, 10),
    properties,
    durability: LASTING,
  });
const LEATHER = { manaBonus: 3, regenStam: 3, reflectPhysical: 10, lowerReagentCost: 15 };
const STUDDED = { hitsBonus: 2, manaBonus: 3, lowerManaCost: 10, mageArmour: 1 };
const PLATE = { luck: 100, defendChance: 10, mageArmour: 1 };
/** A statue of the zoo's: blessed, a stone, and silent. */
const statue = (key: string, graphic: number, cliloc: number): ItemKind =>
  named(key, graphic, cliloc, { weight: 1, blessed: true });

const zoo: ItemKind[] = [
  named('zoo member cloak', 0x1515, 1073221),
  named('zoo member robe', 0x1f03, 1073221),
  named('zoo member skirt', 0x1f01, 1073221),
  named('zoo member body sash', 0x1541, 1073221),
  named('zoo member thigh boots', 0x1711, 1073221),
  named('zoo member floppy hat', 0x1713, 1073221),
  named('zoo member bonnet', 0x1719, 1073221),
  statue('quagmire statue', 0x2614, 1073195),
  statue('bake kitsune statue', 0x2763, 1073189),
  statue('wolf statue', 0x25d3, 1073190),
  statue('changeling statue', 0x2d8a, 1073191),
  statue('reptalon statue', 0x2d95, 1073192),
  statue('polar bear statue', 0x20e1, 1073193),
  statue('snake statue', 0x25c2, 1073194),
  royal('royal zoo leather legs', 0x13cb, 1073222, LEATHER),
  royal('royal zoo leather gloves', 0x13c6, 1073222, LEATHER),
  royal('royal zoo leather gorget', 0x13c7, 1073222, LEATHER),
  royal('royal zoo leather arms', 0x13cd, 1073222, LEATHER),
  royal('royal zoo leather chest', 0x13cc, 1073222, LEATHER),
  royal('royal zoo leather female chest', 0x1c06, 1073222, LEATHER),
  royal('royal zoo studded legs', 0x13da, 1073223, STUDDED),
  royal('royal zoo studded gloves', 0x13d5, 1073223, STUDDED),
  royal('royal zoo studded gorget', 0x13d6, 1073223, STUDDED),
  royal('royal zoo studded arms', 0x13dc, 1073223, STUDDED),
  royal('royal zoo studded chest', 0x13db, 1073223, STUDDED),
  royal('royal zoo studded female chest', 0x1c02, 1073223, STUDDED),
  royal('royal zoo plate legs', 0x1411, 1073224, PLATE),
  royal('royal zoo plate gloves', 0x1414, 1073224, PLATE),
  royal('royal zoo plate gorget', 0x1413, 1073224, PLATE),
  royal('royal zoo plate arms', 0x1410, 1073224, PLATE),
  royal('royal zoo plate chest', 0x1415, 1073224, PLATE),
  royal('royal zoo plate female chest', 0x1c04, 1073224, PLATE),
  royal('royal zoo plate helm', 0x1412, 1073224, PLATE),
  named('for the life of britannia sash', 0x1541, 1075792),
];

// ---- the statuettes and the books of quotes, which speak ----

/** A statuette (or a book of quotes) of the collections': blessed, a stone (five for a book, ten for the zoo's special achievement), turned on and off by its house's owner. */
function speaking(key: string): ItemKind {
  const type = COLLECTION_STATUETTES.find((one) => one.key === key)!;
  const weight = key.endsWith('quotes') ? 5 : key === 'special achievement zoo statuette' ? 10 : 1;
  return item(key, {
    graphic: type.graphic,
    since: 'ml',
    onCreate(thing) {
      thing.set('cliloc', type.cliloc);
      thing.set('figure', key);
      thing.set('blessed', true);
      thing.set('artifact', true);
      thing.set('weight', weight);
      if (key === 'special achievement zoo statuette') thing.setHue(ROYAL);
    },
    onUse: (thing, by) => by.engine.service<Statuettes>('statuettes')?.use(thing, by),
    tooltip: (thing) => [{ cliloc: thing.data['turnedOn'] === true ? 502695 : 502696 }], // turned on / turned off
  });
}
const statuettes: ItemKind[] = COLLECTION_STATUETTES.map((one) => speaking(one.key));

// ---- the Britain Library ----

/** A pair of a section's glasses: elven glasses, lasting, with its resistances and properties. */
const glasses = (
  key: string,
  cliloc: number,
  hue: number,
  resists: ReturnType<typeof RESISTS>,
  properties: Record<string, number>,
): ItemKind =>
  named(key, 0x2fb8, cliloc, {
    ...(hue ? { hue } : {}),
    baseResists: resists,
    properties,
    durability: LASTING,
  });

/** The reading lantern, lit and put out from within two paces; it never burns out. */
const LANTERN_UNLIT = 0xa25;
const LANTERN_LIT = 0xa22;
function light(lantern: Thing, by: Being): void {
  const at =
    lantern.holder ?? (lantern.spot ? { map: lantern.map ?? by.map, ...lantern.spot } : undefined);
  if (!at || by.distanceTo(at) > 2) return;
  const lit = lantern.graphic === LANTERN_LIT;
  lantern.engine.setGraphic(lantern, lit ? LANTERN_UNLIT : LANTERN_LIT);
  const where = lantern.holder ?? { map: lantern.map ?? by.map, ...lantern.spot! };
  lantern.engine.soundAt(
    { map: where.map, x: where.x, y: where.y, z: where.z ?? 0 },
    lit ? 0x3be : 0x47,
  );
}

const library: ItemKind[] = [
  named('library friend body sash', 0x1541, 1073346),
  named('library friend feathered hat', 0x171a, 1073347),
  named('library friend surcoat', 0x1ffd, 1073348),
  named('library friend pants', 0x1539, 1073349),
  named('library friend cloak', 0x1515, 1073350),
  named('library friend doublet', 0x1f7b, 1073351),
  named('library friend skirt', 0x1537, 1073352),
  dressed(
    'library friend lantern',
    LANTERN_UNLIT,
    { cliloc: 1073339 },
    { alsoGraphics: [LANTERN_LIT], onUse: (lantern, by) => light(lantern, by) },
  ),
  named('library friend reading chair', 0x2deb, 1073340),
  glasses('mace and shield glasses', 1073381, 0x1dd, RESISTS(25, 10, 10, 10, 10), {
    strBonus: 10,
    dexBonus: 5,
    hitLowerDefend: 30,
  }),
  glasses('folded steel glasses', 1073380, 0x47e, RESISTS(20, 10, 10, 10, 10), {
    strBonus: 8,
    nightSight: 1,
    defendChance: 15,
  }),
  glasses('trades glasses', 1073362, 0, RESISTS(10, 10, 10, 10, 10), {
    strBonus: 10,
    intBonus: 10,
  }),
  glasses('glasses of the arts', 1073363, 0x73, RESISTS(10, 8, 8, 4, 10), {
    intBonus: 5,
    strBonus: 5,
    hitsBonus: 15,
  }),
  glasses('lyrical glasses', 1073382, 0x47f, RESISTS(10, 10, 10, 10, 10), {
    hitLowerDefend: 20,
    nightSight: 1,
    reflectPhysical: 15,
  }),
  glasses('anthropomorphist glasses', 1073379, 0x80, RESISTS(5, 5, 10, 20, 20), {
    hitsBonus: 5,
    regenMana: 3,
    reflectPhysical: 20,
  }),
  glasses('light of way glasses', 1073378, 0x256, RESISTS(10, 10, 10, 10, 10), {
    strBonus: 7,
    intBonus: 5,
    damageIncrease: 30,
  }),
  glasses('necromantic glasses', 1073377, 0x22d, RESISTS(0, 0, 0, 0, 0), {
    lowerManaCost: 15,
    lowerReagentCost: 30,
  }),
  glasses('wizards crystal glasses', 1073374, 0x2b0, RESISTS(5, 5, 5, 5, 5), {
    manaBonus: 10,
    regenMana: 3,
    spellDamage: 15,
  }),
  glasses('maritime glasses', 1073364, 0x581, RESISTS(3, 4, 30, 5, 3), {
    luck: 150,
    nightSight: 1,
    reflectPhysical: 20,
  }),
  glasses('treasures and trinkets glasses', 1073373, 0x5a6, RESISTS(10, 10, 10, 10, 10), {
    intBonus: 10,
    hitsBonus: 5,
    spellDamage: 10,
  }),
  glasses('poisoned glasses', 1073376, 0x113, RESISTS(10, 10, 10, 30, 10), {
    stamBonus: 3,
    regenStam: 4,
  }),
  named('special printing of virtue', 0xff2, 1075793),
];

export default [...museum, ...zoo, ...statuettes, ...library];
