import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Thing } from '../src/scripting/index.ts';
import { buildApi } from '../src/admin/admin-api.ts';
import { HouseSystem } from '../src/world/houses.ts';
import { answerGump, answerPrompt } from '../src/world/interaction.ts';
import { drop, lift } from '../src/world/inventory.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { MultiData } from '../src/world/multis.ts';
import type { EraKey } from '../src/world/eras.ts';
import { REWARDS, pointsOf } from '../scripts/game/features/cleanup-britannia/_data.ts';
import { ITEM_SET } from '../scripts/game/items/_item-sets.ts';
import type { CleanupBritannia } from '../scripts/game/features/cleanup-britannia/index.ts';
import { scene, withLuck } from './support/scene.ts';
import { buildMultiFiles, testTerrain } from './support/terrain.ts';
import { recordWindows } from './support/window-goldens.ts';

recordWindows('hs-cleanup');

/**
 * High Seas' Clean Up Britannia (Publish 72, 78, 83 and 86): what things are
 * worth, the trash barrels, the officers and their rewards, the ledger, and
 * the rewards' own ways.
 */

const GOLD = 0x0eed,
  INGOT = 0x1bf2,
  ARROW = 0x0f3f,
  BAG = 0x0e76;
const REWARD_WINDOW = 0x5000 + 0x6c21,
  CONFIRM_WINDOW = 0x5000 + 0x6c22;

async function world(era: EraKey = 'hs') {
  const s = scene();
  const terrain = testTerrain();
  s.world.tileData = terrain.data;
  s.world.map(0).tiles = terrain.tiles;
  const { index, data } = buildMultiFiles();
  s.world.multis = MultiData.parse(index, data);
  s.world.content = {
    ...s.world.content,
    regions: [
      ...(s.world.content.regions ?? []),
      { name: 'Britain', map: 0, kind: 'town', guarded: true, rects: [[0, 0, 20, 20]] },
    ],
    spawns: [
      {
        id: 'britain bank',
        name: 'britain bank',
        map: 0,
        x: 8,
        y: 8,
        z: 0,
        range: 1,
        max: 1,
        minDelay: 60,
        maxDelay: 60,
        entries: [{ kind: 'banker', max: 1 }],
      },
    ],
  } as typeof s.world.content;
  s.world.setEra(era, { by: 'a test', backup: null });
  s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const traits = s.world.traits.bind(s.world);
  s.world.traits = (graphic: number) =>
    graphic === GOLD || graphic === INGOT || graphic === ARROW
      ? { layer: 0, container: false, stackable: true }
      : graphic === BAG || graphic === 0x0e77
        ? { layer: 0, container: true, stackable: false }
        : traits(graphic);
  s.clock.advance(1500);
  const cleanup = (): CleanupBritannia =>
    s.world.services.get('cleanup-britannia') as unknown as CleanupBritannia;
  const being = (m: Mobile): Being => s.scripts.being(m);
  const thing = (record: ItemRecord): Thing => s.scripts.thing(record);
  /** Runs the clock as if so many milliseconds had passed, the wall clock with it. */
  const later = (ms: number): void => {
    const real = Date.now;
    const then = real() + ms;
    Date.now = () => then;
    try {
      s.clock.advance(6_000);
    } finally {
      Date.now = real;
    }
  };
  /** Drags something from the pack into a container. */
  const put = (m: Mobile, item: ItemRecord | Thing, into: Thing): void => {
    assert.equal(lift(s.world, m, item.serial, item.amount), undefined);
    drop(s.world, m, item.serial, 0, 0, 0, into.serial);
  };
  const press = (m: Mobile, kind: number, button: number, switches: number[] = []): void => {
    const found = [...m.gumps.entries()].filter(([, open]) => open.typeId === kind).at(-1);
    assert.ok(found, `${m.name} has no such window open`);
    answerGump(m, found[0], found[1].typeId, { button, switches, text: new Map() });
  };
  const type = (m: Mobile, text: string): void => {
    const asked = m.promptRequest;
    assert.ok(asked, `${m.name} has not been asked to type anything`);
    answerPrompt(m, m.serial, asked.id, true, text);
  };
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
  const act = async (path: string, body: object): Promise<string> => {
    const said = await api.actions[path]!.run(body as never, 'boss');
    return typeof said === 'string' ? said : String((said as { message: string }).message);
  };
  return { s, cleanup, being, thing, later, put, press, type, api, act };
}

describe('Clean Up Britannia: what things are worth', () => {
  test('gold, plain resources, scrolls, maps, artifacts, refinements, set pieces and wrecks, by the tables of Publishes 72 and 83', async () => {
    const { s, cleanup, thing } = await world();
    const m = s.person(1, 'Ann', 10, 10);
    const worth = (graphic: number, amount = 1, data: Record<string, unknown> = {}): number => {
      const one = thing(s.give(m, graphic, amount));
      for (const [key, value] of Object.entries(data)) one.set(key, value);
      return cleanup().appraise(one);
    };
    assert.equal(worth(GOLD, 1000), 10, 'a hundredth of a point a coin');
    assert.equal(worth(INGOT, 100), 10, 'iron ingots a tenth');
    assert.equal(worth(ARROW, 100), 5, 'arrows a twentieth');
    const being = s.scripts.being(m);
    const made = (kind: string, data: Record<string, unknown> = {}): number => {
      const one = being.give(kind, 1)!;
      for (const [key, value] of Object.entries(data)) one.set(key, value);
      return cleanup().appraise(one);
    };
    assert.equal(made('power scroll', { value: 120 }), 2500);
    assert.equal(made('power scroll', { value: 105 }), 50);
    assert.equal(made('scroll of transcendence', { value: 3 }), 60, 'twenty a point');
    assert.equal(made('treasure map', { level: 3 }), 250);
    assert.equal(made('treasure map', { level: 0 }), 25, 'the youngest');
    assert.equal(made('sos', { level: 4 }), 2500, 'an ancient one');
    assert.equal(made('message in a bottle'), 100);
    assert.equal(made('valorite runic hammer', { uses: 10 }), 80000);
    assert.equal(made('barbed runic sewing kit', { uses: 3 }), 1200);
    assert.equal(made('hunter arms'), 1000, "Publish 83: Mondain's Legacy's armour sets 1,000");
    assert.equal(made('refinement component', { refinement: { level: 2 } }), 150, '50 a level');
    assert.equal(made('talisman'), 10);
    assert.equal(made('bank check', { worth: 5000 }), 50, 'a check as its gold');
    // An artifact by its words: a Doom major 5,500, Stygian Abyss's 5,000.
    assert.equal(worth(0x13b2, 1, { cliloc: 1061090, artifact: true }), 5500);
    assert.equal(worth(0x0f52, 1, { cliloc: 1113520, artifact: true }), 5000);
    // A wreck's find is worth a hundred at least, unless blessed.
    assert.equal(worth(0x0f0e, 1, { shipwrecked: true }), 100);
    assert.equal(worth(0x0f0e, 1, { shipwrecked: true, blessed: true }), 0.25);
    // A bag is worth what it holds.
    const bag = thing(s.give(m, BAG));
    bag.add(GOLD, 500);
    assert.equal(cleanup().appraise(bag), 5);
  });

  test("a crafter's arms by their first resource and material, and Vice vs Virtue's things nothing", async () => {
    const { s, thing } = await world();
    const m = s.person(1, 'Ann', 10, 10);
    const tunic = thing(s.give(m, 0x1415));
    const by = {
      firstResource: (graphic: number) => (graphic === 0x1415 ? 25 : undefined),
      weightOf: () => 0,
      isVvVItem: () => false,
    };
    assert.equal(pointsOf(tunic, by), 2, 'iron: a tenth of 25, in whole points');
    tunic.set('material', 'valorite');
    assert.equal(pointsOf(tunic, by), 250, 'valorite ten a piece');
    assert.equal(
      pointsOf(tunic, { ...by, weightOf: () => 95 }),
      253,
      'and a point for every 30 of weight',
    );
    assert.equal(pointsOf(tunic, { ...by, isVvVItem: () => true }), 0);
  });
});

describe('Clean Up Britannia: the trash barrels', () => {
  test('what is thrown away counts for whoever threw it once the barrel empties, three minutes on', async () => {
    const { s, cleanup, being, thing, later, put } = await world();
    const m = s.person(1, 'Ann', 10, 10);
    const barrel = being(m).drop('cleanup trash barrel')!;
    assert.ok(cleanup().isBarrel(barrel));
    const gold = s.give(m, GOLD, 1000);
    put(m, gold, barrel);
    s.clock.advance(100);
    assert.ok(s.clilocs(m).includes(1010442), 'The item will be deleted in three minutes');
    assert.equal(cleanup().pointsOf(being(m)), 0, 'nothing yet');
    later(181_000);
    assert.equal(thing(gold).exists, false, 'destroyed');
    assert.equal(cleanup().pointsOf(being(m)), 10);
    assert.ok(s.clilocs(m).includes(1151280) && s.clilocs(m).includes(1151281));
    assert.ok(s.events.some((e) => e.type === 'cleanup.points' && e.data['why'] === 'turned in'));
  });

  test('dropped into a bag already in a barrel, it counts as if dropped into the barrel', async () => {
    const { s, cleanup, being, later, put } = await world();
    const m = s.person(1, 'Ann', 10, 10);
    const barrel = being(m).drop('cleanup trash barrel')!;
    const bag = s.give(m, BAG);
    put(m, bag, barrel);
    s.clock.advance(100);
    const gold = s.give(m, GOLD, 1000);
    put(m, gold, s.scripts.thing(bag));
    s.clock.advance(100);
    later(181_000);
    assert.equal(cleanup().pointsOf(being(m)), 10, "the gold in the barrel's bag counted");
  });

  test('dropped on a barrel that holds the same, it joins the pile there and counts', async () => {
    const { s, cleanup, being, later, put } = await world();
    const m = s.person(1, 'Ann', 10, 10);
    const barrel = being(m).drop('cleanup trash barrel')!;
    put(m, s.give(m, GOLD, 1000), barrel);
    s.clock.advance(100);
    const more = s.give(m, GOLD, 500);
    assert.equal(lift(s.world, m, more.serial, more.amount), undefined);
    drop(s.world, m, more.serial, 0xffff, 0xffff, 0, barrel.serial);
    s.clock.advance(100);
    assert.deepEqual(
      barrel.contents().map((one) => one.amount),
      [1500],
    );
    // Two more before either is counted: each counts once.
    for (const amount of [200, 300]) {
      const one = s.give(m, GOLD, amount);
      assert.equal(lift(s.world, m, one.serial, amount), undefined);
      drop(s.world, m, one.serial, 0xffff, 0xffff, 0, barrel.serial);
    }
    s.clock.advance(100);
    later(181_000);
    assert.equal(cleanup().pointsOf(being(m)), 20);
  });

  test('part of a pile taken out of a bag in a barrel leaves the rest counted', async () => {
    const { s, cleanup, being, later, put } = await world();
    const m = s.person(1, 'Ann', 10, 10);
    const barrel = being(m).drop('cleanup trash barrel')!;
    const bag = s.give(m, BAG);
    const gold = s.world.items.create(
      GOLD,
      { kind: 'container', parent: bag.serial, x: 1, y: 1 },
      1000,
    );
    put(m, bag, barrel);
    assert.equal(lift(s.world, m, gold.serial, 300), undefined);
    drop(s.world, m, gold.serial, 0, 0, 0, being(m).pack!.serial);
    s.clock.advance(100);
    later(181_000);
    assert.equal(cleanup().pointsOf(being(m)), 7);
  });

  test('taken out at once, in part or whole: what is left is still emptied, and nothing else is counted', async () => {
    const { s, cleanup, being, later, put } = await world();
    const m = s.person(1, 'Ann', 10, 10);
    const barrel = being(m).drop('cleanup trash barrel')!;
    const takeOut = (gold: ItemRecord, amount: number): void => {
      assert.equal(lift(s.world, m, gold.serial, amount), undefined);
      drop(s.world, m, gold.serial, 0, 0, 0, being(m).pack!.serial);
    };
    const whole = s.give(m, GOLD, 1000);
    put(m, whole, barrel);
    takeOut(whole, 1000);
    s.clock.advance(100);
    later(181_000);
    assert.equal(cleanup().pointsOf(being(m)), 0);
    const part = s.give(m, GOLD, 1000);
    put(m, part, barrel);
    takeOut(part, 300);
    s.clock.advance(100);
    later(181_000);
    assert.equal(barrel.contents().length, 0, 'emptied');
    assert.equal(cleanup().pointsOf(being(m)), 7);
    // What is left of it can be the fiftieth thing, which empties the barrel at once.
    put(m, s.give(m, ARROW), barrel);
    s.clock.advance(100);
    for (let i = 0; i < 48; i++)
      s.world.items.create(ARROW, { kind: 'container', parent: barrel.serial, x: 1, y: 1 }, 1);
    const last = s.give(m, GOLD, 1000);
    put(m, last, barrel);
    takeOut(last, 300);
    s.clock.advance(100);
    assert.equal(barrel.contents().length, 0, 'full, and emptied');
  });

  test('a bag taken out and thrown away again counts once, with what is in it', async () => {
    const { s, cleanup, being, later, put } = await world();
    const m = s.person(1, 'Ann', 10, 10);
    const barrel = being(m).drop('cleanup trash barrel')!;
    const bag = s.give(m, BAG);
    s.world.items.create(GOLD, { kind: 'container', parent: bag.serial, x: 1, y: 1 }, 1000);
    for (let i = 0; i < 3; i++) {
      put(m, bag, barrel);
      s.clock.advance(100);
      if (i === 2) break;
      assert.equal(lift(s.world, m, bag.serial, 1), undefined);
      drop(s.world, m, bag.serial, 0, 0, 0, being(m).pack!.serial);
    }
    later(181_000);
    assert.equal(cleanup().pointsOf(being(m)), 10);
  });

  test('a bag moved about in a barrel by another leaves what is in it whose it was', async () => {
    const { s, cleanup, being, thing, later, put } = await world();
    const [ann, ben] = [s.person(1, 'Ann', 10, 10), s.person(2, 'Ben', 11, 10)];
    const barrel = being(ann).drop('cleanup trash barrel')!;
    const bag = s.give(ann, BAG);
    put(ann, bag, barrel);
    const gold = s.give(ann, GOLD, 1000);
    put(ann, gold, thing(bag));
    put(ben, bag, barrel);
    // Worth less than it was when it comes back, it counts for what it now is.
    const spent = s.give(ann, GOLD, 1000);
    put(ann, spent, thing(bag));
    assert.equal(lift(s.world, ann, spent.serial, 1000), undefined);
    drop(s.world, ann, spent.serial, 0, 0, 0, being(ann).pack!.serial);
    s.world.items.setAmount(spent, 100);
    put(ann, spent, thing(bag));
    s.clock.advance(100);
    later(181_000);
    assert.equal(cleanup().pointsOf(being(ben)), 0);
    assert.equal(cleanup().pointsOf(being(ann)), 11);
  });

  test('what two throw on one pile at once is each their own, the first to make it too', async () => {
    const { s, cleanup, being, later } = await world();
    const [ann, ben] = [s.person(1, 'Ann', 10, 10), s.person(2, 'Ben', 11, 10)];
    const barrel = being(ann).drop('cleanup trash barrel')!;
    const toss = (who: Mobile, amount: number, graphic = GOLD, onto = barrel.serial): void => {
      const one = s.give(who, graphic, amount);
      assert.equal(lift(s.world, who, one.serial, amount), undefined);
      drop(s.world, who, one.serial, 0xffff, 0xffff, 0, onto);
    };
    toss(ann, 1000);
    toss(ben, 300);
    toss(ann, 200);
    // Gold let fall on arrows there goes to the gold, and what is then added to the arrows is not hers.
    toss(ben, 20, ARROW);
    const arrows = barrel.contents().find((one) => one.graphic === ARROW);
    assert.ok(arrows);
    toss(ann, 100, GOLD, arrows.serial);
    toss(ben, 20, ARROW, arrows.serial);
    s.clock.advance(100);
    later(181_000);
    assert.equal(cleanup().pointsOf(being(ann)), 13);
    assert.equal(cleanup().pointsOf(being(ben)), 5);
  });

  test('taken out again, it counts for nothing; fifty things empty it at once', async () => {
    const { s, cleanup, being, later, put } = await world();
    const m = s.person(1, 'Ann', 10, 10);
    const barrel = being(m).drop('cleanup trash barrel')!;
    const gold = s.give(m, GOLD, 1000);
    put(m, gold, barrel);
    s.clock.advance(100);
    // Taken back into the pack.
    assert.equal(lift(s.world, m, gold.serial, gold.amount), undefined);
    drop(s.world, m, gold.serial, 0, 0, 0, being(m).pack!.serial);
    withLuck(0.5, () => later(181_000));
    assert.equal(cleanup().pointsOf(being(m)), 0);
    // A bag of forty-nine arrows piles and the bag: fifty things.
    const bag = s.give(m, BAG);
    for (let i = 0; i < 49; i++)
      s.world.items.create(ARROW, { kind: 'container', parent: bag.serial, x: 1, y: 1 }, 1);
    withLuck(0.5, () => {
      put(m, bag, barrel);
      s.clock.advance(100);
    });
    assert.equal(barrel.contents().length, 0, 'The trash is full!  Emptying!');
    assert.equal(cleanup().pointsOf(being(m)), 2.45, 'forty-nine arrows at a twentieth');
  });

  test('part of a pile taken out again leaves the rest counted; a pile dropped onto one in the barrel counts with it', async () => {
    const { s, cleanup, being, later, put } = await world();
    const m = s.person(1, 'Ann', 10, 10);
    const barrel = being(m).drop('cleanup trash barrel')!;
    const gold = s.give(m, GOLD, 1000);
    put(m, gold, barrel);
    s.clock.advance(100);
    // Four hundred of it taken back into the pack: six hundred stay, a pile of another serial.
    assert.equal(lift(s.world, m, gold.serial, 400), undefined);
    drop(s.world, m, gold.serial, 0, 0, 0, being(m).pack!.serial);
    const rest = barrel.contents();
    assert.deepEqual(
      rest.map((one) => one.amount),
      [600],
    );
    assert.notEqual(rest[0]!.serial, gold.serial);
    // Three hundred dropped onto the pile in the barrel.
    assert.equal(lift(s.world, m, gold.serial, 300), undefined);
    drop(s.world, m, gold.serial, 0, 0, 0, rest[0]!.serial);
    s.clock.advance(100);
    assert.deepEqual(
      barrel.contents().map((one) => one.amount),
      [900],
    );
    withLuck(0.5, () => later(181_000));
    assert.equal(cleanup().pointsOf(being(m)), 9, 'nine hundred gold at a hundredth');
  });

  test('one thing thrown away in a hundred turns up in the Cavern of the Discarded on Ter Mur; otherwise it is destroyed', async () => {
    const { s, cleanup, being, thing, put } = await world();
    s.world.maps.set(5, {
      id: 5,
      name: 'TerMur',
      fileIndex: 5,
      width: 1280,
      height: 4096,
      tiles: undefined,
    });
    const m = s.person(1, 'Ann', 10, 10);
    const barrel = being(m).drop('cleanup trash barrel')!;
    const kept = s.give(m, GOLD, 100);
    put(m, kept, barrel);
    s.clock.advance(100);
    withLuck(0.005, () => cleanup().empty(barrel));
    const found = s.world.items.get(kept.serial);
    assert.ok(found, 'it was not destroyed');
    assert.equal(found.place.kind, 'world');
    const at = found.place as { map: number; x: number; y: number };
    assert.equal(at.map, 5);
    assert.ok(at.x >= 901 && at.x <= 941 && at.y >= 482 && at.y <= 509, 'in the Cavern');
    assert.ok(
      s.events.some((e) => e.type === 'cleanup.discarded' && e.data['serial'] === kept.serial),
    );
    assert.equal(cleanup().pointsOf(being(m)), 1, 'and counted all the same');
    // Without the roll it is gone.
    const gone = s.give(m, GOLD, 100);
    put(m, gone, barrel);
    s.clock.advance(100);
    withLuck(0.5, () => cleanup().empty(barrel));
    assert.equal(thing(gone).exists, false);
    assert.equal(cleanup().pointsOf(being(m)), 2);
  });

  test("a house's barrel empties as the house has it, through Clean Up Britannia", async () => {
    const { s, cleanup, being, put } = await world();
    const m = s.person(1, 'Ann', 10, 10);
    const barrel = being(m).drop(0x0e77)!;
    barrel.set('trash', true);
    put(m, s.give(m, GOLD, 300), barrel);
    s.clock.advance(100);
    withLuck(0.5, () => cleanup().empty(barrel));
    assert.equal(cleanup().pointsOf(being(m)), 3);
  });

  test('Appraise for Cleanup values things in the pack, again and again', async () => {
    const { s, cleanup, being } = await world();
    const m = s.person(1, 'Ann', 10, 10);
    const barrel = being(m).drop('cleanup trash barrel')!;
    const menu = (
      cleanup() as unknown as {
        thingMenu(v: Being, t: Thing): { cliloc: number; run(): void }[];
      }
    ).thingMenu(being(m), barrel);
    assert.equal(menu[0]?.cliloc, 1151298);
    menu[0]!.run();
    assert.equal(s.clilocs(m).at(-1), 1151299, 'how it is done, and that Escape ends it');
    s.pick(m, s.give(m, GOLD, 1000));
    assert.equal(s.clilocs(m).at(-1), 1151274, 'worth approximately 10 points');
    s.pick(m, s.give(m, 0x0f0e));
    assert.equal(s.clilocs(m).at(-1), 1151272, 'less than one point');
    s.pick(m, s.give(m, 0x1f03));
    assert.equal(s.clilocs(m).at(-1), 1151271, 'no value');
  });
});

describe('Clean Up Britannia: the officers and rewards', () => {
  test("an officer stands by the town's bank, and gives a reward for its points once confirmed", async () => {
    const { s, cleanup, being, press } = await world();
    assert.ok(cleanup().placeOfficers() >= 0);
    const officer = s.scripts.engine.creatures().find((one) => one.kind === 'cleanupofficer');
    assert.ok(officer, 'an officer stands in Britain');
    assert.ok(officer.distanceTo({ x: 8, y: 8 }) <= 4, 'by the bank');
    const m = s.person(1, 'Ann', officer.x + 1, officer.y);
    cleanup().setPoints(being(m), 10_500, 'staff');
    cleanup().showRewards(being(m), officer);
    const at = REWARDS.findIndex((one) => one.item === 'refinement amalgamator');
    press(m, REWARD_WINDOW, 200 + at);
    press(m, CONFIRM_WINDOW, 2, [1]);
    assert.equal(cleanup().pointsOf(being(m)), 500);
    assert.ok(
      being(m)
        .pack!.contents()
        .some((one) => one.kind === 'refinement amalgamator'),
    );
    assert.ok(s.clilocs(m).includes(1073621), 'Your reward has been placed in your backpack.');
    // Too few points for the dearest.
    const dear = REWARDS.findIndex((one) => one.item === 'vollem held in crystal');
    press(m, REWARD_WINDOW, 200 + dear);
    assert.equal(cleanup().pointsOf(being(m)), 500);
  });

  test('the officers go within a minute of their setting being turned off, and come within a minute of its being turned on', async () => {
    const { s } = await world();
    const standing = (): number =>
      s.scripts.engine.creatures().filter((one) => one.kind === 'cleanupofficer').length;
    assert.equal(standing(), 1);
    void s.scripts.setSetting('system:cleanup-britannia', 'officers', false);
    s.clock.advance(61_000);
    assert.equal(standing(), 0);
    void s.scripts.setSetting('system:cleanup-britannia', 'officers', true);
    s.clock.advance(61_000);
    assert.equal(standing(), 1);
  });

  test('every reward is a kind of item the game has, and the sets are whole by as many pieces as they need', async () => {
    const { s } = await world();
    for (const reward of REWARDS)
      assert.ok(s.scripts.engine.named(reward.item), `no "${reward.item}"`);
    assert.equal(ITEM_SET.get('knights')?.needed, 6);
    assert.equal(ITEM_SET.get('fisherman')?.needed, 4);
  });

  test('the replicas take no powder and last a hundred; the Fisherman’s adds to bait', async () => {
    const { s, being } = await world();
    const m = s.person(1, 'Ann', 10, 10);
    const helm = being(m).give('knights plate helm', 1)!;
    assert.equal(helm.data['noFortify'], true);
    assert.equal(helm.data['maxHits'], 100);
    const hat = being(m).give('fishermans hat', 1)!;
    assert.equal(hat.data['baitBonus'], 10);
  });

  test('staff set points in the game, and from the API; the world read says where the officers stand', async () => {
    const { s, act, api } = await world();
    const m = s.person(1, 'Ann', 10, 10);
    assert.match(
      await act('/api/characters/cleanup', { serial: m.serial, points: 1234.5 }),
      /1234\.5/,
    );
    const read = (await api.reads['/api/world']!('boss', new URLSearchParams())) as {
      cleanup: { towns: { town: string; placed: boolean }[] } | null;
    };
    assert.ok(read.cleanup?.towns.some((one) => one.town === 'Britain'));
    assert.match(await act('/api/world/cleanup', { action: 'remove-officers' }), /Took away/);
  });

  test('before High Seas there is none of it', async () => {
    const { s } = await world('sa');
    assert.equal(s.world.services.get('cleanup-britannia'), undefined);
  });
});

describe("Clean Up Britannia: the rewards' own ways", () => {
  test("the Bestial set's Berserk: below half one's hit points, a rage that shrugs off harm and blocks healing", async () => {
    const { s, being, cleanup } = await world();
    const m = s.person(1, 'Ann', 10, 10);
    const who = being(m);
    const helm = who.give('bestial helm', 1)!;
    who.putOn(helm, 6);
    who.setHits(30);
    const max = who.hitsMax;
    who.damage(Math.max(1, who.hits - Math.floor(max / 2) + 1));
    assert.ok(s.clilocs(m).includes(1151532), 'You enter a berserk rage!');
    assert.equal(cleanup().berserkOf(who), 1, 'the rage begins at its first level');
    assert.equal(helm.hue, 1255, "the rage's colour on the piece");
    const before = who.hits;
    who.damage(10);
    assert.equal(before - who.hits, 7, 'two more than its one piece times its level');
    assert.ok(s.clilocs(m).includes(1151539));
    const low = who.hits;
    who.heal(10);
    assert.equal(who.hits - low, 7, 'its healing blocked as much');
    // Taken off, the piece is the set's colour again, and with none worn the rage is over.
    helm.putIn(who.pack!);
    assert.equal(helm.hue, 2010);
    assert.equal(cleanup().berserkOf(who), 0);
    assert.equal(s.clilocs(m).at(-1), 1151535, 'Your berserk rage has subsided.');
  });

  test('a pigment dyes an artifact in the pack, five times', async () => {
    const { s, being, cleanup } = await world();
    const m = s.person(1, 'Ann', 10, 10);
    const pot = being(m).give('star blue pigment', 1)!;
    const art = s.give(m, 0x13b2);
    s.scripts.thing(art).set('artifact', true);
    cleanup().usePigment(pot, being(m));
    s.pick(m, art);
    assert.equal(s.scripts.thing(art).hue, 2723);
    assert.equal(pot.data['uses'], 4);
    cleanup().usePigment(pot, being(m));
    s.pick(m, s.give(m, 0x0f0e));
    assert.equal(s.clilocs(m).at(-1), 1070931, 'not an artifact');
  });

  test('a beehive fills a pot every four hours, ten at most', async () => {
    const { s, being, cleanup } = await world();
    const m = s.person(1, 'Ann', 10, 10);
    const hive = being(m).give('beehive', 1)!;
    hive.set('honey', 0);
    hive.set('honeyAt', Date.now() - 1);
    assert.equal(cleanup().honeypots(hive), 1);
    hive.set('honey', 0);
    hive.set('honeyAt', Date.now() - 100 * 3_600_000);
    assert.equal(cleanup().honeypots(hive), 10);
    cleanup().useBeehive(hive, being(m));
    assert.equal(hive.data['honey'], 9);
    assert.ok(
      being(m)
        .pack!.contents()
        .some((one) => one.graphic === 0x09ec),
      'a jar of honey',
    );
  });
});

describe('Clean Up Britannia: the deeds that face as chosen', () => {
  test("a virtue tile's deed asks which way, and lays that way's four tiles", async () => {
    const { s, being, press } = await world();
    const owner = s.person(1, 'Owner', 40, 46);
    const deed = being(owner).give('stone-and-plaster house deed', 1)!;
    s.scripts.use(owner, s.world.items.get(deed.serial)!);
    s.pick(owner, { x: 40, y: 44 });
    assert.ok([...s.world.houses.values()][0], 'the house stands');
    owner.x = 41;
    owner.y = 41;
    const tile = being(owner).give('honesty virtue tile deed', 1)!;
    s.scripts.use(owner, s.world.items.get(tile.serial)!);
    const [, open] = [...owner.gumps.entries()].at(-1)!;
    press(owner, open.typeId, 2); // North
    await new Promise((done) => setImmediate(done));
    s.pick(owner, { x: 39, y: 39 });
    const laid = [
      [39, 39],
      [39, 40],
      [40, 40],
      [40, 39],
    ].map(
      ([x, y]) =>
        [...s.world.items.all()].find(
          (one) =>
            one.place.kind === 'world' &&
            one.place.x === x &&
            one.place.y === y &&
            one.itemId >= 5279 &&
            one.itemId <= 5290,
        )?.itemId,
    );
    assert.deepEqual(laid, [5283, 5284, 5285, 5286], "the North way's tiles");
    assert.equal(s.world.items.get(tile.serial), undefined, 'the deed is spent');
  });
});

describe('Clean Up Britannia: the steward', () => {
  test('placed in a public house by its owner, it counts as a vendor, hands out its pack for its keyword, and is a deed again once empty', async () => {
    const { s, being, cleanup, type } = await world();
    const owner = s.person(1, 'Owner', 40, 46);
    const deed = being(owner).give('stone-and-plaster house deed', 1)!;
    s.scripts.use(owner, s.world.items.get(deed.serial)!);
    s.pick(owner, { x: 40, y: 44 });
    const house = [...s.world.houses.values()][0];
    assert.ok(house, 'the house stands');
    owner.x = 40;
    owner.y = 40;
    const steward = being(owner).give('steward deed', 1)!;
    s.scripts.use(owner, s.world.items.get(steward.serial)!);
    assert.equal(s.clilocs(owner).at(-1), 1153304, 'not public');
    const kept = s.world.scriptData.get('houses')?.get(`house:${house.serial}`) as Record<
      string,
      unknown
    >;
    s.world.setScriptData('houses', `house:${house.serial}`, { ...kept, public: true });
    s.scripts.use(owner, s.world.items.get(steward.serial)!);
    s.pick(owner, { x: 39, y: 39 });
    const placed = s.scripts.engine.creatures().find((one) => one.kind === 'cleanupsteward');
    assert.ok(placed, 'the steward stands');
    assert.equal(cleanup().stewardsIn(house.serial), 1);
    assert.equal(cleanup().storageIn(house.serial), 125);
    // Its keyword, and a thing in its pack.
    const menu = (
      cleanup() as unknown as {
        menu(v: Being, t: Being): { cliloc: number; range: number; run(): void }[];
      }
    ).menu(being(owner), placed);
    // Customize Body first, from four tiles; the rest from two; clothes switched only among a people who share them.
    assert.deepEqual(
      menu.map((one) => [one.cliloc, one.range]),
      [
        [1151585, 4],
        [1155203, 2],
        [1153254, 2],
        [3006145, 2],
        [1151606, 2],
        [1151586, 2],
        [1151601, 2],
      ],
    );
    placed.setBody(666);
    assert.ok(
      !(cleanup() as unknown as { menu(v: Being, t: Being): { cliloc: number }[] })
        .menu(being(owner), placed)
        .some((one) => one.cliloc === 1151606),
      'a human does not switch clothes with a gargoyle steward',
    );
    placed.setBody(400);
    menu.find((one) => one.cliloc === 1153254)!.run();
    type(owner, 'gift');
    placed.pack!.add(0x0f0e, 1);
    const guest = s.person(2, 'Guest', 41, 40);
    s.say(guest, 'a gift please');
    assert.ok(s.clilocs(guest).includes(1072223), 'An item has been placed in your backpack.');
    assert.ok(
      being(guest)
        .pack!.contents()
        .some((one) => one.graphic === 0x0f0e),
    );
    s.say(guest, 'gift');
    assert.equal(s.clilocs(guest).filter((one) => one === 1072223).length, 1, 'once a day');
    // Empty, it goes back to a deed.
    menu.find((one) => one.cliloc === 1151601)!.run();
    assert.equal(cleanup().stewardsIn(house.serial), 0);
    assert.ok(
      being(owner)
        .pack!.contents()
        .some((one) => one.kind === 'steward deed'),
    );
  });
});
