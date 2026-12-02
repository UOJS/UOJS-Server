import { spell } from '@uojs/server/scripting';

/** Those who keep a shop for a player, by kind: no spell hides them. */
const KEEPERS: ReadonlySet<string> = new Set(['player vendor', 'player barkeeper']);

/**
 * Hides someone for a while: a player, or a creature (a pet, most often).
 * Not a shopkeeper, nor one who keeps a player's shop or bar, nor staff above
 * the caster ("This spell won't work on that!", 501857). Whoever is hidden
 * lets their fight go. A spell of the sixth circle.
 */
export default spell('Invisibility', {
  book: 44,
  circle: 6,
  words: 'An Lor Xen',
  reagents: ['bloodmoss', 'nightshade'],
  gesture: 206,
  target: 'helpful',
  canTarget(caster, { being }) {
    if (!being) return undefined;
    if (being.shop !== undefined || KEEPERS.has(being.kind) || being.staffRank > caster.staffRank) {
      caster.tellCliloc(501857); // This spell won't work on that!
      return ' ';
    }
    return undefined;
  },
  cast: (_caster, { being }, magic) => {
    if (!being) return;
    magic.glow(being, 0x376a, 10, 15, 0x3c4);
    being.setFighting(undefined);
    // It lasts a second and a fifth for each point of Magery, unless something gives them away sooner.
    magic.veil(being, magic.magery * 1.2);
  },
});
