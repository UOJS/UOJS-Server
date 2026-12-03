import { item, type Being, type ItemScript, type Thing } from '@uojs/server/scripting';
import { dressArtifact } from './_artifacts.ts';
import type { Artifact } from '../creatures/_paragon-artifacts.ts';
import type { SeaBosses } from '../creatures/sea-bosses.ts';
import { SPELLBOOK } from '../magic/spellbook.ts';

/**
 * High Seas' artifacts and the sea bosses' things, from High Seas on
 * (game/creatures/sea-bosses.ts, game/skills/fishing-items.ts):
 *
 * - Osiredon's, Charybdis's and Corgul's (Publish 68's words for each):
 *   the leviathan hide bracers, the ring of the soulbinder, the helm of
 *   vengeance, the rune engraved peg leg, the illustrious wand of
 *   thundering glory, the enchanted coral bracelet, the smiling moon blade
 *   and the culling blade; Corgul's enchanted sash and his handbooks on
 *   Mysticism and on the Undead (a mystic's book and a necromancer's, empty).
 *   Where the publish's words and the game's scripts differ, the words: the
 *   bracers without Hit Chance, the wand with spell channeling and without
 *   Swing Speed and Spell Damage, the culling blade without hit point
 *   regeneration, and the helm's resistances (its cold, which the notes
 *   garble, the scripts').
 * - The SOS's (Publish 68.3): the antique wedding dress, the enchanted kelp
 *   woven leggings, the runed driftwood bow (its Lower Ammo Cost left out
 *   with that property), the bronzed armor of the valkyrie (its hit points,
 *   as the notes have it, not intelligence), the grape vine and the large
 *   fishing net; and the yellow polka dot bikini, recovered from a wreck.
 * - A ship's strongbox, the Oracle of the Sea (a blue spyglass of five
 *   charges), Corgul's altar and the island map it marks.
 */
type Own = Omit<Artifact, 'key' | 'graphic' | 'hues' | 'cliloc'> & { hue?: number };
const LASTING = 255;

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
    since: 'hs',
    ...more,
    onCreate(thing) {
      dressArtifact(thing, made);
      thing.set('hsArtifact', key);
      more.onCreate?.(thing);
    },
  });
}

const bosses = (by: Being): SeaBosses | undefined => by.engine.service<SeaBosses>('sea-bosses');

/** What was recovered from a wreck says so. */
const recovered = (): readonly { cliloc: number }[] => [{ cliloc: 1041645 }]; // recovered from a shipwreck

export default [
  // The bosses'.
  artifact('leviathan hide bracers', 0x13cd, 1116619, {
    hue: 1274,
    properties: {
      castingFocus: 2,
      intBonus: 6,
      regenStam: 2,
      regenMana: 2,
      lowerManaCost: 8,
      lowerReagentCost: 10,
    },
    resists: { physical: 2, fire: 5, cold: 7, poison: 10, energy: 11 },
    durability: LASTING,
  }),
  artifact('ring of the soulbinder', 0x1f09, 1116620, {
    hue: 288,
    properties: {
      regenMana: 2,
      defendChance: 15,
      castSpeed: 1,
      castRecovery: 3,
      spellDamage: 10,
      lowerReagentCost: 10,
    },
  }),
  artifact('helm of vengeance', 0x140e, 1116621, {
    hue: 2012,
    properties: {
      regenMana: 3,
      reflectPhysical: 30,
      hitChance: 7,
      damageIncrease: 10,
      lowerManaCost: 8,
    },
    resists: { physical: 7, fire: 9, cold: 10, poison: 3, energy: 6 },
    durability: LASTING,
  }),
  artifact('rune engraved peg leg', 0x13b4, 1116622, {
    properties: {
      hitLightning: 40,
      hitLowerDefend: 40,
      regenHits: 3,
      hitChance: 5,
      swingSpeed: 30,
      damageIncrease: 50,
    },
    damageKinds: { chaos: 100 },
    durability: LASTING,
  }),
  artifact('wand of thundering glory', 0xdf2, 1116623, {
    properties: { hitLightning: 40, hitChance: 5, damageIncrease: 50, spellChanneling: 1 },
    damageKinds: { chaos: 100 },
    durability: LASTING,
  }),
  artifact('enchanted coral bracelet', 0x1f06, 1116624, {
    hue: 1548,
    properties: {
      hitsBonus: 5,
      regenMana: 1,
      hitChance: 5,
      defendChance: 15,
      castSpeed: 1,
      castRecovery: 3,
      spellDamage: 10,
    },
  }),
  artifact('smiling moon blade', 0x26c1, 1116628, {
    hue: 2567,
    properties: {
      hitManaDrain: 10,
      hitFireball: 45,
      hitLowerDefend: 40,
      battleLust: 1,
      swingSpeed: 30,
      damageIncrease: 45,
    },
    damageKinds: { cold: 100 },
    durability: LASTING,
  }),
  artifact('culling blade', 0x26bb, 1116630, {
    properties: {
      hitManaDrain: 30,
      hitFatigue: 30,
      hitLowerDefend: 40,
      swingSpeed: 20,
      damageIncrease: 50,
    },
    damageKinds: { chaos: 100 },
    durability: LASTING,
  }),
  artifact('corguls enchanted sash', 0x1541, 1149781, {
    properties: { stamBonus: 1, defendChance: 5 },
  }),
  artifact(
    'corguls handbook on mysticism',
    0x2d9d,
    1149779,
    {
      hue: 1159,
      properties: { regenMana: 3, defendChance: 5, lowerManaCost: 10, lowerReagentCost: 20 },
    },
    SPELLBOOK,
  ),
  artifact(
    'corguls handbook on the undead',
    0x2253,
    1149780,
    {
      hue: 2953,
      properties: { regenMana: 3, defendChance: 5, lowerManaCost: 10, lowerReagentCost: 20 },
    },
    SPELLBOOK,
  ),

  // The SOS's.
  artifact('antique wedding dress', 0x1f01, 1149958, { hue: 2953 }),
  artifact('kelp woven leggings', 0x13cb, 1149960, {
    hue: 1155,
    properties: {
      castingFocus: 4,
      hitsBonus: 5,
      manaBonus: 8,
      regenMana: 2,
      spellDamage: 8,
      lowerReagentCost: 15,
    },
    baseResists: { physical: 5, fire: 13, cold: 12, poison: 8, energy: 14 },
  }),
  artifact('runed driftwood bow', 0x13b2, 1149961, {
    hue: 2955,
    properties: {
      hitLightning: 40,
      hitLowerDefend: 40,
      swingSpeed: 30,
      damageIncrease: 50,
      lowerAmmoCost: 15,
    },
    durability: LASTING,
  }),
  artifact('valkyrie armor', 0x1c0a, 1149957, {
    hue: 2112,
    properties: {
      hitsBonus: 5,
      strBonus: 5,
      dexBonus: 5,
      stamBonus: 5,
      regenStam: 3,
      lowerManaCost: 10,
    },
    baseResists: { physical: 11, fire: 14, cold: 8, poison: 11, energy: 8 },
  }),
  item('grape vine', {
    name: 'a grape vine',
    graphic: 3355,
    since: 'hs',
    onCreate(thing) {
      thing.set('cliloc', 1149954);
      thing.set('artifact', true);
      const graphic = 3355 + Math.floor(Math.random() * 10);
      if (graphic !== thing.graphic) thing.engine.setGraphic(thing, graphic);
    },
  }),
  item('large fishing net', {
    name: 'a large fishing net',
    graphic: 7845,
    alsoGraphics: [7846],
    since: 'hs',
    onCreate(thing) {
      thing.set('cliloc', 1149955);
      thing.set('artifact', true);
    },
  }),
  artifact('yellow polka dot bikini', 0x1c0a, 1149962, { hue: 1169 }, { tooltip: recovered }),

  // The strongbox, the Oracle, the altar and its map.
  item('ships strongbox', {
    name: "a ship's strongbox",
    graphic: 0xe80,
    alsoGraphics: [0x9a8],
    hue: 0x836,
    since: 'hs',
    onCreate(thing) {
      thing.set('cliloc', 1149959);
      thing.setHolds(400);
    },
  }),
  item('oracle of the sea', {
    name: 'an oracle of the sea',
    graphic: 0x14f5,
    hue: 1265,
    since: 'hs',
    onCreate(thing) {
      thing.set('cliloc', 1150184);
      thing.set('weight', 3);
      if (thing.data['uses'] === undefined) thing.set('uses', 5);
    },
    onUse: (thing, by) => bosses(by)?.useOracle(thing, by),
    tooltip: (thing: Thing) => [
      { cliloc: 1060728, args: `${Number(thing.data['uses'] ?? 5)}\t5` }, // ~1_val~ / ~2_val~
      { cliloc: 1150207, args: '#1150208\t' }, // charybdis
    ],
  }),
  item('corgul altar', {
    name: "Corgul's altar",
    graphic: 13807,
    hue: 2075,
    since: 'hs',
    onCreate: (thing) => thing.set('cliloc', 1074818),
    onUse: (thing, by) => bosses(by)?.useAltar(thing, by),
    onReceive: () => false,
  }),
  item('island map', {
    name: 'Island Map',
    graphic: 0x14ec,
    since: 'hs',
    onUse: (thing, by) =>
      void by.engine.service<{ open(map: Thing, by: Being): void }>('maps')?.open(thing, by),
  }),
];
