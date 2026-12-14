import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { creature, type Being, type Thing } from '../src/scripting/index.ts';
import { drop, lift } from '../src/world/inventory.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { scene, withLuck } from './support/scene.ts';
import { TEST_MAPS, testTerrain } from './support/terrain.ts';

interface Honesty {
  status(): {
    enabled: boolean;
    target: number;
    lying: number;
    carried: number;
    byFacet: { felucca: number; trammel: number };
    boxes: number;
    returned: { box: number; home: number; owner: number };
    expired: number;
  };
  isLost(thing: Thing): boolean;
  tooltip(thing: Thing): { cliloc: number; args?: string }[];
  forensics(by: Being, thing: Thing, points: number): boolean;
  turnIn(box: Thing, given: Thing, by: Being): boolean;
  discount(buyer: Being, total: number): number;
  generate(): number;
  spawnAt(spot: { map: number; x: number; y: number; z: number }): Thing | undefined;
  clear(): number;
}
interface Virtues {
  points(who: Being, virtue: string): number;
  level(who: Being, virtue: string): number;
}

const GOLD = 0x0eed;
/** Britain is the test map's north-west corner; the rest is open country. */
const BRITAIN = {
  name: 'Britain',
  map: 0,
  kind: 'town' as const,
  guarded: true,
  rects: [[0, 0, 20, 20]] as [number, number, number, number][],
};

async function country(era: 'hs' | 'sa' = 'hs') {
  const s = scene();
  const terrain = testTerrain();
  s.world.tileData = terrain.data;
  s.world.map(0).tiles = terrain.tiles;
  s.world.content = { ...s.world.content, regions: [BRITAIN] } as typeof s.world.content;
  s.world.setEra(era, { by: 'a test', backup: null });
  s.scripts.builtin(
    creature('honest grocer', {
      name: 'a grocer',
      bodies: [400],
      hits: [100, 100],
      damage: [1, 1],
      wrestling: 0,
      aggroRange: 0,
      invulnerable: true,
      sells: [{ item: 'dagger', price: 100, buys: 10 }],
    }),
  );
  await s.scripts.load(null);
  // Only this part's scripts are asked to load cleanly: others are being written beside it.
  assert.deepEqual(
    s.scripts.errors.filter((e) => /honesty|virtues|trade|tooltips|forensic/i.test(e.where)),
    [],
  );
  const honesty = s.world.services.get('honesty') as unknown as Honesty | undefined;
  const virtues = s.world.services.get('virtues') as unknown as Virtues;
  const being = (m: Mobile): Being => s.scripts.being(m);
  const hero = s.person(1, 'Hero', 30, 30);
  const grocer = s.npcs.spawn('honestgrocer', { map: 0, x: 10, y: 10, z: 0 }, 0)!;
  const setHonesty = (m: Mobile, points: number): void =>
    being(m).save('virtues', { ...(being(m).saved['virtues'] as object), honesty: points });
  /** Lifts a thing from where it lies into the hero's pack. */
  const pickUp = (m: Mobile, thing: Thing): void => {
    assert.equal(lift(s.world, m, thing.serial, 1), undefined);
    // As the client's lift does: the scripts are told it was handled.
    s.world.itemHandled?.(m, s.world.items.get(thing.serial)!, 'lift', undefined);
    drop(s.world, m, thing.serial, 0, 0, 0, being(m).pack!.serial);
  };
  return { s, honesty, virtues, being, hero, grocer, setHonesty, pickUp };
}

describe('Honesty (High Seas, Publish 72)', () => {
  test('is not offered before High Seas, and its virtue is not active yet there', async () => {
    const { honesty } = await country('sa');
    assert.equal(honesty, undefined);
  });

  test('lost items lie in the open country: magic arms, never in a town nor on water', async () => {
    const { s, honesty } = await country();
    s.scripts.setSetting('system:honesty', 'lostItems', 12);
    const made = withLuck(0.37, () => honesty!.generate());
    assert.equal(made, 12);
    const status = honesty!.status();
    assert.equal(status.lying, 12);
    assert.equal(status.byFacet.felucca, 12);
    const lying = [...s.world.items.all()].filter((one) => {
      const thing = s.scripts.thing(one);
      return honesty!.isLost(thing);
    });
    for (const record of lying) {
      assert.equal(record.place.kind, 'world');
      const at = record.place as { x: number; y: number };
      assert.ok(at.x >= 20 || at.y >= 20, 'not in Britain');
      assert.notDeepEqual([at.x, at.y], [20, 10], 'not on the water');
    }
    // A thing of the random item generator's magic, and it says what it is.
    const one = s.scripts.thing(lying[0]!);
    assert.ok(one.data['lootPower'] !== undefined || one.data['properties'] !== undefined);
    assert.deepEqual(
      honesty!.tooltip(one).map((line) => line.cliloc),
      [1151520],
    );
    // No more than the setting asks.
    assert.equal(honesty!.generate(), 0);
    assert.equal(honesty!.clear(), 12);
    assert.equal(honesty!.status().lying, 0);
  });

  test('what has gone is made again one at a time, and told of once', async () => {
    // The country's own size, with the test's ground in its corner.
    const s = scene(TEST_MAPS.map((map) => ({ ...map, width: 5120, height: 4096 })));
    const terrain = testTerrain();
    s.world.tileData = terrain.data;
    for (const map of [0, 1]) s.world.map(map).tiles = terrain.tiles;
    s.world.setEra('hs', { by: 'a test', backup: null });
    await s.scripts.load(null);
    const honesty = s.world.services.get('honesty') as unknown as Honesty;
    s.scripts.setSetting('system:honesty', 'lostItems', 10);
    const told = (): unknown[] =>
      s.events.filter((e) => e.type === 'honesty.generated').map((e) => e.data['made']);
    // A draw this low is a spot in the corner, where there is ground.
    withLuck(0.006, () => {
      let lying = 0;
      for (let tick = 0; tick < 200; tick++) {
        s.clock.advance(50);
        const now = honesty.status().lying;
        assert.ok(now - lying <= 1, `${now - lying} made in one tick`);
        lying = now;
      }
    });
    assert.equal(honesty.status().lying, 10);
    assert.deepEqual(told(), [10]);
    // Three taken away are made again, and no more than that.
    const lost = [...s.world.items.all()].filter((one) => honesty.isLost(s.scripts.thing(one)));
    for (const one of lost.slice(0, 3)) s.world.items.delete(one);
    withLuck(0.006, () => s.clock.advance(10_000));
    assert.equal(honesty.status().lying, 10);
    assert.deepEqual(told(), [10, 3]);
    // More than one count makes are told of count by count, each once.
    s.scripts.setSetting('system:honesty', 'lostItems', 30);
    withLuck(0.006, () => s.clock.advance(15_000));
    assert.equal(honesty.status().lying, 30);
    assert.deepEqual(told(), [10, 3, 17, 3]);
    s.scripts.setSetting('system:honesty', 'lostItems', 10);
    // Staff laying them while some are still to be made does not end in too many.
    withLuck(0.006, () => {
      honesty.clear();
      for (let tick = 0; tick < 200 && honesty.status().lying === 0; tick++) s.clock.advance(50);
      assert.equal(honesty.status().lying, 1);
      assert.equal(honesty.generate(), 9);
      s.clock.advance(10_000);
    });
    assert.equal(honesty.status().lying, 10);
    // Staff's nine, and the one made before them.
    assert.deepEqual(told().slice(4), [9, 1]);
  });

  test('picked up, it has three hours, and is a shopkeeper of its town’s; then finders keepers', async () => {
    const { s, honesty, being, hero, grocer, pickUp } = await country();
    const lost = honesty!.spawnAt({ map: 0, x: 31, y: 30, z: 0 })!;
    // The first of the towns, Britain, where the grocer stands.
    withLuck(0, () => pickUp(hero, lost));
    assert.ok(s.clilocs(hero).includes(1151536));
    assert.equal((lost.data['honesty'] as { owner?: number }).owner, grocer.serial);
    assert.deepEqual(
      honesty!.tooltip(lost).map((line) => [line.cliloc, line.args]),
      [
        [1151914, '180'],
        [1151520, undefined],
      ],
    );
    assert.equal(honesty!.status().carried, 1);
    // Three hours on, it is no longer a lost item, and the hero keeps it.
    const realNow = Date.now;
    Date.now = () => realNow() + 3 * 3_600_000 + 60_000;
    try {
      s.clock.advance(6000);
    } finally {
      Date.now = realNow;
    }
    assert.equal(honesty!.isLost(lost), false);
    assert.ok(s.clilocs(hero).includes(1151519));
    assert.ok(lost.isWithin(being(hero).pack!));
    assert.equal(honesty!.status().expired, 1);
  });

  test('Forensic Evaluation tells the town, and from 61 points the owner', async () => {
    const { s, honesty, being, hero, grocer } = await country();
    const lost = honesty!.spawnAt({ map: 0, x: 31, y: 30, z: 0 })!;
    const by = being(hero);
    withLuck(0, () => assert.equal(honesty!.forensics(by, lost, 30), true));
    assert.equal(s.clilocs(hero).at(-1), 501003);
    withLuck(0, () => honesty!.forensics(by, lost, 50));
    assert.equal(s.clilocs(hero).at(-1), 1151522);
    withLuck(0, () => honesty!.forensics(by, lost, 80));
    assert.equal(s.clilocs(hero).at(-1), 1151521);
    assert.equal((lost.data['honesty'] as { ownerName?: string }).ownerName, grocer.name);
    // A failed check learns nothing.
    withLuck(0.99, () => honesty!.forensics(by, lost, 50));
    assert.equal(s.clilocs(hero).at(-1), 501001);
    // Anything else is not the skill's business here.
    const plain = being(hero).give('dagger')!;
    assert.equal(honesty!.forensics(by, plain, 80), false);
  });

  test('the lost and found box: 30 points, 60 in the owner’s town; anything else is refused', async () => {
    const { s, honesty, virtues, being, hero, pickUp } = await country();
    const by = being(hero);
    const field = s.world.items.create(0x09a9, { kind: 'world', map: 0, x: 40, y: 40, z: 0 });
    const inBritain = s.scripts.thing(
      s.world.items.create(0x09a9, { kind: 'world', map: 0, x: 12, y: 12, z: 0 }),
    );
    const outOfTown = s.scripts.thing(field);
    // Not a lost item.
    const plain = by.give('dagger')!;
    assert.equal(honesty!.turnIn(outOfTown, plain, by), false);
    assert.equal(s.clilocs(hero).at(-1), 1151530);
    // From Britain, handed in elsewhere: 30.
    const first = honesty!.spawnAt({ map: 0, x: 31, y: 30, z: 0 })!;
    withLuck(0, () => pickUp(hero, first));
    assert.equal(honesty!.turnIn(outOfTown, first, by), true);
    assert.equal(virtues.points(by, 'honesty'), 30);
    assert.ok(s.clilocs(hero).includes(1151523));
    // In Britain's own box: 60.
    const second = honesty!.spawnAt({ map: 0, x: 31, y: 30, z: 0 })!;
    withLuck(0, () => pickUp(hero, second));
    assert.equal(honesty!.turnIn(inBritain, second, by), true);
    assert.equal(virtues.points(by, 'honesty'), 90);
    assert.deepEqual(honesty!.status().returned, { box: 1, home: 1, owner: 0 });
    const returned = s.events.filter((e) => e.type === 'honesty.returned');
    assert.deepEqual(
      returned.map((e) => [e.data['to'], e.data['points']]),
      [
        ['box', 30],
        ['home', 60],
      ],
    );
  });

  test('a lost item dropped on the box itself is handed in', async () => {
    const { s, honesty, virtues, being, hero, pickUp } = await country();
    const lost = honesty!.spawnAt({ map: 0, x: 31, y: 30, z: 0 })!;
    withLuck(0, () => pickUp(hero, lost));
    // The box as its kind makes it: a lost item dropped onto it, it takes it.
    const made = being(hero).drop('lost and found box')!;
    assert.equal(made.data['cliloc'], 1151529);
    assert.equal(lift(s.world, hero, lost.serial, 1), undefined);
    drop(s.world, hero, lost.serial, 0, 0, 0, made.serial);
    assert.equal(lost.exists, false);
    assert.equal(virtues.points(being(hero), 'honesty'), 30);
  });

  test('given to its owner: 120 points and thanks; another shopkeeper says it is not theirs', async () => {
    const { s, honesty, virtues, being, hero, grocer, pickUp } = await country();
    const other = s.npcs.spawn('honestgrocer', { map: 0, x: 40, y: 40, z: 0 }, 0)!;
    const lost = honesty!.spawnAt({ map: 0, x: 31, y: 30, z: 0 })!;
    withLuck(0, () => pickUp(hero, lost));
    assert.equal((lost.data['honesty'] as { owner?: number }).owner, grocer.serial);
    // To the wrong shopkeeper.
    s.world.relocate(hero, { map: 0, x: 41, y: 40, z: 0 });
    assert.equal(s.world.mobileReceives?.(hero, other, s.world.items.get(lost.serial)!), false);
    assert.equal(s.clilocs(hero).at(-1), 1151515);
    // To the owner.
    s.world.relocate(hero, { map: 0, x: 11, y: 10, z: 0 });
    assert.equal(s.world.mobileReceives?.(hero, grocer, s.world.items.get(lost.serial)!), true);
    assert.ok(s.clilocs(hero).includes(1151516));
    assert.equal(virtues.points(being(hero), 'honesty'), 120);
    assert.deepEqual(honesty!.status().returned, { box: 0, home: 0, owner: 1 });
  });

  test('the highest path: no more is gained, and it says so; a path gained is told', async () => {
    const { s, honesty, virtues, being, hero, setHonesty, pickUp } = await country();
    const box = s.scripts.thing(
      s.world.items.create(0x09a9, { kind: 'world', map: 0, x: 40, y: 40, z: 0 }),
    );
    setHonesty(hero, 3990);
    const first = honesty!.spawnAt({ map: 0, x: 31, y: 30, z: 0 })!;
    withLuck(0, () => pickUp(hero, first));
    honesty!.turnIn(box, first, being(hero));
    assert.equal(virtues.level(being(hero), 'honesty'), 1);
    assert.ok(s.told(hero).includes('You have gained a path in Honesty!'));
    setHonesty(hero, 21000);
    const second = honesty!.spawnAt({ map: 0, x: 31, y: 30, z: 0 })!;
    withLuck(0, () => pickUp(hero, second));
    honesty!.turnIn(box, second, being(hero));
    assert.equal(s.clilocs(hero).at(-1), 1153771);
    assert.equal(virtues.points(being(hero), 'honesty'), 21000);
  });

  test('the merchants’ discount: a tenth, a fifth, three tenths of the whole purchase, told after', async () => {
    const { s, honesty, being, hero, grocer, setHonesty } = await country();
    const by = being(hero);
    assert.equal(honesty!.discount(by, 1000), 0);
    setHonesty(hero, 4000);
    assert.equal(honesty!.discount(by, 1000), 100);
    setHonesty(hero, 10000);
    assert.equal(honesty!.discount(by, 1000), 200);
    setHonesty(hero, 21000);
    assert.equal(honesty!.discount(by, 999), 299);
    // Bought from the grocer: a dagger of 100 for 70, and the words after.
    s.world.relocate(hero, { map: 0, x: 11, y: 10, z: 0 });
    const trade = s.world.services.get('trade') as unknown as {
      heard(who: Being, text: string, keywords: readonly number[]): void;
      buy(buyer: Being, vendor: number, wanted: { serial: number; amount: number }[]): void;
    };
    s.give(hero, GOLD, 100);
    trade.heard(by, 'vendor buy', []);
    const shelf = s.world.items.equippedOn(grocer.serial, 0x1a);
    assert.ok(shelf, 'the grocer laid out his wares');
    const ware = [...s.world.items.childrenOf(shelf.serial)][0]!;
    trade.buy(by, grocer.serial, [{ serial: ware.serial, amount: 1 }]);
    assert.equal(by.gold, 30);
    assert.equal(s.clilocs(hero).at(-1), 1151517);
    const bought = s.events.find((e) => e.type === 'vendor.bought');
    assert.equal(bought?.data['total'], 70);
  });

  test('from High Seas Honesty is not used from the virtue window, and the virtues wane at Valor’s rate', async () => {
    const { s, being, hero, virtues } = await country();
    const by = being(hero);
    by.save('virtues', { justice: 5000, sacrifice: 5000, compassion: 5000, honesty: 5000 });
    // Each last waned more than a week ago: at the next hourly look, each loses Valor's 250.
    const weekAgo = Date.now() - 8 * 86_400_000;
    by.save('virtueLoss', {
      justice: weekAgo,
      sacrifice: weekAgo,
      compassion: weekAgo,
      honesty: weekAgo,
      valor: weekAgo,
    });
    s.clock.advance(3_600_000);
    for (const virtue of ['justice', 'sacrifice', 'compassion', 'honesty'])
      assert.equal(virtues.points(by, virtue), 4750, virtue);
    // Honesty's picture: not from the window.
    s.world.virtueRequest?.(hero, hero.serial, 106, []);
    assert.equal(s.clilocs(hero).at(-1), 1053001);
  });
});
