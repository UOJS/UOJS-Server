import type { Creature } from '@uojs/server/scripting';

/**
 * A creature that binds its own wounds, as a healer with bandages does: the
 * orc scout and the triton. As it thinks, when it is below three quarters
 * of its health or poisoned, it is not already at it, and it has fifteen
 * mana to spend, it begins (and is seen, if it was hidden); six and a half
 * seconds later:
 *
 * - poisoned, it is cured, if it has 60 Healing and 60 Anatomy, by a chance
 *   of (Healing - 30) / 50 less a tenth for each level of the poison;
 * - otherwise it mends, by a chance of (Healing + 10) / 100, between
 *   Anatomy / 10 + Healing / 6 + 4 and Anatomy / 8 + Healing / 3 + 14.
 *
 * Then, if it is still short of whole but above three quarters, it binds
 * again at once; otherwise it may begin again a second after the last began.
 *
 * Not a script itself (files that begin with an underscore are not read as
 * scripts): the creatures that bandage themselves call it as they think.
 */
const SECONDS = 6.5;
const MANA = 15;

const wantsBinding = (self: Creature, below: number): boolean =>
  self.poisoned || self.hits < self.hitsMax * below;

function begin(self: Creature): void {
  const now = self.engine.now();
  self.data['bandaging'] = now + SECONDS;
  self.data['nextBandage'] = now + 1;
  if (self.hidden) self.reveal();
  self.after(SECONDS, () => finish(self));
}

function finish(self: Creature): void {
  delete self.data['bandaging'];
  if (self.dead) return;
  const healing = self.skill('Healing');
  const anatomy = self.skill('Anatomy');
  if (self.poisoned) {
    const level = self.poisonLevel ?? 0;
    const chance = (healing - 30) / 50 - level * 0.1;
    if (healing >= 60 && anatomy >= 60 && Math.random() < chance) self.cure(self);
  } else if (Math.random() < (healing + 10) / 100) {
    const least = anatomy / 10 + healing / 6 + 4;
    const most = anatomy / 8 + healing / 3 + 4 + 10;
    self.heal(Math.floor(least + Math.random() * (most - least)), self);
  }
  self.sound(0x57);
  // Still short of whole, though no longer badly hurt: on with the next bandage.
  if (self.hits >= self.hitsMax * 0.78 && self.hits < self.hitsMax) begin(self);
}

/** As it thinks: begins to bind its wounds, if it should and can. */
export function bandageSelf(self: Creature): void {
  if (self.dead) return;
  // A bandage a restart cut short (its wait not kept) is let go a second after it was to finish.
  const binding = self.data['bandaging'];
  if (binding !== undefined) {
    if (self.engine.now() < Number(binding) + 1) return;
    delete self.data['bandaging'];
  }
  if (self.engine.now() < Number(self.data['nextBandage'] ?? 0)) return;
  if (!wantsBinding(self, 0.78) || self.mana < MANA) return;
  self.setMana(self.mana - MANA);
  begin(self);
}
