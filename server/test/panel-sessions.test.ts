import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import type { AccountStore } from '../src/accounts/account-store.ts';
import type { StaffRoles } from '../src/accounts/staff-roles.ts';
import {
  AdminServer,
  PanelMemory,
  sessionKeyOf,
  type PanelSide,
} from '../src/admin/admin-server.ts';
import { AuditLog } from '../src/admin/history.ts';
import { createLogger } from '../src/log.ts';

/**
 * Panel sessions last while they are used (eight hours since the last request, a
 * week at most since signing in), and are kept on disk as a hash of the token, so a
 * restart does not sign staff out. Signing out and ending an account's sessions
 * still end them. Time is never waited on: the session's own times are moved.
 */

const HOUR = 3_600_000;
let dir: string;
let file: string;

before(async () => {
  dir = await mkdtemp(join(tmpdir(), 'uojs-panel-sessions-'));
  file = join(dir, 'panel-sessions.json');
});
after(async () => {
  await rm(dir, { recursive: true, force: true });
});

const side = (): PanelSide => {
  const accounts = {
    get: (name: string) =>
      name.toLowerCase() === 'boss' ? { username: 'boss', addressRestrictions: [] } : undefined,
    authenticate: (name: string, password: string) =>
      Promise.resolve(
        name === 'boss' && password === 'secret'
          ? { ok: true, account: { username: 'boss' } }
          : { ok: false },
      ),
  } as unknown as AccountStore;
  return {
    log: createLogger('silent'),
    accounts,
    roles: { waitingForAdmin: false } as unknown as StaffRoles,
    sharesAccounts: false,
    kind: 'shard',
    mayUse: (account) => account === 'boss',
    run: () => Promise.resolve({ status: 200, json: { ok: true } }),
  };
};

const start = async (memory: PanelMemory): Promise<{ admin: AdminServer; base: string }> => {
  const admin = new AdminServer(
    side(),
    new AuditLog(undefined, createLogger('silent')),
    false,
    memory,
  );
  const port = await admin.listen('127.0.0.1', 0);
  return { admin, base: `http://127.0.0.1:${port}` };
};

const sessionsOf = (admin: AdminServer) =>
  (admin as unknown as { sessions: Map<string, { signedIn: number; expires: number }> }).sessions;

test('a session lasts while used, up to a week, and is kept through a restart without its token', async () => {
  let { admin, base } = await start(new PanelMemory(file));
  const signIn = await fetch(base + '/api/login', {
    method: 'POST',
    headers: { Origin: base, 'Content-Type': 'application/json' },
    body: JSON.stringify({ account: 'boss', password: 'secret' }),
  });
  assert.equal(signIn.status, 200);
  const setCookie = signIn.headers.get('set-cookie') ?? '';
  assert.match(setCookie, /Max-Age=604800/, 'the cookie lasts the week at most');
  const cookie = setCookie.split(';')[0]!;
  const token = cookie.split('=')[1]!;
  const get = (at: string) => fetch(at + '/api/anything', { headers: { Cookie: cookie } });
  assert.equal((await get(base)).status, 200);

  // Kept by a hash of the token: the token itself is nowhere but the cookie.
  const session = sessionsOf(admin).get(sessionKeyOf(token))!;
  assert.ok(session, 'kept under the hash of the token');
  assert.equal(sessionsOf(admin).get(token), undefined);

  // Near its end, a request gives it eight more hours.
  session.expires = Date.now() + 60_000;
  assert.equal((await get(base)).status, 200);
  assert.ok(session.expires > Date.now() + 7.9 * HOUR, 'used, it lasts eight hours from now');

  // But never past a week from signing in.
  session.signedIn = Date.now() - 7 * 24 * HOUR + 30 * 60_000;
  session.expires = Date.now() + 60_000;
  assert.equal((await get(base)).status, 200);
  assert.ok(session.expires <= session.signedIn + 7 * 24 * HOUR, 'a week from signing in at most');

  // A restart: the file holds the session, by its hash only, and the cookie still works.
  await admin.stop();
  const kept = await readFile(file, 'utf8');
  assert.ok(!kept.includes(token), 'the token is not written down');
  assert.ok(kept.includes(sessionKeyOf(token)));
  ({ admin, base } = await start(new PanelMemory(file)));
  assert.equal((await get(base)).status, 200, 'still signed in after the restart');

  // One left unused past its end is over.
  sessionsOf(admin).get(sessionKeyOf(token))!.expires = Date.now() - 1;
  assert.equal((await get(base)).status, 401);
  await admin.stop();
});

test('signing out and ending an account’s sessions end them on disk too', async () => {
  let { admin, base } = await start(new PanelMemory(file));
  const signInOnce = async (): Promise<string> => {
    const made = await fetch(base + '/api/login', {
      method: 'POST',
      headers: { Origin: base, 'Content-Type': 'application/json' },
      body: JSON.stringify({ account: 'boss', password: 'secret' }),
    });
    return (made.headers.get('set-cookie') ?? '').split(';')[0]!;
  };
  const first = await signInOnce();
  const second = await signInOnce();
  const out = await fetch(base + '/api/logout', {
    method: 'POST',
    headers: { Origin: base, 'Content-Type': 'application/json', Cookie: first },
    body: '{}',
  });
  assert.equal(out.status, 200);
  // A password change ends the account's other sessions.
  admin.endSessionsOf('boss');
  await admin.stop();
  ({ admin, base } = await start(new PanelMemory(file)));
  for (const cookie of [first, second])
    assert.equal(
      (await fetch(base + '/api/anything', { headers: { Cookie: cookie } })).status,
      401,
      'not brought back by a restart',
    );
  await admin.stop();
});

test('a file of sessions that cannot be read signs nobody in', async () => {
  const { writeFile } = await import('node:fs/promises');
  const broken = join(dir, 'broken.json');
  await writeFile(broken, '{"sessions":[{"key":"nothex","account":"boss"}, 5, null]}');
  assert.equal(new PanelMemory(broken).sessions.size, 0);
  await writeFile(broken, 'not json');
  assert.equal(new PanelMemory(broken).sessions.size, 0);
});
