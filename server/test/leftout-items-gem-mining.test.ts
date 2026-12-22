import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Being, Thing } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { SET_GEMS } from '../scripts/game/crafting/_gem-jewels.ts';
import { scene, withLuck } from './support/scene.ts';

/**
 * Stygian Abyss's "Mining for Quality Gems": a grandmaster miner who has read it, set to ore and
 * gems, digs a gem one time in ten in place of ore. The smiths of Ter Mur sell the book.
 */

const MINING = SKILL_NAMES.indexOf('Mining');
const PICKAXE = 0x0e86;
const MOUNTAIN = 220;
const GEM_GRAPHICS = new Set(SET_GEMS.map(([, graphic]) => graphic));

async function world(era: EraKey) {
  const s = scene();
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  s.clock.advance(100);
  s.world.map(0).tiles = {
    contains: () => true,
    landId: (x: number) => (x >= 40 ? MOUNTAIN : 3),
    landZ: () => 0,
    staticsAt: () => [],
  } as never;
  return s;
}

type Gathering = {
  setMineGems(by: Being, gems: boolean): boolean;
  minesGems(by: Being): boolean;
  thingMenu(viewer: Being, thing: Thing): { cliloc: number; enabled?: boolean }[];
};

const dig = (s: Awaited<ReturnType<typeof world>>, m: Mobile, tool: ItemRecord, x: number) => {
  s.scripts.use(m, tool);
  s.pick(m, { x, y: 30 });
  s.clock.advance(2000);
};

test('the gem mining book, read by a grandmaster miner, lets their pick be set to ore and gems, which digs a gem', async () => {
  const s = await world('sa');
  const miner = s.person(1, 'Dig', 39, 30, { [MINING]: 100 });
  const being = s.scripts.being(miner);
  const pick = s.give(miner, PICKAXE);
  s.scripts.thing(pick).set('uses', 1000);
  const gathering = s.world.services.get('gathering') as unknown as Gathering;
  const menu = () =>
    gathering.thingMenu(being, s.scripts.thing(pick)).map((e) => [e.cliloc, e.enabled]);
  assert.deepEqual(menu(), [
    [6178, false],
    [6176, false],
    [6177, false],
    [1112237, false],
  ]);
  assert.equal(gathering.setMineGems(being, true), false);
  assert.equal(s.clilocs(miner).at(-1), 1112234);

  const book = being.give('gem mining book')!;
  assert.equal(book.name, 'Mining for Quality Gems');
  s.scripts.use(miner, s.world.items.get(book.serial)!);
  assert.match(s.told(miner).at(-1)!, /^You have learned to mine for gems\./);
  assert.equal(book.exists, false);

  assert.equal(gathering.setMineGems(being, true), true);
  assert.equal(s.clilocs(miner).at(-1), 1112236, 'You are now set to mine both ore and gems.');
  assert.deepEqual(menu(), [
    [1112239, false],
    [6176, true],
    [6177, false],
    [1112237, false],
  ]);

  withLuck(0.01, () => dig(s, miner, pick, 40));
  assert.equal(
    s.clilocs(miner).at(-1),
    1112233,
    'You carefully extract a glistening gem from the vein!',
  );
  const gems = being.pack!.contents().filter((one) => GEM_GRAPHICS.has(one.graphic));
  assert.equal(gems.length, 1);
  assert.ok(s.events.some((e) => e.type === 'resource.gathered' && e.data['what'] === 'gem'));

  // Above one in ten, ore.
  withLuck(0.5, () => dig(s, miner, pick, 41));
  assert.notEqual(s.clilocs(miner).at(-1), 1112233);

  // Kept over a restart, and set back to ore alone.
  const next = s.restart();
  const back = next.enter(1);
  const nextGathering = next.world.services.get('gathering') as unknown as Gathering;
  assert.equal(nextGathering.minesGems(next.scripts.being(back)), true);
  assert.equal(nextGathering.setMineGems(next.scripts.being(back), false), true);
  assert.equal(next.clilocs(back).at(-1), 1054020, 'You are now set to mine only ore.');
  assert.equal(nextGathering.minesGems(next.scripts.being(back)), false);
});

test('no gem mining before Stygian Abyss: no book, no menu entry', async () => {
  const s = await world('ml');
  const miner = s.person(1, 'Dig', 39, 30, { [MINING]: 100 });
  const being = s.scripts.being(miner);
  assert.equal(being.give('gem mining book'), undefined);
  const pick = s.give(miner, PICKAXE);
  const gathering = s.world.services.get('gathering') as unknown as Gathering;
  assert.deepEqual(
    gathering.thingMenu(being, s.scripts.thing(pick)).map((e) => e.cliloc),
    [6178, 6176, 6177],
  );
});

test('a smith on Ter Mur sells the gem mining book for 10,625', async () => {
  const s = await world('sa');
  const keeper = s.npcs.spawn('blacksmith', { map: 5, x: 31, y: 30, z: 0 }, 0);
  assert.ok(keeper);
  const sells = s.scripts.being(keeper).shop?.sells ?? [];
  assert.equal(sells.find((line) => line.item === 'gem mining book')?.price, 10625);
});

test('a grandmaster miner now and then finds a rare gem beside the ore, from Mondain’s Legacy', async () => {
  const rare = [
    ['blue diamond', 1072562],
    ['dark sapphire', 1072567],
    ['ecru citrine', 1072570],
    ['fire ruby', 1072564],
    ['perfect emerald', 1072566],
    ['turquoise', 1072568],
    ['small pieceof blackrock', 1077180],
  ] as const;
  for (const [era, skill] of [
    ['hs', 100],
    ['ml', 100],
    ['ml', 95],
    ['se', 100],
  ] as const) {
    const s = await world(era);
    const miner = s.person(1, 'Dig', 39, 30, { [MINING]: skill });
    const pick = s.give(miner, PICKAXE);
    s.scripts.thing(pick).set('uses', 1000);
    for (const [at, [kind, cliloc]] of rare.entries()) {
      s.clock.advance(3_600_000); // The bank fills again.
      const before = s.events.length;
      withLuck((at + 0.5) / 1000, () => dig(s, miner, pick, 40 + (at % 2)));
      const found = s.events
        .slice(before)
        .filter((e) => e.type === 'resource.gathered')
        .map((e) => e.data['what']);
      // The blackrock's kind is High Seas'.
      const expected =
        skill === 100 && (era === 'hs' || (era === 'ml' && kind !== 'small pieceof blackrock'));
      assert.ok(found.includes('ore'), `${era} ${skill}: ore`);
      assert.equal(found.includes(kind), expected, `${era} ${skill}: ${kind}`);
      assert.equal(s.clilocs(miner).includes(cliloc), expected);
    }
  }
});
