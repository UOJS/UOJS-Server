import { item, type Being, type ItemKind, type ItemScript } from '@uojs/server/scripting';
import { dressArtifact } from './_artifacts.ts';
import type { Artifact } from '../creatures/_paragon-artifacts.ts';

/**
 * Things found on creatures that belong to no system of their own: each is
 * made by its name, for a creature's loot to carry or a body to give.
 *
 * - In every era: plain rope and the executioner's cap (a mushroom to look
 *   at), each of which piles. (The gargoyle's pickaxe a gargoyle may carry
 *   is the gatherers': game/crafting/gathering-tool.ts.)
 * - From Lord Blackthorn's Revenge: the plague beast's healthy gland, which
 *   the backup organ of a plague beast lord's dissection takes.
 * - From Age of Shadows: the glacial staff of the ice serpents, a black staff
 *   whose blows are in part cold (20 to 50%), with Hit Harm of 5 to 25% and a
 *   Mage Weapon of 20 to 25 points' cost; and the orc chopper's evil orc
 *   helm, an orc helm of ten strength that takes ten from the wearer's
 *   intelligence or dexterity, whichever is the greater, and costs whoever
 *   puts it on a little karma.
 * - From Mondain's Legacy: tainted seeds (Tangle's and Vasanord's),
 *   Thorvald's medallion (a hydra's), vanilla (a paragon's, for the
 *   chocolatier) and the vorpal bunny's brightly colored eggs.
 * - From Stygian Abyss: fur (a boura's or a kepetch's, hued by the beast:
 *   game/items/blade.ts), kepetch wax, the lucky coin, and three artifacts:
 *   the Raptor Claw (a boomerang), the Stone Slith Claw (a cyclone, a demon
 *   slayer) and the boura tail shield (a wooden kite shield).
 */

type Own = Omit<Artifact, 'key' | 'graphic' | 'hues' | 'cliloc'> & { hue?: number };

/** A thing named by the client's words, with its colour. */
const named = (
  key: string,
  graphic: number,
  cliloc: number,
  more: Partial<ItemScript> & { blessed?: boolean } = {},
): ItemKind => {
  const { blessed, ...script } = more;
  return item(key, {
    ...script,
    graphic,
    onCreate(thing) {
      thing.set('cliloc', cliloc);
      if (script.hue !== undefined) thing.setHue(script.hue);
      if (blessed) thing.set('blessed', true);
      script.onCreate?.(thing);
    },
  });
};

/** An artifact made on the plain thing it is: its name, colour and properties given as it is made (_artifacts.ts). */
const artifact = (key: string, graphic: number, cliloc: number, own: Own): ItemKind => {
  const made: Artifact = { key, graphic, cliloc, hues: [own.hue ?? 0], ...own };
  return item(key, {
    graphic,
    since: 'sa',
    onCreate(thing) {
      dressArtifact(thing, made);
    },
  });
};

const between = (least: number, most: number): number =>
  least + Math.floor(Math.random() * (most - least + 1));

/** The evil orc helm: its strength, what it takes from intelligence or dexterity, and the karma putting it on costs. */
export const EVIL_ORC_HELM = { strength: 10, penalty: -10, karma: -22 } as const;

/** The evil orc helm's properties for one who would wear it: the penalty on the greater of their own intelligence and dexterity; on both while nobody wears it. */
function orcHelmProperties(wearer?: Being): Record<string, number> {
  const { strength, penalty } = EVIL_ORC_HELM;
  if (!wearer) return { strBonus: strength, intBonus: penalty, dexBonus: penalty };
  return wearer.rawStats.int > wearer.rawStats.dex
    ? { strBonus: strength, intBonus: penalty }
    : { strBonus: strength, dexBonus: penalty };
}

export default [
  // ---- every era ---------------------------------------------------------
  // A stone a coil, where the client's data says twenty.
  item('rope', {
    graphic: 0x14f8,
    onCreate(thing) {
      thing.set('weight', 1);
    },
  }),
  item('executioners cap', { graphic: 0x0f83, plain: true }),

  // ---- Lord Blackthorn's Revenge -------------------------------------------
  // A healthy gland, from every plague beast: the backup organ of a plague beast lord's dissection takes one.
  named('plague beast gland', 0x1cef, 1153759, { hue: 0x6, since: 'lbr' }),

  // ---- Age of Shadows ----------------------------------------------------
  item('glacial staff', {
    graphic: 0x0df0,
    since: 'aos',
    onCreate(thing) {
      const cold = 20 + 5 * between(0, 6);
      dressArtifact(thing, {
        key: 'glacial staff',
        graphic: 0x0df0,
        cliloc: 1017413, // Glacial Staff
        hues: [0x480],
        properties: { hitHarm: 5 * between(1, 5), mageWeapon: 30 - between(5, 10) },
        damageKinds: { physical: 100 - cold, cold },
      });
      thing.set('artifact', undefined);
    },
  }),
  item('evil orc helm', {
    graphic: 0x1f0b,
    since: 'aos',
    onCreate(thing) {
      thing.set('cliloc', 1062021); // an evil orc helm
      thing.setHue(0x96e);
      thing.set('properties', orcHelmProperties());
    },
    onEquip(thing, by) {
      thing.set('properties', orcHelmProperties(by));
      if (by.isPlayer)
        by.engine
          .service<{ awardKarma(who: Being, amount: number, tell?: boolean): void }>('fame')
          ?.awardKarma(by, EVIL_ORC_HELM.karma, true);
    },
    onUnequip(thing) {
      thing.set('properties', orcHelmProperties());
    },
  }),

  // ---- Mondain's Legacy --------------------------------------------------
  named('tainted seeds', 0x0dfa, 1074233, { hue: 0x48, since: 'ml', blessed: true }),
  named('thorvalds medallion', 0x2aaa, 1074232, { hue: 0x47f, since: 'ml', blessed: true }),
  named('vanilla', 0x0e2a, 1080009, { hue: 1122, since: 'ml' }),
  item('brightly colored eggs', {
    name: 'brightly colored eggs',
    graphic: 0x09b5,
    since: 'ml',
    onCreate(thing) {
      thing.setHue(3 + between(0, 19) * 5);
    },
  }),

  // ---- Stygian Abyss -----------------------------------------------------
  item('fur', { graphic: 0x1875, since: 'sa', plain: true }),
  named('kepetch wax', 0x5745, 1112412, { since: 'sa' }),
  named('lucky coin', 0x0f87, 1113366, { hue: 1174, since: 'sa' }),
  artifact('raptor claw', 0x08ff, 1112394, {
    hue: 53,
    slayer: 'silver',
    properties: { hitChance: 12, swingSpeed: 30, damageIncrease: 35, hitLeechStam: 40 },
    durability: 255,
  }),
  artifact('stone slith claw', 0x0901, 1112393, {
    hue: 1150,
    slayer: 'exorcism',
    properties: { hitHarm: 40, hitLowerDefend: 40, swingSpeed: 25, damageIncrease: 45 },
    durability: 255,
  }),
  artifact('boura tail shield', 0x1b78, 1112361, {
    hue: 554,
    properties: { reflectPhysical: 10, reactiveParalyze: 1 },
    baseResists: { physical: 8, fire: 0, cold: 0, poison: 0, energy: 1 },
    durability: 255,
  }),
];
