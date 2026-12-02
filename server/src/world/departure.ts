import { who } from '../events.ts';
import type { Logger } from '../log.ts';
import type { AfflictionSystem } from '../../scripts/game/engines/afflictions.ts';
import type { CombatSystem } from '../../scripts/game/engines/combat.ts';
import type { MagicSystem } from '../../scripts/game/engines/magic.ts';
import type { GameLoop } from './game-loop.ts';
import { putBack } from './inventory.ts';
import type { Mobile } from './mobile.ts';
import { announceDeparture } from './presence.ts';
import type { World } from './world.ts';

/**
 * A player's character leaving the world.
 *
 * When the connection closes, what belonged to it goes at once: what was on
 * the cursor goes back, cursors and windows are forgotten, a spell being
 * cast is let go and a trade is called off (the trades see to that). The
 * character itself may stay a while, as in ServUO, where a character stays
 * in the world after its player has gone unless it is somewhere safe: how
 * long is the shard's rule (`world.lingerFor`, the "logout" system), and
 * nothing at all if no rule says. While it lingers it is still in the world:
 * it can be fought, poisoned, killed and looted, and the law's clocks run on.
 * Playing the same character again within that time picks it up where it
 * stands (`rejoin`); otherwise it is taken out of the world when its time is
 * up, saved, and only then has it left the game ("player.leave").
 */

export interface DepartureDeps {
  readonly world: World;
  readonly loop: GameLoop;
  readonly combat: CombatSystem;
  readonly magic: MagicSystem;
  readonly afflictions: AfflictionSystem;
  readonly log?: Logger;
  /** Writes what has changed to disk; called once a character has left. */
  save?(): Promise<void>;
}

/** A player's connection has closed: what was the connection's is let go, and the character lingers or leaves. */
export function clientGone(deps: DepartureDeps, mobile: Mobile, account: string): void {
  const { world, loop } = deps;
  putBack(world, mobile);
  deps.magic.abandon(mobile);
  // A cursor and a prompt left open are cancelled, as if the player had pressed Escape, so that whoever asked
  // hears of it and waits no longer. A cancel that asks again is asking nobody: what it left is dropped too.
  const cursor = mobile.targetRequest;
  const prompt = mobile.promptRequest;
  mobile.targetRequest = undefined;
  mobile.promptRequest = undefined;
  mobile.hueRequest = undefined;
  for (const cancel of [cursor?.onCancel, prompt?.onCancel]) {
    if (!cancel) continue;
    try {
      cancel();
    } catch (err) {
      deps.log?.error(`a cancelled request failed as ${mobile.name} left: ${String(err)}`);
    }
  }
  mobile.targetRequest = undefined;
  mobile.promptRequest = undefined;
  mobile.hueRequest = undefined;
  mobile.gumps.clear();
  mobile.bankOpenAt = undefined;
  // Time spent in the game is kept with the character, up to this moment: a lingering character is not being played.
  mobile.record.playedMs = (mobile.record.playedMs ?? 0) + (loop.now() - mobile.enteredAt);
  mobile.enteredAt = loop.now();
  mobile.client = undefined;
  mobile.pacer?.clear();
  mobile.pacer = undefined;
  const seconds = Math.max(0, world.lingerFor?.(mobile) ?? 0);
  if (seconds <= 0 || world.mobiles.get(mobile.serial) !== mobile)
    return leaveWorld(deps, mobile, account);
  mobile.writeBack();
  world.changes.character(mobile.serial);
  mobile.lingering = {
    timer: loop.after(seconds * 1000, () => leaveWorld(deps, mobile, account)),
    account,
  };
  deps.log?.info(`${mobile.name} lingers in the world for ${Math.round(seconds)} seconds`);
  world.events.emit('player.disconnect', { ...who(mobile), account, seconds: Math.round(seconds) });
}

/** Takes a player's character out of the world for good: they have left the game. */
export function leaveWorld(deps: DepartureDeps, mobile: Mobile, account: string): void {
  const { world, loop } = deps;
  if (mobile.lingering) loop.cancel(mobile.lingering.timer);
  mobile.lingering = undefined;
  if (world.mobiles.get(mobile.serial) !== mobile) return;
  deps.combat.stop(mobile);
  deps.afflictions.clear(mobile);
  world.law.left(mobile);
  mobile.writeBack();
  world.changes.character(mobile.serial);
  announceDeparture(world, mobile);
  world.remove(mobile);
  deps.save?.().catch((err: unknown) => deps.log?.error(`saving failed: ${String(err)}`));
  deps.log?.info(`${mobile.name} left the world`);
  world.events.emit('player.leave', { ...who(mobile), account });
}

/** The character a player chooses to play, if it is still lingering in the world: it is theirs again, its time to go called off. */
export function rejoin(deps: DepartureDeps, serial: number): Mobile | undefined {
  const mobile = deps.world.mobiles.get(serial);
  if (!mobile || mobile.npc || mobile.client || !mobile.lingering) return undefined;
  deps.loop.cancel(mobile.lingering.timer);
  mobile.lingering = undefined;
  return mobile;
}

/** Everyone lingering in the world after their connection closed. */
export function lingerers(world: World): Mobile[] {
  return [...world.mobiles.values()].filter((mobile) => mobile.lingering !== undefined);
}
