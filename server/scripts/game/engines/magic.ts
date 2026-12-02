import type { Being, SpellInfo, Thing } from '@uojs/server/scripting';
import type { GameLoop, ItemRecord, Mobile, World } from '@uojs/server/core';
import type { AfflictionSystem } from './afflictions.ts';
import type { CombatSystem } from './combat.ts';
import { isMoveSchool, type Moves } from '../combat/_moves.ts';

/**
 * Magery, as the server's own parts ask for it.
 *
 * The rules are a script written against the handles other scripts use:
 * game/magic/magic.ts. This is only how the network, which holds the
 * server's own mobiles, asks it: each thing here finds the being for a mobile
 * and asks whoever provides "magic". With no such script nothing is cast.
 *
 * Bushido's and Ninjitsu's abilities (401 to 406, 501 to 508, from Samurai
 * Empire on) go to whoever provides "moves" instead (combat/_moves.ts), once
 * a book the caster carries is found to hold them, as is checked before a
 * move is readied or a spell cast ("You do not have that spell!"; staff need
 * no book). With no such system
 * they go to magic as any other number does.
 */

/** The eight reagents, by graphic. */
export const Reagent = {
  blackPearl: 0x0f7a,
  bloodmoss: 0x0f7b,
  garlic: 0x0f84,
  ginseng: 0x0f85,
  mandrakeRoot: 0x0f86,
  nightshade: 0x0f88,
  sulfurousAsh: 0x0f8c,
  spidersSilk: 0x0f8d,
} as const;

/** What the script offers under the name "magic". */
export interface Magic {
  cast(
    caster: Being,
    id: number,
    scroll?: Thing,
    options?: { granted?: boolean; free?: boolean },
  ): void;
  disturb(who: Being): void;
  abandon(who: Being): void;
  enterGate(who: Being, gate: Thing): void;
  readScroll(by: Being, scroll: Thing): void;
}

/** A spell as the scripts describe it, in brief. */
export interface Spell {
  /** The client's number for the spell, counted from 1. */
  id: number;
  name: string;
  circle: number;
  words: string;
  reagents: readonly number[];
  /** The gesture the caster makes. */
  action: number;
}

const brief = ({ id, name, reagents, script }: SpellInfo): Spell => ({
  id,
  name,
  reagents,
  circle: script.circle,
  words: script.words,
  action: script.gesture ?? (script.target === 'harmful' ? 212 : 224),
});

export class MagicSystem {
  private readonly world: World;

  constructor(
    world: World,
    _loop: GameLoop,
    _combat: CombatSystem,
    _afflictions: AfflictionSystem,
  ) {
    this.world = world;
  }

  private get script(): Magic | undefined {
    return this.world.services.get('magic') as Magic | undefined;
  }

  private being(mobile: Mobile): Being | undefined {
    return this.world.handleOf?.(mobile) as Being | undefined;
  }

  private get known(): readonly SpellInfo[] {
    return (this.world.spells?.() as readonly SpellInfo[] | undefined) ?? [];
  }

  spell(id: number): Spell | undefined {
    const found = this.known.find((spell) => spell.id === id);
    return found && brief(found);
  }

  /** Every spell there is, in order of its number. */
  spells(): Spell[] {
    return this.known.map(brief);
  }

  /** The client has asked for a spell by its number, or a scroll is being read. */
  cast(caster: Mobile, id: number, scroll?: ItemRecord): void {
    const who = this.being(caster);
    if (!who) return;
    const moves =
      !scroll && isMoveSchool(id)
        ? (this.world.services.get('moves') as Moves | undefined)
        : undefined;
    if (moves) {
      if (who.isPlayer && who.staffRank === 0 && !who.engine.inSpellbook(who, id))
        return who.tellCliloc(500015); // You do not have that spell!
      return moves.request(who, id);
    }
    this.script?.cast(who, id, scroll && (this.world.thingOf?.(scroll) as Thing | undefined));
  }

  /** A blow, or a spell meant to rattle, breaks a caster's concentration unless a ward holds. */
  disturb(mobile: Mobile): void {
    const who = this.being(mobile);
    if (who) this.script?.disturb(who);
  }

  /** Death, or leaving, ends a spell in the making without ceremony. */
  abandon(mobile: Mobile): void {
    this.being(mobile)?.stopCasting();
  }
}
