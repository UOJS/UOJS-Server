import { item, type ItemScript, type Thing } from '@uojs/server/scripting';
import type { TalismanState } from '../../items/_talismans.ts';
import type { Talismans } from '../../items/talismans.ts';
import type { TreasureArtifacts } from './artifacts.ts';

/**
 * The treasure chests' own artifacts and finds of Publish 67 (August 2010),
 * within Stygian Abyss's years, and so from that expansion on. What each does
 * is game/features/treasure-maps/artifacts.ts; the three charged ones are Brittle
 * (they cannot be fortified, nor imbued with Durability).
 *
 * - The mana phasing orb (1116230), a talisman: fifty charges, half a minute
 *   to recharge; Lower Mana Cost 6, one of Hit Point, Mana or Stamina
 *   Regeneration 1, Defense or Hit Chance Increase 5, and one of Lower
 *   Reagent Cost 10, Damage Increase 15 or Spell Damage Increase 5.
 * - The surge shield (1116232), a bronze shield: fifty charges of a surge of
 *   one of hit point, stamina or mana regeneration; 5 more of one resistance,
 *   Hit Chance Increase 5 or Lower Mana Cost 4, Spell Channeling or Faster
 *   Casting 1; mostly of one colour, one time in ten another. It may be
 *   enhanced and, unlike other artifacts, imbued (the publish: "Enhanceable,
 *   Imbuable").
 * - The runed sash of warding (1116231), a body sash: fifty charges of a ward
 *   against weapons or against spells, as lasting as a thing can be.
 * - The forged pardon (1116234): a murder taken off its user's count.
 * - The creeping vine (1112401), a decoration of four looks that no gardener
 *   can grow.
 * (The tasty treat the chests also hold is the pets' treat of
 *   game/quests/sa-quest-items.ts.)
 */

const random = (n: number): number => Math.floor(Math.random() * n);
const pick = <T>(list: readonly T[]): T => list[random(list.length)]!;

/** How many charges the charged ones are found with. */
export const TREASURE_CHARGES = 50;
/** The orb's half minute to recharge. */
const ORB_RECHARGE = 30;
const LASTING = 255;

const service = (thing: Thing): TreasureArtifacts | undefined =>
  thing.engine.service<TreasureArtifacts>('treasure-artifacts');
const talismans = (thing: Thing): Talismans | undefined =>
  thing.engine.service<Talismans>('talismans');

/** A charged artifact's charges, for its tooltip. */
const chargesLine = (thing: Thing): { cliloc: number; args: string } => ({
  cliloc: 1060741, // charges: ~1_val~
  args: String(Number(thing.data['charges'] ?? 0)),
});

const orb: ItemScript = {
  graphic: 0x1096,
  hue: 1165,
  since: 'sa',
  onCreate(thing) {
    thing.set('cliloc', 1116230); // Mana Phasing Orb
    thing.set('artifact', true);
    thing.set('properties', {
      brittle: 1,
      lowerManaCost: 6,
      [pick(['regenHits', 'regenMana', 'regenStam'])]: 1,
      [pick(['defendChance', 'hitChance'])]: 5,
      ...pick([{ lowerReagentCost: 10 }, { damageIncrease: 15 }, { spellDamage: 5 }]),
    });
    const state: TalismanState = {
      maxCharges: TREASURE_CHARGES,
      charges: TREASURE_CHARGES,
      maxChargeTime: ORB_RECHARGE,
      chargeTime: 0,
      phasing: true,
    };
    thing.set('talisman', state);
  },
  onUse: (thing, by) => talismans(thing)?.use(thing, by),
  onEquip: (thing, by) => talismans(thing)?.put(thing, by),
  onUnequip(thing, by) {
    talismans(thing)?.takenOff(thing, by);
    service(thing)?.endPhase(by);
  },
  tooltip: (thing) => talismans(thing)?.tooltip(thing) ?? [],
};

const shield: ItemScript = {
  graphic: 0x1b72,
  since: 'sa',
  onCreate(thing) {
    thing.set('cliloc', 1116232); // Surge Shield
    thing.setHue(Math.random() < 0.9 ? 2125 : 448);
    thing.set('artifact', true);
    thing.set('imbuable', true);
    thing.set('resists', { [pick(['physical', 'fire', 'cold', 'poison', 'energy'])]: 5 });
    thing.set('properties', {
      brittle: 1,
      ...pick([{ hitChance: 5 }, { lowerManaCost: 4 }]),
      ...pick([{ spellChanneling: 1 }, { castSpeed: 1 }]),
    });
    thing.set('surge', pick(['hits', 'stam', 'mana']));
    thing.set('charges', TREASURE_CHARGES);
  },
  onUse: (thing, by) => service(thing)?.surge(thing, by),
  tooltip: (thing) => [chargesLine(thing)],
};

const sash: ItemScript = {
  graphic: 0x1541,
  hue: 1157,
  since: 'sa',
  onCreate(thing) {
    thing.set('cliloc', 1116231); // Runed Sash of Warding
    thing.set('artifact', true);
    thing.set('properties', { brittle: 1 });
    thing.set('ward', Math.random() < 0.5 ? 'weapon' : 'spell');
    thing.set('charges', TREASURE_CHARGES);
    thing.set('hits', LASTING);
    thing.set('maxHits', LASTING);
  },
  onUse: (thing, by) => service(thing)?.ward(thing, by),
  tooltip: (thing) => [
    chargesLine(thing),
    { cliloc: thing.data['ward'] === 'spell' ? 1116173 : 1116172 }, // Spell / Weapon Damage Reduction: 10%
  ],
};

export default [
  item('mana phasing orb', orb),
  item('surge shield', shield),
  item('runed sash of warding', sash),
  item('forged pardon', {
    graphic: 0x2831,
    hue: 1177,
    since: 'sa',
    onCreate: (thing) => thing.set('cliloc', 1116234), // Forged Pardon
    onUse: (thing, by) => service(thing)?.pardon(thing, by),
  }),
  item('creeping vine', {
    graphic: 0x4792,
    alsoGraphics: [0x4793, 0x4794, 0x4795],
    since: 'sa',
    onCreate(thing) {
      thing.set('cliloc', 1112401); // Creeping Vine
      thing.set('artifact', true);
      const look = 0x4792 + random(4);
      if (thing.graphic !== look) thing.engine.setGraphic(thing, look);
    },
  }),
];
