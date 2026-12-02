import { client, spell, type Being } from '@uojs/server/scripting';

/**
 * Tries to cure everyone around a spot whom the caster may help. From Age
 * of Shadows on it passes over those the caster is fighting, and anyone who
 * is not innocent to the caster (or the caster to them) unless of their
 * guild or its allies; and where Felucca's rules hold, over pets and
 * summons too. A spell of the fourth circle.
 */
function cures(caster: Being, one: Being): boolean {
  if (one.is(caster)) return true;
  const engine = caster.engine;
  if (engine.forbidden('help', caster, one) !== undefined) return false;
  if (!engine.era.atLeast('aos')) return true;
  if (caster.quarrels.aggressors.has(one.serial) || caster.quarrels.aggressed.has(one.serial))
    return false;
  const law = engine.service<{ notoriety(viewer: Being, target: Being): number }>('law');
  if (law) {
    const seen = law.notoriety(caster, one);
    const innocent =
      seen === client.noto.innocent && law.notoriety(one, caster) === client.noto.innocent;
    if (!innocent && seen !== client.noto.ally) return false;
  }
  const trammel = engine.maps().find((map) => map.id === caster.map)?.trammelRules === true;
  return one.isPlayer || trammel;
}

export default spell('Arch Cure', {
  book: 25,
  circle: 4,
  words: 'Vas An Nox',
  reagents: ['garlic', 'ginseng', 'mandrake root'],
  gesture: 215,
  target: 'spot',
  cast: (caster, { spot }, magic) => {
    if (!spot) return;
    magic.soundAt(spot, 0x299);
    // Everyone within two tiles it will cure, each a point less likely than by Cure.
    magic.cure(
      magic.near(spot, 2).filter((one) => cures(caster, one)),
      1,
    );
  },
});
