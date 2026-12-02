import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Thing } from '../src/scripting/index.ts';
import { DEFAULT_MAPS } from '../src/world/definitions.ts';
import { answerGump } from '../src/world/interaction.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SPECIES } from '../scripts/game/features/huntmaster/_data.ts';
import { scene, withLuck } from './support/scene.ts';
import { recordWindows } from './support/window-goldens.ts';

recordWindows('collection-windows');

/**
 * The windows of the rewards of the Huntmaster's Challenge, Ihara Soko's
 * treasures of Tokuno, Clean Up Britannia's point exchange and the
 * fermentation barrel, as a player is shown them and answers them: the
 * Huntmaster's words, his rewards and their confirmation, the roasting pig's
 * facing; the minor treasures handed in, the greater ones and the pigments
 * chosen; the exchange's deposit; a barrel's fermentation begun and its
 * contents emptied. Each is held to the golden
 * `goldens/windows/collection-windows.txt`.
 */

const press = (m: Mobile, button: number): void => {
  const [serial, open] = [...m.gumps.entries()].at(-1) ?? [];
  assert.ok(serial !== undefined && open, `${m.name} has no window open`);
  answerGump(m, serial, open.typeId, { button, switches: [], text: new Map() });
};
const settle = (): Promise<void> => new Promise((done) => setImmediate(done));

describe("the Huntmaster's Challenge", () => {
  test('his words, his rewards with a point and without, the confirmation; the roasting pig faces', async () => {
    const s = scene();
    const kinds = [...SPECIES.map((one) => one.key), 'huntmaster'];
    s.world.content = {
      ...s.world.content,
      creatures: {
        ...s.world.content.creatures,
        ...Object.fromEntries(kinds.map((kind) => [kind, s.world.content.creatures['skeleton']!])),
      },
    };
    s.world.setEra('hs', { by: 'a test', backup: null });
    await s.scripts.load(null);
    const being = (m: Mobile): Being => s.scripts.being(m);
    const hunt = s.world.services.get('huntmaster') as unknown as {
      staff(action: string): unknown;
      usePigDeed(deed: Thing, by: Being): void;
      menu(viewer: Being, target: Being): { cliloc: number; run(): void }[];
    };
    const trade = s.world.services.get('trade') as unknown as {
      chooseMenu(viewer: Being, serial: number, index: number): void;
    };
    const hero = s.person(1, 'Hero', 760, 2150);
    const master = s.npcs.spawn('huntmaster', { map: 0, x: 761, y: 2150, z: 0 }, 0)!;
    // His words, on a double-click.
    s.scripts.usedCreature(hero, master);
    // Without a point, nothing to press.
    trade.chooseMenu(being(hero), master.serial, 1);
    // A bear documented and handed in, the month ended: a point.
    being(hero).bankBox.add(0x0eed, 5000);
    trade.chooseMenu(being(hero), master.serial, 0);
    const permit = being(hero)
      .pack!.contents()
      .find((one) => one.kind === 'hunting permit')!;
    s.combat.kill(s.npcs.spawn('grizzlybear', { map: 0, x: 762, y: 2150, z: 0 }, 0)!, hero);
    s.scripts.use(hero, s.world.items.get(permit.serial)!);
    const corpse = [...s.world.items.all()]
      .map((record) => s.scripts.thing(record))
      .filter((one) => one.graphic === 0x2006 && one.data['creature'] === 'grizzlybear')
      .at(-1)!;
    withLuck(0, () => s.pick(hero, s.world.items.get(corpse.serial)!));
    (
      s.scripts as unknown as {
        systems: { given(giver: Mobile, receiver: Mobile, item: unknown): boolean };
      }
    ).systems.given(hero, master, s.world.items.get(permit.serial));
    hunt.staff('end-month');
    trade.chooseMenu(being(hero), master.serial, 1);
    press(hero, 2);
    press(hero, 1);
    assert.ok(
      being(hero)
        .pack!.contents()
        .some((one) => one.kind === 'horn of plenty'),
      'the horn is given',
    );
    const deed = being(hero).give('roasting pig on a spit deed', 1);
    assert.ok(deed, 'a roasting pig deed');
    hunt.usePigDeed(deed, being(hero));
    await settle();
    press(hero, 2);
    await settle();
    assert.ok(hero.targetRequest, 'where to put it is asked');
  });
});

describe('Ihara Soko', () => {
  test('twelve minor treasures over two pages; the greater ones, the pigments', async () => {
    const s = scene();
    const map = DEFAULT_MAPS.find((one) => one.id === 4)!;
    s.world.maps.set(4, { ...map, tiles: undefined });
    s.world.setEra('se', { by: 'a test', backup: null });
    await s.scripts.load(null);
    s.scripts.setSetting('system:treasures-of-tokuno', 'drops', true);
    const tot = s.world.services.get('treasures-of-tokuno') as unknown as {
      make(who: Being, key: string): Thing | undefined;
      turnInsOf(who: Being): number;
    };
    const being = (m: Mobile): Being => s.scripts.being(m);
    const hero = s.person(1, 'Hero', 700, 1250);
    const at = (x: number, y: number, z = 0): void => {
      s.world.relocate(hero, { map: 4, x, y, z });
      s.world.arrived?.(hero);
    };
    at(700, 1250);
    s.npcs.spawn('iharasoko', { map: 4, x: 678, y: 1277, z: 47 }, 0);
    for (let i = 0; i < 6; i++) tot.make(being(hero), 'exiler');
    for (let i = 0; i < 6; i++) tot.make(being(hero), 'demon forks');
    at(678, 1279, 47);
    press(hero, 2);
    press(hero, 1);
    assert.equal(tot.turnInsOf(being(hero)), 1);
    being(hero).save('tokunoTurnIns', 10);
    at(678, 1290, 47);
    at(678, 1279, 47);
    press(hero, 11);
    press(hero, 2);
    assert.equal(tot.turnInsOf(being(hero)), 0);
  });
});

describe('Clean Up Britannia and the fermentation barrel', () => {
  test('the point exchange: what is held, deposited', async () => {
    const s = scene();
    const trammel = DEFAULT_MAPS.find((one) => one.id === 1)!;
    s.world.maps.set(1, { ...trammel, tiles: undefined });
    s.world.setEra('ej', { by: 'a test', backup: null });
    s.scripts.attach({
      server: {
        save: async () => undefined,
        saveStats: { lastMs: 0, maxMs: 0, rows: 0 },
        cities: [],
        accountOf: () => 'acct',
      },
    });
    await s.scripts.load(null);
    const cleanup = s.world.services.get('cleanup-britannia') as unknown as {
      setPoints(who: Being, points: number): number;
      useExchange(stone: Thing, who: Being): void;
    };
    const being = (m: Mobile): Being => s.scripts.being(m);
    const ann = s.person(1, 'Ann', 100, 100);
    s.world.relocate(ann, { map: 1, x: 100, y: 100, z: 0 });
    const stone = being(ann).give('cleanup point exchange', 1)!;
    stone.place({ map: 1, x: 101, y: 100, z: 0 });
    cleanup.setPoints(being(ann), 1234.5);
    cleanup.useExchange(stone, being(ann));
    press(ann, 1);
  });

  test('a barrel: fermentation begun, and the barrel emptied', async () => {
    const s = scene();
    s.world.setEra('tol', { by: 'a test', backup: null });
    await s.scripts.load(null);
    const being = (m: Mobile): Being => s.scripts.being(m);
    const rewards = s.world.services.get('bulk-order-rewards') as unknown as {
      thingMenu(viewer: Being, thing: Thing): { cliloc: number; run(): void }[];
    };
    const hero = s.person(1, 'Hero', 10, 10);
    const barrel = being(hero).give('fermentation barrel', 1)!;
    barrel.set('barrel', { resistance: 1, count: 20 });
    const run = (cliloc: number): void =>
      rewards
        .thingMenu(being(hero), barrel)
        .find((one) => one.cliloc === cliloc)!
        .run();
    run(1157231);
    await settle();
    press(hero, 1);
    await settle();
    assert.ok(s.clilocs(hero).includes(1157239), 'begun');
    run(1157232);
    await settle();
    press(hero, 2);
    await settle();
    run(1157232);
    await settle();
    press(hero, 1);
    await settle();
    assert.ok(s.clilocs(hero).includes(1157236), 'emptied');
  });
});
