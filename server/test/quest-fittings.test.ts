import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { HouseSystem } from '../src/world/houses.ts';
import { answerGump } from '../src/world/interaction.ts';
import { drop, lift } from '../src/world/inventory.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import type { Decoration, DecorationList } from '../src/world/content.ts';
import { MultiData } from '../src/world/multis.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { scene, withLuck } from './support/scene.ts';
import { TEST_HOUSE, buildMultiFiles } from './support/terrain.ts';

const LOCKPICKING = SKILL_NAMES.indexOf('Lockpicking');
const MAGERY = SKILL_NAMES.indexOf('Magery');
const SPELL = { magicLock: 19, unlock: 23 };
const CONTAINER_OPEN = 0x24;
const CYLINDERS = [0x186f, 0x186a, 0x186b, 0x186c, 0x186d, 0x186e, 0x1869, 0x1870];
const GOLD = 0x0eed;

const list = (
  type: string,
  graphic: number,
  spots: DecorationList['spots'],
  more: Partial<DecorationList> = {},
): DecorationList => ({ file: 'Felucca/test.cfg', maps: [0], type, graphic, spots, ...more });
const CLASSES: Decoration['classes'] = {
  MetalGoldenPuzzleChest: {
    chain: [
      'MetalGoldenPuzzleChest',
      'PuzzleChest',
      'BaseTreasureChest',
      'LockableContainer',
      'TrapableContainer',
      'BaseContainer',
      'Container',
    ],
  },
  StrongBoxPuzzle: {
    chain: [
      'StrongBoxPuzzle',
      'PuzzleChest',
      'BaseTreasureChest',
      'LockableContainer',
      'TrapableContainer',
      'BaseContainer',
      'Container',
    ],
  },
  MarkContainer: {
    chain: [
      'MarkContainer',
      'LockableContainer',
      'TrapableContainer',
      'BaseContainer',
      'Container',
    ],
    acts: true,
  },
  SerpentPillar: { chain: ['SerpentPillar', 'Item'], acts: true },
};

interface Decorate {
  generate(): { placed: number; leftOut: { type: string; count: number }[] };
}
interface PuzzleChests {
  puzzleOf(chest: unknown): { solution: number[]; hints: number[] } | undefined;
}

async function decorated(lists: DecorationList[], harbour = false) {
  const s = scene();
  s.world.content = { ...s.world.content, decoration: { lists, books: {}, classes: CLASSES } };
  if (harbour) {
    const { index, data } = buildMultiFiles();
    const real = MultiData.parse(index, data);
    // The test world has one building; every ship takes its shape here.
    s.world.multis = {
      get: (id: number) => real.get(id <= 0x17 ? TEST_HOUSE : id),
    } as unknown as MultiData;
    s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
  }
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const deco = s.world.services.get('decoration') as unknown as Decorate;
  const made = deco.generate();
  return { s, made, at: (x: number, y: number) => s.world.items.at(0, x, y) };
}

/** The last window a player was shown: its serial, kind and layout. */
const lastWindow = (s: ReturnType<typeof scene>, who: Mobile) => {
  const [serial, open] = [...who.gumps.entries()].at(-1)!;
  return { serial, typeId: open.typeId, layout: s.packets(who, 0xb0).at(-1)!.toString('latin1') };
};

describe("the decoration's quest fittings", () => {
  test('a Khaldun puzzle chest: placed locked and full, past picking and magic; hints by Lockpicking; a wrong guess hurts and is remembered; the right one opens it; it fills and locks again', async () => {
    const { s, made, at } = await decorated([
      list('MetalGoldenPuzzleChest', 0x0e40, [[50, 50, 0]], { params: { Hue: '0x839' } }),
      list('StrongBoxPuzzle', 0x0e80, [[52, 50, 0]]),
    ]);
    assert.deepEqual(made.leftOut, [], 'nothing left out');
    const chest = at(50, 50)[0]!;
    const thing = s.scripts.thing(chest);
    assert.equal(thing.kind, 'puzzle chest');
    assert.equal(chest.itemId, 0x0e40);
    assert.equal(chest.hue, 0x839);
    assert.equal(s.scripts.thing(at(52, 50)[0]!).kind, 'puzzle chest', 'the strong box too');
    assert.equal(thing.data['locked'], true);
    const gold = s.world.items.childrenOf(chest.serial).find((item) => item.itemId === GOLD);
    assert.ok(gold && gold.amount >= 600 && gold.amount <= 900, 'six to nine hundred gold');
    const puzzles = s.world.services.get('puzzle-chests') as unknown as PuzzleChests;
    const { solution, hints } = puzzles.puzzleOf(thing)!;
    assert.equal(solution.length, 5);
    assert.ok(solution.every((look) => CYLINDERS.includes(look)));
    assert.equal(hints.length, 3);
    assert.ok(
      hints.every((look) => solution.slice(1).includes(look)),
      'hints are of the last four slots',
    );

    // No spell opens it.
    const mage = s.person(9, 'Mage', 51, 51, { [MAGERY]: 100 });
    s.cast(mage, SPELL.unlock, chest);
    assert.ok(s.clilocs(mage).includes(501666), "You can't unlock that!");
    assert.equal(thing.data['locked'], true);

    // Used, it shows the puzzle; with 85 Lockpicking, the first slot's colour and two hints.
    const thief = s.person(1, 'Thief', 51, 50, { [LOCKPICKING]: 85 });
    s.scripts.use(thief, chest);
    let window = lastWindow(s, thief);
    assert.ok(window.layout.includes('1018309'), 'A Puzzle Lock');
    assert.ok(window.layout.includes(`tilepic 350 165 ${solution[0]}`), 'the first slot');
    assert.ok(window.layout.includes(`tilepic 350 200 ${hints[0]}`), 'a hint');
    assert.ok(!window.layout.includes('tilepic 350 212'), 'not a second other hint below 90');
    assert.equal(s.packets(thief, CONTAINER_OPEN).length, 0, 'it does not open');
    const novice = s.person(2, 'Novice', 49, 50);
    s.scripts.use(novice, chest);
    assert.ok(!lastWindow(s, novice).layout.includes('1018308'), 'no hints without Lockpicking');

    // A wrong guess: nothing on the pedestals. Searing heat, and how near it came.
    window = lastWindow(s, thief);
    const before = thief.hits;
    withLuck(0.3, () =>
      answerGump(thief, window.serial, window.typeId, {
        button: 9,
        switches: [1],
        text: new Map(),
      }),
    );
    assert.ok(thief.hits < before, 'hurt');
    assert.ok(s.clilocs(thief).includes(1010524), 'Searing heat scorches thy skin.');
    assert.ok(
      lastWindow(s, thief).layout.includes('1018314'),
      'Thou hast failed to solve the puzzle!',
    );

    // Used again: the last guess is shown. Each cylinder chosen goes on the chosen pedestal; then submitted.
    s.scripts.use(thief, chest);
    assert.ok(lastWindow(s, thief).layout.includes('1018311'), 'Thy previous guess:');
    solution.forEach((look, slot) => {
      const open = lastWindow(s, thief);
      answerGump(thief, open.serial, open.typeId, {
        button: 1 + CYLINDERS.indexOf(look),
        switches: [1 + slot],
        text: new Map(),
      });
    });
    const ready = lastWindow(s, thief);
    for (const look of solution) assert.ok(ready.layout.includes(String(look)));
    answerGump(thief, ready.serial, ready.typeId, { button: 9, switches: [5], text: new Map() });
    assert.equal(thing.data['locked'], undefined, 'it opens');
    assert.ok(
      s.packets(thief, CONTAINER_OPEN).some((p) => p.readUInt32BE(1) === chest.serial),
      'and is shown to them',
    );

    // Opened, it is no chest for Magic Lock; and within seventy minutes it locks again, with new treasure.
    assert.deepEqual(s.cast(mage, SPELL.magicLock, chest), ['Target must be an unlocked chest.']);
    const taken = s.world.items.childrenOf(chest.serial).find((item) => item.itemId === GOLD)!;
    s.world.items.delete(taken);
    s.clock.advance(70 * 60 * 1000);
    assert.equal(thing.data['locked'], true, 'locked again');
    assert.ok(
      s.world.items.childrenOf(chest.serial).some((item) => item.itemId === GOLD),
      'with gold again',
    );
  });

  test('a serpent pillar carries a ship whose crew says its word to the far sea, with all aboard', async () => {
    const { s, at } = await decorated(
      [
        list('SerpentPillar', 0x233f, [[46, 40, -5]], {
          params: { Word: 'doracron', DestStart: '(20, 20)', DestEnd: '(25, 25)' },
        }),
      ],
      true,
    );
    const pillar = at(46, 40)[0]!;
    assert.equal(s.scripts.thing(pillar).kind, 'serpent pillar');
    const captain = s.person(1, 'Captain', 40, 50);
    const deed = s.scripts.being(captain).give('small ship deed', 1)!;
    s.scripts.use(captain, s.world.items.get(deed.serial)!);
    s.pick(captain, { x: 40, y: 40 });
    const ship = [...s.world.houses.values()][0]!;
    const plank = s.world.items.get(
      (s.world.scriptData.get('boats')?.get(`boat:${ship.serial}`) as { planks: number[] })
        .planks[0]!,
    )!;

    // Ashore, the word does nothing.
    const ashore = s.person(2, 'Ashore', 44, 46);
    s.scripts.heard(ashore, 'doracron');
    assert.deepEqual([ship.x, ship.y], [40, 40]);

    const watcher = s.person(3, 'Watcher', 56, 56);
    s.world.relocate(captain, { x: 41, y: 41, z: ship.z });
    s.scripts.heard(captain, 'not doracron');
    assert.deepEqual([ship.x, ship.y], [40, 40], 'the word alone');
    withLuck(0.5, () => s.scripts.heard(captain, 'Doracron'));
    assert.deepEqual([ship.x, ship.y], [22, 22], 'carried into the sea it leads to');
    assert.deepEqual([captain.x, captain.y], [23, 23], 'the captain aboard');
    const moved = s.world.items.get(plank.serial)!.place;
    assert.ok(moved.kind === 'world' && moved.x === 24 && moved.y === 22, 'and its plank');
    assert.ok(
      s.packets(watcher, 0x1d).some((p) => p.readUInt32BE(1) === ship.serial),
      'gone from the sight of one too far from where it went',
    );

    // A pillar staff have stilled only has the tillerman say so.
    const second = await decorated(
      [
        list('SerpentPillar', 0x233f, [[26, 22, -5]], {
          params: { Word: 'sueacron', DestStart: '(40, 40)', DestEnd: '(45, 45)' },
        }),
      ],
      true,
    );
    const sailor = second.s.person(1, 'Sailor', 30, 50);
    const another = second.s.scripts.being(sailor).give('small ship deed', 1)!;
    second.s.scripts.use(sailor, second.s.world.items.get(another.serial)!);
    second.s.pick(sailor, { x: 22, y: 22 });
    const boat = [...second.s.world.houses.values()][0]!;
    const stilled = second.s.scripts.thing(second.at(26, 22)[0]!);
    stilled.set('pillar', { ...(stilled.data['pillar'] as object), active: false });
    second.s.world.relocate(sailor, { x: 22, y: 22, z: boat.z });
    second.s.scripts.heard(sailor, 'sueacron');
    assert.deepEqual([boat.x, boat.y], [22, 22], 'not carried');
    assert.equal(
      second.s.clilocs(sailor).at(-1),
      502507,
      'Ar, Legend has it that these pillars are inactive!',
    );
  });

  test('a Malas mark container takes only runes, marking each for its hidden place; the locked one opens to Unlock and locks again', async () => {
    const { s, at } = await decorated([
      list('MarkContainer', 0x0e79, [[30, 30, 0, '(1006, 994, -70)']], {
        params: { TargetMap: 'Malas' },
      }),
      list('MarkContainer', 0x0e79, [[32, 30, 0, '(1076, 1244, -70)']], {
        params: { TargetMap: 'Malas', Locked: true },
      }),
      list('MarkContainer', 0x0eca, [[34, 30, 0, '(2333, 1501, -90)']], {
        params: { TargetMap: 'Malas', Bone: true },
      }),
    ]);
    // The test world has no client files: a pouch is a container, as the client's say.
    const traits = s.world.traits.bind(s.world);
    s.world.traits = (id: number) =>
      id === 0x0e79 ? { layer: 0, container: true, stackable: false } : traits(id);
    const [pouch, locked, bones] = [at(30, 30)[0]!, at(32, 30)[0]!, at(34, 30)[0]!];
    assert.equal(s.scripts.thing(pouch).kind, 'mark container');
    assert.equal(bones.itemId, 0x0eca);
    assert.equal(bones.hue, 1102, 'the bones are of their hue');
    assert.equal(s.scripts.thing(locked).data['locked'], true);

    const mage = s.person(1, 'Mage', 31, 31, { [MAGERY]: 100 });
    const put = (what: ItemRecord, into: ItemRecord): boolean => {
      lift(s.world, mage, what.serial, what.amount);
      drop(s.world, mage, what.serial, 0, 0, 0, into.serial);
      return (
        s.world.items.get(what.serial)?.place.kind === 'container' &&
        (s.world.items.get(what.serial)!.place as { parent: number }).parent === into.serial
      );
    };
    const runeOf = (): ItemRecord =>
      s.world.items.get(s.scripts.being(mage).give('recall rune', 1)!.serial)!;
    const rune = runeOf();
    assert.equal(put(rune, pouch), true, 'a rune goes in');
    assert.deepEqual(
      rune.data?.mark,
      { map: 3, x: 1006, y: 994, z: -70 },
      'marked for the hidden place',
    );
    assert.equal(rune.data?.name, 'strange location');
    const dagger = s.world.items.get(s.scripts.being(mage).give(0x0f52, 1)!.serial)!;
    assert.equal(put(dagger, pouch), false, 'nothing else does');

    const other = runeOf();
    assert.equal(put(other, locked), false, 'not into the locked one');
    assert.equal(other.data?.mark, undefined);
    assert.ok(s.told(mage).includes('It appears to be locked.'));
    s.cast(mage, SPELL.unlock, locked);
    assert.equal(s.scripts.thing(locked).data['locked'], undefined, 'Unlock opens it');
    assert.equal(put(other, locked), true);
    assert.deepEqual(other.data?.mark, { map: 3, x: 1076, y: 1244, z: -70 });
    s.clock.advance(4 * 60 * 1000);
    assert.equal(s.scripts.thing(locked).data['locked'], undefined, 'open a while yet');
    s.clock.advance(70 * 1000);
    assert.equal(s.scripts.thing(locked).data['locked'], true, 'locked again after five minutes');
    assert.equal(s.scripts.thing(locked).data['lockStrength'], -255, 'past picking');
  });
});
