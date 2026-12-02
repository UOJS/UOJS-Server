import { item } from '@uojs/server/scripting';
import { WORKSHOPS, type Crafting } from './crafting.ts';
import type { Gathering } from './gathering.ts';

/**
 * A craftsman's tool: a smith's hammer, a saw, a sewing kit, a scribe's pen.
 * Used, it opens the list of what its trade makes (game/crafting/crafting.ts).
 * A prospector's tool has a sledge hammer's look and is no smith's tool: one
 * known only by its name prospects all the same (game/crafting/gathering.ts).
 */
const [first = 0x0fbb, ...rest] = Object.values(WORKSHOPS).flatMap((workshop) => workshop.tools);

export default item('craft tool', {
  graphic: first,
  alsoGraphics: rest,
  everyOne: true,
  onUse(tool, by) {
    const gathering = by.engine.service<Gathering>('gathering');
    if (gathering?.prospects(tool)) return gathering.prospect(by, tool);
    by.engine.service<Crafting>('crafting')?.open(by, tool);
  },
});
