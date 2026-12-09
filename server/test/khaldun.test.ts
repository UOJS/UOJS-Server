import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Mobile } from '../src/world/mobile.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { DecorationList } from '../src/world/content.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { Khaldun } from '../scripts/game/features/khaldun/index.ts';
import { MORPHS, SOUNDS } from '../scripts/game/features/khaldun/_data.ts';
import { scene } from './support/scene.ts';

/**
 * Khaldun's moving parts (game/features/khaldun/index.ts) on Felucca at its
 * own size with no terrain: placed and taken away, the passage's wall and
 * floor that change as someone comes near, the sounds, the switch that
 * raises the stone and the lever that raises the great door, and the pit
 * on Trammel.
 */

const FEL = 0;
const TRAM = 1;

async function khaldun(
  open: number[] = [FEL, TRAM],
  decoration: DecorationList[] = [],
  era: EraKey = 'ej',
) {
  const s = scene();
  s.world.maps.delete(0);
  for (const map of [
    { id: FEL, name: 'Felucca', width: 7168, height: 4096 },
    { id: TRAM, name: 'Trammel', width: 7168, height: 4096, trammelRules: true },
  ].filter((one) => open.includes(one.id)))
    s.world.maps.set(map.id, { ...map, fileIndex: map.id, tiles: undefined });
  s.world.content = {
    ...s.world.content,
    decoration: { lists: decoration, books: {}, classes: {} },
  };
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  s.clock.advance(100);
  const service = s.world.services.get('khaldun') as unknown as Khaldun;
  const step = (m: Mobile, x: number, y: number, map = FEL): void => {
    s.world.relocate(m, { map, x, y, z: 0 });
    s.scripts.stepped(m);
  };
  /** The thing placed as a piece, by its piece's name. */
  const piece = (name: string): ItemRecord => {
    for (const item of s.world.items.all())
      if (s.scripts.thing(item).data['khaldun'] === name) return item;
    assert.fail(`no ${name}`);
  };
  const thing = (name: string) => s.scripts.thing(piece(name));
  /** Whether someone's client has been shown these words over someone (0xC1's arguments). */
  const shown = (m: Mobile, words: string): boolean =>
    s.packets(m, 0xc1).some((packet) => packet.includes(Buffer.from(words, 'utf16le')));
  return { s, service, step, piece, thing, shown };
}

describe("Khaldun's moving parts", () => {
  test('placed on Felucca, once, and taken away, in the earliest era too', async () => {
    const { s, service } = await khaldun([FEL, TRAM], [], 't2a');
    const pieces = MORPHS.length + SOUNDS.length + 4;
    assert.equal(service.generate(), pieces);
    assert.equal(service.generate(), 0, 'what stands is not placed again');
    assert.deepEqual(service.status(), {
      open: true,
      pieces,
      placed: pieces,
      stoneUp: false,
      doorUp: false,
    });
    assert.ok(s.world.items.at(FEL, 5403, 1359).length > 0, 'the lever');
    assert.equal(s.world.items.at(TRAM, 5403, 1359).length, 0, 'not on Trammel');
    assert.equal(service.remove(), pieces);
    assert.equal(s.world.items.at(FEL, 5403, 1359).length, 0);
    assert.equal(service.status().placed, 0);
  });

  test('nothing is placed where Felucca is not open', async () => {
    const { service } = await khaldun([TRAM]);
    assert.equal(service.generate(), 0);
    assert.equal(service.status().open, false);
  });

  test("the hidden passage's wall gives way and its floor appears while someone is near, and back when nobody is", async () => {
    const { s, service, step, thing } = await khaldun();
    service.generate();
    const wall = thing('morph 5459,1416,0,464,1');
    const floor = thing('morph 5459,1416,0,1,1341');
    const steps = thing('morph 5460,1422,0,1,1348');
    assert.deepEqual([wall.graphic, wall.hidden], [0x1d0, false], 'a wall, to be seen');
    assert.deepEqual([floor.graphic, floor.hidden], [0x1, true], 'no floor');

    const m = s.person(0x100, 'Delver', 5459, 1405);
    step(m, 5459, 1414);
    assert.equal(wall.graphic, 0x1d0, 'two tiles off: not yet');
    step(m, 5459, 1415);
    assert.deepEqual([wall.graphic, wall.hidden], [0x1, true], 'the wall gives way');
    assert.deepEqual([floor.graphic, floor.hidden], [0x53d, false], 'the floor appears');
    assert.equal(steps.graphic, 0x1, 'farther in, nothing yet');
    step(m, 5459, 1418);
    assert.equal(wall.graphic, 0x1, 'it stays given way while someone is within three tiles');
    step(m, 5459, 1420);
    assert.deepEqual([steps.graphic, steps.hidden], [0x544, false]);
    assert.equal(wall.graphic, 0x1d0, 'four tiles off, the wall is back');
    step(m, 5459, 1405);
    assert.deepEqual(
      [wall.graphic, wall.hidden],
      [0x1d0, false],
      'and is a wall again when nobody is',
    );
    assert.equal(floor.hidden, true);

    // Staff who are hidden are not seen by it.
    const gm = s.person(0x101, 'Seer', 5459, 1405);
    gm.accessLevel = 4;
    gm.hidden = true;
    step(gm, 5459, 1415);
    assert.equal(wall.graphic, 0x1d0, 'hidden staff go unseen');
  });

  test('a sound is heard on coming within reach of its spot, not while there', async () => {
    const { s, service, step } = await khaldun();
    service.generate();
    const m = s.person(0x100, 'Listener', 5483, 1430);
    step(m, 5483, 1432);
    const sounds = (): number =>
      s.packets(m, 0x54).filter((p) => p.readUInt16BE(2) === 0x14).length;
    assert.equal(sounds(), 0);
    step(m, 5483, 1436);
    assert.equal(sounds(), 1, 'three tiles off: heard');
    step(m, 5483, 1437);
    assert.equal(sounds(), 1, 'not again while within reach');
    step(m, 5483, 1430);
    step(m, 5483, 1436);
    assert.equal(sounds(), 2, 'again on coming back');
  });

  test('the hidden switch, seen up close, raises the stone over the lever, which comes down in its time', async () => {
    const { s, service, step, piece, thing, shown } = await khaldun();
    service.generate();
    const button = thing('hidden switch');
    assert.equal(button.hidden, true, 'not seen from afar');
    const m = s.person(0x100, 'Delver', 5459, 1418);
    step(m, 5459, 1423);
    assert.equal(button.hidden, true, 'three tiles off: still not seen');
    step(m, 5459, 1424);
    assert.equal(button.hidden, false, 'two tiles off: seen');

    const stone = thing('stone');
    s.scripts.use(m, piece('hidden switch'));
    assert.ok(shown(m, 'You hear a grinding noise echoing in the distance.'));
    assert.equal(stone.spot?.z, 1, 'it begins to rise at once');
    s.clock.advance(1600);
    assert.equal(stone.spot?.z, 2, 'a step every second and a half');
    s.clock.advance(14_000);
    assert.equal(stone.spot?.z, 10, 'up as far as it goes');
    assert.equal(service.status().stoneUp, true);
    s.scripts.use(m, piece('hidden switch'));
    assert.ok(shown(m, 'You flip the switch again, but nothing happens.'));
    s.clock.advance(70_000);
    assert.equal(stone.spot?.z, 10, 'it stays up for a minute and a half');
    s.clock.advance(5_000);
    assert.ok(stone.spot?.z < 10, 'then comes down');
    s.clock.advance(20_000);
    assert.equal(stone.spot?.z, 0, 'all the way');
    assert.equal(service.status().stoneUp, false);

    step(m, 5459, 1440);
    s.clock.advance(2_100);
    assert.equal(button.hidden, true, 'not seen again once nobody is near');
  });

  test('the lever, from two tiles, raises the great door for five minutes and springs back, though the stone hides it', async () => {
    const { s, service, step, piece, thing } = await khaldun();
    service.generate();
    // The stone before the lever stands between it and whoever would throw it: nothing there is in a clear line.
    s.world.sees = () => false;
    const m = s.person(0x100, 'Delver', 5403, 1365);
    step(m, 5403, 1365);
    s.scripts.use(m, piece('lever'));
    assert.equal(thing('lever').graphic, 0x1093, 'out of reach: nothing');
    assert.ok(s.clilocs(m).includes(1019045), "I can't reach that.");
    s.clock.advance(1000);
    step(m, 5403, 1361);
    s.scripts.use(m, piece('lever'));
    const lever = thing('lever');
    const door = thing('door');
    assert.equal(lever.graphic, 0x1095, 'thrown');
    s.clock.advance(31_000);
    assert.equal(door.spot?.z, 20, 'the great door is up');
    assert.equal(service.status().doorUp, true);
    s.clock.advance(260_000);
    assert.equal(lever.graphic, 0x1095);
    assert.equal(door.spot?.z, 20, 'up for five minutes');
    s.clock.advance(10_000);
    assert.equal(lever.graphic, 0x1093, 'the lever springs back as the door comes down');
    s.clock.advance(31_000);
    assert.equal(door.spot?.z, 0);
  });

  test("a shard's rule against using things holds for the lever too, though it is used with no clear line to it", async () => {
    const { s, service, step, piece, thing } = await khaldun();
    service.generate();
    s.world.sees = () => false;
    s.world.forbidden = (what) => (what === 'use' ? 'Not here.' : undefined);
    const m = s.person(0x100, 'Delver', 5403, 1361);
    step(m, 5403, 1361);
    s.scripts.use(m, piece('lever'));
    assert.equal(thing('lever').graphic, 0x1093, 'not thrown');
    assert.equal(thing('door').spot?.z, 0);
  });
});

describe("Khaldun's pit", () => {
  test('used from three tiles it lets one down to the level below on its own map, the dead too', async () => {
    const { s } = await khaldun(
      [FEL, TRAM],
      [
        {
          file: 'Trammel/khaldun.cfg',
          maps: [TRAM],
          type: 'KhaldunPitTeleporter',
          graphic: 0x53b,
          spots: [[5478, 1347, 0]],
        },
      ],
    );
    (s.world.services.get('decoration') as unknown as { generate(): unknown }).generate();
    const record = s.world.items.at(TRAM, 5478, 1347)[0]!;
    const pit = s.scripts.thing(record);
    assert.equal(pit.kind, 'khaldun pit', 'placed with the decoration');
    assert.equal(pit.label, 1016511);
    assert.equal(record.hue, 1);
    const m = s.person(0x100, 'Faller', 5478, 1351);
    s.world.relocate(m, { map: TRAM, x: 5478, y: 1351, z: 0 });
    s.scripts.use(m, record);
    assert.deepEqual([m.map, m.x, m.y], [TRAM, 5478, 1351], 'four tiles off: out of reach');
    assert.ok(s.clilocs(m).includes(1019045), "I can't reach that.");
    s.world.relocate(m, { map: TRAM, x: 5478, y: 1350, z: 0 });
    m.dead = true;
    s.scripts.use(m, record);
    assert.deepEqual([m.map, m.x, m.y, m.z], [TRAM, 5451, 1374, 0]);
  });
});
