import { item, type ItemScript, type Thing } from '@uojs/server/scripting';
import { dressArtifact } from '../../items/_artifacts.ts';
import { EMPTY_SOULBINDER, tierOf } from './_data.ts';
import type { ForsakenFoes } from './index.ts';

/**
 * Endless Journey's Forsaken Foes (Publish 106, 17 September 2019) and what
 * comes of it (game/features/forsaken-foes/index.ts):
 *
 * - **The ethereal soulbinder** (1159167), a glassblower's of twenty sand
 *   and five ethereal sand: carried at the top of the pack, it takes in the
 *   soul of a Soulbound creature its bearer (or their pet) kills. Its soul is
 *   told in its tooltip ("Contains a ~1_TYPE~ Soul", 1159178, or "An Empty
 *   Soulbinder", 1159177) and its colour.
 * - **The Ethereal Soulcleanser** (1159196), the Fellowship's chest beside
 *   its Adept: a filled soulbinder dropped on it is cleansed for Fellowship
 *   Silver.
 * - **The Fellowship Shop's rewards**: the Tincture of Silver of the
 *   Fellowship (1155619), which for an hour makes a weapon, spellbook or
 *   instrument strike Soulbound creatures for 200% more (1155621, "Soulbound
 *   Creatures", 1159252) and its bearer answered by the reponds as a silver
 *   slayer's ("Repond Vulnerability", 1159253); Admiral Jack's Pumpkin Spice
 *   Ale (1159230), held, of spell channeling; the Exploding Jack o' Lantern
 *   (1159220), blessed, thrown at another player for fun; and the title deeds
 *   of Ensign, Commander and Captain (1159214 to 1159216, "This title is
 *   obtained from the Forsaken Foes event", 1159217). (The Jack o' Lantern
 *   Helm is the catalogue's, made lasting; the pumpkin cannon is game/world/cannons-items.ts's,
 *   the pumpkin rowboat game/world/boats-items.ts's.)
 * - **The sea bosses' new drops**: the Hungry Coconut Crab Statuette
 *   (1159221), which a player redeems for a tame hungry coconut crab ("Pet
 *   that will eat leather, can be trained up to 2 slots"); the Captain's
 *   Hearty Rum, named for one of the shard's ships (1159231, "An Unknown Ship"
 *   if it has none), held, of spell channeling; and Leurocian's Mempo of
 *   Fortune (1071460), luck 300 and a point of mana regeneration.
 * - **What the tailoring recipes 1100 to 1111 make** that is not the plain
 *   belt, collar, cowl or hood: the crimson mace, sword and dagger belts
 *   ("decorative, cannot store a weapon"; the Crimson Cincture's dexterity 5,
 *   hit points 10 and hit point regeneration 2), the elegant collar of
 *   fortune (the mempo's), the mage's hood of scholarly insight (the Scholar's
 *   Halo's) and the cowl of the mace & shield (the Mace & Shield Glasses').
 */

const foes = (thing: Thing): ForsakenFoes | undefined =>
  thing.engine.service<ForsakenFoes>('forsaken-foes');

function named(key: string, graphic: number, cliloc: number, more: Partial<ItemScript> = {}) {
  return item(key, {
    graphic,
    since: 'ej',
    ...more,
    onCreate(thing) {
      thing.set('cliloc', cliloc);
      if (more.hue !== undefined) thing.setHue(more.hue);
      more.onCreate?.(thing);
    },
    onLook: more.onLook ?? ((thing) => ({ cliloc: Number(thing.data['cliloc'] ?? cliloc) })),
  });
}

const LASTING = 255;
/** An artifact of its look, with what it gives and resists (its resists in place of its look's). */
function piece(
  key: string,
  graphic: number,
  cliloc: number,
  own: {
    hue?: number;
    properties?: Record<string, number>;
    baseResists?: Record<string, number>;
    durability?: number;
    since?: 'ml' | 'ej';
  },
  more: Partial<ItemScript> = {},
) {
  return item(key, {
    graphic,
    gargoyles: false,
    since: own.since ?? 'ej',
    ...more,
    onCreate(thing) {
      dressArtifact(thing, {
        key,
        graphic,
        cliloc,
        hues: [own.hue ?? 0],
        ...(own.properties ? { properties: own.properties } : {}),
        ...(own.baseResists ? { baseResists: own.baseResists } : {}),
        ...(own.durability ? { durability: own.durability } : {}),
      });
    },
    onLook: (thing) => ({ cliloc: Number(thing.data['cliloc'] ?? cliloc) }),
  });
}

const CINCTURE = { dexBonus: 5, hitsBonus: 10, regenHits: 2 };
const LEATHER = { material: 'Leather', meditation: 0 } as const;

export default [
  // ---- the soulbinder and the soulcleanser ------------------------------------------------------
  named('ethereal soulbinder', 0xa1e7, 1159167, {
    tooltip(binder) {
      const tier = tierOf(Number(binder.data['soul'] ?? 0));
      return tier
        ? [{ cliloc: 1159178, args: `#${tier.cliloc}` }] // Contains a ~1_TYPE~ Soul
        : [{ cliloc: EMPTY_SOULBINDER }]; // An Empty Soulbinder
    },
  }),
  named('ethereal soulcleanser', 0x2df4, 1159196, {
    hue: 2591,
    onCreate: (cleanser) => cleanser.setFixed(true),
    onReceive: (cleanser, given, by) => foes(cleanser)?.cleanse(cleanser, given, by) ?? false,
  }),

  // ---- the Fellowship Shop's ----------------------------------------------------------------------
  named('soulbound tincture of silver', 0x183b, 1155619, {
    hue: 1900,
    onCreate: (tincture) => tincture.set('blessed', true),
    onUse: (tincture, by) => foes(tincture)?.useTincture(tincture, by),
    tooltip: () => [
      { cliloc: 1155620 }, // When Applied:
      { cliloc: 1155621, args: '#1159252' }, // 200% Damage Increase towards Soulbound Creatures
      { cliloc: 1159253 }, // Repond Vulnerability
    ],
  }),
  named('admiral jacks pumpkin spice ale', 0xa40b, 1159230, {
    hue: 1922,
    gargoyles: false,
    onCreate(ale) {
      ale.set('weight', 3);
      ale.set('artifact', true);
      ale.set('properties', { spellChanneling: 1 });
    },
  }),
  named('exploding jack o lantern', 0xa407, 1159220, {
    hue: 1175,
    onCreate(lantern) {
      lantern.set('weight', 1);
      lantern.set('blessed', true);
    },
    onUse: (lantern, by) => foes(lantern)?.throwLantern(lantern, by),
  }),
  named('forsaken foes title deed', 0x14ef, 1155604, {
    onUse: (deed, by) => foes(deed)?.useTitleDeed(deed, by),
    tooltip: (deed) => [
      ...(deed.data['title'] !== undefined
        ? [{ cliloc: 1114057, args: `#${Number(deed.data['title'])}` }] // ~1_val~
        : []),
      { cliloc: 1159217 }, // This title is obtained from the Forsaken Foes event.
    ],
  }),

  // ---- the sea bosses' -------------------------------------------------------------------------------
  named('hungry coconut crab statuette', 0xa336, 1159221, {
    hue: 2713,
    onUse: (statue, by) => foes(statue)?.redeemCrab(statue, by),
    tooltip: () => [{ cliloc: 1159222 }], // *Redeemable for a pet*<br>*Requires High Seas Booster Pack*
  }),
  named('captains hearty rum', 0xa40b, 1159231, {
    gargoyles: false,
    onCreate(rum) {
      rum.set('artifact', true);
      rum.set('properties', { spellChanneling: 1 });
      rum.set('ship', foes(rum)?.shipName() ?? '');
    },
    onLook: (rum) => ({
      cliloc: 1159231, // Captain of ~1_SHIP~'s Hearty Rum
      args: String(rum.data['ship'] || 'An Unknown Ship'),
    }),
  }),
  piece(
    'leurocians mempo of fortune',
    0x277a,
    1071460,
    {
      hue: 0x501,
      properties: { luck: 300, regenMana: 1 },
      baseResists: { physical: 15, fire: 10, cold: 10, poison: 10, energy: 15 },
      since: 'ml',
    },
    { armour: 3, resists: { physical: 2, fire: 4, cold: 3, poison: 3, energy: 3 }, ...LEATHER },
  ),

  // ---- what the tailoring recipes 1104 to 1107, 1110 and 1111 make -----------------------------------
  piece('crimson mace belt', 0xa40c, 1159211, { properties: CINCTURE }),
  piece('crimson sword belt', 0xa40d, 1159212, { properties: CINCTURE }),
  piece('crimson dagger belt', 0xa40e, 1159213, { properties: CINCTURE }),
  piece(
    'elegant collar of fortune',
    0xa40f,
    1159225,
    {
      properties: { luck: 300, regenMana: 1 },
      baseResists: { physical: 15, fire: 10, cold: 10, poison: 10, energy: 15 },
      durability: LASTING,
    },
    { armour: 7, resists: { physical: 2, fire: 4, cold: 3, poison: 3, energy: 3 }, ...LEATHER },
  ),
  piece('mages hood of scholarly insight', 0xa411, 1159229, {
    properties: { manaBonus: 15, regenMana: 2, spellDamage: 15, castSpeed: 1, lowerManaCost: 10 },
    baseResists: { physical: 15, fire: 15, cold: 15, poison: 15, energy: 15 },
    durability: LASTING,
  }),
  piece('cowl of the mace and shield', 0xa410, 1159228, {
    properties: { strBonus: 10, dexBonus: 5, hitLowerDefend: 30 },
    baseResists: { physical: 25, fire: 10, cold: 10, poison: 10, energy: 10 },
    durability: LASTING,
  }),
];
