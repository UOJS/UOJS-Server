import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, describe, test } from 'node:test';
import { defaultConfig, validateConfig, type Config } from '../src/config.ts';
import { defaultLoginConfig, validateLoginConfig } from '../src/login/config.ts';
import { LoginService } from '../src/login/login-service.ts';
import { UoServer } from '../src/server.ts';
import {
  AGAIN_MS,
  COMMITS_URL,
  KEPT_MS,
  LEAST_MS,
  UpdateChecker,
  releasesOf,
  updateWords,
  updatesFor,
  type VersionView,
} from '../src/updates.ts';
import { RUNNING, commitOfClone, versionOf } from '../src/version.ts';

const id = (n: number): string => n.toString(16).padStart(40, '0');
/** GitHub's answer for commits numbered from the newest down. */
const listed = (...ids: string[]) =>
  ids.map((sha, at) => ({
    sha,
    commit: {
      message: `Change ${at}\n\nMore about it.`,
      committer: { date: new Date(Date.UTC(2026, 0, 100 - at)).toISOString() },
    },
  }));

const folders: string[] = [];
const folder = (files: Record<string, string> = {}): string => {
  const made = mkdtempSync(join(tmpdir(), 'uojs-version-'));
  folders.push(made);
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(made, name)), { recursive: true });
    writeFileSync(join(made, name), text);
  }
  return made;
};
after(() => {
  for (const made of folders) rmSync(made, { recursive: true, force: true });
});

/** GitHub as the tests have it: what it answers, and what it was asked. */
function github(answer: () => Response | Promise<Response>) {
  const asked: { url: string; headers: Headers }[] = [];
  const ask = (async (url: string, init?: RequestInit) => {
    asked.push({ url, headers: new Headers(init?.headers) });
    return answer();
  }) as unknown as typeof fetch;
  return { asked, ask };
}

describe('which version this is', () => {
  test('a clone says it by its branch, loose or packed, or by a commit checked out', () => {
    const loose = folder({
      '.git/HEAD': 'ref: refs/heads/main\n',
      '.git/refs/heads/main': `${id(1)}\n`,
      '.git/packed-refs': `${id(2)} refs/heads/main\n`,
    });
    assert.deepEqual(versionOf(loose, ''), { commit: id(1), source: 'git' });
    const packed = folder({
      '.git/HEAD': 'ref: refs/heads/main\n',
      '.git/packed-refs': `# pack-refs with: peeled\n${id(3)} refs/heads/other\n${id(2)} refs/heads/main\n^${id(9)}\n`,
    });
    assert.equal(commitOfClone(packed), id(2));
    assert.equal(commitOfClone(folder({ '.git/HEAD': id(4) })), id(4));
  });

  test('a linked worktree finds its branch in the clone it was made from', () => {
    const clone = folder({
      '.git/HEAD': 'ref: refs/heads/main\n',
      '.git/refs/heads/main': id(1),
      '.git/refs/heads/side': id(2),
      '.git/worktrees/side/HEAD': 'ref: refs/heads/side\n',
      '.git/worktrees/side/commondir': '../..\n',
    });
    const side = folder({ '.git': `gitdir: ${join(clone, '.git', 'worktrees', 'side')}\n` });
    assert.equal(commitOfClone(side), id(2));
  });

  test('an image is told it, a zip has it written in, and with neither it is not known', () => {
    const zip = folder({ 'server/src/commit.txt': `${id(5)}\n` });
    assert.deepEqual(versionOf(zip, ''), { commit: id(5), source: 'archive' });
    assert.deepEqual(versionOf(zip, id(6)), { commit: id(6), source: 'image' });
    // As the file is in a clone, where git has not written into it.
    const bare = folder({ 'server/src/commit.txt': '$Format:%H$\n' });
    assert.deepEqual(versionOf(bare, 'main'), { commit: null, source: null });
    assert.equal(commitOfClone(folder({ '.git/HEAD': 'ref: refs/heads/../../x\n' })), undefined);
  });
});

describe('whether there is a newer one', () => {
  test('it is looked for among the newest, and GitHub is not told which version asks', async () => {
    const { asked, ask } = github(() => Response.json(listed(id(3), id(2), id(1))));
    const checker = new UpdateChecker({ fetch: ask });
    assert.equal(checker.view(id(1)).state, 'waiting');
    await checker.check();
    assert.equal(asked.length, 1, 'asked once, though wanted twice');
    assert.equal(asked[0]!.url, COMMITS_URL);
    assert.equal(
      JSON.stringify([...asked[0]!.headers]).includes(id(1)),
      false,
      'its own commit is not sent',
    );

    const behind = checker.view(id(1));
    assert.equal(behind.state, 'behind');
    assert.equal(behind.behind, 2);
    assert.deepEqual(
      behind.newer.map((one) => one.subject),
      ['Change 0', 'Change 1'],
    );
    assert.equal(behind.running?.commit, id(1));
    assert.equal(behind.newest?.short, '0000000');
    assert.equal(updateWords(behind), 'There are 2 newer versions of UOJS.');
    assert.equal(checker.view(id(3)).state, 'current');
    assert.equal(checker.view(id(8)).state, 'unlisted');
    assert.equal(checker.view(null).state, 'unknown');
    assert.equal(asked.length, 1);
  });

  test('what was read is kept for hours, and then only what changed is sent', async () => {
    let now = 1_000_000;
    let answer = () =>
      new Response(JSON.stringify(listed(id(1))), { headers: { etag: '"first"' } });
    const { asked, ask } = github(() => answer());
    const checker = new UpdateChecker({ fetch: ask, now: () => now });
    await checker.check();
    now += KEPT_MS - 1;
    checker.view(id(1));
    assert.equal(asked.length, 1);
    now += 1;
    answer = () => new Response(null, { status: 304 });
    checker.view(id(1));
    await checker.check();
    assert.equal(asked.length, 2);
    assert.equal(asked[1]!.headers.get('if-none-match'), '"first"');
    const after = checker.view(id(1));
    assert.equal(after.state, 'current');
    assert.equal(after.checkedAt, new Date(now).toISOString());
  });

  test('a failure is said, keeps what was known, and is tried again sooner', async () => {
    let now = 1_000_000;
    let answer: () => Response = () => new Response('', { status: 403 });
    const { asked, ask } = github(() => answer());
    const checker = new UpdateChecker({ fetch: ask, now: () => now });
    await checker.check();
    const failed = checker.view(id(1));
    assert.equal(failed.state, 'failed');
    assert.match(failed.problem ?? '', /too many questions/);
    // By hand no sooner than a minute later.
    await checker.checkByHand();
    assert.equal(asked.length, 1);
    now += LEAST_MS;
    answer = () => Response.json(listed(id(2), id(1)));
    await checker.checkByHand();
    assert.equal(asked.length, 2);
    assert.equal(checker.view(id(1)).problem, null);

    now += KEPT_MS;
    answer = () => Response.json({ message: 'not a list' });
    await checker.check();
    const kept = checker.view(id(1));
    assert.equal(kept.state, 'behind', 'what was known is still told');
    assert.match(kept.problem ?? '', /no list/);
    assert.match(updateWords(kept), /could not be read: .* from the last time/);
    now += AGAIN_MS;
    checker.view(id(1));
    await checker.check();
    assert.equal(asked.length, 4);
  });

  test('a list that is not one is refused, and off or hosted asks nothing', async () => {
    assert.throws(() => releasesOf([{ sha: 'main', commit: {} }]), /could not be read/);
    assert.throws(() => releasesOf([]), /no list/);
    const { asked, ask } = github(() => Response.json(listed(id(1))));
    const checker = new UpdateChecker({ fetch: ask });
    assert.equal((await updatesFor(checker, id(1), { on: false, check: true })).state, 'off');
    const hosted = await updatesFor(checker, id(1), { on: true, hosted: true, check: true });
    assert.equal(hosted.state, 'hosted');
    assert.equal(asked.length, 0);
  });
});

test('a setting that is not plainly on or off stops the start, rather than counting as on', () => {
  const wrong = { lookForUpdates: 'false' as unknown as boolean };
  assert.throws(() => validateConfig({ ...defaultConfig, ...wrong }), /lookForUpdates/);
  assert.throws(
    () => validateLoginConfig({ ...defaultLoginConfig, secret: 'a secret long enough', ...wrong }),
    /lookForUpdates/,
  );
});

describe('the version on the panel and the API', () => {
  const SECRET = 'the-shards-secret-phrase';
  const shard = async (extra: Partial<Config>, updates?: UpdateChecker) => {
    const server = await UoServer.create(
      {
        ...defaultConfig,
        port: 0,
        dataDir: folder(),
        logLevel: 'silent',
        ...extra,
      },
      updates ? { updates } : {},
    );
    await server.listen();
    return server;
  };
  const read = async (server: UoServer): Promise<VersionView> =>
    (await server.actions.reads['/api/version']!('admin', new URLSearchParams())) as VersionView;

  test('a shard of its own looks itself, while its setting lets it', async () => {
    const own = RUNNING.commit ?? id(1);
    const { asked, ask } = github(() => Response.json(listed(id(7), own)));
    const server = await shard({}, new UpdateChecker({ fetch: ask }));
    try {
      const answer = (await server.actions.actions['/api/version/check']!.run(
        {},
        'admin',
      )) as unknown as {
        data: { updates: VersionView['updates'] };
      };
      assert.equal(answer.data.updates.newest?.commit, id(7));
      const view = await read(server);
      assert.equal(view.commit, RUNNING.commit);
      if (RUNNING.commit) assert.equal(view.updates.state, 'behind');
      server.settings.update({ lookForUpdates: false });
      assert.equal((await read(server)).updates.state, 'off');
      assert.equal(asked.length, 1);
    } finally {
      await server.stop();
    }
  });

  test('a shard on a login service has the service look, by the service’s setting', async () => {
    const { asked, ask } = github(() => Response.json(listed(id(7))));
    const service = new LoginService(
      {
        ...defaultLoginConfig,
        port: 0,
        servicePort: 0,
        secret: SECRET,
        dataDir: folder(),
        logLevel: 'silent',
        backupIntervalMinutes: 0,
      },
      { updates: new UpdateChecker({ fetch: ask }) },
    );
    await service.listen();
    const server = await shard({
      loginService: `http://127.0.0.1:${service.ports.service}`,
      loginServiceSecret: SECRET,
    });
    try {
      await server.actions.actions['/api/version/check']!.run({}, 'admin');
      assert.equal((await read(server)).updates.newest?.commit, id(7));
      assert.equal(asked.length, 1);
      service.config.lookForUpdates = false;
      assert.equal((await read(server)).updates.state, 'off');
    } finally {
      await server.stop();
      await service.stop();
    }
  });
});
