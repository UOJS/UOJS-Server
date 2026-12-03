import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Thing } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { TileMatrix } from '../src/world/tile-matrix.ts';
import { BOSSES, LOCKERS, type Step } from '../scripts/game/features/exploring-the-deep/_data.ts';
import type { ExploringTheDeep } from '../scripts/game/features/exploring-the-deep/index.ts';
import { bestiary } from './support/game.ts';
import { scene, withLuck, type Scene } from './support/scene.ts';
import { GRASS, SIZE, WATER, testTerrain } from './support/terrain.ts';

/**
 * Exploring the Deep (High Seas, Publish 83): Hepler Paulson's chain, its
 * places' rules, the salvage hook, the Sorcerer's plates, the wreck's
 * lockers, barrels, winch and hatch, the Shadowlord's artifacts, and nothing
 * of it before High Seas. On the game's maps at their own size, without
 * terrain (but for the hook's sea).
 */

const TRAMMEL = 1,
  ILSHENAR = 2,
  MALAS = 3;
const LAYERS = { helm: 6, neck: 10, outerTorso: 22, shoes: 3 } as const;

/** Water at -5 over the test's corner of Trammel, but for a strip of grass at its west edge. */
function sea(): TileMatrix {
  const blocks = SIZE >> 3;
  const land = Buffer.alloc(blocks * blocks * 196);
  for (let x = 0; x < SIZE; x++)
    for (let y = 0; y < SIZE; y++) {
      const cell = ((x >> 3) * blocks + (y >> 3)) * 196 + 4 + ((y & 7) * 8 + (x & 7)) * 3;
      land.writeUInt16LE(x <= 6 ? GRASS : WATER, cell);
      land.writeInt8(x <= 6 ? 0 : -5, cell + 2);
    }
  const staticIndex = Buffer.alloc(blocks * blocks * 12);
  for (let block = 0; block < blocks * blocks; block++) staticIndex.writeInt32LE(-1, block * 12);
  return new TileMatrix(SIZE, land, staticIndex, Buffer.alloc(0));
}

const CREATURES = new Set([
  ...BOSSES.map((boss) => boss.kind),
  'themasterinstructor',
  'shadowlord',
  'diabolicalseaweed',
  'paralithode',
  'darkwisp',
  'efreet',
  'brigand',
  'seaserpent',
  'deepseaserpent',
  'waterelemental',
  'kraken',
  'seasnake',
  'shiprat',
  'shipbat',
  'rockmite',
  'horse',
]);

// What Exploring the Deep keeps (a quest thing's life, a locker's restart, the plates' return) is by
// the real clock, so that it holds over a restart: here the real clock moves with the game's.
const realNow = Date.now;
let ahead = 0;
Date.now = () => realNow() + ahead;

async function world(era: EraKey = 'hs', withSea = false, s: Scene = scene()) {
  const advance = s.clock.advance.bind(s.clock);
  s.clock.advance = (ms: number) => {
    ahead += ms;
    advance(ms);
  };
  for (const map of [
    { id: 0, name: 'Felucca', width: 7168, height: 4096 },
    { id: TRAMMEL, name: 'Trammel', width: 7168, height: 4096 },
    { id: ILSHENAR, name: 'Ilshenar', width: 2304, height: 1600 },
    { id: MALAS, name: 'Malas', width: 2560, height: 2048, since: 'aos' as const },
  ])
    s.world.maps.set(map.id, { ...map, fileIndex: map.id, tiles: undefined });
  if (withSea) {
    s.world.tileData = testTerrain().data;
    s.world.map(TRAMMEL).tiles = sea();
  }
  for (const kind of await bestiary()) if (CREATURES.has(kind.key)) s.scripts.builtin(kind);
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  s.clock.advance(100);
  const engine = s.scripts.engine;
  const being = (m: Mobile): Being => s.scripts.being(m);
  const etd = (): ExploringTheDeep =>
    s.world.services.get('exploring-the-deep') as unknown as ExploringTheDeep;
  const person = (serial: number, spot: { map: number; x: number; y: number; z?: number }) => {
    const m = s.person(serial, `P${serial}`, 10, 10);
    s.world.relocate(m, { z: 0, ...spot });
    s.scripts.being(m).save('young', undefined);
    return m;
  };
  const step = (m: Mobile, spot: { map: number; x: number; y: number; z?: number }): void => {
    s.world.relocate(m, { z: 0, ...spot });
    s.scripts.stepped(m);
  };
  const mobileOf = (who: Being): Mobile => s.world.mobiles.get(who.serial)!;
  const pack = (m: Mobile): Thing[] => being(m).pack?.contents() ?? [];
  const has = (m: Mobile, kind: string): Thing | undefined =>
    pack(m).find((one) => one.kind === kind);
  const give = (m: Mobile, kind: string): Thing => {
    const made = being(m).give(kind, 1);
    assert.ok(made, kind);
    return made;
  };
  const giveTo = (m: Mobile, to: Being, thing: Thing): boolean =>
    (
      s.scripts as unknown as {
        systems: { given(giver: Mobile, receiver: Mobile, item: unknown): boolean };
      }
    ).systems.given(m, mobileOf(to), s.world.items.get(thing.serial));
  const use = (m: Mobile, thing: Thing): void =>
    void s.scripts.use(m, s.world.items.get(thing.serial)!);
  const talk = (m: Mobile, npc: Being): void => void s.scripts.usedCreature(m, mobileOf(npc));
  const pickThing = (m: Mobile, thing: Thing): void => s.pick(m, s.world.items.get(thing.serial)!);
  const things = (kind: string): Thing[] =>
    [...s.world.items.all()]
      .map((record) => s.scripts.thing(record))
      .filter((one) => one.kind === kind);
  const creatures = (kind: string) =>
    engine.creatures().filter((one) => one.kind === kind && !one.dead);
  const npc = (kind: string, map: number, x: number, y: number): Being => {
    const made = engine.makeCreature(kind, { map, x, y, z: 0 }, 0);
    assert.ok(made, kind);
    return made;
  };
  const setStep = (m: Mobile, to: Step): void => etd().setStep(being(m), to);
  const stepNow = (m: Mobile): Step => etd().stepOf(being(m));
  const wearSuit = (m: Mobile): void => {
    for (const [kind, layer] of [
      ['nictitating lens', LAYERS.helm],
      ['canvass robe', LAYERS.outerTorso],
      ['aqua pendant', LAYERS.neck],
      ['boots of ballast', LAYERS.shoes],
    ] as const)
      assert.ok(being(m).putOn(give(m, kind), layer), kind);
  };
  return {
    s,
    engine,
    being,
    etd,
    person,
    step,
    pack,
    has,
    give,
    giveTo,
    use,
    talk,
    pickThing,
    things,
    creatures,
    npc,
    setStep,
    stepNow,
    wearSuit,
    mobileOf,
  };
}

describe('Exploring the Deep: fixes of the 3 December audit', () => {
  test('a quest thing runs out worn, deep in the bank, or on the ground', async () => {
    const w = await world();
    const m = w.person(1, { map: TRAMMEL, x: 2630, y: 2093 });
    const soon = (thing: Thing): void => void thing.set('expires', Date.now() / 1000 + 5);
    const worn = w.give(m, 'willem hartes hat');
    assert.ok(w.being(m).putOn(worn, LAYERS.helm), 'worn');
    const banked = w.give(m, 'strongbox key');
    const ground = w.give(m, 'ice wyrm scale');
    const bag = w.being(m).bankBox.add('bag', 1)!;
    assert.ok(banked.putIn(bag), 'in a bag in the bank');
    assert.ok(ground.place({ map: TRAMMEL, x: 2632, y: 2093, z: 0 }), 'on the ground');
    for (const thing of [worn, banked, ground]) soon(thing);
    w.s.clock.advance(20_000);
    assert.equal(banked.exists, false, 'gone from the bank');
    assert.equal(ground.exists, false, 'gone from the ground');
    assert.equal(worn.exists, false, 'gone from the head');
    assert.ok(w.s.clilocs(m).includes(1072515), 'its holder told');
  });

  test('a locker whose key ran out before it was used stands in barrels again, so its part can be had', async () => {
    const w = await world();
    w.etd().generate();
    const locker = w.things('storage locker').find((one) => one.data['part'] === LOCKERS[0]!.part)!;
    const barrelsOf = (): Thing[] =>
      w.things('wooden barrel').filter((one) => one.data['locker'] === locker.serial);
    const keyed = barrelsOf().find((one) => one.data['key'] === LOCKERS[0]!.part)!;
    const spot = keyed.spot!;
    const m = w.person(1, { map: TRAMMEL, x: spot.x + 1, y: spot.y });
    withLuck(0.99, () => w.etd().destroyed(keyed, w.being(m)));
    const [key] = w.things('locker key');
    assert.ok(key, 'the key falls');
    w.s.clock.advance(31_000);
    assert.ok(barrelsOf().length > 0, 'nothing changes while the key is still to be had');
    key.set('expires', Date.now() / 1000 + 5);
    w.s.clock.advance(41_000);
    assert.equal(key.exists, false, 'the key has run out');
    assert.equal(barrelsOf().length, 0, 'the locker begins again');
    w.s.clock.advance(10 * 60_000 + 31_000);
    assert.equal(barrelsOf().length, 80, 'stood about with barrels, one of them with a key');
    assert.equal(barrelsOf().filter((one) => one.data['key'] === LOCKERS[0]!.part).length, 1);
  });
});
