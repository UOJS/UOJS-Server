import { item, type Being, type Thing } from '@uojs/server/scripting';
import { propertyOf } from '../items/_properties.ts';

/**
 * The bola, from Age of Shadows on: the bola and the dismount came with that
 * expansion (tinkers make no bolas before it, see game/crafting/crafting.ts).
 *
 * Used from the pack (1040019), it is swung (1049632, and the others see
 * 1049633) and thrown at a rider within reach: what is in hand goes to the
 * pack, and three seconds later, if the rider is still in sight within
 * fifteen tiles (1042060) and still mounted, the bola flies, is spent, and
 * lands at their feet; they take 10 to 20 damage and are knocked off
 * (1049623), and may not ride again for ten seconds. Neira and the chaos
 * dragoons keep their seats (1042047). The thrower may not throw another, nor
 * mount, for ten seconds (1049624). Not from a mount (1042053), not at
 * oneself (1005576), not at what is not riding (1049628), and not at whom the
 * law forbids harming. Before Time of Legends a throw always lands. From it
 * the thrower's Hit Chance Increase meets twice the target's Defense Chance
 * Increase (each a point more, the defence held at forty-five): even, half
 * the throws land; one that would land may still be parried, as a blow is,
 * and one that misses is seen to (*miss*).
 * From Mondain's Legacy on one in an animal form may be thrown at too, and
 * is knocked out of it and dazed the same; from Stygian Abyss a gargoyle in
 * the air is brought down (unless over a flight path), and does not throw
 * one while flying (1113414). Nor does a ninja in an animal form throw one
 * (1070902).
 */

const BOLA = 0x26ac;
const LOCK_SECONDS = 10;
const THROW_SECONDS = 3;
const RANGE = 15;
/** Riders no bola unseats, by kind: Neira and the chaos dragoons. */
const UNSEATABLE = new Set(['neira', 'chaos dragoon', 'chaos dragoon elite']);

interface Mounts {
  isMounted(who: Being): boolean;
  /** Riding, or from Mondain's Legacy on in an animal form. */
  unseatable(who: Being): boolean;
  inAnimalForm(who: Being): boolean;
  dismount(rider: Being, options?: { dazedSeconds?: number }): unknown;
  recover(who: Being, seconds: number): void;
}

/** When a thrower may throw again, by the game's clock; and whether they are swinging one now. */
const lockedUntil = (by: Being): number => Number(by.data['bolaLockedUntil'] ?? 0);

const mountsOf = (by: Being): Mounts | undefined => by.engine.service<Mounts>('mounts');
const inPack = (bola: Thing, by: Being): boolean =>
  by.pack !== undefined && bola.exists && bola.isWithin(by.pack);
/** What is in hand goes to the pack, as for a mage's spell. */
const emptyHands = (by: Being): void => {
  for (const held of by.inHands) by.stow(held);
};

function finish(by: Being, to: Being, bola: Thing): void {
  if (by.dead || by.gone) return;
  if (!inPack(bola, by)) return by.tellCliloc(1040019, bola); // The bola must be in your pack to use it.
  if (to.gone || to.map !== by.map || by.distanceTo(to) > RANGE || !by.lineTo(to) || !by.canSee(to))
    return by.tellCliloc(1042060, by); // You cannot see that target!
  if (!mountsOf(by)?.unseatable(to)) return by.tellCliloc(1049628, to); // You have no reason to throw a bola at that.
  bola.consume(1);
  by.face(directionTo(by, to));
  by.animate(9);
  by.engine.shoot(by, to, BOLA);
  by.engine.leaveOnGround(BOLA, { map: to.map, x: to.x, y: to.y, z: to.z });
  if (UNSEATABLE.has(to.kind)) return by.tellCliloc(1042047, to); // You fail to knock the rider from its mount.
  if (!lands(by, to)) return;
  to.damage(10 + Math.floor(Math.random() * 11), by);
  to.tellCliloc(1049623, to, { args: by.name }); // You have been knocked off of your mount by ~1_NAME~!
  mountsOf(by)?.dismount(to, { dazedSeconds: 10 });
}

/** Whether a throw lands: always before Time of Legends; from it, by Hit Chance against Defense Chance, and then past a parry. */
function lands(by: Being, to: Being): boolean {
  if (!by.engine.era.atLeast('tol')) return true;
  const attack = propertyOf(by, 'hitChance') + 1;
  const defend = Math.min(45, propertyOf(to, 'defendChance')) + 1;
  if (Math.random() >= attack / (Math.max(1, defend) * 2)) {
    to.emote('miss');
    return false;
  }
  if (by.engine.service<{ parries?(who: Being): boolean }>('combat-rules')?.parries?.(to)) {
    by.engine.glow(to, 0x37b9, 10, 16, 0, true);
    return false;
  }
  return true;
}

function directionTo(from: Being, to: Being): number {
  const dx = Math.sign(to.x - from.x);
  const dy = Math.sign(to.y - from.y);
  return (
    [
      [7, 0, 1],
      [6, 0, 2],
      [5, 4, 3],
    ] as const
  )[dy + 1]![dx + 1]!;
}

export default item('bola', {
  graphic: BOLA,
  everyOne: true,
  since: 'aos',
  onUse(bola, by) {
    const now = by.engine.now();
    const mounts = mountsOf(by);
    if (!inPack(bola, by)) return by.tellCliloc(1040019, bola); // The bola must be in your pack to use it.
    if (lockedUntil(by) > now) return by.tellCliloc(1049624, bola); // You have to wait a few moments before you can use another bola!
    if (by.data['swingingBola'] === true) return by.tellCliloc(1049631, bola); // This bola is already being used.
    // You can't use this while on a mount! / You can't use this while flying!
    if (mounts?.isMounted(by)) return by.tellCliloc(by.flying ? 1113414 : 1042053, bola);
    if (mounts?.inAnimalForm(by)) return by.tellCliloc(1070902, bola); // You can't use this while in an animal form!
    emptyHands(by);
    by.data['swingingBola'] = true;
    by.tellCliloc(1049632, by); // * You begin to swing the bola...*
    for (const watcher of by.watchers())
      if (!watcher.is(by)) watcher.tellCliloc(1049633, by, { args: by.name }); // ~1_NAME~ begins to menacingly swing a bola...
    by.pickThen(
      (picked) => {
        delete by.data['swingingBola'];
        if (!picked || !bola.exists) return;
        if (picked.thing) return by.tellCliloc(1049628, picked.thing); // You have no reason to throw a bola at that.
        const to = picked.being;
        if (!to) return;
        if (!inPack(bola, by)) return by.tellCliloc(1040019, bola);
        if (mountsOf(by)?.isMounted(by)) return by.tellCliloc(by.flying ? 1113414 : 1042053, bola);
        if (to.is(by)) return by.tellCliloc(1005576); // You can't throw this at yourself.
        if (!mountsOf(by)?.unseatable(to)) return by.tellCliloc(1049628, to);
        if (by.engine.forbidden('harm', by, to) !== undefined) return;
        if (lockedUntil(by) > by.engine.now()) return by.tellCliloc(1049624, bola);
        by.reveal();
        emptyHands(by);
        by.engine.harmed(by, to);
        // Nor may the thrower ride again, or throw another, for ten seconds.
        mountsOf(by)?.recover(by, LOCK_SECONDS);
        by.data['bolaLockedUntil'] = by.engine.now() + LOCK_SECONDS;
        by.engine.later(THROW_SECONDS, () => finish(by, to, bola));
      },
      undefined,
      { mood: 'harmful' },
    );
  },
});
