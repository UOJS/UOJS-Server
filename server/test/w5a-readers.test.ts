import assert from 'node:assert/strict';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { createLogger } from '../src/log.ts';
import type { Being, Thing } from '../src/scripting/index.ts';
import { loadContent } from '../src/world/content.ts';
import { HouseSystem } from '../src/world/houses.ts';
import { answerGump } from '../src/world/interaction.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { MultiData } from '../src/world/multis.ts';
import { DEFAULT_MAPS } from '../src/world/definitions.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { TileMatrix } from '../src/world/tile-matrix.ts';
import { BOAT_TYPES, type BoatType } from '../scripts/game/world/_ships.ts';
import type { BooksOfLore } from '../scripts/game/features/books-of-lore/index.ts';
import type { GoingGumshoe } from '../scripts/game/features/going-gumshoe/index.ts';
import {
  CRYPTOLOGIST,
  HUMBOLT,
  JASPER,
  TRAILS,
} from '../scripts/game/features/going-gumshoe/_data.ts';
import { BALL, LOBBY } from '../scripts/game/features/shadowguard/_data.ts';
import type { MlQuests } from '../scripts/game/quests/_ml-quests.ts';
import { questHelpers, type QuestState } from './support/quests.ts';
import { scene, withLuck } from './support/scene.ts';
import {
  DOOR_CLOSED,
  FLOOR,
  GRASS,
  SIGN,
  SIZE,
  TEST_HOUSE,
  WALL,
  WATER,
  testTerrain,
} from './support/terrain.ts';
import { recordWindows } from './support/window-goldens.ts';

recordWindows('w5a-readers');

/**
 * The readers and pictures of wave 5a, as a player is shown them and answers
 * them, each held to the golden `goldens/windows/w5a-readers.txt`: the
 * Scroll of Abraxus (Dark Tides); the Collector's sheet music offer and
 * painted image; a Book of Lore read and its Set Access; the Exodus tome, the
 * Arch Zealot's account and the Nexus's Generator Control; Exploring the
 * Deep's conversations and scrolls; Going Gumshoe's guide, epitaph, evidence
 * and stories; Shadowguard's crystal ball and Minax's journal; the map of the
 * known world; and the pirates' bounty board.
 */

const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const TRAMMEL = 1;
const ILSHENAR = 2;
const MALAS = 3;

/** Presses a button of the window last opened (0 closes it), with round buttons on. */
function pressLast(m: Mobile, button: number, switches: number[] = []): void {
  const [serial, open] = [...m.gumps.entries()].at(-1) ?? [];
  assert.ok(serial !== undefined && open, `${m.name} has no window open`);
  answerGump(m, serial, open.typeId, { button, switches, text: new Map() });
}

// ---- Dark Tides ---------------------------------------------------------------------------------

describe('Dark Tides: the Scroll of Abraxus', () => {
  test('read from the pack: the paladins’ note, with the password', async () => {
    const s = scene();
    s.world.maps.set(MALAS, {
      id: MALAS,
      name: 'Malas',
      fileIndex: MALAS,
      width: 2560,
      height: 2048,
      trammelRules: true,
      since: 'aos',
      tiles: undefined,
    });
    s.world.setEra('aos', { by: 'a test', backup: null });
    await s.scripts.load(null);
    s.clock.advance(100);
    const necro = s.person(1, 'Necro', 30, 30);
    const scroll = s.scripts.being(necro).give('scroll of abraxus', 1)!;
    s.scripts.use(necro, s.world.items.get(scroll.serial)!);
    assert.equal(necro.gumps.size, 1);
    pressLast(necro, 0);
  });
});

// ---- the Collector ------------------------------------------------------------------------------

describe('the Collector', () => {
  test('the impresario’s sheet music offer, declined and accepted; a painted image', async () => {
    const s = scene();
    s.world.maps.set(TRAMMEL, {
      id: TRAMMEL,
      name: 'Trammel',
      fileIndex: 1,
      width: 7168,
      height: 4096,
      trammelRules: true,
      tiles: undefined,
    });
    s.world.setEra('aos', { by: 'a test', backup: null });
    s.world.content = {
      ...s.world.content,
      regions: [
        ...s.world.content.regions,
        ...([
          { name: 'Britain', map: TRAMMEL, rects: [[1400, 1500, 200, 200]] },
        ] as unknown as typeof s.world.content.regions),
      ],
      creatures: {
        ...s.world.content.creatures,
        impresario: s.world.content.creatures['skeleton']!,
      },
    };
    await s.scripts.load(null);
    s.clock.advance(100);
    const impresario = s.npcs.spawn('impresario', { map: TRAMMEL, x: 1454, y: 1593, z: 20 }, 0)!;
    const hero = s.person(1, 'Hero', 30, 30);
    s.world.relocate(hero, { map: TRAMMEL, x: 1454, y: 1594, z: 20 });
    const q = questHelpers(s);
    q.being(hero).save('quest', {
      key: 'the collector',
      data: {},
      objectives: [
        {
          key: 'find sheet music',
          progress: 0,
          done: false,
          read: true,
          data: { theater: 'Britain' },
        },
      ],
      conversations: [],
    } satisfies QuestState);
    q.being(hero).bankBox.add(0x0eed, 10);
    q.choose(hero, impresario, 6146);
    pressLast(hero, 1, [2]); // declined
    q.choose(hero, impresario, 6146);
    pressLast(hero, 1, [1]); // accepted, and paid
    assert.equal(q.being(hero).bankBox.gold, 0);
    for (const image of [0, 2, 20]) {
      const made = q.being(hero).give('painted image', 1)!;
      made.set('image', image);
      s.scripts.use(hero, s.world.items.get(made.serial)!);
    }
  });
});

// ---- the books of lore -------------------------------------------------------------------------

/** The test house made wide: floor nine tiles each way from its centre, walled round, its door on the south. */
function wideHouse(radius = 9): { index: Buffer; data: Buffer } {
  const parts: [number, number, number, number, number][] = [[1, 0, 0, 0, 0]];
  for (let x = -radius; x <= radius; x++)
    for (let y = -radius; y <= radius; y++) {
      parts.push([FLOOR, x, y, 0, 1]);
      const edge = Math.abs(x) === radius || Math.abs(y) === radius;
      if (edge && !(x === 0 && y === radius)) parts.push([WALL, x, y, 0, 1]);
    }
  parts.push([DOOR_CLOSED, 0, radius, 0, 0], [SIGN, radius, radius + 1, 0, 0]);
  const data = Buffer.alloc(parts.length * 16);
  parts.forEach(([id, x, y, z, flags], i) => {
    data.writeUInt16LE(id, i * 16);
    data.writeInt16LE(x, i * 16 + 2);
    data.writeInt16LE(y, i * 16 + 4);
    data.writeInt16LE(z, i * 16 + 6);
    data.writeUInt32LE(flags, i * 16 + 8);
  });
  const index = Buffer.alloc((TEST_HOUSE + 1) * 12);
  for (let i = 0; i <= TEST_HOUSE; i++) index.writeInt32LE(-1, i * 12);
  index.writeInt32LE(0, TEST_HOUSE * 12);
  index.writeInt32LE(data.length, TEST_HOUSE * 12 + 4);
  return { index, data };
}

describe("Endless Journey's books of lore", () => {
  test('read a page at a time, back and on; locked down, its Set Access Level', async () => {
    const s = scene();
    const terrain = testTerrain();
    s.world.tileData = terrain.data;
    s.world.map(0).tiles = terrain.tiles;
    const { index, data } = wideHouse();
    s.world.multis = MultiData.parse(index, data);
    s.world.setEra('ej', { by: 'a test', backup: null });
    s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
    await s.scripts.load(null);
    const pat = s.person(1, 'Pat', 48, 50);
    const deed = s.scripts.being(pat).give('stone-and-plaster house deed', 1)!;
    s.scripts.use(pat, s.world.items.get(deed.serial)!);
    s.pick(pat, { x: 48, y: 40 });
    const house = [...s.world.houses.values()][0]!;
    s.world.relocate(pat, { x: house.x, y: house.y, z: 0 });
    const lore = s.world.services.get('books-of-lore') as unknown as BooksOfLore;
    const me = s.scripts.being(pat);
    const book = me.give('book of lore', 1)!;
    book.set('story', 'sherry the mouse');
    book.set('pages', [1, 2, 3]);
    s.scripts.use(pat, s.world.items.get(book.serial)!);
    pressLast(pat, 2); // on
    pressLast(pat, 2); // on, to the last
    pressLast(pat, 2); // on, and no further
    pressLast(pat, 1); // back
    pressLast(pat, 0);
    // Locked down in the house: its owner sets who may read it.
    book.place({ map: 0, x: house.x + 1, y: house.y, z: 0 });
    book.set('lockedDown', pat.serial);
    const thing = s.scripts.thing(s.world.items.get(book.serial)!);
    const entry = (
      lore as unknown as {
        thingMenu(viewer: Being, thing: Thing): { cliloc: number; run: () => void }[];
      }
    ).thingMenu(me, thing)[0]!;
    assert.equal(entry.cliloc, 3006203);
    entry.run();
    pressLast(pat, 1); // Owner Only
    assert.equal(s.clilocs(pat).at(-1), 1061280);
    entry.run();
    pressLast(pat, 1); // Owner Only again: unchanged
    assert.equal(s.clilocs(pat).at(-1), 1061281);
    entry.run();
    pressLast(pat, 0);
    assert.equal(s.clilocs(pat).at(-1), 1061281);
  });
});

// ---- Exodus -------------------------------------------------------------------------------------

describe('the Exodus Encounter', () => {
  async function world() {
    const s = scene();
    for (const [id, name, width, height] of [
      [0, 'Felucca', 7168, 4096],
      [1, 'Trammel', 7168, 4096],
      [2, 'Ilshenar', 2304, 1600],
    ] as const)
      s.world.maps.set(id, {
        ...s.world.map(0),
        id,
        name,
        fileIndex: id,
        width,
        height,
        tiles: undefined,
      });
    const kinds = [
      'clockworkexodus',
      'exodusdrone',
      'exodussentinel',
      'exodusjuggernaut',
      'exodusminionlord',
      'exodusminion',
      'exoduszealot',
      'exodusarchzealot',
      'dupresknight',
      'dupressquire',
      'dupreschampion',
    ];
    s.world.content = {
      ...s.world.content,
      creatures: {
        ...s.world.content.creatures,
        ...Object.fromEntries(kinds.map((kind) => [kind, s.world.content.creatures['skeleton']!])),
      },
    };
    s.world.setEra('hs', { by: 'a test', backup: null });
    await s.scripts.load(null);
    assert.deepEqual(s.scripts.errors, []);
    const exodus = () =>
      s.world.services.get('exodus-encounter') as unknown as {
        generate(): number;
        menu(viewer: Being, target: Being): { cliloc: number; run: () => void }[];
      };
    const at = (serial: number, name: string, map: number, x: number, y: number, skills = {}) => {
      const m = s.person(serial, name, x, y, skills);
      s.scripts.engine.teleport(s.scripts.being(m), { map, x, y, z: 0 });
      return m;
    };
    return { s, exodus, at };
  }

  test('the summoning tome read; the Arch Zealot’s account, page by page', async () => {
    const { s, exodus, at } = await world();
    const reader = at(1, 'Reader', TRAMMEL, 100, 100);
    const tome = s.scripts.being(reader).give('exodus summoning tome', 1)!;
    s.scripts.use(reader, s.world.items.get(tome.serial)!);
    assert.equal(reader.gumps.size, 1);
    pressLast(reader, 0);
    const zealot = s.npcs.spawn('exodusarchzealot', { map: ILSHENAR, x: 946, y: 641, z: 0 }, 0)!;
    const visitor = at(2, 'Visitor', ILSHENAR, 947, 641);
    exodus().menu(s.scripts.being(visitor), s.scripts.being(zealot))[0]!.run();
    pressLast(visitor, 1);
    assert.ok(s.told(visitor).includes('Good Luck!'));
  });

  test("the Nexus's Generator Control: opened, deciphered, stepped, and a wrong step", async () => {
    const { s, exodus, at } = await world();
    withLuck(0, () => exodus().generate());
    const tinker = at(1, 'Tinker', ILSHENAR, 2058, 173, {
      [skill('Tinkering')]: 80,
      [skill('Lockpicking')]: 90,
    });
    const kit = s.scripts.being(tinker).give('exotic toolkit', 1)!;
    const piece = s.scripts.engine
      .thingsNear(s.scripts.being(tinker), 3)
      .find((thing) => thing.kind === 'exodus nexus')!;
    s.scripts.use(tinker, s.world.items.get(kit.serial)!);
    s.pick(tinker, s.world.items.get(piece.serial)!);
    withLuck(0, () => pressLast(tinker, 5)); // deciphered
    pressLast(tinker, 3); // right
    pressLast(tinker, 3); // right
    pressLast(tinker, 2); // up: wrong
    assert.ok(s.clilocs(tinker).includes(1152372));
    // One who cannot decipher has no such button.
    const plain = at(2, 'Plain', ILSHENAR, 1995, 53, { [skill('Tinkering')]: 80 });
    const kit2 = s.scripts.being(plain).give('exotic toolkit', 1)!;
    const piece2 = s.scripts.engine
      .thingsNear(s.scripts.being(plain), 3)
      .find((thing) => thing.kind === 'exodus nexus')!;
    s.scripts.use(plain, s.world.items.get(kit2.serial)!);
    s.pick(plain, s.world.items.get(piece2.serial)!);
    pressLast(plain, 0);
  });
});

// ---- Exploring the Deep -------------------------------------------------------------------------

describe('Exploring the Deep', () => {
  test("Hepler's and Cousteau's words, page by page; a scroll with its author, and Cousteau's note", async () => {
    const s = scene();
    for (const map of [
      { id: 0, name: 'Felucca', width: 7168, height: 4096 },
      { id: TRAMMEL, name: 'Trammel', width: 7168, height: 4096 },
      { id: ILSHENAR, name: 'Ilshenar', width: 2304, height: 1600 },
      { id: MALAS, name: 'Malas', width: 2560, height: 2048, since: 'aos' as const },
    ])
      s.world.maps.set(map.id, { ...map, fileIndex: map.id, tiles: undefined });
    s.world.setEra('hs', { by: 'a test', backup: null });
    await s.scripts.load(null);
    assert.deepEqual(s.scripts.errors, []);
    s.clock.advance(100);
    const engine = s.scripts.engine;
    const etd = s.world.services.get('exploring-the-deep') as unknown as {
      setStep(who: Being, step: string): void;
    };
    const m = s.person(1, 'Diver', 10, 10);
    s.world.relocate(m, { map: TRAMMEL, x: 2040, y: 2842, z: 0 });
    const me = s.scripts.being(m);
    me.save('young', undefined);
    const npc = (kind: string, x: number, y: number): Mobile =>
      s.world.mobiles.get(engine.makeCreature(kind, { map: TRAMMEL, x, y, z: 0 }, 0)!.serial)!;
    const hepler = npc('heplerpaulson', 2039, 2842);
    s.scripts.usedCreature(m, hepler);
    pressLast(m, 0);
    etd.setStep(me, 'heplerDone');
    s.scripts.usedCreature(m, hepler);
    const cousteau = npc('cousteauperron', 2041, 2842);
    etd.setStep(me, 'house');
    s.scripts.usedCreature(m, cousteau);
    for (const kind of ['captains log', 'willem hartes letter']) {
      const scroll = me.give('exploring the deep scroll', 1)!;
      scroll.set('scroll', kind);
      s.scripts.use(m, s.world.items.get(scroll.serial)!);
    }
    const note = me.give('cousteaus note', 1)!;
    s.scripts.use(m, s.world.items.get(note.serial)!);
  });
});

// ---- Going Gumshoe ------------------------------------------------------------------------------

describe('Going Gumshoe', () => {
  test('the guide, the epitaphs, the evidence, the parchment and the people’s stories', async () => {
    const real = loadContent(
      join(import.meta.dirname, '..', 'content', 'generated'),
      createLogger('silent'),
    );
    const at = (x: number, y: number, z = 0) => ({ map: TRAMMEL, x, y, z });
    const s = scene();
    for (const map of [
      { id: 0, name: 'Felucca', width: 7168, height: 4096 },
      { id: TRAMMEL, name: 'Trammel', width: 7168, height: 4096, since: 'uor' as const },
    ])
      s.world.maps.set(map.id, { ...map, fileIndex: map.id, tiles: undefined });
    s.world.content = {
      ...s.world.content,
      regions: real.regions,
      decoration: real.decoration,
    } as typeof s.world.content;
    s.world.setEra('ej', { by: 'a test', backup: null });
    await s.scripts.load(null);
    s.clock.advance(2000);
    const engine = s.scripts.engine;
    const ml = () => s.world.services.get('ml-quests') as unknown as MlQuests;
    const gg = () => s.world.services.get('going-gumshoe') as unknown as GoingGumshoe;
    const hero = s.person(1, 'Hero', 10, 10, { 14: 100, 19: 100, 23: 100, 32: 100 });
    s.world.relocate(hero, at(1000, 1000));
    const me = s.scripts.being(hero);
    const QUEST = 0x5000 + 0x6d51;
    const press = (button: number): void => {
      const open = [...hero.gumps].filter(([, g]) => g.typeId === QUEST).at(-1);
      assert.ok(open, 'a quest window open');
      answerGump(hero, open[0], QUEST, { button, switches: [], text: new Map() });
    };
    const npc = (kind: string): Being => engine.creatures().find((one) => one.kind === kind)!;
    const thingAt = (kind: string, spot: { x: number; y: number }): Thing =>
      [...s.world.items.at(TRAMMEL, spot.x, spot.y)]
        .map((one) => s.scripts.thing(one))
        .find((one) => one.kind === kind)!;
    const talk = (who: Being): void =>
      void s.scripts.usedBeing(hero, s.world.mobiles.get(who.serial)!);
    const step = (spot: ReturnType<typeof at>): void => {
      s.world.relocate(hero, spot);
      s.scripts.stepped(hero);
    };
    assert.equal(ml().offer(me, 'going gumshoe'), true);
    press(4);
    const jasper = npc('inspectorjasper');
    step(at(JASPER.x + 2, JASPER.y));
    talk(jasper);
    press(4);
    // The guide, read.
    const guide = me.pack!.contents().find((one) => one.kind === 'gumshoes guide')!;
    s.scripts.use(hero, s.world.items.get(guide.serial)!);
    // The Grave Digger's story, wide.
    const digger = npc('khaldungravedigger');
    s.world.relocate(hero, at(digger.x + 1, digger.y));
    gg().graveDigger(digger, me);
    // Each town's headstone, book and dust; their parchments read.
    for (const trail of TRAILS) {
      s.world.relocate(hero, at(trail.headstone.x + 1, trail.headstone.y));
      gg().forensics(me, thingAt('damaged headstone', trail.headstone));
      s.world.relocate(hero, at(trail.cache.x, trail.cache.y, trail.cache.z));
      const book = thingAt('mysterious book', trail.book);
      gg().forensics(me, book);
      gg().inscribe(me, book);
      gg().forensics(me, thingAt('gumshoe dust pile', trail.dust));
    }
    for (const paper of me.pack!.contents().filter((one) => one.kind === 'rolled parchment'))
      s.scripts.use(hero, s.world.items.get(paper.serial)!);
    s.world.relocate(hero, at(JASPER.x + 1, JASPER.y));
    talk(jasper);
    press(4);
    // The Cryptologist's story, wide, before the cipher text is found and after; Sage Humbolt's, tall.
    const crypto = npc('lycaeumcryptologist');
    s.world.relocate(hero, at(CRYPTOLOGIST.x + 1, CRYPTOLOGIST.y));
    gg().cryptologist(crypto, me);
    const [bx, by] = (me.saved['goingGumshoe'] as { bookcase: [number, number] }).bookcase;
    assert.equal(gg().reveal(me, at(bx, by), 2), 1);
    gg().cryptologist(crypto, me);
    s.world.relocate(hero, at(JASPER.x + 1, JASPER.y));
    talk(jasper);
    press(4);
    s.world.relocate(hero, at(HUMBOLT.x + 1, HUMBOLT.y));
    assert.equal(gg().spiritSpeak(me), true);
  });
});

// ---- Shadowguard --------------------------------------------------------------------------------

describe('Shadowguard', () => {
  test("the crystal ball, a tower bested and in a queue; Minax's journal", async () => {
    const s = scene();
    for (const map of DEFAULT_MAPS) s.world.maps.set(map.id, { ...map, tiles: undefined });
    s.world.setEra('tol', { by: 'a test', backup: null });
    await s.scripts.load(null);
    s.clock.advance(100);
    const sg = s.world.services.get('shadowguard') as unknown as Record<
      string,
      (...args: never[]) => unknown
    > & {
      generate(): number;
      setProgress(who: Being, towers: readonly string[]): void;
      status(): { queue: unknown[] };
    };
    sg.generate();
    const built = s.world.scriptData.get('shadowguard')?.get('built') as { ball: number };
    const ball = s.scripts.thing(s.world.items.get(built.ball)!);
    let serial = 1;
    const player = (name: string, x = LOBBY[0] + 5, y = LOBBY[1] + 30): Mobile => {
      const m = s.person(serial++, name, 60, 60);
      s.world.relocate(m, { map: 5, x, y, z: 25 });
      return m;
    };
    const useBall = (m: Mobile): void => {
      const was = { x: m.x, y: m.y, z: m.z };
      s.world.relocate(m, { map: 5, x: BALL[0] + 1, y: BALL[1], z: 25 });
      (sg['useBall'] as unknown as (b: Thing, by: Being) => void)(ball, s.scripts.being(m));
      s.world.relocate(m, { map: 5, ...was });
    };
    const viewer = player('Viewer');
    sg.setProgress(s.scripts.being(viewer), ['bar', 'armory']);
    useBall(viewer);
    pressLast(viewer, 0);
    // Every tower taken: the last to ask is queued, and its ball offers a way out of the queue.
    for (let i = 0; i < 13; i++) {
      const one = player(`P${i}`);
      useBall(one);
      pressLast(one, 1);
    }
    const waiting = player('Waiting');
    useBall(waiting);
    pressLast(waiting, 5); // the Belfry: queued
    assert.equal(sg.status().queue.length, 1);
    useBall(waiting);
    pressLast(waiting, 123);
    assert.ok(s.clilocs(waiting).includes(1156248));
    (sg['readBook'] as unknown as (by: Being) => void)(s.scripts.being(viewer));
  });
});

// ---- the map of the known world -----------------------------------------------------------------

describe('the virtue artifacts', () => {
  test('the map of the known world: shown from close by, not from afar', async () => {
    const s = scene();
    s.world.setEra('ml', { by: 'a test', backup: null });
    await s.scripts.load(null);
    const hero = s.person(1, 'Hero', 30, 30);
    const map = s.scripts.being(hero).give('map of the known world', 1)!;
    s.scripts.use(hero, s.world.items.get(map.serial)!);
    assert.equal(hero.gumps.size, 1);
    pressLast(hero, 0);
  });
});

// ---- the pirates' bounty board ------------------------------------------------------------------

const typeOf = (deed: string): BoatType => BOAT_TYPES.find((type) => type.deed === deed)!;
type Part = [itemId: number, x: number, y: number, z: number, flags: number];
const turn = (x: number, y: number, facing: number): [number, number] => {
  let [a, b] = [x, y];
  for (let i = 0; i < facing; i++) [a, b] = [-b, a];
  return [a, b];
};

/** A galleon's multis, by its kind's fittings: its deck, mast, ropes, wheel, hold and pads, each stage and facing. */
function galleonMultis(type: BoatType, into: Map<number, Part[]>): void {
  const ys = [
    ...(type.cannons ?? []).map(([, y]) => y),
    type.holdAt![1],
    type.holdPieces![3],
    type.wheel![3],
    -2,
  ];
  const [low, high] = [Math.min(...ys) - 1, Math.max(...ys) + 1];
  for (let stage = 0; stage < 3; stage++)
    for (let facing = 0; facing < 4; facing++) {
      const parts: Part[] = [];
      for (let x = -2; x <= 2; x++)
        for (let y = low; y <= high; y++) parts.push([FLOOR, ...turn(x, y, facing), 0, 1]);
      const fit = (graphic: number, x: number, y: number, z = 0): void =>
        void parts.push([graphic, ...turn(x, y, facing), z, 0]);
      fit(37579, 0, 0);
      fit(0x14fa, 2, -2, 7);
      fit(0x14fa, -2, -2, 7);
      fit(37650, type.wheel![0], type.wheel![1], 1);
      fit(37239, type.holdAt![0], type.holdAt![1]);
      (type.cannons ?? []).forEach(([x, y], i) => fit(37324 + i, x, y));
      into.set(type.multi + stage * 4 + facing, parts);
    }
}

function mulFiles(multis: Map<number, Part[]>): { index: Buffer; data: Buffer } {
  const top = Math.max(...multis.keys()) + 1;
  const index = Buffer.alloc(top * 12);
  for (let i = 0; i < top; i++) index.writeInt32LE(-1, i * 12);
  const chunks: Buffer[] = [];
  let offset = 0;
  for (const [id, parts] of [...multis].sort((a, b) => a[0] - b[0])) {
    const data = Buffer.alloc(parts.length * 16);
    parts.forEach(([itemId, x, y, z, flags], i) => {
      data.writeUInt16LE(itemId, i * 16);
      data.writeInt16LE(x, i * 16 + 2);
      data.writeInt16LE(y, i * 16 + 4);
      data.writeInt16LE(z, i * 16 + 6);
      data.writeUInt32LE(flags, i * 16 + 8);
    });
    index.writeInt32LE(offset, id * 12);
    index.writeInt32LE(data.length, id * 12 + 4);
    chunks.push(data);
    offset += data.length;
  }
  return { index, data: Buffer.concat(chunks) };
}

/** Water at -5 everywhere, but grass at the west edge (x 0 to 6). */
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

describe("the pirates' bounty board", () => {
  test('empty; then pirates listed five at a time, turned down and up', async () => {
    const s = scene();
    s.world.tileData = testTerrain().data;
    s.world.map(0).tiles = sea();
    const multis = new Map<number, Part[]>();
    for (const deed of ['orc ship deed', 'gargoyle ship deed', 'tokuno ship deed'])
      galleonMultis(typeOf(deed), multis);
    const { index, data } = mulFiles(multis);
    s.world.multis = MultiData.parse(index, data);
    s.world.setEra('hs', { by: 'a test', backup: null });
    s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
    await s.scripts.load(null);
    assert.deepEqual(s.scripts.errors, []);
    const npc = s.world.services.get('npc-ships') as unknown as {
      spawn(sort: 'pirate', at: { map: number; x: number; y: number }): number | undefined;
      useBoard(board: Thing, by: Being): void;
      status(): { bounties: unknown[] };
    };
    const hunter = s.person(1, 'Hunter', 4, 35);
    const board = s.scripts.thing(
      s.world.items.get(s.scripts.being(hunter).give('bounty board', 1)!.serial)!,
    );
    npc.useBoard(board, s.scripts.being(hunter));
    pressLast(hunter, 0);
    for (const x of [14, 26, 38, 50])
      for (const y of [12, 32, 52])
        if (npc.status().bounties.length < 5)
          withLuck((x + y) / 100, () => npc.spawn('pirate', { map: 0, x, y }));
    assert.equal(npc.status().bounties.length, 5);
    npc.useBoard(board, s.scripts.being(hunter));
    pressLast(hunter, 500); // down a line
    pressLast(hunter, 501); // and again
    pressLast(hunter, 3); // up a line
    pressLast(hunter, 0);
  });
});
