import type { Being, Creature } from '@uojs/server/scripting';
import { harm, roll } from '../../_tokuno-creatures.ts';

/**
 * What some of the ore elementals do besides strike, the same in every era.
 *
 * - The copper and the valorite elemental give half of a blow struck at
 *   them back to whoever struck it, as harm that nothing resists. (`giveBack`: the blow's harm
 *   is noted as it lands, `noteHurt`, and given back when the elemental is
 *   told a blow has struck it, game/creatures/creature-reactions.ts.) The
 *   valorite gives nothing back to a pet, whose blows the game has it shrug off.
 * - The dull copper and the valorite elemental burst as they die: half a
 *   second later every player, and every creature that serves one, within
 *   four tiles takes 25 to 50, half of it physical and half fire (`burst`).
 * - The copper and the valorite turn every spell back on its caster
 *   (`reflectsSpells`, game/magic/_spell-wards.ts), which their own files say.
 *
 * Left out: the shadow iron and the valorite elemental taking no harm at all
 * from the blows of pets and of creatures a bard has set on them, the shadow
 * iron none from pets' spells or a creature's breath, and the verite and the
 * valorite wearing down the armour they strike. A creature's script has no
 * say in the harm it is about to take, nor in the wear of what it strikes.
 *
 * Not a script itself (files that begin with an underscore are not read as
 * scripts): the elementals beside it are made with this.
 */
export function noteHurt(self: Creature, by: Being | undefined, amount: number): void {
  if (!by || by.is(self) || amount <= 0) return;
  self.data['struck'] = { by: by.serial, amount, at: self.engine.now() };
}

export function giveBack(self: Creature, striker: Being | undefined, petsToo: boolean): void {
  const struck = self.data['struck'] as { by: number; amount: number; at: number } | undefined;
  delete self.data['struck'];
  if (!striker || !struck || struck.by !== striker.serial) return;
  if (self.engine.now() - struck.at > 1 || striker.dead || striker.gone) return;
  if (!petsToo && !striker.isPlayer) return;
  const back = Math.floor(struck.amount / 2);
  // Harm that nothing resists, as one struck is answered.
  if (back > 0) striker.damage(back, self);
}

const caughtInBurst = (self: Creature, who: Being): boolean =>
  !who.is(self) &&
  !who.dead &&
  !who.isStaff &&
  !who.invulnerable &&
  (who.isPlayer || who.masterSerial !== undefined);

export function burst(self: Creature): void {
  self.effect(0x36bd, { speed: 20, duration: 10 });
  self.sound(0x307);
  const caught = self.nearby(4).filter((who) => caughtInBurst(self, who));
  for (const who of caught)
    self.engine.later(0.5, () => {
      if (who.gone || who.dead) return;
      who.effect(0x36bd, { speed: 20, duration: 10 });
      who.sound(0x307);
      harm(self, who, roll(25, 50), { physical: 50, fire: 50 });
    });
}
