import { item } from '@uojs/server/scripting';

/**
 * The traps of the dungeons (spikes, saws, gas, giant spikes, mushrooms,
 * fire columns, flame spurts and stone faces), placed with the world's decoration
 * (game/world/decoration.ts) or by staff. What each does when someone
 * comes near or steps onto it is the "traps" system's (game/world/traps.ts).
 * Each graphic it can show is the kind, so one that staff place by its look
 * is a trap too.
 */

/** A spike trap: in a west or north wall, or in the floor facing west or north; each with its spikes out (the second graphic). */
export const SPIKE_TRAPS: readonly { base: number; out: number }[] = [
  { base: 4360, out: 4366 },
  { base: 4379, out: 4385 },
  { base: 4506, out: 4511 },
  { base: 4512, out: 4517 },
];
/** A saw trap: in a north or west wall, or in the floor facing north or west. */
export const SAW_TRAPS: readonly number[] = [0x1103, 0x1116, 0x11ac, 0x11b1];
/** A gas trap: in a north or west wall, or in the floor. */
export const GAS_TRAPS: readonly number[] = [0x113c, 0x1147, 0x11a8];
/** A stone face: in a north-west, north or west wall, each shut, and breathing fire (two on). */
export const STONE_FACES: readonly { base: number; fire: number }[] = [
  { base: 0x10f5, fire: 0x10f7 },
  { base: 0x10fc, fire: 0x10fe },
  { base: 0x110f, fire: 0x1111 },
];
export const MUSHROOM = { shut: 0x1125, open: 0x1126 } as const;

const all = (graphics: readonly number[]) => ({
  graphic: graphics[0]!,
  alsoGraphics: graphics.slice(1),
  everyOne: true,
});

export default [
  item('spike trap', {
    name: 'a spike trap',
    ...all(SPIKE_TRAPS.flatMap((one) => [one.base, one.base + 1, one.out])),
  }),
  item('saw trap', { name: 'a saw trap', ...all(SAW_TRAPS) }),
  item('gas trap', { name: 'a gas trap', ...all(GAS_TRAPS) }),
  item('mushroom trap', { name: 'a mushroom trap', ...all([MUSHROOM.shut, MUSHROOM.open]) }),
  item('stone face trap', {
    name: 'a stone face',
    ...all(STONE_FACES.flatMap((one) => [one.base, one.base + 1, one.fire])),
  }),
  // The same face, that breathes but does no harm.
  item('harmless stone face trap', { name: 'a stone face', graphic: 0x10fc }),
  // A column of fire from the floor: the fire column's look, or the pit it rises from.
  item('fire column trap', { name: 'a fire column trap', graphic: 0x1b71 }),
  // These two are not seen: staff see them, as they see the hidden.
  item('giant spike trap', { name: 'a giant spike trap', graphic: 0x0001 }),
  item('flame spurt trap', { name: 'a flame spurt trap', graphic: 0x1b71 }),
];
