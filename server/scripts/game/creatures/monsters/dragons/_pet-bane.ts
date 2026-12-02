import type { Ability, Being, Creature } from '@uojs/server/scripting';

/**
 * Dragons that bear pets ill will, from Samurai Empire on: a skeletal
 * dragon's and a wild serpentine dragon's harm is three times as great on a
 * tamed pet, so long as the dragon itself is wild. Its blows and its fiery
 * breath are scaled here; its spells by the casting path, which knows the
 * ability by its name (game/magic/magic.ts).
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */

/** How much more a wild creature with this ability harms someone: three times on a tamed pet from Samurai Empire on. */
export function petBaneScalar(self: Being, target: Being): number {
  return self.engine.era.atLeast('se') &&
    self.masterSerial === undefined &&
    !self.summoned &&
    !target.isPlayer &&
    target.masterSerial !== undefined &&
    !target.summoned
    ? 3
    : 1;
}

/** Its blows on a tamed pet, three times as hard from Samurai Empire on. */
export const baneOfPets = (): Ability => ({
  name: 'bane of pets',
  hit: (self, target, damage) =>
    petBaneScalar(self, target) === 1 ? undefined : damage * petBaneScalar(self, target),
});

/** The server's fire breath (every twelve seconds, 20 to 30 at eight tiles), three times as hard on a tamed pet from Samurai Empire on. */
export const baneBreath = (): Ability => ({
  name: 'fire breath',
  think(self: Creature, target: Being) {
    if (self.distanceTo(target) > 8 || !self.canSee(target) || !self.ready('fire breath', 12))
      return;
    self.shoot(target, 0x36d4, { speed: 5, explodes: true });
    self.sound(0x227);
    const harm = 20 + Math.floor(Math.random() * 11);
    self.after(0.8, () => target.damage(harm * petBaneScalar(self, target), self));
  },
});
