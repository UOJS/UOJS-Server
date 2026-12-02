import { system } from '@uojs/server/scripting';
import { scheduleOf } from '../../schedule/_api.ts';
import { nextSeason, type SeasonalEvent } from './_data.ts';

/**
 * The seasonal events: those the game ran for a time each year or now and
 * then, which staff turn on, off, or leave to run in their season. Each is
 * its own system's, with its own settings (made by _data.ts for
 * the later ones: off, on or in season, the day its season begins and how
 * many days it lasts); this lists them together, as the game's own seasonal
 * event menu did, for staff, the panel and the API:
 *
 * - the Treasures of Tokuno (Samurai Empire): its creatures' treasures, on
 *   or off (game/features/treasures-of-tokuno/index.ts);
 * - the holiday gifts (game/features/holiday-gifts/index.ts): High Seas' of 2014 (Publish 88),
 *   on or off; Time of Legends' of 2015, 2016 and 2017 (Publishes 91, 95 and
 *   98.2) and Endless Journey's of 2018 and 2019 (Publishes 103 and 107), each
 *   off, on, or in its season as it was given, listed from its era;
 * - the Treasures of Doom (High Seas, Publish 87): off, on, or in season,
 *   21 October to 6 December (game/features/treasures-of-doom/index.ts);
 * - the Treasures of Kotl City (Time of Legends, Publish 94): off, on, or in
 *   season, from 1 October for sixty days (game/features/kotl-city/index.ts);
 * - the Treasures of the Sorcerer's Dungeon (Time of Legends, Publish 98):
 *   off, on, or in season, from 15 August for 92 days (game/features/sorcerers-dungeon/index.ts);
 * - the anniversary gifts, each of its era: the 9th (Mondain's Legacy,
 *   Publish 43), the 12th (Stygian Abyss, Publish 61), the 13th to 17th (High
 *   Seas, Publishes 68.3, 72, 78, 83 and 86), and the 18th, 19th and 20th (Time
 *   of Legends, Publishes 90, 94 and 98.1), and the 21st to 24th (Endless
 *   Journey, Publishes 101, 106, 109 and 111): each off, on, or in its season
 *   as it was given, listed from its era on (game/features/anniversary-gifts/index.ts);
 * - the Artisan Festival (Time of Legends, Publish 95): off, on, or in
 *   season, from 1 December for 31 days, 36 from Endless Journey
 *   (game/features/artisan-festival/index.ts);
 * - the Treasures of Khaldun (Endless Journey, Publish 101): off, on, or in
 *   season, from 1 October for 61 days (game/features/treasures-of-khaldun/index.ts);
 * - Rising Tide (Endless Journey, Publish 104): on or off, on by default, as
 *   it stayed in the game (game/features/rising-tide/index.ts);
 * - the Krampus encounter (Endless Journey, Publish 103): off, on, or in
 *   season, from 1 December for sixty days (game/features/krampus/index.ts);
 * - Jolly Roger (Endless Journey, Publish 107): on or off, on by default, as
 *   it stayed in the game (game/features/jolly-roger/index.ts);
 * - Forsaken Foes (Endless Journey, Publish 106): off, on, or in season,
 *   from 17 September for 189 days (game/features/forsaken-foes/index.ts).
 *
 * An event's system is asked `seasonalEvent()` for how it stands, or
 * `seasonalEvents()` where one system has more than one. Each names its
 * season to the scheduler (game/schedule, by `eventSeason` in _data.ts), which
 * begins and ends it once each time and shows it on the panel's Schedule
 * list; its days begin at the shard's midnight, in the time zone staff set
 * for the schedule system (UTC unless they set another). Staff:
 * "[seasonalevents", the panel's World page, `GET /api/seasonal-events`.
 * Offered as "seasonal-events": `list()`, `running(key)`.
 */

/** The systems that are seasonal events, each offering `seasonalEvent()`. A later event's system is put here. */
const EVENT_SYSTEMS = [
  'treasures-of-tokuno',
  'holiday-gifts',
  'treasures-of-doom',
  'kotl-city',
  'sorcerers-dungeon',
  'anniversary-gifts',
  'treasures-of-khaldun',
  'rising-tide',
  'artisan-festival',
  'krampus-encounter',
  'jolly-roger',
  'forsaken-foes',
];

export interface SeasonalEventStatus extends SeasonalEvent {
  /** Whether its expansion has come. */
  readonly ofEra: boolean;
  /** Its season this year or next, where it has one: when it begins and ends (ISO times). */
  readonly next: { readonly start: string; readonly end: string } | null;
}

export interface SeasonalEvents {
  /** Every seasonal event whose system is running, as each stands now. */
  list(): SeasonalEventStatus[];
  /** Whether an event runs now, by its key; false for one not running here. */
  running(key: string): boolean;
}

export default system(
  'seasonal-events',
  ({ engine, use, provide, command }) => {
    function list(): SeasonalEventStatus[] {
      const schedule = scheduleOf(engine);
      const now = new Date((schedule?.now() ?? engine.wallClock()) * 1000);
      const zone = schedule?.timeZone() ?? 'UTC';
      return EVENT_SYSTEMS.flatMap((name) => {
        const one = use<{
          seasonalEvent?(): SeasonalEvent;
          seasonalEvents?(): readonly SeasonalEvent[];
        }>(name);
        const events = one?.seasonalEvents?.() ?? (one?.seasonalEvent ? [one.seasonalEvent()] : []);
        return events.map((event) => {
          const next = event.season ? nextSeason(event.season, now, zone) : undefined;
          return {
            ...event,
            ofEra: engine.era.atLeast(event.since),
            next: next
              ? {
                  start: new Date(next.start).toISOString(),
                  end: new Date(next.end).toISOString(),
                }
              : null,
          };
        });
      });
    }
    const running = (key: string): boolean => list().some((one) => one.key === key && one.running);

    command('seasonalevents', {
      access: 'gm',
      usage: 'seasonalevents',
      help: 'says how each seasonal event stands: how it is set, whether it runs, and its season (each is set on the panel’s Scripts page, by its own system)',
      run(by) {
        const events = list();
        if (events.length === 0) return by.tell('No seasonal event is running here.');
        for (const one of events)
          by.tell(
            `${one.name} (${one.publish}): ${one.ofEra ? `${one.mode}, ${one.running ? 'running' : 'not running'}` : 'not of this era'}${one.next ? `; its season ${one.next.start.slice(5, 10)} for ${one.season?.days ?? 0} days` : ''}.`,
          );
      },
    });

    provide('seasonal-events', { list, running } satisfies SeasonalEvents);
  },
  "The seasonal events listed together: each event (the Treasures of Tokuno, the holiday gifts of 2014 to 2019, the Treasures of Doom, the Treasures of Kotl City, the Treasures of the Sorcerer's Dungeon, the anniversary gifts from the 9th to the 24th, the Artisan Festival, the Treasures of Khaldun, Rising Tide, the Krampus encounter, Jolly Roger, Forsaken Foes) with how it is set, whether it runs and its season.",
);
