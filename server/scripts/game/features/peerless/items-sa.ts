import { item, type Being, type Thing, type TooltipLine } from '@uojs/server/scripting';

/**
 * Stygian Abyss's instanced lairs and what goes with them, from that
 * expansion on (game/features/peerless/sa.ts does what they do).
 *
 * - The keys: a rare serpent egg for Medusa's lair (1112575; one of three
 *   colours), found in a serpent's nest by the lair; a lesser draconic orb
 *   for the Stygian Dragon's (1113515), from a fairy dragon's body. Blessed,
 *   each with twelve hours to live, counted while the world runs.
 * - The braziers on each lair's platform, four, each taking one key; the
 *   platform's three lights, one for each copy of the lair, red while it is
 *   taken; the gate a party goes in by (a minute, its own party alone), and
 *   the gates out of each copy.
 * - A serpent's nest (1112582): reached into by hand, or searched by a snake
 *   charmed to it with a snake charmer flute (1112174, of 50 to 80 uses).
 * - Gorgon lenses (1112625), a tinker's, set into a helm, a gorget or
 *   necklace, earrings or a shield against Medusa's gaze.
 * - The Stygian Dragon's head, a trophy from its body.
 */

interface SaPeerlessItems {
  track(thing: Thing): void;
  keyTooltip(thing: Thing): TooltipLine[];
  useBrazier(brazier: Thing, by: Being): void;
  stepEnterGate(gate: Thing, who: Being): void;
  stepExitGate(gate: Thing, who: Being): void;
  useNest(nest: Thing, by: Being): void;
  stepNest(nest: Thing, who: Being): void;
  useFlute(flute: Thing, by: Being): void;
  useLens(lens: Thing, by: Being): void;
}
const service = (thing: Thing): SaPeerlessItems | undefined =>
  thing.engine.service<SaPeerlessItems>('sa-peerless');

const EGG_HUES = [0x21, 0x4ac, 0x41c];

const key = (kind: string, graphic: number, label: number, hue?: () => number) =>
  item(kind, {
    graphic,
    since: 'sa',
    onCreate(thing) {
      thing.set('label', label);
      thing.set('cliloc', label);
      thing.set('weight', 1);
      if (hue) thing.setHue(hue());
      service(thing)?.track(thing);
    },
    tooltip: (thing) => service(thing)?.keyTooltip(thing) ?? [],
  });

export default [
  key('rare serpent egg', 0x41bf, 1112575, () => EGG_HUES[Math.floor(Math.random() * 3)]!),
  key('draconic orb', 0x573e, 1113515, () => 0x80f),
  item('sa peerless brazier', {
    name: 'altar', // 1024622
    graphic: 0x19bb,
    hue: 0x15f,
    since: 'sa',
    onUse: (brazier, by) => service(brazier)?.useBrazier(brazier, by),
  }),
  item('sa peerless light', { name: 'light', graphic: 0x1ecf, since: 'sa' }),
  item('instance enter gate', {
    name: 'moongate',
    graphic: 0x0f6c,
    hue: 0x484,
    since: 'sa',
    onStep: (gate, who) => service(gate)?.stepEnterGate(gate, who),
  }),
  item('instance exit gate', {
    name: 'moongate',
    graphic: 0x0f6c,
    hue: 0x488,
    since: 'sa',
    ghosts: true,
    onStep: (gate, who) => service(gate)?.stepExitGate(gate, who),
  }),
  item('serpent nest', {
    graphic: 0x2233,
    hue: 0x456,
    since: 'sa',
    onCreate: (thing) => thing.set('cliloc', 1112582), // a serpent's nest
    onUse: (nest, by) => service(nest)?.useNest(nest, by),
    onStep: (nest, who) => service(nest)?.stepNest(nest, who),
    // A nest stays where it lies until it collapses.
    onDecay: () => false,
  }),
  item('snake charmer flute', {
    graphic: 0x2805,
    hue: 0x187,
    since: 'sa',
    onCreate(thing) {
      thing.set('cliloc', 1112174); // snake charmer flute
      thing.set('uses', 50 + Math.floor(Math.random() * 31));
    },
    onUse: (flute, by) => service(flute)?.useFlute(flute, by),
    tooltip: (thing) => [{ cliloc: 1060584, args: String(Number(thing.data['uses'] ?? 0)) }], // uses remaining: ~1_val~
  }),
  item('gorgon lense', {
    graphic: 0x26b1,
    hue: 1266,
    since: 'sa',
    onCreate(thing) {
      thing.set('cliloc', 1112625); // Gorgon Lense
      if (thing.data['lens'] === undefined) thing.set('lens', 'regular');
    },
    onUse: (lens, by) => service(lens)?.useLens(lens, by),
  }),
  item('stygian dragon head', { graphic: 0x2db4, since: 'sa' }),
];
