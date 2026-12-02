import { system, type Being } from '@uojs/server/scripting';
import { INNS } from './_inns.ts';
import type { EndlessAccounts } from '../social/endless-accounts.ts';

/**
 * Leaving the game, in every era.
 *
 * When a player's connection closes their character stays in the world for
 * five minutes, where it can still be fought, robbed and killed, unless it is
 * somewhere safe; playing it again within that time picks it up where it
 * stands. It goes at once:
 * - for staff;
 * - for the young (game/social/young.ts);
 * - for one who has just used a bedroll in a secure camp (game/skills/camping.ts says so,
 *   by `campedOut`);
 * - in an inn (the places with no logout delay: _inns.ts), unless they
 *   are in a quarrel, or a criminal;
 * - inside a house they are a friend of (or own), unless they have fought a
 *   player in the last thirty seconds.
 *
 * From Endless Journey an Endless Journey account's safe logout is at "Inns &
 * Taverns Only" (Publish 99; game/social/endless-accounts.ts): neither a house nor a
 * secure camp lets it go at once. Young or not is the young's own rule.
 *
 * The inns are marked out as this system's regions, so they are named where
 * a player stands. Offered as "logout": `lingerSeconds(who)`, which the
 * server asks as the connection closes.
 */

export interface Logout {
  /** How long someone would stay in the world if their connection closed now, in seconds: 0 to go at once. */
  lingerSeconds(who: Being): number;
  /** Someone has made camp and chosen to sleep: their next leaving is at once. */
  campedOut(who: Being): void;
}

/** How lately a fight with a player keeps someone from leaving at once from their house. */
const COMBAT_HEAT_SECONDS = 30;

export default system(
  'logout',
  ({ engine, settings, region, provide, use, onLogin }) => {
    const mine = settings({
      lingerMinutes: {
        label: 'How long a character stays in the world after its player leaves',
        help: 'Anywhere not safe: five minutes by default. An inn, a house of their own, a secure camp, the young and staff leave at once.',
        type: 'number',
        default: 5,
        min: 0,
        max: 60,
        step: 0.5,
        unit: 'minutes',
      },
    });

    // Haven's, of the era and the Haven the map has (the scripts are read again as the era moves on).
    const here = INNS.filter(
      (inn) =>
        (inn.since === undefined || engine.era.atLeast(inn.since)) &&
        (inn.until === undefined || !engine.era.atLeast(inn.until)) &&
        (inn.place === undefined || inn.place === engine.haven),
    );
    for (const inn of here)
      region(inn.name, inn.rects, {
        map: inn.map,
        ...(inn.heights ? { heights: inn.heights } : {}),
      });
    const innNames = new Set(here.map((inn) => inn.name));
    const inAnInn = (who: Being): boolean => who.regions.some((name) => innNames.has(name));

    /** Those who have bedded down in a secure camp, until they next come into the game. */
    const camped = new Set<number>();
    onLogin((who) => void camped.delete(who.serial));

    function lingerSeconds(who: Being): number {
      if (!who.isPlayer || who.isStaff) return 0;
      const endless = use<EndlessAccounts>('endless-accounts')?.isEndless(who) === true;
      if (camped.has(who.serial) && !endless) return 0;
      if (use<{ isYoung(who: Being): boolean }>('young')?.isYoung(who) === true) return 0;
      const { aggressors, aggressed } = who.quarrels;
      if (inAnInn(who) && aggressors.size === 0 && aggressed.size === 0 && !who.criminal) return 0;
      if (
        !endless &&
        use<{ isFriendIn(who: Being): boolean }>('houses')?.isFriendIn(who) === true
      ) {
        const now = engine.now();
        const heated = [...aggressed.values()].some(
          (quarrel) => quarrel.player && now - quarrel.at < COMBAT_HEAT_SECONDS,
        );
        if (!heated) return 0;
      }
      return mine.lingerMinutes * 60;
    }

    provide('logout', {
      lingerSeconds,
      campedOut: (who: Being) => void camped.add(who.serial),
    } satisfies Logout);
  },
  'Leaving the game: a character stays in the world five minutes after its player goes, unless in an inn, their own house or a secure camp.',
);
