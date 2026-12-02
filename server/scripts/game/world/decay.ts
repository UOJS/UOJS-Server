import { system } from '@uojs/server/scripting';

/**
 * Things left on the ground do not stay for ever: an hour after an item was
 * last put down, it is gone. Without this the world slowly fills with every
 * arrow and scrap anyone ever dropped.
 *
 * The hour is the classic game's. What decays and what does not:
 * - Only items lying on the ground. Anything carried, worn or in a container
 *   is somebody's.
 * - Not the scenery: items staff have fixed in place, doors and house signs.
 * - Not items inside a house. The classic rule is that these decay too unless
 *   locked down; there is no locking down here yet, so until there is, a
 *   house keeps what is put in it.
 * - Not a thing whose own script says it should stay (its onDecay): it has
 *   another hour.
 * - Corpses and what lies in them go on their own, shorter clock.
 */
/** How often the ground is looked over, in seconds. */
const LOOK_EVERY = 60;

export default system(
  'decay',
  ({ engine, settings, every }) => {
    const mine = settings({
      minutes: {
        label: 'How long a thing lies on the ground',
        help: 'From when it was last put down. The classic game has an hour.',
        type: 'number',
        default: 60,
        min: 1,
        max: 10080,
        unit: 'minutes',
      },
      on: {
        label: 'Things left on the ground decay',
        help: 'With this off nothing left lying is ever cleared away.',
        type: 'boolean',
        default: true,
      },
    });

    every(LOOK_EVERY, () => {
      if (!mine.on) return;
      for (const thing of engine.lyingAbout(mine.minutes * 60)) {
        if (engine.inHouse(thing)) continue;
        if (engine.mayDecay(thing)) thing.remove();
        else engine.putDownAfresh(thing);
      }
    });
  },
  'Clears away what is left lying on the ground.',
);
