import { system } from '@uojs/server/scripting';

/**
 * A region with rules of its own, as a script: a patch of ground where the
 * wounded mend and nobody may be harmed. It marks the ground out, tells
 * players when they cross its edge, every few seconds tends whoever is
 * standing in it, and lays down a rule the server asks before any harm is
 * done: by a blow, a spell, or anything else with a name to it.
 *
 * The rectangle is [x, y, width, height] in tiles. This one is around the
 * bank in Britain; move it to wherever suits your shard.
 */
const GROUND = [[1420, 1680, 20, 20]] as const;

export default system(
  'sanctuary',
  ({ shard, region, every, forbid }) => {
    // Asked before the harm is done. Words forbid it and are said to whoever tried; nothing lets it be.
    forbid(
      'harm',
      (by, target) =>
        (target.in('the sanctuary') || by.in('the sanctuary')) &&
        'There is no fighting in the sanctuary.',
    );

    /** Who is standing in it, by serial. */
    const within = new Set<number>();

    region('the sanctuary', GROUND, {
      onEnter(who) {
        within.add(who.serial);
        who.tell('You feel a calm settle over you.');
      },
      onLeave(who) {
        within.delete(who.serial);
        who.tell('The calm lifts.');
      },
    });

    every(5, () => {
      for (const serial of within) {
        const who = shard.being(serial);
        // Gone from the game without walking out.
        if (!who) within.delete(serial);
        else if (!who.dead && who.hits < who.hitsMax) who.heal(3);
      }
    });
  },
  'An example: a place where nobody may be harmed.',
);
