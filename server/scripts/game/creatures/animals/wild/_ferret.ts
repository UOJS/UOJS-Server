import type { Creature, CreatureHooks } from '@uojs/server/scripting';

/**
 * How ferrets talk among themselves: one that has another ferret within three
 * tiles says "dook", "dook dook" or "dook dook dook!", and then keeps quiet
 * for twenty to thirty seconds; half the time the other answers five to
 * eight seconds later, if it is not keeping quiet itself.
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */
const WORDS = ['dook', 'dook dook', 'dook dook dook!'] as const;
const FERRETS = new Set(['ferret', 'shimmeringferret']);
const QUIET = 'ferretQuietUntil';
const between = (low: number, high: number): number =>
  low + Math.floor(Math.random() * (high - low + 1));

const isFerret = (who: { kind: string }): boolean => FERRETS.has(who.kind.replace(/ /g, ''));

/** Says its word, unless it is keeping quiet. True if it spoke. */
export function dook(self: Creature): boolean {
  if (self.dead || self.gone || Number(self.data[QUIET] ?? 0) > self.engine.now()) return false;
  self.say(WORDS[Math.floor(Math.random() * WORDS.length)]!);
  self.data[QUIET] = self.engine.now() + between(20, 30);
  return true;
}

export const ferretTalk: CreatureHooks = {
  onThink(self) {
    if (Number(self.data[QUIET] ?? 0) > self.engine.now()) return;
    const other = self.nearby(3).find((one) => !one.isPlayer && !one.dead && isFerret(one)) as
      Creature | undefined;
    if (!other || !dook(self)) return;
    if (Math.random() < 0.5) self.after(between(5, 8), () => void dook(other));
  },
};
