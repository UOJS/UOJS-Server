import { item, type ItemScript, type Thing } from '@uojs/server/scripting';
import type { Quivers } from './quivers.ts';
import { ML_ARTIFACT, dressMlArtifact } from '../features/ml-dungeons/_artifacts.ts';
import { dressQuiver } from './_quivers.ts';

/**
 * The quivers of Mondain's Legacy (game/items/quivers.ts says what they
 * do): the elven quiver, which every thing of its look is, the two minor
 * artifacts, the Quiver of Rage and the Quiver of the Elements, and the four
 * a tailor makes from a recipe scroll: the quivers of fire, ice, blight and
 * lightning, each an elven quiver of its own colour.
 */

const quivers = (thing: Thing): Quivers | undefined => thing.engine.service<Quivers>('quivers');

const QUIVER = 0x2fb7;

const quiver = (key: string): ItemScript => ({
  graphic: QUIVER,
  since: 'ml',
  tooltip: (thing) => quivers(thing)?.tooltip(thing) ?? [],
  onCreate(thing) {
    const artifact = ML_ARTIFACT.get(key);
    if (artifact) dressMlArtifact(thing, artifact);
    dressQuiver(thing, key);
  },
});

export default [
  item('elven quiver', {
    ...quiver('elven quiver'),
    alsoGraphics: [0x3171],
    everyOne: true,
    onCreate(thing) {
      thing.set('cliloc', 1032657); // elven quiver
      dressQuiver(thing, 'elven quiver');
    },
  }),
  item('quiver of rage', quiver('quiver of rage')),
  item('quiver of elements', quiver('quiver of elements')),
  ...(
    [
      ['quiver of fire', 1073109, 0x4e7],
      ['quiver of ice', 1073110, 0x4ed],
      ['quiver of blight', 1073111, 0x4f3],
      ['quiver of lightning', 1073112, 0x4f9],
    ] as const
  ).map(([key, cliloc, hue]) =>
    item(key, {
      ...quiver(key),
      onCreate(thing) {
        thing.set('cliloc', cliloc);
        thing.setHue(hue);
        thing.set('artifact', true);
        dressQuiver(thing, key);
      },
    }),
  ),
];
