import { item, type ItemScript } from '@uojs/server/scripting';
import { AEGIS_CIRCLET, ML_ARTIFACT, ML_ARTIFACTS, dressMlArtifact } from './_artifacts.ts';

/**
 * Mondain's Legacy's minor artifacts that are arms and clothing, from that
 * expansion on: each a thing of its own, made on the plain thing it is (the
 * Blade Dance a rune blade, the Pads of the Cu Sidhe fur boots) and given its
 * name, colour and properties as it is made (_artifacts.ts). The named
 * creatures and the peerless give them (game/features/ml-dungeons/artifacts.ts); the
 * two talismans are game/items/talismans-items.ts, the two quivers
 * game/items/quivers-items.ts.
 *
 * - The Aegis of Grace is a dragon helm, or one time in two a circlet, as
 *   light and as easy to meditate in as one.
 * - The Helm of Swiftness is a winged helm in a look of its own (0x2689),
 *   which nothing else has.
 * - The Pads of the Cu Sidhe let anyone ride a cu sidhe (game/creatures/mounts.ts).
 */

const artifact = (key: string, graphic?: number): ItemScript => {
  const found = ML_ARTIFACT.get(key)!;
  return {
    graphic: graphic ?? found.graphic,
    since: 'ml',
    onCreate: (thing) => dressMlArtifact(thing, found),
  };
};

export default [
  ...ML_ARTIFACTS.filter(
    (one) =>
      (one.sort === 'weapon' || one.sort === 'armour' || one.sort === 'clothing') &&
      one.key !== 'helm of swiftness',
  ).map((one) => item(one.key, artifact(one.key))),
  item('aegis of grace circlet', artifact('aegis of grace', AEGIS_CIRCLET)),
  // Its look is its own, and every thing of it is the helm: a winged helm's armour and all.
  item('helm of swiftness', { ...artifact('helm of swiftness'), everyOne: true, sameAs: 0x2b73 }),
];
