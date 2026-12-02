import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { ManualClock } from '@uojs/protocol';
import { createLogger } from '../src/log.ts';
import { ScriptSystem } from '../src/scripting/runtime.ts';
import { GameLoop } from '../src/world/game-loop.ts';
import { World } from '../src/world/world.ts';
import { AfflictionSystem, CombatSystem, NpcSystem } from './support/engines.ts';
import { GAME_DIR } from './support/game.ts';
import { TEST_MAPS } from './support/terrain.ts';

/**
 * When the game's scripts move, what staff switched off or mixed in, which is
 * saved by each script's path, follows them: the game folder's _moved.json
 * says where each moved file now is.
 */
describe('saved switches follow the game scripts that moved', () => {
  let game: string;
  before(async () => {
    game = await mkdtemp(join(import.meta.dirname, 'moved-'));
    await mkdir(join(game, 'features', 'shame'), { recursive: true });
    await mkdir(join(game, 'quests'));
    await writeFile(
      join(game, 'features', 'shame', 'index.ts'),
      `import { system } from '@uojs/server/scripting';\nexport default system('shame', ({ provide }) => provide('shame', {}));\n`,
    );
    // Of a later era than the world's: in use only when mixed in.
    await writeFile(
      join(game, 'quests', 'later.ts'),
      `import { system } from '@uojs/server/scripting';\nexport default system('later', ({ provide }) => provide('later', {}), { since: 'ej' });\n`,
    );
    await writeFile(
      join(game, '_moved.json'),
      JSON.stringify({
        moved: {
          'systems/shame.ts': 'features/shame/index.ts',
          'systems/later.ts': 'quests/later.ts',
          // A path used again, as items/food.ts was: what was there moved aside, and another took its place.
          'quests/later.ts': 'quests/later-items.ts',
        },
      }),
    );
  });
  after(() => rm(game, { recursive: true, force: true }));

  const server = (): {
    world: World;
    scripts: ScriptSystem;
    log: ReturnType<typeof createLogger>;
  } => {
    const world = new World(TEST_MAPS);
    world.setEra('t2a', { by: 'a test', backup: null });
    const loop = new GameLoop(new ManualClock(), 50, (error) => {
      throw error;
    });
    const npcs = new NpcSystem(world, loop);
    const combat = new CombatSystem(world, loop, npcs);
    npcs.combat = combat;
    const afflictions = new AfflictionSystem(world, loop, combat);
    const log = createLogger('silent');
    const scripts = new ScriptSystem({
      world,
      loop,
      npcs,
      combat,
      afflictions,
      log,
      teleport: (mobile, to) => world.relocate(mobile, to),
      gameDir: () => game,
    });
    npcs.scripts = scripts;
    return { world, scripts, log };
  };

  test('one switched off stays off, and one mixed in stays in, under its new path', async () => {
    const { world, scripts, log } = server();
    world.setScriptData('~scripts', 'off', [
      'game/systems/shame.ts#system:shame',
      'mine.ts#system:mine',
    ]);
    world.setScriptData('~scripts', 'mixed', ['game/systems/later.ts#system:later']);
    await scripts.load(null);
    assert.deepEqual(world.scriptData.get('~scripts')?.get('off'), [
      'game/features/shame/index.ts#system:shame',
      'mine.ts#system:mine',
    ]);
    assert.deepEqual(world.scriptData.get('~scripts')?.get('mixed'), [
      'game/quests/later.ts#system:later',
    ]);
    assert.deepEqual(
      [world.services.has('shame'), world.services.has('later')],
      [false, true],
      'shame is still off, and the later one still mixed in',
    );
    const summary = scripts.summary() as { off: { ref: string }[] };
    assert.deepEqual(
      summary.off.map((one) => one.ref),
      ['game/features/shame/index.ts#system:shame'],
    );
    assert.deepEqual(
      log
        .recent()
        .filter((entry) => entry.message.startsWith('a saved switch'))
        .map((entry) => entry.message),
      [
        'a saved switch named game/systems/shame.ts#system:shame, which has moved: it is now game/features/shame/index.ts#system:shame',
        'a saved switch named game/systems/later.ts#system:later, which has moved: it is now game/quests/later.ts#system:later',
      ],
    );
    // Read again, there is nothing more to bring up to date: the table is followed once, so the later one,
    // now saved under a path that was another's before, stays where it is.
    await scripts.load(null);
    assert.equal(
      log.recent().filter((entry) => entry.message.startsWith('a saved switch')).length,
      2,
    );
    assert.deepEqual(world.scriptData.get('~scripts')?.get('mixed'), [
      'game/quests/later.ts#system:later',
    ]);
    assert.equal(world.services.has('later'), true);
    assert.deepEqual(scripts.errors, []);
  });
});

describe("the game's table of moved scripts", () => {
  test('names every moved file by where it was and where it is, within the game folder', () => {
    const { moved } = JSON.parse(readFileSync(join(GAME_DIR, '_moved.json'), 'utf8')) as {
      moved: Record<string, string>;
    };
    assert.ok(Object.keys(moved).length > 0);
    for (const [from, to] of Object.entries(moved)) {
      assert.ok(existsSync(join(GAME_DIR, to)), `${to} is there`);
      // Where it was is empty now, or holds another that moved there (items/food.ts is the food system's).
      assert.ok(
        !existsSync(join(GAME_DIR, from)) || Object.values(moved).includes(from),
        `${from} is gone from where it was`,
      );
    }
    assert.equal(
      new Set(Object.values(moved)).size,
      Object.keys(moved).length,
      'no two land on one path',
    );
  });
});
