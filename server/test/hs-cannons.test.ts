import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { buildApi } from '../src/admin/admin-api.ts';
import type { Being, Thing } from '../src/scripting/index.ts';
import type { CraftTrade } from '../src/world/content.ts';
import { HouseSystem } from '../src/world/houses.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { MultiData } from '../src/world/multis.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { TileMatrix } from '../src/world/tile-matrix.ts';
import {
  AMMO,
  CANNON_HITS,
  NEW_CANNON,
  afterShot,
  cannonFacing,
  cannonRepair,
  hullDamage,
  lineOfFire,
  niterChance,
  niterSize,
  positionOf,
  shipsAreEnemies,
} from '../scripts/game/world/_cannons.ts';
import { BOAT_TYPES } from '../scripts/game/world/_ships.ts';
import { scene, withLuck } from './support/scene.ts';
import { FLOOR, GRASS, SIZE, WATER, testTerrain } from './support/terrain.ts';

/**
 * High Seas' cannons (part 3): placed on a galleon's weapon pads from their
 * deeds; swabbed, charged, loaded, primed and fired; the shot's flight and
 * what it strikes (ships, crews, the sea's beasts), who may fire on whom;
 * their wear, mending and dismantling, dry docking with them; the NPC ships'
 * hooks; matches; niter deposits; the crafting of their supplies; the docks
 * alchemist; and the panel's and API's hand on them.
 *
 * On a sea of the test's own: water at -5 everywhere but a strip of grass at
 * the west edge, with the Tokuno galleon's multis laid out as the client's
 * are (its five weapon pads where the real ones lie).
 */

const TOKUNO = BOAT_TYPES.find((type) => type.deed === 'tokuno ship deed')!;
const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const turn = (x: number, y: number, facing: number): [number, number] => {
  let [a, b] = [x, y];
  for (let i = 0; i < facing; i++) [a, b] = [-b, a];
  return [a, b];
};
type Part = [itemId: number, x: number, y: number, z: number, flags: number];

/** A Tokuno galleon's twelve multis: a deck, a mast, ropes, a wheel, a hold and five pads. */
function tokunoMultis(): Map<number, Part[]> {
  const multis = new Map<number, Part[]>();
  for (let stage = 0; stage < 3; stage++)
    for (let facing = 0; facing < 4; facing++) {
      const parts: Part[] = [];
      for (let x = -2; x <= 2; x++)
        for (let y = -9; y <= 9; y++) parts.push([FLOOR, ...turn(x, y, facing), 0, 1]);
      const fit = (graphic: number, x: number, y: number, z = 0): void =>
        void parts.push([graphic, ...turn(x, y, facing), z, 0]);
      fit(37579 + facing + stage * 10, 0, 0);
      fit(0x14fa, 2, -2, 7);
      fit(0x14fa, -2, -2, 7);
      fit(37650 + facing * 2 + stage * 10, 0, 7, 1);
      fit(37239 + facing * 10 + stage * 100, 0, 4);
      TOKUNO.cannons!.forEach(([x, y], i) => fit(37324 + i + facing * 10 + stage * 100, x, y));
      multis.set(0x30 + stage * 4 + facing, parts);
    }
  return multis;
}

function mulFiles(multis: Map<number, Part[]>): { index: Buffer; data: Buffer } {
  const top = Math.max(...multis.keys()) + 1;
  const index = Buffer.alloc(top * 12);
  for (let i = 0; i < top; i++) index.writeInt32LE(-1, i * 12);
  const chunks: Buffer[] = [];
  let offset = 0;
  for (const [id, parts] of [...multis].sort((a, b) => a[0] - b[0])) {
    const data = Buffer.alloc(parts.length * 16);
    parts.forEach(([itemId, x, y, z, flags], i) => {
      data.writeUInt16LE(itemId, i * 16);
      data.writeInt16LE(x, i * 16 + 2);
      data.writeInt16LE(y, i * 16 + 4);
      data.writeInt16LE(z, i * 16 + 6);
      data.writeUInt32LE(flags, i * 16 + 8);
    });
    index.writeInt32LE(offset, id * 12);
    index.writeInt32LE(data.length, id * 12 + 4);
    chunks.push(data);
    offset += data.length;
  }
  return { index, data: Buffer.concat(chunks) };
}

/** Water at -5 everywhere, but grass at the west edge (x 0 to 6). */
function sea(): TileMatrix {
  const blocks = SIZE >> 3;
  const land = Buffer.alloc(blocks * blocks * 196);
  for (let x = 0; x < SIZE; x++)
    for (let y = 0; y < SIZE; y++) {
      const cell = ((x >> 3) * blocks + (y >> 3)) * 196 + 4 + ((y & 7) * 8 + (x & 7)) * 3;
      land.writeUInt16LE(x <= 6 ? GRASS : WATER, cell);
      land.writeInt8(x <= 6 ? 0 : -5, cell + 2);
    }
  const staticIndex = Buffer.alloc(blocks * blocks * 12);
  for (let block = 0; block < blocks * blocks; block++) staticIndex.writeInt32LE(-1, block * 12);
  return new TileMatrix(SIZE, land, staticIndex, Buffer.alloc(0));
}

interface CannonsApi {
  arm(ship: number, size: 'light' | 'heavy'): number;
  ready(cannon: number, sort?: string): boolean;
  fire(cannon: number, by?: Being): boolean;
  targets(cannon: number): { ships: number[]; beings: Being[] };
  whenHit(handler: (ship: number, by: Being | undefined, damage: number) => void): void;
  of(ship: number): number[];
  thingMenu(viewer: Being, thing: Thing): { cliloc: number; run: () => void }[];
  describeShip(ship: number): Record<string, unknown>[];
  found(by: Being, at: { map: number; x: number; y: number }): boolean;
}

async function harbour(era: 'hs' | 'sa' = 'hs', crafts?: Record<string, CraftTrade>) {
  const s = scene();
  s.world.tileData = testTerrain().data;
  s.world.map(0).tiles = sea();
  const { index, data } = mulFiles(tokunoMultis());
  s.world.multis = MultiData.parse(index, data);
  s.world.content = {
    ...s.world.content,
    ...(crafts ? { crafts: { ...s.world.content.crafts, ...crafts } } : {}),
    regions: [
      { name: 'Covetous', map: 0, kind: 'dungeon', rects: [[0, 0, 7, 10]] },
      { name: 'Britain', map: 0, kind: 'town', guarded: true, rects: [[0, 50, 7, 14]] },
    ],
  } as typeof s.world.content;
  s.world.setEra(era, { by: 'a test', backup: null });
  s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const being = (m: Mobile): Being => s.scripts.being(m);
  const thing = (record: ItemRecord): Thing => s.scripts.thing(record);
  const cannons = () => s.world.services.get('cannons') as unknown as CannonsApi;
  const boats = () =>
    s.world.services.get('boats') as unknown as {
      damage(ship: number, amount: number): void;
      describe(ship: number): Record<string, unknown>;
      setHits(ship: number, hits: number): void;
      isEnemy(ship: number, other: Being | number): boolean;
      menu(viewer: Being, target: Being): { cliloc: number; run: () => void }[];
      holdProblem(hold: Thing, by: Being): string | number | undefined;
      staff(serial: number, action: Record<string, unknown>): string | { error: string };
    };
  const press = (m: Mobile, button: number): void => {
    const [serial, open] = [...m.gumps.entries()].at(-1) ?? [];
    assert.ok(serial !== undefined && open, 'no window is open');
    s.answer(m, serial, open.typeId, button);
  };
  const store = (ship: number) =>
    s.world.scriptData.get('boats')?.get(`boat:${ship}`) as Record<string, unknown>;
  const parts = (ship: number) =>
    (s.world.houses.get(ship)?.fittings ?? []).map((serial) => s.world.items.get(serial)!);
  const role = (ship: number, name: string) =>
    parts(ship).filter((item) => item.data?.props?.['shipPart'] === name);
  /** Puts a galleon on the water facing north. */
  const launch = (m: Mobile, at: { x: number; y: number }) => {
    const made = being(m).give('tokuno ship deed', 1)!;
    s.scripts.use(m, s.world.items.get(made.serial)!);
    press(m, 2);
    s.pick(m, at);
    return [...s.world.houses.values()].at(-1)!;
  };
  const aboard = (m: Mobile, x: number, y: number) => s.world.relocate(m, { x, y, z: -5 });
  const cannonItems = (ship: number) =>
    cannons()
      .of(ship)
      .map((serial) => s.world.items.get(serial)!);
  const at = (item: ItemRecord) =>
    item.place.kind === 'world' ? [item.place.x, item.place.y] : undefined;
  const stateOf = (item: ItemRecord) => item.data?.props?.['cannon'] as Record<string, unknown>;
  /** Puts a cannon from its deed on the pad at a spot, by its owner aboard. */
  const deploy = (m: Mobile, spot: { x: number; y: number }, deed = 'light ship cannon deed') => {
    const made = being(m).give(deed, 1)!;
    s.scripts.use(m, s.world.items.get(made.serial)!);
    s.pick(m, spot);
    return made;
  };
  return {
    s,
    being,
    thing,
    cannons,
    boats,
    press,
    store,
    role,
    launch,
    aboard,
    cannonItems,
    at,
    stateOf,
    deploy,
  };
}

/**
 * Two galleons side by side: ours at (18, 30), near enough the shore to arm,
 * and theirs at (26, 30), four tiles off our starboard side. Our captain
 * stands on our deck by the starboard pad ahead of the mast, (20, 27).
 */
async function engagement(era: 'hs' | 'sa' = 'hs') {
  const h = await harbour(era);
  const captain = h.s.person(1, 'Captain', 18, 60, { [skill('Mining')]: 100 });
  const ours = h.launch(captain, { x: 18, y: 30 });
  const rival = h.s.person(2, 'Rival', 26, 60);
  const theirs = h.launch(rival, { x: 26, y: 30 });
  h.aboard(captain, 19, 27);
  return { ...h, captain, ours, rival, theirs };
}

/** Empties a cannon, as staff do. */
function thingUnload(h: Awaited<ReturnType<typeof engagement>>, cannon: ItemRecord): void {
  const state = h.stateOf(cannon);
  h.thing(cannon).set('cannon', { ...state, charged: false, primed: false, ammo: undefined });
}

/** Readies a cannon by hand: swab, powder, ramrod and shot, fuse, each step's time waited. */
function workCannon(
  h: Awaited<ReturnType<typeof engagement>>,
  cannon: ItemRecord,
  ammo = 'light cannonball',
): void {
  const { s, captain, being, press } = h;
  const me = being(captain);
  me.give('swab', 1);
  me.give('light powder charge', 1);
  me.give('ramrod', 1);
  const shot = me.give(ammo, 1)!;
  me.give('fuse cord', 1);
  s.scripts.use(captain, cannon);
  press(captain, 2); // CHARGE
  s.clock.advance(1600);
  press(captain, 3); // LOAD
  s.pick(captain, s.world.items.get(shot.serial)!);
  s.clock.advance(1600);
  press(captain, 4); // PRIME
  s.clock.advance(1600);
}

describe('High Seas cannons: the reckonings', () => {
  test('the shot widens as it flies; where each cannon points; dirt, wear, repairs, enemies and niter', () => {
    const ranks = lineOfFire({ x: 10, y: 10 }, 1, 8);
    assert.equal(ranks.length, 9, 'to the tile past its reach');
    assert.deepEqual(
      ranks.map((rank) => rank.tiles.length),
      [3, 3, 5, 5, 5, 7, 7, 7, 9],
      'three wide, a tile more each side every third tile',
    );
    assert.deepEqual(ranks[0]!.tiles, [
      { x: 11, y: 9 },
      { x: 11, y: 10 },
      { x: 11, y: 11 },
    ]);
    // A cannon on the middle line points ahead; to port a quarter left, to starboard right.
    assert.deepEqual(
      [cannonFacing(0, 0), cannonFacing(-2, 0), cannonFacing(2, 0), cannonFacing(2, 3)],
      [0, 3, 1, 0],
    );
    // Its place on the ship: the bow, then fore and aft along each side.
    assert.deepEqual(
      TOKUNO.cannons!.map(([x, y]) => positionOf(TOKUNO, x, y)),
      [0, 1, 2, 5, 6],
    );
    const britannian = BOAT_TYPES.find((type) => type.deed === 'britannian ship deed')!;
    assert.deepEqual(
      britannian.cannons!.map(([x, y]) => positionOf(britannian, x, y)),
      [0, 1, 2, 3, 4, 3, 4, 5, 6],
      'amidships between',
    );
    // Dirty after ten shots since it was swabbed: the eleventh.
    let state = NEW_CANNON('light');
    for (let i = 0; i < 10; i++) state = afterShot({ ...state, charged: true, primed: true });
    assert.equal(state.cleaned, true);
    state = afterShot(state);
    assert.equal(state.cleaned, false);
    assert.equal(state.charged, false);
    // A hull takes a seventh.
    assert.deepEqual([hullDamage(5000), hullDamage(6500)], [714, 928]);
    // Mending: 36 ingots a point, half off for a grandmaster smith; at least a tenth to begin.
    assert.deepEqual(cannonRepair(50, 0, 10000), { used: 1800, hits: 100 });
    assert.deepEqual(cannonRepair(50, 100, 10000), { used: 900, hits: 100 });
    assert.deepEqual(cannonRepair(50, 0, 100), { wanted: 180 });
    assert.deepEqual(cannonRepair(50, 0, 900), { used: 900, hits: 75 });
    assert.equal(CANNON_HITS, 100);
    // Enemies: always without Trammel's rules; under them, unless both are players'.
    assert.equal(
      shipsAreEnemies({ trammel: false, ownerIsPlayer: true, otherIsPlayer: true }),
      true,
    );
    assert.equal(
      shipsAreEnemies({ trammel: true, ownerIsPlayer: true, otherIsPlayer: true }),
      false,
    );
    assert.equal(
      shipsAreEnemies({ trammel: true, ownerIsPlayer: false, otherIsPlayer: true }),
      true,
    );
    // Niter: a ten-thousandth a point of Mining, a third less aboard; forty strikes a size.
    assert.ok(Math.abs(niterChance(100, 0, false) - 0.010001) < 1e-6);
    assert.ok(Math.abs(niterChance(100, 0, true) - 0.0067007) < 1e-6);
    assert.deepEqual([niterSize(40), niterSize(41), niterSize(200)], [0, 1, 4]);
    // The four ammunitions, light and heavy.
    assert.deepEqual(
      AMMO.map((ammo) => `${ammo.size} ${ammo.sort}`),
      [
        'light cannonball',
        'heavy cannonball',
        'light grapeshot',
        'heavy grapeshot',
        'light flame',
        'heavy flame',
        'light frost',
        'heavy frost',
      ],
    );
  });
});

describe('High Seas cannons: on a galleon', () => {
  test("a deed is used aboard one's own galleon, near shore, on a pad: the cannon points out, and turns with the ship", async () => {
    const h = await engagement();
    const { s, captain, rival, ours, theirs, deploy, cannonItems, at, aboard, being } = h;
    // Not one's own ship.
    aboard(rival, 19, 27);
    const theirDeed = being(rival).give('light ship cannon deed', 1)!;
    s.scripts.use(rival, s.world.items.get(theirDeed.serial)!);
    assert.equal(s.clilocs(rival).at(-1), 1116627, 'You must be the owner of the ship to do this.');
    // Our own: not on a pad, then on the starboard pad ahead of the mast.
    s.world.relocate(rival, { x: 26, y: 60, z: 0 });
    const deed = being(captain).give('light ship cannon deed', 1)!;
    s.scripts.use(captain, s.world.items.get(deed.serial)!);
    s.pick(captain, { x: 19, y: 28 });
    assert.equal(s.clilocs(captain).at(-1), 1116626, 'You must use this on a ship weapon pad.');
    s.scripts.use(captain, s.world.items.get(deed.serial)!);
    s.pick(captain, { x: 20, y: 27 });
    const [cannon] = cannonItems(ours.serial);
    assert.ok(cannon, 'placed');
    assert.deepEqual(at(cannon), [20, 27]);
    assert.equal(cannon.itemId, 16921, 'pointing east, out to starboard');
    assert.equal(h.thing(cannon).fixed, true, 'fixed in place');
    assert.equal(s.world.items.get(deed.serial), undefined, 'the deed used up');
    assert.ok(s.events.some((e) => e.type === 'cannons.placed'));
    // Another there is refused.
    deploy(captain, { x: 20, y: 27 });
    assert.equal(s.clilocs(captain).at(-1), 1116075, 'There is already a weapon deployed here.');
    // The bow's points ahead.
    aboard(captain, 18, 23);
    deploy(captain, { x: 18, y: 21 }, 'heavy ship cannon deed');
    const bow = cannonItems(ours.serial).find((one) => at(one)?.[1] === 21)!;
    assert.equal(bow.itemId, 16924, 'a heavy cannon pointing north');
    // Brought about, the ship carries its cannons round with it, pointing anew.
    aboard(captain, 18, 33);
    s.world.relocate(rival, { x: 40, y: 60, z: 0 });
    h.boats().staff(theirs.serial, { sink: true });
    s.scripts.heard(captain, 'come about');
    s.clock.advance(600);
    assert.equal(ours.multiId, 0x32, 'facing south');
    assert.deepEqual(
      at(s.world.items.get(cannon.serial)!),
      [16, 33],
      'the starboard pad, now to the west',
    );
    assert.equal(s.world.items.get(cannon.serial)!.itemId, 16919, 'pointing west');
    assert.equal(s.world.items.get(bow.serial)!.itemId, 16922, 'the bow now points south');
    // Far out at sea, no cannon is put aboard.
    const far = await engagement();
    far.s.world.relocate(far.captain, { x: 18, y: 60, z: 0 });
    far.boats().staff(far.ours.serial, { sink: true });
    far.s.world.relocate(far.rival, { x: 52, y: 60, z: 0 });
    far.boats().staff(far.theirs.serial, { sink: true });
    const out = far.launch(far.captain, { x: 50, y: 30 });
    far.aboard(far.captain, 51, 27);
    far.deploy(far.captain, { x: 52, y: 27 });
    assert.equal(
      far.s.clilocs(far.captain).at(-1),
      1116076,
      'The ship must be near shore or a sea market to deploy this weapon.',
    );
    assert.equal(far.cannonItems(out.serial).length, 0);
  });

  test('swab, charge, load and prime it, each in its time; a lit match fires it, and the ball strikes the enemy galleon', async () => {
    const h = await engagement();
    const { s, captain, ours, theirs, deploy, cannonItems, stateOf, being, press, boats } = h;
    deploy(captain, { x: 20, y: 27 });
    const [cannon] = cannonItems(ours.serial);
    const me = being(captain);
    // Opened, it says where it stands; clean already.
    s.scripts.use(captain, cannon!);
    assert.ok(captain.gumps.size > 0, 'its window');
    press(captain, 1); // CLEAN
    assert.equal(s.clilocs(captain).at(-1), 1116007, 'The cannon is already clean');
    // Charging wants a powder charge of its size.
    press(captain, 2);
    assert.equal(s.clilocs(captain).at(-1), 1149665, 'Need powder charge.');
    me.give('heavy powder charge', 1);
    press(captain, 2);
    assert.equal(s.clilocs(captain).at(-1), 1149665, "a heavy cannon's will not do");
    const charge = me.give('light powder charge', 1)!;
    press(captain, 2);
    assert.equal(stateOf(cannon!)['charged'], false, 'not yet');
    s.clock.advance(1600);
    assert.equal(stateOf(cannon!)['charged'], true);
    assert.equal(s.world.items.get(charge.serial), undefined, 'the charge used');
    // Loading wants a ramrod, and the cannon's own size of shot.
    press(captain, 3);
    assert.equal(s.clilocs(captain).at(-1), 1149660, 'You need a ramrod.');
    me.give('ramrod', 1);
    const heavy = me.give('heavy cannonball', 1)!;
    const ball = me.give('light cannonball', 1)!;
    press(captain, 3);
    s.pick(captain, s.world.items.get(heavy.serial)!);
    assert.match(s.told(captain).at(-1)!, /proper ammunition/);
    s.pick(captain, s.world.items.get(ball.serial)!);
    s.clock.advance(1600);
    assert.equal(stateOf(cannon!)['ammo'], 'light cannonball');
    // Priming wants fuse cord.
    press(captain, 4);
    assert.equal(s.clilocs(captain).at(-1), 1149661);
    me.give('fuse cord', 1);
    press(captain, 4);
    s.clock.advance(1600);
    assert.equal(stateOf(cannon!)['primed'], true);
    // Fire wants a flame: a match struck from the bundle.
    press(captain, 4);
    assert.equal(stateOf(cannon!)['primed'], true, 'nothing to light it with');
    const match = me.give('matches', 1)!;
    s.scripts.use(captain, s.world.items.get(match.serial)!);
    assert.equal(s.clilocs(captain).at(-1), 1116114, 'You ignite the match.');
    assert.equal(s.world.items.get(match.serial)!.itemId, 2578, 'lit');
    const hits = boats().describe(theirs.serial)['hits'] as number;
    s.scripts.use(captain, cannon!);
    press(captain, 4); // FIRE
    s.clock.advance(2100);
    assert.equal(stateOf(cannon!)['charged'], false, 'fired: empty again');
    assert.ok(s.events.some((e) => e.type === 'cannons.fired'));
    s.clock.advance(500);
    assert.equal(boats().describe(theirs.serial)['hits'], hits - 714, 'a seventh of 5,000');
    const hit = s.events.find((e) => e.type === 'cannons.hit');
    assert.equal(hit?.data['ship'], theirs.serial);
    assert.equal(hit?.data['by'], captain.serial);
    assert.ok(s.events.some((e) => e.type === 'boats.damaged'));
  });

  test('a cannon fires only within reach and not in a guarded town; under Trammel’s rules no player’s ship is an enemy', async () => {
    const h = await engagement();
    const { s, captain, ours, theirs, deploy, cannonItems, boats, being } = h;
    deploy(captain, { x: 20, y: 27 });
    const [cannon] = cannonItems(ours.serial);
    assert.deepEqual(h.cannons().targets(cannon!.serial).ships, [theirs.serial]);
    assert.equal(boats().isEnemy(theirs.serial, ours.serial), true, 'Felucca: every ship');
    // Not from within a guarded town, nor from more than three tiles off.
    h.cannons().ready(cannon!.serial);
    s.world.relocate(captain, { x: 3, y: 55, z: 0 });
    assert.equal(h.cannons().fire(cannon!.serial, being(captain)), false);
    assert.match(s.told(captain).at(-1)!, /forbidden from discharging cannons within the town/);
    // Its window from three tiles, and not from further.
    h.aboard(captain, 20, 30);
    s.scripts.use(captain, cannon!);
    assert.equal(captain.gumps.size, 1, 'from three tiles');
    h.aboard(captain, 20, 31);
    s.clock.advance(1100);
    assert.equal(captain.gumps.size, 0, 'taken away from one who walks off');
    h.aboard(captain, 19, 27);
    thingUnload(h, cannon!);
    // Trammel: a player's ship is no enemy of another player's, so a shot finds nothing.
    s.world.maps.set(0, { ...s.world.map(0), trammelRules: true });
    assert.equal(boats().isEnemy(theirs.serial, ours.serial), false);
    assert.deepEqual(h.cannons().targets(cannon!.serial).ships, []);
    workCannon(h, cannon!);
    being(captain).give('matches', 1);
    const match = [...s.world.items.all()].find((one) => one.data?.kind === 'matches')!;
    s.scripts.use(captain, match); // ignite
    s.scripts.use(captain, match); // aim it
    s.pick(captain, cannon!);
    s.clock.advance(3000);
    assert.equal(boats().describe(theirs.serial)['hits'], 100000, 'untouched');
    // A pirate's (a creature's) ship is anyone's enemy, even there.
    const store = s.world.scriptData.get('boats')!;
    const theirsData = store.get(`boat:${theirs.serial}`) as Record<string, unknown>;
    store.set(`boat:${theirs.serial}`, { ...theirsData, owner: 0x7ffff });
    assert.equal(boats().isEnemy(theirs.serial, ours.serial), true);
    assert.equal(boats().isEnemy(theirs.serial, being(captain)), true);
  });

  test('grapeshot strikes everyone in the first rank it finds; a ship struck is a blow against its owner aboard', async () => {
    const h = await engagement();
    const { s, captain, rival, ours, theirs, deploy, cannonItems, aboard, being } = h;
    aboard(rival, 24, 27);
    const deckhand = s.person(3, 'Deckhand', 24, 28);
    aboard(deckhand, 24, 28);
    deploy(captain, { x: 20, y: 27 });
    const [cannon] = cannonItems(ours.serial);
    h.cannons().ready(cannon!.serial, 'grapeshot');
    const [rivalHits, handHits] = [rival.hits, deckhand.hits];
    withLuck(0, () => {
      h.cannons().fire(cannon!.serial, being(captain));
      s.clock.advance(2600);
    });
    assert.ok(rival.hits < rivalHits, 'the rival');
    assert.ok(deckhand.hits < handHits, 'and the deckhand beside them');
    assert.equal(
      h.boats().describe(theirs.serial)['hits'],
      100000,
      'grapeshot does not hurt a hull',
    );
    // A cannonball on their ship, with its owner aboard: a quarrel with them.
    h.cannons().ready(cannon!.serial, 'cannonball');
    withLuck(0, () => {
      h.cannons().fire(cannon!.serial, being(captain));
      s.clock.advance(2600);
    });
    assert.ok(being(captain).quarrels.aggressed.has(rival.serial));
  });

  test('flame shot harms the hull and those near where it lands; a cannon within a tile of the strike takes it too', async () => {
    const h = await engagement();
    const { s, captain, rival, ours, theirs, deploy, cannonItems, aboard, being } = h;
    deploy(captain, { x: 20, y: 27 });
    const [cannon] = cannonItems(ours.serial);
    // Their cannon on their port pad, where ours aims (out at sea: armed as an NPC ship is).
    aboard(rival, 25, 27);
    h.cannons().arm(theirs.serial, 'light');
    const theirCannon = cannonItems(theirs.serial).find(
      (one) => h.at(one)?.[0] === 24 && h.at(one)?.[1] === 27,
    );
    assert.ok(theirCannon);
    h.cannons().ready(cannon!.serial, 'flame');
    const hits = rival.hits;
    // The rolls: the first tile, a strike on the aimed tile itself.
    withLuck(0.4, () => {
      h.cannons().fire(cannon!.serial, being(captain));
      s.clock.advance(2600);
    });
    assert.equal(h.boats().describe(theirs.serial)['hits'], 100000 - 714);
    assert.ok(rival.hits < hits, 'the rival, a tile from the strike, scorched');
    assert.equal(s.world.items.get(theirCannon.serial), undefined, 'their cannon destroyed');
    assert.ok(s.events.some((e) => e.type === 'cannons.destroyed'));
  });

  test('wear and damage: a severely damaged cannon will not fire; mended with ingots; dismantled only clean, empty and whole', async () => {
    const h = await engagement();
    const { s, captain, ours, deploy, cannonItems, stateOf, being, thing } = h;
    const me = being(captain);
    s.world.relocate(captain, { x: 19, y: 27, z: -5 });
    deploy(captain, { x: 20, y: 27 });
    const [cannon] = cannonItems(ours.serial);
    const set = (hits: number) => thing(cannon!).set('cannon', { ...stateOf(cannon!), hits });
    set(20);
    h.cannons().ready(cannon!.serial);
    assert.equal(h.cannons().fire(cannon!.serial, me), false);
    assert.equal(s.clilocs(captain).at(-1), 1116608, 'severely damaged');
    set(90);
    // The menu, for an officer: dismantle refused loaded, then mended and emptied.
    const menu = () => h.cannons().thingMenu(me, thing(cannon!));
    menu()
      .find((one) => one.cliloc === 1116069)!
      .run();
    assert.equal(s.clilocs(captain).at(-1), 1116321);
    menu()
      .find((one) => one.cliloc === 1116602)!
      .run();
    assert.equal(s.clilocs(captain).at(-1), 1116603, 'no ingots');
    // Ingots from the pack and the ship's hold: 36 for the point it has lost.
    set(99);
    me.give('iron ingot', 20);
    thing(h.role(ours.serial, 'hold')[0]!).add('iron ingot', 20);
    menu()
      .find((one) => one.cliloc === 1116602)!
      .run();
    assert.equal(s.clilocs(captain).at(-1), 1116605);
    assert.equal(stateOf(cannon!)['hits'], 100);
    assert.ok(
      !thing(h.role(ours.serial, 'hold')[0]!)
        .contents()
        .some((one) => one.amount === 20),
      'the hold drawn on',
    );
    thing(cannon!).set('cannon', {
      ...stateOf(cannon!),
      charged: false,
      primed: false,
      ammo: undefined,
    });
    menu()
      .find((one) => one.cliloc === 1116069)!
      .run();
    assert.equal(s.world.items.get(cannon!.serial), undefined, 'dismantled');
    assert.ok(
      me.pack!.contents().some((one) => one.kind === 'light ship cannon deed'),
      'into its deed',
    );
  });

  test('dry docking: refused with a cannon loaded; the cannons are stowed with the ship and stand on their pads again', async () => {
    const h = await engagement();
    const { s, captain, ours, rival, theirs, deploy, cannonItems, being, at } = h;
    s.world.relocate(rival, { x: 40, y: 60, z: 0 });
    h.boats().staff(theirs.serial, { sink: true });

    deploy(captain, { x: 20, y: 27 });
    const [cannon] = cannonItems(ours.serial);
    h.cannons().ready(cannon!.serial);
    s.world.relocate(captain, { x: 10, y: 30, z: 0 });
    const pilot = s.world.mobilesInRange(0, 18, 30, 10).find((m) => m.npc)!;
    h.boats()
      .menu(being(captain), being(pilot))
      .find((one) => one.cliloc === 1116520)!
      .run();
    assert.equal(s.clilocs(captain).at(-1), 1116323, 'loaded weapons on deck');
    // Emptied, it docks with its cannon.
    h.boats().staff(ours.serial, { dock: true });
    assert.equal(s.world.items.get(cannon!.serial), undefined, 'taken off the water');
    const docked = being(captain)
      .pack!.contents()
      .find((one) => one.kind === 'dry docked ship')!;
    assert.equal((docked.data['shipCannons'] as unknown[]).length, 1);
    assert.ok(
      being(captain)
        .bankBox.contents()
        .some((one) => one.kind === 'light cannonball'),
      "what was in it is in the owner's bank",
    );
    // Put back on the water, it stands on its pad.
    s.scripts.use(captain, s.world.items.get(docked.serial)!);
    h.press(captain, 2);
    s.pick(captain, { x: 18, y: 30 });
    const again = [...s.world.houses.values()].at(-1)!;
    const [back] = cannonItems(again.serial);
    assert.ok(back, 'its cannon again');
    assert.deepEqual(at(back), [20, 27]);
  });
});

describe('High Seas cannons: NPC ships, boarding and the hold', () => {
  test('arm puts a cannon on every pad; ready and fire need nobody; whenHit hears of it; a pirate ship scuttled is boarded and its hold is open', async () => {
    const h = await engagement();
    const { s, ours, theirs, rival, cannonItems } = h;
    assert.equal(h.cannons().arm(ours.serial, 'heavy'), 5);
    assert.equal(h.cannons().arm(ours.serial, 'heavy'), 0, 'no pad free');
    const starboard = cannonItems(ours.serial).find((one) => {
      const spot = h.at(one);
      return spot?.[0] === 20 && spot[1] === 27;
    })!;
    const heard: number[] = [];
    h.cannons().whenHit((ship, by, damage) => {
      assert.equal(by, undefined);
      heard.push(ship, damage);
    });
    h.cannons().ready(starboard.serial);
    withLuck(0, () => {
      assert.equal(h.cannons().fire(starboard.serial), true);
      s.clock.advance(2600);
    });
    assert.deepEqual(heard, [theirs.serial, 928], 'a heavy ball');
    // A great beast of the sea between: a cannonball strikes it first, as hard as a hull.
    const beast = s.npcs.spawn('nightmare', { map: 0, x: 22, y: 27, z: -5 }, 0)!;
    h.being(beast).data['seaBeast'] = true;
    h.cannons().ready(starboard.serial);
    assert.deepEqual(
      h
        .cannons()
        .targets(starboard.serial)
        .beings.map((one) => one.serial),
      [beast.serial],
    );
    withLuck(0, () => {
      h.cannons().fire(starboard.serial);
      s.clock.advance(2600);
    });
    assert.ok(beast.hits <= 0 || beast.dead || !s.world.mobiles.has(beast.serial), 'felled');
    assert.deepEqual(heard, [theirs.serial, 928], 'and the ship behind it spared');

    // Their ship becomes a pirate's, and is scuttled: anyone may board it and open its hold.
    const store = s.world.scriptData.get('boats')!;
    store.set(`boat:${theirs.serial}`, {
      ...(store.get(`boat:${theirs.serial}`) as object),
      owner: 0x7ffff,
    });
    const hold = h.role(theirs.serial, 'hold')[0]!;
    s.world.relocate(rival, { x: 26, y: 33, z: -5 });
    const stranger = s.person(5, 'Stranger', 26, 33);
    h.aboard(stranger, 26, 33);
    assert.equal(
      h.boats().holdProblem(h.thing(hold), h.being(stranger)),
      undefined,
      "a pirate's hold is anyone's",
    );
    h.boats().setHits(theirs.serial, 10000);
    const line = h.role(theirs.serial, 'line')[0]!;
    const lineAt = line.place.kind === 'world' ? line.place : { x: 0, y: 0, z: 0 };
    const boarder = s.person(6, 'Boarder', lineAt.x + 3, lineAt.y);
    s.world.relocate(boarder, { x: lineAt.x + 3, y: lineAt.y, z: -5 });
    s.scripts.use(boarder, line);
    assert.deepEqual([boarder.x, boarder.y], [lineAt.x, lineAt.y], 'aboard the prize');
  });

  test('the API: each ship lists its cannons, and /api/world/cannons arms, readies, fires and empties', async () => {
    const h = await engagement();
    const { s, ours, theirs } = h;
    const api = buildApi({
      ctx: {
        world: s.world,
        scripts: s.scripts,
        npcs: s.npcs,
        combat: s.combat,
        accounts: { all: () => [], get: () => undefined },
        sessions: new Map(),
      } as never,
      store: undefined as never,
      settings: undefined as never,
      metrics: undefined as never,
      audit: undefined as never,
      access: undefined as never,
      webhooks: undefined as never,
      startedAt: Date.now(),
      endSessionsOf: () => undefined,
      shutdown: undefined,
    });
    const act = async (body: object): Promise<string> => {
      const said = await api.actions['/api/world/cannons']!.run(body as never, 'boss');
      return typeof said === 'string' ? said : (said as { message: string }).message;
    };
    assert.match(
      await act({ serial: ours.serial, action: 'arm', size: 'light' }),
      /Placed 5 light/,
    );
    assert.match(
      await act({ serial: ours.serial, action: 'ready', ammo: 'cannonball' }),
      /5 cannons/,
    );
    const world = (await api.reads['/api/world']!('boss' as never, new URLSearchParams())) as {
      ships: { serial: number; cannons: { position: string; ready: boolean; ammo: string }[] }[];
      cannons: { kinds: unknown[]; ammo: unknown[]; cannons: number };
    };
    const listed = world.ships.find((one) => one.serial === ours.serial)!;
    assert.equal(listed.cannons.length, 5);
    assert.ok(listed.cannons.every((one) => one.ready && one.ammo === 'light cannonball'));
    assert.deepEqual(listed.cannons.map((one) => one.position).sort(), [
      'aft port',
      'aft starboard',
      'bow',
      'bow port',
      'bow starboard',
    ]);
    assert.equal(world.cannons.cannons, 5);
    assert.match(await act({ serial: ours.serial, action: 'fire' }), /5 cannons fired/);
    s.clock.advance(2600);
    assert.ok((h.boats().describe(theirs.serial)['hits'] as number) < 100000);
    assert.match(await act({ serial: ours.serial, action: 'unload' }), /emptied/);
    await assert.rejects(act({ serial: ours.serial, action: 'sink' }), /arm, ready/);
    assert.match(await act({ serial: ours.serial, action: 'remove' }), /5 cannons were taken/);
  });

  test('before High Seas there are no cannons', async () => {
    const h = await harbour('sa');
    assert.equal(h.s.scripts.engine.named('light ship cannon deed')?.kind, undefined);
    assert.equal(h.s.world.services.get('cannons'), undefined);
  });
});

describe('High Seas cannons: supplies', () => {
  const CRAFTS: Record<string, CraftTrade> = {
    Alchemy: {
      skill: skill('Alchemy'),
      chanceAtMin: 0,
      recipes: [
        {
          label: 'black powder',
          graphic: 0x423a,
          group: 'Explosives',
          skill: [65, 115],
          needs: [
            { label: 'sulfurous ash', graphics: [0x0f8c], amount: 1 },
            { label: 'saltpeter', graphics: [0x423a], amount: 6 },
            { label: 'charcoal', graphics: [0x423a], amount: 1 },
          ],
          since: 'hs',
          until: 'ej',
        },
      ],
    },
  };

  test('black powder from saltpeter and charcoal, each known by its kind though they share a look', async () => {
    const h = await harbour('hs', CRAFTS);
    const alchemist = h.s.person(1, 'Alchemist', 10, 10, { [skill('Alchemy')]: 100 });
    const me = h.being(alchemist);
    const tools = h.thing(h.s.give(alchemist, 0x0e9b)); // mortar and pestle
    me.give('saltpeter', 7);
    const crafting = h.s.world.services.get('crafting') as unknown as {
      recipes(trade: string): { label: string }[];
      make(by: Being, tool: Thing, trade: string, recipe: unknown): void;
    };
    const recipe = crafting.recipes('Alchemy').find((one) => one.label === 'black powder')!;
    assert.ok(recipe, 'the recipe, from High Seas');
    // Saltpeter alone (no charcoal): its look is charcoal's too, but it will not do for it.
    crafting.make(me, tools, 'Alchemy', recipe);
    h.s.clock.advance(2600);
    assert.ok(!me.pack!.contents().some((one) => one.kind === 'black powder'));
    me.give('charcoal', 1);
    withLuck(0, () => {
      crafting.make(me, tools, 'Alchemy', recipe);
      h.s.clock.advance(2600);
    });
    assert.ok(
      me.pack!.contents().some((one) => one.kind === 'black powder'),
      'black powder',
    );
  });

  test('the docks alchemist sells saltpeter', async () => {
    const h = await harbour();
    const keeper = h.s.npcs.spawn('docksalchemist', { map: 0, x: 4, y: 40, z: 0 }, 0)!;
    const shop = h.s.scripts.being(keeper).shop!;
    assert.ok(shop.sells.some((one) => one.item === 'saltpeter' && one.price === 167));
  });

  test('a dig in a dungeon may uncover a niter deposit, mined for saltpeter until it is spent', async () => {
    const h = await harbour();
    const miner = h.s.person(1, 'Miner', 4, 4, { [skill('Mining')]: 100 });
    const me = h.being(miner);
    const found = withLuck(0, () => h.cannons().found(me, { map: 0, x: 3, y: 3 }));
    assert.equal(found, true);
    assert.equal(h.s.clilocs(miner).at(-1), 1149918, 'You have uncovered a deposit of niter!');
    assert.equal(
      withLuck(0, () => h.cannons().found(me, { map: 0, x: 3, y: 3 })),
      false,
      'the same bank, not again for five minutes',
    );
    const deposit = [...h.s.world.items.all()].find((one) => one.data?.kind === 'niter deposit')!;
    assert.ok(deposit);
    const mining = h.s.world.services.get('cannons') as unknown as {
      mineNiter(by: Being, deposit: Thing, wear: () => void): void;
    };
    let worn = 0;
    withLuck(0, () => {
      mining.mineNiter(me, h.thing(deposit), () => worn++);
      h.s.clock.advance(1100);
    });
    assert.equal(worn, 1);
    assert.ok(
      me.pack!.contents().some((one) => one.kind === 'saltpeter'),
      'saltpeter',
    );
    assert.equal(h.s.clilocs(miner).at(-1), 1149924);
    // Not to be carried off.
    assert.notEqual(h.s.scripts.engine.forbidden('lift', me, h.thing(deposit)), undefined);
    // Out of a dungeon and off a ship, nothing.
    const outside = h.s.person(2, 'Outside', 4, 30, { [skill('Mining')]: 100 });
    assert.equal(
      withLuck(0, () => h.cannons().found(h.being(outside), { map: 0, x: 3, y: 30 })),
      false,
    );
  });
});
