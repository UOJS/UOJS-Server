import { item, type Being, type Thing } from '@uojs/server/scripting';
import { KINDS, LIFESPANS, type MlDungeons } from './index.ts';

/**
 * The things of Mondain's Legacy's dungeons, from Mondain's Legacy on; what
 * each does is the "ml-dungeons" system's (features/ml-dungeons/index.ts), which
 * places those that stand in the world:
 *
 * - A dungeon's way in that is stepped on, unseen: the Prism of Light's,
 *   the Palace of Paroxysmus's, Blighted Grove's roots and its hollow tree's
 *   holes, the Twisted Weald's fairy ring.
 * - Bedlam's iron maiden ("Access to Bedlam by invitation only"), the
 *   Citadel's shimmering crate, and the Labyrinth's two teleporters: used.
 * - The crystal field's crystal, stepped on.
 * - The Citadel's secret walls, and the switches that unlock two of them.
 * - The Prism of Light admission ticket: blessed, a week's lifespan; used in
 *   the Prism it takes its holder out, and it is destroyed when dropped.
 * - The magical rope (blessed, ten minutes' lifespan, five stones) and the
 *   acid proof rope, for the Palace's sinkhole.
 * - The bone machete, for Blighted Grove: a machete that fights as an elven
 *   machete does, worn out in one to three blows' worth of wear. A smith who
 *   has learnt it from Jamal makes it (game/crafting/crafting.ts).
 */

const dungeons = (by: Being | Thing): MlDungeons | undefined =>
  by.engine.service<MlDungeons>('ml-dungeons');

/** A thing that lasts only so long: when it goes, by the real clock. */
function lasting(thing: Thing): void {
  const life = thing.kind ? LIFESPANS[thing.kind] : undefined;
  thing.set('blessed', true);
  if (life && typeof thing.data['expires'] !== 'number')
    thing.set('expires', Date.now() + life.seconds * 1000);
}
const lifespan = (thing: Thing): { cliloc: number; args: string }[] => {
  const expires = thing.data['expires'];
  return typeof expires === 'number'
    ? [
        {
          cliloc: 1072517, // Lifespan: ~1_val~ seconds
          args: String(Math.max(0, Math.round((expires - Date.now()) / 1000))),
        },
      ]
    : [];
};

const entrance = item(KINDS.pad, {
  name: 'a teleporter',
  graphic: 0x1bc3,
  since: 'ml',
  onStep: (thing, who) => dungeons(who)?.step(thing, who),
});

const maiden = item(KINDS.maiden, {
  name: 'an iron maiden',
  graphic: 0x124d,
  since: 'ml',
  onLook: () => ({ cliloc: 1074161 }), // Access to Bedlam by invitation only
  onUse: (thing, by) => dungeons(by)?.use(thing, by),
});

const crate = item(KINDS.crate, {
  name: 'a crate',
  graphic: 0x0e3f,
  since: 'ml',
  onUse: (thing, by) => dungeons(by)?.use(thing, by),
});

const labyrinth = item(KINDS.labyrinth, {
  graphic: 0x248b,
  since: 'ml',
  onUse: (thing, by) => dungeons(by)?.use(thing, by),
});

const island = item(KINDS.island, {
  graphic: 0x2fd4,
  since: 'ml',
  onUse: (thing, by) => dungeons(by)?.use(thing, by),
});

const crystal = item(KINDS.crystal, {
  graphic: 0x3818,
  since: 'ml',
  onStep: (thing, who) => dungeons(who)?.step(thing, who),
});

const wall = item(KINDS.wall, {
  graphic: 0x2949,
  alsoGraphics: [0x294f],
  since: 'ml',
  onUse: (thing, by) => dungeons(by)?.use(thing, by),
});

const secretSwitch = item(KINDS.switch, {
  graphic: 0x108f,
  alsoGraphics: [0x1090, 0x1091, 0x1092],
  since: 'ml',
  onUse: (thing, by) => dungeons(by)?.use(thing, by),
});

const ticket = item(KINDS.ticket, {
  name: 'prism of light admission ticket',
  graphic: 0x14ef,
  since: 'ml',
  onCreate(thing) {
    lasting(thing);
    thing.set('weight', 1);
  },
  onLook: () => ({ cliloc: 1074340 }), // Prism of Light Admission Ticket
  onUse: (thing, by) => dungeons(by)?.useTicket(thing, by),
  tooltip: (thing) => [
    { cliloc: 1074841 }, // Double click to transport out of the Prism of Light dungeon
    { cliloc: 1075269 }, // Destroyed when dropped
    ...lifespan(thing),
  ],
});

const magicalRope = item(KINDS.magicalRope, {
  name: 'magical rope',
  graphic: 0x020d,
  since: 'ml',
  onCreate(thing) {
    lasting(thing);
    thing.set('weight', 5);
  },
  onLook: () => ({ cliloc: 1074338 }), // Magical Rope
  tooltip: (thing) => lifespan(thing),
});

const acidRope = item(KINDS.acidRope, {
  name: 'acid proof rope',
  graphic: 0x020d,
  hue: 0x03d1,
  since: 'ml',
  onLook: () => ({ cliloc: 1074886 }), // Acid Proof Rope
});

const machete = item(KINDS.machete, {
  name: 'bone machete',
  graphic: 0x2d35,
  alsoGraphics: [0x2d29],
  since: 'ml',
  // As worn as it will ever be, and no more lasting: one to three.
  onCreate(thing) {
    const hits = 1 + Math.floor(Math.random() * 3);
    thing.set('hits', hits);
    thing.set('maxHits', hits);
  },
  onLook: () => ({ cliloc: 1020526 }), // bone machete
});

export default [
  entrance,
  maiden,
  crate,
  labyrinth,
  island,
  crystal,
  wall,
  secretSwitch,
  ticket,
  magicalRope,
  acidRope,
  machete,
];
