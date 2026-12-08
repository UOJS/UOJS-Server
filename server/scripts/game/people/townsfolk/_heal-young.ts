import type { Being, Creature } from '@uojs/server/scripting';

/**
 * How a healer mends the young (townsfolk/healer.ts, the wandering and evil
 * healers, and Mondain's Legacy's escortable healer): a young player who
 * comes within two tiles of it hurt, in its sight, is made whole ("You look
 * like you need some healing my child."), no more than once in five minutes
 * whichever healer it was; one who comes again sooner is told the healer can
 * do no more for them at this time. Called from the healer's think.
 */
const YOUNG_HEAL_SECONDS = 5 * 60;
const isYoung = (who: Being): boolean =>
  who.engine.service<{ isYoung(who: Being): boolean }>('young')?.isYoung(who) === true;

/** Heals the young who have newly come near, hurt. */
export function healTheYoung(self: Creature): void {
  const near = self.nearby(2).filter((one) => one.isPlayer && !one.dead);
  const before = (self.data['youngNear'] as number[] | undefined) ?? [];
  self.data['youngNear'] = near.map((one) => one.serial);
  for (const who of near) {
    if (before.includes(who.serial) || who.hits >= who.hitsMax || !isYoung(who)) continue;
    if (!self.canSee(who)) continue;
    const now = self.engine.wallClock();
    const last = Number(who.saved['youngHealed'] ?? 0);
    if (now - last <= YOUNG_HEAL_SECONDS) {
      self.sayCliloc(501228); // I can do no more for you at this time.
      continue;
    }
    who.save('youngHealed', now);
    self.sayCliloc(501229); // You look like you need some healing my child.
    who.sound(0x1f2);
    who.effect(0x376a, { speed: 9, duration: 32 });
    who.heal(who.hitsMax - who.hits);
  }
}
