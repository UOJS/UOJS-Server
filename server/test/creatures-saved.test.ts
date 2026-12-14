import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { creature } from '../src/scripting/index.ts';
import { SqliteStore } from '../src/storage/sqlite-store.ts';
import { World } from '../src/world/world.ts';
import { scene, type Scene } from './support/scene.ts';
import { TEST_MAPS } from './support/terrain.ts';

/**
 * Creatures are saved, as everything else is: after a restart each is where it was, as it was,
 * with what it wore and carried and what its scripts keep about it; but for those made to pass
 * (summoned, called up for a moment), which are gone.
 */

/** What the creatures system offers, as far as these tests ask it. */
interface CreaturesService {
  spawned(id: number): number[];
}

async function started(): Promise<Scene> {
  const s = scene();
  await s.scripts.load(null);
  return s;
}

/** Restarts a scene and waits for its scripts, as the server does. */
async function restarted(s: Scene): Promise<Scene> {
  const again = s.restart();
  await again.scripts.load(null);
  return again;
}

const spot = { map: 0, x: 40, y: 40, z: 0 };

describe('creatures: saved through a restart', () => {
  test('one is put back as it was: where it stood, its hurts, its notes, its title and what it wore', async () => {
    const s = await started();
    const orc = s.scripts.being(s.npcs.spawn('orc', spot, 4)!);
    orc.damage(5);
    orc.data['seen'] = 'the bridge';
    orc.setTitle('the bridge keeper');
    const worn = [...s.world.items.childrenOf(orc.serial)].map((item) => item.serial).sort();
    const { hits, hitsMax, name } = orc;
    s.world.relocate(s.world.mobiles.get(orc.serial)!, { map: 0, x: 42, y: 41, z: 0 });

    const again = await restarted(s);
    const back = again.world.mobiles.get(orc.serial);
    assert.ok(back?.npc, 'the orc is back, under its own serial');
    assert.deepEqual([back.x, back.y], [42, 41], 'where it stood');
    const handle = again.scripts.being(back);
    assert.equal(handle.kind, 'orc');
    assert.equal(handle.name, name);
    assert.equal(handle.hits, hits);
    assert.equal(handle.hitsMax, hitsMax);
    assert.equal(handle.data['seen'], 'the bridge');
    assert.equal(handle.title, 'the bridge keeper');
    assert.deepEqual(
      [...again.world.items.childrenOf(orc.serial)].map((item) => item.serial).sort(),
      worn,
      'what it wore is on it again',
    );
  });

  test("a spawner's creatures are its own again, and it makes no more than its count", async () => {
    const s = await started();
    const spawner = s.world.addSpawner({
      kind: 'chicken',
      count: 3,
      map: 0,
      x: 30,
      y: 30,
      z: 0,
      range: 3,
      respawnSeconds: 30,
    });
    s.clock.advance(3_000);
    const creatures = () => s.world.services.get('creatures') as unknown as CreaturesService;
    const before = creatures().spawned(spawner.id).sort();
    assert.equal(before.length, 3);

    const again = await restarted(s);
    again.clock.advance(5_000);
    const service = again.world.services.get('creatures') as unknown as CreaturesService;
    assert.deepEqual(service.spawned(spawner.id).sort(), before, 'the same three, and only them');
  });

  test('what passes is not saved: made so, or summoned; nor what it wore', async () => {
    const s = await started();
    const passing = s.npcs.spawn('orc', spot, 4, undefined, { passing: true })!;
    const passingItems = [...s.world.items.childrenOf(passing.serial)].map((item) => item.serial);
    const summoned = s.scripts.being(s.npcs.spawn('orc', { ...spot, x: 44 }, 4)!);
    summoned.setSummoned(true);
    const kept = s.npcs.spawn('orc', { ...spot, x: 46 }, 4)!;

    const again = await restarted(s);
    assert.equal(again.world.mobiles.get(passing.serial), undefined);
    assert.equal(again.world.mobiles.get(summoned.serial), undefined);
    assert.ok(again.world.mobiles.get(kept.serial));
    for (const serial of passingItems) assert.equal(again.world.items.get(serial), undefined);
    assert.deepEqual([...again.world.items.childrenOf(summoned.serial)], []);
  });

  test('one taken out of the world is not back; one made afterwards takes no saved serial', async () => {
    const s = await started();
    const gone = s.npcs.spawn('orc', spot, 4)!;
    const stays = s.npcs.spawn('orc', { ...spot, x: 44 }, 4)!;
    s.clock.advance(2_000);
    s.npcs.remove(gone);

    const again = await restarted(s);
    assert.equal(again.world.mobiles.get(gone.serial), undefined);
    assert.deepEqual([...again.world.items.childrenOf(gone.serial)], []);
    const made = again.npcs.spawn('orc', { ...spot, x: 48 }, 4)!;
    assert.ok(made.serial > stays.serial, 'a new creature has a serial past those saved');
  });

  test("no serial is given twice, even a creature's that was not saved", async () => {
    const s = await started();
    const passing = s.npcs.spawn('orc', spot, 4, undefined, { passing: true })!;
    const again = await restarted(s);
    const made = again.npcs.spawn('orc', { ...spot, x: 48 }, 4)!;
    assert.ok(made.serial > passing.serial);
  });

  test('what was laid on it for a while goes, unless it keeps its own end still to come', async () => {
    const s = await started();
    const orc = s.scripts.being(s.npcs.spawn('orc', spot, 4)!);
    orc.data['laid psychic attack'] = { spellDamage: -15 };
    orc.data['laid aura'] = { resist: 5, ends: s.loop.now() / 1000 + 600 };
    orc.data['laid howl'] = { resist: 5, ends: s.loop.now() / 1000 - 1 };
    const again = await restarted(s);
    const data = again.scripts.being(again.world.mobiles.get(orc.serial)!).data;
    assert.equal(data['laid psychic attack'], undefined);
    assert.equal(data['laid howl'], undefined);
    assert.ok(data['laid aura']);
  });

  test("the game's clock runs on from where it stood", async () => {
    const s = await started();
    s.clock.advance(90_000);
    const before = s.loop.now();
    const again = await restarted(s);
    assert.ok(again.loop.now() >= before, `${again.loop.now()} is not before ${before}`);
    again.clock.advance(1_000);
    assert.ok(again.loop.now() >= before + 1_000);
  });

  test('a kind is told it was put back (onRestore), and not that it was made (onSpawn)', async () => {
    const said: string[] = [];
    const kind = creature('restoredbeast', {
      name: 'a restored beast',
      bodies: [5],
      hits: [20, 20],
      damage: [1, 2],
      wrestling: 20,
      onSpawn: () => void said.push('spawn'),
      onRestore: (self) => void said.push(`restore ${String(self.data['note'])}`),
    });
    const s = scene();
    s.scripts.builtin(kind);
    await s.scripts.load(null);
    const beast = s.scripts.being(s.npcs.spawn('restoredbeast', spot, 2)!);
    beast.data['note'] = 'kept';
    assert.deepEqual(said, ['spawn']);

    // The kind is built in, and so there again as the restarted server starts.
    const again = await restarted(s);
    assert.ok(again.world.mobiles.get(beast.serial));
    assert.deepEqual(said, ['spawn', 'restore kept']);
  });
});

describe('creatures: what changes is saved as it changes', () => {
  test('one creature with non-JSON script data leaves the last good record and other changes save', async () => {
    const s = await started();
    const sound = s.scripts.being(s.npcs.spawn('orc', { ...spot, x: 42 }, 4)!);
    const orc = s.scripts.being(s.npcs.spawn('orc', spot, 4)!);
    const note: { value: number | bigint } = { value: 1 };
    orc.data['note'] = note;
    const store = SqliteStore.open(':memory:');
    try {
      store.flush(s.world);
      note.value = 2n;
      sound.data['note'] = 'still saved';
      s.world.creatureKeeper!.check(true);
      store.flush(s.world);
      assert.match(store.problems.join('\n'), new RegExp(`creature ${orc.serial}.*BigInt`));
      const read = () => {
        const world = new World(TEST_MAPS);
        store.load(world);
        return world.savedCreatures!;
      };
      let saved = read();
      assert.deepEqual(saved.find((one) => one.serial === orc.serial)?.data?.['note'], {
        value: 1,
      });
      assert.equal(saved.find((one) => one.serial === sound.serial)?.data?.['note'], 'still saved');
      note.value = 3;
      s.world.creatureKeeper!.check(true);
      store.flush(s.world);
      saved = read();
      assert.deepEqual(saved.find((one) => one.serial === orc.serial)?.data?.['note'], {
        value: 3,
      });
    } finally {
      store.close();
    }
  });

  test('its notes, its title, its master and a skill each mark it for the save at once; a step or a hurt within the minute', async () => {
    const s = await started();
    const mobile = s.npcs.spawn('orc', spot, 4)!;
    const orc = s.scripts.being(mobile);
    const store = SqliteStore.open(':memory:');
    const marked = (): boolean => s.world.changes.creatures.has(orc.serial);
    const settle = (): void => void store.flush(s.world);
    settle();
    assert.equal(marked(), false);
    /** The seconds of saves until what it did is written; every save until then leaves it out. */
    const writtenAfter = (): number => {
      for (let seconds = 0; seconds <= 61; seconds++) {
        const row = new World(TEST_MAPS);
        settle();
        store.load(row);
        const kept = row.savedCreatures?.find((one) => one.serial === orc.serial);
        if (kept && kept.x === mobile.x && kept.hits === mobile.hits) return seconds;
        s.clock.advance(1000);
      }
      return Infinity;
    };
    s.world.relocate(mobile, { map: 0, x: 41, y: 40, z: 0 }, true);
    assert.equal(marked(), false, 'a step waits its turn');
    assert.ok(writtenAfter() <= 60, 'a step is written within the minute');
    orc.damage(3);
    assert.equal(marked(), false, 'a hurt waits its turn');
    assert.ok(writtenAfter() <= 60, 'a hurt is written within the minute');
    settle();
    orc.data['phase'] = 2;
    assert.ok(marked(), 'a note set');
    settle();
    delete orc.data['phase'];
    assert.ok(marked(), 'a note taken away');
    settle();
    orc.setTitle('the bold');
    assert.ok(marked(), 'its title');
    settle();
    const owner = s.person(1, 'Owner', 40, 41);
    orc.setMaster(owner.serial);
    assert.ok(marked(), 'its master');
    settle();
    s.world.relocate(mobile, { map: 0, x: 42, y: 40, z: 0 }, true);
    assert.ok(marked(), 'a step of a pet');
    settle();
    orc.setSkill('wrestling', 77);
    assert.ok(marked(), 'a skill');
    settle();
    // The same again is no change.
    s.world.relocate(mobile, { map: 0, x: 42, y: 40, z: 0 }, true);
    assert.equal(marked(), false);
    // Put somewhere by something else (a ship, a teleporter), it is saved with what put it there.
    const wild = s.npcs.spawn('orc', { ...spot, x: 43 }, 4)!;
    settle();
    s.world.relocate(wild, { map: 0, x: 45, y: 40, z: 0 });
    assert.ok(s.world.changes.creatures.has(wild.serial), 'one put elsewhere');
    settle();
    // A save asked for has every creature as it stands.
    s.world.relocate(wild, { map: 0, x: 46, y: 40, z: 0 }, true);
    assert.equal(s.world.changes.creatures.has(wild.serial), false);
    s.world.creatureKeeper!.settle();
    assert.ok(s.world.changes.creatures.has(wild.serial), 'a save asked for');
    settle();
    // Anything as tough as a boss is written as it is hurt.
    const boss = s.npcs.spawn('orc', { ...spot, x: 44 }, 4)!;
    boss.hitsMax = 5000;
    boss.hits = 5000;
    settle();
    boss.hits = 4000;
    assert.ok(s.world.changes.creatures.has(boss.serial), 'a hurt of a boss');
  });

  test('what changes inside an object in its notes is found by the slow check, and what passes is never marked', async () => {
    const s = await started();
    const orc = s.scripts.being(s.npcs.spawn('orc', spot, 4)!);
    orc.data['ways'] = { home: 1 };
    const store = SqliteStore.open(':memory:');
    store.flush(s.world);
    (orc.data['ways'] as { home: number }).home = 2;
    assert.equal(s.world.changes.creatures.has(orc.serial), false, 'not seen as it is made');
    s.world.creatureKeeper!.check(true);
    assert.ok(s.world.changes.creatures.has(orc.serial), 'found by the check');
    const passing = s.npcs.spawn('orc', { ...spot, x: 44 }, 4, undefined, { passing: true })!;
    store.flush(s.world);
    s.world.relocate(passing, { map: 0, x: 45, y: 40, z: 0 });
    assert.equal(s.world.changes.creatures.has(passing.serial), false);
  });

  test('after a stop with no last look over them all (a crash), each is as it last changed', async () => {
    const s = await started();
    const mobile = s.npcs.spawn('orc', spot, 4)!;
    const orc = s.scripts.being(mobile);
    const store = SqliteStore.open(':memory:');
    store.flush(s.world);
    s.world.relocate(mobile, { map: 0, x: 43, y: 42, z: 0 });
    orc.damage(4);
    orc.data['seen'] = 'the gate';
    const hits = orc.hits;
    // The save of every second, and then nothing more: no look over every creature as a stop gives. Its note has it written now, whole.
    store.flush(s.world);
    const world = new World(TEST_MAPS);
    store.load(world);
    const kept = world.savedCreatures?.find((one) => one.serial === orc.serial);
    assert.ok(kept);
    assert.deepEqual([kept.x, kept.y, kept.hits, kept.data?.['seen']], [43, 42, hits, 'the gate']);
  });
});
