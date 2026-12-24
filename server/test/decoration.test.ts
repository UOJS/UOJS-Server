import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Decoration, DecorationList } from '../src/world/content.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { join } from 'node:path';
import { loadContent } from '../src/world/content.ts';
import { createLogger } from '../src/log.ts';
import { scene, withLuck } from './support/scene.ts';

interface Decorate {
  generate(): { placed: number; leftOut: { type: string; count: number }[] };
  remove(): number;
  status(): { pieces: number; open: number; standing: number; placed: number };
}

const list = (
  type: string,
  graphic: number,
  spots: DecorationList['spots'],
  more: Partial<DecorationList> = {},
): DecorationList => ({ file: 'Britannia/test.cfg', maps: [1, 0], type, graphic, spots, ...more });

const CLASSES: Decoration['classes'] = {
  Static: { chain: ['Static', 'Item'] },
  MetalDoor: { chain: ['MetalDoor', 'BaseDoor', 'Item'] },
  SecretStoneDoor1: { chain: ['SecretStoneDoor1', 'BaseDoor', 'Item'] },
  GrammarOfOrcish: { chain: ['GrammarOfOrcish', 'BaseBook', 'Item'] },
  LargeBedSouthAddon: {
    chain: ['LargeBedSouthAddon', 'BaseAddon', 'Item'],
    components: [
      [0xa83, 0, 0, 0],
      [0xa7f, 0, 1, 0],
      [0xa82, 1, 0, 0],
      [0xa7e, 1, 1, 0],
    ],
  },
  KhaldunCampAddon: { chain: ['KhaldunCampAddon', 'BaseAddon', 'Item'] },
};

async function decorated(lists: DecorationList[], classes: Decoration['classes'] = {}) {
  const s = scene();
  s.world.content = {
    ...s.world.content,
    decoration: {
      lists,
      books: {
        GrammarOfOrcish: {
          title: 'A Grammar of Orcish',
          author: 'Yorick of Yew',
          pages: [['This volume, and'], ['others in the series']],
        },
      },
      classes: { ...CLASSES, ...classes },
    },
  };
  await s.scripts.load(null);
  const deco = s.world.services.get('decoration') as unknown as Decorate;
  const at = (x: number, y: number) => s.world.items.at(0, x, y);
  const step = (who: Mobile, x: number, y: number, z = 0): void => {
    s.world.relocate(who, { x, y, z, map: who.map });
    s.scripts.stepped(who);
  };
  return { s, deco, at, step };
}

describe("the world's decoration", () => {
  test('ordinary things, signs, doors, ankhs, add-ons and books are placed where the files say, fixed there, and not twice', async () => {
    const { s, deco, at } = await decorated([
      list('Static', 0x0063, [[5, 5, 20]], { params: { Hue: '0x47E', Name: 'old wall' } }),
      list('LocalizedSign', 0x0bd2, [[6, 5, 0]], { params: { LabelNumber: '1016039' } }),
      list('MetalDoor', 0x0675, [[7, 5, 0]]),
      list('SecretStoneDoor1', 0x00e8, [[8, 5, 0]]),
      list('AnkhWest', 0x0003, [[9, 5, 0]], { params: { Bloodied: true } }),
      list('LargeBedSouthAddon', 0, [[10, 10, 0]]),
      list('GrammarOfOrcish', 0x0fef, [[12, 5, 0]]),
      list('Static', 0x0001, [[13, 5, 0]], { maps: [3] }),
      list('Static', 0x0002, [[14, 5, 0]], { since: 'aos' }),
      list('Teleporter', 0x1bc3, [[15, 5, 0]]),
      list('KhaldunCampAddon', 0x0001, [[16, 5, 0]]),
    ]);
    const made = deco.generate();
    const wall = at(5, 5)[0]!;
    assert.equal(wall.itemId, 0x0063);
    assert.equal(wall.place.kind === 'world' && wall.place.z, 20, 'at the height the file says');
    assert.equal(wall.hue, 0x47e);
    assert.equal(wall.data?.name, 'old wall');
    assert.equal(s.scripts.thing(wall).movable, false, 'scenery');
    assert.equal(
      s.scripts.thing(at(6, 5)[0]!).label,
      1016039,
      'the sign is named in the client words',
    );
    assert.equal(s.scripts.thing(at(7, 5)[0]!).kind, 'door');
    assert.equal(s.scripts.thing(at(8, 5)[0]!).kind, 'door', 'a secret door is a door');
    assert.deepEqual(
      [at(9, 5)[0]?.itemId, at(9, 6)[0]?.itemId],
      [0x1d98, 0x1d97],
      'both halves of a bloodied ankh',
    );
    assert.deepEqual(
      [at(10, 10), at(10, 11), at(11, 10), at(11, 11)].map((here) => here[0]?.itemId),
      [0xa83, 0xa7f, 0xa82, 0xa7e],
      'every piece of the bed',
    );
    const book = s.world.services.get('books') as unknown as {
      read(book: unknown): { title: string; writable: boolean; pages: string[][] };
    };
    const words = book.read(s.scripts.thing(at(12, 5)[0]!));
    assert.equal(words.title, 'A Grammar of Orcish');
    assert.equal(words.writable, false);
    assert.deepEqual(words.pages[1], ['others in the series']);
    assert.equal(at(13, 5).length, 0, 'not on a map the world lacks');
    assert.equal(at(14, 5).length, 0, 'not before its era');
    assert.equal(at(15, 5).length, 0, 'the stairs are the teleporters system');
    assert.deepEqual(made.leftOut.map((one) => one.type).sort(), [
      'KhaldunCampAddon',
      'Teleporter',
    ]);
    assert.equal(made.placed, 11);

    assert.equal(deco.generate().placed, 0, 'what stands is not placed again');
    s.world.setEra('aos', { by: 'a test', backup: null });
    assert.equal(deco.generate().placed, 1, 'a later era brings its own');
    const stands = deco.status();
    assert.equal(stands.placed, 12);
    assert.equal(stands.standing, stands.open, 'it stands at every place it has for the world');
    assert.ok(stands.standing < stands.placed, 'a place may be several things: the bed, the ankh');
    assert.ok(
      stands.open < stands.pieces,
      'not the places of a map the world lacks, nor what is left out',
    );
    assert.equal(deco.remove(), 12);
    assert.equal(at(5, 5).length, 0);
  });

  test("the files' double doors swing together, and a door beside one that is not its other half swings alone", async () => {
    const { s, deco, at } = await decorated([
      list('MetalDoor', 0x0675, [
        [5, 5, 0],
        [20, 5, 0],
      ]),
      list('MetalDoor', 0x0677, [[6, 5, 0]]),
      list('MetalDoor', 0x067f, [[10, 5, 0]]),
      list('MetalDoor', 0x067d, [[10, 6, 0]]),
      list('MetalDoor', 0x0675, [
        [21, 5, 0],
        [30, 5, 0],
      ]),
      list('MetalDoor', 0x0677, [[31, 5, 20]]),
      list('MetalDoor', 0x0683, [[40, 5, 0]]),
      list('MetalDoor', 0x0685, [[41, 5, 0]]),
    ]);
    deco.generate();
    const door = (x: number, y: number) => at(x, y)[0]!;
    const link = (x: number, y: number) => s.scripts.thing(door(x, y)).data['link'];
    assert.equal(link(5, 5), door(6, 5).serial, 'west and east');
    assert.equal(link(6, 5), door(5, 5).serial);
    assert.equal(link(10, 5), door(10, 6).serial, 'north and south');
    assert.equal(link(10, 6), door(10, 5).serial);
    for (const [x, y] of [
      [20, 5],
      [21, 5],
      [30, 5],
      [31, 5],
      [40, 5],
      [41, 5],
    ] as const)
      assert.equal(link(x, y), undefined, `${x},${y} is a door of its own`);
  });

  test('the stone fountains of Moonglow and the hedge maze stand whole, every piece where the game has it', async () => {
    const real = loadContent(
      join(import.meta.dirname, '..', 'content'),
      createLogger('silent'),
    ).decoration!;
    const fountains = real.lists.filter((one) => one.type === 'StoneFountainAddon');
    assert.deepEqual(
      fountains.flatMap((one) => one.spots.map(([x, y]) => `${one.file} ${x},${y}`)),
      [
        'Britannia/_hedgemaze.cfg 1233,2219',
        'Britannia/moonglow.cfg 4310,954',
        'Britannia/moonglow.cfg 4472,1182',
      ],
    );
    const pieces = real.classes['StoneFountainAddon']!.components!;
    assert.equal(pieces.length, 16, 'sixteen pieces, 0x1731 on');
    assert.deepEqual(pieces[0], [0x1731, -2, 1, 0]);
    assert.deepEqual(pieces[9], [0x173a, 0, 0, 0], 'the middle one is the graphic its list names');
    assert.deepEqual(pieces[15], [0x1741, -2, -2, 0], 'the last skips one');
    const { deco, at } = await decorated(fountains, {
      StoneFountainAddon: real.classes['StoneFountainAddon']!,
    });
    const made = deco.generate();
    assert.deepEqual(made.leftOut, []);
    for (const list of fountains)
      for (const [x, y, z] of list.spots)
        for (const [look, dx, dy, dz] of pieces) {
          const here = at(x + dx, y + dy).find((item) => item.itemId === look);
          assert.ok(here, `${look.toString(16)} at ${x + dx},${y + dy}`);
          assert.equal(here.place.kind === 'world' && here.place.z, z + dz);
        }
  });

  test('a spike trap hurts whoever steps on it and puts out its spikes; a saw trap waits for no one', async () => {
    const { s, deco, at, step } = await decorated([
      list('SpikeTrap', 4511, [[20, 20, 0]]),
      list('SawTrap', 0x11ac, [[22, 20, 0]]),
    ]);
    deco.generate();
    const trap = at(20, 20)[0]!;
    assert.equal(trap.itemId, 4506, 'placed with its spikes in');
    const who = s.person(1, 'Walker', 19, 20);
    const before = who.hits;
    withLuck(0.5, () => step(who, 20, 20));
    assert.ok(who.hits < before, 'hurt');
    assert.ok(s.clilocs(who).includes(500852));
    s.clock.advance(1_100);
    assert.equal(at(20, 20)[0]!.itemId, 4511, 'the spikes are out');
    s.clock.advance(5_100);
    assert.equal(at(20, 20)[0]!.itemId, 4506, 'and in again');
    const hurt = who.hits;
    step(who, 21, 20);
    withLuck(0.5, () => step(who, 22, 20));
    assert.ok(who.hits < hurt);
    assert.ok(s.clilocs(who).includes(500853));
    const staff = s.person(2, 'Staff', 21, 20);
    staff.accessLevel = 2;
    const full = staff.hits;
    step(staff, 22, 20);
    assert.equal(staff.hits, full, 'staff walk over traps');
  });

  test('a mushroom puffs at whoever comes near, and a stone face breathes on those beside it', async () => {
    const { s, deco, at, step } = await decorated([
      list('MushroomTrap', 0x1125, [[30, 30, 0]]),
      list('StoneFaceTrap', 0x10fc, [[40, 40, 0]]),
    ]);
    deco.generate();
    const who = s.person(1, 'Walker', 27, 30);
    const before = who.hits;
    step(who, 28, 30);
    assert.equal(at(30, 30)[0]!.itemId, 0x1126, 'it puffs open');
    s.clock.advance(600);
    assert.ok(who.hits < before, 'and hurts');
    s.clock.advance(2_000);
    assert.equal(at(30, 30).length, 0, 'outside a dungeon it is gone after');
    step(who, 38, 40);
    step(who, 39, 40);
    assert.equal(at(40, 40)[0]!.itemId, 0x10fe, 'breathing');
    const hurt = who.hits;
    s.clock.advance(1_100);
    assert.ok(who.hits < hurt, 'burned within a tile of it');
    s.clock.advance(1_100);
    assert.equal(at(40, 40)[0]!.itemId, 0x10fc);
  });

  test("a keyword teleporter takes whoever says its word within its reach; Wind's needs its Magery", async () => {
    const { s, deco, at, step } = await decorated([
      list('KeywordTeleporter', 0x1bc3, [[10, 30, 0]], {
        params: { Substring: 'cross', Range: '3', PointDest: '(50, 50, 0)' },
      }),
      list('SkillTeleporter', 0x1bc3, [[20, 40, 0]], {
        params: {
          Skill: 'Magery',
          RequiredFixedPoint: '715',
          MessageNumber: '503382',
          PointDest: '(60, 60, 0)',
        },
      }),
    ]);
    deco.generate();
    assert.equal(s.scripts.thing(at(10, 30)[0]!).hidden, true, 'unseen');
    const far = s.person(1, 'Far', 20, 30);
    s.say(far, 'I would cross');
    assert.equal(far.x, 20, 'too far off');
    const near = s.person(2, 'Near', 12, 30);
    s.say(near, 'May I CROSS please');
    assert.deepEqual([near.x, near.y], [50, 50]);
    const novice = s.person(3, 'Novice', 19, 40, { 25: 50 });
    step(novice, 20, 40);
    assert.equal(novice.x, 20, 'not enough Magery');
    assert.ok(s.clilocs(novice).includes(503382));
    const mage = s.person(4, 'Mage', 19, 40, { 25: 80 });
    step(mage, 20, 40);
    assert.deepEqual([mage.x, mage.y], [60, 60]);
  });

  test('a warning speaks when a player comes near; the Deceit brazier calls up a creature, then fizzles', async () => {
    const { s, deco, at, step } = await decorated([
      list('WarningItem', 0x12d9, [[30, 10, 0]], {
        params: { Range: '3', WarningNumber: '1010056', ResetDelay: '00:00:25' },
      }),
    ]);
    deco.generate();
    const who = s.person(1, 'Walker', 34, 10);
    step(who, 33, 10);
    const warned = (): number =>
      s.packets(who, 0xc1).filter((p) => p.readUInt32BE(14) === 1010056).length;
    assert.equal(warned(), 1);
    step(who, 34, 10);
    step(who, 33, 10);
    assert.equal(warned(), 1, 'not again until it resets');
    assert.ok(at(30, 10)[0]);

    const brazier = s.world.items.create(0x0e31, { kind: 'world', map: 0, x: 10, y: 50, z: 0 });
    s.world.items.setData(brazier, { kind: 'deceit brazier' });
    s.world.content = {
      ...s.world.content,
      creatures: { ...s.world.content.creatures, skeleton: s.world.content.creatures['skeleton']! },
    };
    const user = s.person(2, 'User', 11, 50);
    const creatures = s.npcs.npcs.size;
    s.scripts.use(user, brazier);
    s.clock.advance(1_100);
    assert.equal(s.npcs.npcs.size, creatures + 1, 'something comes');
    s.scripts.use(user, brazier);
    assert.ok(
      s.packets(user, 0xc1).some((p) => p.readUInt32BE(14) === 500760),
      'it fizzes and pops',
    );
  });
});
