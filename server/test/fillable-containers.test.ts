import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Decoration, DecorationList } from '../src/world/content.ts';
import { scene, withLuck } from './support/scene.ts';

interface Decorate {
  generate(): { placed: number; leftOut: { type: string; count: number }[] };
}
interface Fillables {
  stateOf(box: unknown):
    | {
        box: string;
        content: string | undefined;
        most: number;
        holds: number;
        due: number | undefined;
      }
    | undefined;
  checkAll(): { count: number; failed: number };
}
interface Locks {
  isLocked(thing: unknown): boolean;
  isTrapped(thing: unknown): boolean;
  lockStrength(thing: unknown): number | undefined;
  open(container: unknown, by: unknown): boolean;
  unlock(chest: unknown): void;
  pick(chest: unknown, by: unknown, tool: unknown): boolean;
}

const list = (
  type: string,
  graphic: number,
  spots: DecorationList['spots'],
  more: Partial<DecorationList> = {},
): DecorationList => ({ file: 'Britannia/test.cfg', maps: [0], type, graphic, spots, ...more });
const chain = (type: string): string[] => [
  type,
  'FillableContainer',
  'LockableContainer',
  'TrapableContainer',
  'BaseContainer',
  'Container',
];
const CLASSES: Decoration['classes'] = Object.fromEntries(
  [
    'LibraryBookcase',
    'FillableLargeCrate',
    'FillableBarrel',
    'FillableWoodenChest',
    'FillableMetalBox',
  ].map((type) => [type, { chain: chain(type) }]),
);
const MINUTE = 60_000;

async function town(lists: DecorationList[]) {
  const s = scene();
  s.world.content = {
    ...s.world.content,
    decoration: {
      lists,
      books: {
        GrammarOfOrcish: {
          title: 'A Grammar of Orcish',
          author: 'Yorick of Yew',
          pages: [['This volume, and']],
        },
      },
      classes: CLASSES,
    },
  };
  await s.scripts.load(null);
  s.clock.advance(100);
  const deco = s.world.services.get('decoration') as unknown as Decorate;
  const fills = s.world.services.get('fillable-containers') as unknown as Fillables;
  const locks = s.world.services.get('locks') as unknown as Locks;
  const box = (x: number, y: number) => s.scripts.thing(s.world.items.at(0, x, y)[0]!);
  const state = (x: number, y: number) => fills.stateOf(box(x, y))!;
  return { s, deco, fills, locks, box, state };
}

describe("the towns' fillable containers", () => {
  test("a crate near a blacksmith fills with a smith's things, one at a time, to its most, locked and trapped", async () => {
    const { s, deco, locks, box, state } = await town([
      list('FillableLargeCrate', 0x0e3d, [[30, 30, 0]]),
    ]);
    s.npcs.spawn('blacksmith', { map: 0, x: 40, y: 30, z: 0 }, 0);
    s.npcs.spawn('cobbler', { map: 0, x: 120, y: 30, z: 0 }, 0);
    deco.generate();
    const crate = box(30, 30);
    assert.equal(state(30, 30).content, 'Blacksmith', 'the nearest shopkeeper within sixty tiles');
    assert.equal(state(30, 30).holds, 1, 'one thing to begin with');
    const most = state(30, 30).most;
    assert.ok(most >= 3 && most <= 5);
    assert.equal(locks.isLocked(crate), true);
    assert.equal(locks.lockStrength(crate), 20, "a blacksmith's content is of the second level");
    assert.equal(locks.isTrapped(crate), true, 'and so always trapped');
    const smiths = new Set([
      0x13e3, 0x0fbb, 0x0fb5, 0x1bf2, 0x1876, 0x1877, 0x1878, 0x1879, 0x0fb6, 0x0fb8,
    ]);
    assert.ok(
      crate.contents().every((thing) => smiths.has(thing.graphic)),
      "a smith's things",
    );
    assert.ok(state(30, 30).due !== undefined, 'the next is coming');

    for (let i = 0; i < most + 2; i++) s.clock.advance(31 * MINUTE);
    assert.equal(state(30, 30).holds, most, 'filled to its most, and no further');
    assert.equal(state(30, 30).due, undefined, 'nothing more is coming');

    // Something taken out: the next comes in five to thirty minutes.
    // One of its things taken out (one of a pile, where ingots have piled up).
    const taken = crate.contents()[0]!;
    if (taken.amount > 1) taken.setAmount(taken.amount - 1);
    else taken.remove();
    // It is seen within ten minutes, and the next is then five to thirty minutes off.
    for (
      let waited = 0;
      waited <= 10 * MINUTE && state(30, 30).due === undefined;
      waited += MINUTE / 2
    )
      s.clock.advance(MINUTE / 2);
    assert.equal(state(30, 30).holds, most - 1);
    assert.ok(state(30, 30).due !== undefined, 'one less than its most: the next is coming');
    s.clock.advance(31 * MINUTE);
    assert.equal(state(30, 30).holds, most, 'filled again');
  });

  test("a container its file gives a content fills all at once; a library's bookcase with its books, neither locked nor trapped", async () => {
    const { s, deco, locks, box, state } = await town([
      list('FillableLargeCrate', 0x0e3d, [[30, 30, 0]], { params: { ContentType: 'Mill' } }),
      list('LibraryBookcase', 0x0a97, [[32, 30, 0]]),
    ]);
    withLuck(0, () => deco.generate());
    const crate = box(30, 30);
    assert.equal(state(30, 30).content, 'Mill');
    assert.equal(state(30, 30).holds, state(30, 30).most, 'all at once');
    assert.ok(crate.contents().every((thing) => thing.kind === 'sack of flour'));
    assert.equal(locks.lockStrength(crate), -10, 'a first-level lock, which anyone may try');
    const picker = s.person(1, 'Picker', 31, 30);
    const pick = s.scripts.thing(s.give(picker, 0x14fc, 1));
    withLuck(0, () => locks.pick(crate, s.scripts.being(picker), pick));
    assert.ok(s.clilocs(picker).includes(502076), 'and picks with no skill at all');

    const shelf = box(32, 30);
    assert.equal(state(32, 30).content, 'Library', 'a bookcase is always a library');
    assert.equal(state(32, 30).holds, 5, 'five books');
    assert.equal(locks.isLocked(shelf), false);
    assert.equal(locks.isTrapped(shelf), false);
    const books = s.world.services.get('books') as unknown as {
      read(book: unknown): { title: string; writable: boolean } | undefined;
    };
    // With the dice low, every one is the library book this world knows the words of.
    const read = shelf.contents().map((book) => books.read(book));
    assert.ok(
      read.every((one) => one?.title === 'A Grammar of Orcish' && one.writable === false),
      'sealed, with its words',
    );
  });

  test("a tavern's barrel fills with full bottles and jugs; with no shopkeeper near, a container waits for one", async () => {
    const { s, deco, fills, locks, box, state } = await town([
      list('FillableBarrel', 0x0e77, [[30, 30, 0]]),
      list('FillableWoodenChest', 0x0e43, [[200, 200, 0]]),
    ]);
    s.npcs.spawn('tavernkeeper', { map: 0, x: 35, y: 30, z: 0 }, 0);
    deco.generate();
    const barrel = box(30, 30);
    assert.equal(state(30, 30).content, 'Tavern');
    assert.equal(locks.isLocked(barrel), false, 'a barrel has no lock');
    const beverages = s.world.services.get('beverages') as unknown as {
      stateOf(thing: unknown): { drink: string | undefined; quantity: number } | undefined;
    };
    const drink = beverages.stateOf(barrel.contents()[0]!);
    assert.ok(
      drink && ['ale', 'wine', 'liquor', 'cider'].includes(drink.drink!) && drink.quantity > 0,
      'full of drink',
    );

    assert.equal(state(200, 200).content, undefined, 'no shopkeeper within sixty tiles');
    assert.equal(state(200, 200).holds, 0);
    s.npcs.spawn('provisioner', { map: 0, x: 210, y: 200, z: 0 }, 0);
    assert.deepEqual(fills.checkAll(), { count: 1, failed: 0 }, '[checkfillables');
    assert.equal(state(200, 200).content, 'Provisioner');
    assert.equal(state(200, 200).holds, 1);
  });

  test('a trap poisons or blows up, and lays itself again as often as it has left', async () => {
    const { s, deco, locks, box, state } = await town([
      list('FillableMetalBox', 0x0e80, [[30, 30, 0]], { params: { ContentType: 'Guard' } }),
    ]);
    // Low dice: the most traps (three), and a poison, as a guard post's level is three.
    withLuck(0, () => deco.generate());
    const chest = box(30, 30);
    assert.equal(locks.lockStrength(chest), 50, "a guard post's lock is of the third level");
    const who = s.person(1, 'Opener', 31, 30);
    locks.unlock(chest);
    for (let sprung = 1; sprung <= 3; sprung++) {
      assert.equal(locks.isTrapped(chest), true, `armed before the ${sprung} opening`);
      locks.open(chest, s.scripts.being(who));
      // The first, laid with the dice low, poisons; what is laid after may blow up instead.
      if (sprung === 1) assert.ok(who.poison !== undefined, 'poisoned by it');
      who.hits = who.hitsMax;
      s.clock.advance(100);
    }
    assert.equal(locks.isTrapped(chest), false, 'three times, then no more');
    assert.equal(state(30, 30).content, 'Guard');
  });

  test("every thing in ServUO's tables is one this server can make, and every shopkeeper one it has", async () => {
    const { s } = await town([]);
    // The tables are a script's, which the tests do not compile: read as Node reads TypeScript.
    const tables = new URL('../scripts/game/world/_fillable-contents.ts', import.meta.url).href;
    const { FILLABLE_CONTENTS } = (await import(tables)) as {
      FILLABLE_CONTENTS: Record<
        string,
        { vendors: string[]; entries: (readonly [number, ...unknown[]])[] }
      >;
    };
    const kinds = new Set(s.scripts.engine.creatureKinds().map((kind) => kind.replaceAll(' ', '')));
    for (const [type, content] of Object.entries(FILLABLE_CONTENTS)) {
      for (const vendor of content.vendors)
        assert.ok(kinds.has(vendor), `${type}: a shopkeeper ${vendor}`);
      for (const [, ...things] of content.entries) {
        for (const what of things)
          if (typeof what === 'string') assert.ok(s.scripts.named(what), `${type}: ${what}`);
      }
    }
  });
});
