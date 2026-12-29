import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Recipe, Thing } from '../src/scripting/index.ts';
import type { CraftTrade } from '../src/world/content.ts';
import type { EraKey } from '../src/world/eras.ts';
import { HouseSystem } from '../src/world/houses.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { MultiData } from '../src/world/multis.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { ADDONS } from '../scripts/game/housing/addons.ts';
import { scene, withLuck, type Scene } from './support/scene.ts';
import { DOOR_CLOSED, SIGN, buildMultiFiles, testTerrain } from './support/terrain.ts';
import { answerGump } from '../src/world/interaction.ts';

/**
 * The second pass's hand-offs to crafting, housing and the law: the trades' exceptional chance offered to bulk
 * orders (and held to 1 at just the most skill; a tinker's sixty points less before Mondain's Legacy); the
 * smith's window offering SMELT ITEM; a made runebook blessed and of its weight; the King's Collection instruments'
 * deeds and their recipes; an axe carving a body; before Age of Shadows a house's door unlocked with its key, and
 * the locks changed leaving it so; a book's Set Access; who secured a container; and a thief fair game to those they
 * stole from until they die.
 */

const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const [SMITH, TINKER, CARPENTRY, MUSIC, INSCRIPTION] = [
  skill('Blacksmithy'),
  skill('Tinkering'),
  skill('Carpentry'),
  skill('Musicianship'),
  skill('Inscription'),
];
const [ANVIL, FORGE, TONGS, TINKER_TOOLS, SAW, PEN, HATCHET] = [
  0x0faf, 0x0fb1, 0x0fbb, 0x1eb8, 0x1034, 0x0fbf, 0x0f43,
];
const [KATANA, INGOTS, BOARDS, CLOTH, BLANK, CORPSE, HIDES, BOOK, CHEST] = [
  0x13ff, 0x1bf2, 0x1bd7, 0x1766, 0x0ef3, 0x2006, 0x1079, 0x0ff1, 0x0e42,
];

const CRAFTS: Record<string, CraftTrade> = {
  Blacksmithy: {
    skill: SMITH,
    chanceAtMin: 0,
    recipes: [
      {
        label: 'katana',
        graphic: KATANA,
        group: 'Bladed',
        skill: [44.1, 94.1],
        needs: [{ label: 'iron ingot', graphics: [INGOTS], amount: 8 }],
      },
    ],
  },
  Tinkering: {
    skill: TINKER,
    chanceAtMin: 0.5,
    recipes: [
      {
        label: "tinker's tools",
        graphic: TINKER_TOOLS,
        group: 'Tools',
        skill: [10, 60],
        needs: [{ label: 'iron ingot', graphics: [INGOTS], amount: 2 }],
      },
    ],
  },
  Carpentry: { skill: CARPENTRY, chanceAtMin: 0.5, recipes: [] },
};

interface Crafting {
  recipes(trade: string): readonly Recipe[];
  make(by: Being, tool: Thing, trade: string, recipe: Recipe): void;
  exceptionalChance(by: Being, trade: string, recipe: Recipe): number;
}

async function world(era: EraKey) {
  const s = scene();
  s.world.content = {
    ...s.world.content,
    crafts: { ...s.world.content.crafts, ...CRAFTS },
  } as typeof s.world.content;
  if (era !== 'lbr') s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  s.clock.advance(100);
  s.world.items.create(ANVIL, { kind: 'world', map: 0, x: 31, y: 30, z: 0 });
  s.world.items.create(FORGE, { kind: 'world', map: 0, x: 30, y: 32, z: 0 });
  const crafting = (): Crafting => s.world.services.get('crafting') as unknown as Crafting;
  const being = (m: Mobile): Being => s.scripts.being(m);
  const recipe = (trade: string, label: string): Recipe | undefined =>
    crafting()
      .recipes(trade)
      .find((one) => one.label === label);
  const make = (m: Mobile, tool: ItemRecord, trade: string, label: string, luck: number) => {
    const by = being(m);
    const before = new Set(by.pack!.contents().map((one) => one.serial));
    const found = recipe(trade, label);
    assert.ok(found, `no recipe for ${label}`);
    withLuck(luck, () => {
      crafting().make(by, s.scripts.thing(tool), trade, found);
      s.clock.advance(2600);
    });
    return by.pack!.contents().find((one) => !before.has(one.serial));
  };
  return { s, crafting, being, recipe, make };
}

const near = (actual: number, expected: number, what: string): void =>
  assert.ok(Math.abs(actual - expected) < 1e-9, `${what}: ${actual}, not ${expected}`);

describe("the trades' exceptional chance, for bulk orders", () => {
  test('a smith: the chance of making it uncapped, less sixty at 95 and under to forty-five at a hundred; sure and no more at just the most', async () => {
    const { s, crafting, being, recipe } = await world('lbr');
    const katana = recipe('Blacksmithy', 'katana')!;
    const at = (points: number): number => {
      const smith = s.person(10 + points, 'Smith', 30, 30, { [SMITH]: points });
      return crafting().exceptionalChance(being(smith), 'Blacksmithy', katana);
    };
    // A grandmaster: (100 - 44.1) / 50 = 1.118, less 0.45.
    near(at(100), 1.118 - 0.45, 'at 100');
    // At 95: 1.018 less 0.6.
    near(at(95), 1.018 - 0.6, 'at 95');
    // At just 94.1, the most the katana asks: held to 1 there, less 0.6.
    near(at(94.1), 0.4, 'at the most');
    // Below the least: no chance.
    assert.ok(at(40) <= 0, 'below the least');
  });

  test("a tinker's is sixty points less before Mondain's Legacy, sixty to forty-five from it", async () => {
    for (const era of ['lbr', 'aos', 'ml'] as const) {
      const { s, crafting, being, recipe } = await world(era);
      const tinker = s.person(1, 'Tim', 30, 30, { [TINKER]: 100 });
      // 0.5 + 90 / 50 x 0.5 = 1.4.
      near(
        crafting().exceptionalChance(
          being(tinker),
          'Tinkering',
          recipe('Tinkering', "tinker's tools")!,
        ),
        era === 'ml' ? 1.4 - 0.45 : 1.4 - 0.6,
        era,
      );
    }
  });

  test('nothing for what is never exceptional', async () => {
    const { s, crafting, being, recipe } = await world('hs');
    const carpenter = s.person(1, 'Cal', 30, 30, { [CARPENTRY]: 100, [MUSIC]: 50 });
    assert.equal(
      crafting().exceptionalChance(
        being(carpenter),
        'Carpentry',
        recipe('Carpentry', 'cello deed')!,
      ),
      0,
    );
  });
});

describe("the smith's window and the scribe's runebook", () => {
  test("a smith's window offers SMELT ITEM, before Age of Shadows and after", async () => {
    for (const era of ['lbr', 'aos', 'ej'] as const) {
      const { s } = await world(era);
      const smith = s.person(1, 'Smith', 30, 30, { [SMITH]: 100 });
      s.scripts.use(smith, s.give(smith, TONGS));
      const layout = (s.packets(smith, 0xb0).at(-1)?.toString('latin1') ?? '').replace(/\0/g, '');
      assert.match(layout, /\b1044259\b/, `${era}: SMELT ITEM`);
    }
  });

  test('a runebook made is blessed, of three stones, one from Samurai Empire', async () => {
    for (const era of ['lbr', 'se'] as const) {
      const { s, being, make } = await world(era);
      const scribe = s.person(1, 'Ann', 30, 30, { [INSCRIPTION]: 100 });
      const pen = s.give(scribe, PEN);
      s.give(scribe, BLANK, 8);
      s.give(scribe, 0x1f4c, 1);
      s.give(scribe, 0x1f60, 1);
      being(scribe).pack!.add('recall rune', 1, { apart: true });
      const book = make(scribe, pen, 'Inscription', 'runebook', 0.9);
      assert.equal(book?.kind, 'runebook', era);
      assert.deepEqual([book?.data['blessed'], book?.weight], [true, era === 'se' ? 1 : 3], era);
    }
  });
});

describe("the King's Collection's instruments", () => {
  test("a carpenter makes their deeds from High Seas, unblessed, in the client's words", async () => {
    const before = await world('sa');
    assert.equal(before.recipe('Carpentry', 'cello deed'), undefined, 'not in Stygian Abyss');
    const { s, make, recipe } = await world('hs');
    for (const label of [
      'cello deed',
      'cow bell deed',
      'trumpet deed',
      'wall mounted bell south deed',
      'wall mounted bell east deed',
    ])
      assert.ok(recipe('Carpentry', label), label);
    const carpenter = s.person(1, 'Cal', 30, 30, { [CARPENTRY]: 100, [MUSIC]: 50 });
    const saw = s.give(carpenter, SAW);
    s.give(carpenter, BOARDS, 50);
    s.give(carpenter, CLOTH, 10);
    const deed = make(carpenter, saw, 'Carpentry', 'cello deed', 0.5);
    assert.equal(deed?.kind, 'cello deed');
    assert.deepEqual([deed?.data['cliloc'], deed?.data['blessed']], [1098390, undefined]);
  });

  test('each stands as one piece that plays, a wall mounted bell ten above the floor', () => {
    const of = (deed: string) => ADDONS.find((one) => one.deed === deed);
    assert.deepEqual(of('cello deed')?.parts, [{ what: 'cello component', dx: 0, dy: 0 }]);
    assert.deepEqual(of('wall mounted bell east deed')?.parts, [
      { what: 'wall mounted bell east component', dx: 0, dy: 0, dz: 10 },
    ]);
    assert.deepEqual(
      ['cello deed', 'cow bell deed', 'trumpet deed', 'wall mounted bell south deed'].map(
        (deed) => [of(deed)?.since, of(deed)?.blessed],
      ),
      [
        ['hs', false],
        ['hs', false],
        ['hs', false],
        ['hs', false],
      ],
    );
  });
});

describe('an axe on a body', () => {
  test('carves it as a blade does', async () => {
    const { s } = await world('lbr');
    const hunter = s.person(1, 'Hunter', 30, 30);
    const body = s.world.items.create(CORPSE, { kind: 'world', map: 0, x: 31, y: 30, z: 0 });
    s.scripts.thing(body).set('carves', { hides: 10 });
    s.scripts.use(hunter, s.give(hunter, HATCHET));
    s.pick(hunter, body);
    const skinned = s.world.items
      .childrenOf(body.serial)
      .filter((item) => item.itemId === HIDES)
      .reduce((sum, item) => sum + item.amount, 0);
    assert.equal(skinned, 10);
    assert.equal(s.clilocs(hunter).at(-1), 500471); // You skin it, and the hides are now in the corpse.
  });
});

// ---- houses ---------------------------------------------------------------------------------------------

interface Houses {
  doorKey(door: Thing): number | undefined;
  securedBy(thing: Thing): number | undefined;
  lockedAccess(by: Being, thing: Thing): boolean;
  thingMenu(viewer: Being, thing: Thing): { cliloc: number }[];
}

/** A stone-and-plaster house centred at 40, 40, its door at 40, 42, owned by the first person. */
/** The land, the house plans and the housing system, as the shard starts: before its scripts are read. */
function grounds(s: Scene): void {
  const terrain = testTerrain();
  s.world.tileData = terrain.data;
  s.world.map(0).tiles = terrain.tiles;
  const multis = buildMultiFiles();
  s.world.multis = MultiData.parse(multis.index, multis.data);
  s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
}

async function town(era?: EraKey) {
  const s = scene();
  if (era) s.world.setEra(era, { by: 'a test', backup: null });
  grounds(s);
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  s.world.traits = ((traits) => (graphic: number) =>
    graphic === CHEST ? { layer: 0, container: true, stackable: false } : traits(graphic))(
    s.world.traits.bind(s.world),
  );
  const owner = s.person(1, 'Owner', 40, 46);
  const deed = s.scripts.being(owner).give('stone-and-plaster house deed', 1)!;
  s.scripts.use(owner, s.world.items.get(deed.serial)!);
  s.pick(owner, { x: 40, y: 44 });
  const house = [...s.world.houses.values()][0]!;
  assert.ok(house, 'the house stands');
  const door = [...s.world.items.all()].find(
    (item) => item.itemId === DOOR_CLOSED && item.place.kind === 'world',
  )!;
  assert.ok(door, 'its door');
  const houses = () => s.world.services.get('houses') as unknown as Houses;
  return { s, owner, house, door, houses };
}

describe("a house's door and its key, before Age of Shadows", () => {
  test('the key unlocks the door for anyone, and locks it again; kept over a restart', async () => {
    const { s, owner, door, houses } = await town();
    const stranger = s.person(2, 'Stranger', 40, 43);
    const key = [...s.world.items.all()].find(
      (item) => item.data?.kind === 'house key' && s.world.items.rootOf(item)?.kind === 'mobile',
    )!;
    assert.equal(houses().doorKey(s.scripts.thing(door)), s.scripts.thing(key).data['keyValue']);
    s.scripts.use(stranger, door);
    assert.equal(s.clilocs(stranger).at(-1), 502503, 'That is locked.');
    s.world.relocate(owner, { map: 0, x: 40, y: 43, z: 0 });
    s.scripts.use(owner, key);
    assert.equal(s.clilocs(owner).at(-1), 501662, 'What shall I use this key on?');
    s.pick(owner, door);
    assert.equal(s.clilocs(owner).at(-1), 1048001, 'You unlock it.');
    const opens = (who: Mobile): boolean => {
      const was = s.scripts.engine.doorIsOpen(s.scripts.thing(door));
      s.clock.advance(1000);
      s.scripts.use(who, door);
      return s.scripts.engine.doorIsOpen(s.scripts.thing(door)) !== was;
    };
    assert.equal(opens(stranger), true, 'the stranger opens it');
    assert.equal(opens(stranger), true, 'and shuts it');
    const again = s.restart();
    grounds(again);
    await again.scripts.load(null);
    const back = again.enter(stranger.serial);
    const doorAgain = again.world.items.get(door.serial)!;
    again.clock.advance(1000);
    const was = again.scripts.engine.doorIsOpen(again.scripts.thing(doorAgain));
    again.scripts.use(back, doorAgain);
    assert.notEqual(
      again.scripts.engine.doorIsOpen(again.scripts.thing(doorAgain)),
      was,
      'still unlocked',
    );
    // Locked again with the key, it is shut to the stranger.
    const ownerBack = again.enter(owner.serial);
    again.world.relocate(ownerBack, { map: 0, x: 40, y: 43, z: 0 });
    again.scripts.use(ownerBack, again.world.items.get(key.serial)!);
    again.pick(ownerBack, doorAgain);
    assert.equal(again.clilocs(ownerBack).at(-1), 1048000, 'You lock it.');
    again.clock.advance(30_000);
    again.scripts.use(back, doorAgain);
    assert.equal(again.clilocs(back).at(-1), 502503);
  });

  test('the locks changed leave the door as it was; made public, its lock is taken off', async () => {
    const { s, owner, house, door, houses } = await town();
    const stranger = s.person(2, 'Stranger', 40, 43);
    const keyIn = (): ItemRecord =>
      [...s.world.items.all()].find(
        (item) => item.data?.kind === 'house key' && s.world.items.rootOf(item)?.kind === 'mobile',
      )!;
    s.world.relocate(owner, { map: 0, x: 40, y: 43, z: 0 });
    s.scripts.use(owner, keyIn());
    s.pick(owner, door);
    assert.equal(s.clilocs(owner).at(-1), 1048001, 'You unlock it.');
    const sign = [...s.world.items.all()].find(
      (item) => item.itemId === SIGN && item.place.kind === 'world',
    )!;
    const press = (button: number): void => {
      const [serial, open] = [...owner.gumps.entries()].at(-1) ?? [];
      assert.ok(serial !== undefined && open);
      answerGump(owner, serial, open.typeId, { button, switches: [], text: new Map() });
    };
    const useSign = (): void => {
      s.world.relocate(owner, { map: 0, x: 42, y: 44, z: 0 });
      s.scripts.use(owner, sign);
    };
    const before = houses().doorKey(s.scripts.thing(door));
    useSign();
    press(16); // Change the house locks
    assert.equal(s.clilocs(owner).at(-1), 501306);
    const after = houses().doorKey(s.scripts.thing(door));
    assert.notEqual(after, before, 'a new key');
    assert.equal(s.scripts.thing(keyIn()).data['keyValue'], after);
    s.clock.advance(1000);
    s.scripts.use(stranger, door);
    assert.notEqual(s.clilocs(stranger).at(-1), 502503, 'still unlocked to the stranger');
    useSign();
    press(17); // Declare this building to be public
    assert.equal(s.clilocs(owner).at(-1), 501886);
    assert.equal(houses().doorKey(s.scripts.thing(door)), undefined, 'no lock while public');
    assert.equal(s.scripts.thing(door).data['unlocked'], true, 'its lock taken off');
    assert.ok(house);
  });

  test('from Age of Shadows a house has no keys and its doors no lock', async () => {
    const { s, door, houses } = await town('aos');
    assert.equal(houses().doorKey(s.scripts.thing(door)), undefined);
  });
});

describe("a house's books and secures, from Age of Shadows", () => {
  test("a book locked down has Set Access, its owner's alone at first", async () => {
    const { s, owner, house, houses } = await town('aos');
    s.world.relocate(owner, { map: 0, x: 40, y: 40, z: 0 });
    const book = s.world.items.create(BOOK, { kind: 'world', map: 0, x: 41, y: 41, z: 0 });
    s.say(owner, 'I wish to lock this down');
    s.pick(owner, book);
    assert.notEqual(s.scripts.thing(book).data['lockedDown'], undefined, 'locked down');
    const friend = s.person(2, 'Friend', 40, 41);
    const data = s.world.scriptData.get('houses')?.get(`house:${house.serial}`) as {
      friends: number[];
    };
    s.world.setScriptData('houses', `house:${house.serial}`, { ...data, friends: [friend.serial] });
    const thing = s.scripts.thing(book);
    assert.ok(
      houses()
        .thingMenu(s.scripts.being(owner), thing)
        .some((entry) => entry.cliloc === 6203),
      'Set Access',
    );
    assert.equal(houses().lockedAccess(s.scripts.being(friend), thing), false);
    assert.equal(houses().lockedAccess(s.scripts.being(owner), thing), true);
    thing.set('access', 'friend');
    assert.equal(houses().lockedAccess(s.scripts.being(friend), thing), true);
  });

  test('a visitor may write in a locked-down book, by pen or by Inscription, only where the era lets them', async () => {
    const BLUE = 0x0ff2;
    interface Library {
      read(book: Thing): { author?: string | undefined; pages: string[][] } | undefined;
      open(book: Thing, by: Being): void;
      write(book: Thing, contents: { title: string; author: string; pages: string[][] }): void;
      request(
        by: Being,
        book: Thing,
        asked: { kind: 'pages'; pages: { page: number; lines: string[] }[] },
      ): void;
    }
    // Which of a red and a purple book take the visitor's pen, then their Inscription; and a friend's of the purple.
    const rules = {
      t2a: { pen: [true, true], skill: [true, true], friend: [true, true] },
      uor: { pen: [true, false], skill: [true, false], friend: [true, true] },
      lbr: { pen: [true, false], skill: [true, false], friend: [true, true] },
      aos: { pen: [false, false], skill: [false, false], friend: [false, false] },
      ml: { pen: [false, false], skill: [false, false], friend: [false, false] },
    } as const;
    for (const [era, rule] of Object.entries(rules) as [
      keyof typeof rules,
      (typeof rules)[keyof typeof rules],
    ][]) {
      const { s, owner, house } = await town(era);
      s.world.relocate(owner, { map: 0, x: 40, y: 40, z: 0 });
      const library = s.world.services.get('books') as unknown as Library;
      const lay = (graphic: number, x: number): ItemRecord => {
        const book = s.world.items.create(graphic, { kind: 'world', map: 0, x, y: 41, z: 0 });
        s.say(owner, 'I wish to lock this down');
        s.pick(owner, book);
        assert.notEqual(s.scripts.thing(book).data['lockedDown'], undefined, era);
        return book;
      };
      const books = [lay(BOOK, 41), lay(BLUE, 39)];
      const first = (book: ItemRecord): string =>
        library.read(s.scripts.thing(book))?.pages[0]?.[0] ?? '';
      const pen = (who: Mobile, book: ItemRecord): boolean => {
        library.request(s.scripts.being(who), s.scripts.thing(book), {
          kind: 'pages',
          pages: [{ page: 1, lines: [`by ${who.name}`] }],
        });
        return first(book) === `by ${who.name}`;
      };
      const copies = (who: Mobile, book: ItemRecord): boolean => {
        const own = s.give(who, BOOK);
        library.write(s.scripts.thing(own), { title: 'Mine', author: 'Me', pages: [['copied']] });
        s.clock.advance(11_000);
        withLuck(0, () => s.skills.use(who, INSCRIPTION));
        s.clock.advance(100);
        s.pick(who, own);
        withLuck(0, () => s.pick(who, book));
        s.clock.advance(100);
        const copied = first(book) === 'copied';
        assert.equal(s.clilocs(who).at(-1), copied ? 501618 : 501614, era);
        return copied;
      };
      const visitor = s.person(2, 'Visitor', 40, 41, { [INSCRIPTION]: 1000 });
      const friend = s.person(3, 'Friend', 40, 41);
      owner.skills[INSCRIPTION] = 1000;
      const data = s.world.scriptData.get('houses')?.get(`house:${house.serial}`) as object;
      s.world.setScriptData('houses', `house:${house.serial}`, {
        ...data,
        friends: [friend.serial],
      });
      // Opening a blank one makes its opener its author only where they may write in it.
      assert.deepEqual(
        books.map((book) => {
          library.open(s.scripts.thing(book), s.scripts.being(visitor));
          return library.read(s.scripts.thing(book))?.author === 'Visitor';
        }),
        rule.pen,
        `${era}: a blank book's author`,
      );
      assert.deepEqual(
        books.map((book) => pen(visitor, book)),
        rule.pen,
        `${era}: a visitor's pen`,
      );
      assert.deepEqual(
        books.map((book) => copies(visitor, book)),
        rule.skill,
        `${era}: a visitor's Inscription`,
      );
      assert.deepEqual(
        books.map((book) => pen(friend, book)),
        rule.friend,
        `${era}: a friend's pen`,
      );
      // Its owner writes in it whatever the era, and copies onto it until Publish 58.
      assert.equal(pen(owner, books[1]!), true, `${era}: its owner's pen`);
      s.world.relocate(owner, { map: 0, x: 40, y: 41, z: 0 });
      assert.equal(copies(owner, books[1]!), era !== 'ml', `${era}: its owner's Inscription`);
    }
  });

  test('who secured a container', async () => {
    const { s, owner, houses } = await town('aos');
    s.world.relocate(owner, { map: 0, x: 40, y: 40, z: 0 });
    const chest = s.world.items.create(CHEST, { kind: 'world', map: 0, x: 41, y: 41, z: 0 });
    const loose = s.world.items.create(CHEST, { kind: 'world', map: 0, x: 39, y: 41, z: 0 });
    s.say(owner, 'I wish to secure this');
    s.pick(owner, chest);
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(houses().securedBy(s.scripts.thing(chest)), owner.serial);
    assert.equal(houses().securedBy(s.scripts.thing(loose)), undefined);
  });
});

// ---- the law ------------------------------------------------------------------------------------------

interface Law {
  notoriety(viewer: Being, target: Being): number;
  permaFlag(thief: Being, victim: Being): void;
  permaFlagged(thief: Being): number[];
  pardon(serial: number): boolean;
}

describe('a thief, fair game to those they stole from', () => {
  test('grey to the victim alone, over a restart, until the thief dies: then a criminal', async () => {
    const s = scene();
    await s.scripts.load(null);
    const law = (on = s): Law => on.world.services.get('law') as unknown as Law;
    const thief = s.person(1, 'Thief', 30, 30);
    const victim = s.person(2, 'Victim', 31, 30);
    const other = s.person(3, 'Other', 32, 30);
    const seen = (on: typeof s, viewer: Mobile, target: Mobile): number =>
      law(on).notoriety(on.scripts.being(viewer), on.scripts.being(target));
    const innocent = seen(s, victim, thief);
    law().permaFlag(s.scripts.being(thief), s.scripts.being(victim));
    const attackable = seen(s, victim, thief);
    assert.notEqual(attackable, innocent, 'the victim sees the thief as fair game');
    assert.equal(seen(s, other, thief), innocent, 'nobody else does');
    assert.equal(seen(s, thief, victim), innocent, 'the victim is no less innocent');
    const again = s.restart();
    await again.scripts.load(null);
    const [t, v, o] = [thief, victim, other].map((one) => again.enter(one.serial)) as [
      Mobile,
      Mobile,
      Mobile,
    ];
    assert.equal(seen(again, v, t), attackable, 'kept over the restart');
    assert.equal(seen(again, o, t), innocent);
    again.combat.kill(t);
    assert.deepEqual(law(again).permaFlagged(again.scripts.being(t)), []);
    assert.equal(seen(again, v, t), seen(again, o, t), 'the victim sees them as anyone does');
    assert.equal(again.scripts.being(t).criminal, true, 'their body a criminal’s');
  });

  test('staff pardon clears it', async () => {
    const s = scene();
    await s.scripts.load(null);
    const law = s.world.services.get('law') as unknown as Law;
    const thief = s.person(1, 'Thief', 30, 30);
    const victim = s.person(2, 'Victim', 31, 30);
    law.permaFlag(s.scripts.being(thief), s.scripts.being(victim));
    assert.deepEqual(law.permaFlagged(s.scripts.being(thief)), [victim.serial]);
    law.pardon(thief.serial);
    assert.deepEqual(law.permaFlagged(s.scripts.being(thief)), []);
  });
});
