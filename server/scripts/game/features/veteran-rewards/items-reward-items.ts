import { item, type Being, type EraKey, type ItemScript, type Thing } from '@uojs/server/scripting';
import type { Mounts } from '../../creatures/mounts.ts';
import { mountHueLine } from '../../items/ethereal-mounts.ts';
import type { VeteranRewardItems } from './reward-items.ts';

/**
 * The veterans' rewards that do something of their own (game/features/veteran-rewards/reward-items.ts
 * says what), each of the expansion its publish came in:
 *
 * - from Mondain's Legacy (Publish 42, 23 August 2006): the red soulstone, a first year's, which
 *   keeps a skill for the characters of its account; the jade, marble and bronze statue makers, a
 *   sixth year's, each the statue of a character; the weapon engraving tool, an eighth year's; the
 *   rideable polar bear, a ninth year's, summoned and ridden as an ethereal is but solid;
 * - from Mondain's Legacy (Publish 55, 10 September 2008): the commodity deed box, a first year's;
 * - from Stygian Abyss: the crystal portal, a first year's (there by Publish 62, October 2009); the
 *   ethereal retouching tool, an eleventh year's (Publish 61); the allegiance pouch, a twelfth
 *   year's, with its Order and Chaos banners (its words, 1113953, are of Stygian Abyss);
 * - from High Seas: the corrupted crystal portal, a first year's (Publish 69, 16 December 2010);
 *   the greater bracelet of binding (Publish 73, 17 November 2011: "bind with 10 people at once");
 * - from Time of Legends: Coral the Owl, a first year's, who cries the town criers' news (its art,
 *   0x9A9B, is of the art Time of Legends drew; no publish dates it);
 * - from Endless Journey: the embroidery tool, a fourth year's (Publish 104); the spellbook and
 *   runebook straps, third years' (Publish 110), dyeable (a dye tub's colour, as the publish says).
 *
 * And the bracelet of binding the greater one binds with, of every era; and the statuette
 * engraving tool, no reward but sold by tinkers from Mondain's Legacy (Publish 53), which engraves
 * as the weapon engraving tool does. Each is blessed but the
 * plain bracelet and the pouch.
 */

const service = (thing: Thing): VeteranRewardItems | undefined =>
  thing.engine.service<VeteranRewardItems>('veteran-reward-items');

/** A thing named by the client's words, blessed, of an era. */
function named(
  key: string,
  graphic: number,
  cliloc: number,
  since: EraKey | undefined,
  more: Partial<ItemScript> & { blessed?: boolean } = {},
): ReturnType<typeof item> {
  const { blessed = true, ...rest } = more;
  return item(key, {
    graphic,
    ...(since ? { since } : {}),
    ...rest,
    onCreate(thing) {
      thing.set('cliloc', cliloc);
      if (blessed) thing.set('blessed', true);
      if (rest.hue !== undefined) thing.setHue(rest.hue);
      rest.onCreate?.(thing);
    },
    onLook: rest.onLook ?? ((thing) => ({ cliloc: Number(thing.data['cliloc'] ?? cliloc) })),
  });
}

/** The statue makers' kinds, by type: their hue and the words of their deed. */
export const STATUE_TYPES = [
  { type: 'marble', kind: 'marble statue maker', deedCliloc: 1076189, number: 0 },
  { type: 'jade', kind: 'jade statue maker', deedCliloc: 1076188, number: 1 },
  { type: 'bronze', kind: 'bronze statue maker', deedCliloc: 1076190, number: 2 },
] as const;
export type StatueType = (typeof STATUE_TYPES)[number]['type'];
export const statueHue = (type: StatueType, material = 0): number =>
  0xb8f + STATUE_TYPES.find((one) => one.type === type)!.number * 4 + material;

const soulstone = named('red soulstone', 0x32f3, 1030899, 'ml', {
  alsoGraphics: [0x32f4],
  onUse: (stone, by) => service(stone)?.useSoulstone(stone, by),
  tooltip: (stone) => service(stone)?.soulstoneTooltip(stone) ?? [],
});

const deedBox = named('commodity deed box', 0x09aa, 1080523, 'ml', {
  hue: 0x47,
  alsoGraphics: [0x0e7d],
  blessed: false,
});

const portals = [
  named('crystal portal', 0x468b, 1113945, 'sa', {
    onUse: (portal, by) => service(portal)?.usePortal(portal, by),
  }),
  named('corrupted crystal portal', 0x468a, 1150074, 'hs', {
    hue: 2601,
    onUse: (portal, by) => service(portal)?.usePortal(portal, by),
  }),
];

const bracelets = [
  item('bracelet of binding', {
    name: 'a bracelet of binding',
    graphic: 0x1086,
    hue: 0x489,
    onCreate: (bracelet) => bracelet.setHue(0x489),
    onUse: (bracelet, by) => service(bracelet)?.useBracelet(bracelet, by),
    onLook: (bracelet) => service(bracelet)?.braceletName(bracelet),
    tooltip: (bracelet) => service(bracelet)?.braceletTooltip(bracelet) ?? [],
  }),
  named('greater bracelet of binding', 0x1086, 1151769, 'hs', {
    hue: 2575,
    onUse: (bracelet, by) => service(bracelet)?.useBracelet(bracelet, by),
    tooltip: (bracelet) => service(bracelet)?.braceletTooltip(bracelet) ?? [],
  }),
];

const statues = [
  ...STATUE_TYPES.map((one) =>
    named(one.kind, 0x32f0, 1076173, 'ml', {
      hue: statueHue(one.type),
      onCreate: (maker) => maker.set('statueType', one.type),
      onUse: (maker, by) => service(maker)?.useStatueMaker(maker, by),
    }),
  ),
  named('character statue deed', 0x14f0, 1076173, 'ml', {
    onLook: (deed) => ({
      cliloc:
        STATUE_TYPES.find((one) => one.type === deed.data['statueType'])?.deedCliloc ?? 1076173,
    }),
    onUse: (deed, by) => service(deed)?.useStatueMaker(deed, by),
    tooltip: (deed) =>
      typeof deed.data['statueName'] === 'string'
        ? [{ cliloc: 1076231, args: deed.data['statueName'] }] // Statue of ~1_Name~
        : [],
  }),
  named('character statue plinth', 0x32f2, 1076201, 'ml', {
    blessed: false,
    onUse: (plinth, by) => service(plinth)?.usePlinth(plinth, by),
  }),
];

const engraving = named('weapon engraving tool', 0x32f8, 1076158, 'ml', {
  onCreate: (tool) => tool.set('uses', 10),
  onUse: (tool, by) => service(tool)?.useEngravingTool(tool, by),
  tooltip: (tool) => [{ cliloc: 1060584, args: String(Number(tool.data['uses'] ?? 0)) }], // uses remaining: ~1_val~
});

/** Sold by tinkers from Mondain's Legacy (Publish 53): engraves a monster statuette, ten uses. */
const statuetteEngraving = named('statuette engraving tool', 0x12b3, 1080201, 'ml', {
  onCreate: (tool) => {
    tool.set('uses', 10);
    tool.set('weight', 1);
  },
  onUse: (tool, by) => service(tool)?.useEngravingTool(tool, by),
  tooltip: (tool) => [{ cliloc: 1060584, args: String(Number(tool.data['uses'] ?? 0)) }], // uses remaining: ~1_val~
});

const retouching = named('ethereal retouching tool', 0x42c6, 1113814, 'sa', {
  onUse: (tool, by) => service(tool)?.useRetouchingTool(tool, by),
});

const banners = [
  item('order banner', {
    name: 'Order Banner',
    graphic: 0x42cd,
    since: 'sa',
    onCreate: (banner) => banner.set('blessed', true),
  }),
  item('chaos banner', {
    name: 'Chaos Banner',
    graphic: 0x42cb,
    since: 'sa',
    onCreate: (banner) => banner.set('blessed', true),
  }),
];

const pouch = named('allegiance pouch', 0x0e75, 1113953, 'sa', {
  hue: 2958,
  blessed: false,
  onCreate(bag) {
    bag.add('order banner', 1);
    bag.add('chaos banner', 1);
  },
});

/** The rideable polar bear: summoned from its statuette as an ethereal is, and solid until a retouching tool makes it otherwise. */
const POLAR_BEAR_MOUNTED = 0x3ec5;
const polarBear = named('rideable polar bear', 0x20e1, 1076159, 'ml', {
  onCreate: (statuette) => statuette.set('solid', true),
  onUse(statuette, by: Being) {
    by.engine.service<Mounts>('mounts')?.summonEthereal(by, statuette, POLAR_BEAR_MOUNTED, 0x4001);
  },
  // "Mount Hue" from High Seas, as every ethereal's (game/items/ethereal-mounts.ts).
  tooltip: mountHueLine,
});

const coral = named('coral the owl', 0x9a9b, 1123603, 'tol');

const embroideryTool = named('embroidery tool', 0xa20a, 1158880, 'ej', {
  onCreate: (tool) => tool.set('uses', 10),
  onUse: (tool, by) => service(tool)?.useEngravingTool(tool, by),
  tooltip: (tool) => [{ cliloc: 1060584, args: String(Number(tool.data['uses'] ?? 0)) }], // uses remaining: ~1_val~
});

/** The straps: a container of three stones, its count of books shown (1073841, items / most / stones). */
const strap = (key: string, graphic: number, cliloc: number): ReturnType<typeof item> =>
  named(key, graphic, cliloc, 'ej', {
    onCreate: (bag) => bag.set('weight', 3),
    tooltip: (bag) => [
      {
        cliloc: 1073841,
        args: `${bag.contents().length}\t25\t${Math.round(bag.contents().reduce((sum, one) => sum + one.weight, 0))}`,
      }, // Contents: ~1_COUNT~/~2_MAXCOUNT~ items, ~3_WEIGHT~ stones
    ],
  });
const straps = [
  strap('spellbook strap', 0xa71f, 1159677),
  strap('runebook strap', 0xa721, 1159676),
];

export default [
  soulstone,
  deedBox,
  ...portals,
  ...bracelets,
  ...statues,
  engraving,
  statuetteEngraving,
  retouching,
  ...banners,
  pouch,
  polarBear,
  coral,
  embroideryTool,
  ...straps,
];
