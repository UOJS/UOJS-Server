import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { SpawnPoint } from '../src/world/content.ts';
import type { ItemRecord } from '../src/world/item.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { REGION_POINTS } from '../scripts/game/world/region-spawns.ts';
import { scene, withLuck } from './support/scene.ts';

/**
 * The dungeons' treasure chests, kept at their spawn points; and the regions'
 * own spawns, the crops of the farmers' fields.
 */

const LOCKPICKING = SKILL_NAMES.indexOf('Lockpicking'),
  REMOVE_TRAP = SKILL_NAMES.indexOf('Remove Trap'),
  DETECTING_HIDDEN = SKILL_NAMES.indexOf('Detecting Hidden');
const LOCKPICK = 0x14fc,
  GOLD = 0x0eed;
const LEVEL3_GRAPHICS = [0x09ab, 0x0e40, 0x0e42];
/** What a script has written on an item. */
const prop = (item: ItemRecord, key: string): unknown =>
  (item.data?.['props'] as Record<string, unknown> | undefined)?.[key];

type Spawns = {
  generate(): { points: number; spawners: number; skipped: number; unknown: string[] };
  remove(): number;
};
type Chests = {
  spawners(): { id: string; kind: string; count: number; standing: number; opened: number }[];
  removeSpawn(id: string): boolean;
  status(): { points: number; standing: number; opened: number };
};

const point = (over: Partial<SpawnPoint> & Pick<SpawnPoint, 'id' | 'entries'>): SpawnPoint => ({
  name: over.id,
  map: 0,
  x: 50,
  y: 50,
  z: 0,
  range: 1,
  max: over.entries.reduce((sum, entry) => sum + entry.max, 0),
  minDelay: 300,
  maxDelay: 600,
  ...over,
});

async function dungeon(points: SpawnPoint[], era?: 'aos' | 'hs') {
  const s = scene();
  if (era) s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  s.world.content = { ...s.world.content, spawns: points };
  const spawns = s.world.services.get('world-spawns') as unknown as Spawns;
  const chests = s.world.services.get('treasure-chests') as unknown as Chests;
  const standing = (): ItemRecord[] =>
    [...s.world.items.all()].filter((item) => item.data?.kind === 'dungeon treasure chest');
  return { s, spawns, chests, standing };
}

describe("the dungeons' treasure chests", () => {
  test('a point keeps its chest: fixed, locked to its level, trapped by magic, and filled', async () => {
    const { s, spawns, standing } = await dungeon([
      point({ id: 'hythloth', entries: [{ kind: 'treasurelevel3', max: 1 }] }),
    ]);
    const made = spawns.generate();
    assert.equal(made.points, 1);
    assert.deepEqual(made.unknown, [], 'the chests are not told staff as missing creatures');
    assert.equal(standing().length, 1);
    const chest = standing()[0]!;
    const thing = s.scripts.thing(chest);
    assert.ok(LEVEL3_GRAPHICS.includes(chest.itemId));
    assert.equal(thing.fixed, true);
    assert.equal(prop(chest, 'locked'), true);
    assert.equal(prop(chest, 'lockRequired'), 84);
    assert.equal(prop(chest, 'lockHardest'), 84);
    const strength = Number(prop(chest, 'lockStrength'));
    assert.ok(strength >= 74 && strength <= 83, `strength ${strength}`);
    const harm = Number(prop(chest, 'trap'));
    assert.ok(harm >= 3 && harm <= 75, `harm ${harm}`);
    assert.equal(prop(chest, 'trapMagic'), true);
    const gold = s.world.items
      .childrenOf(chest.serial)
      .filter((item) => item.itemId === GOLD)
      .reduce((sum, item) => sum + item.amount, 0);
    assert.ok(gold >= 180 && gold <= 240, `gold ${gold}`);
    // Asked again, the point is not kept twice.
    spawns.generate();
    assert.equal(standing().length, 1);
  });

  test("a lockpick tries it from the level's Lockpicking, and at it the lock always gives way", async () => {
    const { s, spawns, standing } = await dungeon([
      point({ id: 'deceit', entries: [{ kind: 'treasurelevel1', max: 1 }] }),
    ]);
    spawns.generate();
    const chest = standing()[0]!;
    const at = chest.place.kind === 'world' ? chest.place : { x: 50, y: 50 };
    const tryPick = (skill: number, serial: number): number | undefined => {
      const thief = s.person(serial, 'Pip', at.x, at.y + 1, { [LOCKPICKING]: skill });
      const pick = s.give(thief, LOCKPICK);
      s.scripts.use(thief, pick);
      s.pick(thief, chest);
      s.clock.advance(300);
      return s.clilocs(thief).at(-1);
    };
    // Ten under the strength's ten more, but at the level's own fifty-two.
    assert.equal(tryPick(51.9, 1), 502072, "You don't see how that lock can be manipulated.");
    assert.equal(tryPick(52, 2), 502076, 'The lock quickly yields to your skill.');
    assert.equal(prop(chest, 'locked'), undefined, 'picked');
  });

  test('Unlock opens it to four fifths of Magery, less four, as much as its Lockpicking', async () => {
    const MAGERY = SKILL_NAMES.indexOf('Magery');
    const { s, spawns, standing } = await dungeon([
      point({ id: 'wrong', entries: [{ kind: 'treasurelevel1', max: 1 }] }),
    ]);
    spawns.generate();
    const chest = standing()[0]!;
    const at = chest.place.kind === 'world' ? chest.place : { x: 50, y: 50 };
    const weak = s.person(1, 'Wy', at.x, at.y + 2, { [MAGERY]: 69 });
    assert.ok(
      withLuck(0, () => s.cast(weak, 23, chest)).includes(
        'My spell does not seem to have an effect on that lock.',
      ),
    );
    assert.equal(prop(chest, 'locked'), true);
    const able = s.person(2, 'Ab', at.x, at.y + 2, { [MAGERY]: 70 });
    assert.ok(withLuck(0, () => s.cast(able, 23, chest)).includes('The lock gives way.'));
    assert.equal(prop(chest, 'locked'), undefined);
  });

  test('opened, it springs its trap, is a treasure chest, is gone two to six minutes on, and another is made as the point waits', async (t) => {
    const real = Date.now;
    let ahead = 0;
    t.mock.method(Date, 'now', () => real() + ahead);
    const { s, spawns, standing, chests } = await dungeon([
      point({ id: 'shame', entries: [{ kind: 'treasurelevel2', max: 1 }] }),
    ]);
    spawns.generate();
    const chest = standing()[0]!;
    const locks = s.world.services.get('locks') as unknown as {
      unlock(chest: unknown): void;
    };
    locks.unlock(s.scripts.thing(chest));
    const at = chest.place.kind === 'world' ? chest.place : { x: 50, y: 50 };
    const looter = s.person(1, 'Lu', at.x, at.y + 1);
    assert.equal(typeof prop(chest, 'trap'), 'number', 'trapped');
    const before = looter.hits;
    s.scripts.use(looter, chest);
    assert.ok(looter.hits < before, 'the trap goes off in their face');
    assert.equal(prop(chest, 'trap'), undefined, 'once');
    assert.equal(s.scripts.thing(chest).givenName, 'a treasure chest');
    assert.ok(
      s.events.some((one) => one.type === 'treasure-chest.opened' && one.data['level'] === 2),
    );
    assert.equal(chests.status().opened, 1);
    ahead += 7 * 60_000;
    s.clock.advance(6000);
    assert.equal(s.world.items.get(chest.serial), undefined, 'gone, with what was in it');
    assert.equal(standing().length, 0);
    ahead += 11 * 60_000;
    s.clock.advance(6000);
    assert.equal(standing().length, 1, 'another, as the point waits');
    assert.notEqual(standing()[0]!.serial, chest.serial);
  });

  test('a keg or a barrel of the second level is a chest for its lock and trap; Remove Trap takes the trap off', async () => {
    const { s, spawns, standing } = await dungeon([
      point({ id: 'covetous', range: 3, entries: [{ kind: 'treasurelevel2', max: 6 }] }),
    ]);
    spawns.generate();
    assert.equal(standing().length, 6);
    const spots = new Set(
      standing().map((chest) =>
        chest.place.kind === 'world' ? `${chest.place.x},${chest.place.y}` : '',
      ),
    );
    assert.equal(spots.size, 6, 'each at a spot of its own');
    const keg = standing()[0]!;
    s.world.items.setItemId(keg, 0x0e7f);
    const locks = s.world.services.get('locks') as unknown as {
      isChest(thing: unknown): boolean;
      unlock(chest: unknown): void;
    };
    assert.equal(locks.isChest(s.scripts.thing(keg)), true);
    locks.unlock(s.scripts.thing(keg));
    const at = keg.place.kind === 'world' ? keg.place : { x: 50, y: 50 };
    const rogue = s.person(1, 'Ro', at.x, at.y + 1, {
      [REMOVE_TRAP]: 100,
      [LOCKPICKING]: 50,
      [DETECTING_HIDDEN]: 50,
    });
    assert.equal(typeof prop(keg, 'trap'), 'number', 'trapped');
    s.skills.use(rogue, REMOVE_TRAP);
    s.pick(rogue, keg);
    assert.equal(s.clilocs(rogue).at(-1), 502377, 'You successfully render the trap harmless');
    assert.equal(prop(keg, 'trap'), undefined);
  });

  test("a point of an era gone is not kept; staff see each point's chests as a spawner, and take it away", async () => {
    const { spawns, chests, standing } = await dungeon(
      [
        point({ id: 'old', until: 'hs', entries: [{ kind: 'treasurelevel4', max: 1 }] }),
        point({
          id: 'new',
          x: 30,
          since: 'hs',
          entries: [
            { kind: 'treasurelevel4', max: 1 },
            { kind: 'treasurelevel1h', max: 1 },
          ],
        }),
      ],
      'hs',
    );
    spawns.generate();
    assert.equal(standing().length, 2);
    assert.deepEqual(
      chests
        .spawners()
        .map((one) => [one.id, one.count, one.standing])
        .sort(),
      [
        ['chests:new:treasurelevel1h', 1, 1],
        ['chests:new:treasurelevel4', 1, 1],
      ],
    );
    assert.equal(chests.removeSpawn('chests:new:treasurelevel4'), true);
    assert.equal(standing().length, 1);
    assert.equal(chests.removeSpawn('chests:nowhere'), false);
    assert.ok(spawns.remove() >= 1);
    assert.equal(standing().length, 0, 'taken away with the spawns');
  });
});

describe("the regions' own spawns: the farmers' fields", () => {
  test('wheat is planted within its field, picked into a sheaf, stands as stubble, and grows again', async (t) => {
    const real = Date.now;
    let ahead = 0;
    t.mock.method(Date, 'now', () => real() + ahead);
    const s = scene();
    await s.scripts.load(null);
    assert.deepEqual(s.scripts.errors, []);
    // One field, moved where the test's small map has room for it.
    const field = REGION_POINTS.find(
      (one) => one.name === 'A Wheatfield in Yew 1' && one.map === 0,
    )!;
    const area = {
      x1: 40,
      y1: 40,
      x2: 40 + field.area.x2 - field.area.x1,
      y2: 40 + field.area.y2 - field.area.y1,
    };
    const regions = s.world.services.get('region-spawns') as unknown as {
      spawnPoints(): unknown[];
    };
    regions.spawnPoints = () => [{ ...field, x: 48, y: 48, area }];
    s.world.content = { ...s.world.content, spawns: [] };
    const spawns = s.world.services.get('world-spawns') as unknown as Spawns;
    spawns.generate();
    const plants = (): ItemRecord[] =>
      [...s.world.items.all()].filter((item) => item.data?.kind === 'wheat plant');
    assert.equal(plants().length, 5);
    for (const plant of plants()) {
      assert.ok(plant.place.kind === 'world');
      assert.ok(
        plant.place.x >= 40 && plant.place.x < 56 && plant.place.y >= 40 && plant.place.y < 56,
      );
      assert.ok(plant.itemId >= 0x0c55 && plant.itemId <= 0x0c58);
    }
    const plant = plants()[0]!;
    const at = plant.place.kind === 'world' ? plant.place : { x: 0, y: 0 };
    const farmer = s.person(1, 'Fa', at.x, at.y + 1);
    s.scripts.use(farmer, plant);
    assert.ok([0x0dae, 0x0daf].includes(plant.itemId), 'stubble');
    assert.equal(
      [...s.world.items.all()].filter(
        (item) => item.itemId === 0x1ebd && item.place.kind === 'world',
      ).length,
      1,
      'a sheaf of wheat on the ground',
    );
    // Another grows in its place within thirty seconds, while the picked one stands out its five minutes.
    ahead += 35_000;
    s.clock.advance(6000);
    assert.equal(plants().filter((one) => !prop(one, 'pickedAt')).length, 5);
    assert.ok(s.world.items.get(plant.serial), 'the picked one still stands');
    const crops = s.world.services.get('crops') as unknown as {
      spawners(): { id: string; kind: string; count: number; standing: number }[];
    };
    assert.deepEqual(
      crops.spawners().map((one) => [one.kind, one.count, one.standing]),
      [['farmablewheat', 5, 5]],
    );
  });

  test("every field is on Felucca, and on Trammel from the Second Age's split", () => {
    const felucca = REGION_POINTS.filter((one) => one.map === 0);
    const trammel = REGION_POINTS.filter((one) => one.map === 1);
    assert.equal(felucca.length, trammel.length);
    assert.ok(felucca.every((one) => !('since' in one)));
    assert.ok(trammel.every((one) => 'since' in one && one.since === 'uor'));
    const kinds = new Set(REGION_POINTS.map((one) => one.entries[0]!.kind));
    assert.deepEqual([...kinds].sort(), [
      'farmablecabbage',
      'farmablecarrot',
      'farmablecotton',
      'farmableonion',
      'farmableturnip',
      'farmablewheat',
    ]);
  });
});
