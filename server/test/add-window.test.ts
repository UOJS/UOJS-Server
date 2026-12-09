import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { readGump } from '@uojs/protocol';
import type { Mobile } from '../src/world/mobile.ts';
import { answerGump } from '../src/world/interaction.ts';
import { catalogue, entriesOf, viewOf, type AddState } from '../scripts/game/add-window.ts';
import { scene, type Scene } from './support/scene.ts';

/** The last window a mobile was sent, as the client reads it: its words, its buttons by the words beside them, its boxes to type in. */
function windowOf(s: Scene, who: Mobile) {
  const packet = [...s.packets(who, 0xdd), ...s.packets(who, 0xb0)].at(-1);
  assert.ok(packet, `${who.name} was sent no window`);
  const g = readGump(packet);
  const parts = [...g.layout.matchAll(/\{ (\w+) ([^}]*) \}/g)].map((m) => ({
    kind: m[1]!,
    args: m[2]!.trim().split(/\s+/).map(Number),
  }));
  const words = (one: { kind: string; args: number[] } | undefined): string | undefined =>
    one?.kind === 'text'
      ? g.lines[one.args[3]!]
      : one?.kind === 'croppedtext'
        ? g.lines[one.args[5]!]
        : one?.kind === 'htmlgump'
          ? g.lines[one.args[4]!]?.replace(/<[^>]*>/g, '')
          : undefined;
  const buttons = parts.flatMap((one, i) =>
    one.kind === 'button' ? [{ id: one.args[6]!, label: words(parts[i + 1]) ?? '' }] : [],
  );
  const entries = parts
    .filter((one) => one.kind === 'textentrylimited' || one.kind === 'textentry')
    .map((one) => one.args[5]!);
  return { serial: g.serial, typeId: g.typeId, buttons, entries, text: g.lines.join('\n') };
}

/** Presses the button beside words that begin so, with words typed in its boxes (the search first, then the amount). */
function press(s: Scene, who: Mobile, label: string, typed: readonly string[] = []): void {
  const w = windowOf(s, who);
  const found =
    w.buttons.find((one) => one.label === label) ??
    w.buttons.find((one) => one.label.startsWith(label));
  assert.ok(found, `no "${label}" among ${w.buttons.map((b) => b.label).join(', ')}`);
  const text = new Map<number, string>();
  typed.forEach((words, i) => {
    if (w.entries[i] !== undefined) text.set(w.entries[i], words);
  });
  answerGump(who, w.serial, w.typeId, { button: found.id, switches: [], text });
}

async function setUp() {
  const s = scene();
  await s.scripts.load(null);
  const gm = s.person(1, 'GM', 30, 30);
  gm.accessLevel = 1;
  const pat = s.person(2, 'Pat', 32, 30);
  const say = (who: Mobile, text: string): void =>
    assert.equal(s.scripts.command(who, text), true, `${text} is not a command`);
  const packOf = (who: Mobile) =>
    s.world.items.childrenOf(s.world.items.equippedOn(who.serial, 21)!.serial);
  return { s, gm, pat, say, packOf };
}

const state = (more: Partial<AddState> = {}): AddState => ({
  tab: 'items',
  group: 'all',
  search: '',
  page: 0,
  amount: 1,
  hue: 0,
  where: 'pack',
  repeat: false,
  tame: false,
  look: 'pictures',
  ...more,
});

describe('the Add window: [add said alone', () => {
  test("its catalogue: the shard's own kinds, plain items by name, every creature in groups by how it behaves", async () => {
    const { s } = await setUp();
    const cat = catalogue(s.scripts.engine);
    const kinds = cat.items.filter((one) => one.groups.includes('kinds'));
    assert.ok(kinds.length > 50, "the shard's own kinds of item");
    assert.ok(
      kinds.every((one) => one.id.startsWith('k:') && typeof one.makes === 'string'),
      'a kind is made by its name',
    );
    const dagger = cat.items.find((one) => one.id === `g:${0x0f52}`);
    assert.equal(dagger?.makes, 0x0f52, 'a plain item is made by its graphic');
    assert.ok(dagger?.groups.includes('weapons'));
    // Every creature kind, each pictured by a figurine, in its groups.
    assert.equal(cat.creatures.length, s.scripts.engine.creatureKinds().length);
    const orc = cat.creatures.find((one) => one.id === 'c:orc');
    assert.ok(orc?.groups.includes('hostile'));
    assert.ok(orc && orc.graphic > 0);
    const horse = cat.creatures.find((one) => one.id === 'c:horse');
    assert.ok(horse?.groups.includes('tamable') && horse.groups.includes('mounts'));
    assert.ok(cat.creatures.some((one) => one.groups.includes('townsfolk')));
  });

  test('a search ranks the name itself first, then names that begin with it, and finds a graphic by number', async () => {
    const { s } = await setUp();
    const cat = catalogue(s.scripts.engine);
    const found = entriesOf(cat.items, { group: 'all', search: 'dagger' }, [], []);
    assert.equal(found[0]?.name.toLowerCase(), 'dagger');
    const byNumber = entriesOf(cat.items, { group: 'all', search: '0x0f52' }, [], []);
    assert.equal(byNumber[0]?.graphic, 0x0f52);
    // Favourites and Recent, of the tab open, in the order kept.
    const view = viewOf(cat, state({ group: 'recent' }), [], [`g:${0x0f52}`, 'c:orc']);
    assert.deepEqual(
      view.found.map((one) => one.id),
      [`g:${0x0f52}`],
    );
    assert.equal(view.groups.find((g) => g.key === 'recent')?.count, 1);
  });

  test('opens alone; a search and a choice; Add puts so many in the pack and keeps it in Recent; Favourite keeps it too', async () => {
    const { s, gm, say, packOf } = await setUp();
    say(gm, '[add');
    assert.match(windowOf(s, gm).text, /Add to the world/);
    press(s, gm, 'Find', ['dagger']);
    press(s, gm, 'dagger', ['dagger']);
    assert.match(windowOf(s, gm).text, /\[add dagger|graphic 0x0F52/);
    const before = packOf(gm).length;
    press(s, gm, 'Add', ['dagger', '3']);
    const daggers = packOf(gm).filter((one) => one.itemId === 0x0f52);
    assert.equal(packOf(gm).length - before, 3, 'three daggers, which do not pile');
    assert.equal(daggers.length, 3);
    assert.match(windowOf(s, gm).text, /Made 3 × dagger in your pack/);
    const recent = gm.record.props?.['addWindow.recent'];
    assert.deepEqual(recent, [`g:${0x0f52}`]);
    // Favoured, it is kept with them; again, it is not.
    press(s, gm, 'Favourite', ['dagger', '3']);
    assert.deepEqual(gm.record.props?.['addWindow.favourites'], [`g:${0x0f52}`]);
    press(s, gm, 'Favoured', ['dagger', '3']);
    assert.deepEqual(gm.record.props?.['addWindow.favourites'], []);
  });

  test('a pile is one item with the amount; at my feet puts it on the ground there', async () => {
    const { s, gm, say } = await setUp();
    say(gm, '[add');
    press(s, gm, 'Find', ['gold']);
    const gold = windowOf(s, gm).buttons.find((one) => /^gold$/i.test(one.label));
    assert.ok(gold, 'gold is found');
    press(s, gm, gold.label, ['gold']);
    press(s, gm, 'At my feet', ['gold', '500']);
    press(s, gm, 'Add', ['gold', '500']);
    const lying = [...s.world.items.all()].filter(
      (one) => one.itemId === 0x0eed && one.place.kind === 'world',
    );
    assert.equal(lying.length, 1);
    assert.equal(lying[0]?.amount, 500);
    assert.deepEqual([lying[0]?.place.kind === 'world' && lying[0].place.x], [30]);
  });

  test('where I click, and again until cancelled with Keep placing', async () => {
    const { s, gm, say } = await setUp();
    say(gm, '[add');
    press(s, gm, 'Find', ['dagger']);
    press(s, gm, 'dagger', ['dagger']);
    press(s, gm, 'Where I click', ['dagger', '1']);
    press(s, gm, 'Keep placing', ['dagger', '1']);
    press(s, gm, 'Add', ['dagger', '1']);
    s.pick(gm, { x: 34, y: 31 });
    s.pick(gm, { x: 35, y: 32 });
    assert.ok(gm.targetRequest, 'the cursor comes back');
    const placed = [...s.world.items.all()].filter(
      (one) => one.itemId === 0x0f52 && one.place.kind === 'world',
    );
    assert.deepEqual(
      placed.map((one) => (one.place.kind === 'world' ? [one.place.x, one.place.y] : [])).sort(),
      [
        [34, 31],
        [35, 32],
      ],
    );
  });

  test('where I click on another map than the first: it goes on the map of whoever clicks', async () => {
    const { s, gm, say } = await setUp();
    s.world.relocate(gm, { map: 1, x: 30, y: 30, z: 0 });
    say(gm, '[add');
    press(s, gm, 'Find', ['dagger']);
    press(s, gm, 'dagger', ['dagger']);
    press(s, gm, 'Where I click', ['dagger', '1']);
    press(s, gm, 'Add', ['dagger', '1']);
    s.pick(gm, { x: 33, y: 31 });
    const placed = [...s.world.items.all()].filter(
      (one) => one.itemId === 0x0f52 && one.place.kind === 'world',
    );
    assert.deepEqual(
      placed.map((one) => (one.place.kind === 'world' ? [one.place.map, one.place.x] : [])),
      [[1, 33]],
    );
    // A creature too.
    press(s, gm, 'Creatures');
    press(s, gm, 'Find', ['horse']);
    press(s, gm, 'a horse', ['horse']);
    press(s, gm, 'Where I click', ['horse', '1']);
    press(s, gm, 'Spawn', ['horse', '1']);
    s.pick(gm, { x: 34, y: 32 });
    const horse = [...s.world.mobiles.values()].find((one) => one.npc?.kind === 'horse');
    assert.deepEqual([horse?.map, horse?.x, horse?.y], [1, 34, 32]);
  });

  test('those of one name are told apart: an item by its graphic, a creature by its kind', async () => {
    const { s } = await setUp();
    const cat = catalogue(s.scripts.engine);
    const dagger = cat.items.find((one) => one.id === `g:${0x0f52}`);
    assert.equal(dagger?.tag, '0x0F52');
    assert.equal(cat.creatures.find((one) => one.id === 'c:horse')?.tag, 'horse');
    // Every creature's tag is its own.
    assert.equal(new Set(cat.creatures.map((one) => one.tag)).size, cat.creatures.length);
    // Sorted by name without its "a": a horse among the H's.
    const names = cat.creatures.map((one) => one.name.replace(/^(a|an|the)\s+/i, '').toLowerCase());
    assert.deepEqual(
      names,
      [...names].sort((a, b) => a.localeCompare(b)),
    );
  });

  test('items need [add, creatures [spawn: a rank with only [spawn makes no items', async () => {
    const { s, gm, say, packOf } = await setUp();
    s.world.staffMay = (_mobile, permission) => permission !== 'command:add';
    say(gm, '[spawn');
    press(s, gm, 'Items');
    press(s, gm, 'Find', ['dagger']);
    press(s, gm, 'dagger', ['dagger']);
    press(s, gm, 'Add', ['dagger', '1']);
    assert.match(windowOf(s, gm).text, /Your rank cannot add items/);
    assert.equal(packOf(gm).filter((one) => one.itemId === 0x0f52).length, 0);
    // Nor by name through [add's creature fallback, the other way about.
    s.world.staffMay = (_mobile, permission) => permission !== 'command:spawn';
    say(gm, '[add horse');
    assert.equal(
      [...s.world.mobiles.values()].filter((one) => one.npc?.kind === 'horse').length,
      0,
    );
  });

  test('a creature placed by hand roams, with no home to keep to, until [set range gives it one where it stands', async () => {
    const { s, gm, say } = await setUp();
    const horses = () => [...s.world.mobiles.values()].filter((one) => one.npc?.kind === 'horse');
    say(gm, '[spawn horse');
    say(gm, '[add horse');
    assert.equal(horses().length, 2);
    assert.ok(horses().every((one) => one.npc?.roams === true));
    const horse = horses()[0]!;
    say(gm, '[set range 5');
    s.pick(gm, horse);
    assert.equal(horse.npc?.roams, undefined);
    assert.equal(horse.npc?.range, 5);
    assert.deepEqual(horse.npc?.home, { x: horse.x, y: horse.y });
  });

  test('a click on something lying higher up places it at that height', async () => {
    const { s, gm, say } = await setUp();
    const crate = s.world.items.create(
      0x0e3d,
      { kind: 'world', map: 0, x: 34, y: 31, z: 20 },
      1,
      0,
      false,
    );
    say(gm, '[add');
    press(s, gm, 'Find', ['dagger']);
    press(s, gm, 'dagger', ['dagger']);
    press(s, gm, 'Where I click', ['dagger', '1']);
    press(s, gm, 'Add', ['dagger', '1']);
    s.pick(gm, crate);
    const dagger = [...s.world.items.all()].find(
      (one) => one.itemId === 0x0f52 && one.place.kind === 'world',
    );
    assert.ok(dagger && dagger.place.kind === 'world');
    assert.deepEqual([dagger.place.x, dagger.place.y, dagger.place.z], [34, 31, 20]);
  });

  test('[spawn alone opens it on creatures: so many, tamed to whoever spawns them', async () => {
    const { s, gm, say } = await setUp();
    say(gm, '[spawn');
    assert.match(windowOf(s, gm).text, /Every creature/);
    press(s, gm, 'Find', ['horse']);
    const horse = windowOf(s, gm).buttons.find((one) => /^a horse$/i.test(one.label));
    assert.ok(horse, 'a horse is found');
    press(s, gm, horse.label, ['horse']);
    press(s, gm, 'Tamed to me', ['horse', '2']);
    press(s, gm, 'Spawn', ['horse', '2']);
    const horses = [...s.world.mobiles.values()].filter((one) => one.npc?.kind === 'horse');
    assert.equal(horses.length, 2);
    assert.ok(horses.every((one) => one.npc?.master === gm.serial));
    assert.match(windowOf(s, gm).text, /Spawned 2 × a horse, tamed to you/);
  });

  test('[add with a name or number still makes it at once, the kind of a creature spawns it; a name nothing is called opens the window searched', async () => {
    const { s, gm, say, packOf } = await setUp();
    const before = packOf(gm).length;
    say(gm, '[add dagger');
    assert.equal(packOf(gm).length, before + 1);
    say(gm, '[add 0x0f52');
    assert.equal(packOf(gm).length, before + 2);
    // A creature's kind spawns it beside them, so many.
    say(gm, '[add orc 2');
    assert.equal([...s.world.mobiles.values()].filter((one) => one.npc?.kind === 'orc').length, 2);
    assert.match(s.told(gm).at(-1) ?? '', /Spawned 2 orc/);
    say(gm, '[add dagg');
    assert.match(s.told(gm).at(-1) ?? '', /Nothing is called "dagg"/);
    assert.match(windowOf(s, gm).text, /dagger/);
    // A player has none of it.
    const pat = s.world.mobiles.get(2)!;
    assert.equal(s.scripts.command(pat, '[add'), false);
  });
});
