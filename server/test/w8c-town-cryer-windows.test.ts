import assert from 'node:assert/strict';
import { describe, mock, test } from 'node:test';
import type { Being } from '../src/scripting/index.ts';
import { answerGump } from '../src/world/interaction.ts';
import type { Mobile } from '../src/world/mobile.ts';
import type { TownCryerStaff } from '../scripts/game/features/town-cryer/index.ts';
import { scene } from './support/scene.ts';
import { recordWindows } from './support/window-goldens.ts';

/**
 * The Town Cryer's windows (game/features/town-cryer/index.ts) that no other
 * test's golden holds: an event moderator's article, a city's and a guild's
 * notice read from the paper, the forms to change them, and the form of a
 * greeting of the shard's own. Held to the golden recorded before the windows
 * were moved onto the library. In the time zone of Greenwich, on a day fixed.
 */

process.env.TZ = 'UTC';
recordWindows('w8c-town-cryer-windows');

const TRAMMEL = 1;
const PAPER = 0x5000 + 0x7c01;
const GREETING = 0x5000 + 0x7c03;
const at = (x: number, y: number) => ({ map: TRAMMEL, x, y, z: 0 });
const DAY_FIXED = Date.UTC(2026, 10, 3, 12);

async function world() {
  const s = scene();
  for (const map of [
    { id: 0, name: 'Felucca', width: 7168, height: 4096 },
    { id: TRAMMEL, name: 'Trammel', width: 7168, height: 4096, since: 'uor' as const },
  ])
    s.world.maps.set(map.id, { ...map, fileIndex: map.id, tiles: undefined });
  s.world.setEra('ej', { by: 'a test', backup: null });
  await s.scripts.load(null);
  s.clock.advance(2000);
  const engine = s.scripts.engine;
  const being = (m: Mobile): Being => s.scripts.being(m);
  const cryer = (): TownCryerStaff =>
    s.world.services.get('town-cryer') as unknown as TownCryerStaff;
  let serial = 1;
  const player = (name: string, access = 0): Mobile => {
    const m = s.person(serial++, name, 10, 10);
    s.world.relocate(m, at(1000, 1000));
    s.world.mobiles.get(m.serial)!.accessLevel = access;
    return m;
  };
  const crier = engine.makeCreature('towncrier', at(1001, 1000), 0)!;
  const shown = (m: Mobile, typeId = PAPER) => {
    const packet = s
      .packets(m, 0xb0)
      .filter((p) => p.readUInt32BE(7) === typeId)
      .at(-1);
    assert.ok(packet, `${m.name} was shown no such window`);
    const length = packet.readUInt16BE(19);
    const layout = packet.subarray(21, 21 + length).toString('latin1');
    return {
      serial: packet.readUInt32BE(3),
      buttons: [...layout.matchAll(/\{ button (\d+) (\d+) (\d+) (\d+) 1 0 (\d+) \}/g)].map((m) => ({
        x: Number(m[1]),
        y: Number(m[2]),
        id: Number(m[5]),
      })),
      entries: [...layout.matchAll(/\{ textentry (\d+) (\d+) \d+ \d+ \d+ (\d+) \d+ \}/g)].map(
        (m) => ({ x: Number(m[1]), y: Number(m[2]), id: Number(m[3]) }),
      ),
    };
  };
  const press = (
    m: Mobile,
    x: number,
    y: number,
    typed: { x: number; y: number; text: string }[] = [],
    typeId = PAPER,
  ): void => {
    const w = shown(m, typeId);
    const button = w.buttons.find((b) => b.x === x && b.y === y);
    assert.ok(button, `${m.name} has a button at ${x}, ${y}`);
    const text = new Map<number, string>();
    for (const one of typed) {
      const entry = w.entries.find((e) => e.x === one.x && e.y === one.y);
      assert.ok(entry, `a box at ${one.x}, ${one.y}`);
      text.set(entry.id, one.text);
    }
    answerGump(m, w.serial, typeId, { button: button.id, switches: [], text });
  };
  const menuOf = (m: Mobile) =>
    (
      cryer() as unknown as {
        menu(viewer: Being, target: Being): { cliloc: number; run(): void }[];
      }
    ).menu(being(m), crier);
  const open = (m: Mobile): void =>
    void s.scripts.usedCreature(m, s.world.mobiles.get(crier.serial)!);
  return { s, being, cryer, player, press, menuOf, open, shown };
}

describe('The Town Cryer: what is posted, read and changed', () => {
  test('an EM article, a city article and a guild notice, read from the paper and changed', async (t) => {
    t.mock.timers.enable({ apis: ['Date'], now: DAY_FIXED });
    const w = await world();
    const staff = w.player('Staff', 1);
    assert.equal(
      typeof w.cryer().staff('em', {
        title: 'A gathering',
        body1: 'At the bank',
        body2: 'Bring a friend',
        days: 3,
      }),
      'string',
    );
    // A governor's city article.
    const loyalty = w.s.world.services.get('city-loyalty') as unknown as {
      governorOf(city: string): number | undefined;
      citizenOf(who: Being): string | undefined;
    };
    const governor = w.player('Governor');
    mock.method(loyalty, 'governorOf', (city: string) =>
      city === 'britain' ? governor.serial : undefined,
    );
    w.menuOf(governor)
      .find((e) => e.cliloc === 1158023)!
      .run();
    w.press(governor, 40, 615, [
      { x: 59, y: 235, text: 'Ore for all' },
      { x: 59, y: 285, text: 'The mines are open' },
      { x: 156, y: 330, text: '5' },
    ]);
    // A guild's notice.
    const leader = w.player('Leader');
    w.s.world.services.set('guilds', {
      guildOf: () => ({ id: 'g1', name: 'The Order', abbreviation: 'ORD' }),
      details: () => ({ leader: leader.serial, members: Array.from({ length: 20 }, (_, i) => i) }),
      memberOf: (serial: number) => ({
        id: 'g1',
        name: 'The Order',
        rank: serial === leader.serial ? 4 : 1,
        title: '',
      }),
      relation: () => undefined,
      warring: () => false,
      dismiss: () => undefined,
    } as never);
    w.menuOf(leader)
      .find((e) => e.cliloc === 1158024)!
      .run();
    w.press(leader, 40, 615, [
      { x: 59, y: 210, text: 'Hunt' },
      { x: 139, y: 240, text: '11' },
      { x: 324, y: 240, text: '20' },
      { x: 530, y: 240, text: '20' },
      { x: 59, y: 310, text: 'Bring bandages' },
      { x: 59, y: 360, text: 'Britain bank' },
    ]);
    // Read, by one who may change each.
    w.open(staff);
    w.press(staff, 355, 598); // EM Events
    w.press(staff, 50, 170); // the article
    w.open(staff);
    w.press(staff, 355, 598);
    w.press(staff, 735, 170); // changed
    w.open(governor);
    w.press(governor, 435, 598); // City
    w.press(governor, 50, 300); // the article
    w.open(leader);
    w.press(leader, 515, 598); // Guild
    w.press(leader, 50, 170); // the notice
    w.open(leader);
    w.press(leader, 515, 598);
    w.press(leader, 735, 170); // changed
  });

  test("an administrator's greeting, and its form", async (t) => {
    t.mock.timers.enable({ apis: ['Date'], now: DAY_FIXED });
    const w = await world();
    const admin = w.player('Admin', 2);
    assert.equal(
      typeof w.cryer().staff('greeting', {
        title: 'Welcome',
        body1: 'A feast tonight',
        days: 3,
        link: 'https://example.com/feast',
        linkText: 'The feast',
      }),
      'string',
    );
    w.menuOf(admin)
      .find((e) => e.cliloc === 1011405)!
      .run();
    w.press(admin, 40, 601, [], GREETING); // Edit Greeting
    w.press(admin, 40, 615, [{ x: 156, y: 440, text: '99' }], GREETING); // refused: kept as typed
  });

  test("the quests' writings: the guard's orders and the treasure hunter's book", async (t) => {
    t.mock.timers.enable({ apis: ['Date'], now: DAY_FIXED });
    const w = await world();
    const reader = w.player('Reader');
    const pack = w.being(reader).pack!;
    for (const kind of ['royal britannian guard orders', 'treasure hunting book']) {
      const thing = pack.add(kind, 1)!;
      assert.ok(thing, kind);
      w.s.scripts.use(reader, w.s.world.items.get(thing.serial)!);
    }
  });
});
