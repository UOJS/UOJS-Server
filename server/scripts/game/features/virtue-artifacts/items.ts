import { item, type Being, type ItemScript, type Thing } from '@uojs/server/scripting';
import { dressArtifact } from '../../items/_artifacts.ts';
import { pictureWindow, previews, windowKind } from '../../_ui/index.ts';
import { VIRTUE_ARTIFACTS } from './_data.ts';
import type { VirtueArtifacts } from './index.ts';

/**
 * The virtue artifacts that are not pieces of the Virtue Armor Set, from
 * Mondain's Legacy on (game/features/virtue-artifacts/_data.ts lists them,
 * game/features/virtue-artifacts/index.ts gives them and says what the pendant and
 * the sculpture do):
 *
 * - Katrina's Crook, Jaana's Staff, Dragon's End, Sentinel's Guard and Lord
 *   Blackthorn's Exemplar: arms and shields with properties of their own.
 * - The Ankh Pendant: worn, the word of a virtue spoken at its shrine gives
 *   an hour's regeneration.
 * - The Map of the Known World, blessed: double-clicked within two tiles, it
 *   shows the map (1019045 from further).
 * - The 10th Anniversary Sculpture: touched within two tiles, an hour's luck.
 */

const service = (thing: Thing): VirtueArtifacts | undefined =>
  thing.engine.service<VirtueArtifacts>('virtue-artifacts');
const near = (thing: Thing, by: Being): boolean => {
  // One kept in a chest on the floor is as far as the chest.
  let outer = thing;
  while (outer.container) outer = outer.container;
  const at =
    thing.holder ??
    (outer.spot && outer.map !== undefined ? { ...outer.spot, map: outer.map } : outer.spot);
  return at !== undefined && by.distanceTo(at) <= 2;
};

const MAP_WINDOW = windowKind(0x7f30, import.meta.url, 'the map of the known world');

/** The map of the known world, as it is shown: the picture alone, on the standard frame. */
const knownWorldMap = () =>
  pictureWindow({
    picture: 0x12b,
    width: 400,
    height: 400,
    at: [50, 50],
    frame: 5054,
    kind: MAP_WINDOW,
  });

previews(
  'map of the known world',
  { 'the map': () => knownWorldMap() },
  {
    description: 'The Map of the Known World, a virtue artifact, double-clicked from close by.',
    file: import.meta.url,
  },
);

const more: Readonly<Record<string, Partial<ItemScript>>> = {
  'map of the known world': {
    name: 'a map of the known world',
    alsoGraphics: [0x3bb7],
    onUse(thing, by) {
      if (!near(thing, by)) return by.tellCliloc(1019045); // I can't reach that.
      knownWorldMap().showThen(by, () => undefined);
    },
  },
  'tenth anniversary sculpture': {
    alsoGraphics: [0x3bb4],
    onUse(thing, by) {
      if (!near(thing, by)) return by.tellCliloc(500446); // That is too far away.
      service(thing)?.touchSculpture(by);
    },
  },
};

export default VIRTUE_ARTIFACTS.map((artifact) =>
  item(artifact.key, {
    graphic: artifact.graphic,
    since: 'ml',
    ...more[artifact.key],
    onCreate(thing) {
      dressArtifact(thing, artifact);
      if (!artifact.cliloc) thing.set('cliloc', undefined);
      thing.set('virtueArtifact', artifact.key);
      if (artifact.key === 'map of the known world') thing.set('blessed', true);
      if (
        artifact.key === 'map of the known world' ||
        artifact.key === 'tenth anniversary sculpture'
      )
        thing.set('weight', 1);
    },
  }),
);
