import { spell } from '@uojs/server/scripting';

/** Offers a ghost standing beside the caster life again, which they may take or leave. Not in Khaldun, where the veil of death is too strong. A spell of the eighth circle. */
export default spell('Resurrection', {
  book: 59,
  circle: 8,
  words: 'An Corp',
  reagents: ['bloodmoss', 'garlic', 'ginseng'],
  gesture: 245,
  target: 'helpful',
  ghosts: true,
  canTarget(caster, { being }) {
    if (!being) return undefined;
    if (being.is(caster)) return 'Thou cannot resurrect thyself.'; // 501039
    if (!being.dead) return 'Target is not dead.'; // 501041
    if (caster.distanceTo(being) > 1) return 'Target is not close enough.'; // 501043
    if (!being.isPlayer) return 'Target is not a being.';
    if (caster.engine.placeAt({ map: being.map, x: being.x, y: being.y })?.name === 'Khaldun')
      return 'The veil of death in this area is too strong and resists thy efforts to restore life.'; // 1010395
    return undefined;
  },
  cast: (_caster, { being }, magic) => being && magic.raise(being),
});
