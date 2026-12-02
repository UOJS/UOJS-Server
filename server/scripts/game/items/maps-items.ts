import { item, type ItemKind } from '@uojs/server/scripting';
import type { Crafting } from '../crafting/crafting.ts';
import type { Maps } from './maps.ts';

/**
 * Maps and the mapmaker's pen. What a map shows
 * and how it is drawn is the maps system's (game/items/maps.ts).
 *
 * A blank map is what Cartography draws on. Every map looks alike, so each
 * is a kind of its own. A mapmaker's pen looks like a scribe's pen and is
 * known by its kind: used, it opens Cartography.
 *
 * The mapmaker sells maps of the cities of Britannia and of the roads
 * between them, each showing the facet it is first opened on.
 */
const MAP = 0x14ec;

const open: ItemKind['script']['onUse'] = (map, by) =>
  void by.engine.service<Maps>('maps')?.open(map, by);

const blankMap = item('blank map', {
  graphic: MAP,
  onUse: (_map, by) => by.tellCliloc(500208), // It appears to be blank.
});

/** What Cartography makes: drawn as it is made (game/crafting/crafting.ts calls the maps system). */
const drawn = ['local map', 'city map', 'sea chart', 'world map'].map((name) =>
  item(name, { name, graphic: MAP, onUse: open }),
);

/** The ready-drawn maps, as the mapmaker sells them: which, and the stretch each shows. */
const PRESETS: readonly [name: string, x1: number, y1: number, x2: number, y2: number][] = [
  ['map of Britain', 1092, 1396, 1736, 1924],
  ['map of Britain to Skara Brae', 256, 1792, 1736, 2560],
  ['map of Britain to Trinsic', 1024, 1280, 2304, 3072],
  ["map of Buccaneer's Den", 2500, 1900, 3000, 2400],
  ["map of Buccaneer's Den to Magincia", 2560, 1792, 3840, 2560],
  ["map of Buccaneer's Den to Ocllo", 2560, 1792, 3840, 3072],
  ['map of Jhelom', 1088, 3572, 1528, 4056],
  ['map of Magincia', 3530, 2022, 3818, 2298],
  ['map of Magincia to Ocllo', 3328, 1792, 3840, 2304],
  ['map of Minoc', 2360, 356, 2706, 702],
  ['map of Minoc to Yew', 0, 256, 2304, 3072],
  ['map of Minoc to Vesper', 2467, 572, 2878, 746],
  ['map of Moonglow', 4156, 808, 4732, 1528],
  ['map of Moonglow to Nujelm', 3328, 768, 4864, 1536],
  ['map of Nujelm', 3446, 1030, 3832, 1424],
  ['map of Nujelm to Magincia', 3328, 1024, 3840, 2304],
  ['map of Ocllo', 3582, 2456, 3770, 2742],
  ["map of Serpent's Hold", 2714, 3329, 3100, 3639],
  ["map of Serpent's Hold to Ocllo", 2560, 2560, 3840, 3840],
  ['map of Skara Brae', 524, 2064, 960, 2452],
  ['map of the world', 0, 0, 5199, 4095],
  ['map of Trinsic', 1792, 2630, 2118, 2952],
  ["map of Trinsic to Buccaneer's Den", 1792, 1792, 3072, 3072],
  ['map of Trinsic to Jhelom', 256, 1792, 2304, 4095],
  ['map of Vesper', 2636, 592, 3064, 1012],
  ['map of Vesper to Nujelm', 2636, 592, 3840, 1536],
  ['map of Yew', 236, 741, 766, 1269],
  ['map of Yew to Britain', 0, 512, 1792, 2048],
];
export const PRESET_MAPS: readonly string[] = PRESETS.map(([name]) => name);

const presets = PRESETS.map(([name, x1, y1, x2, y2]) =>
  item(name, {
    name,
    graphic: MAP,
    onUse(map, by) {
      const maps = by.engine.service<Maps>('maps');
      // A bought map is of Britannia, and of the facet it is first read on.
      if (maps && !maps.of(map)) maps.show(map, by.map === 1 ? 1 : 0, [x1, y1, x2, y2], 200, 200);
      maps?.open(map, by);
    },
  }),
);

const mapmakersPen = item("mapmaker's pen", {
  graphic: 0x0fbf,
  alsoGraphics: [0x0fc0],
  onUse(pen, by) {
    by.engine.service<Crafting>('crafting')?.open(by, pen);
  },
});

export default [blankMap, ...drawn, ...presets, mapmakersPen];
