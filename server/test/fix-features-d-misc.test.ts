import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Thing } from '../src/scripting/index.ts';
import { answerGump } from '../src/world/interaction.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { ML_QUESTS } from '../scripts/game/quests/_ml-quests.ts';
import { MAZE_PUZZLES } from '../scripts/game/features/underworld/_data.ts';
import { STEALABLES } from '../scripts/game/features/wrong/_data.ts';
import { scene, withLuck } from './support/scene.ts';
import { testTerrain } from './support/terrain.ts';

/**
 * The 3 December audit's smaller fixes: the Maze of Death board's lucky
 * coins, A Tangled Web's full barrel, Wrong's east torture rack, and a
 * character statue's kept records let go once nothing will want them.
 */

const TER_MUR = 5;

async function world(era: 'sa' | 'aos', before?: (s: ReturnType<typeof scene>) => void) {
  const s = scene();
  for (const map of [
    { id: 0, name: 'Felucca', width: 7168, height: 4096 },
    { id: 1, name: 'Trammel', width: 7168, height: 4096 },
    { id: TER_MUR, name: 'Ter Mur', width: 1280, height: 4096, since: 'sa' as const },
  ])
    s.world.maps.set(map.id, { ...map, fileIndex: map.id, tiles: undefined });
  // The lucky coin piles, as the client's tiledata has it.
  const base = testTerrain().data;
  s.world.tileData = new Proxy(base, {
    get(target, key) {
      if (key === 'itemFlag') return (id: number) => (id === 0x0f87 ? 0x800 : target.itemFlag(id));
      const value = Reflect.get(target, key) as unknown;
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
  s.world.setEra(era, { by: 'a test', backup: null });
  before?.(s);
  await s.scripts.load(null);
  assert.deepEqual(
    s.scripts.errors.filter((e) => /underworld|veteran|wrong/i.test(e.where)),
    [],
  );
  s.clock.advance(100);
  const being = (m: Mobile): Being => s.scripts.being(m);
  return { s, being };
}

describe('the smaller fixes', () => {
  test("the crystal board's prizes take in two to six lucky coins", async () => {
    const { s, being } = await world('sa');
    const u = s.world.services.get('underworld') as unknown as {
      generate(): number;
      usePuzzleBoard(board: Thing, by: Being): void;
    };
    u.generate();
    const hero = s.person(1, 'Hero', 10, 10);
    s.world.relocate(hero, { map: TER_MUR, x: 1068, y: 1027, z: -37 });
    const board = being(hero).give('underworld puzzle board', 1)!;
    board.set('puzzle', 0);
    board.set('board', MAZE_PUZZLES[0]!.goal);
    board.set('moves', 0);
    u.usePuzzleBoard(board, being(hero));
    const packet = s.packets(hero, 0xb0).at(-1)!;
    const layout = packet.subarray(21, 21 + packet.readUInt16BE(19)).toString('latin1');
    const submit = /\{ button 80 335 2124 2123 1 0 (\d+) \}/.exec(layout);
    assert.ok(submit, 'the submit button');
    const [serial, open] = [...hero.gumps.entries()].at(-1)!;
    // The last of the prizes, and the most of it.
    withLuck(0.99, () =>
      answerGump(hero, serial, open.typeId, {
        button: Number(submit[1]),
        switches: [],
        text: new Map(),
      }),
    );
    assert.ok(s.clilocs(hero).includes(1113579), 'Crystal Lock Disengaged.');
    const coins = being(hero)
      .pack!.contents()
      .find((one) => one.kind === 'lucky coin');
    assert.ok(coins, 'lucky coins');
    assert.equal(coins.amount, 6);
  });

  test('A Tangled Web says the barrel is full as its twelfth blood creature falls', () => {
    assert.equal(ML_QUESTS.get('a tangled web')?.completeMessage, 1095038);
  });

  test('A Tangled Web says the blood goes into the barrel at each kill before it is full', () => {
    const [blood] = ML_QUESTS.get('a tangled web')?.objectives ?? [];
    assert.equal(blood?.kind, 'slay');
    assert.equal(blood?.kind === 'slay' ? blood.killMessage : undefined, 1095037);
  });

  test("Wrong's east torture rack comes back between the south one's times", () => {
    const east = STEALABLES.find((one) => one.kind === 'torture rack east')!;
    const south = STEALABLES.find((one) => one.kind === 'torture rack south')!;
    assert.deepEqual(east.minutes, south.minutes);
    assert.deepEqual(east.minutes, [36864, 55296]);
  });

  test("a statue's backup with no window open, and a fallen house's with no deed left after a while, are let go", async () => {
    const statue = (more: Record<string, unknown>) => ({
      type: 'marble',
      name: 'Pat',
      body: 400,
      female: false,
      hue: 0,
      worn: [],
      pose: 0,
      material: 0,
      facing: 4,
      map: 0,
      x: 10,
      y: 10,
      z: 0,
      house: 1,
      ...more,
    });
    const { s } = await world('aos', (scene) =>
      scene.world.setScriptData('veteran-reward-items', 'statues', {
        5: statue({ deed: -1, backupFor: 9 }),
        6: statue({ deed: -1 }),
        7: statue({ deed: -1, fallingAt: Date.now() }),
      }),
    );
    const kept = (): Record<string, unknown> =>
      (s.world.scriptData.get('veteran-reward-items')?.get('statues') ?? {}) as Record<
        string,
        unknown
      >;
    assert.deepEqual(Object.keys(kept()), ['7'], 'the backup and the old fallen one let go');
    const realNow = Date.now;
    try {
      const later = realNow() + 11 * 60_000;
      Date.now = () => later;
      s.clock.advance(61_000);
    } finally {
      Date.now = realNow;
    }
    assert.deepEqual(Object.keys(kept()), [], 'its deed never left');
  });
});
