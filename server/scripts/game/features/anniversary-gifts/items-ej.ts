import {
  item,
  type Being,
  type ItemScript,
  type Thing,
  type TooltipLine,
} from '@uojs/server/scripting';
import type { AnniversaryGifts } from './index.ts';
import type { AnniversaryGiftsEj } from './ej.ts';
import {
  ANTIQUE,
  CAULDRON,
  CAULDRON_HUES,
  COPPER_NAMES,
  EJ_ANNIVERSARIES,
  JEWELERS,
  LAMPPOST,
  TOME_CITIES,
  TOME_HUES,
  TOME_LOOKS,
  TOME_TITLES,
} from './_data-ej.ts';

/**
 * Endless Journey's anniversary gifts' things (game/features/anniversary-gifts/index.ts
 * gives them; game/features/anniversary-gifts/_data-ej.ts has their words and looks;
 * game/features/anniversary-gifts/ej.ts what they do):
 *
 * - The 22nd's, 23rd's and 24th's gift tokens (1159145, 1159506, 1159739),
 *   blessed, each used from the pack to choose its gift (1156888).
 * - The 22nd's copper wings, the two copper portraits, the copper sunflower,
 *   each named for something of Britannia's past, and the copper ship relief,
 *   a deed placed in one's house facing south or east, "Depicting the Maiden
 *   Voyage" of a ship; an antique one says so (1076187).
 * - The 23rd's silver plated lamppost, lit and put out from within two paces;
 *   the bubbling cauldron's deed, blessed, placed in one's house, its brew of
 *   the deed's colour; the silver plated tome, "The Tale of the" Knight, Earl
 *   or Countess of a city (1159515).
 * - The 24th's opal encrusted mobius, opal standing harp (played from within
 *   three paces) and ornamental opal, "Hand set by Jewelers at" one of eight.
 *
 * The copper gifts, the tome and the opals turn between their looks (Rotate,
 * the system's).
 */
const gifts = (thing: Thing): AnniversaryGifts | undefined =>
  thing.engine.service<AnniversaryGifts>('anniversary-gifts');
const ej = (thing: Thing): AnniversaryGiftsEj | undefined =>
  thing.engine.service<AnniversaryGiftsEj>('anniversary-gifts-ej');
const pick = <T>(from: readonly T[]): T => from[Math.floor(Math.random() * from.length)]!;
const between = ([least, most]: readonly [number, number]): number =>
  least + Math.floor(Math.random() * (most - least + 1));

/** A gift of Endless Journey's: its words, and anything else it is made with. */
function gift(key: string, graphic: number, cliloc: number, more: Partial<ItemScript> = {}) {
  return item(key, {
    graphic,
    since: 'ej',
    ...more,
    onCreate(thing) {
      thing.set('cliloc', cliloc);
      more.onCreate?.(thing);
    },
    onLook: () => ({ cliloc }),
  });
}

/** The 22nd's copper gifts: named for something of the past, and antique if made so. */
const named = (thing: Thing): void => {
  const names = COPPER_NAMES[thing.kind ?? ''];
  if (names && thing.data['giftName'] === undefined) thing.set('giftName', pick(names.names));
};
const copperLines = (thing: Thing): TooltipLine[] => {
  const names =
    COPPER_NAMES[
      thing.kind === 'copper ship relief' ? 'copper ship relief deed' : (thing.kind ?? '')
    ];
  const lines: TooltipLine[] = [];
  if (names && typeof thing.data['giftName'] === 'string')
    lines.push({ cliloc: names.line, args: thing.data['giftName'] });
  if (thing.data['antique'] === true) lines.push({ cliloc: ANTIQUE.cliloc }); // Antique
  return lines;
};
const copper = (key: string, graphic: number, alsoGraphics: number[], cliloc: number) =>
  gift(key, graphic, cliloc, { alsoGraphics, onCreate: named, tooltip: copperLines });

/** The 24th's opals: the jewellers that set them. */
const opal = (key: string, graphic: number, cliloc: number, more: Partial<ItemScript> = {}) =>
  gift(key, graphic, cliloc, {
    alsoGraphics: [graphic + 1],
    ...more,
    onCreate(thing) {
      if (thing.data['jeweler'] === undefined) thing.set('jeweler', pick(JEWELERS));
    },
    tooltip: (thing) => [
      { cliloc: 1159743, args: `#${Number(thing.data['jeweler'] ?? JEWELERS[0])}` },
    ], // Hand set by Jewelers at ~1_JEWELER~
  });

function reach(thing: Thing, by: Being): number {
  const holder = thing.holder;
  if (holder) return holder.is(by) ? 0 : by.distanceTo(holder);
  const spot = thing.spot;
  return spot && thing.map === by.map ? by.distanceTo({ ...spot, map: by.map }) : Infinity;
}

export default [
  ...EJ_ANNIVERSARIES.map((year) =>
    gift(year.token, 0x4bc6, year.tokenCliloc, {
      hue: year.tokenHue,
      onCreate: (token) => {
        token.setHue(year.tokenHue);
        token.set('blessed', true);
      },
      onUse: (token, by) => gifts(token)?.useToken(token, by),
    }),
  ),
  // The 22nd's.
  copper('copper wings', 0xa3de, [0xa3df], 1159146),
  copper('copper portrait', 0xa3e0, [0xa3e4, 0xa3e3, 0xa3e7], 1159154),
  copper('copper sunflower', 0xa35d, [0xa35e], 1159149),
  gift('copper ship relief deed', 0x14f0, 1159148, {
    onCreate: (deed) => {
      named(deed);
      deed.set('blessed', true);
    },
    tooltip: copperLines,
    onUse: (deed, by) => ej(deed)?.useReliefDeed(deed, by),
  }),
  gift('copper ship relief', 41953, 1159148, {
    alsoGraphics: [41954, 41957, 41958],
    tooltip: copperLines,
  }),
  // The 23rd's.
  gift('silver plated lamppost', LAMPPOST.unlit, 1159507, {
    alsoGraphics: [...LAMPPOST.lit],
    onCreate: (lamp) => {
      if (lamp.data['litLook'] === undefined) lamp.set('litLook', pick(LAMPPOST.lit));
      lamp.set('weight', 1);
    },
    onUse: (lamp, by) => {
      if (reach(lamp, by) > 2) return void by.tellCliloc(1019045); // I can't reach that.
      ej(lamp)?.toggleLamp(lamp);
    },
  }),
  gift('silver plated bubbling cauldron deed', 0x14f0, 1159508, {
    onCreate: (deed) => {
      deed.set('blessed', true);
      if (deed.data['cauldronHue'] === undefined) deed.set('cauldronHue', between(CAULDRON_HUES));
      deed.setHue(Number(deed.data['cauldronHue']));
    },
    onUse: (deed, by) => ej(deed)?.useCauldronDeed(deed, by),
  }),
  gift('silver plated bubbling cauldron', CAULDRON.pot, 1159508, { alsoGraphics: [CAULDRON.brew] }),
  gift('silver plated tome', TOME_LOOKS[0], 1159509, {
    alsoGraphics: TOME_LOOKS.slice(1),
    onCreate: (tome) => {
      if (tome.data['nameLine'] !== undefined) return;
      tome.setHue(between(TOME_HUES));
      tome.set('nameLine', {
        cliloc: 1159515,
        args: `${pick(TOME_TITLES)} of ${pick(TOME_CITIES)}`,
      }); // The Tale of the ~1_VAL~
    },
  }),
  // The 24th's.
  opal('opal encrusted mobius', 0xa773, 1159740),
  opal('opal standing harp', 0xa775, 1159741, {
    onUse: (harp, by) => {
      if (reach(harp, by) > 3) return void by.tellCliloc(1019045); // I can't reach that.
      ej(harp)?.playHarp(harp, by);
    },
  }),
  opal('ornamental opal', 0xa777, 1159742),
];
