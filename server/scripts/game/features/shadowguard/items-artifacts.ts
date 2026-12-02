import { item, type ItemScript, type Thing, type TooltipLine } from '@uojs/server/scripting';
import { dressArtifact } from '../../items/_artifacts.ts';
import type { Artifact } from '../../creatures/_paragon-artifacts.ts';
import { EODON_PROTECTIONS } from './_data.ts';
import { SLAYER_GROUPS } from '../../items/_slayers.ts';
import type { TalismanState } from '../../items/_talismans.ts';
import type { Talismans } from '../../items/talismans.ts';
import { SPELLBOOK } from '../../magic/spellbook.ts';

/**
 * Shadowguard's artifacts, from Time of Legends, which the last of Minax's
 * lieutenants on the Roof may give (game/features/shadowguard/index.ts). Publish
 * 90's sixteen ("These artifacts are available as rewards from completing
 * Shadowguard"), each made on the plain thing it is and given its name,
 * colour and properties as any artifact is (game/items/_artifacts.ts):
 *
 * - Anon's Boots, Shanty's Waders and Minax's Sandals (its Luck 150, and a
 *   resistance of chance three less); Ozymandias' Obi; Hawkwind's Robe;
 *   Jumu's Sacred Hide (a fur cape); Wamap's Bone Earrings and Grugor's
 *   Shield, each with a Protection against one of the Valley's creatures at
 *   random (forty in a hundred and sixty off its harm), Wamap's of any of
 *   seventeen.
 * - Halawa's Hunting Bow (an Eodon slayer), Lerei's Hunting Spear (a
 *   reptile slayer, poison), Moctapotl's Obsidian Sword and Balakai's Shaman
 *   Staff (a wild staff; in the gargoyle's make, a wand, which drops as it
 *   is).
 * - Anon's Spellbook (a dinosaur, Myrmidex or Eodon tribe slayer) and
 *   Juo'nar's Grimoire (a necromancer's, a super slayer at random), both
 *   blessed and empty; the Enchantress' Cameo (a talisman, a super slayer of
 *   six) and the Totem of the Tribe (a talisman).
 * - The Unstable Time Rift, a curio that shows the beginning of time.
 *
 * Its numbers, where the reference server's scripts and the game's own
 * pages differ, are the game's: Halawa's Damage Increase 60, Grugor's
 * energy 4 and its Protection at random, Anon's Spellbook's slayer of three,
 * the Wamap's Earrings of all seventeen protections, and Halawa's gargoyle's
 * make a soul glaive.
 *
 * Nine are altered into a gargoyle's at a soul forge (game/crafting/crafting.ts): the
 * boots, waders and sandals into talons, the obi into a half apron and the
 * hide into wing armour by a tailor; the shield, bow and spear into a
 * gargish wooden shield, a soul glaive and a dual pointed spear by a smith;
 * the earrings into a gargoyle's by a tinker. What they are carries over.
 */

type Own = Omit<Artifact, 'key' | 'graphic' | 'hues' | 'cliloc'> & {
  hue?: number;
  blessed?: boolean;
  /** Its other make: the gargoyle's it is altered into, and by which trade. */
  alter?: { to: string; trade: 'Tailoring' | 'Blacksmithy' | 'Tinkering' };
  /** A Protection, of so much, against one of the Valley's creatures at random. */
  protection?: number;
  /** A slayer of one of these at random. */
  slayers?: readonly string[];
};
const LASTING = 255;
const pick = <T>(from: readonly T[]): T => from[Math.floor(Math.random() * from.length)]!;

/** What a Protection is against, and how much it takes off: "~1_NAME~ Protection: +~2_val~%". */
export interface Protection {
  kinds: readonly string[];
  cliloc: number;
  amount: number;
}
export function protectionLines(thing: Thing): TooltipLine[] {
  const p = thing.data['protection'] as Protection | undefined;
  return p ? [{ cliloc: 1072387, args: `#${p.cliloc}\t${p.amount}` }] : [];
}

function artifact(
  key: string,
  graphic: number,
  cliloc: number,
  own: Own,
  more: Partial<ItemScript> = {},
): ReturnType<typeof item> {
  const made: Artifact = { key, graphic, cliloc, hues: [own.hue ?? 0], ...own };
  return item(key, {
    graphic,
    since: 'tol',
    ...more,
    tooltip: (thing) => [
      ...protectionLines(thing),
      ...((more.tooltip?.(thing) as TooltipLine[]) ?? []),
    ],
    onCreate(thing) {
      dressArtifact(thing, made);
      thing.set('tolArtifact', key);
      if (own.blessed) thing.set('blessed', true);
      if (own.slayers) thing.set('slayer', pick(own.slayers));
      if (own.protection) {
        const against = pick(EODON_PROTECTIONS);
        thing.set('protection', { ...against, amount: own.protection } satisfies Protection);
      }
      if (own.alter) {
        thing.set('alterTo', own.alter.to);
        thing.set('alterTrade', own.alter.trade);
      }
      more.onCreate?.(thing);
    },
  });
}

/** Minax's Sandals: one resistance three less, at random. */
const minaxResist = (thing: Thing): void => {
  const kind = pick(['physical', 'fire', 'cold', 'poison', 'energy'] as const);
  thing.set('resists', {
    ...((thing.data['resists'] as Record<string, number>) ?? {}),
    [kind]: -3,
  });
  // Altered into a gargoyle's, it keeps which it is (game/crafting/crafting.ts).
  thing.set('randomResist', true);
};

const talismans = (thing: Thing): Talismans | undefined =>
  thing.engine.service<Talismans>('talismans');
/** A talisman that does nothing of itself, with a slayer if it has one. */
const talisman = (slayers?: readonly string[]): Partial<ItemScript> => ({
  onUse: (thing, by) => talismans(thing)?.use(thing, by),
  onEquip: (thing, by) => talismans(thing)?.put(thing, by),
  onUnequip: (thing, by) => talismans(thing)?.takenOff(thing, by),
  onLook: (thing) => talismans(thing)?.look(thing),
  tooltip: (thing) => talismans(thing)?.tooltip(thing) ?? [],
  onCreate(thing) {
    const state: TalismanState = { maxCharges: 0, charges: 0, maxChargeTime: 0, chargeTime: 0 };
    if (slayers) state.slayer = pick(slayers);
    thing.set('talisman', state);
  },
});

/** The super slayers: every group's, as Juo'nar's Grimoire may have any. */
const SUPER_SLAYERS = SLAYER_GROUPS.map((group) => group.super.name);
/** The Enchantress' Cameo's six: "Arachnid, Demon, Elemental, Repond, Reptile, and Undead". */
const CAMEO_SLAYERS = [
  'arachnid doom',
  'exorcism',
  'elemental ban',
  'repond',
  'reptilian death',
  'silver',
];

const anonsBoots: Own = {
  hue: 1325,
  properties: { hitChance: -5, defendChance: 10 },
  durability: LASTING,
};
const shantysWaders: Own = { properties: { hitChance: 10, defendChance: -5 }, durability: LASTING };
const minaxsSandals: Own = {
  hue: 1645,
  properties: { luck: 150, lowerManaCost: 5, lowerReagentCost: 10 },
  durability: LASTING,
};
const ozymandiasObi: Own = {
  hue: 2105,
  properties: { strBonus: 10, stamBonus: 10, regenStam: 2 },
  durability: LASTING,
};
const jumusSacredHide: Own = {
  properties: { spellDamage: 5, castRecovery: 1, damageIncrease: 20, eaterPoison: 15 },
  baseResists: { fire: 5 },
  durability: LASTING,
};
const grugorsShield: Own = {
  properties: { strBonus: 10, stamBonus: 10, regenHits: 5, swingSpeed: 10 },
  skillBonuses: { Parrying: 10 },
  baseResists: { physical: 4, fire: 4, cold: 4, poison: 4, energy: 4 },
  protection: 60,
  durability: LASTING,
};
const halawasHuntingBow: Own = {
  slayer: 'eodon',
  properties: {
    hitLeechMana: 20,
    velocity: 60,
    hitChance: 20,
    swingSpeed: 45,
    damageIncrease: 60,
  },
  durability: LASTING,
};
const lereisHuntingSpear: Own = {
  slayer: 'reptilian death',
  properties: {
    hitCurse: 10,
    hitLeechMana: 80,
    hitChance: 20,
    swingSpeed: 30,
    damageIncrease: 60,
  },
  damageKinds: { poison: 100 },
  durability: LASTING,
};
const wamapsBoneEarrings: Own = { hue: 2955, protection: 40 };
const balakaisShamanStaff: Own = {
  properties: { mageWeapon: 0, spellChanneling: 1, enhancePotions: 25 },
  skillBonuses: { Meditation: 10 },
  durability: LASTING,
};

export default [
  artifact('anons boots', 0x170b, 1156295, {
    ...anonsBoots,
    alter: { to: 'anons boots gargoyle', trade: 'Tailoring' },
  }),
  artifact('anons boots gargoyle', 0x41d8, 1156295, anonsBoots),
  artifact('shantys waders', 0x1711, 1156296, {
    ...shantysWaders,
    alter: { to: 'shantys waders gargoyle', trade: 'Tailoring' },
  }),
  artifact('shantys waders gargoyle', 0x41d8, 1156296, shantysWaders),
  artifact(
    'minaxs sandals',
    0x170d,
    1156297,
    { ...minaxsSandals, alter: { to: 'minaxs sandals gargoyle', trade: 'Tailoring' } },
    { onCreate: minaxResist },
  ),
  artifact('minaxs sandals gargoyle', 0x41d8, 1156297, minaxsSandals, { onCreate: minaxResist }),
  artifact('ozymandias obi', 0x27a0, 1156298, {
    ...ozymandiasObi,
    alter: { to: 'ozymandias obi gargoyle', trade: 'Tailoring' },
  }),
  artifact('ozymandias obi gargoyle', 0x50d8, 1156298, ozymandiasObi),
  artifact('hawkwinds robe', 0x7816, 1156299, {
    properties: { regenMana: 2, spellDamage: 5, lowerManaCost: 10, lowerReagentCost: 10 },
    durability: LASTING,
  }),
  artifact('jumus sacred hide', 0x230a, 1156130, {
    ...jumusSacredHide,
    alter: { to: 'jumus sacred hide gargoyle', trade: 'Tailoring' },
  }),
  artifact('jumus sacred hide gargoyle', 0x457e, 1156130, jumusSacredHide),
  artifact('grugors shield', 0x1b7a, 1156129, {
    ...grugorsShield,
    alter: { to: 'grugors shield gargoyle', trade: 'Blacksmithy' },
  }),
  artifact('grugors shield gargoyle', 0x4200, 1156129, grugorsShield),
  artifact('halawas hunting bow', 0x27a5, 1156127, {
    ...halawasHuntingBow,
    alter: { to: 'halawas hunting bow gargoyle', trade: 'Blacksmithy' },
  }),
  artifact('halawas hunting bow gargoyle', 0x90a, 1156127, halawasHuntingBow),
  artifact('lereis hunting spear', 0xf62, 1156128, {
    ...lereisHuntingSpear,
    alter: { to: 'lereis hunting spear gargoyle', trade: 'Blacksmithy' },
  }),
  artifact('lereis hunting spear gargoyle', 0x904, 1156128, lereisHuntingSpear),
  artifact('wamaps bone earrings', 0x1087, 1156132, {
    ...wamapsBoneEarrings,
    alter: { to: 'wamaps bone earrings gargoyle', trade: 'Tinkering' },
  }),
  artifact('wamaps bone earrings gargoyle', 0x4213, 1156132, {
    ...wamapsBoneEarrings,
    durability: LASTING,
  }),
  artifact('mocapotls obsidian sword', 0x26ce, 1156131, {
    hue: 1932,
    properties: {
      hitHarm: 50,
      hitPhysicalArea: 50,
      hitLeechStam: 100,
      splintering: 20,
      swingSpeed: 40,
      damageIncrease: 75,
    },
    durability: LASTING,
  }),
  artifact('balakais shaman staff', 0x2d25, 1156125, balakaisShamanStaff),
  artifact('balakais shaman staff gargoyle', 0xdf2, 1156125, balakaisShamanStaff),
  artifact(
    'anons spellbook',
    0x0efa,
    1156344,
    {
      properties: { intBonus: 8, spellDamage: 15, lowerManaCost: 10, lowerReagentCost: 10 },
      skillBonuses: { Magery: 15 },
      slayers: ['dinosaur', 'myrmidex', 'eodon tribe'],
      blessed: true,
    },
    SPELLBOOK,
  ),
  artifact(
    'juonars grimoire',
    0x2253,
    1156300,
    {
      hue: 2500,
      properties: { intBonus: 8, spellDamage: 15, lowerManaCost: 10, lowerReagentCost: 10 },
      skillBonuses: { Necromancy: 15 },
      slayers: SUPER_SLAYERS,
      blessed: true,
    },
    SPELLBOOK,
  ),
  artifact(
    'enchantress cameo',
    0x2f5b,
    1156301,
    {
      hue: 1645,
      properties: { strBonus: 1, regenHits: 2, hitChance: 10, swingSpeed: 5, damageIncrease: 20 },
      durability: LASTING,
    },
    talisman(CAMEO_SLAYERS),
  ),
  artifact(
    'totem of the tribe',
    0x2f5a,
    1156294,
    { properties: { eaterDamage: 5, regenHits: 2, hitChance: 5, defendChance: 5 } },
    talisman(),
  ),
  item('unstable time rift', {
    graphic: 14068,
    since: 'tol',
    onCreate: (thing) => thing.set('cliloc', 1156320), // An Unstable Time Rift
    onUse(thing, by) {
      const where = thing.holder ?? thing.spot;
      if (where && by.distanceTo(where) <= 3) by.tellCliloc(1156321, thing); // *You peer into the Time Rift and see back to the very beginning of Time...*
    },
  }),
];
