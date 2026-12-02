import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { AccountStore } from '../src/accounts/account-store.ts';
import type { Being, Thing } from '../src/scripting/index.ts';
import type { MapDefinition } from '../src/world/definitions.ts';
import { answerGump } from '../src/world/interaction.ts';
import { LOCATIONS } from '../scripts/game/features/account-vaults/index.ts';
import { scene } from './support/scene.ts';
import { TEST_MAPS } from './support/terrain.ts';
import { recordWindows } from './support/window-goldens.ts';

recordWindows('w9a-account-vaults');

/**
 * The account vaults' Vault Locations, reached from Vault Actions, as the
 * game sends them: the golden of `ej-account-vaults.test.ts` holds the
 * vaults' other windows; this one, written before the windows moved onto
 * the window library, holds the locations and the actions once more.
 */

const MAPS: readonly MapDefinition[] = [
  ...TEST_MAPS,
  { id: 1, name: 'Trammel', fileIndex: 1, width: 7168, height: 4096 },
  { id: 5, name: 'TerMur', fileIndex: 5, width: 1280, height: 4096 },
];
const COMMONS = LOCATIONS.find((one) => one.key === 'britain-commons')!;

interface Vaults {
  vaultsOf(account: string): Thing[];
  menu(
    viewer: Being,
    target: Being,
  ): { cliloc: number; range: number; enabled?: boolean; run: () => void }[];
}

/** The real world's clock, held to a day of the test's own: the due dates are shown. */
const realNow = Date.now;
const TODAY = Date.UTC(2026, 0, 15, 12);
before(() => {
  const began = realNow();
  Date.now = () => TODAY + (realNow() - began);
});
after(() => {
  Date.now = realNow;
});

describe("the account vaults' locations", () => {
  test('Vault Actions, then Vault Locations: the free vaults at each bank', async () => {
    const s = scene(MAPS);
    s.world.setEra('ej', { by: 'a test', backup: null });
    const store = new AccountStore([], () => undefined);
    const accountOf = new Map<number, string>();
    s.scripts.attach({
      server: {
        save: async () => undefined,
        saveStats: { lastMs: 0, maxMs: 0, rows: 0 },
        cities: [],
        accounts: (name) =>
          store
            .get(name)
            ?.characters.filter((one): one is number => typeof one === 'number' && one > 0) ?? [],
        accountOf: (serial) => accountOf.get(serial),
        accountCreated: (name) => (store.get(name) ? 1 : undefined),
        accountGold: (name) => store.get(name)?.gold ?? undefined,
        setAccountGold: (name, gold) => {
          const account = store.get(name);
          return account !== undefined && store.setGold(account, gold);
        },
        accountKind: (name) => (store.get(name) ? 'full' : undefined),
        setAccountKind: () => false,
      },
    });
    await s.scripts.load(null);
    assert.deepEqual(s.scripts.errors, []);
    s.clock.advance(2000);
    const pat = s.person(1, 'Pat', 1452, 1706);
    await store.createAccount('pat', 'secret');
    const record = store.get('pat')!;
    record.characters[0] = 1;
    accountOf.set(1, 'pat');
    store.setGold(record, 5000);
    const vaults = s.world.services.get('account-vaults') as unknown as Vaults;
    const manager = [...s.world.mobiles.values()].find(
      (m) =>
        m.npc &&
        m.x === COMMONS.manager![0] &&
        m.y === COMMONS.manager![1] &&
        m.map === COMMONS.map,
    )!;
    assert.ok(manager, 'the manager');
    s.world.relocate(pat, {
      map: COMMONS.map,
      x: manager.x + 1,
      y: manager.y + 1,
      z: COMMONS.manager![2],
    });
    const press = (kind: number, button: number, switches: number[] = []): void => {
      const found = [...pat.gumps.entries()]
        .filter(([, open]) => open.typeId === 0x5000 + kind)
        .at(-1);
      assert.ok(found, `no window of kind ${kind.toString(16)}`);
      answerGump(pat, found[0], found[1].typeId, { button, switches, text: new Map() });
    };
    vaults
      .menu(s.scripts.being(pat), s.scripts.being(manager))
      .find((one) => one.cliloc === 1157733)!
      .run(); // Rent Vault
    press(0x7a33, 2, [1]); // Yes, I want to do this; OK
    assert.equal(vaults.vaultsOf('pat').length, 1);
    press(0x7a30, 3); // Vault Locations
  });
});
