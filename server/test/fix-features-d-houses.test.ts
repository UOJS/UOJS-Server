import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Thing } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import { HouseSystem } from '../src/world/houses.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { MultiData } from '../src/world/multis.ts';
import { bestiary } from './support/game.ts';
import { scene } from './support/scene.ts';
import { buildMultiFiles, testTerrain } from './support/terrain.ts';

/**
 * The 3 December audit's fixes in a house: the pet tiger cub statuette is
 * the owner's to claim, and a veteran's reward windows as the game draws
 * them (the decorative shield's own look window, the choice window's Close
 * reminding of rewards still to choose).
 */

const DAY = 86_400_000;
const CUB = (await bestiary()).filter((kind) => kind.key === 'tigercub');

/** A stone-and-plaster house centred at 40, 40, owned by Pat; each character on an account of its own, of an age the test sets. */
async function housed(era: EraKey) {
  const s = scene();
  const terrain = testTerrain();
  s.world.tileData = terrain.data;
  s.world.map(0).tiles = terrain.tiles;
  const { index, data } = buildMultiFiles();
  s.world.multis = MultiData.parse(index, data);
  for (const kind of CUB) s.scripts.builtin(kind);
  s.world.setEra(era, { by: 'a test', backup: null });
  const ages = new Map<string, number>();
  s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
  s.scripts.attach({
    server: {
      save: async () => undefined,
      saveStats: { lastMs: 0, maxMs: 0, rows: 0 },
      cities: [],
      accountOf: (serial) => `account${serial}`,
      accountCreated: (name) => (ages.has(name) ? Date.now() - ages.get(name)! * DAY : undefined),
    },
  });
  await s.scripts.load(null);
  assert.deepEqual(
    s.scripts.errors.filter((e) => /valley|veteran|statuette|houses|addons/i.test(e.where)),
    [],
  );
  const being = (m: Mobile): Being => s.scripts.being(m);
  const pat = s.person(1, 'Pat', 40, 46);
  ages.set('account1', 2000);
  const deed = being(pat).give('stone-and-plaster house deed', 1)!;
  s.scripts.use(pat, s.world.items.get(deed.serial)!);
  s.pick(pat, { x: 40, y: 44 });
  assert.ok([...s.world.houses.values()][0], 'the house stands');
  const floor = (x: number, y: number): number =>
    s.scripts.engine.standableZ({ map: 0, x, y }) ?? 0;
  s.world.relocate(pat, { x: 40, y: 40, z: floor(40, 40) });
  const aged = (mobile: Mobile, days: number): void =>
    void ages.set(`account${mobile.serial}`, days);
  const enter = (mobile: Mobile): void =>
    s.world.events.emit('player.enter', { serial: mobile.serial, name: mobile.name });
  const layout = (mobile: Mobile): string => {
    const packet = s.packets(mobile, 0xb0).at(-1);
    return packet ? packet.subarray(21, 21 + packet.readUInt16BE(19)).toString('latin1') : '';
  };
  const press = (mobile: Mobile, button: number): void => {
    const [serial, open] = [...mobile.gumps.entries()].at(-1)!;
    s.answer(mobile, serial, open.typeId, button);
  };
  return { s, being, pat, floor, aged, enter, layout, press };
}

describe('the pet tiger cub statuette in a house', () => {
  test("a guest is told it is the owner's; the owner has the bonded cub", async () => {
    const { s, being, pat, floor } = await housed('tol');
    const statuette = being(pat).give('pet tiger cub statuette')!;
    statuette.place({ map: 0, x: 41, y: 40, z: floor(41, 40) });
    statuette.set('lockedDown', 1);
    const kim = s.person(2, 'Kim', 40, 41);
    s.world.relocate(kim, { x: 40, y: 41, z: floor(40, 41) });
    const cubs = (): number =>
      s.scripts.engine.creatures().filter((one) => one.kind === 'tigercub').length;
    const valley = s.world.services.get('valley-of-one') as unknown as {
      useCubStatuette(statuette: Thing, by: Being): void;
    };
    valley.useCubStatuette(statuette, being(kim));
    assert.equal(s.clilocs(kim).at(-1), 502691, 'You must be the owner to use this.');
    assert.equal(cubs(), 0);
    assert.equal(statuette.data['cubGiven'], undefined, 'still the owner’s to claim');
    valley.useCubStatuette(statuette, being(pat));
    assert.notEqual(s.clilocs(pat).at(-1), 502691, 'the owner may');
    assert.equal(cubs(), 1);
    assert.equal(statuette.data['cubGiven'], true);
  });
});

describe("a veteran's reward windows", () => {
  test("the decorative shield's looks: its own window, 500 wide at 150, 50, its page turn at 455", async () => {
    const { s, being, pat, layout } = await housed('aos');
    const deed = being(pat).give('decorative shield deed', 1)!;
    s.scripts.use(pat, s.world.items.get(deed.serial)!);
    const packet = s.packets(pat, 0xb0).at(-1)!;
    assert.deepEqual([packet.readUInt32BE(11), packet.readUInt32BE(15)], [150, 50]);
    const text = layout(pat);
    assert.match(text, /\{ resizepic 25 0 2600 500 230 \}/);
    assert.match(text, /\{ button 455 198 2224 2224 0 2 0 \}/);
    assert.match(text, /\{ button 70 198 2223 2223 0 1 0 \}/);
    assert.match(text, /\{ tilepic 40 70 /, 'the first look at 40');
    assert.match(text, /\{ button 60 50 2117 2118 1 0 /, 'its button at 60');
  });

  test('the choice window: its words on a background, and Close reminds of the rewards still to choose', async () => {
    const { s, pat, aged, enter, layout, press } = await housed('aos');
    const kim = s.person(2, 'Kim', 30, 30);
    aged(kim, 45);
    enter(kim);
    assert.ok(layout(kim).includes('1006046'), 'You have reward items available.');
    press(kim, 1); // Ok
    const choice = layout(kim);
    assert.match(choice, /\{ htmlgump 60 35 500 70 \d+ 1 1 \}/, 'a background and a scrollbar');
    const close = /\{ button 530 415 4017 4019 1 0 (\d+) \}/.exec(choice);
    assert.ok(close, 'the Close button');
    press(kim, Number(close[1]));
    assert.ok(layout(kim).includes('1006046'), 'the notice again');
    void pat;
  });
});
