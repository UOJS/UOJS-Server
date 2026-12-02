import { item, type Thing } from '@uojs/server/scripting';
import { dressArtifact } from '../../items/_artifacts.ts';
import { DOOM_ARTIFACTS } from './_artifacts.ts';
import {
  BRITCHES_EATER,
  BRITCHES_EATERS,
  DOOM_CRAFTED,
  GARGISH_FORMS,
  TOL_DOOM_ARTIFACTS,
} from './_rework.ts';
import type { Artifact } from '../../creatures/_paragon-artifacts.ts';

/**
 * The artifacts of Dungeon Doom's Gauntlet (game/features/doom/index.ts gives them),
 * each a kind of its own, made on the plain thing it is and given its name,
 * colour and properties as it is made (game/items/_artifacts.ts):
 *
 * - The thirty-three of Age of Shadows (game/features/doom/_artifacts.ts).
 *   The Dryad Bow has one skill of six (Archery, Healing, Resisting Spells,
 *   Peacemaking, Chivalry, Ninjitsu), at five, or one time in four ten.
 * - From Time of Legends' Publish 96 (game/features/doom/_rework.ts): Glenda,
 *   the Bow of the Infinite Swarm, The Deceiver and The Scholar's Halo; the
 *   four made with the blood of the Dark Father (the britches of warding,
 *   with one eater of six at nine, the gloves of feudal grip, the cuffs of
 *   the archmage and the bracelet of primal consumption); and the gargoyles'
 *   forms Vrulkax makes of them (the gargish britches and cuffs, the Kilt of
 *   Feudal Vise, the Glaive of the Infinite Swarm).
 */

const DRYAD_SKILLS = [
  'Archery',
  'Healing',
  'Resisting Spells',
  'Peacemaking',
  'Chivalry',
  'Ninjitsu',
] as const;
const random = (n: number): number => Math.floor(Math.random() * n);

function dressDoom(thing: Thing, artifact: Artifact): void {
  dressArtifact(thing, artifact);
  if (artifact.key === 'the dryad bow')
    thing.set('skillBonuses', { [DRYAD_SKILLS[random(6)]!]: random(4) === 0 ? 10 : 5 });
  if (artifact.key === 'britches of warding' || artifact.key === 'gargish britches of warding')
    thing.set('properties', {
      ...((thing.data['properties'] as Record<string, number> | undefined) ?? {}),
      [BRITCHES_EATERS[random(BRITCHES_EATERS.length)]!]: BRITCHES_EATER,
    });
}

const kind = (artifact: Artifact, since: 'aos' | 'tol') =>
  item(artifact.key, {
    graphic: artifact.graphic,
    since,
    onCreate: (thing) => dressDoom(thing, artifact),
  });

export default [
  ...DOOM_ARTIFACTS.map((one) => kind(one, 'aos')),
  ...TOL_DOOM_ARTIFACTS.map((one) => kind(one, 'tol')),
  ...DOOM_CRAFTED.map((one) => kind(one, 'tol')),
  ...GARGISH_FORMS.map((one) => kind(one, 'tol')),
];
