import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Creature, Thing } from '../src/scripting/index.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import type { TileData } from '../src/world/tile-data.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { answerGump } from '../src/world/interaction.ts';
import { scene, withLuck } from './support/scene.ts';
import { testTerrain } from './support/terrain.ts';

/**
 * Endless Journey's treasure hunting, as Publish 105 "Forgotten Treasures"
 * (18 June 2019) remade it: five levels each leading to a profession's
 * treasure, chests of a quality by Cartography, their locks, the grubber,
 * the trap only Remove Trap takes apart with its Ancient Chest Guardians,
 * what the chests hold, the trap training kits; and the earlier eras' maps
 * and Unlock as they were.
 */

const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const SHOVEL = 0x0f39;
const LOCKPICK = 0x14fc;
const SPELL = { unlock: 23, removeTrap: 14, telekinesis: 21 };
const REMOVE_TRAP = skill('Remove Trap');

interface Hunts {
  make(
    into: Thing,
    level: number,
    facet: number,
    options?: { ej?: boolean; eodon?: boolean; package?: string },
  ): Thing | undefined;
  decode(map: Thing, by: Being): void;
  open(map: Thing, by: Being): void;
  beginDig(map: Thing, by: Being): void;
  thingMenu(viewer: Being, thing: Thing): { cliloc: number; run: () => void }[];
  status(): {
    forgotten: boolean;
    deepest: number;
    levels: string[];
    disarming: { by: string; level: number }[];
    ancientGuardians: number;
    kitPrice: number | null;
  };
  facetLine(map: Thing): number;
}
interface Forgotten {
  fill(
    chest: Thing,
    how: { level: number; package: string; quality: string; facet: number; eodon: boolean },
    finder: Being,
  ): void;
  spawn(
    level: number,
    at: { map: number; x: number; y: number; z: number },
    eodon: boolean,
    guardian: boolean,
  ): Creature | undefined;
}
interface Locks {
  isLocked(chest: Thing): boolean;
  isTrapped(chest: Thing): boolean;
  open(chest: Thing, by: Being): boolean;
  pick(chest: Thing, by: Being, tool: Thing): boolean;
  unlock(chest: Thing): void;
  refused(chest: Thing, by: Being, act: 'open' | 'pick' | 'unlock' | 'untrap'): boolean;
}

/** The test client's tiledata, with Publish 105's chests and bags as containers and the imbuing ingredients piling. */
function withNewArt(base: TileData): TileData {
  const containers = new Set([0xa304, 0xa306, 0xa308, 0xa32f, 0xa331, 0xa333]);
  const piles = new Set([0x571c, 0x1767, 0x1765, 0x1bf2]);
  return new Proxy(base, {
    get(target, key) {
      if (key === 'itemFlag')
        return (id: number) =>
          containers.has(id) ? 0x200000 : piles.has(id) ? 0x800 : target.itemFlag(id);
      const value = Reflect.get(target, key) as unknown;
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
}

/** Every creature the tables may bring up at a Cache on Britannia and a Stash, as skeletons of their names. */
const STAND_INS = [
  'bloodelemental',
  'daemon',
  'dreadspider',
  'eldergazer',
  'lichlord',
  'ogrelord',
  'poisonelemental',
  'mongbat',
  'ratman',
  'headlessone',
  'skeleton',
  'zombie',
];

async function hunt(era: 'ej' | 'tol' = 'ej') {
  const s = scene();
  const terrain = testTerrain();
  s.world.tileData = withNewArt(terrain.data);
  s.world.map(0).tiles = terrain.tiles;
  const skeleton = s.world.content.creatures['skeleton']!;
  s.world.content = {
    ...s.world.content,
    treasure: [{ x: 40, y: 30 }],
    creatures: {
      ...s.world.content.creatures,
      ...Object.fromEntries(STAND_INS.map((kind) => [kind, { ...skeleton, name: `a ${kind}` }])),
      // The Valley's Stash: a larva and a tiger, the tiger tameable.
      myrmidexlarvae: { ...skeleton, name: 'a myrmidex larvae' },
      grubber: { ...skeleton, name: 'a grubber' },
      wildtiger: { ...skeleton, name: 'a wild tiger', taming: 95.1 },
    },
  };
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  // Every system started: the locks are watched.
  s.clock.advance(100);
  const service = <T>(name: string): T => s.world.services.get(name) as unknown as T;
  const hunts = service<Hunts>('treasure-maps');
  const locks = service<Locks>('locks');
  const forgotten = service<Forgotten>('forgotten-treasures');
  const being = (m: Mobile): Being => s.scripts.being(m);
  const thing = (record: ItemRecord): Thing => s.scripts.thing(record);
  return { s, hunts, locks, forgotten, service, being, thing };
}

type World = Awaited<ReturnType<typeof hunt>>;

/** A decoded map of a level and profession to (40, 30) on Felucca, in a hunter's pack. */
function mapFor(w: World, hunter: Mobile, level: number, pack = 'warrior'): Thing {
  const map = w.hunts.make(w.being(hunter).pack!, level, 0, { ej: true, package: pack })!;
  assert.ok(map);
  map.set('chest', [40, 30]);
  map.set('decoder', hunter.serial);
  return map;
}

/** Digs the map's chest up from a spot, the dice as said, and gives the chest. */
function dig(
  w: World,
  hunter: Mobile,
  map: Thing,
  from: { x: number; y: number },
  roll = 0,
): Thing {
  if (
    !w.s.world.items
      .childrenOf(w.s.world.items.equippedOn(hunter.serial, 21)!.serial)
      .some((i) => i.itemId === SHOVEL)
  )
    w.s.give(hunter, SHOVEL);
  w.hunts.beginDig(map, w.being(hunter));
  w.s.pick(hunter, from);
  // The chest rises a step a second from the eleventh, at the ground on the twenty-sixth: the dice pinned for that last.
  for (let i = 0; i < 22; i++) w.s.clock.advance(1000);
  withLuck(roll, () => {
    for (let i = 0; i < 6; i++) w.s.clock.advance(1000);
  });
  for (let i = 0; i < 2; i++) w.s.clock.advance(1000);
  const chest = [...w.s.world.items.all()]
    .filter((i) => i.data?.kind === 'treasure chest')
    .sort((a, b) => b.serial - a.serial)[0];
  assert.ok(chest, 'the chest has risen');
  return w.thing(chest);
}

const kinds = (into: Thing): string[] => into.contents().map((one) => one.kind ?? '');
const named = (into: Thing, kind: string): Thing | undefined =>
  into.contents().find((one) => one.kind === kind);
/** Everything that came up about a chest, guardians or not, killed. */
const clearAbout = (w: World, by: Mobile): void =>
  kill(
    w,
    [...w.s.world.mobiles.values()]
      .filter((one) => one.npc && one.hits > 0)
      .map((one) => one.serial),
    by,
  );
const kill = (w: World, serials: readonly number[], by: Mobile): void => {
  for (const serial of serials) {
    const one = w.s.world.mobiles.get(serial);
    if (one && one.hits > 0) w.s.combat.kill(one, by);
  }
};

describe("Publish 105's maps", () => {
  test('a creature carries a map of its old level converted, to a profession, named for it; decoded by the new numbers', async () => {
    const w = await hunt();
    const hunter = w.s.person(1, 'Hunter', 36, 30, { [skill('Cartography')]: 60 });
    const pack = w.being(hunter).pack!;
    const levels = [1, 2, 3, 4, 5, 6, 7].map((old) => w.hunts.make(pack, old, 0)!.data['level']);
    assert.deepEqual(
      levels,
      [1, 2, 2, 3, 3, 4, 5],
      'Stash, Supply, Supply, Cache, Cache, Hoard, Trove',
    );
    const map = w.hunts.make(pack, 2, 0, { ej: true, package: 'mage' })!;
    assert.equal(map.name, "A Tattered Treasure Map Leading to a Mage's Supply");
    assert.equal(map.data['ej'], true);
    assert.equal(w.hunts.facetLine(map), 1041502, 'for somewhere in Felucca');
    // A Supply takes 70: at 60 it is too difficult, and not tried.
    withLuck(0, () => w.hunts.decode(map, w.being(hunter)));
    assert.equal(w.s.clilocs(hunter).at(-1), 503013);
    assert.equal(map.data['decoder'], undefined);
    // A Stash may be tried from below: at 20, a chance from 17.
    const stash = w.hunts.make(pack, 1, 0, { ej: true, package: 'artisan' })!;
    w.s.world.mobiles.get(hunter.serial)!.skills[skill('Cartography')] = 200;
    withLuck(0, () => w.hunts.decode(stash, w.being(hunter)));
    assert.equal(stash.data['decoder'], hunter.serial);
    assert.equal(stash.name, "A Treasure Map Leading to an Artisan's Stash");
    assert.equal(stash.data['blessed'], true);
    assert.ok(
      Number(stash.data['resetAt']) > Date.now() + 29 * 24 * 3600 * 1000,
      'its spot holds thirty days',
    );
    const status = w.hunts.status();
    assert.equal(status.forgotten, true);
    assert.equal(status.deepest, 5);
    assert.deepEqual(status.levels, ['Stash', 'Supply', 'Cache', 'Hoard', 'Trove']);
    assert.equal(status.kitPrice, 99375);
  });

  test('a decoded spot thirty days old is tattered again, its treasure somewhere new', async () => {
    const w = await hunt();
    const hunter = w.s.person(1, 'Hunter', 36, 30, { [skill('Cartography')]: 100 });
    const map = mapFor(w, hunter, 2);
    map.set('blessed', true);
    map.set('resetAt', Date.now() - 1);
    w.hunts.open(map, w.being(hunter));
    assert.equal(map.data['decoder'], undefined);
    assert.equal(map.data['blessed'], undefined);
    assert.match(map.name, /^A Tattered Treasure Map Leading to a Warrior's Supply$/);
  });

  test("the world's maps of before are converted as it comes to Endless Journey; a completed one is left", async () => {
    const w = await hunt('tol');
    const hunter = w.s.person(1, 'Hunter', 36, 30);
    const pack = w.being(hunter).pack!;
    const six = w.hunts.make(pack, 6, 0)!;
    const seven = w.hunts.make(pack, 7, 0)!;
    const done = w.hunts.make(pack, 3, 0)!;
    done.set('completed', true);
    const before = done.name;
    w.s.world.setEra('ej', { by: 'a test', backup: null });
    await w.s.scripts.load(null);
    assert.equal(w.thing(w.s.world.items.get(six.serial)!).data['level'], 4, 'a Hoard');
    assert.equal(w.thing(w.s.world.items.get(seven.serial)!).data['level'], 5, 'a Trove');
    assert.ok(
      ['artisan', 'assassin', 'mage', 'ranger', 'warrior'].includes(
        String(w.thing(w.s.world.items.get(six.serial)!).data['package']),
      ),
    );
    assert.equal(
      w.thing(w.s.world.items.get(done.serial)!).data['level'],
      3,
      'the completed one is left',
    );
    assert.equal(w.thing(w.s.world.items.get(done.serial)!).name, before);
    assert.ok(w.s.events.some((e) => e.type === 'treasure-maps.converted' && e.data['maps'] === 2));
  });

  test("the Valley of Eodon's maps and guardians", async () => {
    const w = await hunt();
    const hunter = w.s.person(1, 'Hunter', 36, 30);
    const map = w.hunts.make(w.being(hunter).pack!, 1, 0, { ej: true })!;
    map.set('eodon', true);
    assert.equal(w.hunts.facetLine(map), 1158985, 'for somewhere in Eodon');
    // The Valley's Stash brings up its own: a larva, a gorilla, a panther or a wild tiger; the beasts never guardians.
    const at = { map: 0, x: 40, y: 30, z: 0 };
    const larva = withLuck(0, () => w.forgotten.spawn(1, at, true, true));
    assert.ok(larva);
    assert.equal(larva.kind, 'myrmidexlarvae');
    assert.match(larva.name, /\(Guardian\)$/);
    const tiger = withLuck(0.99, () => w.forgotten.spawn(1, at, true, true));
    assert.ok(tiger);
    assert.equal(tiger.kind, 'wildtiger');
    assert.doesNotMatch(tiger.name, /Guardian/, 'one that may be tamed is never a guardian');
    assert.equal(tiger.data['untamable'], undefined);
  });
});

describe("Publish 105's chests", () => {
  test('dug up near enough by Cartography: a gold chest by the dice, locked and trapped by its level, its guardians up', async () => {
    const w = await hunt();
    const hunter = w.s.person(1, 'Hunter', 37, 30, { [skill('Cartography')]: 51 });
    const map = mapFor(w, hunter, 3);
    // Two away with 51 Cartography (no Mining at all) will do.
    const chest = dig(w, hunter, map, { x: 38, y: 30 });
    assert.equal(chest.data['quality'], 'gold');
    assert.equal(chest.graphic, 0xa308, 'a gold chest to look at');
    assert.equal(chest.data['package'], 'warrior');
    assert.equal(chest.data['lockStrength'], 74, "a Cache's lock, from 84 Lockpicking");
    assert.equal(chest.data['lockHardest'], 124);
    assert.equal(chest.data['trap'], 125);
    assert.equal(chest.data['trapLevel'], 5);
    const guardians = chest.data['guardians'] as number[];
    assert.equal(guardians.length, 4, 'four, all guardians, by the dice');
    for (const serial of guardians) {
      const one = w.s.world.mobiles.get(serial)!;
      assert.match(one.name, /\(Guardian\)$/);
      assert.equal(w.being(one).data['untamable'], true);
    }
    assert.match(map.name, /^A Treasure Map Leading to a Warrior's Cache$/);
    assert.ok(w.s.events.some((e) => e.type === 'treasure.dug' && e.data['level'] === 3));
    // What it holds: its bags, arms of a warrior, a map a level deeper by the dice.
    const gold = named(chest, 'bag of gold')!;
    assert.ok(gold);
    const coins = gold.contents().reduce((sum, one) => sum + one.amount, 0);
    assert.equal(coins, 30000, "a Cache's least, by the dice");
    assert.ok(gold.contents().every((one) => one.amount <= 20000));
    const gems = named(chest, 'bag of gems')!;
    const byGem = new Map<number, number>();
    for (const one of gems.contents())
      byGem.set(one.graphic, (byGem.get(one.graphic) ?? 0) + one.amount);
    assert.equal(byGem.size, 9, 'every kind of gem');
    assert.ok(
      [...byGem.values()].every((amount) => amount === 7 + 10),
      'seven, and five more a level',
    );
    const deeper = named(chest, 'treasure map')!;
    assert.equal(deeper.data['level'], 4, 'a Hoard');
    assert.equal(deeper.data['ej'], true);
  });

  test('its guardians are saved: after a restart its lock is not picked while they live', async () => {
    const w = await hunt();
    // The stand-ins built in, as the server's own kinds are, so that they are known as the shard starts again.
    const { creature } = await import('../src/scripting/index.ts');
    for (const kind of STAND_INS)
      w.s.scripts.builtin(
        creature(kind, {
          name: `a ${kind}`,
          bodies: [50],
          hits: [40, 40],
          damage: [3, 7],
          wrestling: 45,
        }),
      );
    const hunter = w.s.person(1, 'Hunter', 37, 30, {
      [skill('Cartography')]: 100,
      [skill('Lockpicking')]: 100,
    });
    const chest = dig(w, hunter, mapFor(w, hunter, 3), { x: 38, y: 30 });
    const guardians = chest.data['guardians'] as number[];
    assert.equal(guardians.length, 4);

    const again = w.s.restart();
    const terrain = testTerrain();
    again.world.tileData = withNewArt(terrain.data);
    again.world.map(0).tiles = terrain.tiles;
    await again.scripts.load(null);
    again.clock.advance(100);
    for (const serial of guardians)
      assert.ok(again.world.mobiles.get(serial)?.dead === false, 'each guardian is there still');
    const back = again.enter(hunter.serial);
    again.world.relocate(back, { map: 0, x: 40, y: 31, z: 0 });
    const kept = again.scripts.thing(again.world.items.get(chest.serial)!);
    const locks = again.world.services.get('locks') as unknown as Locks;
    const pick = again.scripts.thing(again.give(back, LOCKPICK, 5));
    withLuck(0, () => locks.pick(kept, again.scripts.being(back), pick));
    assert.equal(again.clilocs(back).at(-1), 1046448, 'You must first kill the guardians...');
    assert.equal(locks.isLocked(kept), true);
  });

  test('its lock is not picked while its guardians live; a failed pick breaks nothing, and the next brings a grubber', async () => {
    const w = await hunt();
    const hunter = w.s.person(1, 'Hunter', 37, 30, {
      [skill('Cartography')]: 100,
      [skill('Lockpicking')]: 100,
    });
    const chest = dig(w, hunter, mapFor(w, hunter, 3), { x: 38, y: 30 });
    w.s.world.relocate(hunter, { map: 0, x: 40, y: 31, z: 0 });
    const pick = w.thing(w.s.give(hunter, LOCKPICK, 5));
    withLuck(0, () => w.locks.pick(chest, w.being(hunter), pick));
    assert.equal(w.s.clilocs(hunter).at(-1), 1046448, 'You must first kill the guardians...');
    assert.equal(w.locks.isLocked(chest), true);
    kill(w, chest.data['guardians'] as number[], hunter);
    const held = chest.contents().length;
    withLuck(0.99, () => w.locks.pick(chest, w.being(hunter), pick));
    assert.equal(w.locks.isLocked(chest), true, 'it fails');
    assert.equal(chest.contents().length, held, 'and nothing is broken');
    withLuck(0, () => w.locks.pick(chest, w.being(hunter), pick));
    assert.equal(w.locks.isLocked(chest), false);
    assert.equal(chest.contents().length, held - 1, 'a piece of the loot taken');
    const grubber = [...w.s.world.mobiles.values()].find((one) => one.npc?.kind === 'grubber');
    assert.ok(grubber, 'by a grubber');
    assert.ok(w.s.clilocs(hunter).includes(1159062));
    assert.equal(w.being(grubber).pack?.contents().length, 1, 'which carries it');
  });

  test('a trapped chest only says so: opening, Telekinesis and Magic Untrap leave its trap', async () => {
    const w = await hunt();
    const hunter = w.s.person(1, 'Hunter', 37, 30, {
      [skill('Cartography')]: 100,
      [skill('Magery')]: 100,
    });
    const chest = dig(w, hunter, mapFor(w, hunter, 1), { x: 38, y: 30 });
    w.locks.unlock(chest);
    w.s.world.relocate(hunter, { map: 0, x: 40, y: 31, z: 0 });
    assert.equal(w.locks.open(chest, w.being(hunter)), false);
    assert.equal(w.s.clilocs(hunter).at(-1), 1159008);
    assert.equal(w.locks.isTrapped(chest), true);
    const record = w.s.world.items.get(chest.serial)!;
    w.s.cast(hunter, SPELL.telekinesis, record);
    assert.equal(w.locks.isTrapped(chest), true, 'Telekinesis does not set it off');
    w.s.cast(hunter, SPELL.removeTrap, record);
    assert.equal(w.locks.isTrapped(chest), true, 'nor does Magic Untrap take it off');
  });

  test("Remove Trap: the finder's only, kept at every ten seconds, each failure an Ancient Chest Guardian; the chest opens once it is dead", async () => {
    const w = await hunt();
    const hunter = w.s.person(1, 'Hunter', 37, 30, {
      [skill('Cartography')]: 100,
      [REMOVE_TRAP]: 80,
    });
    const other = w.s.person(2, 'Other', 41, 31, { [REMOVE_TRAP]: 100 });
    const chest = dig(w, hunter, mapFor(w, hunter, 1), { x: 38, y: 30 });
    clearAbout(w, hunter);
    w.locks.unlock(chest);
    w.s.world.relocate(hunter, { map: 0, x: 40, y: 31, z: 0 });
    const record = w.s.world.items.get(chest.serial)!;
    w.s.skills.use(other, REMOVE_TRAP);
    w.s.pick(other, record);
    assert.equal(w.s.clilocs(other).at(-1), 1159010, 'That is not your chest!');
    w.s.skills.use(hunter, REMOVE_TRAP);
    w.s.pick(hunter, record);
    assert.ok(
      w.s.clilocs(hunter).includes(1159057),
      'You delicately manipulate the trigger mechanism...',
    );
    assert.equal(w.hunts.status().disarming.length, 1);
    const m = w.s.world.mobiles.get(hunter.serial)!;
    // Hardy enough to live through the trap's fire and the guardian's first blows.
    w.being(hunter).setHitsMax(500);
    const heal = (): void => void (m.hits = m.hitsMax);
    heal();
    const hits = m.hits;
    withLuck(0.99, () => w.s.clock.advance(10_000));
    assert.equal(w.locks.isTrapped(chest), true);
    assert.ok(w.s.world.mobiles.get(hunter.serial)!.hits < hits, 'the trap goes off in their face');
    const ancient = (chest.data['ancientGuardians'] as number[]).map((serial) =>
      w.s.world.mobiles.get(serial)!,
    );
    assert.equal(ancient.length, 1);
    assert.equal(ancient[0]!.name, 'Ancient Chest Guardian');
    assert.equal(ancient[0]!.hue, 1960);
    assert.equal(w.being(ancient[0]!).data['untamable'], true);
    assert.equal(w.hunts.status().ancientGuardians, 1);
    // Held still, so that the hunter lives through the rest.
    w.being(ancient[0]!).setFrozen(true);
    w.being(ancient[0]!).moveTo({ map: 0, x: 10, y: 50, z: 0 });
    // Another failure while it is up brings no other.
    heal();
    withLuck(0.99, () => w.s.clock.advance(10_000));
    assert.equal((chest.data['ancientGuardians'] as number[]).length, 1);
    heal();
    withLuck(0, () => w.s.clock.advance(10_000));
    assert.equal(
      w.locks.isTrapped(chest),
      false,
      `disarmed (told ${w.s.clilocs(hunter).slice(-6).join(', ')}; ${m.hits} hits)`,
    );
    assert.ok(w.s.clilocs(hunter).includes(1159009));
    assert.ok(w.s.events.some((e) => e.type === 'treasure.disarmed'));
    assert.equal(w.hunts.status().disarming.length, 0);
    assert.equal(
      w.locks.open(chest, w.being(hunter)),
      false,
      'not while the Ancient Chest Guardian lives',
    );
    assert.equal(w.s.clilocs(hunter).at(-1), 1046448);
    w.s.combat.kill(ancient[0]!, hunter);
    w.s.clock.advance(100);
    const body = w.s.world.items
      .at(0, ancient[0]!.x, ancient[0]!.y)
      .find((one) => one.itemId === 0x2006);
    assert.ok(body);
    assert.equal(
      w.s.world.items.childrenOf(body.serial).length,
      0,
      'it leaves nothing on its body',
    );
    assert.equal(w.locks.open(chest, w.being(hunter)), true);
  });

  test('at 100 Remove Trap a single try, sure once the chest has been up long enough; too far away and it stops', async () => {
    const w = await hunt();
    const hunter = w.s.person(1, 'Hunter', 37, 30, {
      [skill('Cartography')]: 100,
      [REMOVE_TRAP]: 100,
    });
    const chest = dig(w, hunter, mapFor(w, hunter, 3), { x: 38, y: 30 });
    clearAbout(w, hunter);
    w.locks.unlock(chest);
    w.s.world.relocate(hunter, { map: 0, x: 40, y: 31, z: 0 });
    const record = w.s.world.items.get(chest.serial)!;
    // Up a hundred and eighty seconds for a Cache: sure, whatever the dice.
    chest.set('raisedAt', w.being(hunter).engine.now() - 200);
    w.s.skills.use(hunter, REMOVE_TRAP);
    w.s.pick(hunter, record);
    withLuck(0.99, () => w.s.clock.advance(10_000));
    assert.equal(w.locks.isTrapped(chest), false);
    // Another, left beyond sixteen tiles: it stops.
    chest.remove();
    const map = mapFor(w, hunter, 3);
    // Clear of the first one's dirt.
    map.set('chest', [34, 30]);
    const second = dig(w, hunter, map, { x: 36, y: 30 });
    clearAbout(w, hunter);
    w.locks.unlock(second);
    w.s.world.relocate(hunter, { map: 0, x: 35, y: 31, z: 0 });
    w.s.clock.advance(10_000);
    w.s.skills.use(hunter, REMOVE_TRAP);
    w.s.pick(hunter, w.s.world.items.get(second.serial)!);
    w.s.world.relocate(hunter, { map: 0, x: 35, y: 55, z: 0 });
    withLuck(0, () => w.s.clock.advance(10_000));
    assert.equal(w.s.clilocs(hunter).at(-1), 1159058);
    assert.equal(w.locks.isTrapped(second), true);
  });

  test('Magic Unlock: a Cache with 100 Magery, never a Hoard; earlier, only to the second level', async () => {
    const w = await hunt();
    const mage = w.s.person(1, 'Mage', 40, 31, { [skill('Magery')]: 99 });
    const chestOf = (level: number, ej = true): Thing => {
      const record = w.s.world.items.create(0x0e40, { kind: 'world', map: 0, x: 41, y: 31, z: 0 });
      w.s.world.items.setData(record, { kind: 'treasure chest', props: { level, ej } });
      const chest = w.thing(w.s.world.items.get(record.serial)!);
      w.service<{ lock(chest: Thing, strength: number, hardest?: number): void }>('locks').lock(
        chest,
        50,
        90,
      );
      return chest;
    };
    assert.equal(w.locks.refused(chestOf(3), w.being(mage), 'unlock'), true);
    assert.equal(w.s.clilocs(mage).at(-1), 503099);
    w.s.world.mobiles.get(mage.serial)!.skills[skill('Magery')] = 1000;
    const cache = chestOf(3);
    w.s.cast(mage, SPELL.unlock, w.s.world.items.get(cache.serial)!);
    assert.equal(w.locks.isLocked(cache), false, 'a Cache gives way to 100 Magery');
    assert.equal(w.locks.refused(chestOf(4), w.being(mage), 'unlock'), true, 'a Hoard never');
    // Before Endless Journey: Unlock does nothing to a chest past the second level.
    const old = await hunt('tol');
    const mage2 = old.s.person(1, 'Mage', 40, 31, { [skill('Magery')]: 100 });
    const third = old.s.world.items.create(0x0e40, { kind: 'world', map: 0, x: 41, y: 31, z: 0 });
    old.s.world.items.setData(third, { kind: 'treasure chest', props: { level: 3 } });
    const thing3 = old.thing(old.s.world.items.get(third.serial)!);
    old.service<{ lock(chest: Thing, strength: number): void }>('locks').lock(thing3, 20);
    old.s.cast(mage2, SPELL.unlock, old.s.world.items.get(third.serial)!);
    assert.equal(old.locks.isLocked(thing3), true);
    const second = old.s.world.items.create(0x0e40, { kind: 'world', map: 0, x: 41, y: 32, z: 0 });
    old.s.world.items.setData(second, { kind: 'treasure chest', props: { level: 2 } });
    const thing2 = old.thing(old.s.world.items.get(second.serial)!);
    old.service<{ lock(chest: Thing, strength: number): void }>('locks').lock(thing2, 20);
    // The caster recovered from the first.
    old.s.clock.advance(5000);
    old.s.cast(mage2, SPELL.unlock, old.s.world.items.get(second.serial)!);
    assert.equal(old.locks.isLocked(thing2), false);
  });
});

describe("what Publish 105's chests hold", () => {
  const chestAt = (w: World, x: number): Thing =>
    w.thing(w.s.world.items.create(0xa306, { kind: 'world', map: 0, x, y: 30, z: 0 }));

  test("a Mage's Stash: reagents in their own bag; an Artisan's Stash: one crafting material of its quality", async () => {
    const w = await hunt();
    const finder = w.being(w.s.person(1, 'Finder', 30, 30));
    const mage = chestAt(w, 31);
    withLuck(0.99, () =>
      w.forgotten.fill(
        mage,
        { level: 1, package: 'mage', quality: 'rusty', facet: 0, eodon: false },
        finder,
      ),
    );
    const regs = named(mage, 'bag of reagents')!;
    assert.ok(regs);
    assert.equal(
      regs.contents().reduce((sum, one) => sum + one.amount, 0),
      20,
    );
    assert.deepEqual(
      kinds(mage).filter((kind) => kind.startsWith('bag')),
      ['bag of gold', 'bag of reagents', 'bag of gems'],
    );
    const artisan = chestAt(w, 32);
    withLuck(0.99, () =>
      w.forgotten.fill(
        artisan,
        { level: 1, package: 'artisan', quality: 'gold', facet: 0, eodon: false },
        finder,
      ),
    );
    const verite = artisan
      .contents()
      .filter((one) => one.graphic === 0x1bf2)
      .reduce((sum, one) => sum + one.amount, 0);
    assert.equal(verite, 50, "fifty of the gold chest's last, verite ingots");
    assert.equal(named(artisan, 'bag of reagents'), undefined);
  });

  test("scrolls by level and facet: a Felucca Cache's power scroll by quality, a Trove's transcendence; six arms in a Stash", async () => {
    const w = await hunt();
    const finder = w.being(w.s.person(1, 'Finder', 30, 30));
    const cache = chestAt(w, 31);
    // Luck pinned high: no deeper map, no decoration, no find; the last of the scroll choices, a power scroll.
    withLuck(0.99, () =>
      w.forgotten.fill(
        cache,
        { level: 3, package: 'warrior', quality: 'gold', facet: 0, eodon: false },
        finder,
      ),
    );
    const power = cache.contents().filter((one) => one.kind === 'power scroll');
    assert.equal(power.length, 3, "a Cache's three");
    assert.equal(power[0]!.data['value'], 110, "a gold chest's +10");
    assert.equal(power[0]!.data['skill'], 'Tactics');
    const trove = chestAt(w, 32);
    withLuck(0, () =>
      w.forgotten.fill(
        trove,
        { level: 5, package: 'mage', quality: 'standard', facet: 1, eodon: false },
        finder,
      ),
    );
    const sot = trove.contents().filter((one) => one.kind === 'scroll of transcendence');
    assert.equal(sot.length, 5, "a Trove's five, the dice choosing transcendence");
    assert.equal(sot[0]!.data['value'], 0.1);
    assert.equal(named(trove, 'treasure map'), undefined, 'no map deeper than a Trove');
    const stash = chestAt(w, 33);
    withLuck(0.99, () =>
      w.forgotten.fill(
        stash,
        { level: 1, package: 'ranger', quality: 'rusty', facet: 1, eodon: false },
        finder,
      ),
    );
    const arms = stash
      .contents()
      .filter((one) => !one.kind?.startsWith('bag') && !one.kind?.startsWith('scroll'));
    assert.equal(arms.length, 6);
  });

  test("the finds: a Supply's glasses, a Cache's gargish octopus necklace of a gem; a Supply's decorative minor artifact in a backpack", async () => {
    const w = await hunt();
    const finder = w.being(w.s.person(1, 'Finder', 30, 30));
    const supply = chestAt(w, 31);
    withLuck(0, () =>
      w.forgotten.fill(
        supply,
        { level: 2, package: 'artisan', quality: 'rusty', facet: 1, eodon: false },
        finder,
      ),
    );
    const glasses = named(supply, 'legendary mapmakers glasses')!;
    assert.ok(glasses);
    assert.deepEqual(glasses.data['skillBonuses'], { Cartography: 1 });
    const backpack = supply.contents().find((one) => one.hue === 1278);
    assert.ok(backpack, 'a backpack of its own colour');
    assert.deepEqual(kinds(backpack), ['candelabra of souls']);
    const cache = chestAt(w, 32);
    withLuck(0, () =>
      w.forgotten.fill(
        cache,
        { level: 3, package: 'mage', quality: 'rusty', facet: 1, eodon: false },
        finder,
      ),
    );
    const necklace = named(cache, 'gargish octopus necklace')!;
    assert.ok(necklace);
    assert.equal(necklace.hue, 1928);
    assert.equal(necklace.name, 'star sapphire gargish octopus necklace');
    assert.ok(named(cache, 'decorative hourglass'), "a Mage's decoration");
    const malas = chestAt(w, 33);
    withLuck(0, () =>
      w.forgotten.fill(
        malas,
        { level: 4, package: 'mage', quality: 'rusty', facet: 3, eodon: false },
        finder,
      ),
    );
    assert.ok(named(malas, 'coffin piece'), "Malas's decoration");
  });
});

describe('the trap training kits', () => {
  test('sold by the Collector of Oddities; Remove Trap on the circuit kit gives its grid, the path walked trains the skill', async () => {
    const w = await hunt();
    const trainee = w.s.person(1, 'Trainee', 30, 30, { [REMOVE_TRAP]: 50 });
    const kit = w.being(trainee).give('circuit trap training kit', 1)!;
    assert.ok(kit);
    w.s.scripts.use(trainee, w.s.world.items.get(kit.serial)!);
    assert.equal(w.s.clilocs(trainee).at(-1), 1159008);
    w.s.skills.use(trainee, REMOVE_TRAP);
    w.s.pick(trainee, w.s.world.items.get(kit.serial)!);
    const path = kit.data['path'] as number[];
    assert.equal(kit.data['size'], 9, 'nine nodes below 80');
    const window = 0x5000 + 0x7c31;
    const way = (from: number, to: number): number =>
      to === from - 3 ? 1 : to === from + 1 ? 2 : to === from + 3 ? 3 : 4;
    for (let i = 1; i < path.length; i++) {
      const open = [...trainee.gumps].filter(([, g]) => g.typeId === window).at(-1);
      assert.ok(open, 'its window');
      withLuck(0, () =>
        answerGump(trainee, open[0], window, {
          button: way(path[i - 1]!, path[i]!),
          switches: [],
          text: new Map(),
        }),
      );
    }
    assert.equal(w.s.clilocs(trainee).at(-1), 1159009, 'You successfully disarm the trap!');
    assert.equal(kit.data['path'], undefined, 'a new path the next time');
  });
});
