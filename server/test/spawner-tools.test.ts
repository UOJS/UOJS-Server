import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { readGump } from '@uojs/protocol';
import type { Mobile } from '../src/world/mobile.ts';
import { answerGump } from '../src/world/interaction.ts';
import {
  addEntry,
  areaMarks,
  changeField,
  fieldsOf,
  removeEntry,
  sampleView,
  statusLine,
  type SpawnerRow,
} from '../scripts/game/spawner-tools.ts';
import { scene, type Scene } from './support/scene.ts';

/** The last window a mobile was sent, as the client reads it: its words, and its buttons by label with the row each is on. */
function windowOf(s: Scene, who: Mobile) {
  const packet = [...s.packets(who, 0xdd), ...s.packets(who, 0xb0)].at(-1);
  assert.ok(packet, `${who.name} was sent no window`);
  const g = readGump(packet);
  const parts = [...g.layout.matchAll(/\{ (\w+) ([^}]*) \}/g)].map((m) => ({
    kind: m[1]!,
    args: m[2]!.trim().split(/\s+/).map(Number),
  }));
  const words = (one: { kind: string; args: number[] }) =>
    one.kind === 'text'
      ? { x: one.args[0]!, y: one.args[1]!, said: g.lines[one.args[3]!] ?? '' }
      : one.kind === 'croppedtext'
        ? { x: one.args[0]!, y: one.args[1]!, said: g.lines[one.args[5]!] ?? '' }
        : undefined;
  // Where a table starts: its first column's title.
  const tableX = parts.map(words).find((w) => w?.said === 'Setting' || w?.said === 'Kind')?.x ?? 0;
  const buttons = parts.flatMap((one, i) => {
    if (one.kind !== 'button') return [];
    const label = parts[i + 1] ? words(parts[i + 1]!) : undefined;
    const y = label?.y ?? one.args[1]!;
    const rowWords = parts
      .map(words)
      .filter((w) => w !== undefined && w.x >= tableX - 4 && Math.abs(w.y - y) <= 4)
      .sort((a, b) => a!.x - b!.x)[0]?.said;
    return [{ id: one.args[6]!, label: label?.said ?? '', row: rowWords ?? '' }];
  });
  const entries = parts
    .filter((one) => one.kind === 'textentrylimited' || one.kind === 'textentry')
    .map((one) => one.args[5]!);
  return { serial: g.serial, typeId: g.typeId, buttons, entries, text: g.lines.join('\n') };
}

/** Presses a button of the last window by its label (on a row, if said), with words typed in its first box. */
function press(
  s: Scene,
  who: Mobile,
  label: string,
  options: { row?: string; typed?: string } = {},
): void {
  const w = windowOf(s, who);
  const found = w.buttons.find(
    (one) => one.label.startsWith(label) && (options.row === undefined || one.row === options.row),
  );
  assert.ok(
    found,
    `no "${label}"${options.row ? ` on the row "${options.row}"` : ''} among ${w.buttons.map((b) => `${b.label}@${b.row}`).join(', ')}`,
  );
  const text = new Map<number, string>();
  if (options.typed !== undefined && w.entries[0] !== undefined)
    text.set(w.entries[0], options.typed);
  answerGump(who, w.serial, w.typeId, { button: found.id, switches: [], text });
}

async function setUp() {
  const s = scene();
  await s.scripts.load(null);
  const admin = s.person(1, 'Administrator', 30, 30);
  admin.accessLevel = 2;
  const place = (more: Partial<Omit<SpawnerRow, 'id'>> = {}): SpawnerRow & { id: number } =>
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
    }) as SpawnerRow & { id: number };
  const spawner = (id: number) => s.world.spawners.get(id)!;
  return { s, admin, place, spawner };
}

describe('spawner tools: what the window shows and changes, worked out apart from the game', () => {
  test("each page's lines say what it is now and what to type; a plain spawner's one kind is its entry", () => {
    const view = sampleView();
    const make = fieldsOf(view, 'make', 1);
    assert.deepEqual(
      make.map((one) => one.label),
      [
        'Kind',
        'An item',
        'Weight',
        'Most at once',
        'Hue',
        'Name',
        'Title',
        'Pack',
        'Words for its script',
        'Off',
      ],
    );
    assert.equal(make.find((one) => one.label === 'Hue')?.value, '1157 (0x485)');
    // Weight 1 of 3 + 1 + 2 (the chest's 1 counted too): one in seven.
    assert.equal(make.find((one) => one.label === 'Weight')?.value, '1 (14% of the picks)');
    const when = fieldsOf(view, 'when');
    assert.equal(when.find((one) => one.key === 'hours')?.typed, '20:00-04:00');
    assert.equal(when.find((one) => one.key === 'trigger.range')?.value, '8 tiles');
    assert.equal(
      when.find((one) => one.key === 'sleep')?.value,
      'while no player is within 32 tiles',
    );
    assert.match(statusLine(view), /^waiting · 5 of 8 out · 23 killed · next in 42 s$/);
  });

  test('a line changed is the spec as it would be, not yet checked; what cannot be read is refused', () => {
    const plain: SpawnerRow = {
      id: 1,
      kind: 'chicken',
      count: 3,
      map: 0,
      x: 0,
      y: 0,
      z: 0,
      range: 3,
      respawnSeconds: 30,
    };
    assert.deepEqual(changeField(plain, 'count', '12'), { spec: {}, record: { count: 12 } });
    assert.match(
      (changeField(plain, 'count', '900') as { problem: string }).problem,
      /from 1 to 200/,
    );
    // Its one kind becomes its first entry when an entry is changed.
    assert.deepEqual(changeField(plain, 'entry.0.weight', '2.5'), {
      spec: { entries: [{ kind: 'chicken', weight: 2.5 }] },
      record: {},
    });
    assert.deepEqual(changeField(plain, 'hours', '20:00-4 game'), {
      spec: { hours: { from: 1200, to: 240, clock: 'game' } },
      record: {},
    });
    assert.deepEqual(changeField(plain, 'stages', '10, 20 30 1'), {
      spec: { stages: [{ kills: 10 }, { kills: 20, resetMinutes: 30 }] },
      record: {},
    });
    assert.deepEqual(changeField(plain, 'rects', '10 10 20 20; 5,5,6,6'), {
      spec: {
        rects: [
          { x1: 10, y1: 10, x2: 20, y2: 20 },
          { x1: 5, y1: 5, x2: 6, y2: 6 },
        ],
      },
      record: {},
    });
    assert.match(
      (changeField(plain, 'trigger.cooldown', '5') as { problem: string }).problem,
      /how near sets it off first/,
    );
    assert.deepEqual(changeField(plain, 'sleep', '20'), { spec: { sleep: 20 }, record: {} });
    assert.deepEqual(addEntry(plain, 'item 0x0eed'), {
      spec: { entries: [{ kind: 'chicken' }, { kind: '0x0eed', item: true }] },
      record: {},
    });
    assert.match((removeEntry(plain, 0) as { problem: string }).problem, /must make something/);
  });

  test("an area's marks go round its rectangles, or the square of its range", () => {
    const marks = areaMarks({
      id: 1,
      kind: 'chicken',
      count: 1,
      map: 0,
      x: 50,
      y: 50,
      z: 0,
      range: 5,
      respawnSeconds: 30,
    });
    assert.ok(marks.length > 4 && marks.length <= 28, `${marks.length} marks`);
    for (const one of marks)
      assert.ok(
        one.x === 45 || one.x === 55 || one.y === 45 || one.y === 55,
        `${one.x}, ${one.y} is on the edge`,
      );
  });
});

describe('[spawneredit: a spawner in a window', () => {
  test('opens the nearest, shows what it is doing, and sets a line from a box filled in with what it is now', async () => {
    const { s, admin, place, spawner } = await setUp();
    const { id } = place({ spec: { name: 'Hen house' } });
    s.clock.advance(2000);
    s.scripts.command(admin, '[spawneredit');
    let w = windowOf(s, admin);
    assert.match(w.text, /<BIG>Hen house<\/BIG>/);
    assert.match(w.text, new RegExp(`Spawner ${id} · Test 32, 32, 0 · 3 of chicken`));
    assert.match(w.text, /of 3 out · 0 killed/);
    // Refill: How many, set from a box filled in with 3.
    press(s, admin, 'Refill');
    press(s, admin, 'Set', { row: 'How many' });
    assert.match(windowOf(s, admin).text, /Set How many/);
    press(s, admin, '', { typed: '5' });
    assert.equal(s.told(admin).at(-1), 'How many has been set.');
    assert.equal(spawner(id).count, 5);
    w = windowOf(s, admin);
    assert.match(w.text, /5 at most/);
    // A choice: its mode.
    press(s, admin, 'Set', { row: 'Mode' });
    press(s, admin, 'wave');
    assert.equal(spawner(id).spec?.mode, 'wave');
    // What the checker refuses is told, and nothing changes.
    press(s, admin, 'Set', { row: 'Least wait' });
    press(s, admin, '', { typed: '100' });
    press(s, admin, 'Set', { row: 'Most wait' });
    press(s, admin, '', { typed: '50' });
    assert.equal(
      s.told(admin).at(-1),
      'Not changed: The least wait must be no more than the most.',
    );
    assert.equal(spawner(id).spec?.maxDelay, undefined);
    assert.equal(spawner(id).spec?.minDelay, 100);
    // Its name stays as it was through every change.
    assert.equal(spawner(id).spec?.name, 'Hen house');
  });

  test('what it makes: an entry added, opened and changed, an unknown kind refused, one taken out', async () => {
    const { s, admin, place, spawner } = await setUp();
    const { id } = place();
    s.scripts.command(admin, `[spawneredit ${id}`);
    press(s, admin, 'Add an entry');
    press(s, admin, '', { typed: 'dragonish nothing' });
    assert.equal(
      s.told(admin).at(-1),
      'Not changed: Entry 2: there is no creature kind "dragonish nothing".',
    );
    press(s, admin, 'Add an entry');
    press(s, admin, '', { typed: 'orc' });
    assert.deepEqual(spawner(id).spec?.entries, [{ kind: 'chicken' }, { kind: 'orc' }]);
    // Opened at once: its lines.
    let w = windowOf(s, admin);
    assert.match(w.text, /Entry 2 of 2: orc/);
    press(s, admin, 'Set', { row: 'Weight' });
    press(s, admin, '', { typed: '3' });
    assert.deepEqual(spawner(id).spec?.entries?.[1], { kind: 'orc', weight: 3 });
    press(s, admin, 'Up');
    w = windowOf(s, admin);
    assert.match(w.text, /75%/);
    // The first taken out (asked first): its kind follows what it now makes.
    press(s, admin, 'Remove', { row: 'chicken' });
    assert.match(windowOf(s, admin).text, /Take chicken out of what it makes\?/);
    press(s, admin, '');
    assert.deepEqual(spawner(id).spec?.entries, [{ kind: 'orc', weight: 3 }]);
    assert.equal(spawner(id).kind, 'orc');
  });

  test('tools: off and on, bring it here, delete when agreed; a game master changes it too', async () => {
    const { s, admin, place, spawner } = await setUp();
    const { id } = place();
    s.scripts.command(admin, `[spawneredit ${id}`);
    press(s, admin, 'Tools');
    press(s, admin, 'Turn off');
    assert.equal(spawner(id).spec?.off, true);
    press(s, admin, 'Turn on');
    assert.equal(spawner(id).spec?.off, undefined);
    admin.x = 40;
    press(s, admin, 'Bring it here');
    assert.equal(spawner(id).x, 40);
    press(s, admin, 'Set', { row: 'Tags' });
    press(s, admin, '', { typed: 'farm, hens' });
    assert.deepEqual(spawner(id).spec?.tags, ['farm', 'hens']);

    // A game master changes a spawner as on the panel and in the staff tool.
    const gm = s.person(2, 'Gamemaster', 40, 31);
    gm.accessLevel = 1;
    s.scripts.command(gm, `[spawneredit ${id}`);
    assert.doesNotMatch(windowOf(s, gm).text, /may change a spawner/);
    press(s, gm, 'Tools');
    press(s, gm, 'Set', { row: 'Tags' });
    press(s, gm, '', { typed: 'farm' });
    assert.deepEqual(spawner(id).spec?.tags, ['farm']);
    s.scripts.command(gm, `[spawneroff ${id}`);
    assert.equal(spawner(id).spec?.off, true);
    s.scripts.command(gm, `[spawneron ${id}`);
    assert.equal(spawner(id).spec?.off, undefined);

    press(s, admin, 'Delete');
    press(s, admin, '');
    assert.equal(s.told(admin).at(-1), `Spawner ${id} removed.`);
    assert.equal(s.world.spawners.has(id), false);
  });

  test('with none near, a cursor to click near one', async () => {
    const { s, admin, place } = await setUp();
    const { id } = place({ x: 80, y: 80 });
    s.scripts.command(admin, '[spawneredit');
    s.pick(admin, { x: 75, y: 78 });
    assert.match(windowOf(s, admin).text, new RegExp(`Spawner ${id} ·`));
    s.scripts.command(admin, '[spawneredit 99999');
    assert.equal(s.told(admin).at(-1), 'No spawner with that id. See [spawnerfind.');
  });
});

describe('the other spawner commands', () => {
  test('[spawnerfind lists by name, tag or kind, to open or go to; [spawnergo goes', async () => {
    const { s, admin, place } = await setUp();
    const hens = place({ spec: { name: 'Hen house', tags: ['farm'] } });
    place({ kind: 'orc', x: 60, y: 60 });
    s.scripts.command(admin, '[spawnerfind farm');
    let w = windowOf(s, admin);
    assert.match(w.text, /1 spawner has "farm"/);
    assert.match(w.text, new RegExp(`${hens.id}: Hen house`));
    s.scripts.command(admin, '[spawnerfind orc');
    w = windowOf(s, admin);
    assert.match(w.text, /1 spawner has "orc"/);
    press(s, admin, 'Go');
    assert.deepEqual([admin.x, admin.y], [60, 60]);
    s.scripts.command(admin, '[spawnerfind hen');
    press(s, admin, 'Open');
    assert.match(windowOf(s, admin).text, /<BIG>Hen house<\/BIG>/);
    s.scripts.command(admin, `[spawnergo ${hens.id}`);
    assert.deepEqual([admin.x, admin.y], [32, 32]);
    s.scripts.command(admin, '[spawnerfind nothing like it');
    assert.equal(s.told(admin).at(-1), 'No spawner has "nothing like it".');
  });

  test('[respawn here, [spawneroff and [spawneron', async () => {
    const { s, admin, place, spawner } = await setUp();
    const { id } = place();
    s.scripts.command(admin, '[respawn here');
    assert.equal(s.told(admin).at(-1), `Spawner ${id} is being filled again.`);
    s.scripts.command(admin, `[spawneroff ${id}`);
    assert.equal(spawner(id).spec?.off, true);
    s.scripts.command(admin, `[spawneroff ${id}`);
    assert.equal(s.told(admin).at(-1), `Spawner ${id} is off already.`);
    s.scripts.command(admin, '[spawneron here');
    assert.equal(spawner(id).spec?.off, undefined);
    admin.x = 300;
    s.scripts.command(admin, '[respawn here');
    assert.equal(s.told(admin).at(-1), 'There is no spawner within 12 tiles.');
  });

  test('[spawnershow lists those near with how far, and marks their areas for the one who asked alone', async () => {
    const { s, admin, place } = await setUp();
    place();
    place({ kind: 'orc', x: 40, y: 30 });
    place({ x: 200, y: 200 });
    const player = s.person(3, 'Player', 31, 31);
    const effects = (who: Mobile) => s.packets(who, 0xc0).length + s.packets(who, 0x70).length;
    const before = effects(player);
    s.scripts.command(admin, '[spawnershow');
    const w = windowOf(s, admin);
    assert.match(w.text, /2 spawners within 24 tiles/);
    assert.match(w.text, /marked for 30 seconds/);
    assert.ok(effects(admin) > 0, 'the one who asked sees the marks');
    assert.equal(effects(player), before, 'nobody else does');
    // Marked again a while after.
    const first = effects(admin);
    s.clock.advance(3500);
    assert.ok(effects(admin) > first);
  });
});

test("a script's spawner spec is checked as the panel's is", () => {
  const s = scene();
  const at = {
    kind: 'chicken',
    count: 1,
    map: 0,
    x: 40,
    y: 40,
    z: 0,
    range: 4,
    respawnSeconds: 60,
  };
  assert.throws(
    () => s.scripts.engine.addSpawner({ ...at, spec: { perSpawn: 500 } }),
    /spawner spec: /,
  );
  // A kind nobody has is not refused: the spawner says it cannot make it.
  const { id } = s.scripts.engine.addSpawner({
    ...at,
    spec: { entries: [{ kind: 'no such creature' }], minDelay: 30 },
  });
  assert.equal(s.world.spawners.get(id)?.spec?.minDelay, 30);
  assert.throws(
    () =>
      s.scripts.engine.changeSpawner(id, {
        spec: { tags: Array.from({ length: 50 }, (_, i) => `tag ${i}`) },
      }),
    /spawner spec: /,
  );
});
