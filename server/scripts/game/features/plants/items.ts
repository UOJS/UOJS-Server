import { item, type Being, type Thing } from '@uojs/server/scripting';
import { PLANT_COLOURS, colourOf, firstGeneration, seedName } from './_data.ts';

/**
 * A seed: a plant's kind
 * and its colour kept with it (`plantType`, `plantHue`), and whether what it
 * grows into is known (`showType`): coloured as its colour is, and named by
 * its colour alone ("bright red seed") until it is ("red poppies seed", as
 * a seed gathered from a plant is).
 *
 * One made by its name and given nothing more (a bogling's, a bog thing's) is
 * of the first generation: campion flowers, a fern or a tribarrel
 * cactus, plain, red, blue or yellow. The Naturalist gives rare ones
 * (game/features/solen-hives/index.ts), and the Solen Matriarchs eat them.
 *
 * Double-clicked from the pack, it asks for a bowl of dirt to be planted in
 * (index.ts). Before Stygian Abyss seeds do not stack: one dropped onto
 * another goes back. From it, seeds of one kind and colour, alike known or
 * not for what they grow into, pile together.
 */

/** The colours handed out by the Naturalist: the hue it shows and the client's word for it. */
export const PLANT_HUES: Readonly<Record<string, { hue: number; cliloc: number; words: string }>> =
  Object.fromEntries(
    ['pink', 'magenta', 'aqua', 'fire red', 'white', 'black'].map((name) => [
      name,
      {
        hue: PLANT_COLOURS[name]!.hue,
        cliloc: PLANT_COLOURS[name]!.cliloc,
        words: PLANT_COLOURS[name]!.words,
      },
    ]),
  );

export default item('seed', {
  name: 'seed',
  graphic: 0x0dcf,
  onCreate(thing) {
    thing.set('weight', 1);
    if (thing.data['plantType'] === undefined) {
      const { kind, hue } = firstGeneration();
      thing.set('plantType', kind);
      thing.set('plantHue', hue);
      thing.setHue(colourOf(hue).hue);
    }
    // Named once whoever made it has said what it is (the Naturalist's rare seeds are made, then told their colour).
    thing.engine.later(0, () => {
      if (thing.exists)
        thing.rename(
          seedName(
            thing.data['plantType'],
            thing.data['plantHue'],
            thing.data['showType'] === true,
          ),
        );
    });
  },
  onUse(thing, by) {
    by.engine.service<{ useSeed(seed: Thing, by: Being): void }>('plants')?.useSeed(thing, by);
  },
  onReceive(thing, given, by) {
    if (given.kind !== 'seed') return undefined;
    if (
      !by.engine.era.atLeast('sa') ||
      given.data['plantType'] !== thing.data['plantType'] ||
      given.data['plantHue'] !== thing.data['plantHue'] ||
      (given.data['showType'] === true) !== (thing.data['showType'] === true)
    )
      return false;
    // The whole of what was dropped joins the pile.
    thing.setAmount(thing.amount + given.amount);
    given.remove();
    return true;
  },
  onLook(thing) {
    if (thing.data['plantHue'] === undefined) return undefined;
    return seedName(
      thing.data['plantType'],
      thing.data['plantHue'],
      thing.data['showType'] === true,
    );
  },
});
