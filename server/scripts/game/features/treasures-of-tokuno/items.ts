import { item, type Being, type Thing } from '@uojs/server/scripting';
import type { TreasuresOfTokuno } from './index.ts';

/**
 * The Pigments of Tokuno, a treasure of Tokuno (game/features/treasures-of-tokuno/index.ts): a pot of dye
 * that colours an artifact, or a thing of a coloured metal or leather, its own
 * colour, so many times. One of no colour is a minor treasure, to be handed to
 * Ihara Soko, and dyes nothing a colour of its own (it takes the colour away);
 * one of the ten colours Ihara Soko gives as a greater reward has fifty uses.
 * The later Treasures' pigments are the same thing: the metal pigments (one
 * use, a metal hue, no name for it; fifty uses of a named one from Ihara
 * Soko) and the lesser pigments (one use, of one of ten named colours).
 *
 * Its tooltip names its colour, by the client's words, and its uses left. What
 * using it does is the system's.
 */

const treasures = (who: Being): TreasuresOfTokuno | undefined =>
  who.engine.service<TreasuresOfTokuno>('treasures-of-tokuno');

export default [
  item('pigments of tokuno', {
    graphic: 0x0eff,
    since: 'se',
    onCreate: (thing: Thing) => {
      thing.set('cliloc', 1070933); // Pigments of Tokuno
      if (thing.data['uses'] === undefined) thing.set('uses', 10);
    },
    onLook: () => ({ cliloc: 1070933 }),
    onUse: (thing, by) => treasures(by)?.usePigments(thing, by),
    tooltip: (thing) => {
      const colour = thing.data['colour'];
      return [
        ...(typeof colour === 'number' && colour > 0 ? [{ cliloc: colour }] : []),
        { cliloc: 1060584, args: String(Number(thing.data['uses'] ?? 0)) }, // uses remaining: ~1_val~
      ];
    },
  }),
];
