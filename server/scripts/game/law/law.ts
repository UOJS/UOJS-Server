import { LAWLESS, kernel } from '@uojs/server/core';
import type { Law, Mobile } from '@uojs/server/core';
import type { Being } from '@uojs/server/scripting';

/**
 * How the server asks the law.
 *
 * The law is a script written against the handles other scripts use:
 * game/law/crime.ts. The server asks it things about its own mobiles, in
 * every packet that shows someone, so this stands between the two: it gives
 * the world a law that finds the being for each mobile and asks whoever
 * provides "law". With no such script there is no law: nobody is a criminal
 * and nothing is a crime.
 */

/** What the script offers under the name "law". */
export interface LawScript {
  notoriety(viewer: Being, target: Being): number;
  seenAs?(target: Being): (viewer: Being) => number;
  isMurderer(kills: number): boolean;
  harmful(attacker: Being, target: Being): void;
  beneficial(helper: Being, target: Being): void;
  /** Whether someone is in the heat of battle: at odds with another player, not with a monster; with `aggressedOnly`, only with those they attacked. */
  heatOfBattle(who: Being, aggressedOnly?: boolean): boolean;
  criminalAction(who: Being, announce: boolean): void;
  /** A thief has stolen, or tried to, from an innocent player: that player may attack them freely until the thief dies (saved). */
  permaFlag(thief: Being, victim: Being): void;
  /** The players who may attack a thief freely, by serial. */
  permaFlagged(thief: Being): number[];
  entered(who: Being): void;
  left(who: Being): void;
  playerDied(victim: Being): void;
  pardon(serial: number): boolean;
  murdererPenalty(who: Being): boolean;
  corpseNotoriety(
    looter: Being,
    corpse: { owner: number; criminal?: boolean; murderer?: boolean; fairGame?: number[] },
  ): number;
  lootingIsCrime(
    looter: Being,
    corpse: { owner: number; criminal?: boolean; murderer?: boolean; fairGame?: number[] },
  ): boolean;
}

export default kernel('law', ({ world }) => {
  const script = (): LawScript | undefined => world.services.get('law') as LawScript | undefined;
  const being = (mobile: Mobile): Being => world.handleOf?.(mobile) as Being;
  /** Asks the script, and answers as a world without law would if there is none or it has nothing to say. */
  const ask = <T>(otherwise: T, what: (law: LawScript) => T | undefined): T => {
    const law = world.handleOf ? script() : undefined;
    return law ? (what(law) ?? otherwise) : otherwise;
  };
  const law: Law = {
    notoriety: (viewer, target) =>
      ask(LAWLESS.notoriety(viewer, target), (s) => s.notoriety(being(viewer), being(target))),
    seenAs: (target) => {
      const seen = ask<((viewer: Being) => number) | undefined>(undefined, (s) =>
        s.seenAs?.(being(target)),
      );
      if (!seen) return (viewer) => law.notoriety(viewer, target);
      return (viewer) => {
        try {
          return seen(being(viewer)) ?? LAWLESS.notoriety(viewer, target);
        } catch {
          // Asked of the two alone, what is wrong is told in the log, and nobody else's view of them is held up.
          return law.notoriety(viewer, target);
        }
      };
    },
    isMurderer: (of) => ask(false, (s) => s.isMurderer(of.kills ?? 0)),
    refresh: (mobile) => being(mobile)?.showAfresh(),
    harmful: (attacker, target) => ask(undefined, (s) => s.harmful(being(attacker), being(target))),
    beneficial: (helper, target) =>
      ask(undefined, (s) => s.beneficial(being(helper), being(target))),
    criminalAction: (mobile, announce) =>
      ask(undefined, (s) => s.criminalAction(being(mobile), announce)),
    entered: (mobile) => ask(undefined, (s) => s.entered(being(mobile))),
    left: (mobile) => ask(undefined, (s) => s.left(being(mobile))),
    playerDied: (victim) => ask(undefined, (s) => s.playerDied(being(victim))),
    pardon: (serial) => ask(false, (s) => s.pardon(serial)),
    murdererPenalty: (mobile) => ask(false, (s) => s.murdererPenalty(being(mobile))),
    corpseNotoriety: (looter, corpse) =>
      ask(LAWLESS.corpseNotoriety(looter, corpse), (s) => s.corpseNotoriety(being(looter), corpse)),
    lootingIsCrime: (looter, corpse) => ask(false, (s) => s.lootingIsCrime(being(looter), corpse)),
  };
  world.law = law;
});
