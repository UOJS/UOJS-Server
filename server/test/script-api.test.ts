import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { buildApi } from '../src/admin/admin-api.ts';
import { system, type SystemApi } from '../src/scripting/index.ts';
import { scene } from './support/scene.ts';
import { testRoles } from './support/roles.ts';

/**
 * A system's own reads, actions and events (`api`), for one kept and shipped
 * on its own: listed in the API, asked with what is sent checked against
 * their parameters, refused as they should be, and gone with the system.
 */

async function withApi(offered: () => SystemApi, roleOf: () => string = () => 'admin') {
  const s = scene();
  let throwOnSetup = false;
  s.scripts.builtin(
    system('tally', ({ api, store, shard }) => {
      if (throwOnSetup) throw new Error('not today');
      api(offered());
      void store;
      void shard;
    }),
  );
  await s.scripts.load(null);
  const panel = buildApi({
    ctx: {
      world: s.world,
      scripts: s.scripts,
      npcs: s.npcs,
      combat: s.combat,
      accounts: { all: () => [], get: () => undefined },
      sessions: new Map(),
      roles: testRoles({ boss: roleOf() }, (permission) => s.scripts.permissionTier(permission)),
    } as never,
    store: undefined as never,
    settings: undefined as never,
    metrics: undefined as never,
    audit: undefined as never,
    access: undefined as never,
    webhooks: undefined as never,
    startedAt: Date.now(),
    endSessionsOf: () => undefined,
    shutdown: undefined,
  });
  const act = async (body: object): Promise<string> =>
    (await panel.actions['/api/scripts/act']!.run(body as never, 'boss')) as string;
  const read = async (query: Record<string, string>) =>
    panel.reads['/api/scripts/read']!('boss' as never, new URLSearchParams(query));
  const apis = () =>
    (
      panel.reads['/api/scripts/apis']!('boss' as never, new URLSearchParams()) as {
        systems: {
          system: string;
          reads: unknown[];
          actions: { name: string; params: { name: string }[] }[];
        }[];
      }
    ).systems;
  const failOnReading = (): void => void (throwOnSetup = true);
  return { s, act, read, apis, panel, failOnReading };
}

const counter = (): SystemApi => {
  let count = 0;
  return {
    reads: {
      count: { summary: 'How many.', read: () => ({ count }) },
      of: {
        summary: 'Of someone.',
        character: true,
        read: ({ serial }) => (serial === 7 ? { serial } : null),
      },
      broken: {
        summary: 'Goes wrong.',
        read: () => {
          throw new Error('oops');
        },
      },
    },
    actions: {
      add: {
        summary: 'Adds some.',
        params: {
          by: { label: 'By', type: 'number', min: 1, max: 10 },
          why: { label: 'Why', type: 'text', optional: true, maxLength: 10 },
          loud: { label: 'Loud', type: 'boolean', optional: true },
          how: { label: 'How', type: 'choice', options: ['up', 'down'], optional: true },
        },
        run: ({ by, how }) => {
          count += (how === 'down' ? -1 : 1) * Number(by);
          return `Now ${count}.`;
        },
      },
      refuse: {
        summary: 'Will not.',
        run: () => ({ error: 'There is no such thing.', status: 404 }),
      },
      mind: { summary: 'Minds.', run: () => ({ error: 'Not now.' }) },
      secret: { summary: 'For admins.', access: 'admin', run: () => 'Done.' },
      poke: { summary: 'Pokes someone.', person: true, run: ({ serial }) => `Poked ${serial}.` },
    },
    events: { added: 'Some were added.' },
  };
};

describe("a system's own reads and actions", () => {
  test('are listed with their parameters, a person or character serial first', async () => {
    const { apis } = await withApi(counter);
    const tally = apis().find((one) => one.system === 'tally')!;
    assert.equal(tally.reads.length, 3);
    assert.deepEqual(
      tally.actions.find((one) => one.name === 'poke')!.params.map((p) => p.name),
      ['serial'],
    );
  });

  test('are asked with what is sent, checked against their parameters first', async () => {
    const { act, read } = await withApi(counter);
    assert.equal(await act({ system: 'tally', action: 'add', by: 3 }), 'Now 3.');
    assert.equal(
      await act({ system: 'tally', action: 'add', by: 1, how: 'down', why: 'x' }),
      'Now 2.',
    );
    assert.deepEqual(await read({ system: 'tally', read: 'count' }), { count: 2 });
    // From a query, numbers come as words and are read as numbers.
    assert.deepEqual(await read({ system: 'tally', read: 'of', serial: '7' }), { serial: 7 });
    assert.equal(await read({ system: 'tally', read: 'of', serial: '8' }), null);
    for (const wrong of [
      {},
      { by: 0 },
      { by: 11 },
      { by: 1.5 },
      { by: 'two' },
      { by: 1, how: 'sideways' },
      { by: 1, why: 'far too long a reason' },
      { by: 1, loud: 'yes' },
    ])
      await assert.rejects(act({ system: 'tally', action: 'add', ...wrong }), { status: 400 });
    await assert.rejects(read({ system: 'tally', read: 'of' }), { status: 400 });
    await assert.rejects(read({ system: 'tally', read: 'of', serial: '0' }), { status: 400 });
  });

  test('are refused as the script says, and where nothing answers', async () => {
    const { act, read, s } = await withApi(counter);
    await assert.rejects(act({ system: 'tally', action: 'refuse' }), {
      status: 404,
      message: 'There is no such thing.',
    });
    await assert.rejects(act({ system: 'tally', action: 'mind' }), { status: 409 });
    await assert.rejects(act({ system: 'nobody', action: 'add', by: 1 }), { status: 404 });
    await assert.rejects(act({ system: 'tally', action: 'toString' }), { status: 404 });
    await assert.rejects(read({ system: 'tally', read: 'add' }), { status: 404 });
    await assert.rejects(read({ system: 'tally', read: 'broken' }), { status: 500 });
    assert.ok(s.scripts.errors.some((e) => /tally, read broken/.test(e.where)));
  });

  test('one kept to admins is refused a game master', async () => {
    const { act } = await withApi(counter, () => 'gm');
    await assert.rejects(act({ system: 'tally', action: 'secret' }), { status: 403 });
    assert.equal(await act({ system: 'tally', action: 'poke', serial: 5 }), 'Poked 5.');
  });

  test("its events are in the API's list of events", async () => {
    const { panel } = await withApi(counter);
    const types = (
      panel.reads['/api/events/recent']!('boss' as never, new URLSearchParams()) as {
        types: Record<string, string>;
      }
    ).types;
    assert.equal(types['tally.added'], 'Some were added.');
    assert.ok(types['mobile.death'], "the server's own are still there");
  });

  test('a system that offers names that will not do fails to start, and offers nothing', async () => {
    const { s, apis } = await withApi(() => ({
      actions: { 'Bad Name': { summary: 'No.', run: () => 'x' } },
    }));
    assert.ok(s.scripts.errors.some((e) => /lowercase words and hyphens/.test(e.message)));
    assert.equal(
      apis().find((one) => one.system === 'tally'),
      undefined,
    );
  });

  test("says how it stands on a character's page: listed, and each character's line", async () => {
    const { apis, panel, s } = await withApi(() => ({
      ...counter(),
      character: {
        title: 'The tally',
        group: 'Points and rewards',
        page: true,
        summary: (serial) => (serial === 7 ? '3 points' : serial === 9 ? '' : null),
      },
    }));
    const tally = apis().find((one) => one.system === 'tally') as unknown as {
      character: unknown;
    };
    assert.deepEqual(tally.character, {
      title: 'The tally',
      group: 'Points and rewards',
      page: true,
      view: false,
    });
    const standing = (serial: string) =>
      (
        panel.reads['/api/scripts/standing']!('boss' as never, new URLSearchParams({ serial })) as {
          systems: { system: string; summary: string | null; failed?: true }[];
        }
      ).systems.filter((one) => one.system === 'tally');
    assert.deepEqual(standing('7'), [
      {
        system: 'tally',
        title: 'The tally',
        group: 'Points and rewards',
        page: true,
        summary: '3 points',
      },
    ]);
    // Nothing, or nothing but empty words, is nothing in it.
    assert.equal(standing('8')[0]!.summary, null);
    assert.equal(standing('9')[0]!.summary, null);
    assert.throws(
      () => panel.reads['/api/scripts/standing']!('boss' as never, new URLSearchParams()),
      { status: 400 },
    );
    void s;
  });

  test('a summary that goes wrong is said to have, and listed with the scripts errors', async () => {
    const { panel, s } = await withApi(() => ({
      character: {
        summary: () => {
          throw new Error('no line');
        },
      },
    }));
    const one = (
      panel.reads['/api/scripts/standing']!(
        'boss' as never,
        new URLSearchParams({ serial: '1' }),
      ) as {
        systems: { system: string; title: string; group: string; summary: null; failed?: true }[];
      }
    ).systems.find((each) => each.system === 'tally');
    assert.deepEqual(one, {
      system: 'tally',
      title: 'tally',
      group: 'Game modes',
      page: false,
      summary: null,
      failed: true,
    });
    assert.ok(s.scripts.errors.some((e) => /tally, character summary/.test(e.where)));
  });

  test('lays out its page of a character, with only words and numbers reaching the panel', async () => {
    const { panel } = await withApi(
      () =>
        ({
          ...counter(),
          actions: {
            ...counter().actions,
            reset: { summary: 'Resets them.', character: true, run: () => 'Reset.' },
          },
          character: {
            page: true,
            summary: () => 'some',
            view: (serial) => ({
              stats: [
                { label: 'Points', value: 1234.567, note: 'this season' },
                { label: 'Broken', value: { not: 'words' } },
              ],
              sections: [
                {
                  title: 'Games',
                  text: `Of ${serial}.`,
                  facts: [
                    { label: 'Best', value: 9 },
                    { label: 'Bad', value: null },
                  ],
                  table: { columns: ['Game', 'Score'], rows: [['Chess', 3], ['Go']] },
                  // `poke` is offered for a person clicked, not on a character's page: left out.
                  actions: ['reset', 'poke', 'nothing'],
                },
                { text: 'No title: left out.' },
              ],
            }),
          },
        }) as SystemApi,
    );
    const view = (query: Record<string, string>) =>
      panel.reads['/api/scripts/view']!('boss' as never, new URLSearchParams(query)) as {
        view: unknown;
      };
    assert.deepEqual(view({ system: 'tally', serial: '7' }).view, {
      stats: [{ label: 'Points', value: '1,234.57', note: 'this season' }],
      sections: [
        {
          title: 'Games',
          text: 'Of 7.',
          facts: [{ label: 'Best', value: '9' }],
          table: {
            columns: ['Game', 'Score'],
            rows: [
              ['Chess', '3'],
              ['Go', ''],
            ],
          },
          actions: ['reset'],
        },
      ],
    });
    assert.throws(() => view({ system: 'tally' }), { status: 400 });
    assert.throws(() => view({ system: 'nobody', serial: '7' }), { status: 404 });
  });

  test('a system with no view, or a view of nothing, lays out no page', async () => {
    const { panel } = await withApi(() => ({
      character: { summary: () => 'x', view: () => ({ stats: [], sections: [] }) },
    }));
    assert.equal(
      (
        panel.reads['/api/scripts/view']!(
          'boss' as never,
          new URLSearchParams({ system: 'tally', serial: '1' }),
        ) as { view: unknown }
      ).view,
      null,
    );
  });

  test('a character group of no kind known will not do', async () => {
    const { s, apis } = await withApi(
      () => ({ character: { group: 'Hobbies', summary: () => null } }) as unknown as SystemApi,
    );
    assert.ok(s.scripts.errors.some((e) => /character.group must be one of/.test(e.message)));
    assert.equal(
      apis().find((one) => one.system === 'tally'),
      undefined,
    );
  });

  test('what it offered goes with it when the scripts are read again and it fails', async () => {
    const { s, apis, failOnReading } = await withApi(counter);
    assert.ok(apis().some((one) => one.system === 'tally'));
    failOnReading();
    await s.scripts.load(null);
    assert.equal(
      apis().find((one) => one.system === 'tally'),
      undefined,
    );
  });
});
