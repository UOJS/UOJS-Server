import { system, type Being } from '@uojs/server/scripting';

/**
 * Who sees a player's ghost, and a ghost showing itself as it speaks, in
 * every era.
 *
 * The living do not see a ghost: only the dead and staff do, unless the
 * ghost is in war mode, which is how a ghost shows itself. A ghost that
 * speaks shows itself so for five seconds,
 * and fades again after unless it has gone into war mode itself or spoken
 * again since; one already in war mode of its own choosing is left in it.
 * A ghost in war mode still cannot fight. A pet's ghost (a bonded pet) is
 * seen by all: only a player's ghost is hidden from the living.
 *
 * What the living hear of a ghost's words is spirit-speak.ts's: moans,
 * unless they are in contact with the netherworld. From Samurai Empire on
 * a grandmaster of Spirit Speak sees ghosts as the dead do.
 *
 * Offered as "ghosts": whether one sees a ghost, which the server asks of
 * everything a player is shown, and what a ghost does as it speaks.
 */

const MANIFEST_SECONDS = 5;

export interface Ghosts {
  /** Whether `viewer` sees a player's ghost now. */
  seen(viewer: Being, ghost: Being): boolean;
  /** Someone is about to speak: a ghost shows itself. */
  speaking(who: Being): void;
}

export default system(
  'ghosts',
  ({ engine, shard, provide, after, on }) => {
    /** The ghosts showing themselves because they spoke, each with the count of its latest showing. */
    const manifesting = new Map<number, number>();
    let count = 0;

    const seen = (viewer: Being, ghost: Being): boolean =>
      viewer.dead ||
      viewer.isStaff ||
      ghost.warMode ||
      (engine.era.atLeast('se') && viewer.skill('Spirit Speak') >= 100);

    function speaking(who: Being): void {
      if (!who.dead || !who.isPlayer) return;
      // In war mode of its own choosing, it is seen already.
      if (who.warMode && !manifesting.has(who.serial)) return;
      const mine = ++count;
      manifesting.set(who.serial, mine);
      who.setWarMode(true);
      after(MANIFEST_SECONDS, () => {
        if (manifesting.get(who.serial) !== mine) return;
        manifesting.delete(who.serial);
        const ghost = shard.being(who.serial);
        if (ghost?.dead) ghost.setWarMode(false);
      });
    }

    // A ghost that changes its war mode itself is no longer showing itself for having spoken.
    on('player.warmode', (data) => void manifesting.delete(Number(data['serial'])));
    // Nor one that is raised.
    on('player.resurrected', (data) => void manifesting.delete(Number(data['serial'])));

    provide('ghosts', { seen, speaking } satisfies Ghosts);
  },
  'Ghosts: unseen by the living unless in war mode, and showing themselves for a moment as they speak.',
);
