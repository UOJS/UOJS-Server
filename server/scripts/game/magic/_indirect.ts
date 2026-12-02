import { client, type Being } from '@uojs/server/scripting';

/**
 * Whom harm that strikes all about spares: a storm of a spell over a spot, a
 * wither about its caster, a field across the ground. Such harm is aimed at
 * nobody, and passes over the caster's own: what serves them (a pet, a
 * summons), their party and what serves it, their guild and its allies. What
 * serves someone counts as its master does, either way. A player's harm also
 * passes over anyone innocent to them (blue), unless the player is a
 * murderer; a creature blue only by its kind is still caught. And one creature
 * that is nobody's does not catch another that is nobody's in its spell.
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */
export function sparedByArea(caster: Being, target: Being): boolean {
  const from = caster.master ?? caster;
  const to = target.master ?? target;
  if (from.is(to)) return true;
  if (from.isPlayer && to.isPlayer) {
    const engine = caster.engine;
    if (
      engine
        .service<{ together(who: Being, other: number): boolean }>('parties')
        ?.together(from, to.serial)
    )
      return true;
    if (
      engine
        .service<{ relation(viewer: Being, target: Being): string | undefined }>('guilds')
        ?.relation(from, to) === 'ally'
    )
      return true;
  }
  // A player's (or their pet's) area harm passes over those innocent to them, unless they are a murderer; a creature blue by its kind alone is fair game.
  if (from.isPlayer) {
    if (from.murderer) return false;
    if (!to.isPlayer && to.masterSerial === undefined && to.natural?.initialInnocent === true)
      return false;
    const law = caster.engine.service<{ notoriety(viewer: Being, target: Being): number }>('law');
    return law?.notoriety(from, target) === client.noto.innocent;
  }
  // A creature that is nobody's, casting, harms no other that is nobody's.
  return (
    !from.isPlayer &&
    !to.isPlayer &&
    caster.master === undefined &&
    target.master === undefined &&
    !caster.summoned &&
    !target.summoned
  );
}
