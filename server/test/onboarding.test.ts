import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, test } from 'node:test';
import { defaultConfig } from '../src/config.ts';
import { UoServer } from '../src/server.ts';
import { settleOnboarding } from '../src/admin/onboarding.ts';
import { writeClientData } from './support/terrain.ts';

interface Setup {
  state: { done: boolean; steps: Record<string, string>; raised: string[] };
  steps: string[];
  canRestart: boolean;
  shard: { era: string; eras: { key: string; canMove: boolean }[]; candidates: unknown[] };
  connect: { host: string; addresses: string[] };
  world: { pieces: { key: string; offered: boolean; raised: boolean; why?: string }[] };
}

/** A new shard's first setup, as the panel walks its first admin through it. */
describe("a shard's first setup", () => {
  const made: string[] = [];
  const running: UoServer[] = [];
  const shard = async (onRestart?: () => void): Promise<UoServer> => {
    const dataDir = await mkdtemp(join(tmpdir(), 'uojs-onboarding-'));
    made.push(dataDir);
    const server = await UoServer.create(
      { ...defaultConfig, port: 0, dataDir, logLevel: 'silent' },
      onRestart ? { onRestart } : {},
    );
    running.push(server);
    return server;
  };
  const read = (server: UoServer): Setup =>
    server.actions.reads['/api/onboarding']!('boss', new URLSearchParams()) as Setup;
  const act = async (server: UoServer, path: string, body: Record<string, unknown> = {}) => {
    const answer = await server.actions.actions[path]!.run(body, 'boss');
    return typeof answer === 'string' ? { message: answer, data: {} } : answer;
  };

  after(async () => {
    for (const server of running) await server.stop();
    for (const dir of made) await rm(dir, { recursive: true, force: true });
  });

  test('says what each page chooses from, and how far it has come', async () => {
    const server = await shard();
    const setup = read(server);
    assert.equal(setup.state.done, false);
    assert.deepEqual(setup.steps, ['shard', 'connect', 'world', 'staff']);
    assert.equal(setup.shard.era, 'lbr');
    // A world nobody has played in may move to any era, earlier ones too.
    assert.ok(setup.shard.eras.some((era) => era.key === 't2a' && era.canMove));
    assert.ok(setup.shard.eras.some((era) => era.key === 'se' && era.canMove));
    assert.ok(Array.isArray(setup.connect.addresses));
    // Decoration and spawns are placed from the content folder, which this shard has none of.
    const decoration = setup.world.pieces.find((piece) => piece.key === 'decoration');
    assert.equal(decoration?.offered, false);
    assert.match(decoration?.why ?? '', /content folder/);
    assert.equal(setup.world.pieces.find((piece) => piece.key === 'spawns')?.offered, false);
    // Champion spawns are the game's own.
    assert.equal(setup.world.pieces.find((piece) => piece.key === 'champions')?.offered, true);
    // Doom is on Malas, which comes with Age of Shadows.
    assert.equal(setup.world.pieces.find((piece) => piece.key === 'doom')?.offered, false);

    await act(server, '/api/onboarding/step', { step: 'shard' });
    await act(server, '/api/onboarding/step', { raised: 'decoration' });
    const after = read(server);
    assert.ok(after.state.steps['shard']);
    assert.equal(after.world.pieces.find((piece) => piece.key === 'decoration')?.raised, true);
    await act(server, '/api/onboarding/step', { done: true });
    assert.equal(read(server).state.done, true);
  });

  test("a shard's status says whether a login service runs it, so the panel says where it is started again", async () => {
    const dataDir = await mkdtemp(join(tmpdir(), 'uojs-onboarding-'));
    made.push(dataDir);
    const server = await UoServer.create(
      { ...defaultConfig, port: 0, dataDir, logLevel: 'silent' },
      { onShutdown: () => undefined, runByService: true },
    );
    running.push(server);
    const status = (await server.actions.reads['/api/status']!('boss', new URLSearchParams())) as {
      canShutDown: boolean;
      runByService: boolean;
    };
    assert.equal(status.canShutDown, true);
    assert.equal(status.runByService, true);
    const alone = (await (
      await shard()
    ).actions.reads['/api/status']!('boss', new URLSearchParams())) as { runByService: boolean };
    assert.equal(alone.runByService, false);
  });

  test("Khaldun's moving parts are offered where Felucca is open, and greyed out where it is not", async () => {
    const server = await shard();
    const khaldun = () => read(server).world.pieces.find((piece) => piece.key === 'khaldun');
    assert.equal(khaldun()?.offered, true);
    server.ctx.world.maps.delete(0);
    assert.equal(khaldun()?.offered, false);
    assert.equal(khaldun()?.why, 'It is on Felucca, which this world does not have open.');
  });

  test('a piece a later era ended says why in its own words', async () => {
    const server = await shard();
    server.ctx.world.setEra('hs', { by: 'a test', backup: null });
    const pieces = read(server).world.pieces;
    const factions = pieces.find((piece) => piece.key === 'factions');
    assert.equal(factions?.offered, false);
    assert.match(factions?.why ?? '', /^It ended with High Seas: Vice vs Virtue/);
    assert.doesNotMatch(factions?.why ?? '', /Haven/);
    assert.match(pieces.find((piece) => piece.key === 'haven')?.why ?? '', /New Haven/);
  });

  test('with a content folder its decoration is offered, and raising says how much it placed', async () => {
    const content = await mkdtemp(join(tmpdir(), 'uojs-onboarding-content-'));
    made.push(content);
    // A content folder whose decoration places nothing.
    await writeFile(join(content, 'creatures.json'), '{}');
    await writeFile(
      join(content, 'decoration.json'),
      JSON.stringify({ lists: [], books: {}, classes: {} }),
    );
    const dataDir = await mkdtemp(join(tmpdir(), 'uojs-onboarding-'));
    made.push(dataDir);
    const server = await UoServer.create({
      ...defaultConfig,
      port: 0,
      dataDir,
      logLevel: 'silent',
      contentDir: content,
    });
    running.push(server);
    const setup = read(server);
    assert.equal(setup.world.pieces.find((piece) => piece.key === 'decoration')?.offered, true);
    // What the setup goes by: a piece that placed nothing is not raised.
    const answer = await act(server, '/api/world/decoration');
    assert.deepEqual(answer.data, { made: 0 });
    const champions = await act(server, '/api/world/champions');
    assert.ok(Number(champions.data['made']) >= 0);

    // Set on the first page of a shard that had none, it is read at once: no restart is waited for.
    const later = await shard();
    assert.equal(
      read(later).world.pieces.find((piece) => piece.key === 'decoration')?.offered,
      false,
    );
    await act(later, '/api/settings/update', { changes: { contentDir: content } });
    const after = read(later) as Setup & { pendingRestart: string[] };
    assert.equal(after.world.pieces.find((piece) => piece.key === 'decoration')?.offered, true);
    assert.deepEqual(after.pendingRestart, []);
  });

  test('looks at a client folder for an era: what it has, and what the era wants of it', async () => {
    const server = await shard();
    const folder = await writeClientData();
    made.push(folder);
    const forLbr = await act(server, '/api/onboarding/client', { folder, era: 'lbr' });
    const check = forLbr.data['check'] as {
      problems: string[];
      tiledata: boolean;
      maps: { name: string; present: boolean }[];
    };
    assert.equal(check.tiledata, true);
    assert.equal(check.maps.find((map) => map.name === 'Felucca')?.present, true);
    // The test's folder has Felucca alone: Lord Blackthorn's Revenge has Trammel and Ilshenar too.
    assert.match(check.problems.join(' '), /Trammel/);
    // The eras it does fit are said, so the panel can offer one: Felucca alone is The Second Age's.
    assert.deepEqual(forLbr.data['fits'], ['t2a']);
    const nowhere = await act(server, '/api/onboarding/client', {
      folder: join(folder, 'not-there'),
    });
    assert.match(nowhere.message, /no such folder/);
  });

  test('a world players have played in, from before the setup was there, is set up already', async () => {
    const server = await shard();
    // A new world is not, and stays not when someone plays in it before its setup is done.
    assert.equal(read(server).state.done, false);
    server.ctx.world.addCharacter({ serial: 0x99, name: 'Old Timer' } as never);
    settleOnboarding(server.ctx);
    assert.equal(read(server).state.done, false);
    // One from before the setup was there (none kept) with a character in it is set up already.
    server.ctx.world.setScriptData('~onboarding', 'state', undefined);
    settleOnboarding(server.ctx);
    assert.equal(read(server).state.done, true);
    server.ctx.world.deleteCharacter(0x99);
  });

  test('the panel restarts the server only where it was started so it can', async () => {
    const without = await shard();
    await assert.rejects(act(without, '/api/server/restart'), /not started in a way/);
    let restarted = false;
    const withIt = await shard(() => (restarted = true));
    assert.equal(read(withIt).canRestart, true);
    await act(withIt, '/api/server/restart');
    await new Promise((resolve) => setTimeout(resolve, 400));
    assert.equal(restarted, true);
  });
});
