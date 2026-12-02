import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Thing } from '../src/scripting/index.ts';
import { answerGump } from '../src/world/interaction.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import type { Underworld } from '../scripts/game/features/underworld/index.ts';
import { MAZE_PATH, MAZE_PUZZLES } from '../scripts/game/features/underworld/_data.ts';
import type { ValleyOfOne } from '../scripts/game/features/valley-of-one/index.ts';
import { LOCK_PATHS, QUESTS } from '../scripts/game/features/valley-of-one/_data.ts';
import { bestiary } from './support/game.ts';
import { scene } from './support/scene.ts';
import { recordWindows } from './support/window-goldens.ts';

recordWindows('w9a-puzzles');

/**
 * The puzzles' windows, as the game sends them, each shown and answered as
 * the client would: the Underworld's (the golden compass, the rolled map,
 * the maze's crystal board, the Puzzle Room's and the Experimental Room's
 * stone confirmations, the circuit and the cylinders), the trap training
 * kits' circuit and slider, a treasure chest's removal asked, and the Valley
 * of One's enclosure lock. Their golden, written before the windows moved
 * onto the window library, proves each classic one is sent as it was.
 */

const TER_MUR = 5;
const skill = (name: string): number => SKILL_NAMES.indexOf(name);

/** The last window of a kind someone has open, pressed. */
function press(m: Mobile, kind: number, button: number, switches: number[] = []): void {
  const open = [...m.gumps].filter(([, g]) => g.typeId === 0x5000 + kind).at(-1);
  assert.ok(open, `${m.name} has no window of kind ${kind.toString(16)} open`);
  answerGump(m, open[0], open[1].typeId, { button, switches, text: new Map() });
}
/** The last window someone has open, pressed. */
function pressLast(m: Mobile, button: number, switches: number[] = []): void {
  const open = [...m.gumps].at(-1);
  assert.ok(open, `${m.name} has no window open`);
  answerGump(m, open[0], open[1].typeId, { button, switches, text: new Map() });
}

async function underworld() {
  const s = scene();
  for (const map of [
    { id: 0, name: 'Felucca', width: 7168, height: 4096 },
    { id: 1, name: 'Trammel', width: 7168, height: 4096 },
    { id: TER_MUR, name: 'Ter Mur', width: 1280, height: 4096, since: 'sa' as const },
  ])
    s.world.maps.set(map.id, { ...map, fileIndex: map.id, tiles: undefined });
  const wanted = new Set(['navrey']);
  for (const kind of await bestiary()) if (wanted.has(kind.key)) s.scripts.builtin(kind);
  s.world.setEra('sa', { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  s.clock.advance(100);
  const u = s.world.services.get('underworld') as unknown as Underworld;
  assert.ok(u.generate() > 0);
  const being = (m: Mobile): Being => s.scripts.being(m);
  const at = (x: number, y: number, z = 0) => ({ map: TER_MUR, x, y, z });
  const person = (serial: number, spot: ReturnType<typeof at>, skills = {}) => {
    const m = s.person(serial, `P${serial}`, 10, 10, skills);
    s.world.relocate(m, spot);
    return m;
  };
  const thingOf = (kind: string): Thing => {
    const found = [...s.world.items.all()].find((one) => one.data?.kind === kind);
    assert.ok(found, kind);
    return s.scripts.thing(found);
  };
  const thingAt = (spot: ReturnType<typeof at>, kind: string): Thing => {
    const found = s.world.items
      .inRange(spot.map, spot.x, spot.y, 0)
      .map((record) => s.scripts.thing(record))
      .find((one) => one.kind === kind);
    assert.ok(found, kind);
    return found;
  };
  return { s, u, being, at, person, thingOf, thingAt };
}

describe("the Underworld's windows", () => {
  test('the golden compass in the maze, and the rolled map', async () => {
    const w = await underworld();
    const [x, y] = MAZE_PATH[2]!;
    const hero = w.person(1, w.at(x, y, -42));
    const compass = w.being(hero).give('golden compass', 1)!;
    w.u.useCompass(compass, w.being(hero));
    const map = w.thingOf('rolled map of the underworld');
    w.s.world.relocate(hero, {
      map: TER_MUR,
      x: map.spot!.x,
      y: map.spot!.y + 1,
      z: map.spot!.z ?? 0,
    });
    w.u.readMap(map, w.being(hero));
  });

  test("the maze's crystal board: a row chosen, a crystal moved, reset; and with Lockpicking", async () => {
    const w = await underworld();
    const hero = w.person(1, w.at(1068, 1027, -37));
    const board = w.being(hero).give('underworld puzzle board', 1)!;
    board.set('puzzle', 1);
    board.set('board', MAZE_PUZZLES[1]!.start);
    board.set('moves', 0);
    w.u.usePuzzleBoard(board, w.being(hero));
    press(hero, 0x7a41, 5); // the third row
    press(hero, 0x7a41, 5); // up
    press(hero, 0x7a41, 8); // reset
    const picker = w.person(2, w.at(1068, 1027, -37), { [skill('Lockpicking')]: 100 });
    const other = w.being(picker).give('underworld puzzle board', 1)!;
    other.set('puzzle', 0);
    other.set('board', MAZE_PUZZLES[0]!.start);
    other.set('moves', 2);
    w.u.usePuzzleBoard(other, w.being(picker));
  });

  test("the Puzzle Room's and the Experimental Room's stone confirmations", async () => {
    const w = await underworld();
    const hero = w.person(1, w.at(1109, 1151, -12));
    w.u.takeMagicKey(w.thingAt(w.at(1109, 1150, -12), 'magic key stand'), w.being(hero));
    press(hero, 0x7a42, 1); // CANCEL
    w.u.takeMagicKey(w.thingAt(w.at(1109, 1150, -12), 'magic key stand'), w.being(hero));
    press(hero, 0x7a42, 2); // OK
    const gemmer = w.person(2, w.at(985, 1118, -42));
    const gem = w.being(gemmer).give('experimental gem', 1)!;
    w.u.useGem(gem, w.being(gemmer));
    press(gemmer, 0x7a42, 1); // CANCEL
  });

  test('the circuit: stepped, wrong, and deciphered with Lockpicking', async () => {
    const w = await underworld();
    const hero = w.person(1, w.at(1091, 1170, 11), { [skill('Lockpicking')]: 100 });
    const board = w.being(hero).give('maze puzzle board', 1)!;
    // Right along the top, then down the right side.
    board.set('path', [0, 1, 2, 3, 4, 5, 11, 17, 23, 29, 35]);
    board.set('progress', [0]);
    w.u.useMazeBoard(board, w.being(hero));
    press(hero, 0x7a43, 2); // east: on the path
    press(hero, 0x7a43, 1); // north: off the grid
    press(hero, 0x7a43, 5); // decipher
    const plain = w.person(2, w.at(1091, 1170, 11));
    const other = w.being(plain).give('maze puzzle board', 1)!;
    other.set('path', [0, 6, 12, 18, 24, 30, 31, 32, 33, 34, 35]);
    other.set('progress', [0, 6]);
    w.u.useMazeBoard(other, w.being(plain));
  });

  test('the cylinders: a slot and a colour chosen, submitted wrong; with the hints of Lockpicking', async () => {
    const w = await underworld();
    const hero = w.person(1, w.at(1091, 1170, 11));
    const board = w.being(hero).give('mastermind puzzle board', 1)!;
    board.set('solution', [0, 1, 2, 3, 4]);
    w.u.useMastermindBoard(board, w.being(hero));
    press(hero, 0x7a44, 3); // the third colour, into the first slot
    press(hero, 0x7a44, 2, [2]); // the second colour, into the third slot
    board.set('guess', [0, 1, 2, 3, 5]);
    w.u.useMastermindBoard(board, w.being(hero));
    const picker = w.person(2, w.at(1091, 1170, 11), { [skill('Lockpicking')]: 80 });
    const other = w.being(picker).give('mastermind puzzle board', 1)!;
    other.set('solution', [4, 4, 2, 7, 1]);
    w.u.useMastermindBoard(other, w.being(picker));
  });
});

async function hunt() {
  const s = scene();
  s.world.setEra('ej', { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  s.clock.advance(100);
  const service = <T>(name: string): T => s.world.services.get(name) as unknown as T;
  const being = (m: Mobile): Being => s.scripts.being(m);
  return { s, service, being };
}

interface Kits {
  train(kit: Thing, by: Being): void;
}
interface Hunts {
  thingMenu(viewer: Being, thing: Thing): { cliloc: number; run: () => void }[];
}

describe('the trap training kits and the treasure chest', () => {
  test("the circuit kit's board: stepped, off the edge, and the bigger boards", async () => {
    const w = await hunt();
    const trainee = w.s.person(1, 'Trainee', 30, 30, { [skill('Remove Trap')]: 50 });
    const kit = w.being(trainee).give('circuit trap training kit', 1)!;
    kit.set('path', [0, 1, 2, 5, 8]);
    kit.set('size', 9);
    kit.set('progress', [0]);
    const kits = w.service<Kits>('forgotten-treasures');
    kits.train(kit, w.being(trainee));
    press(trainee, 0x7c31, 2); // right: on the path
    press(trainee, 0x7c31, 1); // up: off the grid
    for (const [size, path] of [
      [16, [0, 4, 8, 12, 13, 14, 15]],
      [25, [0, 1, 2, 3, 4, 9, 14, 19, 24]],
    ] as const) {
      kit.set('path', [...path]);
      kit.set('size', size);
      kit.set('progress', [0, path[1]]);
      kits.train(kit, w.being(trainee));
    }
  });

  test("the slider kit's picture: a piece slid, and one that will not", async () => {
    const w = await hunt();
    const trainee = w.s.person(1, 'Trainee', 30, 30);
    const kit = w.being(trainee).give('slider trap training kit', 1)!;
    const first = 0x9ced + 2 * 9 + 1;
    kit.set('style', 2);
    kit.set('order', [
      first,
      first + 1,
      first + 2,
      0,
      first + 3,
      first + 4,
      first + 5,
      first + 6,
      first + 7,
    ]);
    const kits = w.service<Kits>('forgotten-treasures');
    kits.train(kit, w.being(trainee));
    pressLast(trainee, 1); // the first piece, into the empty place below it
    pressLast(trainee, 2); // the second, which cannot move
  });

  test("a treasure chest's removal, asked of its owner", async () => {
    const w = await hunt();
    const owner = w.s.person(1, 'Owner', 30, 30);
    const chest = w.s.scripts.thing(
      w.s.world.items.get(w.being(owner).drop('treasure chest', 1)!.serial)!,
    );
    chest.set('owner', owner.serial);
    const hunts = w.service<Hunts>('treasure-maps');
    hunts
      .thingMenu(w.being(owner), chest)
      .find((one) => one.cliloc === 3006149)!
      .run();
    pressLast(owner, 2); // Cancel
    hunts
      .thingMenu(w.being(owner), chest)
      .find((one) => one.cliloc === 3006149)!
      .run();
    pressLast(owner, 1); // Remove the Treasure Chest
    await new Promise((done) => setImmediate(done));
    assert.equal(chest.exists, false);
  });
});

async function valley() {
  const s = scene();
  for (const map of [
    { id: 0, name: 'Felucca', width: 7168, height: 4096 },
    { id: 1, name: 'Trammel', width: 7168, height: 4096 },
    { id: TER_MUR, name: 'Ter Mur', width: 1280, height: 4096, since: 'sa' as const },
  ])
    s.world.maps.set(map.id, { ...map, fileIndex: map.id, tiles: undefined });
  for (const kind of await bestiary())
    if (['tigercub', 'kurakhighchief'].includes(kind.key)) s.scripts.builtin(kind);
  s.world.content = {
    ...s.world.content,
    spawns: [
      {
        id: 'Vof1_CubEnclosure1',
        name: 'Vof1_CubEnclosure1',
        map: TER_MUR,
        x: 329,
        y: 1918,
        z: 0,
        range: 0,
        max: 1,
        minDelay: 300,
        maxDelay: 600,
        entries: [{ kind: 'cubenclosure', max: 1 }],
        since: 'tol',
      },
    ],
  };
  s.world.setEra('tol', { by: 'a test', backup: null });
  await s.scripts.load(null);
  s.clock.advance(100);
  return s;
}

describe("the Valley of One's enclosure lock", () => {
  test('opened, stepped, picked with Lockpicking, and without', async () => {
    const s = await valley();
    const door = [...s.world.items.all()].find((one) => one.data?.kind === 'enclosure door')!;
    assert.ok(door, 'an enclosure');
    const pens = s.world.scriptData.get('valley-of-one')!.get('pens') as { path: number[] }[];
    pens[0]!.path = [...LOCK_PATHS[0]!];
    const path = pens[0]!.path;
    const service = s.world.services.get('valley-of-one') as unknown as ValleyOfOne;
    const ml = s.world.services.get('ml-quests') as unknown as {
      staffQuest(
        serial: number,
        name: string,
        saved: Readonly<Record<string, unknown>>,
        save: (props: Record<string, unknown>) => void,
        change: { quest: string; action: string },
      ): unknown;
    };
    const doorThing = s.scripts.thing(door);
    const picker = s.person(1, 'Picker', 10, 10, { [skill('Lockpicking')]: 100 });
    s.world.relocate(picker, { map: TER_MUR, x: 331, y: 1921, z: 0 });
    ml.staffQuest(picker.serial, picker.name, s.scripts.being(picker).saved, () => undefined, {
      quest: QUESTS.ambush,
      action: 'start',
    });
    service.useDoor(doorThing, s.scripts.being(picker));
    const wayTo = (from: number, to: number): number =>
      to === from - 4 ? 1 : to === from + 1 ? 2 : to === from + 4 ? 3 : 4;
    press(picker, 0x7a51, wayTo(path[0]!, path[1]!));
    press(picker, 0x7a51, 5); // pick: the next shown
    press(picker, 0x7a51, wayTo(path[1]!, path[2]!));
  });
});
