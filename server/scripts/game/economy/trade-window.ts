import { system, type Being } from '@uojs/server/scripting';

/**
 * The secure trade window's pause, from Endless Journey (Publish 100, June
 * 2018: "There is now a delay when toggling acceptance of trades in the
 * trade window"). A trader's tick may not be changed again until so long
 * after they last changed it, nor put on until so long after either box or
 * either offer of gold changed: what was offered cannot be swapped in the
 * moment before the other ticks. A tick sent too soon is not taken, and the
 * window is shown as it stands (the trade itself is the server's,
 * world/secure-trade.ts, which asks this system how long).
 *
 * The note gives no length: a second is this server's, and the shard's
 * setting may make it longer, or nothing. Before Endless Journey there is
 * none.
 *
 * Offered as "trade-window".
 */
export interface TradeWindow {
  /** The seconds someone waits before changing their tick in a secure trade: 0 before Endless Journey. */
  tickPause(who: Being): number;
}

export default system(
  'trade-window',
  ({ engine, settings, provide }) => {
    const mine = settings({
      pause: {
        label: 'Pause before a trade tick may change',
        help: "From Endless Journey (Publish 100): how long after a trader changes their tick, or the trade's boxes or offers change, before they may tick again. Publish 100 gave no length; 0 turns the pause off.",
        type: 'number',
        default: 1,
        min: 0,
        max: 10,
        unit: 'seconds',
      },
    });
    provide('trade-window', {
      tickPause: (who) => (engine.era.atLeast('ej') && who.isPlayer ? mine.pause : 0),
    } satisfies TradeWindow);
  },
  {
    about:
      "From Endless Journey (Publish 100): the secure trade window's pause before a trader's tick may change again.",
    since: 'ej',
  },
);
