import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being } from '../src/scripting/index.ts';
import { answerGump, answerPrompt } from '../src/world/interaction.ts';
import { HouseSystem } from '../src/world/houses.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { MultiData } from '../src/world/multis.ts';
import { scene } from './support/scene.ts';
import { buildMultiFiles } from './support/terrain.ts';
import { recordWindows } from './support/window-goldens.ts';

recordWindows('player-bulletin-boards');

/** What the houses system offers, as far as these tests ask it. */
interface Houses {
  build(by: Being, multi: number, name: string): { ok: boolean; text: string } | undefined;
  bans(by: Being, house: number): boolean;
}

/** A window as the client is sent it (0xB0): its layout and its lines. */
interface Gump {
  serial: number;
  typeId: number;
  layout: string;
  lines: string[];
}

/** Where ServUO's PlayerBBGump puts each of its buttons. */
const BUTTONS = {
  up: '393 145',
  down: '390 371',
  post: '32 183',
  title: '63 90',
  greeting: '63 109',
  banish: '130 395',
  delete: '310 395',
  props: '135 242',
} as const;
type Button = keyof typeof BUTTONS;
/** Where ServUO's SetSecureLevelGump puts each level's button. */
const LEVEL_BUTTONS = { owner: '10 70', 'co-owner': '10 90', friend: '10 110', anyone: '10 130' };

function readGump(packet: Buffer): Gump {
  const serial = packet.readUInt32BE(3);
  const typeId = packet.readUInt32BE(7);
  const length = packet.readUInt16BE(19);
  const layout = packet.subarray(21, 21 + length).toString('latin1');
  let at = 21 + length;
  const count = packet.readUInt16BE(at);
  at += 2;
  const lines: string[] = [];
  for (let i = 0; i < count; i++) {
    const chars = packet.readUInt16BE(at);
    at += 2;
    let line = '';
    for (let c = 0; c < chars; c++, at += 2) line += String.fromCharCode(packet.readUInt16BE(at));
    lines.push(line);
  }
  return { serial, typeId, layout, lines };
}

async function town() {
  const s = scene();
  const { index, data } = buildMultiFiles();
  s.world.multis = MultiData.parse(index, data);
  s.world.setEra('aos', { by: 'a test', backup: null });
  s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const houses = (): Houses => s.world.services.get('houses') as unknown as Houses;
  const owner = s.person(1, 'Owner', 40, 46);
  assert.equal(houses().build(s.scripts.being(owner), 0x64, 'a test house')?.ok, true);
  const house = [...s.world.houses.values()][0]!;
  s.world.relocate(owner, { x: house.x, y: house.y, z: 0 });
  const key = `house:${house.serial}`;
  const edit = (change: Record<string, unknown>): void => {
    const kept = s.world.scriptData.get('houses')?.get(key) as Record<string, unknown>;
    s.world.setScriptData('houses', key, { ...kept, ...change });
  };
  /** A south-facing board, on the floor beside the house's centre. */
  const board = s.scripts.createItem('player bulletin board south', {
    kind: 'world',
    map: 0,
    x: house.x + 1,
    y: house.y,
    z: 0,
  })!;
  assert.ok(board);
  const lockDown = (by: Mobile, thing: ItemRecord): void => {
    s.say(by, 'I wish to lock this down');
    s.pick(by, thing);
    assert.equal(s.clilocs(by).at(-1), 501721, 'Locked down!');
  };
  /** Someone standing in the house, beside the board. */
  const inside = (serial: number, name: string): Mobile =>
    s.person(serial, name, house.x, house.y + 1);
  /** The board's window they were last sent, if it is still open. */
  const gumpOf = (who: Mobile, art = 'gumppic 30 30 5400'): Gump | undefined => {
    const found = s
      .packets(who, 0xb0)
      .map(readGump)
      .filter((gump) => gump.layout.includes(art))
      .at(-1);
    return found && who.gumps.has(found.serial) ? found : undefined;
  };
  const idAt = (gump: Gump, at: string): number | undefined => {
    const found = new RegExp(`\\{ button ${at} \\d+ \\d+ 1 0 (\\d+) \\}`).exec(gump.layout);
    return found ? Number(found[1]) : undefined;
  };
  const has = (who: Mobile, button: Button): boolean => {
    const gump = gumpOf(who);
    return gump !== undefined && idAt(gump, BUTTONS[button]) !== undefined;
  };
  const press = (who: Mobile, button: Button): void => {
    const gump = gumpOf(who);
    assert.ok(gump, `${who.name} has the board open`);
    const id = idAt(gump, BUTTONS[button]);
    assert.ok(id !== undefined, `${who.name} has the ${button} button`);
    s.answer(who, gump.serial, gump.typeId, id);
  };
  const type = (who: Mobile, text: string | undefined): void => {
    const asked = who.promptRequest;
    assert.ok(asked, `${who.name} is asked to type`);
    answerPrompt(who, who.serial, asked.id, text !== undefined, text ?? '');
  };
  const post = (who: Mobile, text: string | undefined): void => {
    press(who, 'post');
    assert.equal(s.clilocs(who).at(-1), 1062397, 'Please enter your message:');
    type(who, text);
  };
  /** What the board's window shows: its title, page and count, and the message on it. */
  const shown = (who: Mobile) => {
    const gump = gumpOf(who);
    assert.ok(gump, `${who.name} has the board open`);
    const line = (pattern: RegExp): string | undefined => {
      const found = pattern.exec(gump.layout);
      return found ? gump.lines[Number(found[1])] : undefined;
    };
    return {
      title: line(/\{ htmlgump 183 68 180 23 (\d+) 0 0 \}/),
      page: Number(line(/\{ text 440 89 1153 (\d+) \}/)),
      count: Number(line(/\{ text 470 89 1153 (\d+) \}/)),
      time: line(/\{ htmlgump 255 180 150 20 (\d+) 0 0 \}/),
      poster: line(/\{ htmlgump 255 200 150 20 (\d+) 0 0 \}/),
      text: line(/\{ htmlgump 150 240 250 100 (\d+) 0 0 \}/),
    };
  };
  /** Double-clicks the board: whether its window was sent. */
  const use = (who: Mobile): boolean => {
    const before = s.packets(who, 0xb0).length;
    s.scripts.use(who, s.world.items.get(board.serial)!);
    return s.packets(who, 0xb0).length > before;
  };
  /** Chooses Set Access from the board's menu, then a level. */
  const setLevel = (who: Mobile, level: keyof typeof LEVEL_BUTTONS): void => {
    const trade = s.world.services.get('trade') as unknown as {
      chooseMenu(viewer: Being, serial: number, index: number): void;
    };
    trade.chooseMenu(s.scripts.being(who), board.serial, 0);
    const gump = gumpOf(who, '1061276');
    assert.ok(gump, 'the Set Access window');
    s.answer(who, gump.serial, gump.typeId, idAt(gump, LEVEL_BUTTONS[level])!);
  };
  const menuOf = (who: Mobile): number[] => {
    const boards = s.world.services.get('player-bulletin-boards') as unknown as {
      thingMenu(viewer: Being, thing: unknown): { cliloc: number }[];
    };
    return boards
      .thingMenu(s.scripts.being(who), s.scripts.thing(s.world.items.get(board.serial)!))
      .map((entry) => entry.cliloc);
  };
  return {
    s,
    houses,
    owner,
    house,
    edit,
    board,
    lockDown,
    inside,
    gumpOf,
    has,
    press,
    type,
    post,
    shown,
    use,
    setLevel,
    menuOf,
  };
}

describe('player bulletin boards', () => {
  test("a carpenter's board is of no use until it is locked down in a house; then it opens to whoever is in reach", async () => {
    const t = await town();
    const { s, owner, board } = t;
    assert.equal(s.world.items.get(board.serial)?.itemId, 0x2311);
    assert.equal(s.scripts.thing(board).weight, 15);
    const east = s.scripts.createItem('player bulletin board east', {
      kind: 'world',
      map: 0,
      x: 10,
      y: 10,
      z: 0,
    });
    assert.equal(east?.itemId, 0x2312);
    // Loose on the floor of the house, and in a pack, it is not usable.
    t.use(owner);
    assert.equal(s.clilocs(owner).at(-1), 1062396);
    assert.equal(t.gumpOf(owner), undefined);
    const carried = s.scripts.being(owner).give('player bulletin board east', 1)!;
    s.scripts.use(owner, s.world.items.get(carried.serial)!);
    assert.equal(s.clilocs(owner).at(-1), 1062396);
    // Outside any house, nor.
    s.world.relocate(owner, { x: 10, y: 11, z: 0 });
    s.scripts.use(owner, east!);
    assert.equal(s.clilocs(owner).filter((n) => n === 1062396).length, 3);
    s.world.relocate(owner, { x: t.house.x, y: t.house.y, z: 0 });
    // Locked down, it opens.
    t.lockDown(owner, board);
    t.use(owner);
    assert.ok(t.gumpOf(owner), 'the board is open');
    assert.deepEqual(
      { ...t.shown(owner), time: undefined },
      {
        title: undefined,
        page: 0,
        count: 0,
        time: undefined,
        poster: undefined,
        text: undefined,
      },
    );
    // The window is ServUO's: its picture, its labels in the client's own words.
    const layout = t.gumpOf(owner)!.layout;
    for (const part of [
      '{ xmfhtmlgumpcolor 385 89 60 20 1062409 0 0 32767 }',
      '{ xmfhtmlgumpcolor 150 180 100 20 1062405 0 0 16715 }',
      '{ xmfhtmlgumpcolor 150 200 100 20 1062406 0 0 16715 }',
      '{ xmfhtmlgumpcolor 81 89 230 20 1062400 0 0 32767 }',
      '{ xmfhtmlgumpcolor 81 108 230 20 1062401 0 0 32767 }',
      '{ gumppictiled 150 220 240 1 2700 }',
    ])
      assert.ok(layout.includes(part), part);
    // Out of reach, the window answers no more.
    s.world.relocate(owner, { x: t.house.x - 3, y: t.house.y, z: 0 });
    t.press(owner, 'post');
    assert.equal(s.clilocs(owner).at(-1), 1019045, "I can't reach that.");
    assert.equal(owner.promptRequest, undefined);
  });

  test('anyone who may come in posts; the pages scroll round from the greeting; the board keeps the last fifty', async () => {
    const t = await town();
    const { s, owner, board } = t;
    t.lockDown(owner, board);
    t.edit({ public: true });
    const visitor = t.inside(2, 'Visitor');
    t.use(visitor);
    assert.ok(t.gumpOf(visitor));
    assert.equal(t.has(visitor, 'title'), false, 'only the owner sets the title');
    assert.equal(t.has(visitor, 'greeting'), false);
    t.post(visitor, '  Hello there  ');
    assert.deepEqual([t.shown(visitor).page, t.shown(visitor).count], [0, 1]);
    t.press(visitor, 'down');
    const one = t.shown(visitor);
    assert.deepEqual([one.page, one.count, one.poster, one.text], [1, 1, 'Visitor', 'Hello there']);
    assert.match(one.time ?? '', /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
    assert.equal(t.has(visitor, 'delete'), false, 'only the owner deletes');
    assert.equal(t.has(visitor, 'banish'), false);
    // Down from the last page comes round to the first; up from the first, to the last.
    t.press(visitor, 'down');
    assert.equal(t.shown(visitor).page, 0);
    t.press(visitor, 'up');
    assert.equal(t.shown(visitor).page, 1);
    // Nothing typed, or Escape, posts nothing; the window comes back.
    t.post(visitor, '   ');
    t.post(visitor, undefined);
    assert.deepEqual([t.shown(visitor).page, t.shown(visitor).count], [1, 1]);
    // Fifty at most: the oldest goes, and the page shown moves with what it showed.
    for (let i = 2; i <= 51; i++) t.post(visitor, `message ${i}`);
    const last = t.shown(visitor);
    assert.deepEqual([last.page, last.count], [0, 50]);
    t.press(visitor, 'down');
    assert.equal(t.shown(visitor).text, 'message 2', 'the first went');
    const stored = s.world.items.get(board.serial)?.data?.props?.['posts'] as { text: string }[];
    assert.equal(stored.length, 50);
    assert.ok(
      s.events.some((e) => e.type === 'house.board.posted' && e.data['text'] === 'message 51'),
    );
  });

  test("the owner sets the board's title and greeting, which shows on the first page", async () => {
    const t = await town();
    const { s, owner, board } = t;
    t.lockDown(owner, board);
    t.use(owner);
    t.press(owner, 'title');
    assert.equal(s.clilocs(owner).at(-1), 1062402, 'Enter new title:');
    t.type(owner, 'Town News');
    assert.equal(t.shown(owner).title, 'Town News');
    // Nothing typed leaves it as it was.
    t.press(owner, 'title');
    t.type(owner, '');
    assert.equal(t.shown(owner).title, 'Town News');
    t.press(owner, 'greeting');
    assert.equal(s.clilocs(owner).at(-1), 1062404);
    t.type(owner, 'Welcome, friends');
    const first = t.shown(owner);
    assert.deepEqual(
      [first.page, first.count, first.poster, first.text],
      [0, 0, 'Owner', 'Welcome, friends'],
    );
    // The greeting is not a message: nothing to delete or banish on the first page but the greeting itself.
    assert.equal(t.has(owner, 'banish'), false, 'not their own post');
    // A friend sees the greeting and title, and may not set them.
    const friend = t.inside(2, 'Friend');
    t.edit({ friends: [friend.serial] });
    t.use(friend);
    assert.deepEqual(
      [t.shown(friend).title, t.shown(friend).text],
      ['Town News', 'Welcome, friends'],
    );
    assert.equal(t.has(friend, 'title'), false);
  });

  test('who may open it: the house decides who comes in, the board its level, set from its menu', async () => {
    const t = await town();
    const { s, owner, board } = t;
    const friend = t.inside(2, 'Friend');
    const stranger = t.inside(3, 'Stranger');
    t.edit({ friends: [friend.serial] });
    t.lockDown(owner, board);
    // A private house: a stranger is shown nothing.
    const before = s.clilocs(stranger).length;
    assert.equal(t.use(stranger), false);
    assert.equal(s.clilocs(stranger).length, before);
    // Anyone, at first: the friend opens it.
    t.use(friend);
    assert.ok(t.gumpOf(friend));
    // Only the owner (or whoever locked it down) has Set Access.
    assert.deepEqual(t.menuOf(friend), []);
    assert.deepEqual(t.menuOf(owner), [3006203]);
    t.setLevel(owner, 'owner');
    assert.equal(s.clilocs(owner).at(-1), 1061280, 'New access level set.');
    t.setLevel(owner, 'owner');
    assert.equal(s.clilocs(owner).at(-1), 1061281, 'Access level unchanged.');
    t.use(friend);
    assert.equal(s.clilocs(friend).at(-1), 1061637, 'You are not allowed to access this.');
    // Co-owners: still not a friend.
    t.setLevel(owner, 'co-owner');
    t.use(friend);
    assert.equal(s.clilocs(friend).at(-1), 1061637);
    t.setLevel(owner, 'friend');
    assert.equal(t.use(friend), true, 'friends may');
    // A friend who has lately attacked a player may not, until thirty seconds have passed.
    const victim = s.person(4, 'Victim', 10, 10);
    s.scripts.being(friend).quarrels.aggressed.set(victim.serial, {
      at: s.scripts.engine.now(),
      criminal: true,
      canReport: true,
      name: 'Victim',
      player: true,
    });
    assert.equal(t.use(friend), false);
    assert.equal(s.clilocs(friend).at(-1), 1061637);
    s.clock.advance(31_000);
    assert.equal(t.use(friend), true);
    // Whoever locked it down may set it too.
    const other = s.scripts.createItem('player bulletin board east', {
      kind: 'world',
      map: 0,
      x: t.house.x - 1,
      y: t.house.y,
      z: 0,
    })!;
    t.lockDown(friend, other);
    const boards = s.world.services.get('player-bulletin-boards') as unknown as {
      thingMenu(viewer: Being, thing: unknown): { cliloc: number }[];
    };
    assert.deepEqual(
      boards.thingMenu(s.scripts.being(friend), s.scripts.thing(other)).map((e) => e.cliloc),
      [3006203],
    );
    // The level is kept on the board.
    assert.equal(s.world.items.get(board.serial)?.data?.props?.['secureLevel'], 'friend');
  });

  test('the owner deletes messages and banishes their posters, by the house rules for a ban', async () => {
    const t = await town();
    const { s, owner, board, house } = t;
    const friend = t.inside(2, 'Friend');
    const visitor = t.inside(3, 'Visitor');
    const gm = t.inside(4, 'Gm');
    gm.accessLevel = 1;
    t.edit({ friends: [friend.serial], public: true });
    t.lockDown(owner, board);
    for (const [who, text] of [
      [visitor, 'from the visitor'],
      [friend, 'from the friend'],
      [gm, 'from staff'],
      [owner, 'from the owner'],
    ] as const) {
      t.use(who);
      t.post(who, text);
    }
    t.use(owner);
    const goTo = (page: number): void => {
      while (t.shown(owner).page !== page) t.press(owner, 'down');
    };
    // Their own post has no Banish Poster; the rest do.
    goTo(4);
    assert.equal(t.has(owner, 'banish'), false);
    assert.equal(t.has(owner, 'delete'), true);
    goTo(2);
    t.press(owner, 'banish');
    assert.equal(s.clilocs(owner).at(-1), 1060750, 'a friend cannot be banished');
    goTo(3);
    t.press(owner, 'banish');
    assert.equal(s.clilocs(owner).at(-1), 501354, 'Uh oh...a bigger boot may be required.');
    goTo(1);
    t.press(owner, 'banish');
    assert.equal(s.clilocs(owner).at(-1), 1062417, 'That person has been banned from this house.');
    assert.equal(t.houses().bans(s.scripts.being(visitor), house.serial), true);
    assert.notEqual(visitor.y, house.y + 1, 'put out of the house');
    t.press(owner, 'banish');
    assert.equal(s.clilocs(owner).at(-1), 501356, 'This person is already banned!');
    // Banned, the window they had open answers no more, and the board does not open to them.
    s.world.relocate(visitor, { x: house.x, y: house.y + 1, z: 0 });
    t.press(visitor, 'post');
    assert.equal(
      s.clilocs(visitor).at(-1),
      1062398,
      'You are not allowed to post to this bulletin board.',
    );
    assert.equal(t.use(visitor), false);
    // Delete Message takes the one shown, and goes back to the first page.
    assert.equal(t.shown(owner).page, 1);
    t.press(owner, 'delete');
    assert.deepEqual([t.shown(owner).page, t.shown(owner).count], [0, 3]);
    t.press(owner, 'down');
    assert.equal(t.shown(owner).text, 'from the friend');
    // Staff see a button to change a post.
    t.use(gm);
    t.press(gm, 'down');
    assert.equal(t.has(owner, 'props'), false);
    t.press(gm, 'props');
    const window = [...gm.gumps.entries()].find(([, open]) => open.typeId !== t.gumpOf(gm)?.typeId);
    assert.ok(window && t.gumpOf(gm), 'the board, and the post to change beside it');
    // Its boxes: poster, time, words; its buttons: Apply, Cancel.
    answerGump(gm, window[0], window[1].typeId, {
      button: 1,
      switches: [],
      text: new Map([
        [1, String(owner.serial)],
        [2, '2020-01-02 03:04:05'],
        [3, 'changed by staff'],
      ]),
    });
    t.use(gm);
    t.press(gm, 'down');
    assert.deepEqual(
      [t.shown(gm).poster, t.shown(gm).time, t.shown(gm).text],
      ['Owner', '2020-01-02 03:04:05', 'changed by staff'],
    );
  });

  test('what a board holds is kept on it, across a restart', async () => {
    const t = await town();
    const { s, owner, board } = t;
    t.lockDown(owner, board);
    t.use(owner);
    t.press(owner, 'title');
    t.type(owner, 'Notices');
    t.post(owner, 'Kept');
    t.setLevel(owner, 'co-owner');
    const saved = JSON.parse(
      JSON.stringify(s.world.items.get(board.serial)?.data?.props),
    ) as Record<string, unknown>;
    assert.equal(saved['title'], 'Notices');
    assert.equal(saved['secureLevel'], 'co-owner');
    await s.scripts.load(null);
    assert.deepEqual(s.scripts.errors, []);
    t.use(owner);
    t.press(owner, 'down');
    assert.deepEqual(
      [t.shown(owner).title, t.shown(owner).count, t.shown(owner).text],
      ['Notices', 1, 'Kept'],
    );
  });

  test('before Age of Shadows there are no player bulletin boards', async () => {
    const s = scene();
    await s.scripts.load(null);
    assert.ok(!s.scripts.engine.era.atLeast('aos'));
    const at = { kind: 'world', map: 0, x: 10, y: 10, z: 0 } as const;
    assert.equal(s.scripts.createItem('player bulletin board south', at), undefined);
    assert.equal(s.scripts.createItem('player bulletin board east', at), undefined);
    assert.equal(s.world.services.get('player-bulletin-boards'), undefined);
  });
});
