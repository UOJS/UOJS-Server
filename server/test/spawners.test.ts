import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { checkSpawnerSpec, type SpawnerSpec } from '../src/world/spawner-spec.ts';
import { scene, withLuck } from './support/scene.ts';

/** A scene with the scripts read, a way to place a spawner, and what it has out and is doing. */
async function setUp(era?: 'ej') {
  const s = scene();
  if (era) s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  const creatures = s.world.services.get('creatures') as unknown as {
    spawnerStatus(id: number): Record<string, unknown> | undefined;
    spawned(id: number): number[];
    respawn(id: number): boolean;
  };
  const place = (
    spec: SpawnerSpec,
    more: { count?: number; range?: number; respawnSeconds?: number; kind?: string } = {},
  ) =>
    s.world.addSpawner({
      kind: more.kind ?? 'chicken',
      count: more.count ?? 4,
      map: 0,
      x: 30,
      y: 30,
      z: 0,
      range: more.range ?? 3,
      respawnSeconds: more.respawnSeconds ?? 30,
      spec,
    });
  const out = (id: number) => creatures.spawned(id);
  const kinds = (id: number) =>
    out(id)
      .map((serial) => {
        const mobile = s.world.mobiles.get(serial);
        return mobile ? s.scripts.being(mobile).kind : 'item';
      })
      .sort();
  const status = (id: number) => creatures.spawnerStatus(id)!;
  const kill = (serial: number) => {
    const mobile = s.world.mobiles.get(serial)!;
    s.scripts.being(mobile).damage(100_000);
  };
  return { s, creatures, place, out, kinds, status, kill };
}

const known = (kind: string, item: boolean) =>
  item ? kind !== 'nothing' : ['chicken', 'rabbit', 'orc'].includes(kind);

describe('spawners: what they are told, checked as it comes in', () => {
  test('a spec is kept as it is to be kept: words trimmed, numbers bounded, unknown kinds refused', () => {
    const checked = checkSpawnerSpec(
      {
        name: '  Orc camp ',
        entries: [
          { kind: 'Orc', weight: 3, max: 4 },
          { kind: 'chicken', weight: 1 },
          { kind: '0x0eed', item: true, max: 2 },
        ],
        minDelay: 10,
        maxDelay: 60,
        mode: 'wave',
        trigger: { range: 8, cooldown: 120, message: 'You hear drums.' },
        sleep: true,
        unknownField: 'dropped',
      },
      known,
    );
    assert.ok('spec' in checked);
    assert.deepEqual(checked.spec, {
      name: 'Orc camp',
      entries: [
        { kind: 'orc', weight: 3, max: 4 },
        { kind: 'chicken' },
        { kind: '0x0eed', item: true, max: 2 },
      ],
      minDelay: 10,
      maxDelay: 60,
      mode: 'wave',
      trigger: { range: 8, cooldown: 120, message: 'You hear drums.' },
      sleep: true,
    });
    const bad = (spec: unknown) => {
      const found = checkSpawnerSpec(spec, known);
      return 'problem' in found ? found.problem : 'none';
    };
    assert.match(bad({ entries: [{ kind: 'dragon' }] }), /no creature kind "dragon"/);
    assert.match(bad({ minDelay: 60, maxDelay: 10 }), /least wait/);
    assert.match(bad({ mode: 'stages', entries: [{ kind: 'orc', stage: 2 }] }), /stage 3/);
    assert.match(bad({ trigger: { range: 99 } }), /from 1 to 30/);
    assert.match(bad({ group: 'nowhere' }), /no spawn group/);
    assert.match(bad({ hours: { from: 20 } }), /start and an end/);
  });
});

describe('spawners: what they make, and when', () => {
  test('several kinds by weight, each kept to its most, and items left lying', async () => {
    const { s, place, kinds, status } = await setUp();
    const spawner = place(
      {
        entries: [
          { kind: 'chicken', max: 1 },
          { kind: 'rabbit', weight: 5, max: 2 },
          { kind: '0x0f7a', item: true, max: 1 },
        ],
      },
      { count: 4 },
    );
    s.clock.advance(10_000);
    assert.deepEqual(kinds(spawner.id), ['chicken', 'item', 'rabbit', 'rabbit']);
    assert.equal(status(spawner.id)['state'], 'full');
    assert.equal(status(spawner.id)['items'], 1);
  });

  test('what it makes is spread over the whole of its range, not bunched at its middle', async () => {
    const { s, place, out } = await setUp();
    const spawner = place({}, { count: 40, range: 12 });
    s.clock.advance(60_000);
    const spots = out(spawner.id).map((serial) => s.world.mobiles.get(serial)!);
    assert.equal(spots.length, 40);
    const far = spots.filter((one) => Math.max(Math.abs(one.x - 30), Math.abs(one.y - 30)) > 6);
    // Picked evenly, three in four of a square of 12 lie further than 6 from its middle; walked to, few would.
    assert.ok(far.length >= 15, `only ${far.length} of 40 further than 6 tiles from the middle`);
  });

  test('one of water places only on water, never ashore; with none in its range, it has nowhere to place', async () => {
    const { s, place, out, status } = await setUp();
    // The sea east of x 30, the shore west of it.
    const engine = s.scripts.engine as unknown as { groundAt: (at: { x: number }) => unknown };
    engine.groundAt = ({ x }) => ({ land: x >= 30 ? 0xa8 : 0x3, fixtures: [] });
    const sea = place({ surface: 'water' }, { count: 12, range: 6 });
    s.clock.advance(60_000);
    const made = out(sea.id).map((serial) => s.world.mobiles.get(serial)!);
    assert.ok(made.length > 0, 'it makes them at sea');
    assert.deepEqual(
      made.filter((one) => one.x < 30).map((one) => one.x),
      [],
      'none ashore',
    );
    engine.groundAt = () => ({ land: 0x3, fixtures: [] });
    const inland = place({ surface: 'water' }, { range: 3 });
    // It tries again every half minute.
    s.clock.advance(5_000);
    assert.equal(out(inland.id).length, 0);
    assert.equal(status(inland.id)['state'], 'unplaceable');
    s.clock.advance(60_000);
    assert.equal(status(inland.id)['state'], 'unplaceable', 'between its tries too');
  });

  test('a pack comes together, round one spot', async () => {
    const { s, place, out } = await setUp();
    const spawner = place(
      {
        entries: [
          { kind: 'orc', pack: 1 },
          { kind: 'orc', pack: 1 },
          { kind: 'orc', pack: 1 },
        ],
        packRange: 1,
      },
      { count: 3, range: 10 },
    );
    s.clock.advance(2_000);
    const spots = out(spawner.id).map((serial) => s.world.mobiles.get(serial)!);
    assert.equal(spots.length, 3, 'the pack came all at once');
    for (const one of spots)
      assert.ok(Math.abs(one.x - spots[0]!.x) <= 2 && Math.abs(one.y - spots[0]!.y) <= 2);
  });

  test('a wait between its least and its most after one is killed, and a kill counted apart from one taken away', async () => {
    const { s, place, out, status, kill } = await setUp();
    const spawner = place({ minDelay: 20, maxDelay: 40 }, { count: 2 });
    s.clock.advance(5_000);
    const [first, second] = out(spawner.id);
    withLuck(0, () => kill(first!));
    s.npcs.remove(s.world.mobiles.get(second!)!);
    s.clock.advance(15_000);
    assert.equal(out(spawner.id).length, 0, 'back before its least wait');
    assert.equal(status(spawner.id)['kills'], 1);
    assert.equal(status(spawner.id)['left'], 1);
    s.clock.advance(30_000);
    assert.equal(out(spawner.id).length, 2);
  });

  test('a wave comes all at once, and again only when the last of it has fallen', async () => {
    const { s, place, out, kill } = await setUp();
    const spawner = place({ mode: 'wave', minDelay: 5, maxDelay: 5 }, { count: 3 });
    s.clock.advance(2_000);
    assert.equal(out(spawner.id).length, 3);
    const [a, b, c] = out(spawner.id);
    kill(a!);
    kill(b!);
    s.clock.advance(20_000);
    assert.equal(out(spawner.id).length, 1, 'refilled before the wave was done');
    kill(c!);
    s.clock.advance(3_000);
    assert.equal(out(spawner.id).length, 0, 'came back before its wait');
    s.clock.advance(5_000);
    assert.equal(out(spawner.id).length, 3);
  });

  test('stages: so many kills of the first bring the next, and it falls back when left unkilled', async () => {
    const { s, place, kinds, out, status, kill } = await setUp();
    const spawner = place(
      {
        mode: 'stages',
        entries: [
          { kind: 'chicken', stage: 0 },
          { kind: 'orc', stage: 1, max: 1 },
        ],
        stages: [{ kills: 2 }, { kills: 1, resetMinutes: 5 }],
        minDelay: 1,
        maxDelay: 1,
      },
      { count: 2 },
    );
    s.clock.advance(3_000);
    assert.deepEqual(kinds(spawner.id), ['chicken', 'chicken']);
    for (const serial of out(spawner.id)) kill(serial);
    s.clock.advance(3_000);
    assert.equal(status(spawner.id)['stage'], 1);
    assert.deepEqual(kinds(spawner.id), ['orc']);
    // Five minutes unkilled: back to the first.
    s.clock.advance(6 * 60_000);
    assert.equal(status(spawner.id)['stage'], 0);
    assert.ok(
      s.world.events
        .since(0)
        .some((e) => e.type === 'spawner.stage' && e.data['reason'] === 'reset'),
    );
  });
});

describe('spawners: every one of them looked at now and then', () => {
  test('a full world is gone round in a minute, a share of it each second, and what went missing unsaid is made again', async () => {
    const { s, place, out } = await setUp();
    const one = place({}, { count: 1 });
    for (let i = 0; i < 600; i++) place({ off: true }, { count: 1 });
    s.clock.advance(3000);
    assert.equal(out(one.id).length, 1);
    // Gone by a way that tells nobody: only the round finds it out.
    const gone = out(one.id)[0]!;
    s.world.mobiles.delete(gone);
    const asked = new Map<number, number>();
    const get = s.world.spawners.get.bind(s.world.spawners);
    s.world.spawners.get = (id) => {
      asked.set(id, (asked.get(id) ?? 0) + 1);
      return get(id);
    };
    let most = 0;
    for (let tick = 0; tick < (65_000 * 2) / 50; tick++) {
      const before = [...asked.values()].reduce((sum, times) => sum + times, 0);
      s.clock.advance(50);
      most = Math.max(most, [...asked.values()].reduce((sum, times) => sum + times, 0) - before);
    }
    assert.equal(asked.size, 601, 'every one of them is looked at');
    assert.ok(most <= 20, `${most} looked at in one tick`);
    assert.equal(out(one.id).length, 1);
    assert.notEqual(out(one.id)[0], gone);
  });
});

describe('spawners: kinds said as people say them, and what cannot be made', () => {
  test('a creature kind with spaces in it is the kind keyed without them; one there is none of says it cannot make it', async () => {
    // The Silver Trader, as Vice vs Virtue places him, from High Seas.
    const { s, place, out, status } = await setUp('ej');
    const spoken = place(
      { entries: [{ kind: 'silver trader' }] },
      { count: 1, kind: 'silver trader' },
    );
    const unknown = place({}, { count: 1, kind: 'no such creature' });
    s.clock.advance(3_000);
    assert.equal(out(spoken.id).length, 1);
    assert.equal(status(unknown.id)['state'], 'cannot make');
    assert.match(String(status(unknown.id)['problem']), /could not be made/);
  });
});

describe('spawners: what keeps them waiting', () => {
  test('a trigger: nothing until a player comes near, then all at once, told; again only once all are gone and it has cooled', async () => {
    const { s, place, out, status, kill } = await setUp();
    const spawner = place(
      { trigger: { range: 5, cooldown: 60, message: 'You hear drums.' }, minDelay: 1, maxDelay: 1 },
      { count: 3 },
    );
    const player = s.person(1, 'Walker', 50, 50);
    s.clock.advance(5_000);
    assert.equal(out(spawner.id).length, 0);
    assert.equal(status(spawner.id)['state'], 'waiting to be set off');
    s.world.relocate(player, { x: 33, y: 30, z: 0 });
    s.clock.advance(2_000);
    assert.equal(out(spawner.id).length, 3);
    assert.ok(s.told(player).includes('You hear drums.'));
    for (const serial of out(spawner.id)) kill(serial);
    s.world.relocate(player, { x: 31, y: 30, z: 0 });
    s.clock.advance(5_000);
    assert.equal(out(spawner.id).length, 0, 'set off again while cooling down');
    assert.equal(status(spawner.id)['state'], 'cooling down');
    s.clock.advance(60_000);
    s.world.relocate(player, { x: 32, y: 30, z: 0 });
    s.clock.advance(2_000);
    assert.equal(out(spawner.id).length, 3);
  });

  test('its hours: out of them, what it made goes and it waits', async () => {
    const { s, place, out, status } = await setUp();
    const hour = new Date().getHours();
    // Hours that are never now, by the server's own clock where the shard says no time zone.
    const away = (hour + 12) % 24;
    const spawner = place({ hours: { from: away * 60, to: ((away + 1) % 24) * 60 } }, { count: 2 });
    s.clock.advance(3_000);
    assert.equal(out(spawner.id).length, 0);
    assert.equal(status(spawner.id)['state'], 'out of hours');
  });

  test('sleeping: full and alone for a while it empties, and fills again when a player comes', async () => {
    const { s, place, out, status } = await setUp();
    const player = s.person(1, 'Walker', 31, 30);
    const spawner = place({ sleep: 10 }, { count: 2 });
    s.clock.advance(3_000);
    assert.equal(out(spawner.id).length, 2);
    s.world.relocate(player, { x: 60, y: 60, z: 0 });
    s.clock.advance(80_000);
    assert.equal(out(spawner.id).length, 0, 'stayed awake with nobody near');
    assert.equal(status(spawner.id)['state'], 'asleep');
    s.world.relocate(player, { x: 33, y: 30, z: 0 });
    s.clock.advance(3_000);
    assert.equal(out(spawner.id).length, 2);
  });

  test('off, and a duration that takes what it made away', async () => {
    const { s, place, out, status } = await setUp();
    const off = place({ off: true }, { count: 2 });
    const brief = place({ duration: 20, minDelay: 600, maxDelay: 600 }, { count: 2 });
    s.clock.advance(5_000);
    assert.equal(out(off.id).length, 0);
    assert.equal(status(off.id)['state'], 'off');
    assert.equal(out(brief.id).length, 2);
    s.clock.advance(20_000);
    assert.equal(out(brief.id).length, 0);
    assert.equal(status(brief.id)['state'], 'waiting');
  });

  test('changed where it is, it makes what it has again; and its spec is saved with it', async () => {
    const { s, place, kinds } = await setUp();
    const spawner = place({}, { count: 2 });
    s.clock.advance(3_000);
    assert.deepEqual(kinds(spawner.id), ['chicken', 'chicken']);
    s.world.changeSpawner(spawner.id, { spec: { entries: [{ kind: 'rabbit' }] } });
    s.clock.advance(3_000);
    assert.deepEqual(kinds(spawner.id), ['rabbit', 'rabbit']);
    const again = s.restart();
    await again.scripts.load(null);
    assert.deepEqual(again.world.spawners.get(spawner.id)?.spec, { entries: [{ kind: 'rabbit' }] });
  });
});
