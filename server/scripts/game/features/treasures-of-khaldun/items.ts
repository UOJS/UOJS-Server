import { item, type Being, type ItemScript, type Thing } from '@uojs/server/scripting';
import { dressArtifact } from '../../items/_artifacts.ts';
import { SLAYER_GROUPS } from '../../items/_slayers.ts';
import { CADDELLITE, ROUGH_HUE, ROUGH_METEORITES } from './_data.ts';
import type { TreasuresOfKhaldun } from './index.ts';
import { SPELLBOOK } from '../../magic/spellbook.ts';

/**
 * The Treasures of Khaldun's things, from Endless Journey (Publish 101;
 * what they do is game/features/treasures-of-khaldun/index.ts):
 *
 * - Krett the Tinker's Caddellite pickaxe, hatchet and fishing pole
 *   (1158689 to 1158691: "* Can Harvest Caddellite Infused Resources in the
 *   Lost Lands *", 1158692), each a pickaxe, a hatchet and a pole besides.
 * - The rough meteorite (1158640), coloured 1910, polished with an oil cloth
 *   into one of twelve polished meteorites (1125446).
 * - The Khaldun tasty treat (1158680), a cook's of forty raw fish steaks:
 *   double-clicked in the pack, then one's own pet.
 * - The hidden chest of Khaldun, coloured 2745.
 * - What the chests hold besides: counterfeit platinum (1158686, coloured
 *   2500), the paintings of a zombie, a skeleton and a lich (1023744), and
 *   the relics of Hydros, Lithos, Pyros and Stratos (1125458 to 1125461).
 * - The Researcher's rewards: the First Aid Belt (1158681), "this blessed
 *   belt container safely holds up to 1000 bandages, offers 50% weight
 *   reduction", Hit Point Regeneration 2 and a 10% Bandage Healing Bonus
 *   (1158679) "that stacks with other healing bonuses"; the Mask of Khal
 *   Ankur (1158701) and the gargoyles' Pendant of Khal Ankur (1158731),
 *   "Caddellite Infused, HP Increase 10, Mana Increase 10, Enhance Potions
 *   35%, LMC 10%, 15% All Resists" (the pendant Mage Armor too), with one
 *   charge of Meteor Breath (1158732), "5 minute recharge time – recharges
 *   only when worn", casting Meteor Swarm free of mana, reagents and the
 *   skill's check; the Cultist's Ritual Tome (1158717), a mage's spellbook,
 *   blessed, coloured 2745, Caddellite Infused, "DCI 5%, SDI 25%, FCR 2, LMC
 *   4%, Random Slayer" (a super slayer); and the deed for a reward title
 *   (1155604). The Sterling Silver Ring and the Talons and Boots of Escaping
 *   are the Treasures of Doom's and Kotl City's.
 *
 * Their words are the client's from these years.
 */

const khaldun = (thing: Thing): TreasuresOfKhaldun | undefined =>
  thing.engine.service<TreasuresOfKhaldun>('treasures-of-khaldun');

/** A thing named by the client's words. */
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
    onLook: (thing) => ({ cliloc: Number(thing.data['cliloc'] ?? cliloc) }),
  });
}

const inPack = (thing: Thing, by: Being): boolean =>
  by.pack !== undefined && thing.isWithin(by.pack);

interface Gathering {
  begin(by: Being, tool: Thing): void;
}
/** A Caddellite tool: the plain tool it is, and the mark that it harvests Caddellite. */
function caddelliteTool(
  key: string,
  graphic: number,
  cliloc: number,
  use: 'gathering' | 'fishing',
) {
  return named(key, graphic, cliloc, {
    onCreate: (tool) => tool.set('caddelliteTool', true),
    onUse: (tool, by) => by.engine.service<Gathering>(use)?.begin(by, tool),
    tooltip: () => [{ cliloc: 1158692 }], // * Can Harvest Caddellite Infused Resources in the Lost Lands *
  });
}

/** The Mask's and the Pendant's numbers. */
const KHAL_ANKUR = {
  properties: { hitsBonus: 10, manaBonus: 10, enhancePotions: 35, lowerManaCost: 10 },
  baseResists: { physical: 15, fire: 15, cold: 15, poison: 15, energy: 15 },
  durability: 255,
} as const;
function khalAnkurPiece(
  key: string,
  graphic: number,
  cliloc: number,
  more: Partial<ItemScript> = {},
) {
  return item(key, {
    graphic,
    since: 'ej',
    ...more,
    onCreate(piece) {
      dressArtifact(piece, {
        key,
        cliloc,
        graphic,
        hues: [0],
        properties: {
          ...KHAL_ANKUR.properties,
          ...(key === 'pendant of khal ankur' ? { mageArmour: 1 } : {}),
        },
        baseResists: KHAL_ANKUR.baseResists,
        durability: KHAL_ANKUR.durability,
      });
      piece.setInfused(CADDELLITE);
      piece.set('charges', 1);
    },
    onLook: () => ({ cliloc }),
    onUse: (piece, by) => khaldun(piece)?.meteorBreath(piece, by),
    tooltip: (piece) => [
      { cliloc: 1158732, args: String(Number(piece.data['charges'] ?? 1)) }, // Meteor Breath Charges: ~1_VAL~
    ],
  });
}

const things = [
  caddelliteTool('caddellite pickaxe', 0x0e86, 1158689, 'gathering'),
  caddelliteTool('caddellite hatchet', 0x0f43, 1158690, 'gathering'),
  caddelliteTool('caddellite fishing pole', 0x0dc0, 1158691, 'fishing'),
  item('rough meteorite', {
    graphic: ROUGH_METEORITES[0],
    alsoGraphics: [...ROUGH_METEORITES.slice(1)],
    since: 'ej',
    onCreate(rock) {
      rock.engine.setGraphic(rock, ROUGH_METEORITES[Math.floor(Math.random() * 3)]!);
      rock.setHue(ROUGH_HUE);
    },
    onLook: (rock) => ({ cliloc: rock.data['polished'] === true ? 1125446 : 1158640 }), // Polished Meteorite / Rough Meteorite
  }),
  named('khaldun tasty treat', 2424, 1158680, {
    onUse(treat, by) {
      if (!inPack(treat, by)) return void by.tellCliloc(1042001); // That must be in your pack for you to use it.
      by.pickThen(
        (picked) => {
          const pet = picked?.being;
          if (!pet || !treat.exists) return;
          if (pet.distanceTo(by) > 2) return void by.tellCliloc(500446); // That is too far away.
          khaldun(treat)?.feedTreat(treat, by, pet);
        },
        undefined,
        { ground: false },
      );
    },
  }),
  item('khaldun hidden chest', {
    graphic: 0xe3c,
    alsoGraphics: [0xe3d, 0xe3e, 0xe3f, 0xe40, 0xe41, 0xe42, 0xe43],
    since: 'ej',
    onCreate(chest) {
      chest.set('lockable', true);
    },
  }),
  named('counterfeit platinum', 0x1bf9, 1158686, { hue: 2500 }),
  named('khaldun zombie painting', 0xa1de, 1023744, { alsoGraphics: [0xa1df] }),
  named('khaldun skeleton portrait', 0xa1e0, 1023744, { alsoGraphics: [0xa1e1] }),
  named('khaldun lich painting', 0xa1e2, 1023744, { alsoGraphics: [0xa1e3] }),
  named('relic of hydros', 0xa1da, 1125458),
  named('relic of pyros', 0xa1db, 1125459),
  named('relic of stratos', 0xa1dc, 1125460),
  named('relic of lithos', 0xa1dd, 1125461),
  named('khaldun first aid belt', 0xa1f6, 1158681, {
    onCreate(belt) {
      belt.set('blessed', true);
      belt.set('weightReduction', 50);
      belt.set('bandageBonus', 10);
      belt.set('properties', { regenHits: 2 });
      belt.set('artifact', true);
    },
    tooltip: (belt) => [
      { cliloc: 1158679, args: String(Number(belt.data['bandageBonus'] ?? 10)) }, // ~1_VALUE~% Bandage Healing Bonus
    ],
  }),
  khalAnkurPiece('mask of khal ankur', 0xa1c7, 1158701),
  khalAnkurPiece('pendant of khal ankur', 0xa1c9, 1158731, { race: 'gargoyle', gargoyles: true }),
  item('cultists ritual tome', {
    graphic: 0x0efa,
    since: 'ej',
    ...SPELLBOOK,
    onCreate(tome) {
      tome.set('cliloc', 1158717); // Cultist's Ritual Tome
      tome.setHue(2745);
      tome.set('blessed', true);
      tome.set('artifact', true);
      tome.set('properties', {
        defendChance: 5,
        spellDamage: 25,
        castRecovery: 2,
        lowerManaCost: 4,
      });
      tome.set(
        'slayer',
        SLAYER_GROUPS[Math.floor(Math.random() * SLAYER_GROUPS.length)]!.super.name,
      );
      tome.setInfused(CADDELLITE);
    },
    onLook: () => ({ cliloc: 1158717 }),
  }),
  named('khaldun reward title deed', 0x14f0, 1155604, {
    onUse: (deed, by) => khaldun(deed)?.useTitleDeed(deed, by),
    tooltip: (deed) =>
      deed.data['title'] !== undefined
        ? [{ cliloc: 1114057, args: `#${Number(deed.data['title'])}` }] // ~1_NOTHING~
        : [],
  }),
];

export default things;
