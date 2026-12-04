import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import '../src/scripting/own-packages.ts';
import { system, type Being, type SystemTools, type Thing } from '../src/scripting/index.ts';
import { DEFAULT_MAPS } from '../src/world/definitions.ts';
import { answerGump } from '../src/world/interaction.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { button, text, window, windowKind } from '../scripts/game/_ui/index.ts';
import { game, type Game, type GameHolder, type GameRun } from '../scripts/game/games/_api.ts';
import { scene } from './support/scene.ts';

/**
 * What a game on the library does for itself that every game did alike: a run begun on a field
 * (`beginRun`), the runs under way (`runsUnderWay`), a Hall entry and a run's seconds (`hallEntry`,
 * `secondsOf`), a gate's line and watch buttons (`gatePress`) and a game's own window for the plain
 * asking of a gathering (`askWindow`), the game's own checks before a gathering (`check`), the word
 * when the fields cannot be had (`words.unreachable`) and giving up while a run ends (`giveUp`'s
 * `whileEnding`). A small game of its own, on a scene with every script read.
 */

type Holder = GameHolder;
interface Run extends GameRun<Holder> {
  since: number;
  made: number;
}

const KIND_ASK = windowKind(0x7ff8, import.meta.url, 'games test: asked');
const ROOMS = [
  [5000, 100, 20, 20],
  [5040, 100, 20, 20],
] as const;

async function world(words?: { full?: string; unreachable?: string }) {
  const s = scene();
  for (const def of DEFAULT_MAPS)
    if (def.id <= 1) s.world.maps.set(def.id, { ...def, tiles: undefined });
  let g: Game<Run, Holder, 'done' | 'gave up' | 'ended' | 'interrupted'> | undefined;
  let tools: SystemTools | undefined;
  s.scripts.builtin(
    system('games-test', (handed) => {
      tools = handed;
      g = game<Run, Holder, 'done' | 'gave up' | 'ended' | 'interrupted'>(handed, {
        system: 'games-test',
        title: 'The Trial',
        run: ['trial', 'trials'],
        most: 4,
        map: () => 1,
        fields: {
          kind: 'games test field',
          title: 'the Trial',
          rooms: ROOMS,
          left: () => 'gave up',
          ended: () => 'ended',
          interrupted: 'interrupted',
          file: import.meta.url,
        },
        ...(words ? { words } : {}),
      });
    }),
  );
  await s.scripts.load(null);
  assert.ok(g && tools);
  const being = (m: Mobile): Being => s.scripts.being(m);
  const person = (serial: number, name: string): Mobile => s.person(serial, name, 10, 10);
  const holderOf = (who: Being): Holder => ({
    serial: who.serial,
    name: who.name,
    owner: g!.ownerOf(who),
  });
  /** A run made the usual way, with a count of how many were made. */
  let made = 0;
  const how = (refuse: (who: Being) => string | undefined = () => undefined) => ({
    make: (id: number, instance: Run['instance']): Run => ({
      id,
      field: { number: instance.roomNumber + 1 },
      instance,
      holders: [],
      began: tools!.engine.now(),
      since: tools!.engine.wallClock(),
      ending: false,
      made: ++made,
    }),
    join: (run: Run, who: Being) =>
      refuse(who) ?? g!.join(run, who, run.instance.entry, holderOf(who)),
  });
  return { s, g, tools, being, person, how, made: () => made };
}

describe('a game: its runs', () => {
  test('beginRun: the field opened, the run made and joined, then started; nobody on, the field ended', async () => {
    const w = await world();
    const ann = w.person(1, 'Ann');
    const bob = w.person(2, 'Bob');
    const run = w.g.beginRun(0, [w.being(ann), w.being(bob)], w.how());
    assert.ok(typeof run === 'object');
    assert.equal(run.field.number, 1);
    assert.deepEqual(
      run.holders.map((h) => h.name),
      ['Ann', 'Bob'],
    );
    assert.equal(w.g.runs.get(run.id), run, 'started');
    assert.deepEqual(w.g.runsUnderWay(), [run]);

    // One refused is told why, the rest go on.
    const cid = w.person(3, 'Cid');
    const dee = w.person(4, 'Dee');
    const told: string[] = [];
    const refused = w.how((who) => (who.name === 'Cid' ? 'Not you.' : undefined));
    const cidBeing = w.being(cid);
    const tell = cidBeing.tell.bind(cidBeing);
    cidBeing.tell = (words: string) => {
      told.push(words);
      tell(words);
    };
    const second = w.g.beginRun(1, [cidBeing, w.being(dee)], refused);
    assert.ok(typeof second === 'object');
    assert.deepEqual(
      second.holders.map((h) => h.name),
      ['Dee'],
    );
    assert.deepEqual(told, ['Not you.']);

    // Every field taken: why not, and no run made.
    const before = w.made();
    assert.equal(typeof w.g.beginRun(0, [w.being(w.person(5, 'Eve'))], w.how()), 'string');
    assert.equal(w.made(), before, 'nothing made');
  });

  test('beginRun: nobody could go on, the field ended and nothing started', async () => {
    const w = await world();
    const ann = w.person(1, 'Ann');
    const nobody = w.how(() => 'Not today.');
    assert.equal(w.g.beginRun(0, [w.being(ann)], nobody), 'Nobody could go onto the field.');
    assert.equal(w.g.runs.size, 0);
    // The field is free again: a run may begin on it.
    const run = w.g.beginRun(0, [w.being(ann)], w.how());
    assert.ok(typeof run === 'object');
    assert.equal(run.field.number, 1);
  });

  test('runsUnderWay leaves out a run ending; secondsOf and hallEntry as the games wrote them', async () => {
    const w = await w0();
    const ann = w.person(1, 'Ann');
    const bob = w.person(2, 'Bob');
    const one = w.g.beginRun(0, [w.being(ann)], w.how()) as Run;
    const two = w.g.beginRun(1, [w.being(bob)], w.how()) as Run;
    assert.deepEqual(w.g.runsUnderWay(), [one, two]);
    two.ending = true;
    assert.deepEqual(w.g.runsUnderWay(), [one]);

    w.s.clock.advance(12_600);
    assert.equal(w.g.secondsOf(one), Math.round(w.tools.engine.now() - one.began));
    assert.equal(w.g.secondsOf(one), 13);

    const entry = w.g.hallEntry(one.holders, { score: 40, seconds: 13, shrine: true });
    // In the order every game wrote it: names, owners, the game's own, then when.
    assert.deepEqual(Object.keys(entry), ['names', 'owners', 'score', 'seconds', 'shrine', 'at']);
    assert.deepEqual(entry, {
      names: ['Ann'],
      owners: [one.holders[0]!.owner],
      score: 40,
      seconds: 13,
      shrine: true,
      at: Math.round(w.tools.engine.wallClock()),
    });
  });
});

/** The same world (a name the tests above read more easily). */
const w0 = world;

describe('a game: its gate', () => {
  test("gatePress: the line's two buttons, told and drawn again; watching a field; anything else the game's", async () => {
    const w = await world();
    const ann = w.being(w.person(1, 'Ann'));
    const told: string[] = [];
    let redrawn = 0;
    ann.tell = (words: string) => void told.push(words);
    ann.redraw = () => void redrawn++;

    // A field free: nothing to wait for.
    assert.equal(w.g.gatePress(ann, 'line'), 'kept');
    assert.deepEqual(told, ['A field is free: begin at the gate.']);
    assert.equal(w.g.gatePress(ann, 'leave line'), 'kept');
    assert.deepEqual(told.at(-1), 'You are not in line.');
    assert.equal(redrawn, 2);

    // No run on the field: over, in the game's own word.
    assert.equal(w.g.gatePress(ann, { watch: 2 }), 'kept');
    assert.equal(told.at(-1), 'That trial is over.');
    // The game's own presses are left to it.
    for (const other of ['begin', { page: 2 }, { take: 'cloak' }, 7, null])
      assert.equal(w.g.gatePress(ann, other), undefined);
    assert.equal(told.length, 3);
    assert.equal(redrawn, 2);

    // A run there: watched, and the gate's window closes.
    const run = w.g.beginRun(1, [w.being(w.person(2, 'Bob'))], w.how()) as Run;
    assert.equal(w.g.gatePress(ann, { watch: 2 }), 'closed');
    assert.equal(w.g.watchingOf(ann), run);
    // Watching already: why not, and the window stays.
    assert.equal(w.g.gatePress(ann, { watch: 2 }), 'kept');
    assert.equal(told.at(-1), 'You are on a trial already.');
  });

  test("askWindow: the game's own window drawn for the plain asking, its yes taken as coming", async () => {
    const w = await world();
    const m = w.person(1, 'Ann');
    const ann = w.being(m);
    const gate = {
      serial: 0x4000_0001,
      map: ann.map,
      spot: { x: ann.x, y: ann.y, z: ann.z },
      exists: true,
    } as unknown as Thing;
    const began: string[][] = [];
    const why = w.g.gather<true>(ann, gate, {
      seconds: 20,
      askWindow: (who, leading) =>
        window<boolean>(
          { title: 'Called', width: 200, kind: KIND_ASK },
          text(`${who.name}${leading ? ', leading' : ''}`),
          button(true, { label: 'Yes' }),
        ),
      ready: (_index, going) => void began.push(going.map(({ who }) => who.name)),
    });
    assert.equal(why, undefined);
    const shown = [...m.gumps].find(([, one]) => one.typeId === 0x5000 + KIND_ASK);
    assert.ok(shown, 'the own window is shown, in place of the plain "come along?"');
    answerGump(m, shown[0], shown[1].typeId, {
      button: 1,
      switches: [],
      text: new Map(),
    });
    assert.deepEqual(began, [['Ann']]);
  });
});

describe('a game: before a gathering, and giving up', () => {
  const gateBy = (who: Being): Thing =>
    ({
      serial: 0x4000_0001,
      map: who.map,
      spot: { x: who.x, y: who.y, z: who.z },
      exists: true,
    }) as unknown as Thing;

  test("check: the game's own after the library's bars, before the fields are looked at", async () => {
    const w = await world({ full: 'All taken.' });
    const ann = w.being(w.person(1, 'Ann'));
    const gate = gateBy(ann);
    let checked = 0;
    const check = () => (checked++, 'Not yet.');
    // The library's bar first (on a run already): the game's own check is not asked.
    const bob = w.being(w.person(2, 'Bob'));
    w.g.beginRun(0, [bob], w.how());
    const busy = w.g.gather(bob, gateBy(bob), { seconds: 20, check, ready: () => undefined });
    assert.ok(busy && busy !== 'Not yet.', busy);
    assert.equal(checked, 0);
    // Then the game's own, before the fields: every field taken, still the game's word.
    w.g.beginRun(1, [w.being(w.person(3, 'Cid'))], w.how());
    assert.equal(w.g.gather(ann, gate, { seconds: 20, check, ready: () => undefined }), 'Not yet.');
    assert.equal(checked, 1);
    // Nothing said by the game: the fields are looked at.
    assert.equal(
      w.g.gather(ann, gate, { seconds: 20, check: () => undefined, ready: () => undefined }),
      'All taken.',
    );
  });

  test('words.unreachable: said when the fields cannot be had at all; full when not given', async () => {
    for (const [words, said] of [
      [{ full: 'All taken.', unreachable: 'Out of reach.' }, 'Out of reach.'],
      [{ full: 'All taken.' }, 'All taken.'],
    ] as const) {
      const w = await world(words);
      const ann = w.being(w.person(1, 'Ann'));
      const service = w.tools.engine.service.bind(w.tools.engine);
      w.tools.engine.service = (<Api extends object>(name: string) =>
        name === 'instances' ? undefined : service<Api>(name)) as typeof w.tools.engine.service;
      assert.equal(w.g.gather(ann, gateBy(ann), { seconds: 20, ready: () => undefined }), said);
    }
  });

  test('giveUp: refused while the run ends, unless whileEnding', async () => {
    for (const whileEnding of [false, true]) {
      const w = await world();
      const m = w.person(1, 'Ann');
      const ann = w.being(m);
      const run = w.g.beginRun(0, [ann, w.being(w.person(2, 'Bob'))], w.how()) as Run;
      run.ending = true;
      w.g.giveUp(run, run.holders[0]!, undefined, { whileEnding });
      const shown = [...m.gumps].find(([, one]) => one.typeId === 0x2002);
      assert.equal(Boolean(shown), whileEnding, 'the window drawn only while allowed');
      if (!shown) continue;
      answerGump(m, shown[0], shown[1].typeId, { button: 1, switches: [], text: new Map() });
      assert.equal(Boolean(run.holders[0]!.left), true, 'gone home');
    }
  });
});
