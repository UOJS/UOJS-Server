import { spell } from '@uojs/server/scripting';
import { ninjitsu } from './_ninjitsu.ts';

/**
 * A ninja moving quietly leaps unseen to a spot within eleven tiles, where
 * anyone could stand and magic may take anyone (not near a house or a
 * ship), and tries Stealth again on landing (game/combat/moves.ts).
 * Ninjitsu 50, from Samurai Empire on.
 */
export default spell('Shadowjump', {
  book: 507,
  circle: 1,
  words: '',
  skill: 50,
  mana: 15,
  castSeconds: 1,
  walking: true,
  target: 'spot',
  standable: 'Cannot teleport to that spot.', // 502831
  prompt: 'You prepare to perform a Shadowjump.', // 1063088
  // Eleven tiles, as the jump itself allows, from Mondain's Legacy on, when most spells reach ten.
  reach: (caster) => (caster.engine.era.atLeast('ml') ? 11 : undefined),
  since: 'se',
  canCast: (caster) => ninjitsu(caster)?.shadowjumpProblem(caster),
  canTarget(caster, { spot }, magic) {
    if (!spot) return 'Cannot teleport to that spot.';
    const here = { map: caster.map, x: caster.x, y: caster.y, z: caster.z };
    return (
      ninjitsu(caster)?.jumpProblem(caster, spot) ??
      magic.travelForbidden('teleportFrom', here) ??
      magic.travelForbidden('teleportTo', { ...spot, map: caster.map })
    );
  },
  cast(caster, { spot }) {
    if (spot) ninjitsu(caster)?.shadowjump(caster, spot);
  },
});
