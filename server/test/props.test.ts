import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { readGump } from '@uojs/protocol';
import { buildApi } from '../src/admin/admin-api.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { answerGump } from '../src/world/interaction.ts';
import type { Props } from '../scripts/game/props.ts';
import type { PropsView } from '../scripts/game/_props-view.ts';
import { scene, type Scene } from './support/scene.ts';
import { testRoles } from './support/roles.ts';

/** The last window a mobile was sent, as the client reads it, with its buttons by label and its boxes to type in. */
function windowOf(s: Scene, who: Mobile) {
  const packet = [...s.packets(who, 0xdd), ...s.packets(who, 0xb0)].at(-1);
  assert.ok(packet, `${who.name} was sent no window`);
  const g = readGump(packet);
  const parts = [...g.layout.matchAll(/\{ (\w+) ([^}]*) \}/g)].map((m) => ({
    kind: m[1]!,
    args: m[2]!.trim().split(/\s+/).map(Number),
  }));
  /** A text's words and where they are: `text x y hue line`, `croppedtext x y w h hue line`. */
  const words = (one: { kind: string; args: number[] }) =>
    one.kind === 'text'
      ? { x: one.args[0]!, y: one.args[1]!, said: g.lines[one.args[3]!] ?? '' }
      : one.kind === 'croppedtext'
        ? { x: one.args[0]!, y: one.args[1]!, said: g.lines[one.args[5]!] ?? '' }
        : undefined;
  // Where the table starts: its first column's title.
  const tableX = parts.map(words).find((w) => w?.said === 'Property')?.x ?? 0;
  const buttons = parts.flatMap((one, i) => {
    if (one.kind !== 'button') return [];
    const label = parts[i + 1] ? words(parts[i + 1]!) : undefined;
    // The row it is on: the words furthest left at its height, in the table (right of the groups beside it).
    const rowWords = parts
      .slice(0, i)
      .map(words)
      .filter(
        (w) =>
          w !== undefined && w.x >= tableX - 4 && Math.abs(w.y - (label?.y ?? one.args[1]!)) <= 4,
      )
      .sort((a, b) => a!.x - b!.x)[0]?.said;
    return [{ id: one.args[6]!, label: label?.said ?? '', row: rowWords ?? '' }];
  });
  const entries = parts
    .filter((one) => one.kind === 'textentrylimited' || one.kind === 'textentry')
    .map((one) => one.args[5]!);
  return {
    serial: g.serial,
    typeId: g.typeId,
    lines: g.lines,
    buttons,
    entries,
    text: g.lines.join('\n'),
  };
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
  const gm = s.person(1, 'Gamemaster', 30, 30);
  gm.accessLevel = 2;
  const pat = s.person(2, 'Patricia', 32, 30);
  const props = s.world.services.get('props') as unknown as Props;
  return { s, gm, pat, props };
}

const lines = (view: PropsView | undefined) => view?.groups.flatMap((group) => group.lines) ?? [];
const lineOf = (view: PropsView | undefined, name: string) =>
  lines(view).find((one) => one.name === name);

describe('[props: everything someone or something is', () => {
  test('a player: grouped, in order, each value said well, what may be set marked, what it leads to linked', async () => {
    const { s, pat, props } = await setUp();
    pat.skills[25] = 855; // Magery
    const view = props.describe(pat.serial)!;
    assert.equal(view.is, 'player');
    assert.equal(view.name, 'Patricia');
    assert.match(view.summary, /^player .*0x2 · Test 32, 30$/);
    // Overview first, its name first, then its serial.
    assert.equal(view.groups[0]?.key, 'overview');
    assert.deepEqual(
      view.groups[0]?.lines.slice(0, 2).map((one) => one.name),
      ['name', 'serial'],
    );
    assert.equal(lineOf(view, 'serial')?.value, '0x2');
    assert.equal(lineOf(view, 'map')?.value, 'Test (0)');
    // The vitals with their most, a skill with its cap, a resistance by name.
    assert.match(lineOf(view, 'hits')?.value ?? '', /^\d+ \/ \d+$/);
    assert.equal(lineOf(view, 'skill.Magery')?.value, '85.5 of 100.0');
    assert.ok(lineOf(view, 'resists.fire'));
    // What may be set says what to type; what may not, nothing.
    assert.match(lineOf(view, 'str')?.set ?? '', /number/);
    assert.equal(lineOf(view, 'serial')?.set, undefined);
    // Its pack is a link to open.
    assert.equal(lineOf(view, 'pack')?.links?.[0]?.serial, s.scripts.being(pat).pack?.serial);
    // Never what reading would make (a bank box), nor the engine.
    assert.equal(lineOf(view, 'bankBox'), undefined);
    assert.equal(lineOf(view, 'engine'), undefined);
    assert.equal(props.describe(0x7fff_fff0), undefined);
  });

  test('whom someone is at odds with is said by name', async () => {
    const { s, pat, props } = await setUp();
    const orc = s.npcs.spawn('orc', { map: 0, x: 33, y: 30, z: 0 }, 0)!;
    s.scripts.engine.harmed(s.scripts.being(pat), s.scripts.being(orc));
    assert.match(lineOf(props.describe(orc.serial), 'quarrels')?.value ?? '', /Patricia/);
  });

  test("a creature: its kind's script in Kind; a thing: its holder linked, its own groups", async () => {
    const { s, pat, props } = await setUp();
    const orc = s.npcs.spawn('orc', { map: 0, x: 33, y: 30, z: 0 }, 0)!;
    const view = props.describe(orc.serial)!;
    assert.equal(view.is, 'creature');
    assert.ok(
      lines(view).some((one) => one.name.startsWith('natural.')),
      "its kind's numbers",
    );
    const sword = s.give(pat, 0x13ff, 1);
    const thing = props.describe(sword.serial)!;
    assert.equal(thing.is, 'thing');
    assert.match(thing.summary, /held by Patricia/);
    assert.equal(lineOf(thing, 'holder')?.links?.[0]?.serial, pat.serial);
    assert.equal(
      thing.groups.some((group) => group.key === 'skills'),
      false,
    );
  });

  test('set by its name: checked, the way [set checks it; a skill within its cap', async () => {
    const { pat, props } = await setUp();
    assert.equal(props.set(pat.serial, 'str', '90'), undefined);
    assert.equal(pat.str, 90);
    assert.match(props.set(pat.serial, 'str', 'lots') ?? '', /whole number/);
    assert.equal(props.set(pat.serial, 'criminal', 'yes'), undefined);
    assert.equal(pat.criminal, true);
    assert.equal(props.set(pat.serial, 'skill.Magery', '90'), undefined);
    assert.equal(pat.skills[25], 900);
    assert.match(props.set(pat.serial, 'skill.Magery', '500') ?? '', /from 0 to 100/);
    assert.match(props.set(pat.serial, 'serial', '5') ?? '', /cannot be set/);
  });

  test('what scripts keep may be set, each as the kind of value it is: words, numbers, yes or no, lists and records in JSON', async () => {
    const { s, pat, props } = await setUp();
    const being = s.scripts.being(pat);
    being.data['charges'] = 3;
    being.data['motto'] = 'For the realm';
    being.data['sworn'] = false;
    being.data['marks'] = { north: 2, south: 0 };
    being.data['friend'] = s.scripts.being(s.person(9, 'Friend', 33, 30));
    being.save('title', 'the Brave');
    const view = props.describe(pat.serial);
    // Each with what to type, and the box filled in with the whole of it.
    assert.deepEqual(
      ['charges', 'motto', 'sworn', 'marks'].map((key) => lineOf(view, `data.${key}`)?.typed),
      ['3', 'For the realm', 'no', '{"north":2,"south":0}'],
    );
    assert.match(lineOf(view, 'data.marks')?.set ?? '', /record in JSON/);
    assert.equal(lineOf(view, 'saved.title')?.typed, 'the Brave');
    // Someone kept by reference is shown, and opened, but not typed.
    assert.equal(lineOf(view, 'data.friend')?.set, undefined);
    assert.match(props.set(pat.serial, 'data.friend', '5') ?? '', /by reference/);

    assert.equal(props.set(pat.serial, 'data.charges', '10'), undefined);
    assert.equal(being.data['charges'], 10);
    assert.match(props.set(pat.serial, 'data.charges', 'lots') ?? '', /must be a number/);
    assert.equal(props.set(pat.serial, 'data.motto', 'Onward, ever onward'), undefined);
    assert.equal(being.data['motto'], 'Onward, ever onward');
    assert.equal(props.set(pat.serial, 'data.sworn', 'yes'), undefined);
    assert.equal(being.data['sworn'], true);
    assert.equal(props.set(pat.serial, 'data.marks', '{"north": 5}'), undefined);
    assert.deepEqual(being.data['marks'], { north: 5 });
    assert.match(props.set(pat.serial, 'data.marks', '[1, 2]') ?? '', /must be a record/);
    assert.match(props.set(pat.serial, 'data.marks', '{north') ?? '', /not JSON/);
    // What is saved with the character, saved.
    assert.equal(props.set(pat.serial, 'saved.title', 'the Bold'), undefined);
    assert.equal(being.saved['title'], 'the Bold');
    // A thing's, kept with it.
    const sword = s.give(pat, 0x13ff, 1);
    s.scripts.thing(sword).set('kills', 4);
    assert.equal(props.set(sword.serial, 'data.kills', '5'), undefined);
    assert.equal(s.scripts.thing(sword).data['kills'], 5);
  });

  test("a list or record a script keeps is opened and set entry by entry: a book's pages, a line, one added and one taken out", async () => {
    const { s, pat, props } = await setUp();
    const book = s.give(pat, 0x0ff2, 1);
    const books = s.world.services.get('books') as unknown as {
      write(book: unknown, contents: { title: string; author: string; pages: string[][] }): void;
      read(book: unknown): { title: string; pages: string[][] } | undefined;
    };
    const handle = s.scripts.thing(book);
    books.write(handle, {
      title: 'A tale',
      author: 'Iolo',
      pages: [['Once upon a time', 'in Britain'], ['The end']],
    });
    // Its record opens: each of its parts a line, the pages a list to open in turn.
    const record = props.describe(book.serial, 'data.book')!.inside!;
    assert.equal(record.kind, 'record');
    assert.equal(record.title, 'book');
    assert.equal(record.lines.find((one) => one.name === 'data.book.title')?.typed, 'A tale');
    assert.equal(record.lines.find((one) => one.name === 'data.book.pages')?.opens, 'list');
    const page = props.describe(book.serial, 'data.book.pages.0')!.inside!;
    assert.equal(page.title, 'book › pages › 1');
    assert.deepEqual(
      page.lines.map((one) => [one.name, one.label, one.typed]),
      [
        ['data.book.pages.0.0', '1', 'Once upon a time'],
        ['data.book.pages.0.1', '2', 'in Britain'],
      ],
    );
    // A line set, as words.
    assert.equal(props.set(book.serial, 'data.book.pages.0.1', 'in old Britain'), undefined);
    assert.equal(props.set(book.serial, 'data.book.title', 'A longer tale'), undefined);
    // A page added at the end, and the first taken out.
    assert.equal(props.add(book.serial, 'data.book.pages', '["A new page"]'), undefined);
    assert.equal(props.remove(book.serial, 'data.book.pages.0'), undefined);
    assert.deepEqual(books.read(handle), {
      ...books.read(handle),
      title: 'A longer tale',
      pages: [['The end'], ['A new page']],
    });
    // A record's entry needs a name, and not one it has.
    assert.match(props.add(book.serial, 'data.book', '1') ?? '', /a name/);
    assert.match(props.add(book.serial, 'data.book', '1', 'title') ?? '', /already/);
    assert.match(props.set(book.serial, 'data.book.pages.9.0', 'x') ?? '', /nothing at/);
  });

  test('in the window: Edit opens a list or record, Up goes back out, and its entries have Set and Remove', async () => {
    const { s, gm, pat } = await setUp();
    const book = s.give(pat, 0x0ff2, 1);
    s.scripts.thing(book).set('notes', { pages: ['first', 'second'] });
    s.scripts.command(gm, `[props 0x${book.serial.toString(16)}`);
    press(s, gm, 'Data');
    press(s, gm, 'Edit', { row: 'notes' });
    assert.match(windowOf(s, gm).text, /In notes/);
    press(s, gm, 'Edit', { row: 'pages' });
    let w = windowOf(s, gm);
    assert.match(w.text, /In notes › pages/);
    assert.ok(w.buttons.some((one) => one.label === 'Remove' && one.row === '2'));
    assert.ok(w.buttons.some((one) => one.label.startsWith('Add to the end')));
    press(s, gm, 'Up');
    press(s, gm, 'Up');
    w = windowOf(s, gm);
    assert.doesNotMatch(w.text, /In notes/);
    assert.ok(w.buttons.some((one) => one.label === 'Edit' && one.row === 'notes'));
  });

  test("a weapon's numbers are set for that one weapon, and it fights with them; armour's rating and resistances too", async () => {
    const { s, pat, props } = await setUp();
    const sword = s.give(pat, 0x13ff, 1);
    const line = (name: string) => lineOf(props.describe(sword.serial), name);
    assert.ok(line('arms.damage')?.set);
    assert.equal(props.set(sword.serial, 'arms.damage', '30 - 40'), undefined);
    assert.equal(props.set(sword.serial, 'arms.speed', '50'), undefined);
    assert.equal(line('arms.damage')?.value, '30 - 40');
    assert.match(line('arms.damage')?.label ?? '', /its own/);
    const arms = s.scripts.thing(sword).arms as {
      weapon: { damage: readonly number[]; speed: number; aos?: { damage: readonly number[] } };
    };
    assert.deepEqual([...arms.weapon.damage], [30, 40]);
    assert.deepEqual([...(arms.weapon.aos?.damage ?? [30, 40])], [30, 40]);
    assert.equal(arms.weapon.speed, 50);
    assert.match(props.set(sword.serial, 'arms.damage', '40 - 30') ?? '', /no more than/);
    // Another of its kind keeps its kind's.
    const other = s.give(pat, 0x13ff, 1);
    assert.notEqual(lineOf(props.describe(other.serial), 'arms.damage')?.value, '30 - 40');

    const plate = s.give(pat, 0x1415, 1);
    const rating = Number(lineOf(props.describe(plate.serial), 'arms.armour')?.value);
    assert.equal(props.set(plate.serial, 'arms.armour', String(rating + 7)), undefined);
    assert.equal(lineOf(props.describe(plate.serial), 'arms.armour')?.value, String(rating + 7));
    assert.equal(props.set(plate.serial, 'arms.resists.fire', '12'), undefined);
    assert.equal(lineOf(props.describe(plate.serial), 'arms.resists.fire')?.value, '12');
  });

  test('what the game has a setter for is set by it, as the kind of value it is: hidden, a quest item, a title', async () => {
    const { s, pat, props } = await setUp();
    const sword = s.give(pat, 0x13ff, 1);
    assert.equal(lineOf(props.describe(sword.serial), 'questItem')?.set, 'yes or no');
    assert.equal(props.set(sword.serial, 'questItem', 'yes'), undefined);
    assert.equal(s.scripts.thing(sword).questItem, true);
    assert.equal(props.set(sword.serial, 'hidden', 'yes'), undefined);
    assert.equal(s.scripts.thing(sword).hidden, true);
    assert.match(props.set(sword.serial, 'hidden', 'maybe') ?? '', /yes or no/);
    // Not what has more to it than its mark: dying.
    assert.equal(lineOf(props.describe(pat.serial), 'dead')?.set, undefined);
    assert.match(props.set(pat.serial, 'dead', 'yes') ?? '', /cannot be set/);
  });

  test('numbers are said in decimal, serials alone in hex; set in either', async () => {
    const { s, pat, props } = await setUp();
    pat.hue = 0x481;
    const view = () => props.describe(pat.serial);
    assert.equal(lineOf(view(), 'hue')?.value, '1153');
    assert.match(lineOf(view(), 'hue')?.set ?? '', /1153/);
    assert.doesNotMatch(lineOf(view(), 'hue')?.set ?? '', /0x/);
    assert.equal(props.set(pat.serial, 'hue', '33'), undefined);
    assert.equal(pat.hue, 33);
    assert.equal(props.set(pat.serial, 'hue', '0x22'), undefined);
    assert.equal(pat.hue, 0x22);
    // As it was once shown, "1347 (0x543)", is still taken.
    assert.equal(props.set(pat.serial, 'hue', '1347 (0x543)'), undefined);
    assert.equal(pat.hue, 1347);
    assert.equal(lineOf(view(), 'body')?.value, '400');
    assert.equal(lineOf(view(), 'serial')?.value, `0x${pat.serial.toString(16)}`);
    const sword = s.give(pat, 0x13ff, 1);
    assert.equal(lineOf(props.describe(sword.serial), 'graphic')?.value, '5119');
  });

  test('the window: its groups, a search over all, Set from a box filled in, Open and Back, and gold for what changed', async () => {
    const { s, gm, pat } = await setUp();
    s.scripts.command(gm, `[props 0x${pat.serial.toString(16)}`);
    let w = windowOf(s, gm);
    assert.match(w.text, /<BIG>Patricia<\/BIG>/);
    assert.match(w.text, /Overview \d+/);
    assert.match(w.text, /All \d+/);
    // A group.
    press(s, gm, 'Stats');
    assert.match(windowOf(s, gm).text, /Strength/);
    // A search over every group.
    press(s, gm, 'Find', { typed: 'fire' });
    w = windowOf(s, gm);
    assert.match(w.text, /Fire resistance/);
    assert.doesNotMatch(w.text, /Strength/);
    press(s, gm, 'Clear');
    // Set: a box filled in with what it is now.
    press(s, gm, 'Stats');
    press(s, gm, 'Set', { row: 'Strength' });
    const ask = windowOf(s, gm);
    assert.match(ask.text, /Set Strength/);
    press(s, gm, '', { typed: '77' });
    assert.equal(pat.str, 77);
    assert.equal(s.told(gm).at(-1), 'Strength has been set.');
    // Drawn again, the value that changed in gold.
    w = windowOf(s, gm);
    assert.match(w.text, /77/);
    // Open its pack, then Back.
    press(s, gm, 'Relations');
    press(s, gm, 'Open', { row: 'Pack' });
    assert.match(windowOf(s, gm).text, /Properties of a thing/);
    press(s, gm, 'Back');
    assert.match(windowOf(s, gm).text, /<BIG>Patricia<\/BIG>/);
  });

  test("one of their own rank or higher is not theirs to look at, nor what they carry; [props self is one's own", async () => {
    const { s, gm } = await setUp();
    const other = s.person(3, 'Other', 31, 31);
    other.accessLevel = 2;
    s.scripts.command(gm, `[props 0x${other.serial.toString(16)}`);
    assert.equal(s.told(gm).at(-1), 'You do not have the required access level to do this.');
    const ring = s.give(other, 0x108a, 1);
    s.scripts.command(gm, `[props 0x${ring.serial.toString(16)}`);
    assert.equal(s.told(gm).at(-1), 'You do not have the required access level to do this.');
    s.scripts.command(gm, '[props self');
    assert.match(windowOf(s, gm).text, /<BIG>Gamemaster<\/BIG>/);
    s.scripts.command(gm, '[props 0x7ffffff0');
    assert.equal(s.told(gm).at(-1), 'Nobody and nothing has that serial now.');
  });

  test('Worn: what someone wears and holds, a line for each layer from head to foot, each to be opened; [props opens at it', async () => {
    const { s, gm, pat, props } = await setUp();
    const on = (graphic: number, layer: number) =>
      s.world.items.create(graphic, { kind: 'equipped', parent: pat.serial, layer });
    const shoes = on(0x170f, 3);
    const sword = on(0x13ff, 1);
    const helm = on(0x1412, 6);
    const view = props.describe(pat.serial)!;
    const worn = view.groups.find((group) => group.key === 'worn');
    assert.ok(worn, 'a Worn group');
    // Head to foot, the hands first; the pack the scene gives them among them.
    assert.deepEqual(
      worn.lines.map((one) => one.label),
      ['Right hand', 'Head', 'Shoes', 'Backpack'],
    );
    const right = lineOf(view, 'worn.rightHand')!;
    assert.equal(right.type, 'link');
    assert.equal(right.links?.[0]?.serial, sword.serial);
    assert.ok(right.value.endsWith(`(0x${sword.serial.toString(16)})`), right.value);
    assert.equal(lineOf(view, 'worn.head')?.links?.[0]?.serial, helm.serial);
    assert.equal(lineOf(view, 'worn.shoes')?.links?.[0]?.serial, shoes.serial);
    // A thing wears nothing: no Worn group.
    assert.equal(
      props.describe(sword.serial)!.groups.some((group) => group.key === 'worn'),
      false,
    );
    // [props <serial> worn opens the window at it, as does [props worn on whoever is clicked.
    s.scripts.command(gm, `[props 0x${pat.serial.toString(16)} worn`);
    assert.match(windowOf(s, gm).text, /Right hand/);
    assert.doesNotMatch(windowOf(s, gm).text, /Hit points/);
    s.scripts.command(gm, '[props worn');
    s.pick(gm, pat);
    assert.match(windowOf(s, gm).text, /Right hand/);
    s.scripts.command(gm, '[props 0x2 worn extra');
    assert.match(s.told(gm).at(-1) ?? '', /^Usage: \[props/);
  });

  test('[get and [set know every property [props shows, by name or label', async () => {
    const { s, gm, pat } = await setUp();
    const told = (text: string, pick: Mobile) => {
      const before = s.told(gm).length;
      s.scripts.command(gm, text);
      s.pick(gm, pick);
      return s.told(gm).slice(before);
    };
    assert.match(told('[get resists.fire', pat).at(-1) ?? '', /^resists\.fire = \d+/);
    assert.match(told('[get fire resistance', pat).at(-1) ?? '', /^resists\.fire = /);
    assert.deepEqual(told('[set skill.magery 60', pat), ['Property has been set.']);
    assert.equal(pat.skills[25], 600);
  });

  test('[set body and [set hue show at once and are kept: the staff grey body on oneself', async () => {
    const { s, gm, pat } = await setUp();
    const before = s.packets(gm, 0x20).length;
    s.scripts.command(gm, '[set body 987');
    s.pick(gm, gm);
    assert.equal(gm.body, 987);
    // The client is sent its new look: the player's own update carries the body.
    const update = s.packets(gm, 0x20).slice(before).at(-1);
    assert.ok(update, 'their own look sent again');
    assert.equal(update.readUInt16BE(5), 987);
    // Kept: their own body is it now, so what gives them their own back gives this one.
    assert.equal(gm.record.body, 987);
    s.scripts.being(gm).setBody();
    assert.equal(gm.body, 987);
    s.scripts.command(gm, '[set hue 0x83ea');
    s.pick(gm, pat);
    assert.equal(pat.hue, 0x83ea);
    assert.equal(pat.record.hue, 0x83ea);
  });
});

describe('the panel and the API', () => {
  test("/props reads one as [props does, with whether it may be changed; /props/set sets it, and refuses one of the asker's rank or higher", async () => {
    const { s, pat } = await setUp();
    const boss = s.person(9, 'Boss', 35, 35);
    boss.accessLevel = 2;
    const panel = buildApi({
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
    const view = (await panel.reads['/api/props']!(
      'gm',
      new URLSearchParams({ serial: String(pat.serial) }),
    )) as PropsView & { mayChange: boolean };
    assert.equal(view.name, 'Patricia');
    assert.equal(view.mayChange, true);
    assert.equal(
      await panel.actions['/api/props/set']!.run(
        { serial: pat.serial, name: 'str', value: '66' },
        'gm',
      ),
      'str has been set.',
    );
    assert.equal(pat.str, 66);
    // A list a script keeps: opened, added to and taken from.
    s.scripts.being(pat).data['notes'] = ['first'];
    const opened = (await panel.reads['/api/props']!(
      'gm',
      new URLSearchParams({ serial: String(pat.serial), inside: 'data.notes' }),
    )) as PropsView;
    assert.deepEqual(
      opened.inside?.lines.map((one) => one.name),
      ['data.notes.0'],
    );
    await panel.actions['/api/props/add']!.run(
      { serial: pat.serial, name: 'data.notes', value: 'second' },
      'gm',
    );
    await panel.actions['/api/props/remove']!.run(
      { serial: pat.serial, name: 'data.notes.0' },
      'gm',
    );
    assert.deepEqual(s.scripts.being(pat).data['notes'], ['second']);
    await assert.rejects(
      async () =>
        panel.reads['/api/props']!(
          'gm',
          new URLSearchParams({ serial: String(pat.serial), inside: 'data.nothing' }),
        ),
      /no list or record/,
    );
    // One who outranks the asker: shown, but not to be changed.
    const theirs = (await panel.reads['/api/props']!(
      'gm',
      new URLSearchParams({ serial: String(boss.serial) }),
    )) as { mayChange: boolean };
    assert.equal(theirs.mayChange, false);
    assert.throws(
      () =>
        panel.actions['/api/props/set']!.run(
          { serial: boss.serial, name: 'str', value: '1' },
          'gm',
        ),
      /your own rank or higher/,
    );
    assert.throws(
      () => panel.reads['/api/props']!('gm', new URLSearchParams({ serial: '0' })),
      /Say the serial/,
    );
  });
});
