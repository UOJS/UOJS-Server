import { spell, type Being } from '@uojs/server/scripting';

/** Whether someone carries a town's sigil (the factions', or Vice vs Virtue's). */
const carriesSigil = (who: Being): boolean =>
  ['factions', 'vvv'].some(
    (name) =>
      who.engine.service<{ carriesSigil(who: Being): boolean }>(name)?.carriesSigil(who) === true,
  );

/**
 * Moves the caster to a spot in sight that they could stand on: not one in a
 * house or on a ship, and not for someone overloaded or carrying a sigil,
 * who is told so before anything is spent. A spell of the third circle.
 */
export default spell('Teleport', {
  book: 22,
  circle: 3,
  words: 'Rel Por',
  reagents: ['bloodmoss', 'mandrake root'],
  gesture: 215,
  target: 'spot',
  standable: 'You cannot teleport there.',
  // Eleven tiles from Mondain's Legacy on, when most spells reach ten.
  reach: (caster) => (caster.engine.era.atLeast('ml') ? 11 : undefined),
  // Not out of, nor into, the places magic may not reach.
  canCast(caster, magic) {
    if (carriesSigil(caster)) return "You can't do that while carrying the sigil."; // 1061632
    if (caster.overloaded) return 'Thou art too encumbered to move.'; // 502359
    return magic.travelForbidden('teleportFrom', {
      map: caster.map,
      x: caster.x,
      y: caster.y,
      z: caster.z,
    });
  },
  canTarget(caster, { spot }, magic) {
    if (!spot) return undefined;
    const to = { map: caster.map, ...spot };
    const closed = magic.travelForbidden('teleportTo', to);
    if (closed) return closed;
    // Nobody teleports into a house, or onto a ship.
    return caster.engine.houseAt(to) ? 'Cannot teleport to that spot.' : undefined; // 502831
  },
  cast: (_caster, { spot }, magic) => spot && magic.blink(spot),
});
