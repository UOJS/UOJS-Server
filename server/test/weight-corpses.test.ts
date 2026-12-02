import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { ManualClock } from '@uojs/protocol';
import { UoClient } from '@uojs/client';
import { defaultConfig } from '../src/config.ts';
import { UoServer } from '../src/server.ts';
import { SqliteStore } from '../src/storage/sqlite-store.ts';
import { CombatSystem } from './support/engines.ts';
import { AfflictionSystem, BONES_MS, CORPSE_MS, CorpseSystem } from './support/engines.ts';
import { createLogger } from '../src/log.ts';
import { ScriptSystem } from '../src/scripting/runtime.ts';
import { withGame } from './support/game.ts';

/** Those who keep the dead: a script, asked through the engine the fight holds. */
interface Undertaker {
  create(victim: Mobile): ItemRecord;
}

/** Gives a world its corpses: the game's scripts, read as a whole server reads them, and the way the fight asks them. */
function undertakerFor(world: World, loop: GameLoop): Undertaker {
  const npcs = new NpcSystem(world, loop);
  const combat = new CombatSystem(world, loop, npcs);
  const scripts = new ScriptSystem({
    world,
    loop,
    npcs,
    combat,
    afflictions: new AfflictionSystem(world, loop, combat),
    log: createLogger('silent'),
    teleport: (mobile, to) => world.relocate(mobile, to),
  });
  withGame(scripts);
  void scripts.load(null);
  const system = new CorpseSystem(world, loop);
  return {
    create(victim) {
      const corpse = system.create(victim);
      assert.ok(corpse, 'no corpse was laid out');
      return corpse;
    },
  };
}
import { GameLoop } from '../src/world/game-loop.ts';
import type { ItemRecord } from '../src/world/item.ts';
import { Mobile, type CharacterRecord } from '../src/world/mobile.ts';
import { NpcSystem } from './support/engines.ts';
import { sendStatus } from '../src/world/status.ts';
import {
  BODY_WEIGHT,
  MAX_CONTAINER_ITEMS,
  burdenOf,
  carriedWeight,
  holdProblem,
  maxWeight,
  stepCost,
} from '../src/world/weight.ts';
import { World } from '../src/world/world.ts';
import { TEST_CITIES, TEST_MAPS, writeClientData } from './support/terrain.ts';

const GOLD = 0x0eed,
  DAGGER = 0x0f52,
  PACK = 0x0e75,
  SPELLBOOK = 0x0efa,
  CORPSE = 0x2006,
  SHROUD = 0x204e,
  ROBE = 0x1f03;
const PACK_LAYER = 21,
  ROBE_LAYER = 22,
  BANK_LAYER = 0x1d;

describe('weight, by the numbers', () => {
  const record = (extra: Partial<CharacterRecord> = {}): CharacterRecord => ({
    serial: 1,
    name: 'Porter',
    female: false,
    body: 400,
    hue: 0,
    map: 0,
    x: 5,
    y: 5,
    z: 0,
    direction: 0,
    str: 50,
    dex: 40,
    int: 10,
    ...extra,
  });
  const setup = (): { world: World; mobile: Mobile; pack: ItemRecord } => {
    const world = new World(TEST_MAPS);
    const mobile = new Mobile(record());
    world.add(mobile);
    const pack = world.items.create(PACK, { kind: 'equipped', parent: 1, layer: PACK_LAYER });
    return { world, mobile, pack };
  };
  const inside = (world: World, container: ItemRecord, itemId: number, amount = 1): ItemRecord =>
    world.items.create(itemId, { kind: 'container', parent: container.serial, x: 1, y: 1 }, amount);

  test('a character carries their body, what they wear and what is in their pack, but not their bank', () => {
    const { world, mobile, pack } = setup();
    assert.equal(carriedWeight(world, mobile), BODY_WEIGHT + 1, 'a body and an empty pack');
    inside(world, pack, DAGGER);
    // Gold is fifty to the stone, rounded up by the pile.
    inside(world, pack, GOLD, 1);
    inside(world, pack, GOLD, 51);
    const bag = inside(world, pack, PACK);
    inside(world, bag, GOLD, 1000);
    assert.equal(carriedWeight(world, mobile), BODY_WEIGHT + 1 + 1 + 1 + 2 + 1 + 20);

    const bank = world.items.create(0x0e7c, { kind: 'equipped', parent: 1, layer: BANK_LAYER });
    inside(world, bank, GOLD, 60_000);
    assert.equal(carriedWeight(world, mobile), BODY_WEIGHT + 26, 'the bank was counted');
    // What is on the cursor is being carried too.
    const held = world.items.create(GOLD, { kind: 'held', by: 1 }, 500);
    mobile.holding = { item: held, origin: { kind: 'world', map: 0, x: 5, y: 5, z: 0 } };
    assert.equal(carriedWeight(world, mobile), BODY_WEIGHT + 36);
    assert.equal(maxWeight(mobile), 40 + 175);
    assert.equal(
      maxWeight(new Mobile(record({ str: 51 }))),
      40 + 178,
      'three and a half a point, rounded down',
    );
  });

  test('a container takes 125 things and 400 stones, counting what is nested; the bank is not weighed', () => {
    const { world, pack } = setup();
    const bag = inside(world, pack, PACK);
    for (let i = 0; i < MAX_CONTAINER_ITEMS - 2; i++) inside(world, bag, DAGGER);
    const one = world.items.create(DAGGER, { kind: 'world', map: 0, x: 5, y: 5, z: 0 });
    // The pack holds the bag and its 123 daggers: 124 things. One more fits, in the bag or beside it.
    assert.equal(holdProblem(world, bag, burdenOf(world, one)), undefined);
    inside(world, bag, DAGGER);
    assert.equal(
      holdProblem(world, bag, burdenOf(world, one)),
      'That container cannot hold more items.',
      'the pack around the bag was not counted',
    );
    assert.equal(
      holdProblem(world, pack, burdenOf(world, one)),
      'That container cannot hold more items.',
    );

    const heavy = setup();
    inside(heavy.world, heavy.pack, GOLD, 19_950);
    const pile = heavy.world.items.create(GOLD, { kind: 'world', map: 0, x: 5, y: 5, z: 0 }, 100);
    assert.equal(
      holdProblem(heavy.world, heavy.pack, burdenOf(heavy.world, pile), true),
      'That container cannot hold more weight.',
    );
    assert.equal(holdProblem(heavy.world, heavy.pack, { weight: 1, items: 0 }, true), undefined);
    // A pile joining a pile is not another thing, so a full count does not stop it.
    assert.equal(holdProblem(world, pack, { weight: 1, items: 1 }, true), undefined);

    const bank = heavy.world.items.create(0x0e7c, {
      kind: 'equipped',
      parent: 1,
      layer: BANK_LAYER,
    });
    const chest = inside(heavy.world, bank, PACK);
    inside(heavy.world, chest, GOLD, 60_000);
    assert.equal(
      holdProblem(heavy.world, chest, { weight: 5000, items: 1 }),
      undefined,
      'the bank weighed what was put in it',
    );
  });

  test('walking costs a point of stamina in sixteen steps, and an overloaded character much more', () => {
    const { mobile } = setup();
    mobile.weight = 100;
    const walk = (steps: number, running = false): string | undefined => {
      for (let i = 0; i < steps; i++) {
        const cost = stepCost(mobile, running);
        mobile.stam = cost.stam;
        if (cost.refused) return cost.refused;
      }
      return undefined;
    };
    assert.equal(walk(32), undefined);
    assert.equal(mobile.stam, 38);

    // 215 is the limit and 4 over it is forgiven; at 270 they are 51 over: 5 + 51/25 = 7 a step, 14 running.
    mobile.weight = 270;
    walk(1);
    assert.equal(mobile.stam, 31);
    walk(1, true);
    assert.equal(mobile.stam, 17);
    assert.equal(
      walk(5),
      'You are too fatigued to move, because you are carrying too much weight!',
    );
    assert.equal(mobile.stam, 0);

    // Unburdened but spent: no step until some stamina comes back, and the last tenth drains as it is used.
    mobile.weight = 100;
    assert.equal(walk(1), 'You are too fatigued to move.');
    mobile.stam = 3;
    assert.equal(walk(2), undefined);
    assert.equal(mobile.stam, 1);
    assert.equal(walk(1), 'You are too fatigued to move.');

    // The dead and staff are not tired by anything.
    mobile.stam = 5;
    mobile.weight = 5000;
    mobile.accessLevel = 1;
    assert.equal(walk(50, true), undefined);
    assert.equal(mobile.stam, 5);
  });
});

describe('a player corpse in simulated time', () => {
  const setup = (): {
    clock: ManualClock;
    world: World;
    loop: GameLoop;
    corpses: Undertaker;
    mobile: Mobile;
  } => {
    const clock = new ManualClock();
    const world = new World(TEST_MAPS);
    const loop = new GameLoop(clock, 50, (error) => {
      throw error;
    });
    loop.start();
    const mobile = new Mobile({
      serial: 1,
      name: 'Vic',
      female: false,
      body: 400,
      hue: 0x83ea,
      map: 0,
      x: 5,
      y: 5,
      z: 0,
      direction: 3,
      str: 50,
      dex: 40,
      int: 10,
    });
    world.add(mobile);
    const pack = world.items.create(PACK, { kind: 'equipped', parent: 1, layer: PACK_LAYER });
    world.items.create(0x1517, { kind: 'equipped', parent: 1, layer: 5 }, 1, 0x1bb);
    world.items.create(0x203b, { kind: 'equipped', parent: 1, layer: 11 }, 1, 0x44e);
    world.items.create(GOLD, { kind: 'container', parent: pack.serial, x: 1, y: 1 }, 300);
    return { clock, world, loop, corpses: undertakerFor(world, loop), mobile };
  };

  test('everything goes to the corpse but the pack and the hair; it turns to bones and then is gone with what is left', () => {
    const { clock, world, corpses, mobile } = setup();
    const corpse = corpses.create(mobile);
    const record = world.corpses.get(corpse.serial);
    assert.ok(record);
    assert.deepEqual(
      [corpse.itemId, corpse.amount, corpse.hue, record.name, record.direction],
      [CORPSE, 400, 0x83ea, 'Vic', 3],
    );
    assert.deepEqual(
      world.items
        .childrenOf(corpse.serial)
        .map((i) => i.itemId)
        .sort(),
      [GOLD, 0x1517].sort(),
    );
    assert.deepEqual(
      world.items
        .childrenOf(1)
        .map((i) => i.itemId)
        .sort(),
      [PACK, 0x203b].sort(),
      'the ghost should keep only pack and hair',
    );
    assert.deepEqual(
      record.worn.map((w) => w.layer),
      [5],
    );
    assert.deepEqual(
      record.hair.map((h) => [h.itemId, h.hue, h.layer]),
      [[0x203b, 0x44e, 11]],
    );
    assert.equal(corpse.transient, undefined, "a player's corpse must be saved");
    assert.ok(world.changes.corpses.has(record));

    clock.advance(CORPSE_MS - 1000);
    assert.equal(corpse.itemId, CORPSE);
    clock.advance(2000);
    assert.ok(
      corpse.itemId >= 0x0eca && corpse.itemId <= 0x0ed2,
      `bones were 0x${corpse.itemId.toString(16)}`,
    );
    assert.deepEqual(
      [record.bones, corpse.hue, world.items.childrenOf(corpse.serial).length],
      [true, 0, 2],
    );
    assert.equal(world.traits(corpse.itemId).container, true, 'bones must still open');

    clock.advance(BONES_MS + 1000);
    assert.equal(world.items.get(corpse.serial), undefined);
    assert.equal(world.corpses.size, 0);
    assert.ok(world.changes.deletedCorpses.has(corpse.serial));
    assert.equal(
      [...world.items.all()].some((i) => i.itemId === GOLD),
      false,
      'what was left in the bones outlived them',
    );
  });

  test('a corpse is saved with its clothes, and its clock runs on across a restart', async () => {
    const { world, corpses, mobile } = setup();
    const corpse = corpses.create(mobile);
    const dir = await mkdtemp(join(tmpdir(), 'uojs-corpse-'));
    try {
      const store = SqliteStore.open(join(dir, 'world.db'));
      store.flush(world);
      store.close();

      const reopened = SqliteStore.open(join(dir, 'world.db'));
      const later = new World(TEST_MAPS);
      reopened.load(later);
      reopened.close();
      const record = later.corpses.get(corpse.serial);
      assert.deepEqual(
        [
          record?.name,
          record?.worn.length,
          record?.hair.length,
          later.items.childrenOf(corpse.serial).length,
        ],
        ['Vic', 1, 1, 2],
      );

      // Ten minutes have passed while the server was down: it is bones at once, with four minutes left.
      assert.ok(record);
      record.died = Date.now() - 10 * 60_000;
      const clock = new ManualClock();
      const loop = new GameLoop(clock, 50, (error) => {
        throw error;
      });
      loop.start();
      undertakerFor(later, loop);
      clock.advance(200);
      assert.equal(record.bones, true);
      clock.advance(3 * 60_000);
      assert.ok(later.items.get(corpse.serial));
      clock.advance(2 * 60_000);
      assert.equal(later.items.get(corpse.serial), undefined);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  test('a corpse deleted by other means takes its record with it, and staff die with their things on', () => {
    const { clock, world, corpses, mobile } = setup();
    const corpse = corpses.create(mobile);
    world.items.delete(corpse);
    assert.equal(world.corpses.size, 0);
    clock.advance(CORPSE_MS + BONES_MS + 5000);

    const staff = setup();
    staff.mobile.accessLevel = 2;
    const kept = staff.corpses.create(staff.mobile);
    assert.equal(staff.world.items.childrenOf(kept.serial).length, 0);
    assert.equal(staff.world.items.childrenOf(1).length, 3);
  });

  test('the resurrected stand up with ten hit points, full stamina and no mana', () => {
    const { world, loop, mobile } = setup();
    const combat = new CombatSystem(world, loop, new NpcSystem(world, loop));
    combat.kill(mobile);
    assert.deepEqual([mobile.dead, mobile.body, mobile.hits], [true, 402, 0]);
    assert.equal(world.items.equippedOn(1, ROBE_LAYER)?.itemId, SHROUD);
    assert.equal(
      world.items.equippedOn(1, ROBE_LAYER)?.transient,
      true,
      'a shroud must never be saved',
    );

    assert.equal(combat.resurrect(mobile), true);
    assert.deepEqual(
      [mobile.dead, mobile.body, mobile.hits, mobile.stam, mobile.mana],
      [false, 400, 10, 40, 0],
    );
    const robe = world.items.equippedOn(1, ROBE_LAYER);
    assert.deepEqual([robe?.itemId, robe?.hue], [ROBE, 2301]);
    assert.equal(combat.resurrect(mobile), false);
  });
});

/** The same, as players meet it: driven by the headless client on the test map. */
describe('weight and death in play', () => {
  let uoDataDir: string;
  let dataDir: string;
  let server: UoServer;
  const clients: UoClient[] = [];

  const join_ = async (account: string): Promise<UoClient> => {
    const client = new UoClient({ port: server.ctx.listenPort, timeoutMs: 20_000 });
    clients.push(client);
    await client.login(account, 'secret');
    if (client.characters[0]) await client.playCharacter(0);
    else
      await client.createCharacter({
        name: account[0]?.toUpperCase() + account.slice(1),
        cityIndex: 0,
      });
    return client;
  };
  const mobileOf = (client: UoClient): Mobile => {
    const mobile = server.ctx.world.mobiles.get(client.player?.serial ?? 0);
    assert.ok(mobile);
    return mobile;
  };
  const packOf = (client: UoClient): ItemRecord => {
    const pack = server.ctx.world.items.equippedOn(client.player?.serial ?? 0, PACK_LAYER);
    assert.ok(pack);
    return pack;
  };
  const put = (container: ItemRecord, itemId: number, amount = 1): ItemRecord =>
    server.ctx.world.items.create(
      itemId,
      { kind: 'container', parent: container.serial, x: 50, y: 70 },
      amount,
    );

  before(async () => {
    uoDataDir = await writeClientData();
    dataDir = await mkdtemp(join(tmpdir(), 'uojs-weight-'));
    server = await UoServer.create({
      ...defaultConfig,
      port: 0,
      dataDir,
      logLevel: 'silent',
      uoDataDir,
      maps: TEST_MAPS,
      startCities: TEST_CITIES,
    });
    await server.listen();
  });

  after(async () => {
    for (const client of clients) client.disconnect();
    await server.stop();
    await rm(uoDataDir, { recursive: true, force: true });
    await rm(dataDir, { recursive: true, force: true });
  });

  test('the status bar shows the weight carried and the limit, and an overloaded character tires and stops', async () => {
    const pat = await join_('pat');
    const mobile = mobileOf(pat);
    const { world } = server.ctx;
    await pat.until(() => pat.weight > 0, 'the weight on the status bar');
    assert.deepEqual(
      [pat.weight, pat.weightMax],
      [carriedWeight(world, mobile), 40 + Math.floor(3.5 * mobile.str)],
    );

    // Sixty thousand gold is twelve hundred stones.
    put(packOf(pat), GOLD, 60_000);
    sendStatus(world, mobile);
    await pat.until(
      () => pat.systemMessages.some((m) => /You are carrying too much: \d+ of \d+ stones/.test(m)),
      'the warning',
    );
    assert.equal(pat.weight, carriedWeight(world, mobile));
    const rested = mobile.stam;
    const walked = await pat.walk([2, 2, 2, 2, 2, 2]);
    assert.ok(walked < 6, `walked ${walked} steps under twelve hundred stones`);
    assert.ok(mobile.stam < rested);
    await pat.until(
      () =>
        pat.systemMessages.some((m) =>
          m.startsWith('You are too fatigued to move, because you are carrying too much weight'),
        ),
      'being told why',
    );
    assert.equal(pat.player?.stam, mobile.stam, 'the client was not told its stamina');
    assert.equal(
      pat.systemMessages.filter((m) => m.startsWith('You are too fatigued')).length,
      1,
      'the refusal was repeated for every step',
    );
    pat.disconnect();
  });

  test("a pack that is full refuses a drop, and a purchase that will not fit is put at the buyer's feet", async () => {
    const lee = await join_('lee');
    const { world } = server.ctx;
    const pack = packOf(lee);
    // A new character's book, gold, candle and dagger make four; this brings the pack to exactly 125 things.
    for (let i = 0; i < 121; i++) put(pack, SPELLBOOK);
    const contents = await lee.openContainer(lee.backpack?.serial ?? 0);
    const dagger = contents.find((i) => i.itemId === DAGGER)?.serial ?? 0;
    assert.equal(await lee.lift(dagger), true);
    assert.equal(await lee.dropOnGround(10, 11, 0), true);
    put(pack, SPELLBOOK);
    assert.equal(await lee.lift(dagger), true);
    assert.equal(await lee.dropOnto(lee.player?.serial ?? 0), false);
    assert.ok(lee.systemMessages.includes('That container cannot hold more items.'));
    assert.equal(
      world.items.get(dagger)?.place.kind,
      'world',
      'a refused item should go back where it came from',
    );

    // One book fewer: the next two bought are one for the pack and one for the ground.
    const spare = world.items.childrenOf(pack.serial).find((i) => i.itemId === SPELLBOOK);
    assert.ok(spare);
    world.items.delete(spare);
    server.ctx.npcs.spawn('mage', { map: 0, x: 11, y: 10, z: 0 }, 0);
    const wares = await lee.browse();
    await lee.buy([{ serial: wares.find((w) => w.itemId === SPELLBOOK)?.serial ?? 0, amount: 2 }]);
    assert.equal(world.items.childrenOf(pack.serial).length, 125);
    assert.equal(world.items.at(0, 10, 10).filter((i) => i.itemId === SPELLBOOK).length, 1);
    assert.ok(
      lee.systemMessages.includes('Your backpack cannot hold it all. The rest is at your feet.'),
    );
    lee.disconnect();
  });

  test('a player dies into a dressed corpse that others can loot, and comes back to take what is left', async () => {
    const vic = await join_('vic');
    const wit = await join_('wit');
    const { world, combat } = server.ctx;
    const victim = mobileOf(vic);
    const serial = victim.serial;
    // What they wear: not the pack, hair, beard, or the bank box, which never goes to a corpse.
    const worn = world.items
      .childrenOf(serial)
      .filter(
        (i) =>
          i.place.kind === 'equipped' && ![PACK_LAYER, 11, 16, BANK_LAYER].includes(i.place.layer),
      );
    assert.ok(worn.length >= 3, 'a new character should be wearing clothes');
    // Things of their own, not the newbied ones they started with, which would stay with them (corpses.ts).
    for (const item of [...worn, ...world.items.childrenOf(packOf(vic).serial)])
      world.items.setData(item, {
        ...item.data,
        props: { ...item.data?.props, blessed: undefined },
      });
    await wit.until(() => wit.mobiles.has(serial), 'the victim to be seen');

    combat.kill(victim);
    await vic.until(
      () => vic.dead && vic.player?.body === 402 + (victim.female ? 1 : 0),
      'the death',
    );
    await wit.until(() => wit.groundItems().some((i) => i.itemId === CORPSE), 'the corpse');
    const corpse = wit.groundItems().find((i) => i.itemId === CORPSE);
    assert.ok(corpse);
    assert.equal(corpse.amount, victim.record.body, 'the corpse should show the living body');

    // Dressed: the onlooker is told what the body wears, and what each piece looks like.
    await wit.until(() => wit.corpseWear.has(corpse.serial), 'the clothes on the corpse');
    const dressed = wit.corpseWear.get(corpse.serial) ?? [];
    for (const item of worn) {
      assert.ok(
        dressed.some((d) => d.serial === item.serial && item.place.kind === 'container'),
        `item 0x${item.itemId.toString(16)} is not drawn on the corpse`,
      );
      assert.equal(wit.items.get(item.serial)?.itemId, item.itemId);
    }
    assert.equal(await wit.look(corpse.serial), 'the remains of Vic');

    // The ghost has a shroud and an empty pack, and can touch nothing.
    await vic.until(() => vic.equipment(serial).some((i) => i.itemId === SHROUD), 'the shroud');
    assert.equal(world.items.childrenOf(packOf(vic).serial).length, 0);
    assert.equal(vic.gold, 0);
    const gold = world.items.childrenOf(corpse.serial).find((i) => i.itemId === GOLD);
    assert.ok(gold);
    assert.equal(await vic.lift(gold.serial, 10), false, 'a ghost lifted gold');

    // Anyone in reach may open it and take from it; the body itself stays put.
    const contents = await wit.openContainer(corpse.serial);
    assert.ok(contents.some((i) => i.serial === gold.serial));
    assert.equal(await wit.lift(gold.serial, 400), true);
    assert.equal(await wit.dropOnto(wit.player?.serial ?? 0), true);
    await wit.until(() => wit.gold === 1400, 'the looted gold on the status bar');
    assert.equal(await wit.lift(corpse.serial), false, 'a corpse was picked up');
    const shirt = worn[0];
    assert.ok(shirt);
    assert.equal(await wit.lift(shirt.serial), true);
    assert.equal(await wit.dropOnto(wit.player?.serial ?? 0), true);

    // Back to life: ten hit points, a grey robe, and their things still in the corpse to be fetched.
    assert.equal(combat.resurrect(victim), true);
    await vic.until(() => !vic.dead && vic.player?.body === victim.record.body, 'the resurrection');
    assert.equal(victim.hits, 10);
    await vic.until(
      () => vic.equipment(serial).some((i) => i.itemId === ROBE && i.hue === 2301),
      'the robe',
    );
    assert.equal(
      vic.equipment(serial).some((i) => i.itemId === SHROUD),
      false,
    );
    const left = await vic.openContainer(corpse.serial);
    const dagger = left.find((i) => i.itemId === DAGGER)?.serial ?? 0;
    assert.equal(await vic.lift(dagger), true);
    assert.equal(await vic.dropOnto(serial), true);
    // The looter took 400 of the 1000; the rest is a pile of its own.
    const rest = left.find((i) => i.itemId === GOLD);
    assert.equal(rest?.amount, 600);
    assert.equal(await vic.lift(rest?.serial ?? 0, 600), true);
    assert.equal(await vic.dropOnto(serial), true);
    await vic.until(() => vic.gold === 600, 'what was left of the gold');

    // The panel's view of it.
    const listed = (
      server.actions.reads['/api/world']?.('test', new URLSearchParams()) as {
        corpses: { name: string; bones: boolean; items: number }[];
      }
    ).corpses;
    assert.deepEqual(
      listed.map((c) => [c.name, c.bones]),
      [['Vic', false]],
    );
    vic.disconnect();
    wit.disconnect();
  });

  test('someone who logs in dead is still a ghost in a shroud, and their corpse is where they left it', async () => {
    const { world, combat } = server.ctx;
    let dee = await join_('dee');
    const serial = dee.player?.serial ?? 0;
    combat.kill(mobileOf(dee));
    await dee.until(() => dee.dead, 'the death');
    dee.disconnect();
    await dee.untilClosed();
    assert.equal(
      world.items.childrenOf(serial).some((i) => i.itemId === SHROUD),
      true,
    );

    dee = await join_('dee');
    await dee.until(
      () => dee.equipment(serial).some((i) => i.itemId === SHROUD),
      'the shroud after logging in',
    );
    assert.equal(dee.player?.body === 402 || dee.player?.body === 403, true);
    assert.ok(
      dee
        .groundItems()
        .some((i) => i.itemId === CORPSE && world.corpses.get(i.serial)?.name === 'Dee'),
    );
    assert.equal(
      world.items.childrenOf(serial).filter((i) => i.itemId === SHROUD).length,
      1,
      'a second shroud was put on',
    );
    dee.disconnect();
  });
});
