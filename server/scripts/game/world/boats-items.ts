import { item, type Being, type ItemKind, type Thing } from '@uojs/server/scripting';
import { BOAT_MOUNT, BOAT_TYPES, type Boats } from './boats.ts';

/**
 * What ships are bought, sailed and docked with (game/world/boats.ts): a
 * deed for each ship, the ship's key, its planks, its tillerman and hold,
 * and a ship dry docked; from High Seas the fittings of its rowboat and
 * galleons (a wheel, a rope, the cargo hold and its pieces, the pads its
 * cannons stand on, the rest of its deck), the boat its pilot rides, and boat
 * paint and its remover.
 */
const boats = (by: Being): Boats | undefined => by.engine.service<Boats>('boats');

const deeds: ItemKind[] = BOAT_TYPES.map((type) =>
  item(type.deed, {
    name: `a ${type.deed.replace(/ deed$/, '')} deed`,
    // The Britannian galleon's deed is the Library's reward, in its own look.
    graphic: type.deed === 'britannian ship deed' ? 0x14f4 : 0x14f2,
    ...(type.since ? { since: type.since } : {}),
    onUse: (deed, by) => boats(by)?.useDeed(deed, by),
    ...(type.deedLabel ? { onLook: () => ({ cliloc: type.deedLabel! }) } : {}),
  }),
);

const shipKey = item('ship key', {
  name: 'a ship key',
  graphic: 0x100e,
  onUse: (key, by) => boats(by)?.useKey(key, by),
});

const docked = item('dry docked ship', {
  graphic: 0x14f3,
  onUse: (ship, by) => boats(by)?.useDocked(ship, by),
});

const PLANKS = [0x3eb1, 0x3eb2, 0x3ed4, 0x3ed5, 0x3e84, 0x3e85, 0x3e89, 0x3e8a];
const plank = item('ship plank', {
  graphic: PLANKS[0]!,
  alsoGraphics: PLANKS.slice(1),
  everyOne: true,
  // Used from up to eight tiles off, aboard or ashore, and by ghosts too, who may board as the living do. Sight is
  // not asked: from a bluff above the water the plank below is used all the same.
  reach: 8,
  needsSight: false,
  ghosts: true,
  onUse: (thing, by) => boats(by)?.usePlank(thing, by),
});

const TILLERS = [0x3e4e, 0x3e55, 0x3e4b, 0x3e50];
const tiller = item('tiller man', {
  graphic: TILLERS[0]!,
  alsoGraphics: TILLERS.slice(1),
  everyOne: true,
  // Hailed from the shore too, to dry dock the ship: from as far as his menu is from High Seas, seen or not.
  reach: 12,
  needsSight: false,
  onUse: (thing, by) => boats(by)?.useTiller(thing, by),
  // The tillerman of a named ship is called by it.
  onLook: (thing) => thing.engine.service<Boats>('boats')?.tillerLook(thing),
  // Under his name: how worn the ship is, and from High Seas how damaged.
  tooltip: (thing) => thing.engine.service<Boats>('boats')?.tillerTooltip(thing) ?? [],
  // A map with a course plotted on it, given to the tillerman by one aboard, is the ship's course; he hands it back, as he does anything else.
  onReceive(thing, given, by) {
    boats(by)?.giveMap(thing, given, by);
    return false;
  },
});

/** The hold: a container that opens only aboard, and before High Seas not while the ship moves. */
const hold = item('ship hold', {
  graphic: 0x3eae,
  alsoGraphics: [0x3e65, 0x3eb9, 0x3e93],
  onUse(thing: Thing, by: Being) {
    const problem = boats(by)?.holdProblem(thing, by);
    if (typeof problem === 'number') return by.tellCliloc(problem);
    if (problem === undefined) by.lookIn(thing);
  },
});

// ---- High Seas' fittings, each made as its kind in the look the ship's multi gives it ----

/** A galleon's wheel: who uses it pilots the ship. */
const wheel = item('ship wheel', {
  name: 'a wheel',
  graphic: 0x79a5,
  since: 'hs',
  ghosts: true,
  onUse: (thing, by) => boats(by)?.useWheel(thing, by),
  onLook: () => ({ cliloc: 1149698 }), // wheel
});

/** A rowboat's rudder and its handle: the rowboat's helm. */
const rudder = item('rowboat rudder', {
  name: 'a wheel',
  graphic: 0x3ebc,
  since: 'hs',
  onUse: (thing, by) => boats(by)?.useWheel(thing, by),
  onLook: () => ({ cliloc: 1149698 }), // wheel
});

/** A ship's rope: used from the water or a dock, it takes one aboard; from aboard, ashore. */
const line = item('mooring line', {
  name: 'a mooring line',
  graphic: 0x14f8,
  since: 'hs',
  ghosts: true,
  reach: 8,
  onUse: (thing, by) => boats(by)?.useLine(thing, by),
  onLook: () => ({ cliloc: 1149697 }), // mooring line
});

/** A galleon's cargo hold, for its officers. */
const galleonHold = item('galleon hold', {
  name: 'a cargo hold',
  graphic: 33994,
  since: 'hs',
  onUse(thing: Thing, by: Being) {
    const problem = boats(by)?.holdProblem(thing, by);
    if (typeof problem === 'number') return by.tellCliloc(problem);
    if (problem === undefined) by.lookIn(thing);
  },
  onLook: () => ({ cliloc: 1149699 }), // cargo hold
});

/** The rest of a galleon's hold: it opens the hold. */
const holdPiece = item('hold piece', {
  name: 'a cargo hold',
  graphic: 33995,
  since: 'hs',
  onUse: (thing, by) => boats(by)?.useHoldPiece(thing, by),
  onLook: () => ({ cliloc: 1149699 }), // cargo hold
});

/** Where a galleon's cannon may stand: High Seas' cannons are placed on these. */
const cannonPad = item('cannon pad', {
  name: 'a weapon pad',
  graphic: 34070,
  since: 'hs',
});

/** A galleon's masts, sails and the rest of its deck. */
const fixture = item('ship fixture', {
  name: 'a mast',
  graphic: 34165,
  since: 'hs',
});

/** What a ship's pilot rides while he steers it: the client knows by it that he does. Never saved. */
const mount = item('boat mount', {
  name: 'a ship',
  graphic: BOAT_MOUNT,
  since: 'hs',
  passing: true,
});

/** Boat paint: a coat of its colour on a galleon, darker with each; permanent paint changes the galleon's own colour. */
const paint = item('boat paint', {
  name: 'boat paint',
  graphic: 0x0fab,
  since: 'hs',
  onUse: (thing, by) => boats(by)?.usePaint(thing, by),
  onLook: (thing) => ({ cliloc: thing.data['permanent'] === true ? 1116768 : 1116236 }),
});
const permanentPaint = item('permanent boat paint', {
  name: 'permanent boat paint',
  graphic: 0x0fab,
  since: 'hs',
  onCreate(thing) {
    thing.set('permanent', true);
    if (thing.hue === 0) thing.setHue(1954 + Math.floor(Math.random() * 44));
  },
  onUse: (thing, by) => boats(by)?.usePaint(thing, by),
  onLook: () => ({ cliloc: 1116768 }),
});
const remover = item('boat paint remover', {
  name: 'boat paint remover',
  graphic: 0x0fab,
  since: 'hs',
  onUse: (thing, by) => boats(by)?.usePaint(thing, by),
  onLook: () => ({ cliloc: 1116766 }),
});

export default [
  ...deeds,
  shipKey,
  docked,
  plank,
  tiller,
  hold,
  wheel,
  rudder,
  line,
  galleonHold,
  holdPiece,
  cannonPad,
  fixture,
  mount,
  paint,
  permanentPaint,
  remover,
];
