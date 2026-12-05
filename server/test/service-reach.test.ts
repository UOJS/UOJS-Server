import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mkdtemp, rm, writeFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { defaultConfig } from '../src/config.ts';
import { ConfigStore, SettingsError } from '../src/admin/settings.ts';
import { onboardingSteps } from '../src/admin/onboarding.ts';
import { createLogger } from '../src/log.ts';
import { defaultLoginConfig, validateLoginConfig } from '../src/login/config.ts';
import { ShardManager } from '../src/login/shard-manager.ts';

/**
 * Who can connect is asked once, on the login service's own setup: the shards
 * it makes are reached where it says, and are not asked again.
 */

const readConfig = (path: string): Record<string, unknown> =>
  JSON.parse(readFileSync(path, 'utf8')) as Record<string, unknown>;

test('a shard the service makes is reached where the service says, and given it again each time it starts', async () => {
  const root = await mkdtemp(join(tmpdir(), 'uojs-reach-'));
  try {
    const shards = new ShardManager(join(root, 'shards'), createLogger('silent'));
    assert.deepEqual(
      shards.setReach({ host: '0.0.0.0', publicAddress: '192.168.1.20' }),
      [],
      'nothing to restart the first time',
    );
    const made = shards.create({
      name: 'Felucca',
      port: 2701,
      loginService: 'http://127.0.0.1:2600',
      secret: 'a-secret-long-enough',
    });
    const path = join(root, 'shards', made.folder, 'config.json');
    const config = readConfig(path);
    assert.deepEqual(
      [config['reachFromService'], config['host'], config['publicAddress']],
      [true, '0.0.0.0', '192.168.1.20'],
    );

    // The service now says this computer only: put back as the shard starts.
    assert.deepEqual(shards.setReach({ host: '127.0.0.1', publicAddress: '127.0.0.1' }), []);
    const hold = (folder: string): void =>
      (shards as unknown as { holdToHost(folder: string, shard: unknown): void }).holdToHost(
        folder,
        shards.get(folder),
      );
    hold(made.folder);
    const held = readConfig(path);
    assert.deepEqual([held['host'], held['publicAddress']], ['127.0.0.1', '127.0.0.1']);

    // A shard made before, or set by hand, keeps its own.
    const own = join(root, 'shards', 'trammel');
    await mkdir(own, { recursive: true });
    await writeFile(
      join(own, 'config.json'),
      JSON.stringify({
        serverName: 'Trammel',
        port: 2702,
        host: '0.0.0.0',
        publicAddress: '10.0.0.5',
      }),
    );
    shards.list();
    hold('trammel');
    const kept = readConfig(join(own, 'config.json'));
    assert.deepEqual([kept['host'], kept['publicAddress']], ['0.0.0.0', '10.0.0.5']);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("such a shard's panel neither asks who can connect nor offers or takes where it is reached", () => {
  assert.deepEqual(onboardingSteps(false), ['shard', 'connect', 'world', 'staff']);
  assert.deepEqual(onboardingSteps(true), ['shard', 'world', 'staff']);

  const own = new ConfigStore({ ...defaultConfig }, undefined);
  assert.equal(own.reachFromService, false);
  assert.ok(own.offered().some((spec) => spec.key === 'publicAddress'));

  const run = new ConfigStore({ ...defaultConfig, reachFromService: true }, undefined);
  assert.equal(run.reachFromService, true);
  const offered = run.offered().map((spec) => spec.key);
  assert.equal(offered.includes('host'), false);
  assert.equal(offered.includes('publicAddress'), false);
  assert.ok(offered.includes('port'), 'its port is still its own');
  assert.throws(
    () => run.update({ publicAddress: '10.0.0.9' }),
    (error: unknown) => error instanceof SettingsError && /Who logs in/.test(error.message),
  );
});

test("the service's address for its shards must be an address", () => {
  const good = { ...defaultLoginConfig, secret: 'a-secret-long-enough' };
  assert.equal(validateLoginConfig({ ...good }).publicAddress, '127.0.0.1');
  assert.equal(
    validateLoginConfig({ ...good, publicAddress: '192.168.1.20' }).publicAddress,
    '192.168.1.20',
  );
  assert.throws(() => validateLoginConfig({ ...good, publicAddress: 'my house' }), /publicAddress/);
});
