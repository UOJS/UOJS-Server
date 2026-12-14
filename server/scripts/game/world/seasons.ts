import { system, type Being, type Season } from '@uojs/server/scripting';

/**
 * The season the client draws the land in: its trees and its grass. Spring
 * all the year, unless staff choose another, for the whole shard or for
 * Felucca apart (which many remember desolate).
 *
 * A player is told it as they come in, as they go to another map, and within
 * a few seconds of its being changed. A script may show one player a season
 * of their own (`setSeason`), which comes before this.
 *
 * Offered as "seasons": `seasonFor(who)`, which the server asks. A shard's
 * system that provides the same name is asked in place of this one: for a
 * season that follows the calendar, or differs by place.
 */

const SEASONS: readonly Season[] = ['spring', 'summer', 'autumn', 'winter', 'desolation'];
const ALIKE = 'the same';
const FELUCCA = 0;

export interface Seasons {
  seasonFor(who: Being): Season | undefined;
}

export default system(
  'seasons',
  ({ provide, settings }) => {
    const mine = settings({
      season: {
        label: 'Season',
        help: 'How the client draws trees and grass. Desolation is bare and dead.',
        type: 'choice',
        default: 'spring',
        options: SEASONS,
      },
      felucca: {
        label: 'Season in Felucca',
        help: 'A season of its own for Felucca, or the same as everywhere.',
        type: 'choice',
        default: ALIKE,
        options: [ALIKE, ...SEASONS],
      },
    });

    const seasonFor = (who: Being): Season | undefined => {
      const said = who.map === FELUCCA && mine.felucca !== ALIKE ? mine.felucca : mine.season;
      return SEASONS.find((one) => one === said);
    };

    provide('seasons', { seasonFor } satisfies Seasons);
  },
  'The season the client draws the land in: spring, unless you choose another.',
);
