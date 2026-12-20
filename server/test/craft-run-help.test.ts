import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { readGump } from '@uojs/protocol';
import { system, type Being, type Thing } from '../src/scripting/index.ts';
import type { CraftTrade } from '../src/world/content.ts';
import { answerGump, answerPrompt } from '../src/world/interaction.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { runicKind } from '../scripts/game/crafting/_materials.ts';
import type { Crafting, RunHelp } from '../scripts/game/crafting/crafting.ts';
import { scene, withLuck } from './support/scene.ts';

/**
 * A making of a number (MAKE NUMBER, MAKE MAX) changed by a shard's own script through
 * `crafting.helpRuns`: the most MAKE NUMBER takes, and another tool to go on with where the
 * tool wears out. With nothing given it is the game's own.
 */

const BLACKSMITHY = SKILL_NAMES.indexOf('Blacksmithy');
const [KATANA, TONGS, ANVIL, FORGE, INGOT] = [0x13ff, 0x0fbb, 0x0faf, 0x0fb1, 0x1bf2];
const MAKE_NUMBER = 1112623;

async function smithy(forbidUse?: (thing: Thing) => boolean) {
  const s = scene();
  if (forbidUse)
    s.scripts.builtin(
      system('no-use-test', ({ forbid }) => {
        forbid('use', (_by, thing) => forbidUse(thing) && 'Not that one.');
      }),
    );
  s.world.content = {
    ...s.world.content,
    crafts: {
      ...s.world.content.crafts,
      Blacksmithy: {
        skill: BLACKSMITHY,
        chanceAtMin: 0,
        recipes: [
          {
            label: 'katana',
            graphic: KATANA,
            group: 'Swords',
            skill: [44, 94],
            needs: [{ label: 'iron ingot', graphics: [INGOT], amount: 8 }],
          },
        ],
      },
    } as Record<string, CraftTrade>,
  } as typeof s.world.content;
  s.world.setEra('ej', { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  s.clock.advance(100);
  for (const [graphic, x, y] of [
    [ANVIL, 31, 30],
    [FORGE, 30, 32],
  ] as const)
    s.world.items.create(graphic, { kind: 'world', map: 0, x, y, z: 0 });
  const m = s.person(1, 'Hob', 30, 30, { [BLACKSMITHY]: 100 });
  const p: Being = s.scripts.being(m);
  s.give(m, INGOT, 200);
  const crafting = s.world.services.get('crafting') as unknown as Crafting;
  const tongs = (uses: number): Thing => {
    const one = s.scripts.thing(s.give(m, TONGS));
    one.set('uses', uses);
    return one;
  };
  const katanas = (): number => p.pack!.contents().filter((one) => one.graphic === KATANA).length;
  const press = (button: number): void => {
    const found = [...m.gumps.entries()].at(-1);
    assert.ok(found, 'a window is open');
    answerGump(m, found[0], found[1].typeId, { button, switches: [], text: new Map() });
  };
  /** The button beside these words (its line, or the client's words by number), in the window last sent. */
  const buttonFor = (words: string | number): number => {
    const sent = s.packets(m, 0xb0).at(-1);
    assert.ok(sent, 'a window was sent');
    const { layout, lines } = readGump(sent);
    const parts = [...layout.matchAll(/\{ ([^}]*) \}/g)].map((one) => one[1]!.split(' '));
    for (const [i, part] of parts.entries()) {
      if (part[0] !== 'button') continue;
      const next = parts[i + 1] ?? [];
      const said =
        next[0] === 'text'
          ? lines[Number(next[4])]
          : next[0] === 'xmfhtmltok'
            ? Number(next[8])
            : next[0]?.startsWith('xmfhtmlgump')
              ? Number(next[5])
              : undefined;
      if (said === words) return Number(part[7]);
    }
    return assert.fail(`no button for ${words}`);
  };
  /** Opens the tongs' window at the katana's own and presses MAKE NUMBER. */
  const askNumber = (tool: Thing): void => {
    s.scripts.use(m, s.world.items.get(tool.serial)!);
    press(buttonFor('Swords'));
    press(3);
    press(buttonFor(MAKE_NUMBER));
  };
  const type = (text: string): void => {
    const asked = m.promptRequest;
    assert.ok(asked, 'asked to type');
    answerPrompt(m, m.serial, asked.id, true, text);
  };
  /** Makes them as fast as they come, for long enough. */
  const work = (seconds: number): void =>
    withLuck(0.99, () => {
      for (let i = 0; i < seconds; i++) s.clock.advance(1000);
    });
  return { s, m, p, crafting, tongs, katanas, press, buttonFor, askNumber, type, work };
}

describe("a making of a number helped by a shard's own script", () => {
  test('with no help, a tool worn out stops it, and MAKE NUMBER takes at most a hundred', async () => {
    const w = await smithy();
    const first = w.tongs(1);
    w.tongs(50);
    w.askNumber(first);
    w.type('101');
    assert.equal(w.s.clilocs(w.m).at(-1), 1112587); // Invalid entry.
    w.askNumber(first);
    w.type('3');
    w.work(30);
    assert.equal(w.katanas(), 1);
    assert.ok(w.s.told(w.m).includes('You have worn out your tool!'));
  });

  test('given another tool, it goes on with it to the number asked', async () => {
    const w = await smithy();
    const asked: string[] = [];
    w.crafting.helpRuns({
      nextTool(by, tradeName, fits) {
        asked.push(tradeName);
        return by.pack?.contents().find(fits);
      },
    } satisfies RunHelp);
    const first = w.tongs(1);
    const second = w.tongs(50);
    w.askNumber(first);
    w.type('3');
    w.work(40);
    assert.equal(w.katanas(), 3);
    assert.deepEqual(asked, ['Blacksmithy']);
    assert.equal(second.data['uses'], 48);
    assert.equal(w.p.data['craftRun'], undefined);
  });

  test('where the worn tool was plain, a runic one does not fit', async () => {
    const w = await smithy();
    const offered: boolean[] = [];
    w.crafting.helpRuns({
      nextTool(by, _tradeName, fits) {
        const others =
          by.pack?.contents().filter((one) => w.crafting.tradeOf(one) === 'Blacksmithy') ?? [];
        offered.push(...others.map(fits));
        // Offered whatever fits or not: what does not is not taken.
        return others[0];
      },
    });
    const first = w.tongs(1);
    const runic = w.p.give(runicKind('valorite'))!;
    runic.set('uses', 50);
    w.askNumber(first);
    w.type('3');
    w.work(30);
    assert.equal(w.katanas(), 1);
    assert.deepEqual(offered, [false]);
    assert.equal(runic.data['uses'], 50);
    assert.equal(w.p.data['craftRun'], undefined);
  });

  test('a runic tool worn out goes on only with another of its metal', async () => {
    const w = await smithy();
    const fitting: [string | undefined, boolean][] = [];
    w.crafting.helpRuns({
      nextTool(by, _tradeName, fits) {
        const others =
          by.pack?.contents().filter((one) => w.crafting.tradeOf(one) === 'Blacksmithy') ?? [];
        fitting.push(...others.map((one): [string | undefined, boolean] => [one.kind, fits(one)]));
        return others.find(fits);
      },
    });
    const worn = w.p.give(runicKind('valorite'))!;
    worn.set('uses', 1);
    w.tongs(50);
    w.p.give(runicKind('verite'))!.set('uses', 50);
    const next = w.p.give(runicKind('valorite'))!;
    next.set('uses', 50);
    w.askNumber(worn);
    w.type('2');
    w.work(30);
    assert.equal(w.katanas(), 2);
    assert.deepEqual(
      fitting.filter(([, fits]) => fits).map(([kind]) => kind),
      ['valorite runic hammer'],
    );
    assert.equal(next.data['uses'], 49);
  });

  test('a tool gone any other way than worn out stops it still', async () => {
    const w = await smithy();
    let asked = 0;
    w.crafting.helpRuns({
      nextTool(by, _tradeName, fits) {
        asked += 1;
        return by.pack?.contents().find(fits);
      },
    });
    const first = w.tongs(50);
    w.tongs(50);
    w.askNumber(first);
    w.type('3');
    w.work(7);
    assert.equal(w.katanas(), 1);
    first.remove();
    w.work(30);
    assert.equal(w.katanas(), 1);
    assert.equal(asked, 0);
    assert.equal(w.p.data['craftRun'], undefined);
  });

  test('one set to repair, or of a skill bonus where the worn one was plain, does not fit', async () => {
    const w = await smithy();
    const fitting: [number, boolean][] = [];
    w.crafting.helpRuns({
      nextTool(by, _tradeName, fits) {
        const others =
          by.pack?.contents().filter((one) => w.crafting.tradeOf(one) === 'Blacksmithy') ?? [];
        fitting.push(...others.map((one): [number, boolean] => [one.serial, fits(one)]));
        return others.find(fits);
      },
    });
    const first = w.tongs(1);
    const mending = w.tongs(50);
    mending.set('repairMode', true);
    const ancient = w.tongs(50);
    ancient.set('skillBonuses', { Blacksmithy: 10 });
    const plain = w.tongs(50);
    w.askNumber(first);
    w.type('2');
    w.work(30);
    assert.equal(w.katanas(), 2);
    assert.deepEqual(
      fitting.filter(([, fits]) => fits).map(([serial]) => serial),
      [plain.serial],
    );
    assert.equal(mending.data['uses'], 50);
    assert.equal(ancient.data['uses'], 50);
  });

  test("one the shard's rules forbid them to use does not fit", async () => {
    let barred = 0;
    const w = await smithy((thing) => thing.serial === barred);
    const fitting: boolean[] = [];
    w.crafting.helpRuns({
      nextTool(by, _tradeName, fits) {
        const others = by.pack?.contents().filter((one) => one.graphic === TONGS) ?? [];
        fitting.push(...others.map(fits));
        return others.find(fits);
      },
    });
    const first = w.tongs(1);
    barred = w.tongs(50).serial;
    w.askNumber(first);
    w.type('2');
    w.work(30);
    assert.equal(w.katanas(), 1);
    assert.deepEqual(fitting, [false]);
  });

  test("a tool gone on with that the shard's rules then forbid stops it", async () => {
    let barred = 0;
    const w = await smithy((thing) => thing.serial === barred);
    w.crafting.helpRuns({ nextTool: (by, _tradeName, fits) => by.pack?.contents().find(fits) });
    const first = w.tongs(1);
    const second = w.tongs(50);
    w.askNumber(first);
    w.type('5');
    w.work(10);
    assert.equal(w.katanas(), 2);
    barred = second.serial;
    w.work(30);
    assert.ok(w.katanas() <= 3, 'at most the one under way');
    assert.equal(w.p.data['craftRun'], undefined);
    assert.ok(w.s.told(w.m).includes('Not that one.'));
  });

  test("the last of the number is held to the shard's rules on the tool gone on with too", async () => {
    let barred = 0;
    const w = await smithy((thing) => thing.serial === barred);
    w.crafting.helpRuns({ nextTool: (by, _tradeName, fits) => by.pack?.contents().find(fits) });
    const first = w.tongs(1);
    const second = w.tongs(50);
    w.askNumber(first);
    w.type('2');
    w.work(7);
    assert.equal(w.katanas(), 1);
    // The second, the last, begun with the other tongs: barred while it is being made.
    w.work(2);
    assert.equal(w.p.data['crafting'], true);
    barred = second.serial;
    w.work(10);
    assert.equal(w.katanas(), 1);
    assert.ok(w.s.told(w.m).includes('Not that one.'));
  });

  test('a tool gone on with that is then set to repair stops it', async () => {
    const w = await smithy();
    w.crafting.helpRuns({ nextTool: (by, _tradeName, fits) => by.pack?.contents().find(fits) });
    const first = w.tongs(1);
    const second = w.tongs(50);
    w.askNumber(first);
    w.type('5');
    w.work(9);
    assert.equal(w.p.data['crafting'], true, 'the second begun with the other tongs');
    second.set('repairMode', true);
    w.work(30);
    assert.equal(w.katanas(), 1);
    assert.ok(w.s.told(w.m).includes('That tool is set to repair.'));
    assert.equal(w.p.data['craftRun'], undefined);
    // No trade's window comes back on it, but it still mends, as a tool set to repair is for.
    assert.equal(w.m.gumps.size, 0);
    const katana = w.p.pack!.contents().find((one) => one.graphic === KATANA)!;
    w.crafting.repair(w.p, second, katana);
    assert.notEqual(w.s.told(w.m).at(-1), 'That tool is set to repair.');
    assert.equal(w.s.told(w.m).at(-1), 'That item is in full repair.');
  });

  test('MAKE NUMBER takes as many as it allows, and is the game’s own again once the help is taken away', async () => {
    const w = await smithy();
    w.crafting.helpRuns({ most: () => 500 });
    const tool = w.tongs(50);
    w.askNumber(tool);
    assert.equal(w.s.told(w.m).at(-1), 'You may make up to 500 here.');
    w.type('501');
    assert.equal(w.s.clilocs(w.m).at(-1), 1112587); // Invalid entry.
    w.askNumber(tool);
    w.type('250');
    assert.equal((w.p.data['craftRun'] as { total: number } | undefined)?.total, 250);
    w.s.clock.advance(1000);
    w.crafting.helpRuns(undefined);
    // CANCEL MAKE, then once more: a hundred at most.
    w.s.scripts.use(w.m, w.s.world.items.get(tool.serial)!);
    w.press(w.buttonFor(1112698));
    assert.equal(w.p.data['craftRun'], undefined);
    w.work(10);
    w.askNumber(tool);
    w.type('101');
    assert.equal(w.s.clilocs(w.m).at(-1), 1112587);
  });
});
