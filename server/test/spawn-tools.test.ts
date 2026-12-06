import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { readGump } from '@uojs/protocol';
import { buildApi, HttpError, type Body } from '../src/admin/admin-api.ts';
import { planGroups } from '../src/admin/spawner-files.ts';
import { spawnersNear } from '../src/world/spawner-near.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { answerGump } from '../src/world/interaction.ts';
import { scene, type Scene } from './support/scene.ts';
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
  const act = async (path: string, body: Body): Promise<Record<string, unknown>> => {
    const done = await api.actions[path]!.run(body, 'gm');
    return typeof done === 'string' ? { message: done } : { message: done.message, ...done.data };
  };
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
  const spawners = () => [...s.world.spawners.values()];
  return { s, read, act, refused, events, spawners };
}

type Exported = {
  format: string;
  version: number;
  spawners: { uid: string; spec: Record<string, unknown> }[];
  groups?: { name: string; notes?: string; entries: unknown[] }[];
};

describe('spawner files carry their spawn groups', () => {
  test('exported with the groups they use; read on another shard, the missing groups are made', async () => {
    const { act, events } = await setUp();
    await act('/api/spawn-groups/save', {
      name: 'Barnyard',
      notes: 'Hens and rabbits',
      entries: [{ kind: 'chicken', weight: 3 }, { kind: 'rabbit' }],
    });
    await act('/api/spawn-groups/save', { name: 'Unused', entries: [{ kind: 'orc' }] });
    await act('/api/spawners/create', {
      x: 30,
      y: 30,
      count: 2,
      range: 2,
      spec: { group: 'Barnyard' },
    });
    await act('/api/spawners/create', { kind: 'rabbit', x: 40, y: 40, count: 1, range: 1 });
    const exported = (await act('/api/spawners/export', {}))['file'] as Exported;
    assert.deepEqual(exported.groups, [
      {
        name: 'Barnyard',
        notes: 'Hens and rabbits',
        entries: [{ kind: 'chicken', weight: 3 }, { kind: 'rabbit' }],
      },
    ]);

    const other = await setUp();
    const dry = await other.act('/api/spawners/import', { file: exported, dryRun: true });
    assert.deepEqual((dry['groups'] as Record<string, unknown>)['made'], ['Barnyard']);
    assert.equal(dry['added'], 2, 'its spawners check against the group it would make');
    assert.deepEqual((await other.read('/api/spawn-groups'))['groups'], [], 'a dry run makes none');
    const done = await other.act('/api/spawners/import', { file: exported });
    assert.equal(done['added'], 2);
    assert.match(String(done['message']), /made the spawn group "Barnyard"/);
    const groups = (await other.read('/api/spawn-groups'))['groups'] as { name: string }[];
    assert.deepEqual(
      groups.map((one) => one.name),
      ['Barnyard'],
    );
    assert.equal(other.spawners().find((one) => one.spec?.group === 'Barnyard')?.kind, 'chicken');
    const imported = other.events.find((one) => one.type === 'spawners.imported');
    assert.deepEqual(imported?.data['groupsMade'], ['Barnyard']);
    assert.equal(imported?.data['by'], 'gm');
    // Read again: the group is the same, nothing is made or changed.
    const again = await other.act('/api/spawners/import', { file: exported });
    assert.deepEqual((again['groups'] as Record<string, unknown>)['same'], ['Barnyard']);
    assert.deepEqual([again['added'], again['changed']], [0, 0]);
    void events;
  });

  test('a group that differs here refuses the import unless told to keep or replace it, with a preview', async () => {
    const { act } = await setUp();
    await act('/api/spawn-groups/save', { name: 'Barnyard', entries: [{ kind: 'chicken' }] });
    await act('/api/spawners/create', {
      x: 30,
      y: 30,
      count: 2,
      range: 2,
      spec: { group: 'Barnyard' },
    });
    const exported = (await act('/api/spawners/export', {}))['file'] as Exported;

    const other = await setUp();
    await other.act('/api/spawn-groups/save', { name: 'Barnyard', entries: [{ kind: 'rabbit' }] });
    // A dry run lists the clash, both sides, and refuses nothing.
    const dry = await other.act('/api/spawners/import', { file: exported, dryRun: true });
    const clashes = (dry['groups'] as { clashes: Record<string, unknown>[] }).clashes;
    assert.equal(clashes.length, 1);
    assert.equal(clashes[0]!['name'], 'Barnyard');
    assert.deepEqual((clashes[0]!['here'] as { entries: unknown }).entries, [{ kind: 'rabbit' }]);
    assert.deepEqual((clashes[0]!['file'] as { entries: unknown }).entries, [{ kind: 'chicken' }]);
    assert.match(String(dry['message']), /differs from this shard's: choose to keep or replace/);

    const [status, words] = await other.refused('/api/spawners/import', { file: exported });
    assert.equal(status, 409);
    assert.match(words, /"Barnyard" differs from this shard's/);
    assert.equal(other.spawners().length, 0, 'nothing was read');
    assert.equal(
      (await other.refused('/api/spawners/import', { file: exported, groupClash: 'mix' }))[0],
      400,
    );

    const kept = await other.act('/api/spawners/import', { file: exported, groupClash: 'keep' });
    assert.deepEqual((kept['groups'] as Record<string, unknown>)['kept'], ['Barnyard']);
    let groups = (await other.read('/api/spawn-groups'))['groups'] as { entries: unknown }[];
    assert.deepEqual(groups[0]!.entries, [{ kind: 'rabbit' }]);
    assert.equal(kept['added'], 1);

    const replaced = await other.act('/api/spawners/import', {
      file: exported,
      groupClash: 'replace',
    });
    assert.deepEqual((replaced['groups'] as Record<string, unknown>)['replaced'], ['Barnyard']);
    groups = (await other.read('/api/spawn-groups'))['groups'] as { entries: unknown }[];
    assert.deepEqual(groups[0]!.entries, [{ kind: 'chicken' }]);
  });

  test("a file's group that will not do is a problem, and the spawners using it are left out", () => {
    const known = (kind: string) => ['orc', 'chicken'].includes(kind);
    const plan = planGroups(
      [
        { name: 'Good', entries: [{ kind: 'orc' }] },
        { name: 'Bad', entries: [{ kind: 'dragonfish' }] },
        { name: 'Good', entries: [{ kind: 'chicken' }] },
        { entries: [{ kind: 'orc' }] },
      ],
      () => undefined,
      known,
    );
    assert.deepEqual(
      plan.made.map((one) => one.name),
      ['Good'],
    );
    assert.deepEqual(plan.problems, [
      { at: 'Spawn group "Bad"', problem: 'Entry 1: there is no creature kind "dragonfish".' },
      { at: 'Spawn group "Good"', problem: 'It is in the file twice.' },
      {
        at: 'Spawn group 4 of the file',
        problem: 'A spawn group needs a name of at most 80 letters.',
      },
    ]);
  });
});

describe('changing many: groups, counts, ranges and moves', () => {
  test('previewed first, then done; a move off the map moves nothing', async () => {
    const { act, refused, events, spawners } = await setUp();
    await act('/api/spawn-groups/save', { name: 'Barnyard', entries: [{ kind: 'rabbit' }] });
    for (const x of [30, 40])
      await act('/api/spawners/create', {
        kind: 'chicken',
        x,
        y: 30,
        count: 2,
        range: 1,
        spec: { tags: ['farm'], rects: [{ x1: x - 2, y1: 28, x2: x + 2, y2: 32 }] },
      });
    const filter = { tag: 'farm' };

    const preview = await act('/api/spawners/bulk', {
      filter,
      action: 'group',
      value: 'Barnyard',
      preview: true,
    });
    assert.equal(preview['changed'], 2);
    const first = (preview['changes'] as { before: unknown; after: unknown }[])[0]!;
    assert.deepEqual(first.before, { kind: 'chicken', group: null });
    assert.deepEqual(first.after, { kind: 'rabbit', group: 'Barnyard' });
    assert.ok(
      spawners().every((one) => !one.spec?.group),
      'a preview changes nothing',
    );
    await act('/api/spawners/bulk', { filter, action: 'group', value: 'Barnyard' });
    assert.ok(spawners().every((one) => one.spec?.group === 'Barnyard' && one.kind === 'rabbit'));
    assert.deepEqual(events.filter((one) => one.type === 'spawners.bulk').at(-1)?.data, {
      action: 'group',
      value: 'Barnyard',
      matched: 2,
      changed: 2,
      by: 'gm',
    });
    assert.equal(
      (await refused('/api/spawners/bulk', { filter, action: 'group', value: 'Nowhere' }))[1],
      'There is no spawn group "Nowhere".',
    );
    await act('/api/spawners/bulk', { filter, action: 'group', value: '' });
    assert.ok(spawners().every((one) => one.spec?.group === undefined));

    const counted = await act('/api/spawners/bulk', {
      filter,
      action: 'set-count',
      value: 7,
      preview: true,
    });
    assert.deepEqual((counted['changes'] as { after: unknown }[])[0]!.after, { count: 7 });
    await act('/api/spawners/bulk', { filter, action: 'set-count', value: 7 });
    await act('/api/spawners/bulk', { filter, action: 'set-range', value: 5 });
    assert.deepEqual(
      spawners().map((one) => [one.count, one.range]),
      [
        [7, 5],
        [7, 5],
      ],
    );
    assert.equal(
      (await refused('/api/spawners/bulk', { filter, action: 'set-count', value: 0 }))[1],
      'How many to keep alive ("value") must be a whole number from 1 to 200.',
    );

    const moved = await act('/api/spawners/bulk', {
      filter,
      action: 'move',
      value: { dx: 5, dy: -2 },
      preview: true,
    });
    assert.deepEqual((moved['changes'] as { after: Record<string, unknown> }[])[0]!.after, {
      x: 35,
      y: 28,
      rects: [{ x1: 33, y1: 26, x2: 37, y2: 30 }],
    });
    await act('/api/spawners/bulk', { filter, action: 'move', value: { dx: 5, dy: -2 } });
    assert.deepEqual(
      spawners().map((one) => [one.x, one.y, one.spec?.rects?.[0]?.x1]),
      [
        [35, 28, 33],
        [45, 28, 43],
      ],
    );
    const [status, words] = await refused('/api/spawners/bulk', {
      filter,
      action: 'move',
      value: { dx: -40 },
    });
    assert.equal(status, 400);
    assert.match(words, /would be off the map at -5, 28: nothing was moved/);
    assert.deepEqual(
      spawners().map((one) => one.x),
      [35, 45],
      'neither moved',
    );
  });
});

describe('finding the spawner at a spot', () => {
  test('one whose area covers the spot comes before one that merely stands near', () => {
    const graveyard = {
      id: 1,
      map: 0,
      x: 100,
      y: 100,
      range: 2,
      spec: { rects: [{ x1: 90, y1: 90, x2: 110, y2: 110 }] },
    };
    const henHouse = { id: 2, map: 0, x: 104, y: 104, range: 1 };
    const far = { id: 3, map: 0, x: 200, y: 200, range: 3 };
    const elsewhere = { id: 4, map: 1, x: 103, y: 103, range: 5 };
    const all = [henHouse, graveyard, far, elsewhere];
    // Inside both areas: the hen house covers too, and stands nearer.
    assert.deepEqual(
      spawnersNear(all, { map: 0, x: 104, y: 105 }, 8).map((one) => [one.spawner.id, one.covers]),
      [
        [2, true],
        [1, true],
      ],
    );
    // Inside the graveyard only.
    const inside = spawnersNear(all, { map: 0, x: 92, y: 92 }, 8);
    // The hen house's area is 11 tiles away, and it stands 12 away: too far.
    assert.deepEqual(
      inside.map((one) => [one.spawner.id, one.area, one.distance]),
      [[1, 0, 8]],
    );
    // Near an area's edge, within the tiles asked.
    assert.deepEqual(
      spawnersNear(all, { map: 0, x: 205, y: 200 }, 3).map((one) => [one.spawner.id, one.area]),
      [[3, 2]],
    );
    assert.deepEqual(spawnersNear(all, { map: 0, x: 400, y: 400 }, 8), []);
  });

  test('read through the API, with each one how far, and a spot off the map refused', async () => {
    const { act, read } = await setUp();
    const { id } = (await act('/api/spawners/create', {
      kind: 'chicken',
      x: 30,
      y: 30,
      count: 1,
      range: 4,
    })) as { id: number };
    const near = (await read('/api/spawners/near', { x: '33', y: '31' }))['spawners'] as {
      id: number;
      covers: boolean;
      distance: number;
      status: unknown;
    }[];
    assert.deepEqual(
      near.map((one) => [one.id, one.covers, one.distance]),
      [[id, true, 3]],
    );
    assert.ok(near[0]!.status, 'with what it is doing');
    assert.deepEqual(
      (await read('/api/spawners/near', { x: '50', y: '50', within: '3' }))['spawners'],
      [],
    );
    await assert.rejects(async () => read('/api/spawners/near', { x: '-1', y: '3' }), /"x"/);
  });

  test('tags are listed with how many have each, the most used first', async () => {
    const { act, read } = await setUp();
    for (const tags of [['Farm', 'north'], ['farm'], ['south']])
      await act('/api/spawners/create', {
        kind: 'chicken',
        x: 30,
        y: 30,
        count: 1,
        range: 1,
        spec: { tags },
      });
    assert.deepEqual((await read('/api/spawners/tags'))['tags'], [
      { tag: 'Farm', count: 2 },
      { tag: 'north', count: 1 },
      { tag: 'south', count: 1 },
    ]);
  });

  test('respawning through the API says who did it', async () => {
    const { act, events } = await setUp();
    const { id } = (await act('/api/spawners/create', {
      kind: 'chicken',
      x: 30,
      y: 30,
      count: 1,
      range: 1,
    })) as { id: number };
    await act('/api/spawners/respawn', { id });
    assert.deepEqual(events.find((one) => one.type === 'spawner.respawned')?.data, {
      id,
      by: 'gm',
    });
  });
});

// ---- in the game ----------------------------------------------------------------------------

/** The last window a mobile was sent: its words, and its buttons by label. */
function windowOf(s: Scene, who: Mobile) {
  const packet = [...s.packets(who, 0xdd), ...s.packets(who, 0xb0)].at(-1);
  assert.ok(packet, `${who.name} was sent no window`);
  const g = readGump(packet);
  const parts = [...g.layout.matchAll(/\{ (\w+) ([^}]*) \}/g)].map((m) => ({
    kind: m[1]!,
    args: m[2]!.trim().split(/\s+/).map(Number),
  }));
  const said = (one: { kind: string; args: number[] } | undefined) =>
    one?.kind === 'text'
      ? (g.lines[one.args[3]!] ?? '')
      : one?.kind === 'croppedtext'
        ? (g.lines[one.args[5]!] ?? '')
        : '';
  const buttons = parts.flatMap((one, i) =>
    one.kind === 'button' ? [{ id: one.args[6]!, label: said(parts[i + 1]) }] : [],
  );
  const entries = parts
    .filter((one) => one.kind === 'textentrylimited' || one.kind === 'textentry')
    .map((one) => one.args[5]!);
  return { serial: g.serial, typeId: g.typeId, buttons, entries, text: g.lines.join('\n') };
}

/** Presses the nth button of the last window with that label, with words typed in its first box. */
function press(
  s: Scene,
  who: Mobile,
  label: string,
  options: { typed?: string; nth?: number } = {},
) {
  const w = windowOf(s, who);
  const found = w.buttons.filter((one) => one.label.startsWith(label))[options.nth ?? 0];
  assert.ok(found, `no "${label}" among ${w.buttons.map((b) => b.label).join(', ')}`);
  const text = new Map<number, string>();
  if (options.typed !== undefined && w.entries[0] !== undefined)
    text.set(w.entries[0], options.typed);
  answerGump(who, w.serial, w.typeId, { button: found.id, switches: [], text });
}

async function inGame() {
  const s = scene();
  await s.scripts.load(null);
  const gm = s.person(1, 'Gamemaster', 30, 30);
  gm.accessLevel = 1;
  const groups = () =>
    (
      s.world.services.get('spawn-groups') as unknown as {
        list(): { name: string; notes?: string; entries: unknown[]; usedBy: number }[];
      }
    ).list();
  const place = (more: Record<string, unknown> = {}) =>
    s.world.addSpawner({
      kind: 'chicken',
      count: 3,
      map: 0,
      x: 32,
      y: 32,
      z: 0,
      range: 3,
      respawnSeconds: 30,
      ...more,
    });
  const events: { type: string; data: Record<string, unknown> }[] = [];
  s.world.events.subscribe((event) => events.push({ type: event.type, data: event.data }));
  return { s, gm, groups, place, events };
}

describe('[spawngroup: spawn groups in the game', () => {
  test('a group made, an entry added and changed, its notes set, and deleted when unused', async () => {
    const { s, gm, groups } = await inGame();
    s.scripts.command(gm, '[spawngroup');
    assert.match(windowOf(s, gm).text, /No spawn group yet/);
    press(s, gm, 'New group');
    press(s, gm, '', { typed: 'Barnyard' });
    press(s, gm, '', { typed: 'chicken' });
    assert.deepEqual(groups()[0], { name: 'Barnyard', entries: [{ kind: 'chicken' }], usedBy: 0 });
    let w = windowOf(s, gm);
    assert.match(w.text, /Barnyard/);
    // An unknown kind is refused, with the reason.
    press(s, gm, 'Add an entry');
    press(s, gm, '', { typed: 'hen of gold' });
    assert.equal(s.told(gm).at(-1), 'Not saved: Entry 2: there is no creature kind "hen of gold".');
    press(s, gm, 'Add an entry');
    press(s, gm, '', { typed: 'rabbit' });
    assert.deepEqual(groups()[0]!.entries, [{ kind: 'chicken' }, { kind: 'rabbit' }]);
    // The entry opened at once: its weight set.
    w = windowOf(s, gm);
    assert.match(w.text, /Entry 2 of 2: rabbit/);
    press(s, gm, 'Set', { nth: 2 });
    press(s, gm, '', { typed: '3' });
    assert.deepEqual(groups()[0]!.entries, [{ kind: 'chicken' }, { kind: 'rabbit', weight: 3 }]);
    press(s, gm, 'Up');
    press(s, gm, 'Notes');
    press(s, gm, '', { typed: 'Hens and rabbits' });
    assert.equal(groups()[0]!.notes, 'Hens and rabbits');

    // Used by a spawner, it cannot be deleted.
    const used = s.world.addSpawner({
      kind: 'chicken',
      count: 1,
      map: 0,
      x: 40,
      y: 40,
      z: 0,
      range: 1,
      respawnSeconds: 30,
      spec: { group: 'Barnyard' },
    });
    press(s, gm, 'Delete group');
    assert.match(s.told(gm).at(-1)!, /1 spawner uses the spawn group "Barnyard"/);
    s.world.deleteSpawner(used.id);
    press(s, gm, 'Delete group');
    press(s, gm, '');
    assert.deepEqual(groups(), []);
    assert.equal(s.told(gm).at(-1), 'The spawn group "Barnyard" was deleted.');
  });

  test('[spawngroup <name> opens one, or says there is none', async () => {
    const { s, gm, groups } = await inGame();
    s.scripts.command(gm, '[spawngroup Nowhere');
    assert.equal(s.told(gm).at(-1), 'There is no spawn group "Nowhere". See [spawngroup.');
    (
      s.world.services.get('spawn-groups') as unknown as {
        save(name: string, notes: string | undefined, entries: unknown): string | undefined;
      }
    ).save('Graveyard', undefined, [{ kind: 'orc' }]);
    s.scripts.command(gm, '[spawngroup graveyard');
    assert.match(windowOf(s, gm).text, /Graveyard/);
    assert.equal(groups().length, 1);
  });

  test("[spawneredit makes a new group of a spawner's entries, and has the spawner use it", async () => {
    const { s, gm, groups, place } = await inGame();
    const { id } = place({
      spec: { entries: [{ kind: 'chicken', weight: 2 }, { kind: 'rabbit' }] },
    });
    s.scripts.command(gm, `[spawneredit ${id}`);
    press(s, gm, 'Save as a group');
    press(s, gm, '', { typed: 'Barnyard' });
    assert.deepEqual(groups()[0]?.entries, [{ kind: 'chicken', weight: 2 }, { kind: 'rabbit' }]);
    assert.match(windowOf(s, gm).text, /Have this spawner use it/);
    press(s, gm, '');
    assert.equal(s.world.spawners.get(id)!.spec?.group, 'Barnyard');
    // A name taken is refused.
    const other = place({ x: 50, y: 50, spec: { entries: [{ kind: 'orc' }, { kind: 'rabbit' }] } });
    s.scripts.command(gm, `[spawneredit ${other.id}`);
    press(s, gm, 'Save as a group');
    press(s, gm, '', { typed: 'barnyard' });
    assert.equal(
      s.told(gm).at(-1),
      'There is a spawn group "Barnyard" already: choose another name.',
    );
  });
});

describe('[setspawner and respawning in the game', () => {
  test('[setspawner sets what it did, and the spec by key; what it cannot say points to [spawneredit', async () => {
    const { s, gm, place } = await inGame();
    const { id } = place();
    s.scripts.command(gm, `[setspawner ${id} count=5 range=4 respawn=90`);
    let now = s.world.spawners.get(id)!;
    assert.deepEqual([now.count, now.range, now.respawnSeconds], [5, 4, 90]);
    s.scripts.command(
      gm,
      `[setspawner ${id} name="Hen house" tags=farm,hens min=30 max=60 mode=wave`,
    );
    now = s.world.spawners.get(id)!;
    assert.equal(now.spec?.name, 'Hen house');
    assert.deepEqual(now.spec?.tags, ['farm', 'hens']);
    assert.deepEqual([now.spec?.minDelay, now.spec?.maxDelay, now.spec?.mode], [30, 60, 'wave']);
    s.scripts.command(gm, `[setspawner ${id} off=yes`);
    assert.equal(s.world.spawners.get(id)!.spec?.off, true);
    s.scripts.command(gm, `[setspawner ${id} min=90`);
    assert.equal(s.told(gm).at(-1), 'Not changed: The least wait must be no more than the most.');
    s.scripts.command(gm, `[setspawner ${id} hours=20-4`);
    assert.match(s.told(gm).at(-1)!, /\[spawneredit/);
    s.scripts.command(gm, `[setspawner ${id} creature=rabbit`);
    assert.equal(s.world.spawners.get(id)!.kind, 'rabbit');
    gm.x = 60;
    s.scripts.command(gm, `[setspawner ${id} here`);
    assert.equal(s.world.spawners.get(id)!.x, 60);
    // One of entries: its kind is changed in its window.
    const many = place({ spec: { entries: [{ kind: 'orc' }, { kind: 'rabbit' }] } });
    s.scripts.command(gm, `[setspawner ${many.id} creature=chicken`);
    assert.match(s.told(gm).at(-1)!, /makes several kinds.*\[spawneredit/);
  });

  test('respawning in the game says who did it', async () => {
    const { s, gm, place, events } = await inGame();
    const { id } = place();
    s.scripts.command(gm, `[respawn ${id}`);
    assert.deepEqual(events.find((one) => one.type === 'spawner.respawned')?.data, {
      id,
      by: 'Gamemaster',
    });
  });
});
