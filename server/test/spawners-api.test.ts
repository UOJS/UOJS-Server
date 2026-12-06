import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { buildApi, HttpError, type Body } from '../src/admin/admin-api.ts';
import { scene } from './support/scene.ts';
import { testRoles } from './support/roles.ts';

/** A scene with the scripts read, and the panel's reads and actions over it. */
async function setUp() {
  const s = scene();
  await s.scripts.load(null);
  const api = buildApi({
    ctx: {
      world: s.world,
      scripts: s.scripts,
      npcs: s.npcs,
      combat: s.combat,
      accounts: { all: () => [], get: () => undefined },
      sessions: new Map(),
      roles: testRoles({}, undefined, 'gm'),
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
  const read = async (path: string, query: Record<string, string> = {}) =>
    (await api.reads[path]!('gm', new URLSearchParams(query))) as Record<string, unknown>;
  /** An action's data (or its message as `message`). */
  const act = async (path: string, body: Body): Promise<Record<string, unknown>> => {
    const done = await api.actions[path]!.run(body, 'gm');
    return typeof done === 'string' ? { message: done } : { message: done.message, ...done.data };
  };
  /** Why an action was refused: its status and words. */
  const refused = async (path: string, body: Body): Promise<[number, string]> => {
    try {
      await api.actions[path]!.run(body, 'gm');
    } catch (error) {
      if (error instanceof HttpError) return [error.status, error.message];
      throw error;
    }
    assert.fail(`${path} was not refused`);
  };
  const events: { type: string; data: Record<string, unknown> }[] = [];
  s.world.events.subscribe((event) => events.push({ type: event.type, data: event.data }));
  return { s, api, read, act, refused, events };
}

type Row = {
  id: number;
  kind: string;
  count: number;
  spec: Record<string, unknown>;
  status: { state: string; alive: number } | null;
};

describe('spawners in the API: reading them', () => {
  test('listed by a filter a page at a time, each with its spec and what it is doing', async () => {
    const { s, read, act } = await setUp();
    const orcs = await act('/api/spawners/create', {
      x: 30,
      y: 30,
      count: 3,
      range: 4,
      spec: { name: 'Orc camp', tags: ['camp'], entries: [{ kind: 'orc' }] },
    });
    await act('/api/spawners/create', { kind: 'chicken', x: 40, y: 40, count: 2, range: 2 });
    await act('/api/spawners/create', {
      kind: 'rabbit',
      x: 45,
      y: 45,
      count: 1,
      range: 2,
      spec: { off: true, notes: 'For the fair' },
    });
    s.clock.advance(5_000);

    const all = (await read('/api/spawners')) as { total: number; spawners: Row[] };
    assert.equal(all.total, 3);
    const camp = all.spawners[0]!;
    assert.equal(camp.id, orcs['id']);
    // Its kind sums up its entries; it was given a file name and a source.
    assert.equal(camp.kind, 'orc');
    assert.match(String(camp.spec['uid']), /^sp-[0-9a-f]{12}$/);
    assert.equal(camp.spec['source'], 'staff');
    assert.equal(camp.status?.state, 'full');
    assert.equal(camp.status?.alive, 3);

    const ids = async (query: Record<string, string>) =>
      ((await read('/api/spawners', query)) as { spawners: Row[] }).spawners.map((one) => one.kind);
    assert.deepEqual(await ids({ tag: 'CAMP' }), ['orc']);
    assert.deepEqual(await ids({ text: 'fair' }), ['rabbit']);
    assert.deepEqual(await ids({ kind: 'chicken' }), ['chicken']);
    assert.deepEqual(await ids({ state: 'off' }), ['rabbit']);
    assert.deepEqual(await ids({ x: '41', y: '41', range: '2' }), ['chicken']);
    assert.deepEqual(await ids({ source: 'world' }), []);
    assert.deepEqual(await ids({ offset: '1', limit: '1' }), ['chicken']);
    await assert.rejects(async () => read('/api/spawners', { limit: '501' }), /from 0 to 500/);

    const one = (await read('/api/spawner', { id: String(orcs['id']) })) as Row;
    assert.equal(one.spec['name'], 'Orc camp');
    await assert.rejects(
      async () => read('/api/spawner', { id: '99999' }),
      (error) => error instanceof HttpError && error.status === 404,
    );
  });
});

describe('spawners in the API: placing and changing them', () => {
  test('a bad spec is refused with what is wrong, and nothing is placed', async () => {
    const { s, refused } = await setUp();
    assert.deepEqual(
      await refused('/api/spawners/create', {
        x: 30,
        y: 30,
        count: 2,
        range: 2,
        spec: { entries: [{ kind: 'dragonfly' }] },
      }),
      [400, 'Entry 1: there is no creature kind "dragonfly".'],
    );
    assert.deepEqual(
      await refused('/api/spawners/create', {
        kind: 'orc',
        x: 30,
        y: 30,
        count: 2,
        range: 2,
        spec: { minDelay: 60, maxDelay: 10 },
      }),
      [400, 'The least wait must be no more than the most.'],
    );
    assert.deepEqual(await refused('/api/spawners/create', { x: 30, y: 30, count: 2, range: 2 }), [
      400,
      'Say what it makes: a creature "kind", or a spec with entries or a group.',
    ]);
    assert.equal(s.world.spawners.size, 0);
  });

  test('a file name is kept by one spawner only', async () => {
    const { act, refused } = await setUp();
    const first = await act('/api/spawners/create', {
      kind: 'orc',
      x: 30,
      y: 30,
      count: 1,
      range: 2,
      spec: { uid: 'orc-1' },
    });
    const [status, words] = await refused('/api/spawners/create', {
      kind: 'orc',
      x: 32,
      y: 30,
      count: 1,
      range: 2,
      spec: { uid: 'orc-1' },
    });
    assert.equal(status, 409);
    assert.equal(words, `Spawner ${String(first['id'])} already has the file name "orc-1".`);
  });

  test('update replaces the spec, keeping its file name; renaming makes nothing again, new entries do', async () => {
    const { s, act, refused } = await setUp();
    const { id } = (await act('/api/spawners/create', {
      kind: 'chicken',
      x: 30,
      y: 30,
      count: 2,
      range: 3,
    })) as { id: number };
    const uid = s.world.spawners.get(id)!.spec!.uid;
    s.clock.advance(5_000);
    const creatures = s.world.services.get('creatures') as unknown as {
      spawned(id: number): number[];
    };
    const before = creatures.spawned(id);
    assert.equal(before.length, 2);

    // A name and tags only: the same chickens.
    const named = await act('/api/spawners/update', {
      id,
      spec: { name: 'Hen house', tags: ['farm'] },
    });
    assert.doesNotMatch(String(named['message']), /made again/);
    assert.deepEqual(creatures.spawned(id), before);
    assert.deepEqual(s.world.spawners.get(id)!.spec, {
      name: 'Hen house',
      tags: ['farm'],
      uid,
      source: 'staff',
    });

    // Entries: its kind sums them up, and what it has is made again.
    const remade = await act('/api/spawners/update', {
      id,
      count: 120,
      spec: { name: 'Hen house', entries: [{ kind: 'rabbit' }] },
    });
    assert.match(String(remade['message']), /made again/);
    assert.equal(s.world.spawners.get(id)!.kind, 'rabbit');
    assert.equal(s.world.spawners.get(id)!.count, 120);

    assert.deepEqual(await refused('/api/spawners/update', { id, spec: { mode: 'circles' } }), [
      400,
      'Its mode must be steady, wave or stages.',
    ]);
    assert.equal((await refused('/api/spawners/update', { id: 4242, count: 2 }))[0], 404);

    // null clears the spec.
    await act('/api/spawners/update', { id, spec: null });
    assert.equal(s.world.spawners.get(id)!.spec, undefined);
  });

  test('respawn empties a spawner and fills it again at once', async () => {
    const { s, act, refused } = await setUp();
    const { id } = (await act('/api/spawners/create', {
      kind: 'chicken',
      x: 30,
      y: 30,
      count: 2,
      range: 3,
    })) as { id: number };
    s.clock.advance(5_000);
    const creatures = s.world.services.get('creatures') as unknown as {
      spawned(id: number): number[];
    };
    const before = creatures.spawned(id);
    await act('/api/spawners/respawn', { id });
    s.clock.advance(3_000);
    const after = creatures.spawned(id);
    assert.equal(after.length, 2);
    assert.ok(
      after.every((serial) => !before.includes(serial)),
      'new ones',
    );
    assert.equal((await refused('/api/spawners/respawn', { id: 999 }))[0], 404);
  });
});

describe('spawners in the API: many at once', () => {
  test('bulk: a preview changes nothing and says what would; done, it does the same', async () => {
    const { s, act, refused } = await setUp();
    for (const [x, tag] of [
      [30, 'north'],
      [34, 'north'],
      [38, 'south'],
    ] as const)
      await act('/api/spawners/create', {
        kind: 'chicken',
        x,
        y: 30,
        count: 2,
        range: 1,
        respawnSeconds: 60,
        spec: { tags: [tag], minDelay: 10, maxDelay: 20 },
      });
    const filter = { tag: 'north' };
    const preview = await act('/api/spawners/bulk', {
      filter,
      action: 'count',
      value: 1.5,
      preview: true,
    });
    assert.equal(preview['matched'], 2);
    assert.equal(preview['changed'], 2);
    const changes = preview['changes'] as { id: number; before: unknown; after: unknown }[];
    assert.deepEqual(changes[0]?.before, { count: 2 });
    assert.deepEqual(changes[0]?.after, { count: 3 });
    assert.ok(
      [...s.world.spawners.values()].every((one) => one.count === 2),
      'nothing changed',
    );

    const done = await act('/api/spawners/bulk', { filter, action: 'count', value: 1.5 });
    assert.deepEqual(done['changes'], preview['changes']);
    assert.deepEqual(
      [...s.world.spawners.values()].map((one) => one.count),
      [3, 3, 2],
    );

    await act('/api/spawners/bulk', { filter, action: 'delay', value: 2 });
    const first = [...s.world.spawners.values()][0]!;
    assert.deepEqual(
      [first.spec?.minDelay, first.spec?.maxDelay, first.respawnSeconds],
      [20, 40, 120],
    );
    await act('/api/spawners/bulk', {
      filter,
      action: 'swap',
      value: { from: 'chicken', to: 'rabbit' },
    });
    assert.deepEqual(
      [...s.world.spawners.values()].map((one) => one.kind),
      ['rabbit', 'rabbit', 'chicken'],
    );
    await act('/api/spawners/bulk', { filter: {}, action: 'tag', value: 'farm' });
    await act('/api/spawners/bulk', { filter, action: 'untag', value: 'north' });
    assert.deepEqual(
      [...s.world.spawners.values()].map((one) => one.spec?.tags),
      [['farm'], ['farm'], ['south', 'farm']],
    );
    await act('/api/spawners/bulk', { filter: { tag: 'south' }, action: 'off' });
    assert.equal([...s.world.spawners.values()][2]!.spec?.off, true);
    await act('/api/spawners/bulk', { filter: { tag: 'south' }, action: 'on' });
    assert.equal([...s.world.spawners.values()][2]!.spec?.off, undefined);

    assert.equal(
      (await refused('/api/spawners/bulk', { action: 'delete' }))[1],
      'Say which spawners to delete: a bulk delete needs a filter.',
    );
    assert.equal((await refused('/api/spawners/bulk', { filter, action: 'melt' }))[0], 400);
    const gone = await act('/api/spawners/bulk', { filter: { tag: 'south' }, action: 'delete' });
    assert.equal(gone['changed'], 1);
    assert.equal(s.world.spawners.size, 2);
  });

  test('export and import: a round trip, the same file twice changing nothing, a dry run, and removing what is missing', async () => {
    const { s, act } = await setUp();
    const a = (await act('/api/spawners/create', {
      x: 30,
      y: 30,
      count: 3,
      range: 2,
      spec: {
        name: 'Camp',
        tags: ['set'],
        entries: [{ kind: 'orc', weight: 2 }, { kind: 'chicken' }],
      },
    })) as { id: number };
    await act('/api/spawners/create', { kind: 'rabbit', x: 40, y: 40, count: 1, range: 2 });
    // A spawner with no file name, as one placed before files were: given one as it is exported, quietly.
    const old = s.world.addSpawner({
      kind: 'chicken',
      count: 1,
      map: 0,
      x: 44,
      y: 44,
      z: 0,
      range: 1,
      respawnSeconds: 30,
    });

    const exported = (await act('/api/spawners/export', {}))['file'] as {
      format: string;
      version: number;
      spawners: { uid: string; spec: Record<string, unknown> }[];
    };
    assert.equal(exported.format, 'uojs-spawners');
    assert.equal(exported.version, 1);
    assert.equal(exported.spawners.length, 3);
    assert.ok(exported.spawners.every((one) => one.uid && one.uid === one.spec['uid']));
    assert.equal(s.world.spawners.get(old.id)!.spec?.uid, exported.spawners[2]!.uid);
    assert.ok(!('id' in exported.spawners[0]!), 'no shard ids');

    // Read straight back: nothing changes.
    const again = await act('/api/spawners/import', { file: exported });
    assert.deepEqual(
      [again['added'], again['changed'], again['unchanged'], again['removed']],
      [0, 0, 3, 0],
    );

    // Changed on the shard, a dry run says the file would change it back, and does nothing.
    await act('/api/spawners/update', { id: a.id, count: 9 });
    const dry = await act('/api/spawners/import', { file: exported, dryRun: true });
    assert.deepEqual([dry['changed'], dry['unchanged']], [1, 2]);
    assert.deepEqual((dry['changes'] as { fields: string[] }[])[0]?.fields, ['count']);
    assert.equal(s.world.spawners.get(a.id)!.count, 9);
    const back = await act('/api/spawners/import', { file: JSON.stringify(exported) });
    assert.equal(back['changed'], 1);
    assert.equal(s.world.spawners.get(a.id)!.count, 3);
    const twice = await act('/api/spawners/import', { file: exported });
    assert.deepEqual([twice['added'], twice['changed'], twice['unchanged']], [0, 0, 3]);

    // On another shard: all added, then the same file again adds nothing.
    const other = await setUp();
    const fresh = await other.act('/api/spawners/import', { file: exported });
    assert.deepEqual([fresh['added'], fresh['changed']], [3, 0]);
    const kept = [...other.s.world.spawners.values()].find((one) => one.spec?.name === 'Camp')!;
    assert.deepEqual(kept.spec?.entries, [{ kind: 'orc', weight: 2 }, { kind: 'chicken' }]);
    const fresh2 = await other.act('/api/spawners/import', { file: exported });
    assert.deepEqual([fresh2['added'], fresh2['unchanged']], [0, 3]);
    assert.equal(other.s.world.spawners.size, 3);

    // A problem leaves that one out and reads the rest; removeMissing takes away what the file has not.
    const trimmed = {
      ...exported,
      spawners: [
        exported.spawners[0],
        {
          ...exported.spawners[1],
          uid: 'bad',
          spec: { uid: 'bad', entries: [{ kind: 'unicornfish' }] },
        },
      ],
    };
    const result = await other.act('/api/spawners/import', {
      file: trimmed,
      removeMissing: { source: 'staff' },
    });
    assert.deepEqual(result['problems'], [
      { at: 1, problem: 'Entry 1: there is no creature kind "unicornfish".' },
    ]);
    // The rabbit's is kept (it is staff's, but missing); the old chicken has no source and stays.
    assert.equal(result['removed'], 1);
    assert.equal(other.s.world.spawners.size, 2);
  });
});

describe('spawn groups', () => {
  test('saved, used by a spawner, changed (the spawner makes its creatures again), and not deleted while used', async () => {
    const { s, read, act, refused, events } = await setUp();
    assert.deepEqual(
      await refused('/api/spawn-groups/save', {
        name: 'Graveyard',
        entries: [{ kind: 'ghoulie' }],
      }),
      [400, 'Entry 1: there is no creature kind "ghoulie".'],
    );
    assert.deepEqual(await refused('/api/spawn-groups/save', { name: 'Graveyard', entries: [] }), [
      400,
      'A spawn group needs at least one entry.',
    ]);
    await act('/api/spawn-groups/save', {
      name: 'Graveyard',
      notes: 'The undead of a graveyard',
      entries: [{ kind: 'chicken', weight: 3 }, { kind: 'rabbit' }],
    });
    assert.deepEqual(events.filter((one) => one.type.startsWith('spawn-groups.')).at(-1), {
      type: 'spawn-groups.saved',
      data: { name: 'Graveyard', entries: 2, made: true, remade: 0 },
    });

    // An unknown group is refused; a known one is used.
    assert.deepEqual(
      await refused('/api/spawners/create', {
        x: 30,
        y: 30,
        count: 2,
        range: 2,
        spec: { group: 'Crypt' },
      }),
      [400, 'There is no spawn group "Crypt".'],
    );
    const { id } = (await act('/api/spawners/create', {
      x: 30,
      y: 30,
      count: 4,
      range: 2,
      spec: { group: 'Graveyard' },
    })) as { id: number };
    assert.equal(s.world.spawners.get(id)!.kind, 'chicken');
    s.clock.advance(5_000);
    const creatures = s.world.services.get('creatures') as unknown as {
      spawned(id: number): number[];
    };
    const before = creatures.spawned(id);
    assert.equal(before.length, 4);

    const listed = (await read('/api/spawn-groups'))['groups'] as Record<string, unknown>[];
    assert.deepEqual(listed, [
      {
        name: 'Graveyard',
        notes: 'The undead of a graveyard',
        entries: [{ kind: 'chicken', weight: 3 }, { kind: 'rabbit' }],
        usedBy: 1,
      },
    ]);
    const filtered = (await read('/api/spawners', { kind: 'rabbit' })) as { total: number };
    assert.equal(filtered.total, 1, "found by its group's kinds");

    // Changed: what uses it is made again from it.
    const changed = await act('/api/spawn-groups/save', {
      name: 'Graveyard',
      entries: [{ kind: 'orc' }],
    });
    assert.match(String(changed['message']), /The 1 spawner using it makes its creatures again/);
    s.clock.advance(5_000);
    const after = creatures.spawned(id);
    assert.equal(after.length, 4);
    assert.ok(
      after.every((serial) => s.scripts.being(s.world.mobiles.get(serial)!).kind === 'orc'),
    );

    assert.deepEqual(await refused('/api/spawn-groups/delete', { name: 'Graveyard' }), [
      409,
      '1 spawner uses the spawn group "Graveyard": change it first.',
    ]);
    assert.equal((await refused('/api/spawn-groups/delete', { name: 'Crypt' }))[0], 404);
    await act('/api/spawners/delete', { id });
    await act('/api/spawn-groups/delete', { name: 'Graveyard' });
    assert.deepEqual((await read('/api/spawn-groups'))['groups'], []);
    assert.equal(events.at(-1)?.type, 'spawn-groups.removed');
  });
});
