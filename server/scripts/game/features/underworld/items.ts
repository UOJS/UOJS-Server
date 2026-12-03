import { item, type ItemKind, type ItemScript, type Thing } from '@uojs/server/scripting';
import { dressArtifact } from '../../items/_artifacts.ts';
import type { Underworld } from './index.ts';

/**
 * The Underworld's things, from Stygian Abyss on; what each does is the
 * "underworld" system's (game/features/underworld/index.ts), which places those
 * that stand in the world:
 *
 * - The secret rooms: the vine-covered walls and their magic vines, the
 *   acid sac a slug carries that burns the vines away, the sliding secret
 *   walls, the switches and the globes they stir.
 * - The Tripartite Key: the blue and red fragments where they lie in the
 *   secret rooms, the copies of them a seeker takes (blue 1111646, red
 *   1111647) and the yellow one Tyball's Shadow gives up (1111648), each
 *   blessed and lasting six hours, and the key they make together (1111649).
 * - The Maze of Death: the golden compass lent at its mouth (1113578, half
 *   an hour), the rolled map of the Underworld, the puzzle box beyond the
 *   maze and the puzzle board it gives (1113379, half an hour).
 * - Navrey's lair: its three stone ruins (pillars) and her spider webbing.
 * - The Puzzle Room: the magic key (1024114, half an hour), the puzzle boxes
 *   (1113486), the copper and gold keys (1024110, 1024111, half an hour
 *   each), the two kinds of puzzle board, the teleporter by its locked
 *   doors.
 * - The Experimental Room: the experimental gem (1113380, 1113409 lit), the
 *   chest beyond its last room, and what the chest and the maze's puzzle
 *   give: stalagmites and flowstone, a canvasless easel, hanging chainmail
 *   legs and ringmail tunic, a plucked chicken, a colourful tapestry, a
 *   two-story banner, a moulding board, a dough bowl, a horned totem pole,
 *   pillows and a statue pedestal.
 * - The eye of Navrey, for Vernix (1095154), and the Shroud of the
 *   Condemned that Tyball's Shadow wears (1113703: 3 hit points, 5
 *   intelligence).
 */

const underworld = (on: { engine: Thing['engine'] }): Underworld | undefined =>
  on.engine.service<Underworld>('underworld');

/** A thing named by the client's words: its number, look and more. */
const named = (kind: string, cliloc: number, graphic: number, more: Partial<ItemScript> = {}) => {
  const { onCreate, ...rest } = more;
  return item(kind, {
    graphic,
    since: 'sa',
    ...rest,
    onCreate(thing) {
      thing.set('cliloc', cliloc);
      onCreate?.(thing);
    },
  });
};
/** A thing that lasts so long once made, shown in its tooltip; `untilUsed`, its count begins only when it is first used (the experimental gem's), and until then it lasts. */
const lasting = (seconds: number, untilUsed = false): Partial<ItemScript> => ({
  onCreate(thing) {
    thing.set('blessed', true);
    if (!untilUsed && typeof thing.data['expires'] !== 'number')
      thing.set('expires', Date.now() + seconds * 1000);
  },
  tooltip: (thing) =>
    typeof thing.data['expires'] === 'number'
      ? [
          {
            cliloc: 1072517, // Lifespan: ~1_val~ seconds
            args: String(
              Math.max(0, Math.round(((thing.data['expires'] as number) - Date.now()) / 1000)),
            ),
          },
        ]
      : [],
});
const merge = (a: Partial<ItemScript>, b: Partial<ItemScript>): Partial<ItemScript> => ({
  ...a,
  ...b,
  onCreate(thing) {
    a.onCreate?.(thing);
    b.onCreate?.(thing);
  },
});

export const KEY_LIFESPAN = 6 * 3600;
export const MAZE_LIFESPAN = 1800;

const secretRooms: ItemKind[] = [
  named('acid sac', 1111654, 0x0c67, {
    hue: 648,
    onUse: (thing, by) => underworld(by)?.useAcid(thing, by),
  }),
  item('vine covered wall', {
    name: 'a strange wall',
    graphic: 0x03c9,
    alsoGraphics: [0x0242],
    since: 'sa',
    onUse: (thing, by) => underworld(by)?.useVineWall(thing, by),
  }),
  item('magic vines', { name: 'magic vines', graphic: 0x0cf1, since: 'sa' }),
  item('underworld secret wall', {
    name: 'secret door',
    graphic: 0x363a,
    alsoGraphics: [0x3619, 0x0242, 0x0244, 0x03c9, 0x03ca],
    since: 'sa',
    onUse: (thing, by) => underworld(by)?.useSecretWall(thing, by),
  }),
  item('underworld switch', {
    name: 'a switch',
    graphic: 0x1091,
    alsoGraphics: [0x1092],
    since: 'sa',
    onUse: (thing, by) => underworld(by)?.useSwitch(thing, by),
  }),
];

const keys: ItemKind[] = [
  named('blue key fragment', 1111646, 0x1012, {
    hue: 0x5d,
    onUse: (thing, by) => underworld(by)?.copyFragment(thing, by),
  }),
  named('red key fragment', 1111647, 0x1012, {
    hue: 37,
    onUse: (thing, by) => underworld(by)?.copyFragment(thing, by),
  }),
  named(
    'blue key',
    1111646,
    0x1012,
    merge(lasting(KEY_LIFESPAN), {
      hue: 0x5d,
      onUse: (thing, by) => underworld(by)?.joinKey(thing, by),
    }),
  ),
  named(
    'red key',
    1111647,
    0x1012,
    merge(lasting(KEY_LIFESPAN), {
      hue: 0x8,
      onUse: (thing, by) => underworld(by)?.joinKey(thing, by),
    }),
  ),
  named(
    'yellow key',
    1111648,
    0x1012,
    merge(lasting(KEY_LIFESPAN), {
      hue: 0x489,
      onUse: (thing, by) => underworld(by)?.joinKey(thing, by),
    }),
  ),
  named('tripartite key', 1111649, 0x1012, {
    hue: 1123,
    onCreate: (thing) => thing.set('blessed', true),
    onUse: (thing, by) => underworld(by)?.useTripartiteKey(thing, by),
  }),
];

const maze: ItemKind[] = [
  named(
    'golden compass',
    1113578,
    0x01cb,
    merge(lasting(MAZE_LIFESPAN), {
      hue: 0x501,
      onUse: (thing, by) => underworld(by)?.useCompass(thing, by),
    }),
  ),
  // The one that stands at the maze's mouth, lending copies of itself: it lasts for ever.
  named('golden compass stand', 1113578, 0x01cb, {
    hue: 0x501,
    onUse: (thing, by) => underworld(by)?.useCompass(thing, by),
  }),
  item('rolled map of the underworld', {
    name: 'a rolled map of the Underworld',
    graphic: 0x14ed,
    since: 'sa',
    onUse: (thing, by) => underworld(by)?.readMap(thing, by),
  }),
  item('underworld puzzle box', {
    name: 'a puzzle box',
    graphic: 0x0e80,
    since: 'sa',
    onUse: (thing, by) => underworld(by)?.usePuzzleBox(thing, by),
  }),
  named(
    'underworld puzzle board',
    1113379,
    0x2aaa,
    merge(lasting(MAZE_LIFESPAN), {
      hue: 914,
      onUse: (thing, by) => underworld(by)?.usePuzzleBoard(thing, by),
    }),
  ),
];

const lair: ItemKind[] = [
  item('navreys pillar', {
    name: 'a stone ruin',
    graphic: 0x03bf,
    since: 'sa',
    onUse: (thing, by) => underworld(by)?.usePillar(thing, by),
  }),
  item('spider webbing', {
    name: 'spider webbing',
    graphic: 0x0ee3,
    alsoGraphics: [0x0ee4, 0x0ee5, 0x0ee6],
    since: 'sa',
    onStep: (thing, who) => underworld(who)?.stepWeb(thing, who),
  }),
  named('eye of navrey', 1095154, 0x318d, { hue: 68 }),
];

const puzzleRoom: ItemKind[] = [
  named('magic key stand', 1024114, 0x1012, {
    onUse: (thing, by) => underworld(by)?.takeMagicKey(thing, by),
  }),
  named('magic key', 1024114, 0x1012, lasting(MAZE_LIFESPAN)),
  named('copper puzzle key', 1024110, 0x1013, lasting(MAZE_LIFESPAN)),
  named('gold puzzle key', 1024111, 0x1012, merge(lasting(MAZE_LIFESPAN), { hue: 1174 })),
  named('puzzle room box', 1113486, 0x09a8, {
    onUse: (thing, by) => underworld(by)?.usePuzzleRoomBox(thing, by),
  }),
  named(
    'maze puzzle board',
    1113379,
    0x2aaa,
    merge(lasting(600), {
      hue: 914,
      onUse: (thing, by) => underworld(by)?.useMazeBoard(thing, by),
    }),
  ),
  named(
    'mastermind puzzle board',
    1113379,
    0x2aaa,
    merge(lasting(600), {
      hue: 914,
      onUse: (thing, by) => underworld(by)?.useMastermindBoard(thing, by),
    }),
  ),
  item('puzzle room teleporter', {
    name: 'a teleporter',
    graphic: 0x1bc3,
    since: 'sa',
    onStep: (thing, who) => underworld(who)?.stepPuzzleTeleporter(thing, who),
  }),
];

const experimental: ItemKind[] = [
  named(
    'experimental gem',
    1113380,
    0x193f,
    merge(lasting(MAZE_LIFESPAN, true), {
      hue: 0x356,
      onUse: (thing, by) => underworld(by)?.useGem(thing, by),
      onLook: (thing) => ({ cliloc: thing.data['active'] === true ? 1113409 : 1113380 }),
    }),
  ),
  item('experimental room chest', {
    name: 'a metal box',
    graphic: 0x09a8,
    since: 'sa',
    onUse: (thing, by) => underworld(by)?.useChest(thing, by),
    onReceive: (thing, given, by) => underworld(by)?.giveToChest(thing, given, by) ?? false,
  }),
];

/** What the Experimental Room's chest and the maze's puzzle give: each its looks. */
const PRIZES: readonly (readonly [kind: string, graphics: readonly number[], cliloc?: number])[] = [
  ['stalagmite', [0x08e0, 0x08e1, 0x08e4, 0x08e5, 0x08e7, 0x08e9, 0x08ea]],
  ['flowstone', [0x08e2, 0x08e3, 0x08e6, 0x08e8]],
  ['canvasless easel', [0x0f67, 0x0f69]],
  ['hanging chainmail legs', [0x13bc]],
  ['hanging ringmail tunic', [0x13e7]],
  ['plucked chicken', [0x1e8b]],
  ['colorful tapestry', [0x42c4]],
  ['two story banner', [0x2fff]],
  ['moulding board', [0x14e9, 0x14ea]],
  ['dough bowl', [0x10e3]],
  ['horned totem pole', [0x3001]],
  ['large square pillow', [0x163b]],
  ['large diamond pillow', [0x163a]],
  ['dusty pillow', [0x163a, 0x163b], 1113638],
  ['statue pedestal', [0x32f2]],
];
const prizes: ItemKind[] = PRIZES.map(([kind, graphics, cliloc]) =>
  item(kind, {
    ...(cliloc ? {} : { name: kind }),
    graphic: graphics[0]!,
    ...(graphics.length > 1 ? { alsoGraphics: graphics.slice(1) } : {}),
    since: 'sa',
    onCreate(thing) {
      if (cliloc) thing.set('cliloc', cliloc);
      const look = graphics[Math.floor(Math.random() * graphics.length)]!;
      if (look !== thing.graphic) thing.engine.setGraphic(thing, look);
    },
  }),
);
export const EXPERIMENTAL_PRIZES: readonly (readonly [kind: string, weight: number])[] = [
  ['stalagmite', 7],
  ['flowstone', 4],
  ['canvasless easel', 1],
  ['hanging chainmail legs', 1],
  ['hanging ringmail tunic', 1],
  ['plucked chicken', 1],
  ['colorful tapestry', 1],
  ['two story banner', 1],
];

const shroud = item('shroud of the condemned', {
  graphic: 0x1f04,
  since: 'sa',
  onCreate(thing) {
    dressArtifact(thing, {
      key: 'shroud of the condemned',
      cliloc: 1113703,
      graphic: 0x1f04,
      hues: [2075],
      properties: { hitsBonus: 3, intBonus: 5 },
    });
  },
});

export default [
  ...secretRooms,
  ...keys,
  ...maze,
  ...lair,
  ...puzzleRoom,
  ...experimental,
  ...prizes,
  shroud,
];
