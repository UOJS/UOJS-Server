import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { UoClient } from '@uojs/client';
import { renderGump } from '@uojs/protocol/gump-render';
import { PREVIEW_GUMP, windowsBridge } from '../src/admin/windows-api.ts';
import { button, previews, text, window } from '../scripts/game/_ui/index.ts';
import { defaultConfig } from '../src/config.ts';
import { canvasLayout } from '../src/scripting/runtime.ts';
import { UoServer } from '../src/server.ts';
import { fixtureAssets, writeFixtureFolder } from './support/gump-art.ts';
import { TEST_CITIES, TEST_MAPS, writeClientData } from './support/terrain.ts';

/**
 * The panel's Windows page's reads and action (admin/windows-api.ts): the
 * windows the game's scripts declare previews of, one laid out as the
 * client is sent it (the same layout and lines `canvasLayout` gives the
 * window the scripts draw), and one shown to the admin's own character in
 * the game, whose answer is told back and never acted on. An admin's alone:
 * a game master and anyone signed out are told nothing.
 */
describe("the panel's windows", () => {
  let uoDataDir: string;
  let dataDir: string;
  let server: UoServer;
  let base = '';
  const cookies: Record<string, string> = {};
  const clients: UoClient[] = [];

  const get = (path: string, as = 'boss'): Promise<Response> =>
    fetch(base + path, { headers: { Cookie: cookies[as] ?? 'none=1' } });
  const post = (path: string, body: unknown, as = 'boss'): Promise<Response> =>
    fetch(base + path, {
      method: 'POST',
      headers: {
        Cookie: cookies[as] ?? 'none=1',
        Origin: base,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
  const preview = (window: string, name: string, theme?: string): string =>
    `/api/windows/preview?${new URLSearchParams({ window, preview: name, ...(theme ? { theme } : {}) })}`;

  /** Asks again until `check` holds of the answer, a bounded number of times. */
  async function until<T>(read: () => Promise<T>, check: (value: T) => boolean): Promise<T> {
    for (let i = 0; i < 200; i++) {
      const value = await read();
      if (check(value)) return value;
      await new Promise((resolve) => setImmediate(resolve));
    }
    throw new Error('it never came');
  }

  before(async () => {
    uoDataDir = await writeClientData();
    writeFixtureFolder(uoDataDir, { tiledata: false });
    dataDir = await mkdtemp(join(tmpdir(), 'uojs-windows-'));
    server = await UoServer.create({
      ...defaultConfig,
      port: 0,
      dataDir,
      logLevel: 'silent',
      uoDataDir,
      maps: TEST_MAPS,
      startCities: TEST_CITIES,
      adminPort: 0,
      staffAccounts: { boss: 'admin', helper: 'gm' },
    });
    await server.listen();
    base = `http://127.0.0.1:${server.admin?.port ?? 0}`;
    for (const account of ['boss', 'helper']) {
      // Accounts are made by logging in to the game once.
      const client = new UoClient({ port: server.ctx.listenPort, timeoutMs: 20_000 });
      clients.push(client);
      await client.login(account, 'secret');
      client.disconnect();
      const signedIn = await fetch(`${base}/api/login`, {
        method: 'POST',
        headers: { Origin: base, 'Content-Type': 'application/json' },
        body: JSON.stringify({ account, password: 'secret' }),
      });
      cookies[account] = (signedIn.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
    }
  });
  after(async () => {
    for (const client of clients) client.disconnect();
    await server.stop();
    await rm(uoDataDir, { recursive: true, force: true });
    await rm(dataDir, { recursive: true, force: true });
  });

  test('the catalogue: every window with previews, and every theme', async () => {
    const response = await get('/api/windows');
    assert.equal(response.status, 200);
    const data = (await response.json()) as {
      available: boolean;
      version: number;
      windows: { window: string; previews: { name: string }[] }[];
      themes: { name: string; tones: Record<string, { hue: number; rgb: string }> }[];
      answer: unknown;
    };
    const bridge = windowsBridge();
    assert.ok(bridge, 'the scripts have made their previews known');
    assert.equal(data.available, true);
    assert.deepEqual(data.windows, bridge.catalogue().windows);
    assert.ok(data.windows.some((set) => set.window === 'confirmation'));
    assert.deepEqual(
      data.themes.map((theme) => theme.name),
      bridge.catalogue().themes.map((theme) => theme.name),
    );
    assert.ok(data.themes.every((theme) => typeof theme.tones['body']?.rgb === 'string'));
    assert.equal(data.answer, null);
  });

  test("the page's plumbing is served beside the panel, as a script", async () => {
    const script = await fetch(`${base}/windows-data.js`);
    assert.equal(script.status, 200);
    assert.equal(script.headers.get('content-type'), 'text/javascript; charset=utf-8');
    assert.match(await script.text(), /globalThis\.UojsWindows = /);
    assert.match(
      await (await fetch(`${base}/`)).text(),
      /<script src="\/windows-data\.js"><\/script>\s*<script src="\/app\.js">/,
    );
  });

  test('a preview laid out as the client is sent it, with what its buttons stand for and its boxes', async () => {
    const response = await get(preview('confirmation', 'plain'));
    assert.equal(response.status, 200);
    const data = (await response.json()) as {
      window: string;
      preview: string;
      layout: string;
      lines: string[];
      width: number;
      height: number;
      at: [number, number];
      closable: boolean;
      buttons: { id: number; value: string; stands?: string }[];
      file?: string;
      version: number;
    };
    const drawn = windowsBridge()?.render('confirmation', 'plain');
    assert.ok(drawn);
    const laid = canvasLayout(drawn.canvas, undefined);
    assert.equal(data.layout, laid.layout.toString());
    assert.deepEqual(data.lines, laid.layout.lines);
    assert.deepEqual(
      data.buttons,
      [...laid.buttons].map(([id, value]) => ({ id, value, stands: drawn.stands?.[value] })),
    );
    assert.ok(data.buttons.length >= 2, 'its two buttons');
    // What each stands for in the script: a confirmation's yes and no.
    assert.deepEqual(data.buttons.map((one) => one.stands).sort(), ['false', 'true']);
    assert.equal(data.width, Math.round(drawn.canvas.width));
    assert.deepEqual(data.at, [120, 120]);
    assert.equal(data.closable, true);
    assert.match(data.file ?? '', /component-previews\.ts$/);
    // The panel draws it from the layout and lines alone.
    const rendered = renderGump(data.layout, data.lines, fixtureAssets());
    assert.ok(rendered.width > 0 && rendered.parts.some((part) => part.kind === 'button'));
  });

  test('in a theme asked for, a window naming none is laid out in it; its boxes come with it', async () => {
    const dark = (await (await get(preview('notice', 'words', 'dark'))).json()) as {
      theme: string;
      boxes: { kind: string; depth: number }[];
      layout: string;
    };
    assert.equal(dark.theme, 'dark');
    assert.ok(dark.boxes.length > 0 && dark.boxes.some((box) => box.kind === 'window'));
    const own = (await (await get(preview('notice', 'words'))).json()) as { layout: string };
    assert.notEqual(own.layout, dark.layout);
  });

  test('what is asked wrongly is refused', async () => {
    assert.equal((await get('/api/windows/preview')).status, 400);
    assert.equal((await get(preview('nothing like it', 'plain'))).status, 404);
    assert.equal((await get(preview('confirmation', 'nothing like it'))).status, 404);
    assert.equal((await get(preview('confirmation', 'plain', 'no such theme'))).status, 400);
    assert.equal((await post('/api/windows/show', { window: 'confirmation' })).status, 400);
  });

  test('nothing is told to anyone signed out, or to a game master: it is the panel admins’ own', async () => {
    for (const as of ['nobody', 'helper']) {
      const status = as === 'nobody' ? 401 : 404;
      assert.equal((await get('/api/windows', as)).status, status, as);
      assert.equal((await get(preview('confirmation', 'plain'), as)).status, status, as);
      assert.equal(
        (await post('/api/windows/show', { window: 'confirmation', preview: 'plain' }, as)).status,
        status,
        as,
      );
    }
  });

  test('shown in the game to the admin’s own character; what is pressed is told back, never acted on', async () => {
    // Not in the game: nothing to show it to.
    const away = await post('/api/windows/show', { window: 'confirmation', preview: 'plain' });
    assert.equal(away.status, 409);

    const client = new UoClient({ port: server.ctx.listenPort, timeoutMs: 20_000 });
    clients.push(client);
    await client.login('boss', 'secret');
    await client.createCharacter({ name: 'Boss', cityIndex: 1 });
    const shown = await post('/api/windows/show', { window: 'confirmation', preview: 'plain' });
    assert.equal(shown.status, 200);
    assert.deepEqual(await shown.json(), {
      shownTo: 'Boss',
      ok: true,
      message: 'Shown "confirmation: plain" to Boss in the game.',
    });
    const gump = await client.waitForGump(PREVIEW_GUMP);
    const read = (await (await get(preview('confirmation', 'plain'))).json()) as {
      layout: string;
      lines: string[];
      buttons: { id: number; value: string; stands?: string }[];
    };
    assert.equal(gump.layout, read.layout);
    assert.deepEqual(gump.lines, read.lines);

    // A button pressed: its number and what it stands for come back to the panel.
    const pressed = read.buttons[0];
    assert.ok(pressed);
    const items = server.ctx.world.items.size;
    client.pressGump(gump.serial, pressed.id);
    const { answer } = await until(
      async () =>
        (await (await get('/api/windows')).json()) as {
          answer: {
            window: string;
            preview: string;
            closed: boolean;
            stands?: string;
            button?: number;
            value?: string;
          } | null;
        },
      (data) => data.answer !== null,
    );
    assert.equal(answer?.window, 'confirmation');
    assert.equal(answer?.preview, 'plain');
    assert.equal(answer?.closed, false);
    assert.equal(answer?.button, pressed.id);
    assert.equal(answer?.value, pressed.value);
    assert.equal(answer?.stands, pressed.stands);
    assert.equal(server.ctx.world.items.size, items, 'nothing was done in the world');

    // In a theme, and closed: told as closed.
    const again = await post('/api/windows/show', {
      window: 'notice',
      preview: 'words',
      theme: 'dark',
    });
    assert.equal(again.status, 200);
    const second = await client.waitForGump(PREVIEW_GUMP);
    assert.notEqual(second.serial, gump.serial);
    assert.equal(
      second.layout,
      ((await (await get(preview('notice', 'words', 'dark'))).json()) as { layout: string }).layout,
    );
    client.pressGump(second.serial, 0);
    const closed = await until(
      async () =>
        (await (await get('/api/windows')).json()) as {
          answer: { preview: string; closed: boolean } | null;
        },
      (data) => data.answer?.preview === 'words',
    );
    assert.equal(closed.answer?.closed, true);
  });

  test('a button that leads to another preview: the read says where, and in the game the next is shown', async () => {
    // A flow of two steps, declared as a script would.
    const choose = (...values: string[]) =>
      window({}, text('Which?'), ...values.map((value) => button(value, { label: value })));
    previews('windows api flow', {
      offer: {
        draw: () => choose('accept', 'decline'),
        leads: { accept: 'reward', decline: 'gone' },
      },
      reward: () => choose('thanks'),
    });
    const read = (await (await get(preview('windows api flow', 'offer'))).json()) as {
      buttons: {
        id: number;
        stands?: string;
        leads?: { window: string; preview: string; missing?: true };
      }[];
    };
    const accept = read.buttons.find((one) => one.stands === '"accept"');
    const decline = read.buttons.find((one) => one.stands === '"decline"');
    assert.deepEqual(accept?.leads, { window: 'windows api flow', preview: 'reward' });
    assert.deepEqual(decline?.leads, {
      window: 'windows api flow',
      preview: 'gone',
      missing: true,
    });

    const client = clients.at(-1) as UoClient;
    assert.equal(
      (await post('/api/windows/show', { window: 'windows api flow', preview: 'offer' })).status,
      200,
    );
    const offer = await client.waitForGump(PREVIEW_GUMP);
    client.pressGump(offer.serial, accept?.id ?? 0);
    // The answer is told with where it led, and the next step is shown in its place.
    const next = await client.waitForGump(PREVIEW_GUMP);
    assert.notEqual(next.serial, offer.serial);
    assert.equal(
      next.layout,
      ((await (await get(preview('windows api flow', 'reward'))).json()) as { layout: string })
        .layout,
    );
    const told = (await (await get('/api/windows')).json()) as {
      answer: { preview: string; leads?: { preview: string } } | null;
    };
    assert.equal(told.answer?.preview, 'offer');
    assert.equal(told.answer?.leads?.preview, 'reward');

    // Led to a preview not declared: the answer says so, and nothing more is shown.
    client.pressGump(next.serial, 0);
    assert.equal(
      (await post('/api/windows/show', { window: 'windows api flow', preview: 'offer' })).status,
      200,
    );
    const again = await client.waitForGump(PREVIEW_GUMP);
    client.pressGump(again.serial, decline?.id ?? 0);
    const missing = await until(
      async () =>
        (await (await get('/api/windows')).json()) as {
          answer: { leads?: { preview: string; missing?: true } } | null;
        },
      (data) => data.answer?.leads?.preview === 'gone',
    );
    assert.equal(missing.answer?.leads?.missing, true);
  });
});
