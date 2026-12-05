import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { PanelMemory } from '../src/admin/admin-server.ts';
import { defaultLoginConfig, type LoginConfig } from '../src/login/config.ts';
import { LoginService } from '../src/login/login-service.ts';

/**
 * The login service restarts in its own process when its panel asks (login/main.ts):
 * its admins stay signed in, and the password they gave lately still holds.
 */
test('staff stay signed in to the panel across a restart of the login service', async () => {
  const dataDir = await mkdtemp(join(tmpdir(), 'uojs-service-restart-'));
  const config: LoginConfig = {
    ...defaultLoginConfig,
    port: 0,
    servicePort: 0,
    panelPort: 0,
    secret: 'a-secret-long-enough',
    dataDir,
    logLevel: 'silent',
    backupIntervalMinutes: 0,
  };
  const memory = new PanelMemory();
  let service = new LoginService(config, { panelMemory: memory });
  try {
    await service.listen();
    const at = (path: string): string => `http://127.0.0.1:${service.ports.panel}${path}`;
    const post = (path: string, cookie: string, body: object) =>
      fetch(at(path), {
        method: 'POST',
        headers: { Origin: at(''), 'Content-Type': 'application/json', Cookie: cookie },
        body: JSON.stringify(body),
      });
    const code = service.directory.admins.newCode()!;
    const made = await post('/api/setup', '', {
      code,
      account: 'owner',
      password: 'a good password',
    });
    assert.equal(made.status, 200, await made.clone().text());
    const cookie = (made.headers.get('set-cookie') ?? '').split(';')[0] ?? '';

    await service.stop();
    service = new LoginService(config, { panelMemory: memory });
    await service.listen();

    assert.equal((await fetch(at('/api/session'), { headers: { Cookie: cookie } })).status, 200);
    // Signing in gave the password: a setting that asks for it is changed without it.
    const changed = await post('/api/service/settings', cookie, {
      changes: { accountsPerAddress: 3 },
    });
    assert.equal(changed.status, 200, await changed.clone().text());

    // A service of its own memory (another process) has no such session.
    await service.stop();
    service = new LoginService(config);
    await service.listen();
    assert.equal((await fetch(at('/api/session'), { headers: { Cookie: cookie } })).status, 401);
  } finally {
    await service.stop();
    await rm(dataDir, { recursive: true, force: true });
  }
});
