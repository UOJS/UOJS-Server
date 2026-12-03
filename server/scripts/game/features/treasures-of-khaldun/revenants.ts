import { system, type Being, type Spot } from '@uojs/server/scripting';
import { raiseRevenant } from '../../creatures/monsters/undead/khaldun-revenant.ts';
import { DUNGEON, FELUCCA, TRAMMEL } from './_data.ts';

/**
 * Khaldun's revenants: where a player murders another in Khaldun, a revenant
 * rises at the body and goes for the murderer.
 *
 * - Both the one slain and the killer are in Khaldun when it happens.
 * - The killer is a player, or a pet or summoned creature of one (its master
 *   is the murderer).
 * - It is a murder: the killer's attack on the one slain was a crime, so it is
 *   one they could be reported for.
 * - One revenant for each murderer at a time; it is gone when the murderer
 *   dies, after ten minutes, or at a restart
 *   (`creatures/monsters/undead/khaldun-revenant.ts`).
 *
 * This is the dungeon's own, in every era it stands; the Treasures of Khaldun
 * (index.ts) are a later event in it.
 */
export default system(
  'khaldun-revenants',
  ({ engine, shard, onDeath }) => {
    const inKhaldun = (spot: Spot & { map?: number }): boolean =>
      (spot.map === FELUCCA || spot.map === TRAMMEL) && engine.placeAt(spot)?.name === DUNGEON;

    /** The murderer of a player just slain in Khaldun, if it was a murder there. */
    function murdererOf(victim: Being, killer: Being | undefined): Being | undefined {
      if (!victim.isPlayer || !killer) return undefined;
      const murderer = killer.isPlayer ? killer : killer.master;
      if (!murderer?.isPlayer || murderer.is(victim) || murderer.dead || murderer.gone)
        return undefined;
      if (!inKhaldun(victim) || !inKhaldun(murderer)) return undefined;
      // A crime against the one slain is what lets them report the killer: the same test here.
      const quarrel = victim.quarrels.aggressors.get(murderer.serial);
      return quarrel?.player && quarrel.criminal ? murderer : undefined;
    }

    onDeath((victim, killer) => {
      const murderer = murdererOf(victim, killer);
      if (!murderer) return;
      const made = raiseRevenant(
        { map: victim.map, x: victim.x, y: victim.y, z: victim.z },
        murderer,
      );
      if (made)
        shard.emit('raised', {
          ...engine.describe(murderer),
          revenant: made.serial,
          victim: engine.describe(victim),
        });
    });
  },
  {
    about:
      "Khaldun's revenants: a player who murders another in Khaldun has a revenant rise at the body and hunt them, one at a time, until they die or ten minutes pass.",
  },
);
