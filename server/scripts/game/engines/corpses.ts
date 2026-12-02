import type { Being, Thing } from '@uojs/server/scripting';
import type { GameLoop, ItemRecord, Mobile, World } from '@uojs/server/core';

/**
 * What becomes of the dead.
 *
 * The rules are a script written against the handles other scripts use:
 * game/combat/corpses.ts. This is only how the fight, which holds the
 * server's own mobiles, asks it: each thing here finds the being for a
 * mobile and asks whoever provides "corpses". It also says what is kept of
 * a player's corpse, since that is saved with the world.
 */
export interface CorpseRecord {
  /** The corpse item's serial. */
  serial: number;
  /** The character it was, and their name at the time. */
  owner: number;
  name: string;
  /** Which way the body lies. */
  direction: number;
  /** When they died, in milliseconds since the epoch. */
  died: number;
  bones: boolean;
  /** What the owner was when they died, which decides whether looting them is a crime. */
  criminal?: boolean;
  murderer?: boolean;
  /** Those to whom the owner had given cause: they may loot without it being a crime. */
  fairGame?: number[];
  /** What the body was wearing, so clients can draw it dressed while those things are still in it. */
  worn: { serial: number; layer: number }[];
  /** Hair and beard, which stay with the ghost but are drawn on the body too, under serials of their own. */
  hair: { serial: number; itemId: number; hue: number; layer: number }[];
}

/** What the script offers under the name "corpses". */
export interface Corpses {
  layOut(victim: Being): Thing;
  dressGhost(ghost: Being): void;
  dressRisen(risen: Being): void;
}

const script = (world: World): Corpses | undefined =>
  world.services.get('corpses') as Corpses | undefined;
const being = (world: World, mobile: Mobile): Being | undefined =>
  world.handleOf?.(mobile) as Being | undefined;

/** A ghost wears a shroud: put on whenever a dead character is in the world. */
export function dressGhost(world: World, ghost: Mobile): void {
  const who = being(world, ghost);
  if (who) script(world)?.dressGhost(who);
}

/** Takes the shroud off someone returned to life and gives them something to walk home in. */
export function dressRisen(world: World, risen: Mobile): void {
  const who = being(world, risen);
  if (who) script(world)?.dressRisen(who);
}

export class CorpseSystem {
  private readonly world: World;

  constructor(world: World, _loop: GameLoop) {
    this.world = world;
  }

  /** Lays out the body of a player who has just died. Call while the mobile still has its living body and its place. */
  create(victim: Mobile): ItemRecord | undefined {
    const who = being(this.world, victim);
    const corpse = who && script(this.world)?.layOut(who);
    return corpse ? this.world.items.get(corpse.serial) : undefined;
  }

  dressGhost(ghost: Mobile): void {
    dressGhost(this.world, ghost);
  }
}
