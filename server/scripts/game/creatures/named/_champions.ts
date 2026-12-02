import type { Being, Creature } from '@uojs/server/scripting';

/**
 * What some of the champions do beyond swinging: the earthquake of Rikktor
 * and Meraktus, the pixies Lord Oaks and Silvani call, and Serado's poison
 * about whoever strikes it.
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */
interface Combat {
  harm(target: Being, amount: number, kinds: Record<string, number>, from?: Being): void;
}

const between = (low: number, high: number): number =>
  low + Math.floor(Math.random() * (high - low + 1));

/** Whom a champion's wider harm reaches: players, and creatures that are someone's or summoned. */
const reached = (self: Being, who: Being): boolean =>
  !who.is(self) &&
  !who.dead &&
  !who.isStaff &&
  (who.isPlayer || who.masterSerial !== undefined || who.summoned) &&
  self.engine.forbidden('harm', self, who) === undefined;

/**
 * The earthquake: one blow in five that lands shakes the ground under
 * everyone within eight tiles, for six tenths of the hit points each has
 * left, ten at least and seventy-five at most, all of it physical.
 */
export function earthquake(self: Creature): void {
  if (Math.random() >= 0.2) return;
  self.sound(0x2f3);
  const combat = self.engine.service<Combat>('combat');
  for (const who of self.nearby(8)) {
    if (!reached(self, who)) continue;
    const amount = Math.trunc(Math.max(10, Math.min(75, who.hits * 0.6)));
    self.engine.harmed(self, who);
    if (combat) combat.harm(who, amount, { physical: 100 }, self);
    else who.damage(amount, self);
    if (!who.dead && who.isPlayer) who.animate(20, 7);
  }
}

/** Three to six pixies beside it, set on someone: of the fight, gone at a restart. */
export function spawnPixies(self: Creature, target: Being): void {
  for (const pixie of self.spawn('pixie', { count: between(3, 6), passing: true }))
    pixie.attack(target);
}

/** Words of the client's own over it, to every player near. */
export function sayCliloc(self: Being, cliloc: number): void {
  for (const who of self.nearby(12)) if (who.isPlayer) who.tellCliloc(cliloc, self);
}

/**
 * Poison about whoever struck it: one time in five, it rears and everyone
 * within eight tiles of them (or of their master, for a pet whose master is
 * within so many tiles of it) takes 20 to 25 harm that nothing resists, and
 * lethal poison.
 */
export function poisonCounter(self: Creature, attacker: Being, masterReach: number): void {
  if (Math.random() >= 0.2) return;
  const master = attacker.isPlayer ? undefined : attacker.master;
  const about =
    master && master.map === self.map && self.distanceTo(master) <= masterReach ? master : attacker;
  self.animate(10, 4);
  for (const who of self.engine.beingsNear(about, 8)) {
    if (!reached(self, who)) continue;
    self.engine.harmed(self, who);
    who.damage(between(20, 25), self);
    self.engine.glow(who, 0x36bd, 1, 10, 0);
    who.poison(4, self);
  }
}
