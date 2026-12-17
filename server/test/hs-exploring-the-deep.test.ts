import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Thing } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { TileMatrix } from '../src/world/tile-matrix.ts';
import {
  BOSSES,
  HATCH,
  LOCKERS,
  REAGENTS,
  STEPS,
  TITLE,
  WINCH_PARTS,
  type Step,
} from '../scripts/game/features/exploring-the-deep/_data.ts';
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

describe('Exploring the Deep: the era', () => {
  test('nothing of it before High Seas', async () => {
    const { s } = await world('sa');
    assert.equal(s.world.services.get('exploring-the-deep'), undefined);
  });

  test('placed and taken away by staff; its status and a character described', async () => {
    const w = await world();
    assert.ok(w.etd().generate() > 0);
    assert.equal(w.etd().generate(), 0, 'once');
    assert.equal(w.things('storage locker').length, 4);
    assert.equal(w.things('wooden barrel').length, 4 * 80);
    assert.equal(w.things('cargo hatch').length, 96);
    assert.equal(w.things('sorcerers plate').length, 5);
    const status = w.etd().status();
    assert.equal(status['placed'], true);
    assert.equal(status['people'], 7);
    const m = w.person(1, { map: TRAMMEL, x: 2040, y: 2842 });
    w.setStep(m, 'sorcerers');
    assert.deepEqual(w.etd().describe(w.being(m).saved), {
      step: 'sorcerers',
      stepNumber: 5,
      of: 7,
      title: false,
    });
    assert.deepEqual(w.etd().status()['playersBySteps'], { sorcerers: 1 });
    assert.match(String(w.etd().staff('remove')), /Took away/);
    assert.equal(w.things('storage locker').length, 0);
    assert.equal(w.things('wooden barrel').length, 0);
    assert.deepEqual(w.etd().staff('nonsense'), {
      error: 'Say the action: place, remove or reset.',
    });
  });
});

describe('Exploring the Deep: the chain', () => {
  test('Hepler asks for the remains, and takes them only on his step', async () => {
    const w = await world();
    const m = w.person(1, { map: TRAMMEL, x: 2040, y: 2842 });
    const hepler = w.npc('heplerpaulson', TRAMMEL, 2039, 2842);
    const remains = w.give(m, 'broken shipwreck remains');
    assert.equal(remains.data['questItem'], true);
    assert.equal(remains.data['blessed'], true);
    assert.equal(w.giveTo(m, hepler, remains), false, 'not before he asks');
    assert.ok(w.s.clilocs(m).includes(1154325));
    w.talk(m, hepler);
    assert.equal(w.stepNow(m), 'hepler');
    assert.ok(m.gumps.size > 0, 'his words');
    assert.equal(w.giveTo(m, hepler, remains), true);
    assert.equal(w.stepNow(m), 'heplerDone');
    assert.ok(w.s.events.some((e) => e.type === 'exploring-the-deep.step'));
  });

  test("Cousteau's door opens to those Hepler sent; her three things looked at, on to her", async () => {
    const w = await world();
    w.etd().generate();
    const m = w.person(1, { map: TRAMMEL, x: 1651, y: 1552 });
    const [door] = w.things('cousteaus house door');
    assert.ok(door);
    // (Doors swing by the houses' machinery, which a test's world has not: what is said tells.)
    w.use(m, door);
    assert.ok(w.s.clilocs(m).includes(502503), 'locked to a stranger');
    assert.equal(w.s.clilocs(m).includes(1154223), false);
    w.setStep(m, 'heplerDone');
    w.use(m, door);
    assert.ok(w.s.clilocs(m).includes(1154223), 'they let themselves in');
    w.step(m, { map: TRAMMEL, x: 1652, y: 1548 });
    const clues = w.things('cousteaus belongings');
    assert.equal(clues.length, 3);
    const look = (clue: Thing): void => {
      w.step(m, { map: TRAMMEL, x: clue.spot!.x, y: clue.spot!.y + 1 });
      w.use(m, clue);
    };
    for (const clue of clues.slice(0, 2)) look(clue);
    assert.equal(w.stepNow(m), 'heplerDone');
    look(clues[2]!);
    assert.equal(w.stepNow(m), 'house');
  });

  test('the ice wyrm comes to one of its step, and its scale to each who fought it on that step', async () => {
    const w = await world();
    const m = w.person(1, { map: TRAMMEL, x: 5790, y: 240 });
    const other = w.person(2, { map: TRAMMEL, x: 5790, y: 241 });
    w.step(m, { map: TRAMMEL, x: 5805, y: 240 });
    assert.equal(w.creatures('icewyrm').length, 0, 'not to one of another step');
    w.step(m, { map: TRAMMEL, x: 5790, y: 240 });
    w.setStep(m, 'cousteau');
    w.setStep(other, 'components');
    withLuck(0.5, () => w.step(m, { map: TRAMMEL, x: 5805, y: 240 }));
    const [wyrm] = w.creatures('icewyrm');
    assert.ok(wyrm, 'the ice wyrm');
    w.step(m, { map: TRAMMEL, x: 5790, y: 240 });
    w.step(m, { map: TRAMMEL, x: 5806, y: 241 });
    assert.equal(w.creatures('icewyrm').length, 1, 'one at a time');
    wyrm.damage(10, w.being(other));
    w.s.combat.kill(w.s.world.mobiles.get(wyrm.serial)!, m);
    w.s.clock.advance(200);
    assert.ok(w.has(m, 'ice wyrm scale'), 'its scale');
    assert.equal(w.has(other, 'ice wyrm scale'), undefined, 'not to one of another step');
    const cousteau = w.npc('cousteauperron', TRAMMEL, 5212, 2314);
    assert.equal(w.giveTo(m, cousteau, w.has(m, 'ice wyrm scale')!), true);
    assert.equal(w.stepNow(m), 'sorcerers');
  });

  test("the Sorcer's plates: the right reagents call Anshu, whose key opens the chest of the plans", async () => {
    const w = await world();
    w.etd().generate();
    const m = w.person(1, { map: ILSHENAR, x: 102, y: 45 });
    const sources = w.things('pure reagent source');
    assert.equal(sources.length, 5);
    const to = (thing: Thing): void =>
      w.step(m, { map: ILSHENAR, x: thing.spot!.x + 1, y: thing.spot!.y });
    to(sources[0]!);
    w.use(m, sources[0]!);
    assert.ok(w.s.clilocs(m).includes(1154325), 'not before the step');
    w.setStep(m, 'sorcerers');
    for (const source of sources) {
      to(source);
      w.use(m, source);
    }
    for (const reagent of REAGENTS) assert.ok(w.has(m, reagent.kind), reagent.kind);
    to(sources[0]!);
    w.use(m, sources[0]!);
    assert.ok(w.s.clilocs(m).includes(1154331), 'one at a time');
    w.step(m, { map: ILSHENAR, x: 102, y: 45 });
    const plates = w.things('sorcerers plate');
    // The wrong reagent does nothing.
    const first = plates.find((p) => p.data['reagent'] === REAGENTS[0]!.kind)!;
    w.use(m, first);
    w.pickThing(m, w.has(m, REAGENTS[1]!.kind)!);
    assert.ok(w.s.clilocs(m).includes(500309));
    for (const plate of plates) {
      w.use(m, plate);
      w.pickThing(m, w.has(m, String(plate.data['reagent']))!);
    }
    const [anshu] = w.creatures('themasterinstructor');
    assert.ok(anshu, 'Anshu comes');
    assert.equal(w.things('sorcerers plate').length, 0, 'the plates are taken up');
    w.s.combat.kill(w.s.world.mobiles.get(anshu.serial)!, m);
    w.s.clock.advance(200);
    const key = w.has(m, 'strongbox key');
    assert.ok(key, 'his key');
    const [chest] = w.things('sorcerers chest');
    w.step(m, { map: ILSHENAR, x: chest!.spot!.x + 1, y: chest!.spot!.y });
    w.use(m, key);
    w.pickThing(m, chest!);
    assert.ok(w.has(m, 'salvager suit plans'), 'the plans');
    w.s.clock.advance(10 * 60_000 + 30_000);
    assert.equal(w.things('sorcerers plate').length, 5, 'laid again');
    const cousteau = w.npc('cousteauperron', TRAMMEL, 5212, 2314);
    assert.equal(w.giveTo(m, cousteau, w.has(m, 'salvager suit plans')!), true);
    assert.equal(w.stepNow(m), 'components');
    assert.ok(w.has(m, 'cousteaus note'), "Cousteau's note");
  });

  test('the four craftsmen make the suit; Hepler, seeing it, gives the map', async () => {
    const w = await world();
    const m = w.person(1, { map: TRAMMEL, x: 2630, y: 2093 });
    w.setStep(m, 'components');
    const pairs = [
      ['josefskimmons', 'orcish schematics', 'nictitating lens'],
      ['madelineharte', 'willem hartes hat', 'canvass robe'],
      ['gipsygemologist', 'aqua gem', 'aqua pendant'],
      ['champhuthwait', 'mercutios cutlass', 'boots of ballast'],
    ] as const;
    for (const [kind, wants, makes] of pairs) {
      const who = w.npc(kind, TRAMMEL, 2631, 2093);
      assert.equal(
        w.giveTo(m, who, w.give(m, 'aqua gem' === wants ? 'ice wyrm scale' : 'aqua gem')),
        false,
      );
      assert.equal(w.giveTo(m, who, w.give(m, wants)), true, kind);
      assert.ok(w.has(m, makes), makes);
    }
    const hepler = w.npc('heplerpaulson', TRAMMEL, 2631, 2093);
    w.talk(m, hepler);
    assert.equal(w.stepNow(m), 'componentsDone');
    assert.ok(w.has(m, 'map to an unknown shipwreck'));
  });

  test('a gargoyle is made the gargish lens', async () => {
    const w = await world();
    const m = w.person(1, { map: TRAMMEL, x: 2630, y: 2093 });
    w.being(m).setRace('gargoyle');
    w.setStep(m, 'components');
    const josef = w.npc('josefskimmons', TRAMMEL, 2631, 2093);
    assert.equal(w.giveTo(m, josef, w.give(m, 'orcish schematics')), true);
    assert.ok(w.has(m, 'gargish nictitating lens'));
  });

  test('after a restart: plates gone with no Anshu about are laid again, and a time kept by the game clock begins afresh', async () => {
    const w = await world();
    w.etd().generate();
    // Anshu and the moment the plates were to come back are lost with the shard: none stand, and nothing waits.
    for (const plate of w.things('sorcerers plate')) plate.remove();
    w.s.clock.advance(31_000);
    assert.equal(w.things('sorcerers plate').length, 5, 'laid again');
    // A quest thing whose time was written by the game's own clock is given its while again, not left for ever.
    const m = w.person(1, { map: TRAMMEL, x: 2630, y: 2093 });
    const key = w.give(m, 'locker key');
    key.set('expires', 5);
    w.s.clock.advance(10_500);
    assert.ok(w.has(m, 'locker key'), 'not gone at once');
    assert.ok(Number(key.data['expires']) > 1_000_000_000, 'by the real clock now');
    w.s.clock.advance(311_000);
    assert.equal(w.has(m, 'locker key'), undefined, 'gone when its while is up');
  });

  test('quest things last only so long', async () => {
    const w = await world();
    const m = w.person(1, { map: TRAMMEL, x: 2630, y: 2093 });
    const key = w.give(m, 'locker key');
    assert.ok(
      w
        .etd()
        .tooltip(key)
        .some((line) => line.cliloc === 1072517),
    );
    w.s.clock.advance(301_000);
    w.s.clock.advance(10_500);
    assert.equal(w.has(m, 'locker key'), undefined);
    assert.ok(w.s.clilocs(m).includes(1072515));
  });
});

describe('Exploring the Deep: the lake and the wreck', () => {
  test('under the lake go only the suited of the last step, on foot', async () => {
    const w = await world();
    const m = w.person(1, { map: MALAS, x: 1700, y: 1560 });
    const into = { map: MALAS, x: 1700, y: 1567, z: 0 };
    assert.ok(w.engine.forbidden('step', w.being(m), into), 'a stranger');
    // As a step asks it: the spot without its map, which is the walker's.
    assert.ok(
      w.engine.forbidden('step', w.being(m), { x: 1700, y: 1567, z: 0 }),
      'a stranger, the map not said',
    );
    w.setStep(m, 'componentsDone');
    assert.ok(w.engine.forbidden('step', w.being(m), into), 'without the suit');
    w.wearSuit(m);
    assert.equal(w.engine.forbidden('step', w.being(m), into), undefined, 'suited');
    const horse = w.npc('horse', MALAS, 1701, 1560);
    w.s.pets().adopt(horse as never, w.being(m));
    assert.ok(w.engine.forbidden('step', w.being(m), into), 'with a pet');
    // No magic in the lake, the wreck, or Cousteau's house.
    assert.ok(w.etd().travelForbidden('recallTo', into));
    assert.ok(w.etd().travelForbidden('recallFrom', { map: TRAMMEL, x: 6300, y: 1700 }));
    assert.ok(w.etd().travelForbidden('gateTo', { map: TRAMMEL, x: 1650, y: 1546 }));
    assert.equal(
      w.etd().travelForbidden('recallTo', { map: TRAMMEL, x: 1000, y: 1000 }),
      undefined,
    );
  });

  test('the whirlpool takes the suited to the wreck, and the first time gives the title', async () => {
    const w = await world();
    w.etd().generate();
    const m = w.person(1, { map: MALAS, x: 1700, y: 1637, z: -115 });
    const [pool] = w.things('gravewater whirlpool');
    w.use(m, pool!);
    assert.equal(m.map, MALAS, 'not without the suit');
    assert.ok(w.s.clilocs(m).includes(1154413));
    w.setStep(m, 'componentsDone');
    w.wearSuit(m);
    w.use(m, pool!);
    assert.deepEqual([m.map, m.x, m.y], [TRAMMEL, 6274, 1787]);
    w.s.clock.advance(1_200);
    assert.ok((w.being(m).saved['rewardTitles'] as number[]).includes(TITLE));
    assert.ok(w.s.clilocs(m).includes(1155605));
    assert.equal(w.etd().describe(w.being(m).saved).title, true);
  });

  test("a locker's key is in one of its barrels; the locker gives its part, and stands in barrels again ten minutes after", async () => {
    const w = await world();
    w.etd().generate();
    const locker = w.things('storage locker').find((one) => one.data['part'] === LOCKERS[0]!.part)!;
    const barrels = w.things('wooden barrel').filter((one) => one.data['locker'] === locker.serial);
    assert.equal(barrels.length, 80);
    assert.equal(barrels.filter((one) => one.data['metal'] === true).length, 7);
    const keyed = barrels.find((one) => one.data['key'] === LOCKERS[0]!.part)!;
    assert.ok(keyed, 'one hides the key');
    const spot = keyed.spot!;
    const m = w.person(1, { map: TRAMMEL, x: spot.x + 1, y: spot.y });
    // Double-clicked, it is set upon, swing after swing, as a creature is.
    w.use(m, keyed);
    withLuck(0.5, () => {
      for (let i = 0; i < 400 && keyed.exists; i++) w.s.clock.advance(250);
    });
    assert.equal(keyed.exists, false, 'broken');
    const [key] = w.things('locker key');
    assert.ok(key, 'the key falls');
    w.being(m).pack!.contents();
    assert.ok(key.putIn(w.being(m).pack!));
    // A metal barrel: broken, iron in its place.
    const metal = barrels.find((one) => one.data['metal'] === true)!;
    const near = metal.spot!;
    w.step(m, { map: TRAMMEL, x: near.x, y: near.y + 1 });
    w.use(m, metal);
    withLuck(0.5, () => {
      for (let i = 0; i < 400 && metal.exists; i++) w.s.clock.advance(250);
    });
    assert.equal(w.things('metal barrel').length, 1);
    w.step(m, { map: TRAMMEL, x: locker.spot!.x + 1, y: locker.spot!.y });
    w.use(m, key);
    w.pickThing(m, locker);
    assert.ok(w.has(m, LOCKERS[0]!.part), 'its part');
    assert.equal(
      w.things('wooden barrel').filter((one) => one.data['locker'] === locker.serial).length,
      0,
    );
    w.s.clock.advance(10 * 60_000 + 31_000);
    assert.equal(
      w.things('wooden barrel').filter((one) => one.data['locker'] === locker.serial).length,
      80,
    );
  });

  test('a barrel may burst on those near: once each, between its least and its most', async () => {
    const w = await world();
    w.etd().generate();
    const barrel = w
      .things('wooden barrel')
      .find((one) => one.data['metal'] !== true && !one.data['key'])!;
    const spot = barrel.spot!;
    const m = w.person(1, { map: TRAMMEL, x: spot.x + 1, y: spot.y });
    const damageable = w.s.world.services.get('damageable') as unknown as {
      strike(thing: Thing, by: Being, amount: number): number;
      hitsOf(thing: Thing): { hits: number } | undefined;
    };
    const before = m.hits;
    // Struck to nothing: random(3) = 0 a burst; range 2 (0.0); least max(1, 30 + 0 - 20) = 10; most 10 + 0.
    withLuck(0, () => damageable.strike(barrel, w.being(m), damageable.hitsOf(barrel)!.hits));
    assert.equal(barrel.exists, false);
    assert.equal(before - m.hits, 10);
    assert.ok(w.s.clilocs(m).includes(1154447));
  });

  test("the winch's four parts and its lever lower the hatch and raise the Shadowlord; the hatch drops one into the hold", async () => {
    const w = await world();
    w.etd().generate();
    const m = w.person(1, { map: TRAMMEL, x: 6310, y: 1706 });
    const [winch] = w.things('winch assembly');
    const [lever] = w.things('winch lever');
    w.use(m, lever!);
    assert.equal(w.creatures('shadowlord').length, 0, 'nothing without the parts');
    for (const part of WINCH_PARTS) {
      const made = w.give(m, part);
      assert.equal(w.etd().receive(winch!, made, w.being(m)), true, part);
    }
    assert.equal(w.etd().receive(winch!, w.give(m, 'fly wheel'), w.being(m)), false, 'one of each');
    withLuck(0.5, () => w.use(m, lever!));
    assert.equal(w.creatures('shadowlord').length, 1);
    w.s.clock.advance(3_200);
    const tiles = w.things('cargo hatch');
    assert.ok(
      tiles.every((tile) => tile.spot!.z === HATCH.open),
      'the hatch is down',
    );
    const tile = tiles[0]!;
    w.step(m, { map: TRAMMEL, x: tile.spot!.x, y: tile.spot!.y, z: HATCH.open });
    w.etd().stepOn(tile, w.being(m));
    assert.deepEqual([m.x, m.y], [HATCH.fallsTo.x, HATCH.fallsTo.y]);
    assert.deepEqual(w.etd().status()['winchParts'], []);
    w.s.clock.advance(30 * 60_000);
    assert.ok(
      w.things('cargo hatch').every((one) => one.spot!.z === HATCH.z),
      'shut again',
    );
  });

  test('through a restart the Shadowlord fights on and goes when he was to, and the hatch shuts when it was to', async () => {
    const w = await world();
    w.etd().generate();
    const m = w.person(1, { map: TRAMMEL, x: 6310, y: 1706 });
    const [winch] = w.things('winch assembly');
    const [lever] = w.things('winch lever');
    for (const part of WINCH_PARTS) w.etd().receive(winch!, w.give(m, part), w.being(m));
    withLuck(0.5, () => w.use(m, lever!));
    const [lord] = w.creatures('shadowlord');
    assert.ok(lord);
    w.s.clock.advance(10 * 60_000);
    assert.ok(w.things('cargo hatch').every((tile) => tile.spot!.z === HATCH.open));

    const after = await world('hs', false, w.s.restart());
    assert.deepEqual(
      after.creatures('shadowlord').map((one) => one.serial),
      [lord.serial],
      'he is back, and not made twice',
    );
    after.s.clock.advance(2_000);
    assert.ok(
      after.things('cargo hatch').every((tile) => tile.spot!.z === HATCH.open),
      'the hatch is open still',
    );
    after.s.clock.advance(20 * 60_000);
    assert.ok(
      after.things('cargo hatch').every((tile) => tile.spot!.z === HATCH.z),
      'and shuts half an hour after it opened',
    );
    assert.equal(after.creatures('shadowlord').length, 1, 'he is there still');
    after.s.clock.advance(150 * 60_000);
    assert.equal(after.creatures('shadowlord').length, 0, 'three hours on, he is gone');
  });

  test("the Shadowlord's artifacts, by a chance of luck; Abhorrence with Bane", async () => {
    const w = await world();
    const m = w.person(1, { map: TRAMMEL, x: 6417, y: 1650 });
    const lord = w.npc('shadowlord', TRAMMEL, 6417, 1649);
    withLuck(0, () => {
      w.s.combat.kill(w.s.world.mobiles.get(lord.serial)!, m);
      w.s.clock.advance(200);
    });
    const kinds = w.pack(m).map((one) => one.kind);
    assert.ok(
      kinds.some((kind) => kind && ['abhorrence', 'captain johnes blade', 'craven'].includes(kind)),
      JSON.stringify(kinds),
    );
    const abhorrence = w.give(m, 'abhorrence');
    assert.equal((abhorrence.data['properties'] as Record<string, number>)['bane'], 1);
    assert.equal(abhorrence.data['hits'], 255);
    const pincer = w.give(m, 'pincer');
    assert.deepEqual(pincer.data['skillBonuses'], { Lumberjacking: 10 });
  });

  test("Bane is on Abhorrence and Captain Johne's Blade alone, and harder the lower the target is", async () => {
    const w = await world();
    const props = (kind: string): Record<string, number> =>
      (w.give(w.person(9, { map: TRAMMEL, x: 20, y: 20 }), kind).data['properties'] ??
        {}) as Record<string, number>;
    for (const kind of ['abhorrence', 'captain johnes blade', 'gargish captain johnes blade'])
      assert.equal(props(kind)['bane'], 1, kind);
    for (const kind of ['craven', 'equivocation', 'pincer'])
      assert.equal(props(kind)['bane'], undefined, kind);
    // Wielded: a target below half its health takes up to three tenths of its most, the more the lower.
    const m = w.person(1, { map: TRAMMEL, x: 30, y: 30 });
    const target = w.being(w.person(2, { map: TRAMMEL, x: 31, y: 30 }));
    const blade = w.give(m, 'captain johnes blade');
    assert.ok(w.being(m).putOn(blade, 1), 'in hand');
    const rules = w.s.world.services.get('combat-rules') as unknown as {
      blow(attacker: Being, target: Being, weapon: Being['weapon']): number;
    };
    const blow = (): number => withLuck(0, () => rules.blow(w.being(m), target, w.being(m).weapon));
    const whole = blow();
    const most = Math.min(350, target.hitsMax * 0.3);
    target.setHits(Math.floor(target.hitsMax / 4));
    const low = blow();
    assert.equal(
      low - whole,
      Math.trunc(most - (target.hits / target.hitsMax) * most),
      `${whole} then ${low}`,
    );
  });
});

describe('Exploring the Deep: the salvage hook', () => {
  test('cast into deep water, it brings up the remains three times in ten', async () => {
    const w = await world('hs', true);
    const m = w.person(1, { map: TRAMMEL, x: 30, y: 30 });
    const hook = w.give(m, 'special salvage hook');
    w.use(m, hook);
    assert.ok(w.s.clilocs(m).includes(1154274), 'not before Hepler asks');
    w.setStep(m, 'hepler');
    w.use(m, hook);
    w.s.pick(m, { x: 32, y: 30 });
    assert.equal(w.has(m, 'special salvage hook'), undefined, 'spent');
    withLuck(0.1, () => w.s.clock.advance(19_000));
    assert.ok(w.has(m, 'broken shipwreck remains'));
    assert.ok(w.s.events.some((e) => e.type === 'exploring-the-deep.salvaged'));
  });

  test("three times in ten the deep's creatures come up instead", async () => {
    const w = await world('hs', true);
    const m = w.person(1, { map: TRAMMEL, x: 30, y: 30 });
    w.setStep(m, 'hepler');
    w.use(m, w.give(m, 'special salvage hook'));
    w.s.pick(m, { x: 32, y: 30 });
    withLuck(0.4, () => w.s.clock.advance(19_000));
    assert.equal(w.has(m, 'broken shipwreck remains'), undefined);
    const up = ['seaserpent', 'deepseaserpent', 'waterelemental', 'kraken'].flatMap((kind) =>
      w.creatures(kind),
    );
    assert.ok(up.length >= 2, `${up.length} came up`);
  });
});

void STEPS;
