import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { join } from 'node:path';
import { buildApi } from '../src/admin/admin-api.ts';
import { createLogger } from '../src/log.ts';
import { loadContent } from '../src/world/content.ts';
import type { Being, Thing } from '../src/scripting/index.ts';
import { HouseSystem } from '../src/world/houses.ts';
import { drop, lift } from '../src/world/inventory.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { MultiData } from '../src/world/multis.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { TileMatrix } from '../src/world/tile-matrix.ts';
import {
  EJ_AMMO,
  EJ_CANNONS,
  NEW_CANNON,
  REMADE_IN_EJ,
  afterShotEj,
  canLightEj,
  ejStateOf,
  nextStep,
} from '../scripts/game/world/_cannons.ts';
import { BOAT_TYPES } from '../scripts/game/world/_ships.ts';
import { scene, withLuck } from './support/scene.ts';
import { FLOOR, GRASS, SIZE, WATER, testTerrain } from './support/terrain.ts';

/**
 * Endless Journey's cannon rework (EJ part 10a, Publish 104): the culverin,
 * carronade and blundercannon; the magazine; PREP's steps, paused and
 * resumed; FIRE; UNLOAD; the shot at a ship and at a thing struck as a
 * creature is; a High Seas world's cannons, deeds and ammunition remade as
 * it comes to Endless Journey, each pile keeping its amount; dry docking with
 * a magazine; the crafts and the docks alchemists; and the API.
 *
 * On the High Seas cannons' test sea: water at -5 but a strip of grass at the
 * west edge, with the Tokuno galleon's multis.
 */

const TOKUNO = BOAT_TYPES.find((type) => type.deed === 'tokuno ship deed')!;
const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const turn = (x: number, y: number, facing: number): [number, number] => {
  let [a, b] = [x, y];
  for (let i = 0; i < facing; i++) [a, b] = [-b, a];
  return [a, b];
};
type Part = [itemId: number, x: number, y: number, z: number, flags: number];
/** What piles up: the shot, the powder charges old and new, fuse cord, saltpeter and the like, ingots and gold. */
const PILES = new Set([
  16932, 16869, 17601, 16939, 0xa2be, 0xa2bf, 0x1420, 0x1421, 0x423a, 0x1bf2, 0x0eed,
]);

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
  arm(ship: number, size: 'light' | 'heavy' | 'massive'): number;
  ready(cannon: number, sort?: string): boolean;
  fire(cannon: number, by?: Being): boolean;
  targets(cannon: number): { ships: number[]; beings: Being[]; things: Thing[] };
  of(ship: number): number[];
  thingMenu(viewer: Being, thing: Thing): { cliloc: number; enabled?: boolean; run: () => void }[];
  tooltip(cannon: Thing): { cliloc: number; args?: string }[];
  describeShip(ship: number): Record<string, unknown>[];
  found(by: Being, at: { map: number; x: number; y: number }): boolean;
  status(): Record<string, unknown>;
}

async function harbour(era: 'hs' | 'ej' = 'ej', realCrafts = false) {
  const s = scene();
  if (realCrafts)
    s.world.content = {
      ...s.world.content,
      crafts: loadContent(
        join(import.meta.dirname, '..', 'content', 'generated'),
        createLogger('silent'),
      ).crafts,
    };
  s.world.tileData = testTerrain().data;
  s.world.map(0).tiles = sea();
  // The supplies pile up, as the client's data has them (the test's data stops short of their looks).
  const traits = s.world.traits.bind(s.world);
  s.world.traits = (graphic: number) =>
    PILES.has(graphic) ? { layer: 0, container: false, stackable: true } : traits(graphic);
  const { index, data } = mulFiles(tokunoMultis());
  s.world.multis = MultiData.parse(index, data);
  s.world.setEra(era, { by: 'a test', backup: null });
  s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const being = (m: Mobile): Being => s.scripts.being(m);
  const thing = (record: ItemRecord): Thing => s.scripts.thing(record);
  const cannons = () => s.world.services.get('cannons') as unknown as CannonsApi;
  const boats = () =>
    s.world.services.get('boats') as unknown as {
      describe(ship: number): Record<string, unknown>;
      staff(serial: number, action: Record<string, unknown>): string | { error: string };
      menu(viewer: Being, target: Being): { cliloc: number; run: () => void }[];
    };
  const press = (m: Mobile, button: number): void => {
    const [serial, open] = [...m.gumps.entries()].at(-1) ?? [];
    assert.ok(serial !== undefined && open, 'no window is open');
    s.answer(m, serial, open.typeId, button);
  };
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
  const stateOf = (item: ItemRecord) =>
    s.world.items.get(item.serial)?.data?.props?.['cannon'] as Record<string, unknown>;
  const deploy = (m: Mobile, spot: { x: number; y: number }, deed = 'culverin deed') => {
    const made = being(m).give(deed, 1)!;
    s.scripts.use(m, s.world.items.get(made.serial)!);
    s.pick(m, spot);
    return made;
  };
  /** Lifts a pile from the pack and drops it onto something. */
  const dropOn = (m: Mobile, pile: Thing, onto: ItemRecord): void => {
    lift(s.world, m, pile.serial, pile.amount);
    drop(s.world, m, pile.serial, 0xffff, 0xffff, 0, onto.serial);
  };
  const magazine = (cannon: ItemRecord) =>
    [...s.world.items.childrenOf(cannon.serial)].map((one) => ({
      kind: one.data?.kind,
      amount: one.amount,
    }));
  return {
    s,
    being,
    thing,
    cannons,
    boats,
    press,
    launch,
    aboard,
    cannonItems,
    stateOf,
    deploy,
    dropOn,
    magazine,
  };
}

/** Ours at (18, 30) and theirs at (26, 30), four tiles off our starboard side; our captain by the starboard pad ahead of the mast. */
async function engagement(era: 'hs' | 'ej' = 'ej') {
  const h = await harbour(era);
  const captain = h.s.person(1, 'Captain', 18, 60, { [skill('Mining')]: 100 });
  const ours = h.launch(captain, { x: 18, y: 30 });
  const rival = h.s.person(2, 'Rival', 26, 60);
  const theirs = h.launch(rival, { x: 26, y: 30 });
  h.aboard(captain, 19, 27);
  return { ...h, captain, ours, rival, theirs };
}

describe('Endless Journey cannons: the reckonings', () => {
  test('the culverin, carronade and blundercannon; ammunition of no size; PREP’s steps; what High Seas’ things become', () => {
    assert.deepEqual(
      Object.values(EJ_CANNONS).map((type) => [type.kind, type.range, type.actionSeconds]),
      [
        ['culverin', 10, 1.5],
        ['carronade', 10, 2],
        ['blundercannon', 12, 2],
      ],
    );
    assert.deepEqual(EJ_CANNONS.massive.graphics, [41666, 41667, 41664, 41665]);
    assert.deepEqual(
      EJ_AMMO.map((ammo) => [ammo.kind, ammo.damage]),
      [
        ['cannonball', [5000, 5000]],
        ['grapeshot', [100, 150]],
        ['flame cannonball', [5000, 5000]],
        ['frost cannonball', [5000, 5000]],
      ],
      'the frost ball as the flame one',
    );
    assert.equal(REMADE_IN_EJ['heavy cannonball'], 'cannonball');
    assert.equal(REMADE_IN_EJ['light ship cannon deed'], 'culverin deed');
    const fresh = NEW_CANNON('light');
    assert.equal(nextStep(fresh), 'prep');
    assert.equal(nextStep({ ...fresh, prepared: true }), 'charge');
    assert.equal(nextStep({ ...fresh, prepared: true, charged: true }), 'load');
    const loaded = { ...fresh, prepared: true, charged: true, ammo: 'grapeshot' };
    assert.equal(nextStep(loaded), 'prime');
    assert.equal(canLightEj({ ...loaded, primed: true }), true);
    assert.equal(nextStep({ ...loaded, primed: true }), undefined);
    assert.deepEqual(afterShotEj({ ...loaded, primed: true, paused: 'load' }), {
      ...fresh,
      prepared: false,
    });
    // A High Seas cannon's state: what it held kept, by its new kind, and readied.
    const old = {
      ...NEW_CANNON('heavy'),
      cleaned: false,
      shots: 7,
      charged: true,
      ammo: 'heavy grapeshot',
    };
    assert.deepEqual(ejStateOf(old), {
      ...NEW_CANNON('heavy'),
      charged: true,
      ammo: 'grapeshot',
      prepared: true,
    });
  });
});

describe('Endless Journey cannons: the magazine, PREP and FIRE', () => {
  test('a culverin from its deed; its magazine takes three piles of supplies; PREP readies it step by step; a lit match fires it', async () => {
    const h = await engagement();
    const {
      s,
      captain,
      ours,
      theirs,
      deploy,
      cannonItems,
      stateOf,
      being,
      press,
      dropOn,
      magazine,
    } = h;
    deploy(captain, { x: 20, y: 27 });
    const [cannon] = cannonItems(ours.serial);
    assert.ok(cannon);
    assert.equal(cannon.data?.kind, 'culverin');
    assert.equal(cannon.itemId, 16921, 'pointing east, out to starboard');
    const me = being(captain);
    // Opened: its magazine's window, and its own.
    s.scripts.use(captain, cannon);
    assert.ok(
      s.packets(captain, 0x24).some((p) => p.readUInt32BE(1) === cannon.serial),
      'the magazine opened',
    );
    assert.ok(captain.gumps.size > 0, 'its window');
    // PREP without a ramrod: four seconds, then refused.
    press(captain, 1);
    s.clock.advance(4100);
    assert.equal(s.clilocs(captain).at(-1), 1149660, 'You need a ramrod.');
    me.give('ramrod', 1);
    s.scripts.use(captain, cannon);
    press(captain, 1);
    s.clock.advance(4100);
    assert.equal(stateOf(cannon)['prepared'], true, 'readied with the ramrod');
    s.clock.advance(1600);
    assert.equal(s.clilocs(captain).at(-1), 1116014, 'the magazine has no powder charge');
    assert.equal(stateOf(cannon)['charged'], false);
    // The magazine: powder, shot and fuse; a fourth kind refused, and what is no supply.
    dropOn(captain, me.give('powder charge', 5)!, cannon);
    dropOn(captain, me.give('cannonball', 3)!, cannon);
    dropOn(captain, me.give('powder charge', 2)!, cannon);
    dropOn(captain, me.give('fuse cord', 4)!, cannon);
    assert.deepEqual(magazine(cannon), [
      { kind: 'powder charge', amount: 7 },
      { kind: 'cannonball', amount: 3 },
      { kind: 'fuse cord', amount: 4 },
    ]);
    const grapes = me.give('grapeshot', 2)!;
    dropOn(captain, grapes, cannon);
    assert.equal(s.clilocs(captain).at(-1), 1080017, 'That container cannot hold more items.');
    assert.ok(grapes.isWithin(me.pack!), 'back in the pack');
    const gold = me.give('gold', 10)!;
    dropOn(captain, gold, cannon);
    assert.equal(
      s.clilocs(captain).at(-1),
      1074836,
      'The container can not hold that type of object.',
    );
    assert.ok(
      h
        .cannons()
        .tooltip(h.thing(cannon))
        .some((line) => line.cliloc === 1072241 && line.args?.startsWith('3\t3')),
      'its tooltip counts what it holds',
    );
    // PREP again: charge, load and prime, each a second and a half, on through.
    s.scripts.use(captain, cannon);
    press(captain, 1);
    s.clock.advance(1600);
    assert.equal(stateOf(cannon)['charged'], true);
    s.clock.advance(1600);
    assert.equal(stateOf(cannon)['ammo'], 'cannonball');
    s.clock.advance(1600);
    assert.equal(stateOf(cannon)['primed'], true);
    assert.deepEqual(magazine(cannon), [
      { kind: 'powder charge', amount: 6 },
      { kind: 'cannonball', amount: 2 },
      { kind: 'fuse cord', amount: 3 },
    ]);
    // FIRE wants a flame.
    s.scripts.use(captain, cannon);
    press(captain, 6);
    assert.equal(s.clilocs(captain).at(-1), 1149669, 'Need a lighted fire source.');
    const match = me.give('matches', 1)!;
    s.scripts.use(captain, s.world.items.get(match.serial)!);
    const hits = h.boats().describe(theirs.serial)['hits'] as number;
    s.scripts.use(captain, cannon);
    press(captain, 6);
    s.clock.advance(1400);
    assert.equal(stateOf(cannon)['primed'], true, 'the fuse burns a second and a half');
    s.clock.advance(200);
    assert.equal(stateOf(cannon)['prepared'], false, 'fired: to be readied again');
    s.clock.advance(600);
    assert.equal(h.boats().describe(theirs.serial)['hits'], hits - 714, 'a seventh of 5,000');
  });

  test('PREP stops when its worker leaves the ship and resumes; one worker at a time; UNLOAD puts it all back; dismantled only empty', async () => {
    const h = await engagement();
    const {
      s,
      captain,
      ours,
      deploy,
      cannonItems,
      stateOf,
      being,
      press,
      dropOn,
      magazine,
      aboard,
    } = h;
    deploy(captain, { x: 20, y: 27 }, 'carronade deed');
    const [cannon] = cannonItems(ours.serial);
    assert.equal(cannon!.data?.kind, 'carronade');
    const me = being(captain);
    me.give('ramrod', 1);
    dropOn(captain, me.give('powder charge', 2)!, cannon!);
    dropOn(captain, me.give('grapeshot', 2)!, cannon!);
    dropOn(captain, me.give('fuse cord', 2)!, cannon!);
    // A deckhand of the crew, who would work it too.
    const hand = s.person(3, 'Hand', 19, 28);
    aboard(hand, 19, 28);
    const ships = s.world.scriptData.get('boats')!;
    const kept = ships.get(`boat:${ours.serial}`) as Record<string, unknown>;
    ships.set(`boat:${ours.serial}`, {
      ...kept,
      access: {
        public: 'none',
        party: 'none',
        partyCounts: 'never',
        guild: 'none',
        list: { [String(hand.serial)]: 'crew' },
      },
    });
    s.scripts.use(captain, cannon!);
    press(captain, 1);
    s.clock.advance(4100);
    assert.equal(stateOf(cannon!)['prepared'], true);
    // While it charges the captain goes ashore: it stops.
    s.world.relocate(captain, { x: 3, y: 27, z: 0 });
    s.clock.advance(2100);
    assert.equal(stateOf(cannon!)['charged'], false);
    assert.equal(stateOf(cannon!)['paused'], 'charge');
    assert.ok(s.clilocs(hand).includes(1116052), 'the crew aboard told: the charging has paused');
    // Back aboard, PREP resumes it.
    aboard(captain, 19, 27);
    s.scripts.use(captain, cannon!);
    press(captain, 1);
    // Meanwhile the deckhand presses PREP: one at a time.
    s.scripts.use(hand, cannon!);
    press(hand, 1);
    s.clock.advance(2100 * 3);
    assert.equal(stateOf(cannon!)['ammo'], 'grapeshot', 'grapeshot, loaded as grapeshot');
    assert.equal(stateOf(cannon!)['primed'], true);
    assert.equal(stateOf(cannon!)['paused'], undefined);
    assert.deepEqual(magazine(cannon!), [
      { kind: 'powder charge', amount: 1 },
      { kind: 'grapeshot', amount: 1 },
      { kind: 'fuse cord', amount: 1 },
    ]);
    // Dismantled only empty.
    const menu = () => h.cannons().thingMenu(me, h.thing(cannon!));
    menu()
      .find((one) => one.cliloc === 1116069)!
      .run();
    assert.equal(s.clilocs(captain).at(-1), 1116321);
    // UNLOAD from the window: the fuse, the grapeshot and the charge back in the magazine.
    s.scripts.use(captain, cannon!);
    press(captain, 8);
    assert.equal(stateOf(cannon!)['charged'], false);
    assert.equal(stateOf(cannon!)['ammo'], undefined);
    assert.deepEqual(magazine(cannon!), [
      { kind: 'powder charge', amount: 2 },
      { kind: 'grapeshot', amount: 2 },
      { kind: 'fuse cord', amount: 2 },
    ]);
    menu()
      .find((one) => one.cliloc === 1116069)!
      .run();
    assert.equal(s.clilocs(captain).at(-1), 1116321, 'the magazine is not empty');
    for (const pile of s.world.items.childrenOf(cannon!.serial)) {
      lift(s.world, captain, pile.serial, pile.amount);
      drop(s.world, captain, pile.serial, 0xffff, 0xffff, 0, me.pack!.serial);
    }
    assert.deepEqual(magazine(cannon!), []);
    // Not one of the crew: the magazine is not theirs.
    const stranger = s.person(4, 'Stranger', 20, 26);
    aboard(stranger, 20, 26);
    dropOn(stranger, h.being(stranger).give('cannonball', 1)!, cannon!);
    assert.equal(s.clilocs(stranger).at(-1), 1010436);
    menu()
      .find((one) => one.cliloc === 1116069)!
      .run();
    assert.equal(s.world.items.get(cannon!.serial), undefined, 'dismantled');
    assert.ok(me.pack!.contents().some((one) => one.kind === 'carronade deed'));
  });

  test('a cannonball strikes a thing struck as a creature is with its whole harm; dry docking carries the magazine', async () => {
    const h = await engagement();
    const { s, captain, ours, theirs, rival, deploy, cannonItems, being, dropOn, magazine } = h;
    s.world.relocate(rival, { x: 40, y: 60, z: 0 });
    h.boats().staff(theirs.serial, { sink: true });
    deploy(captain, { x: 20, y: 27 });
    const [cannon] = cannonItems(ours.serial);
    // A target in the water: a damageable thing of another system's, four tiles out.
    const target = h.thing(
      s.world.items.create(18212, { kind: 'world', map: 0, x: 24, y: 27, z: -5 }),
    );
    const damageable = s.world.services.get('damageable') as unknown as {
      make(thing: Thing, options: { hits: number; owner: string }): void;
      hitsOf(thing: Thing): { hits: number } | undefined;
    };
    damageable.make(target, { hits: 70000, owner: 'nobody' });
    assert.deepEqual(
      h
        .cannons()
        .targets(cannon!.serial)
        .things.map((one) => one.serial),
      [target.serial],
    );
    h.cannons().ready(cannon!.serial);
    withLuck(0, () => {
      h.cannons().fire(cannon!.serial, being(captain));
      s.clock.advance(2200);
    });
    assert.equal(damageable.hitsOf(target)?.hits, 65000, 'the whole 5,000');
    // Stowed (as a ship is dry docked), its magazine goes with it, and stands in it again on the water.
    dropOn(captain, being(captain).give('fuse cord', 3)!, cannon!);
    const service = s.world.services.get('cannons') as unknown as {
      stow(ship: number, emptyInto?: Thing): unknown[];
      restore(ship: number, stowed: readonly unknown[]): void;
    };
    const stowed = service.stow(ours.serial);
    assert.equal(cannonItems(ours.serial).length, 0);
    service.restore(ours.serial, stowed);
    const [back] = cannonItems(ours.serial);
    assert.ok(back);
    assert.deepEqual(magazine(back), [{ kind: 'fuse cord', amount: 3 }]);
    // Docked by staff, what it held goes to the owner's bank.
    s.world.relocate(captain, { x: 10, y: 30, z: 0 });
    const said = h.boats().staff(ours.serial, { dock: true });
    assert.equal(typeof said, 'string', JSON.stringify(said));
    assert.ok(
      being(captain)
        .bankBox.contents()
        .some((one) => one.kind === 'fuse cord' && one.amount === 3),
    );
  });

  test('a blundercannon reaches twelve tiles; the API arms, stocks and readies; the status tells Endless Journey’s rules', async () => {
    const h = await engagement();
    const { s, ours } = h;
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
      await act({ serial: ours.serial, action: 'arm', size: 'massive' }),
      /Placed 5 blundercannons/,
    );
    const [blunder] = h.cannonItems(ours.serial);
    assert.equal(blunder!.data?.kind, 'blundercannon');
    assert.ok([41664, 41665, 41666, 41667].includes(blunder!.itemId));
    assert.match(await act({ serial: ours.serial, action: 'stock', ammo: 'frost' }), /stocked/);
    assert.deepEqual(
      h.magazine(blunder!).map((one) => one.kind),
      ['powder charge', 'frost cannonball', 'fuse cord'],
    );
    assert.match(
      await act({ serial: ours.serial, action: 'ready', ammo: 'grapeshot' }),
      /5 cannons/,
    );
    const world = (await api.reads['/api/world']!('boss' as never, new URLSearchParams())) as {
      ships: { serial: number; cannons: Record<string, unknown>[] }[];
      cannons: Record<string, unknown>;
    };
    const listed = world.ships.find((one) => one.serial === ours.serial)!;
    assert.ok(
      listed.cannons.every((one) => one['ready'] === true && one['kind'] === 'blundercannon'),
    );
    assert.ok(listed.cannons.every((one) => Array.isArray(one['magazine'])));
    assert.equal(world.cannons['endlessJourney'], true);
    assert.equal(world.cannons['prepSeconds'], 4);
    assert.deepEqual(
      (world.cannons['kinds'] as { kind: string }[]).map((one) => one.kind),
      ['culverin', 'carronade', 'blundercannon'],
    );
    await assert.rejects(
      act({ serial: ours.serial, action: 'arm', size: 'huge' }),
      /light, heavy or massive/,
    );
  });
});

describe('Endless Journey cannons: a High Seas world comes to it', () => {
  test('its cannons become culverins and carronades with what they held; deeds, balls, grapeshot and charges are remade, each pile keeping its amount', async () => {
    const h = await engagement('hs');
    const { s, captain, ours, cannonItems, stateOf, being } = h;
    // A light cannon on the starboard pad, charged and loaded with heavy grapeshot (as staff might); a heavy one at the bow.
    h.deploy(captain, { x: 20, y: 27 }, 'light ship cannon deed');
    h.aboard(captain, 18, 23);
    h.deploy(captain, { x: 18, y: 21 }, 'heavy ship cannon deed');
    const [light, heavy] = cannonItems(ours.serial);
    h.thing(light!).set('cannon', {
      ...stateOf(light!),
      cleaned: false,
      shots: 11,
      charged: true,
      ammo: 'light grapeshot',
      hits: 80,
    });
    const me = being(captain);
    const balls = me.give('heavy cannonball', 37)!;
    const charges = me.give('light powder charge', 12)!;
    const frost = me.give('heavy frost cannonball', 6)!;
    const deed = me.give('light ship cannon deed', 1)!;
    const bank = me.bankBox.add('light grapeshot', 250)!;
    // The world moves on.
    s.world.setEra('ej', { by: 'a test', backup: null });
    await s.scripts.load(null);
    assert.deepEqual(s.scripts.errors, []);
    const after = (thing: Thing) => s.world.items.get(thing.serial)!;
    assert.equal(after(balls).data?.kind, 'cannonball');
    assert.equal(after(balls).amount, 37, 'the whole stack, not one');
    assert.equal(after(charges).data?.kind, 'powder charge');
    assert.equal(after(charges).amount, 12);
    assert.equal(after(charges).itemId, 0xa2be, 'in its new look');
    assert.equal(after(frost).data?.kind, 'frost cannonball');
    assert.equal(after(frost).amount, 6);
    assert.equal(after(deed).data?.kind, 'culverin deed');
    assert.equal(after(bank).data?.kind, 'grapeshot');
    assert.equal(after(bank).amount, 250);
    assert.equal(after(bank).itemId, 0xa2bf);
    assert.ok(after(balls).place.kind === 'container', 'where it was');
    // The cannons where they stood, with what they held and their wear.
    const remade = h.cannonItems(ours.serial);
    assert.deepEqual(remade.map((one) => one.data?.kind).sort(), ['carronade', 'culverin']);
    const culverin = s.world.items.get(light!.serial)!;
    assert.equal(culverin.data?.kind, 'culverin');
    assert.equal(culverin.itemId, 16921, 'still pointing out to starboard');
    assert.equal(stateOf(culverin)['ammo'], 'grapeshot');
    assert.equal(stateOf(culverin)['charged'], true);
    assert.equal(stateOf(culverin)['prepared'], true);
    assert.equal(stateOf(culverin)['hits'], 80);
    assert.equal(s.world.items.get(heavy!.serial)!.data?.kind, 'carronade');
    assert.ok(s.events.some((e) => e.type === 'cannons.converted'));
    // Done once: a second start finds nothing more.
    await s.scripts.load(null);
    assert.equal(
      (s.world.services.get('cannons') as unknown as { convert(): number }).convert(),
      0,
    );
  });

  test('the smith makes culverin and carronade deeds; alchemy, tailoring and tinkering make Endless Journey’s supplies; the docks alchemists of Britain and Moonglow', async () => {
    const h = await harbour('ej', true);
    const crafting = h.s.world.services.get('crafting') as unknown as {
      recipes(trade: string): { label: string; needsWater?: boolean; since?: string }[];
    };
    const labels = (trade: string) => crafting.recipes(trade).map((one) => one.label);
    assert.ok(labels('Blacksmithy').includes('culverin deed'));
    assert.ok(labels('Blacksmithy').includes('carronade deed'));
    assert.ok(!labels('Blacksmithy').includes('light ship cannon deed'));
    assert.ok(labels('Blacksmithy').includes('cannonball'));
    assert.ok(!labels('Blacksmithy').includes('light cannonball'));
    assert.ok(labels('Tailoring').includes('powder charge'));
    assert.ok(!labels('Tinkering').includes('swab'), 'the swab removed from tinkering');
    assert.ok(!labels('Alchemy').includes('matchcord'));
    assert.equal(
      crafting.recipes('Alchemy').find((one) => one.label === 'potash')?.needsWater,
      true,
      'potash by water',
    );
    assert.ok(labels('Carpentry').includes('pirate shield'));
    const hs = await harbour('hs', true);
    const hsCrafting = hs.s.world.services.get('crafting') as unknown as typeof crafting;
    assert.ok(
      hsCrafting.recipes('Blacksmithy').some((one) => one.label === 'light ship cannon deed'),
    );
    assert.ok(!hsCrafting.recipes('Blacksmithy').some((one) => one.label === 'culverin deed'));
    assert.ok(!hsCrafting.recipes('Carpentry').some((one) => one.label === 'pirate shield'));
    // The docks alchemists: Britain's and Moonglow's from Endless Journey.
    const seaMarket = (world: typeof h.s.world) =>
      world.services.get('sea-market') as unknown as { place(): number };
    const count = (world: typeof h.s.world, x: number) =>
      [...world.spawners.values()].filter((one) => one.kind === 'docksalchemist' && one.x === x)
        .length;
    seaMarket(hs.s.world).place();
    assert.equal(count(hs.s.world, 1482), 0, 'none at Britain before');
    seaMarket(h.s.world).place();
    assert.ok(count(h.s.world, 1482) > 0 && count(h.s.world, 4406) > 0);
  });

  test('Felucca’s niter is sought with a thousand more luck', async () => {
    const h = await harbour('ej');
    const miner = h.s.person(1, 'Miner', 10, 10, { [skill('Mining')]: 0 });
    h.aboard(miner, 10, 10);
    const ship = h.launch(miner, { x: 18, y: 30 });
    h.aboard(miner, 18, 30);
    void ship;
    // Mining 0: only luck finds it, a thousand in 150,000, a third less aboard.
    const roll = (1000 / 150000) * 0.67 - 0.0001;
    assert.equal(
      withLuck(roll, () => h.cannons().found(h.being(miner), { map: 0, x: 18, y: 30 })),
      true,
    );
    const hs = await harbour('hs');
    const other = hs.s.person(1, 'Miner', 10, 10, { [skill('Mining')]: 0 });
    hs.launch(other, { x: 18, y: 30 });
    hs.aboard(other, 18, 30);
    assert.equal(
      withLuck(roll, () => hs.cannons().found(hs.being(other), { map: 0, x: 18, y: 30 })),
      false,
    );
  });
});
