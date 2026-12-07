import { system } from '@uojs/server/scripting';
import { declareJob, declareSeason, scheduleOf } from '@uojs/server/schedule';

/**
 * A harvest fair, to show the scheduler and calendar (game/schedule; the
 * guide is https://uojs.dev/docs/api/systems#the-scheduler): a season, a gift once a day, and a draw each
 * week, all by the real world's clock in the shard's time zone, and none of
 * them lost or done twice over a restart.
 *
 *     [fair           what the fair is doing, and your gift for today if you have not had it
 *
 * - The fair is a season: the first fourteen days of October. It is begun
 *   and ended once each year, words to everyone as it does, even if the
 *   server was down as it turned (as it comes back, then).
 * - While it is on, each player may have a basket of apples once a day: the
 *   day comes round at the shard's midnight, not twenty-four hours later.
 * - Each Friday at eight in the evening, while it is on, a name is drawn from
 *   those who had a basket that week, and they are given 500 gold. Missed
 *   while the server was down, the draw is held once as it comes back.
 */

const FAIR = 'harvest fair';
/** The draw's prize: gold coins. */
const PRIZE = 0x0eed;
const PRIZE_GOLD = 500;

declareSeason({
  name: FAIR,
  title: 'The harvest fair: a basket a day, and a draw on Fridays',
  span: { from: '10-01', days: 14 },
  onStart: () => shardOf?.broadcast('The harvest fair has begun! Say [fair for your basket.'),
  onEnd: () => shardOf?.broadcast('The harvest fair is over for another year.'),
  file: import.meta.url,
});

// The shard to speak through, as the fair's system starts (a season's start may come before).
let shardOf: { broadcast(text: string): void } | undefined;

export default system(
  'harvest-fair',
  ({ engine, shard, store, command }) => {
    shardOf = shard;
    const schedule = () => scheduleOf(engine);
    /** Those who had a basket this week, by the week's number (an old week's is forgotten). */
    const entrants = (week: number): number[] => store.get<number[]>(`entrants:${week}`) ?? [];

    declareJob({
      name: 'harvest fair draw',
      title: 'A prize to one who had a basket this week',
      rule: { every: 'week', on: 'friday', at: '20:00' },
      when: () => schedule()?.isOn(FAIR) === true,
      run({ at, late }) {
        const week = schedule()!.period('week', at);
        const names = entrants(week);
        store.delete(`entrants:${week}`);
        if (names.length === 0) return;
        const serial = names[Math.floor(Math.random() * names.length)]!;
        const winner = shard.being(serial);
        const name = shard.nameOf(serial) ?? 'someone';
        shard.broadcast(
          `${late > 60 ? 'The draw that was missed: ' : ''}${name} wins the harvest fair's draw!`,
        );
        // Not in the game: the prize waits for them.
        if (winner) winner.give(PRIZE, PRIZE_GOLD);
        else store.set(`prize:${serial}`, true);
      },
      file: import.meta.url,
    });

    command('fair', {
      usage: 'fair',
      help: 'what the harvest fair is doing, and your basket for today',
      run(by) {
        const s = schedule();
        if (!s) return by.tell('There is no calendar on this shard.');
        const season = s.season(FAIR);
        if (!season?.on)
          return by.tell(
            `The harvest fair is not on. It is next from ${season ? s.show(season.from) : 'the first of October'}.`,
          );
        if (store.get(`prize:${by.serial}`)) {
          store.delete(`prize:${by.serial}`);
          by.give(PRIZE, PRIZE_GOLD);
          by.tell(`Your prize from the draw: ${PRIZE_GOLD} gold!`);
        }
        if (!s.ready(by, 'fair basket'))
          return by.tell(
            `You have had today's basket. Another in ${Math.ceil(s.left(by, 'fair basket') / 3600)} hours, as the day turns.`,
          );
        s.use(by, 'fair basket', 'day');
        by.give(0x09d0, 10); // apples
        const week = s.period('week');
        const names = entrants(week);
        if (!names.includes(by.serial)) store.set(`entrants:${week}`, [...names, by.serial]);
        by.tell("A basket of the fair's apples, and your name in Friday's draw.");
      },
    });
  },
  'An example: a harvest fair in October, a basket a day and a draw each Friday, by the scheduler.',
);
