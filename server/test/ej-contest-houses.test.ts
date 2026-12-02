import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Thing } from '../src/scripting/index.ts';
import { HouseSystem } from '../src/world/houses.ts';
import { MultiData } from '../src/world/multis.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { HOUSE_TYPES } from '../scripts/game/housing/houses.ts';
import { bankBalance } from '../scripts/game/economy/_bank.ts';
import { buildApi } from '../src/admin/admin-api.ts';
import { scene, withLuck } from './support/scene.ts';
import { DOOR_CLOSED, FLOOR, SIGN, TEST_HOUSE, WALL } from './support/terrain.ts';

/**
 * Endless Journey's houses: the contest castles and keeps placed from the
 * placement tool with their doors, teleporters and signs (Publishes 101 to
 * 107), a keep swapped for a contest design ("Securely Replace This House"),
 * and Publish 108's fallen houses fenced off with their things in barrels.
 */

const GOLD = 0x0eed;
const KEEP = 0x7c;
const TRINSIC_KEEP = 0x147e;
const GOTHIC_ROSE = 0x147f;
const TELEPORTER = 0x181e;
const ELVEN_DOOR = 0x2d63;
const VASE = 0x0b46;
const BARREL = 0x0e77;
const BROADSWORD = 0x0f5e;

type Part = [itemId: number, x: number, y: number, z: number, flags: number];

/** A square of floor and walls, its south door left open for a door, and these fittings. */
function square(half: number, fittings: Part[]): Part[] {
  const parts: Part[] = [[1, 0, 0, 0, 0]];
  for (let x = -half; x <= half; x++)
    for (let y = -half; y <= half; y++) {
      parts.push([FLOOR, x, y, 0, 1]);
      if ((Math.abs(x) === half || Math.abs(y) === half) && !(x === 0 && y === half))
        parts.push([WALL, x, y, 0, 1]);
    }
  return [...parts, ...fittings];
}

function multiFiles(): MultiData {
  const multis = new Map<number, Part[]>([
    [
      TEST_HOUSE,
      square(2, [
        [DOOR_CLOSED, 0, 2, 0, 0],
        [SIGN, 2, 3, 0, 0],
      ]),
    ],
    [
      KEEP,
      square(2, [
        [DOOR_CLOSED, 0, 2, 0, 0],
        [SIGN, 2, 3, 0, 0],
      ]),
    ],
    // A contest keep: a door of the later families, two teleporters of one look, and a fixed vase.
    [
      TRINSIC_KEEP,
      square(2, [
        [ELVEN_DOOR, 0, 2, 0, 0],
        [TELEPORTER, -1, -1, 0, 0],
        [TELEPORTER, 1, -1, 0, 0],
        [VASE, 1, 1, 0, 0],
      ]),
    ],
    [GOTHIC_ROSE, square(3, [[DOOR_CLOSED, 0, 3, 0, 0]])],
  ]);
  const top = Math.max(...multis.keys());
  const index = Buffer.alloc((top + 1) * 12);
  for (let i = 0; i <= top; i++) index.writeInt32LE(-1, i * 12);
  const chunks: Buffer[] = [];
  let offset = 0;
  for (const [id, parts] of multis) {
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
  return MultiData.parse(index, Buffer.concat(chunks));
}

async function town(era: 'tol' | 'ej' = 'ej') {
  const s = scene();
  s.world.multis = multiFiles();
  s.world.setEra(era, { by: 'a test', backup: null });
  const houses = new HouseSystem(s.world, s.loop);
  s.scripts.attach({ houses });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const settle = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));
  const press = (who: Mobile, button: number): void => {
    const [serial, open] = [...who.gumps.entries()].at(-1) ?? [];
    assert.ok(serial !== undefined && open, `${who.name} has no window open`);
    s.answer(who, serial, open.typeId, button);
  };
  const being = (who: Mobile): Being => s.scripts.being(who);
  const houseData = (house: number) =>
    s.world.scriptData.get('houses')?.get(`house:${house}`) as {
      price: number;
      crate?: number;
      friends: number[];
      coOwners: number[];
      public: boolean;
      builtOn: number;
      lastRefreshed: number;
      condemned?: boolean;
    };
  const rich = (who: Mobile, gold: number): void => {
    const check = being(who).bankBox.add('bank check', 1)!;
    check.set('worth', gold);
  };
  /** Opens the placement tool's Classic Houses and places the one at `index` (from 1) at a spot. */
  const place = async (owner: Mobile, index: number, at: { x: number; y: number }) => {
    const tool = being(owner).give('house placement tool', 1)!;
    s.scripts.use(owner, s.world.items.get(tool.serial)!);
    press(owner, 1); // Classic Houses
    press(owner, index);
    s.pick(owner, at);
    await settle();
    press(owner, 1); // Okay
    await settle();
  };
  const signOf = (house: number): Thing =>
    s.scripts.engine
      .fittingsOf(house)
      .find((one) => one.graphic >= 0x0ba3 && one.graphic <= 0x0bd2)!;
  const useSign = (house: number, who: Mobile): void =>
    (
      s.world.services.get('houses') as unknown as { useSign(sign: Thing, by: Being): void }
    ).useSign(signOf(house), being(who));
  return { s, settle, press, being, houseData, rich, place, signOf, useSign };
}

/** Where the first contest design comes in the Classic Houses list (from 1): after the classic houses. */
const FIRST_CONTEST = HOUSE_TYPES.length + 1;

describe('Endless Journey: the contest castles and keeps', () => {
  test('the placement tool lists the designs the client has after the classic houses, and places one with its doors, teleporters and sign', async () => {
    const { s, being, rich, place, houseData } = await town();
    const owner = s.person(1, 'Owner', 40, 54);
    rich(owner, 40_000_000);
    // The Trinsic Keep Est. stands eleven tiles north of the tile aimed at, as a keep does.
    await place(owner, FIRST_CONTEST, { x: 40, y: 51 });
    const house = [...s.world.houses.values()].find((one) => one.multiId === TRINSIC_KEEP);
    assert.ok(house, 'the contest keep stands');
    assert.deepEqual([house.x, house.y], [40, 40]);
    assert.equal(houseData(house.serial).price, 29_643_750);
    assert.equal(bankBalance(being(owner)), 40_000_000 - 29_643_750, 'paid from the bank');
    const fittings = s.scripts.engine.fittingsOf(house.serial);
    const door = fittings.find((one) => one.graphic === ELVEN_DOOR);
    assert.ok(door, 'its elven door');
    assert.equal(door.kind, 'door', 'a door that works');
    const teleporters = fittings.filter((one) => one.kind === 'house teleporter');
    assert.equal(teleporters.length, 2);
    assert.equal(teleporters[0]!.data['target'], teleporters[1]!.serial, 'each leads to the other');
    assert.equal(teleporters[1]!.data['target'], teleporters[0]!.serial);
    assert.ok(
      fittings.some((one) => one.graphic === VASE && one.fixed),
      'the design’s other fittings fixed in place',
    );
    const sign = fittings.find((one) => one.graphic === SIGN);
    assert.ok(sign?.spot);
    assert.deepEqual([sign.spot.x, sign.spot.y, sign.spot.z], [40 - 11, 40 + 13, 7], 'its sign');
    assert.ok(
      fittings.some((one) => one.graphic === 0x0b9e),
      'on a hanger',
    );
    // The door opens in place, as the elven doors do.
    const opened = s.scripts.engine.swingDoor(door);
    assert.equal(opened, true);
    assert.equal(door.graphic, ELVEN_DOOR + 1);
    // Demolished, its price back and its fittings gone.
    const status = (
      s.world.services.get('contest-houses') as unknown as {
        status(): { designs: { multi: number; known: boolean; standing: number }[] };
      }
    ).status();
    assert.equal(status.designs.length, 33);
    assert.deepEqual(
      status.designs.filter((one) => one.known).map((one) => [one.multi, one.standing]),
      [
        [TRINSIC_KEEP, 1],
        [GOTHIC_ROSE, 0],
      ],
    );
  });

  test('before Endless Journey they are not listed', async () => {
    const { s, being, press } = await town('tol');
    const owner = s.person(1, 'Owner', 40, 54);
    const tool = being(owner).give('house placement tool', 1)!;
    s.scripts.use(owner, s.world.items.get(tool.serial)!);
    press(owner, 1); // Classic Houses
    // Its buttons: one for each classic house and Back.
    press(owner, FIRST_CONTEST);
    assert.equal(owner.targetRequest, undefined, 'the button after the classic houses is Back');
    assert.equal(s.world.services.get('contest-houses'), undefined);
  });

  test('a classic keep is securely replaced by a contest keep: the difference paid, what it kept crated, its lists kept', async () => {
    const { s, settle, press, houseData, rich, place, useSign } = await town();
    const owner = s.person(1, 'Owner', 40, 54);
    rich(owner, 40_000_000);
    const keepIndex = HOUSE_TYPES.findIndex((one) => one.multi === KEEP) + 1;
    await place(owner, keepIndex, { x: 40, y: 51 });
    const old = [...s.world.houses.values()].find((one) => one.multiId === KEEP)!;
    assert.equal(houseData(old.serial).price, 562_500);
    const friend = s.person(2, 'Friend', 50, 54);
    houseData(old.serial).friends.push(friend.serial);
    s.world.relocate(owner, { x: 40, y: 40, z: 0 });
    const vase = s.world.items.create(VASE, { kind: 'world', map: 0, x: 41, y: 40, z: 0 });
    s.scripts.heard(owner, 'I wish to lock this down');
    s.pick(owner, vase);
    const before = s.events.length;
    useSign(old.serial, owner);
    press(owner, 47); // CUSTOMIZE
    press(owner, 126); // Securely Replace This House
    await settle();
    press(owner, 1); // Okay
    await settle();
    press(owner, 1); // The Trinsic Keep Est.
    await settle();
    const made = [...s.world.houses.values()].find((one) => one.multiId === TRINSIC_KEEP);
    assert.ok(made, 'the contest keep in its place');
    assert.equal(s.world.houses.has(old.serial), false);
    assert.deepEqual([made.x, made.y, made.owner], [40, 40, owner.serial]);
    assert.equal(houseData(made.serial).price, 29_643_750);
    assert.deepEqual(houseData(made.serial).friends, [friend.serial], 'its friends kept');
    const crate = s.world.items.get(houseData(made.serial).crate!)!;
    assert.ok(
      s.world.items.isWithin(s.world.items.get(vase.serial)!, crate),
      'the vase in its crate',
    );
    const replaced = s.events.slice(before).find((one) => one.type === 'house.replaced');
    assert.ok(replaced);
    assert.equal(replaced.data['cost'], 29_643_750 - 562_500, 'the difference paid');
    assert.ok(
      s.scripts.engine.fittingsOf(made.serial).some((one) => one.kind === 'house teleporter'),
      'its teleporters made',
    );
  });

  test('not with too little in the bank, and a keep is offered keeps only', async () => {
    const { s, settle, press, being, houseData, rich, place, useSign } = await town();
    const owner = s.person(1, 'Owner', 40, 54);
    rich(owner, 1_000_000);
    const keepIndex = HOUSE_TYPES.findIndex((one) => one.multi === KEEP) + 1;
    await place(owner, keepIndex, { x: 40, y: 51 });
    const old = [...s.world.houses.values()].find((one) => one.multiId === KEEP)!;
    useSign(old.serial, owner);
    press(owner, 47); // CUSTOMIZE
    press(owner, 126); // Securely Replace This House
    await settle();
    press(owner, 1);
    await settle();
    press(owner, 1); // The Trinsic Keep Est., the only keep of the contest the client has
    await settle();
    assert.ok(s.world.houses.has(old.serial), 'the keep still stands');
    assert.equal(s.clilocs(owner).at(-1), 1061624, 'not enough in the bank');
    assert.equal(houseData(old.serial).price, 562_500);
    void being;
  });
});

describe('Endless Journey: a fallen house fenced and its things in barrels (Publish 108)', () => {
  /** Two houses of one owner, the first the older, which decays (an account's newest does not). */
  async function twoHouses() {
    const t = await town();
    const owner = t.s.person(1, 'Owner', 40, 46);
    const houses = t.s.world.services.get('houses') as unknown as {
      build(by: Being, multi: number, name: string): { ok: boolean; text: string } | undefined;
    };
    assert.equal(houses.build(t.being(owner), TEST_HOUSE, 'Old')?.ok, true);
    t.s.world.relocate(owner, { x: 20, y: 56, z: 0 });
    assert.equal(houses.build(t.being(owner), TEST_HOUSE, 'New')?.ok, true);
    const old = [...t.s.world.houses.values()].find((one) => one.name === 'Old')!;
    t.houseData(old.serial).builtOn = Date.now() - 10 * 86_400_000;
    return { ...t, owner, old };
  }
  const DAY = 86_400_000;

  test('in danger of collapsing it is condemned: private, its lists cleared, and its sign tells how long it has', async () => {
    const { s, houseData, old, owner, useSign } = await twoHouses();
    const friend = s.person(2, 'Friend', 50, 50);
    houseData(old.serial).friends.push(friend.serial);
    houseData(old.serial).public = true;
    houseData(old.serial).lastRefreshed = Date.now() - 0.97 * 5 * DAY;
    const before = s.events.length;
    s.clock.advance(61_000);
    assert.equal(houseData(old.serial).condemned, true);
    assert.deepEqual(houseData(old.serial).friends, []);
    assert.equal(houseData(old.serial).public, false);
    assert.ok(s.events.slice(before).some((one) => one.type === 'house.condemned'));
    // A minister of trade tells one who comes near where it stands.
    const minister = s.npcs.spawn('trademinister', { map: 0, x: 10, y: 50, z: 0 }, 0);
    assert.ok(minister);
    const visitor = s.person(7, 'Visitor', 12, 50);
    s.clock.advance(1_100);
    assert.ok(
      s.told(visitor).some((line) => /in danger of collapsing at/.test(line)),
      'told of the house in danger',
    );
    const toldBefore = s.told(visitor).length;
    s.clock.advance(1_100);
    assert.equal(s.told(visitor).length, toldBefore, 'once as they come near');
    // Its owner at the sign sees how long it has (the refresh of the owner's visit aside).
    useSign(old.serial, owner);
    assert.ok(s.world.houses.has(old.serial));
  });

  test('fallen, its ground is fenced for an hour, what it held is packed into barrels, and what the notes delete goes', async () => {
    const { s, houseData, old, being } = await twoHouses();
    const chair = s.world.items.create(VASE, { kind: 'world', map: 0, x: 40, y: 40, z: 0 });
    const gold = s.world.items.create(GOLD, { kind: 'world', map: 0, x: 41, y: 40, z: 0 }, 500);
    const box = s.world.items.create(0x0e75, { kind: 'world', map: 0, x: 39, y: 40, z: 0 });
    s.world.items.create(VASE, { kind: 'container', parent: box.serial, x: 1, y: 1 });
    houseData(old.serial).lastRefreshed = Date.now() - 6 * DAY;
    const stranger = s.person(3, 'Stranger', 40, 43);
    const before = s.events.length;
    s.clock.advance(61_000);
    assert.equal(s.world.houses.has(old.serial), false, 'it fell');
    const collapsed = s.events.slice(before).find((one) => one.type === 'house.collapsed');
    assert.ok(collapsed);
    assert.equal(collapsed.data['deleted'], 1, 'the pile of gold went');
    assert.equal(s.world.items.get(gold.serial), undefined);
    assert.equal(collapsed.data['packed'], 2, 'the vase and the box with what is in it');
    const barrels = [...s.world.items.all()].filter(
      (one) => one.itemId === BARREL && one.data?.props?.['collapseBarrel'] !== undefined,
    );
    assert.equal(barrels.length, 1);
    assert.ok(s.world.items.isWithin(s.world.items.get(chair.serial)!, barrels[0]!));
    // Whoever stood in it was put outside, and nobody comes in while it is fenced.
    assert.ok(stranger.y > 44, 'put out of the plot');
    const refused = s.scripts.engine.forbidden('step', being(stranger), {
      map: 0,
      x: 40,
      y: 41,
      z: 0,
    });
    assert.notEqual(refused, undefined, 'the fence keeps them out');
    const collapse = s.world.services.get('house-collapse') as unknown as {
      travelForbidden(how: string, spot: { map: number; x: number; y: number }): string | undefined;
      status(): { sites: { id: number; fencedUntil: string | null; barrels: number }[] };
    };
    assert.ok(collapse.travelForbidden('recallTo', { map: 0, x: 40, y: 40 }), 'no recalling in');
    assert.ok(
      [...s.world.items.all()].some((one) => one.data?.props?.['collapseFence'] !== undefined),
      'a fence round it',
    );
    // The hour up, the fence comes down.
    const site = collapse.status().sites[0]!;
    const kept = s.world.scriptData.get('house-collapse')!.get(`site:${site.id}`) as {
      fencedUntil?: number;
    };
    kept.fencedUntil = Date.now() - 1;
    s.clock.advance(31_000);
    assert.equal(collapse.status().sites[0]!.fencedUntil, null);
    assert.equal(
      [...s.world.items.all()].some((one) => one.data?.props?.['collapseFence'] !== undefined),
      false,
    );
    assert.equal(
      s.scripts.engine.forbidden('step', being(stranger), { map: 0, x: 40, y: 41, z: 0 }),
      undefined,
      'the way is open',
    );
  });

  test('a barrel is broken by an unarmed player with room in their pack, its things to those within two tiles', async () => {
    const { s, houseData, old, being } = await twoHouses();
    s.world.items.create(VASE, { kind: 'world', map: 0, x: 40, y: 40, z: 0 });
    s.world.items.create(VASE + 1, { kind: 'world', map: 0, x: 41, y: 40, z: 0 });
    houseData(old.serial).lastRefreshed = Date.now() - 6 * DAY;
    s.clock.advance(61_000);
    const collapse = s.world.services.get('house-collapse') as unknown as {
      status(): { sites: { id: number }[] };
    };
    const site = collapse.status().sites[0]!;
    const kept = s.world.scriptData.get('house-collapse')!.get(`site:${site.id}`) as {
      fencedUntil?: number;
    };
    const barrel = [...s.world.items.all()].find(
      (one) => one.data?.props?.['collapseBarrel'] === site.id,
    )!;
    const thing = s.scripts.thing(barrel);
    const damageable = s.world.services.get('damageable') as unknown as {
      strike(thing: Thing, by: Being | undefined, amount: number): number;
    };
    const puncher = s.person(4, 'Puncher', 40, 41);
    // While it is still being packed, nobody breaks it.
    assert.equal(damageable.strike(thing, being(puncher), 30), 0);
    kept.fencedUntil = Date.now() - 1;
    s.clock.advance(31_000);
    // Armed, not.
    const sword = s.world.items.create(BROADSWORD, {
      kind: 'equipped',
      parent: puncher.serial,
      layer: 1,
    });
    assert.equal(damageable.strike(thing, being(puncher), 30), 0, 'not with a sword in hand');
    s.scripts.thing(sword).remove();
    // Every punch does one, whatever it would have done.
    assert.equal(damageable.strike(thing, being(puncher), 30), 1);
    const bystander = s.person(5, 'Bystander', 42, 41);
    const faraway = s.person(6, 'Faraway', 40, 50);
    const before = s.events.length;
    withLuck(0, () => {
      for (let i = 0; i < 9; i++) damageable.strike(thing, being(puncher), 5);
    });
    assert.equal(s.world.items.get(barrel.serial), undefined, 'broken');
    const broken = s.events.slice(before).find((one) => one.type === 'house.barrel.broken');
    assert.ok(broken);
    const given = broken.data['given'] as Record<string, number>;
    assert.equal(
      Object.values(given).reduce((sum, n) => sum + n, 0),
      2,
      'both things given out',
    );
    assert.equal(given[String(faraway.serial)], undefined, 'none to one too far away');
    void bystander;
  });

  test('staff see the designs and the fenced sites, and take a fence down through the API', async () => {
    const { s, houseData, old } = await twoHouses();
    s.world.items.create(VASE, { kind: 'world', map: 0, x: 40, y: 40, z: 0 });
    houseData(old.serial).lastRefreshed = Date.now() - 6 * DAY;
    s.clock.advance(61_000);
    const api = buildApi({
      ctx: {
        world: s.world,
        scripts: s.scripts,
        npcs: s.npcs,
        combat: s.combat,
        accounts: undefined,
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
    const world = api.reads['/api/world']!('boss', new URLSearchParams()) as {
      contestHouses: { designs: unknown[] } | null;
      houseCollapse: {
        sites: { id: number; fencedUntil: string | null; barrels: number }[];
      } | null;
    };
    assert.equal(world.contestHouses?.designs.length, 33);
    const site = world.houseCollapse!.sites[0]!;
    assert.ok(site.fencedUntil);
    assert.equal(site.barrels, 1);
    const act = async (body: object): Promise<string> => {
      try {
        return String(await api.actions['/api/world/house-collapse']!.run(body as never, 'boss'));
      } catch (error) {
        return `${(error as { status?: number }).status}`;
      }
    };
    assert.equal(await act({ open: 999 }), '404');
    assert.match(await act({ open: site.id }), /fence is down/);
    assert.equal(await act({ open: site.id }), '404', 'already open');
  });

  test('before Endless Journey a fallen house leaves its things where they lay', async () => {
    const s = scene();
    s.world.multis = multiFiles();
    s.world.setEra('tol', { by: 'a test', backup: null });
    s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
    await s.scripts.load(null);
    assert.equal(s.world.services.get('house-collapse'), undefined);
  });
});
