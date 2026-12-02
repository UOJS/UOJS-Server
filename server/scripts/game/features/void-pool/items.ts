import {
  item,
  type Being,
  type ItemScript,
  type Thing,
  type TooltipLine,
} from '@uojs/server/scripting';
import { dressArtifact } from '../../items/_artifacts.ts';
import type { Artifact } from '../../creatures/_paragon-artifacts.ts';
import { METALS, WOODS } from '../../crafting/_materials.ts';
import { CLASSIC_SLAYER_GROUPS } from '../../items/_slayers.ts';
import type { VoidPool } from './index.ts';

/**
 * High Seas' revamped Covetous's things (Publish 76, 15 June 2012;
 * game/features/void-pool/index.ts says what each does):
 *
 * - Vela's rewards for the Void Pool's points: the cauldron of transmutation
 *   (its deed, and the cauldron placed: "~1_RES~ Cauldron of Transmutation",
 *   1152600), the harvest map (1152598, its place and facet in its tooltip),
 *   the smelter's and woodsman's talismans (1152599), the temporary forge
 *   (its deed and the forge, 1152601) and the magical fish finder (1152602),
 *   each with its lifespan (1072517) and its uses or charges.
 * - The five artifacts, as Publish 76 lists them: the Prismatic Lenses,
 *   Hephaestus, the Bracelet of Protection, Blight of the Tundra and
 *   Brightblade, and the gargoyles' forms ("Added Gargoyle Artifacts in
 *   Covetous"). Blight of the Tundra's harm is all cold, as the notes say
 *   ("Cold Damage 100%"): the game's scripts give it fire.
 * - The cracks Cora leaves (game/creatures/monsters/void/covetous.ts).
 * - The best wave board ("Void Pool - Best Wave"): staff set one where they
 *   will; read, it shows the record battle of its facet and each defender's
 *   score in it.
 */

const pool = (by: Being): VoidPool | undefined => by.engine.service<VoidPool>('void-pool');
const LASTING = 255;

/** Its lifespan in seconds, and how many uses it has left, as the client says them. */
function lasting(thing: Thing): TooltipLine[] {
  const lines: TooltipLine[] = [];
  const uses = thing.data['uses'];
  if (typeof uses === 'number') lines.push({ cliloc: 1060584, args: String(uses) }); // uses remaining: ~1_val~
  const charges = thing.data['charges'];
  if (typeof charges === 'number') lines.push({ cliloc: 1060741, args: String(charges) }); // charges: ~1_val~
  const expires = thing.data['expires'];
  if (typeof expires === 'number')
    lines.push({
      cliloc: 1072517, // Lifespan: ~1_val~ seconds
      args: String(Math.max(0, Math.trunc((expires - Date.now()) / 1000))),
    });
  return lines;
}
const materialWords = (thing: Thing): string | undefined => {
  const material = [...METALS, ...WOODS].find((one) => one.name === thing.data['material']);
  return material ? `#${material.cliloc}` : undefined;
};

const ARTIFACTS: readonly (Artifact & { hue: number })[] = [
  {
    key: 'bracelet of protection',
    cliloc: 1152730,
    graphic: 0x1086,
    hue: 1157,
    hues: [1157],
    properties: { hitsBonus: 5, regenHits: 10, defendChance: 5 },
    durability: LASTING,
  },
  {
    key: 'hephaestus',
    cliloc: 1152909,
    graphic: 0x1b76,
    hue: 1910,
    hues: [1910],
    properties: {
      spellChanneling: 1,
      reflectPhysical: 15,
      defendChance: 15,
      castSpeed: 1,
      lowerManaCost: 8,
      selfRepair: 5,
    },
    resists: { physical: 15 },
    skillBonuses: { Parrying: 10 },
    durability: LASTING,
  },
  {
    key: 'blight of the tundra',
    cliloc: 1152727,
    graphic: 0x26c2,
    hue: 1165,
    hues: [1165],
    properties: { strBonus: 5, regenStam: 10, hitChance: 15, swingSpeed: 45, damageIncrease: 50 },
    resists: { cold: 15 },
    damageKinds: { cold: 100 },
    durability: LASTING,
  },
  {
    key: 'prismatic lenses',
    cliloc: 1152716,
    graphic: 0x2fb8,
    hue: 2068,
    hues: [2068],
    properties: { hitLowerDefend: 30, regenHits: 2, regenStam: 3, damageIncrease: 25 },
    baseResists: { physical: 18, fire: 4, cold: 7, poison: 17, energy: 6 },
    durability: LASTING,
  },
  {
    key: 'brightblade',
    cliloc: 1152732,
    graphic: 0x13ff,
    hue: 1756,
    hues: [1756],
    properties: {
      hitLeechStam: 100,
      splintering: 20,
      regenStam: 3,
      hitChance: 10,
      castSpeed: 1,
      swingSpeed: 40,
      damageIncrease: 50,
    },
    damageKinds: { fire: 100 },
    durability: LASTING,
  },
];
/** The gargoyles' forms: the same, of a gargish look. */
const GARGISH: readonly (readonly [key: string, of: string, graphic: number])[] = [
  ['gargish hephaestus', 'hephaestus', 0x4204],
  ['gargish blight of the tundra', 'blight of the tundra', 0x090a],
  ['gargish prismatic lenses', 'prismatic lenses', 0x4644],
  ['gargish brightblade', 'brightblade', 0x48ba],
];
const EATERS = [
  'eaterKinetic',
  'eaterFire',
  'eaterCold',
  'eaterPoison',
  'eaterEnergy',
  'eaterDamage',
];
// Any slayer of the groups before Time of Legends'.
const SLAYER_NAMES = CLASSIC_SLAYER_GROUPS.flatMap((group) => [
  group.super.name,
  ...group.entries.map((one) => one.name),
]);

function artifact(def: Artifact & { hue: number }, key = def.key, graphic = def.graphic) {
  return item(key, {
    graphic,
    hue: def.hue,
    since: 'hs',
    onCreate(thing) {
      dressArtifact(thing, { ...def, key, graphic });
      thing.set('hsArtifact', key);
      // The bracelet's eater is one of six; the blight's slayer any.
      if (def.key === 'bracelet of protection') {
        const props = { ...((thing.data['properties'] as Record<string, number>) ?? {}) };
        props[EATERS[Math.floor(Math.random() * EATERS.length)]!] = 15;
        thing.set('properties', props);
      }
      if (def.key === 'blight of the tundra')
        thing.set('slayer', SLAYER_NAMES[Math.floor(Math.random() * SLAYER_NAMES.length)]);
    },
  });
}

const reward = (key: string, script: Omit<ItemScript, 'since'>) =>
  item(key, { since: 'hs', tooltip: lasting, ...script });

export default [
  ...ARTIFACTS.map((def) => artifact(def)),
  ...GARGISH.map(([key, of, graphic]) =>
    artifact(
      ARTIFACTS.find((one) => one.key === of)!,
      key,
      graphic,
    ),
  ),
  reward('cauldron of transmutation deed', {
    graphic: 0x14f0,
    onLook: (thing) => ({ cliloc: 1152600, args: materialWords(thing) ?? '' }), // ~1_RES~ Cauldron of Transmutation
    tooltip: (thing) => [...lasting(thing), { cliloc: 1152628 }], // cannot re-deed
    onUse: (thing, by) => pool(by)?.useCauldronDeed(thing, by),
  }),
  reward('cauldron of transmutation', {
    graphic: 0x0975,
    reach: 3,
    onLook: (thing) => ({ cliloc: 1152600, args: materialWords(thing) ?? '' }),
    tooltip: (thing) => {
      const material = [...METALS, ...WOODS].find((one) => one.name === thing.data['material']);
      const list = material?.sort === 'wood' ? WOODS : METALS;
      const next = material ? list[list.indexOf(material) + 1] : undefined;
      return [
        ...lasting(thing),
        ...(material && next
          ? [
              { cliloc: 1152630, args: `#${material.cliloc}\t#${next.cliloc}` }, // transmutes ~1_SOURCE~ to ~2_DEST~
              { cliloc: 1152631, args: '3\t1' }, // ratio ~1_INPUT~ to ~2_OUTPUT~
            ]
          : []),
      ];
    },
    onUse: (thing, by) => pool(by)?.useCauldron(thing, by),
  }),
  reward('harvest map', {
    graphic: 0x14ec,
    onLook: (thing) => {
      const material = [...METALS, ...WOODS].find((one) => one.name === thing.data['material']);
      // ~1_RES~ ~2_TYPE~ Map: a miner's or a lumberjack's.
      return {
        cliloc: 1152598,
        args: `${materialWords(thing) ?? ''}\t#${material?.sort === 'wood' ? 1152605 : 1152604}`,
      };
    },
    tooltip: (thing) => {
      const target = thing.data['target'] as { map: number; x: number; y: number } | undefined;
      const where = target
        ? thing.engine
            .service<{
              coordinates(at: { map: number; x: number; y: number }): string | undefined;
            }>('fishing')
            ?.coordinates(target)
        : undefined;
      return [
        ...lasting(thing),
        { cliloc: 1061114, args: where ?? 'Unknown' }, // Location: ~1_val~
        target ? { cliloc: 1150548 + target.map } : { cliloc: 1060800 }, // the facet, or unknown
      ];
    },
  }),
  reward('smelters talisman', {
    graphic: 0x2f5b,
    // ~1_RES~ ~2_TYPE~ Talisman: a smelter's.
    onLook: (thing) => ({ cliloc: 1152599, args: `${materialWords(thing) ?? ''}\t#1152606` }),
  }),
  reward('woodsmans talisman', {
    graphic: 0x2f5a,
    // ~1_RES~ ~2_TYPE~ Talisman: a woodsman's.
    onLook: (thing) => ({ cliloc: 1152599, args: `${materialWords(thing) ?? ''}\t#1152605` }),
  }),
  reward('temporary forge deed', {
    graphic: 0x14f0,
    onLook: () => ({ cliloc: 1152601 }), // Temporary Forge
    tooltip: (thing) => [
      ...lasting(thing),
      { cliloc: 1152627 }, // no house required
      { cliloc: 1152628 }, // cannot re-deed
      { cliloc: 1152629, args: '4' }, // lasts ~1_count~ hours
    ],
    onUse: (thing, by) => pool(by)?.useForgeDeed(thing, by),
  }),
  reward('temporary forge', {
    graphic: 0x0fb1,
    onLook: () => ({ cliloc: 1152601 }), // Temporary Forge
  }),
  reward('magical fish finder', {
    graphic: 0x14f6,
    hue: 2500,
    onCreate: (thing) => thing.set('cliloc', 1152602), // Magical Fish Finder
    onUse: (thing, by) => pool(by)?.useFishFinder(thing, by),
  }),
  // The board of the pool's record battle: read from within three tiles.
  item('void pool best wave board', {
    name: 'Void Pool - Best Wave',
    graphic: 7774,
    since: 'hs',
    reach: 3,
    onCreate: (thing) => thing.setFixed(true),
    onUse(thing, by) {
      if (!thing.spot || thing.map !== by.map || by.distanceTo(thing.spot) > 3)
        return by.tellCliloc(500446); // That is too far away.
      pool(by)?.showBestWave(by);
    },
  }),
  item('mana drain crack', {
    graphic: 6913,
    alsoGraphics: [6915, 6917, 6919],
    hue: 1152,
    since: 'hs',
    passing: true,
    onCreate: (thing) =>
      thing.engine.setGraphic(thing, [6913, 6915, 6917, 6919][Math.floor(Math.random() * 4)]!),
    onStep(thing, who) {
      const cora = thing.engine.service<{ crackStepped?(crack: Thing, who: Being): void }>(
        'void-pool',
      );
      cora?.crackStepped?.(thing, who);
    },
  }),
];
