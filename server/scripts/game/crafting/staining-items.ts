import { item, type Being, type Thing } from '@uojs/server/scripting';
import type { Staining } from './staining.ts';

/**
 * Stygian Abyss's staining things (game/crafting/staining.ts does what they
 * do):
 *
 * - Clippers (1112117), a tinker's tool, sold by tinkers and made by them of
 *   four ingots: used from the pack on a decorative plant within two paces,
 *   they cut it into plant clippings or dry reeds of its colour, as set from
 *   their menu ("Set to clip plants", "Set to cut reeds"). They wear out.
 * - A plant pigment (1112132), a cook's or an alchemist's, of clippings and
 *   an empty bottle: used on another pigment, the two mix.
 * - A natural dye (1112136), of a pigment and colour fixative: five uses, each
 *   colouring one thing in the pack.
 * - The empty venom vial a glassblower makes (1112215): used on a silver
 *   serpent held by a snake charmer's charm, it may draw off its venom.
 */

const staining = (thing: Thing): Staining | undefined => thing.engine.service<Staining>('staining');

const clippers = item('clippers', {
  graphic: 0x0dfc,
  alsoGraphics: [0x0dfd],
  hue: 1168,
  since: 'sa',
  onCreate(thing) {
    thing.set('cliloc', 1112117); // clippers
    thing.set('weight', 1);
    if (thing.data['uses'] === undefined) thing.set('uses', 25 + Math.floor(Math.random() * 51));
  },
  onUse: (thing, by) => staining(thing)?.useClippers(thing, by),
  tooltip: (thing) => [{ cliloc: 1060584, args: String(Number(thing.data['uses'] ?? 0)) }], // uses remaining: ~1_val~
});

const pigment = item('plant pigment', {
  graphic: 0x0f02,
  since: 'sa',
  onCreate(thing) {
    thing.set('cliloc', 1112132); // plant pigment
    thing.set('weight', 1);
    staining(thing)?.colour(thing, String(thing.data['pigment'] ?? 'plain'));
  },
  onUse: (thing, by) => staining(thing)?.usePigment(thing, by),
});

const dye = item('natural dye', {
  graphic: 0x182b,
  since: 'sa',
  onCreate(thing) {
    thing.set('cliloc', 1112136); // natural dye
    thing.set('weight', 1);
    if (thing.data['uses'] === undefined) thing.set('uses', 5);
    staining(thing)?.colour(thing, String(thing.data['pigment'] ?? 'plain'));
  },
  onUse: (thing, by: Being) => staining(thing)?.useDye(thing, by),
  tooltip: (thing) => [{ cliloc: 1060584, args: String(Number(thing.data['uses'] ?? 0)) }], // uses remaining: ~1_val~
});

const vial = item('empty venom vial', {
  graphic: 0x0e24,
  since: 'sa',
  onCreate(thing) {
    thing.set('cliloc', 1112215); // empty venom vial
    thing.set('weight', 1);
  },
  onUse: (thing, by) => staining(thing)?.useVial(thing, by),
});

export default [clippers, pigment, dye, vial];
