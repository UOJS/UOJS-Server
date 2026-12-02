import type { Being } from '@uojs/server/scripting';
import type { GameLoop, ItemRecord, Mobile, WeaponDefinition, World } from '@uojs/server/core';
import type { NpcSystem } from './npcs.ts';

/**
 * Hit points, fighting and death, as the server's own parts ask for them.
 *
 * The rules are a script written against the handles other scripts use:
 * game/combat/combat.ts. This is only how the network and the other engines,
 * which hold the server's own mobiles, ask it: each thing here finds the
 * being for a mobile and asks whoever provides "combat". With no such script
 * nobody fights, nothing is hurt and nothing mends.
 */

/** What the script offers under the name "combat". */
export interface Combat {
  setHits(who: Being, hits: number): void;
  recover(who: Being): void;
  canFight(attacker: Being, target: Being | undefined): boolean;
  attack(attacker: Being, target: Being | undefined): boolean;
  stop(who: Being): void;
  absorbed(target: Being, damage: number, ranged?: boolean): number;
  damage(target: Being, amount: number, from?: Being): void;
  kill(victim: Being, by?: Being): void;
  resurrect(who: Being): boolean;
  handsChanged(who: Being): void;
}

export class CombatSystem {
  private readonly world: World;

  constructor(world: World, _loop: GameLoop, _npcs: NpcSystem) {
    this.world = world;
    // Taking a weapon up, or putting one away, costs the time of a blow with what is then in hand.
    world.items.onHandsChanged = (serial) => {
      const mobile = world.mobiles.get(serial);
      if (mobile) this.ask(mobile, undefined, (script, who) => script.handsChanged(who));
    };
  }

  private get script(): Combat | undefined {
    return this.world.services.get('combat') as Combat | undefined;
  }

  private being(mobile: Mobile | undefined): Being | undefined {
    return mobile ? (this.world.handleOf?.(mobile) as Being | undefined) : undefined;
  }

  /** Asks the script something about a mobile, if there is a script and the mobile can be handed to it. */
  private ask<T>(mobile: Mobile, otherwise: T, what: (script: Combat, who: Being) => T): T {
    const [script, who] = [this.script, this.being(mobile)];
    return script && who ? what(script, who) : otherwise;
  }

  /** The one place hit points change. Tells the owner the real number and onlookers a scaled one. */
  setHits(mobile: Mobile, hits: number): void {
    this.ask(mobile, undefined, (script, who) => script.setHits(who, hits));
  }

  /** Call after spending stamina or mana, so regeneration picks the mobile up. */
  recover(mobile: Mobile): void {
    this.ask(mobile, undefined, (script, who) => script.recover(who));
  }

  /** Whether `attacker` may start or keep fighting `target`. */
  canFight(attacker: Mobile, target: Mobile | undefined): target is Mobile {
    return this.ask(attacker, false, (script, who) => script.canFight(who, this.being(target)));
  }

  /** Makes `attacker` fight `target`. Returns false if it may not. */
  attack(attacker: Mobile, target: Mobile | undefined): boolean {
    return this.ask(attacker, false, (script, who) => script.attack(who, this.being(target)));
  }

  /**
   * Makes `attacker` strike at a thing (an item the client asked to attack),
   * if a system says it may be struck: whoever provides "damageable". Returns
   * false if it may not.
   */
  attackThing(attacker: Mobile, item: ItemRecord): boolean {
    const damageable = this.world.services.get('damageable') as
      { attack(by: Being, thing: unknown): boolean } | undefined;
    const who = this.being(attacker);
    const thing = this.world.thingOf?.(item);
    return damageable && who && thing ? damageable.attack(who, thing) : false;
  }

  stop(mobile: Mobile): void {
    this.ask(mobile, undefined, (script, who) => script.stop(who));
  }

  /** What is left of a blow once the target's defences have had their say. */
  absorbed(target: Mobile, damage: number, weapon?: WeaponDefinition): number {
    return this.ask(target, damage, (script, who) =>
      script.absorbed(who, damage, weapon?.ranged !== undefined),
    );
  }

  /** Hurts a mobile, shows it, and kills it if that was the last of its hit points. */
  damage(target: Mobile, amount: number, from?: Mobile): void {
    this.ask(target, undefined, (script, who) => script.damage(who, amount, this.being(from)));
  }

  kill(victim: Mobile, by?: Mobile): void {
    this.ask(victim, undefined, (script, who) => script.kill(who, this.being(by)));
  }

  /** Brings a dead player back to life where they stand. */
  resurrect(mobile: Mobile): boolean {
    return this.ask(mobile, false, (script, who) => script.resurrect(who));
  }
}
