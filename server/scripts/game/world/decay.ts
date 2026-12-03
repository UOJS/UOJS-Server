import { system, type Thing } from '@uojs/server/scripting';

/**
 * Things left on the ground do not stay for ever: an hour after an item was
 * last put down, it is gone. Without this the world slowly fills with every
 * arrow and scrap anyone ever dropped.
 *
 * The hour is the classic game's. What decays and what does not:
 * - Only items lying on the ground. Anything carried, worn or in a container
 *   is somebody's.
 * - Not the scenery: items staff have fixed in place, doors and house signs.
 * - Not what is locked down or secure inside a house (game/housing/houses.ts):
 *   that is the house's to keep. Anything else left loose on a house's floor
 *   decays as it would outside, so a house keeps only what fits its lockdown
 *   and storage limits. What lies in a container is never looked at, locked
 *   down or not: only what lies on the ground decays.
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

    /**
     * Whether a house keeps something: locked down or secure, and inside one.
     * Locking down also fixes a thing in place, which already keeps it off the
     * ground's list; the marks are looked at as well so that nothing a house
     * holds is ever cleared away by mistake.
     */
    const keptByHouse = (thing: Thing): boolean =>
      (thing.data['lockedDown'] !== undefined || thing.data['secure'] !== undefined) &&
      engine.inHouse(thing);

    every(LOOK_EVERY, () => {
      if (!mine.on) return;
      for (const thing of engine.lyingAbout(mine.minutes * 60)) {
        if (keptByHouse(thing)) continue;
        if (engine.mayDecay(thing)) thing.remove();
        else engine.putDownAfresh(thing);
      }
    });
  },
  'Clears away what is left lying on the ground.',
);
