import type { Being } from '@uojs/server/scripting';
import type { GameLoop, Mobile, World } from '@uojs/server/core';
import type { CombatSystem } from './combat.ts';

/**
 * Things that are done to a mobile and last a while: raised and lowered
 * stats, poison, paralysis, and the protective spells.
 *
 * The rules are a script written against the handles other scripts use:
 * game/combat/afflictions.ts. This is only how the engines, which hold the
 * server's own mobiles, ask it: each thing here finds the being for a mobile
 * and asks whoever provides "afflictions". With no such script there are no
 * afflictions, and everything here does nothing.
 *
 * Times are in milliseconds here, as the engines keep them, and in seconds
 * in the script, as scripts do.
 */
export type Stat = 'str' | 'dex' | 'int';
export const STATS: readonly Stat[] = ['str', 'dex', 'int'];

/** What the script offers under the name "afflictions". */
export interface Afflictions {
  recompute(who: Being): void;
  bless(who: Being, stats: readonly Stat[], offset: number, seconds: number): boolean;
  curse(who: Being, stats: readonly Stat[], offset: number, seconds: number): boolean;
  paralyze(who: Being, seconds: number): void;
  free(who: Being): void;
  poison(who: Being, level: number, by: Being | undefined): boolean;
  cure(who: Being, by?: Being | 'staff'): boolean;
  wardProblem(who: Being): string | undefined;
  wardEnded(who: Being): void;
  protect(who: Being, chance: number, seconds: number): void;
  armour(who: Being, bonus: number, seconds: number): boolean;
  nightSight(who: Being, seconds: number, ended: () => void): boolean;
  liftCurses(who: Being): boolean;
  clear(who: Being): void;
}

export class AfflictionSystem {
  private readonly world: World;

  constructor(world: World, _loop: GameLoop, _combat: CombatSystem) {
    this.world = world;
  }

  private get script(): Afflictions | undefined {
    return this.world.services.get('afflictions') as Afflictions | undefined;
  }

  private being(mobile: Mobile): Being;
  private being(mobile: Mobile | undefined): Being | undefined;
  private being(mobile: Mobile | undefined): Being | undefined {
    return mobile ? (this.world.handleOf?.(mobile) as Being | undefined) : undefined;
  }

  /** Asks the script something about a mobile, if there is a script and the mobile can be handed to it. */
  private ask<T>(mobile: Mobile, otherwise: T, what: (script: Afflictions, who: Being) => T): T {
    const [script, who] = [this.script, this.being(mobile)];
    return script && who ? (what(script, who) ?? otherwise) : otherwise;
  }

  recompute(mobile: Mobile): void {
    this.ask(mobile, undefined, (script, who) => script.recompute(who));
  }

  bless(mobile: Mobile, stats: readonly Stat[], offset: number, ms: number): boolean {
    return this.ask(mobile, false, (script, who) => script.bless(who, stats, offset, ms / 1000));
  }

  curse(mobile: Mobile, stats: readonly Stat[], offset: number, ms: number): boolean {
    return this.ask(mobile, false, (script, who) => script.curse(who, stats, offset, ms / 1000));
  }

  paralyze(mobile: Mobile, ms: number): void {
    this.ask(mobile, undefined, (script, who) => script.paralyze(who, ms / 1000));
  }

  free(mobile: Mobile): void {
    this.ask(mobile, undefined, (script, who) => script.free(who));
  }

  poison(mobile: Mobile, level: number, from: Mobile | undefined): boolean {
    return this.ask(mobile, false, (script, who) => script.poison(who, level, this.being(from)));
  }

  cure(mobile: Mobile, by?: Mobile | 'staff'): boolean {
    return this.ask(mobile, false, (script, who) =>
      script.cure(who, by === 'staff' ? 'staff' : this.being(by)),
    );
  }

  defensiveProblem(mobile: Mobile): string | undefined {
    return this.ask<string | undefined>(mobile, undefined, (script, who) =>
      script.wardProblem(who),
    );
  }

  defensiveEnded(mobile: Mobile): void {
    this.ask(mobile, undefined, (script, who) => script.wardEnded(who));
  }

  protect(mobile: Mobile, chance: number, ms: number): void {
    this.ask(mobile, undefined, (script, who) => script.protect(who, chance, ms / 1000));
  }

  armour(mobile: Mobile, bonus: number, ms: number): boolean {
    return this.ask(mobile, false, (script, who) => script.armour(who, bonus, ms / 1000));
  }

  nightSight(mobile: Mobile, ms: number, ended: () => void): boolean {
    return this.ask(mobile, false, (script, who) => script.nightSight(who, ms / 1000, ended));
  }

  liftCurses(mobile: Mobile): boolean {
    return this.ask(mobile, false, (script, who) => script.liftCurses(who));
  }

  clear(mobile: Mobile): void {
    this.ask(mobile, undefined, (script, who) => script.clear(who));
  }
}
