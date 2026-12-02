import { item, system, type Thing } from '@uojs/server/scripting';
import { moonPhase } from '../../items/clocks.ts';

/**
 * Moonstone jewellery, from High Seas: Fezzik the Ogre Cook of the revamped
 * Wrong (Publish 74) leaves one piece one time in a thousand, a bracelet,
 * earrings, a ring or a necklace, alike (creatures/named/fezzik.ts). An
 * artifact with no properties, named "moonstone" and its sort (1115189),
 * whose colour follows the moons: on Felucca its moon's reds, on Trammel its
 * moon's blues, deepest at the new moon and palest (934) at the full, and
 * that pale colour on every other facet. Its colour is looked at afresh
 * every minute, as the moons move (items/clocks.ts: each its own pace).
 *
 * The colours are the reference server's eight for each moon, which it
 * cycles every three minutes on its own clock; here they are the moon's own
 * phase, as the game had the jewel answer the moon.
 */

export const MOONSTONE_KINDS = [
  'moonstone bracelet',
  'moonstone earrings',
  'moonstone ring',
  'moonstone necklace',
] as const;
const GRAPHICS: Readonly<Record<(typeof MOONSTONE_KINDS)[number], readonly number[]>> = {
  'moonstone bracelet': [0x1086, 0x1f06],
  'moonstone earrings': [0x1087],
  'moonstone ring': [0x108a, 0x1f09],
  'moonstone necklace': [0x1088, 0x1089, 0x1f05],
};
const FELUCCA = 0;
const TRAMMEL = 1;
/** Each moon's colours, from the new moon round to the full (the fifth) and back. */
const FELUCCA_HUES = [34, 234, 434, 634, 934, 634, 434, 234];
const TRAMMEL_HUES = [99, 299, 499, 699, 934, 699, 499, 299];
const PALE = 934;
const KEPT = 'moonstones';

/** The colour of a moonstone on a facet, at so far across it: game/items/clocks.ts's phase 7 is the new moon, 3 the full. */
export function moonstoneHue(map: number | undefined, x: number): number {
  if (map !== FELUCCA && map !== TRAMMEL) return PALE;
  const index = (moonPhase(map, x) + 1) % 8;
  return (map === FELUCCA ? FELUCCA_HUES : TRAMMEL_HUES)[index]!;
}

/** Where a moonstone is, by facet and how far across: its own spot, or whoever has it. */
function whereIs(jewel: Thing): { map: number | undefined; x: number } {
  const holder = jewel.holder;
  if (holder) return { map: holder.map, x: holder.x };
  return { map: jewel.map, x: jewel.spot?.x ?? 0 };
}
function colour(jewel: Thing): void {
  const { map, x } = whereIs(jewel);
  const hue = moonstoneHue(map, x);
  if (jewel.hue !== hue) jewel.setHue(hue);
}

const moonstones = system(
  'moonstone-jewellery',
  ({ store, shard, every, provide }) => {
    const kept = (): number[] => store.get<number[]>(KEPT) ?? [];
    every(60, () => {
      const still: number[] = [];
      for (const serial of kept()) {
        const jewel = shard.thing(serial);
        if (!jewel?.exists) continue;
        still.push(serial);
        colour(jewel);
      }
      if (still.length !== kept().length) store.set(KEPT, still);
    });
    provide('moonstone-jewellery', {
      /** Keeps a new moonstone's colour to the moons from now on. */
      watch(jewel: Thing): void {
        if (!kept().includes(jewel.serial)) store.set(KEPT, [...kept(), jewel.serial]);
        colour(jewel);
      },
    });
  },
  {
    since: 'hs',
    about:
      "High Seas' moonstone jewellery, Fezzik's one time in a thousand: its colour follows the phase of Felucca's or Trammel's moon.",
  },
);

export default [
  moonstones,
  ...MOONSTONE_KINDS.map((kind) =>
    item(kind, {
      graphic: GRAPHICS[kind][0]!,
      alsoGraphics: GRAPHICS[kind].slice(1),
      since: 'hs',
      onCreate(jewel) {
        const graphics = GRAPHICS[kind];
        const graphic = graphics[Math.floor(Math.random() * graphics.length)]!;
        if (graphic !== jewel.graphic) jewel.engine.setGraphic(jewel, graphic);
        jewel.set('artifact', true);
        jewel.engine.service<{ watch(jewel: Thing): void }>('moonstone-jewellery')?.watch(jewel);
      },
      // moonstone ~1_NAME~
      onLook: (jewel) => ({ cliloc: 1115189, args: `#${1020000 + jewel.graphic}` }),
    }),
  ),
];
