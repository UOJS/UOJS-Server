import { creature, type Being, type Creature } from '@uojs/server/scripting';
import { hue, wear } from '../_people.ts';
import { townsperson, ware } from '../_townsperson.ts';

/**
 * Offers to raise any ghost who comes near, each time it looks about, and
 * sells what the wounded need: bandages, potions and their reagents, at a
 * healer's usual prices.
 *
 * A young player who comes within two tiles of it hurt, in its sight, is
 * made whole ("You look like you need some healing my child."), no more
 * than once in five minutes; one who comes again sooner is told the healer
 * can do no more for them at this time.
 */
const YOUNG_HEAL_SECONDS = 5 * 60;
const isYoung = (who: Being): boolean =>
  who.engine.service<{ isYoung(who: Being): boolean }>('young')?.isYoung(who) === true;

/** Heals the young who have newly come near, hurt. */
function healTheYoung(self: Creature): void {
  const near = self.nearby(2).filter((one) => one.isPlayer && !one.dead);
  const before = (self.data['near'] as number[] | undefined) ?? [];
  self.data['near'] = near.map((one) => one.serial);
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
export default creature(
  'healer',
  townsperson('the healer', 0, {
    outfit: {
      then: (self) => {
        wear(self, 'robe', hue.yellow());
      },
    },
    healer: true,
    stepSeconds: 0.6,
    sells: [
      ware('bandage', 5, 1),
      ware('lesser heal potion', 15, 7),
      ware('refresh potion', 15, 7),
      ware('ginseng', 3, 2),
      ware('garlic', 3, 2),
    ],
    onThink(self) {
      self.engine.offerLife(self);
      healTheYoung(self);
    },
  }),
);
