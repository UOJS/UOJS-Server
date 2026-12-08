import { attackTarget } from '../network/outgoing/combat.ts';
import { removeObject, systemMessage, warMode } from '../network/outgoing/world.ts';
import { who } from '../events.ts';
import type { Mobile } from './mobile.ts';
import { showMobile } from './presence.ts';
import { type World } from './world.ts';

/**
 * Being hidden, and the two things that are lost by doing almost anything:
 * hiding itself, and a meditative trance.
 *
 * A hidden mobile is simply not told about to anyone who cannot see it: they
 * are sent its removal when it hides, and nothing about it after. Staff see
 * the hidden of their own rank and below, and those of a higher rank who
 * have let them (`seenBy`). The rules for what gives a hider away are the pre-AOS game's:
 * speaking, casting, swinging a weapon, a step taken without stealth or at a
 * run, and being found. Being hurt does not.
 *
 * These are plain functions over the world, not a system, because nearly
 * every part of the game has some action that calls them.
 */

/**
 * Whether someone's hiding keeps them from a viewer: never from themselves; from
 * every player; from staff of a lower rank, unless they have let that one see
 * them (`seenBy`). Staff of the same rank or higher see them.
 */
export function seesHidden(viewer: Mobile, target: Mobile): boolean {
  if (viewer === target || !target.hidden) return true;
  if (viewer.npc || viewer.accessLevel === 0) return false;
  if (viewer.accessLevel >= target.accessLevel) return true;
  return !target.npc && (target.record.seenBy?.includes(viewer.serial) ?? false);
}

/**
 * Whether `viewer` is told about `target` at all: not if it is hidden from
 * them (`seesHidden`), nor if it is a player's ghost the shard's
 * rules keep from the viewer's sight (world.ghostSeen, the "ghosts"
 * system's: the living see a ghost only while it shows itself).
 */
export function canSee(viewer: Mobile, target: Mobile, world: World): boolean {
  if (viewer === target) return true;
  if (!seesHidden(viewer, target)) return false;
  return !(target.dead && !target.npc) || (world.ghostSeen?.(viewer, target) ?? true);
}

/** Those within sight of a mobile who can see it, itself included if it is a player. */
export function watchers(world: World, mobile: Mobile): Mobile[] {
  return world
    .watchersOf(mobile.map, mobile.x, mobile.y)
    .filter((viewer) => viewer.client && canSee(viewer, mobile, world));
}

/** Ends a meditative trance, as any deliberate action does. */
export function disrupt(world: World, mobile: Mobile): void {
  if (!mobile.meditating) return;
  mobile.meditating = false;
  mobile.client?.send(systemMessage('You stop meditating.'));
  if (!mobile.npc) world.events.emit('player.meditation', { ...who(mobile), on: false });
}

/** Shows a mobile afresh to everyone near who can now see it, and takes it from those who cannot: after it hides, comes out, or a ghost shows itself or fades. */
export function showChange(world: World, mobile: Mobile): void {
  for (const viewer of world.watchersOf(mobile.map, mobile.x, mobile.y)) {
    if (!viewer.client) continue;
    // Their own client is told too: it draws its player differently while hidden.
    if (canSee(viewer, mobile, world)) showMobile(world, viewer, mobile);
    else viewer.client.send(removeObject(mobile.serial));
  }
}

/** Shows a player afresh everyone near whom they can now see, and takes away those they cannot: after they die or come back to life, when the ghosts about them come and go from their sight. */
export function refreshView(world: World, viewer: Mobile): void {
  if (!viewer.client) return;
  for (const other of world.mobilesInRange(
    viewer.map,
    viewer.x,
    viewer.y,
    world.viewRangeOf(viewer),
  )) {
    if (other === viewer) continue;
    if (canSee(viewer, other, world)) showMobile(world, viewer, other);
    else viewer.client.send(removeObject(other.serial));
  }
}

/**
 * Someone's staff rank has changed while they are in the game: which hidden staff near them they see, and who
 * near them sees them while they are hidden, both follow the rank at once (`seesHidden`).
 */
export function rankChanged(world: World, mobile: Mobile): void {
  if (mobile.client)
    for (const other of world.mobilesInRange(
      mobile.map,
      mobile.x,
      mobile.y,
      world.viewRangeOf(mobile),
    )) {
      if (other === mobile || !other.hidden) continue;
      if (canSee(mobile, other, world)) showMobile(world, mobile, other);
      else mobile.client.send(removeObject(other.serial));
    }
  if (mobile.hidden) showChange(world, mobile);
}

/** Hides a mobile. They put up their weapons and drop out of sight of everyone who cannot see the hidden. */
export function hide(world: World, mobile: Mobile): void {
  if (mobile.hidden || mobile.dead) return;
  mobile.hidden = true;
  mobile.stealthSteps = 0;
  // Each hiding is its own: a spell's timer from an earlier one must not end this one.
  mobile.hiddenToken++;
  if (mobile.warMode) {
    mobile.warMode = false;
    mobile.client?.send(warMode(false));
  }
  if (mobile.combatant) {
    mobile.combatant = undefined;
    mobile.client?.send(attackTarget(0));
  }
  showChange(world, mobile);
  if (!mobile.npc) world.events.emit('player.hidden', who(mobile));
}

/**
 * Something the mobile did has given them away. Does nothing to someone who
 * is not hidden, and never reveals staff, who hide in order to watch.
 * Anything that would give a hider away also ends a trance.
 */
export function reveal(world: World, mobile: Mobile, tell?: string): void {
  disrupt(world, mobile);
  if (!mobile.hidden || mobile.accessLevel > 0) return;
  unhide(world, mobile);
  if (tell) mobile.client?.send(systemMessage(tell));
}

/** Brings a mobile back into sight whoever they are, as when staff choose to be seen. */
export function unhide(world: World, mobile: Mobile): void {
  if (!mobile.hidden) return;
  mobile.hidden = false;
  mobile.stealthSteps = 0;
  mobile.hiddenToken++;
  if (world.mobiles.get(mobile.serial) !== mobile) return;
  showChange(world, mobile);
  if (!mobile.npc) world.events.emit('player.revealed', who(mobile));
}
