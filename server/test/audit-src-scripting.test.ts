import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { system, type Canvas, type SystemTools } from '../src/scripting/index.ts';
import { canvasLayout } from '../src/scripting/runtime.ts';
import { clientGone, rejoin } from '../src/world/departure.ts';
import { answerGump } from '../src/world/interaction.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { scene } from './support/scene.ts';
import { FLOOR, testTerrain } from './support/terrain.ts';

type Scene = ReturnType<typeof scene>;

const GOLD = 0x0eed;

/** A scene with every script read, and a system's tools to use as the system would. */
async function withSystem(name = 'audit-tests'): Promise<{ s: Scene; t: SystemTools }> {
  const s = scene();
  let tools: SystemTools | undefined;
  s.scripts.builtin(system(name, (handed) => void (tools = handed)));
  await s.scripts.load(null);
  assert.ok(tools);
  return { s, t: tools };
}

/** What closing a connection needs of a scene. */
const departing = (s: Scene) => ({
  world: s.world,
  loop: s.loop,
  combat: s.combat,
  magic: s.magic,
  afflictions: { clear: () => undefined } as never,
});

const WINDOW: Canvas = {
  width: 200,
  height: 100,
  parts: [{ x: 10, y: 10, button: 'yes' }],
};

/** The packets of a kind a mobile has been sent since a count was taken. */
const sentSince = (s: Scene, mobile: Mobile, id: number, before: number): number =>
  s.packets(mobile, id).length - before;

describe('windows of a player who leaves', () => {
  test('a window open as the connection closes is answered as closed, and the player is asked afresh on coming back', async () => {
    const { s } = await withSystem();
    const player = s.person(1, 'Player', 10, 10);
    const who = s.scripts.being(player);
    const answers: (string | undefined)[] = [];
    who.showThen(WINDOW, (answer) => void answers.push(answer?.button));
    const waiting = who.show({ ...WINDOW, kind: 7 });
    assert.deepEqual(answers, [], 'nothing answered while they look at it');

    const deps = departing(s);
    clientGone(deps, player, 'acct');
    assert.equal(s.world.mobiles.get(1), player, 'lingering in the world');
    assert.deepEqual(answers, [undefined], 'told as a close');
    assert.equal(await waiting, undefined, 'and so is the one waited on');

    // Back within their time: a window of the same kind is theirs to answer, and the old one is not answered again.
    assert.equal(rejoin(deps, 1), player);
    player.client = { version: undefined, send: () => undefined };
    who.showThen(WINDOW, (answer) => void (answers as (string | undefined)[]).push(answer?.button));
    const [serial, open] = [...player.gumps.entries()].at(-1) ?? [];
    assert.ok(serial !== undefined && open);
    answerGump(player, serial, open.typeId, { button: 1, switches: [], text: new Map() });
    assert.deepEqual(answers, [undefined, 'yes']);
  });

  test('one who leaves the world at once has their windows answered too', async () => {
    const { s } = await withSystem();
    const player = s.person(1, 'Staff', 10, 10);
    // Staff do not linger.
    player.accessLevel = 1;
    const who = s.scripts.being(player);
    let answered = 0;
    who.showThen(WINDOW, (answer) => {
      assert.equal(answer, undefined);
      answered++;
    });
    clientGone(departing(s), player, 'acct');
    assert.equal(s.world.mobiles.get(1), undefined, 'gone from the world');
    assert.ok(s.events.some((e) => e.type === 'player.leave'));
    assert.equal(answered, 1);
  });

  test('a script that shows its window again whenever it is closed does not go round for ever once its player is gone', async () => {
    const { s } = await withSystem();
    const player = s.person(1, 'Player', 10, 10);
    const who = s.scripts.being(player);
    let shown = 0;
    const open = (): void => {
      shown++;
      who.showThen(WINDOW, (answer) => {
        if (!answer) open();
      });
    };
    open();
    clientGone(departing(s), player, 'acct');
    assert.ok(shown > 1 && shown < 200, `shown ${shown} times`);
    assert.ok(
      s.scripts.errors.some((error) => error.message.includes('no client to see it')),
      'and it is said',
    );
    // The same, waited on: the game goes on.
    let asked = 0;
    const ask = async (): Promise<void> => {
      for (;;) {
        asked++;
        if (await who.show(WINDOW)) return;
      }
    };
    void ask();
    await new Promise((resolve) => setImmediate(resolve));
    assert.ok(asked < 200, `asked ${asked} times`);
  });

  test('a window shown in answer to the closing of one it replaces is closed too', async () => {
    const { s } = await withSystem();
    const player = s.person(1, 'Player', 10, 10);
    const who = s.scripts.being(player);
    const log: string[] = [];
    // The first, closed, shows a second of its kind.
    who.showThen(WINDOW, () => {
      log.push('first closed');
      who.showThen(WINDOW, (answer) => void log.push(`second ${answer?.button ?? 'closed'}`));
    });
    who.showThen(WINDOW, (answer) => void log.push(`third ${answer?.button ?? 'closed'}`));
    assert.deepEqual(log, ['first closed', 'second closed']);
    assert.equal(player.gumps.size, 1, 'one window of the kind is open');
    const [serial, open] = [...player.gumps.entries()].at(-1) ?? [];
    assert.ok(serial !== undefined && open);
    answerGump(player, serial, open.typeId, { button: 1, switches: [], text: new Map() });
    assert.deepEqual(log, ['first closed', 'second closed', 'third yes']);
  });
});

describe("a window's numbers and words", () => {
  test('a number a button says is its own, though a button before it says none', () => {
    const laid = canvasLayout(
      {
        width: 200,
        height: 100,
        parts: [
          { x: 0, y: 0, button: 'first' },
          { x: 0, y: 20, button: 'second', id: 1 },
          { x: 0, y: 40, button: 'third' },
          { x: 0, y: 60, button: 'fourth', id: 3 },
        ],
      },
      undefined,
    );
    assert.deepEqual(
      [...laid.buttons].sort(([a], [b]) => a - b),
      [
        [1, 'second'],
        [2, 'first'],
        [3, 'fourth'],
        [4, 'third'],
      ],
    );
    assert.ok(laid.layout.toString().includes('{ button 0 0 4005 4007 1 0 2 }'));
  });

  test('ticks and round buttons likewise', () => {
    const laid = canvasLayout(
      {
        width: 200,
        height: 100,
        parts: [
          { x: 0, y: 0, check: 'a' },
          { x: 0, y: 20, check: 'b', id: 1 },
          { x: 0, y: 40, radio: 'c' },
          { x: 0, y: 60, radio: 'd', id: 2 },
          { x: 0, y: 80, check: 'e', id: 0 },
        ],
      },
      undefined,
    );
    assert.deepEqual(laid.checks, ['a', 'b', 'c', 'd', 'e']);
    assert.deepEqual(laid.switches, [3, 1, 4, 2, 0]);
    assert.equal(new Set(laid.switches).size, laid.switches.length, 'each its own');
  });

  test('a line, what a box holds and what fills a blank are sent whole', () => {
    const long = 'word '.repeat(80).trim();
    const laid = canvasLayout(
      {
        width: 200,
        height: 100,
        parts: [
          { x: 0, y: 0, text: long },
          { x: 0, y: 20, entry: 'typed', width: 100, value: long },
          { x: 0, y: 40, cliloc: 1042971, width: 100, height: 20, args: 'x'.repeat(600) },
        ],
      },
      undefined,
    ).layout;
    assert.equal(long.length, 399);
    assert.deepEqual(laid.lines, [long, long]);
    assert.ok(laid.toString().includes(`@${'x'.repeat(600)}@`));
  });
});

describe('what the engine offers', () => {
  test('the wall clock is the time outside, whatever the game clock says', async () => {
    const { s, t } = await withSystem();
    const real = Date.now;
    try {
      Date.now = () => 1_700_000_000_500;
      assert.equal(t.engine.wallClock(), 1_700_000_000.5);
      const game = t.engine.now();
      s.clock.advance(60_000);
      assert.equal(t.engine.now(), game + 60, 'the game clock moved on');
      assert.equal(t.engine.wallClock(), 1_700_000_000.5, 'the wall clock is not the game clock');
      Date.now = () => 1_700_000_090_000;
      assert.equal(t.engine.wallClock(), 1_700_000_090);
    } finally {
      Date.now = real;
    }
  });

  test('the trades are worked out once for the content, and again when the content is read afresh', async () => {
    const { s, t } = await withSystem();
    const first = t.engine.crafts();
    assert.equal(t.engine.crafts(), first, 'the same trades, not a copy');
    const [name, trade] = Object.entries(s.world.content.crafts)[0] ?? [];
    assert.ok(name !== undefined && trade);
    assert.equal(first[name]?.recipes.length, trade.recipes.length);
    s.world.content = { ...s.world.content, crafts: { [name]: { ...trade, recipes: [] } } };
    const second = t.engine.crafts();
    assert.notEqual(second, first);
    assert.deepEqual(Object.keys(second), [name]);
    assert.equal(second[name]?.recipes.length, 0);
  });

  test('what is near a spot at its height is not what is on the floor above', async () => {
    const { s, t } = await withSystem();
    const forge = 0x0fb1;
    const anvil = 0x0faf;
    s.world.items.create(forge, { kind: 'world', map: 0, x: 31, y: 30, z: 0 });
    s.world.items.create(anvil, { kind: 'world', map: 0, x: 31, y: 30, z: 40 });
    const near = (z?: number): number[] =>
      t.engine
        .fixturesNear({ map: 0, x: 30, y: 30, ...(z !== undefined ? { z } : {}) }, 2)
        .sort((a, b) => a - b);
    assert.deepEqual(near(), [anvil, forge], 'at any height, where none is said');
    assert.deepEqual(near(0), [forge]);
    assert.deepEqual(near(16), [forge], 'sixteen away is near enough');
    assert.deepEqual(near(20), []);
    assert.deepEqual(near(40), [anvil]);
  });

  test('a thing is made on the floor said where there is one, and on the ground otherwise', async () => {
    const { s, t } = await withSystem();
    const terrain = testTerrain();
    s.world.tileData = terrain.data;
    s.world.map(0).tiles = terrain.tiles;
    // A floor twenty up, over grass.
    s.world.items.create(FLOOR, { kind: 'world', map: 0, x: 50, y: 50, z: 20 });
    const heightOf = (z?: number): number | undefined =>
      t.shard.create(GOLD, { map: 0, x: 50, y: 50, ...(z !== undefined ? { z } : {}) })?.spot?.z;
    assert.equal(heightOf(), 0, 'on the ground, with no height said');
    assert.equal(heightOf(20), 20, 'on the floor said');
    assert.equal(heightOf(7), 0, 'not in the air');
    assert.equal(heightOf(0), 0);
  });

  test('a wait that is no number is thrown back at the script, and the timers go on', async () => {
    const { s, t } = await withSystem();
    const nothing = Number.NaN;
    let ran = 0;
    assert.throws(() => t.engine.later(nothing, () => ran++), TypeError);
    assert.throws(() => t.after(nothing, () => ran++), TypeError);
    assert.throws(() => t.every(nothing, () => ran++), TypeError);
    const cow = s.npcs.spawn('cow', { map: 0, x: 33, y: 30, z: 0 }, 0);
    assert.ok(cow);
    assert.throws(() => s.scripts.being(cow).after(nothing, () => ran++), TypeError);
    t.engine.later(1, () => ran++);
    t.after(2, () => ran++);
    s.clock.advance(3000);
    assert.equal(ran, 2);
  });
});

describe('numbers a script hands over that are no numbers', () => {
  test('gold is not paid, piles are not split, used up or added to, and nobody is mended by them', async () => {
    const { s } = await withSystem();
    const player = s.person(1, 'Player', 10, 10);
    const who = s.scripts.being(player);
    const nothing = Number.NaN;
    const pile = s.scripts.thing(s.give(player, GOLD, 500));
    const pack = who.pack;
    assert.ok(pack);

    assert.equal(who.pay(nothing), false);
    assert.equal(pack.takeGold(nothing), false);
    assert.equal(pile.split(nothing), undefined);
    assert.equal(pile.consume(nothing), false);
    assert.equal(pile.consume(-5), false);
    pile.setAmount(nothing);
    pack.add(GOLD, nothing);
    assert.equal(pile.exists, true);
    assert.equal(pile.amount, 500);
    assert.equal(who.gold, 500);
    assert.equal(who.give(GOLD, nothing)?.amount, 1, 'one, where how many is not said');

    // What is right still is.
    assert.equal(pile.consume(100), true);
    assert.equal(pack.add(GOLD, 50)?.amount, 450);
    assert.equal(who.pay(50), true);
    assert.equal(who.gold, 401);

    player.hits = 10;
    player.stam = 10;
    player.mana = 10;
    who.heal(nothing);
    who.refresh(nothing);
    who.setHits(nothing);
    who.setStam(nothing);
    who.setMana(nothing);
    assert.equal(who.drainMana(nothing), 0);
    assert.deepEqual([player.hits, player.stam, player.mana], [10, 10, 10]);
  });
});

describe('asking the rules through the engine', () => {
  test('the rule on putting is asked about an offer, and nothing is asked about what is gone', async () => {
    const { s, t } = await withSystem();
    const player = s.person(1, 'Player', 10, 10);
    const other = s.person(2, 'Other', 11, 10);
    const who = s.scripts.being(player);
    const pack = who.pack;
    assert.ok(pack);
    const coin = s.scripts.thing(s.give(player, GOLD, 5));
    const asked: string[] = [];
    t.forbid('put', (_by, { thing, into }) => {
      asked.push(`${thing.amount} into ${into.serial}`);
      return thing.amount === 5 && 'Not five.';
    });
    t.forbid('harm', (_by, target) => target.name === 'Other' && 'Not them.');
    const ask = t.engine.forbidden as (
      what: string,
      by: typeof who,
      about: unknown,
    ) => string | undefined;

    assert.equal(ask('put', who, { thing: coin, into: pack }), 'Not five.');
    assert.deepEqual(asked, [`5 into ${pack.serial}`]);
    assert.equal(ask('put', who, coin), undefined, 'a thing alone is no offer');
    assert.equal(asked.length, 1);

    const them = s.scripts.being(other);
    assert.equal(t.engine.forbidden('harm', who, them), 'Not them.');
    s.world.remove(other);
    assert.equal(t.engine.forbidden('harm', who, them), undefined, 'nobody to ask about');
  });
});

describe('a handle on one who has gone', () => {
  test('turning them, or drawing them afresh, shows nobody someone who is not there', async () => {
    const { s } = await withSystem();
    const gone = s.person(1, 'Gone', 10, 10);
    const watcher = s.person(2, 'Watcher', 11, 10);
    const who = s.scripts.being(gone);
    const [moving, described, removed] = [0x77, 0x78, 0x1d].map(
      (id) => s.packets(watcher, id).length,
    ) as [number, number, number];
    who.face(3);
    assert.equal(sentSince(s, watcher, 0x77, moving), 1, 'seen to turn while they are there');

    s.world.remove(gone);
    assert.equal(who.gone, true);
    const turned = s.packets(watcher, 0x77).length;
    who.face(5);
    who.redraw();
    assert.equal(sentSince(s, watcher, 0x77, turned), 0);
    assert.equal(sentSince(s, watcher, 0x78, described), 0);
    assert.equal(sentSince(s, watcher, 0x1d, removed), 0);
  });
});
