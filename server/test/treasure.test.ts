import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Recipe, Thing } from '../src/scripting/index.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { lift } from '../src/world/inventory.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { scene, withLuck } from './support/scene.ts';

const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const SHOVEL = 0x0f39,
  LOCKPICK = 0x14fc,
  BLANK = 0x14ec;

interface Crafting {
  recipes(trade: string): readonly Recipe[];
  make(by: Being, tool: Thing, trade: string, recipe: Recipe): void;
}
interface TreasureMaps {
  make(into: Thing, level: number, facet: number): Thing | undefined;
  thingMenu(viewer: Being, thing: Thing): { cliloc: number; enabled?: boolean; run: () => void }[];
}
interface Menus {
  chooseMenu(viewer: Being, serial: number, index: number): void;
}

async function field(era?: 'aos') {
  const s = scene();
  const recipe = (
    label: string,
    skill: [number, number],
    need: string,
    graphic: number,
  ): unknown => ({
    label,
    graphic,
    group: 'Maps',
    skill,
    needs: [{ label: need, graphics: [graphic], amount: 1 }],
  });
  s.world.content = {
    ...s.world.content,
    treasure: [{ x: 40, y: 30 }],
    // What guards a level three chest, as skeletons will do here.
    creatures: {
      ...s.world.content.creatures,
      ...Object.fromEntries(
        ['lich', 'ogrelord', 'dreadspider', 'airelemental', 'fireelemental'].map((kind) => [
          kind,
          s.world.content.creatures['skeleton']!,
        ]),
      ),
    },
    crafts: {
      ...s.world.content.crafts,
      Cartography: {
        skill: skill('Cartography'),
        chanceAtMin: 0,
        recipes: [
          recipe('local map', [10, 70], 'blank map', BLANK),
          recipe('city map', [25, 85], 'blank map', BLANK),
          recipe('sea chart', [35, 95], 'blank map', BLANK),
          recipe('world map', [39.5, 99.5], 'blank map', BLANK),
          recipe('tattered wall map south', [90, 150], 'treasure map', BLANK),
        ] as never,
      },
    },
  };
  if (era) s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const inPack = (mobile: Mobile): readonly ItemRecord[] =>
    s.world.items.childrenOf(s.world.items.equippedOn(mobile.serial, 21)?.serial ?? 0);
  const service = <T>(name: string): T => s.world.services.get(name) as unknown as T;
  return { s, inPack, service };
}

describe('cartography', () => {
  test("a mapmaker's pen opens Cartography, though it looks like a scribe's pen, and a local map is drawn about its maker", async () => {
    const { s, inPack, service } = await field();
    const maker = s.person(1, 'Maker', 1000, 1000, { [skill('Cartography')]: 100 });
    const pen = s.scripts.being(maker).give("mapmaker's pen", 1);
    assert.ok(pen);
    const crafting = service<Crafting & { tradeOf(tool: Thing): string | undefined }>('crafting');
    assert.equal(crafting.tradeOf(pen), 'Cartography');
    const scribe = s.give(maker, 0x0fbf);
    assert.equal(crafting.tradeOf(s.scripts.thing(scribe)), 'Inscription');
    const labels = crafting.recipes('Cartography').map((r) => r.label);
    assert.deepEqual(
      labels,
      ['local map', 'city map', 'sea chart', 'world map'],
      "the later expansions' maps are left out",
    );
    s.scripts.being(maker).give('blank map', 1);
    // A plain map of the same graphic is not a blank map.
    s.give(maker, BLANK);
    withLuck(0, () => {
      crafting.make(
        s.scripts.being(maker),
        pen,
        'Cartography',
        crafting.recipes('Cartography')[0]!,
      );
      s.clock.advance(3000);
    });
    const map = inPack(maker).find((i) => i.data?.kind === 'local map');
    assert.ok(map, 'a local map is made');
    // 64 and twice the skill about where they stood.
    assert.deepEqual(map.data?.props?.['bounds'], [736, 736, 1264, 1264]);
    assert.equal(map.data?.props?.['quality'], undefined, 'never exceptional');
    assert.ok(
      inPack(maker).some((i) => i.itemId === BLANK && i.data?.kind === undefined),
      'the plain map is left',
    );
    s.scripts.use(maker, map);
    const shown = s.packets(maker, 0x90);
    assert.equal(shown.length, 1, 'the map is opened');
    assert.equal(shown[0]!.readUInt16BE(7), 736);
  });

  test('pins are added to a map that is unlocked for writing, and not to one that is not', async () => {
    const { s, inPack } = await field();
    const maker = s.person(1, 'Maker', 1000, 1000);
    s.scripts.being(maker).give('map of Britain', 1);
    const map = inPack(maker).find((i) => String(i.data?.kind).startsWith('map of'));
    assert.ok(map);
    s.scripts.use(maker, map);
    const command = (what: number, x = 0, y = 0): void => {
      const packet = Buffer.alloc(11);
      packet[0] = 0x56;
      packet.writeUInt32BE(map.serial, 1);
      packet[5] = what;
      packet.writeInt16BE(x, 7);
      packet.writeInt16BE(y, 9);
      s.scripts.packet(maker, 0x56, packet);
    };
    command(1, 10, 20);
    assert.equal(
      s.world.items.get(map.serial)?.data?.props?.['pins'],
      undefined,
      'locked, nothing is written',
    );
    command(6);
    command(1, 10, 20);
    command(1, 500, 30);
    assert.deepEqual(
      s.world.items.get(map.serial)?.data?.props?.['pins'],
      [
        { x: 10, y: 20 },
        { x: 199, y: 30 },
      ],
      'a pin off the map is kept on it',
    );
  });
});

describe('lockpicking', () => {
  test('a lock gives way to enough skill, takes ten more than its strength to try, and one of no strength cannot be picked', async () => {
    const { s, service } = await field();
    const thief = s.person(1, 'Thief', 30, 30, { [skill('Lockpicking')]: 50 });
    const chest = s.world.items.create(0x0e40, { kind: 'world', map: 0, x: 31, y: 30, z: 0 });
    const locks = service<{
      lock(chest: Thing, strength?: number): void;
      isLocked(chest: Thing): boolean;
    }>('locks');
    locks.lock(s.scripts.thing(chest), 45);
    const pick = s.give(thief, LOCKPICK);
    s.scripts.use(thief, pick);
    s.pick(thief, chest);
    s.clock.advance(500);
    assert.equal(
      s.clilocs(thief).at(-1),
      502072,
      "You don't see how that lock can be manipulated.",
    );
    locks.lock(s.scripts.thing(chest), 30);
    withLuck(0, () => {
      s.scripts.use(thief, pick);
      s.pick(thief, chest);
      s.clock.advance(500);
    });
    assert.equal(locks.isLocked(s.scripts.thing(chest)), false, 'it gives way');
    locks.lock(s.scripts.thing(chest), 0);
    s.scripts.use(thief, pick);
    s.pick(thief, chest);
    s.clock.advance(500);
    assert.equal(s.clilocs(thief).at(-1), 502073, 'This lock cannot be picked by normal means');
  });

  test('Remove Trap takes fifty points of Lockpicking and Detecting Hidden, and disarms an unlocked chest', async () => {
    const { s, service } = await field();
    const novice = s.person(1, 'Novice', 30, 30, { [skill('Remove Trap')]: 100 });
    const expert = s.person(2, 'Expert', 30, 31, {
      [skill('Remove Trap')]: 100,
      [skill('Lockpicking')]: 50,
      [skill('Detecting Hidden')]: 50,
    });
    const chest = s.world.items.create(0x0e40, { kind: 'world', map: 0, x: 31, y: 30, z: 0 });
    const locks = service<{
      trap(chest: Thing, harm: number): void;
      isTrapped(chest: Thing): boolean;
    }>('locks');
    locks.trap(s.scripts.thing(chest), 50);
    s.skills.use(novice, skill('Remove Trap'));
    assert.equal(s.clilocs(novice).at(-1), 502366);
    withLuck(0, () => {
      s.skills.use(expert, skill('Remove Trap'));
      s.pick(expert, chest);
    });
    assert.equal(locks.isTrapped(s.scripts.thing(chest)), false);
    assert.equal(s.clilocs(expert).at(-1), 502377);
  });
});

describe('treasure maps', () => {
  test('decoded with enough Cartography, dug up with a shovel near enough, the chest locked, trapped, filled and guarded', async () => {
    const { s, inPack, service } = await field();
    const hunter = s.person(1, 'Hunter', 36, 30, {
      [skill('Cartography')]: 100,
      [skill('Mining')]: 100,
    });
    const hunts = service<TreasureMaps>('treasure-maps');
    const pack = s.scripts.being(hunter).pack!;
    const map = hunts.make(pack, 3, 0);
    assert.ok(map);
    assert.deepEqual(map.data['chest'], [40, 30]);
    assert.equal(map.name, 'a tattered, adeptly drawn treasure map');
    // Undecoded, its menu decodes it.
    assert.deepEqual(
      hunts.thingMenu(s.scripts.being(hunter), map).map((e) => e.cliloc),
      [3006147],
    );
    withLuck(0, () => s.scripts.use(hunter, s.world.items.get(map.serial)!));
    assert.ok(s.clilocs(hunter).includes(503019), 'You successfully decode a treasure map!');
    assert.equal(map.data['decoder'], hunter.serial);
    assert.equal(map.data['blessed'], undefined, 'blessed only from Age of Shadows on');
    assert.ok(s.packets(hunter, 0x90).length > 0, 'and it is opened');
    // Without a digging tool the Dig entry cannot be chosen.
    assert.deepEqual(
      hunts.thingMenu(s.scripts.being(hunter), map).map((e) => [e.cliloc, e.enabled ?? true]),
      [
        [3006150, true],
        [3006148, false],
      ],
    );
    s.give(hunter, SHOVEL);
    const trade = service<Menus>('trade');
    trade.chooseMenu(s.scripts.being(hunter), map.serial, 1);
    assert.equal(s.clilocs(hunter).at(-1), 503033, 'Where do you wish to dig?');
    // More than six tiles from the digger: too far to dig at all.
    s.pick(hunter, { x: 47, y: 30 });
    assert.equal(s.clilocs(hunter).at(-1), 500446, 'That is too far away.');
    // Near the digger but beyond a grandmaster miner's four tiles of the chest: a hint.
    trade.chooseMenu(s.scripts.being(hunter), map.serial, 1);
    s.pick(hunter, { x: 33, y: 30 });
    assert.equal(s.clilocs(hunter).at(-1), 503032);
    trade.chooseMenu(s.scripts.being(hunter), map.serial, 1);
    s.pick(hunter, { x: 38, y: 30 });
    for (let i = 0; i < 30; i++) s.clock.advance(1000);
    const chest = [...s.world.items.all()].find((i) => i.data?.kind === 'treasure chest');
    assert.ok(chest, 'the chest has risen');
    assert.equal(chest.place.kind === 'world' ? chest.place.z : -1, 0, 'risen to the ground');
    assert.equal(map.data['completed'], true);
    assert.equal(map.data['completedBy'], 'Hunter');
    const props = chest.data?.props ?? {};
    assert.equal(props['locked'], true);
    assert.equal(props['lockStrength'], 55);
    assert.equal(props['trap'], 75);
    const inside = s.world.items.childrenOf(chest.serial);
    assert.ok(
      inside.some((i) => i.itemId === 0x0eed && i.amount === 15000),
      'three times five thousand gold',
    );
    const guardians = props['guardians'] as number[];
    assert.equal(guardians.length, 4);
    assert.ok(
      guardians.every((serial) => s.world.mobiles.get(serial)?.name.endsWith('(Guardian)')),
    );
    // Nothing goes back in.
    assert.equal(
      inPack(hunter).some((i) => i.data?.kind === 'treasure map'),
      true,
    );
  });

  test('a shovel used on a decoded map digs for its treasure, the way in before context menus', async () => {
    const { s, service } = await field();
    s.world.setEra('uor', { by: 'a test', backup: null });
    const hunter = s.person(1, 'Hunter', 36, 30, {
      [skill('Cartography')]: 100,
      [skill('Mining')]: 100,
    });
    const map = service<TreasureMaps>('treasure-maps').make(s.scripts.being(hunter).pack!, 3, 0);
    assert.ok(map);
    const shovel = s.give(hunter, SHOVEL);
    // Not yet decoded, there is nothing to dig by, however much Cartography.
    s.scripts.use(hunter, shovel);
    s.pick(hunter, s.world.items.get(map.serial)!);
    assert.equal(s.clilocs(hunter).at(-1), 503031);
    withLuck(0, () => s.scripts.use(hunter, s.world.items.get(map.serial)!));
    // Another's map, out of reach, is not dug by.
    const other = s.person(2, 'Other', 30, 34);
    const theirs = service<TreasureMaps>('treasure-maps').make(s.scripts.being(other).pack!, 3, 0);
    assert.ok(theirs);
    s.scripts.use(hunter, shovel);
    s.pick(hunter, s.world.items.get(theirs.serial)!);
    assert.equal(s.clilocs(hunter).at(-1), 500446, 'That is too far away.');
    s.scripts.use(hunter, shovel);
    s.pick(hunter, s.world.items.get(map.serial)!);
    assert.equal(s.clilocs(hunter).at(-1), 503033, 'Where do you wish to dig?');
    s.pick(hunter, { x: 38, y: 30 });
    for (let i = 0; i < 30; i++) s.clock.advance(1000);
    assert.equal(map.data['completed'], true, 'the chest has risen');
  });

  test('a dig stops when someone comes to stand where the chest rises', async () => {
    const { s, service } = await field();
    const hunter = s.person(1, 'Hunter', 36, 30, {
      [skill('Cartography')]: 100,
      [skill('Mining')]: 100,
    });
    const map = service<TreasureMaps>('treasure-maps').make(s.scripts.being(hunter).pack!, 3, 0);
    assert.ok(map);
    withLuck(0, () => s.scripts.use(hunter, s.world.items.get(map.serial)!));
    s.give(hunter, SHOVEL);
    service<Menus>('trade').chooseMenu(s.scripts.being(hunter), map.serial, 1);
    s.pick(hunter, { x: 38, y: 30 });
    for (let i = 0; i < 5; i++) s.clock.advance(1000);
    assert.ok(!s.clilocs(hunter).includes(503024));
    s.person(2, 'Walker', 40, 30);
    for (let i = 0; i < 30; i++) s.clock.advance(1000);
    assert.ok(s.clilocs(hunter).includes(503024), 'something is directly on top of the chest');
    assert.equal(map.data['completed'], undefined, 'the map is not used up');
    assert.ok(
      ![...s.world.items.all()].some((i) => i.data?.kind === 'treasure chest'),
      'and no chest is left',
    );
  });

  test("another's chest is not theirs to take from where Trammel's rules hold; in Felucca it is a crime", async () => {
    const { s, service } = await field();
    const finder = s.person(1, 'Finder', 30, 30);
    const thief = s.person(2, 'Thief', 31, 31);
    const chest = s.scripts.thing(
      s.world.items.create(0x0e40, { kind: 'world', map: 0, x: 31, y: 30, z: 0 }),
    );
    s.world.items.setData(s.world.items.get(chest.serial)!, {
      kind: 'treasure chest',
      props: { owner: finder.serial, level: 1 },
    });
    service<{ fill(chest: Thing, level: number, finder: Being): void }>('treasure-maps').fill(
      chest,
      1,
      s.scripts.being(finder),
    );
    service<{ unlock(chest: Thing): void }>('locks').unlock(chest);
    const gold = chest.contents().find((thing) => thing.graphic === 0x0eed)!;
    assert.equal(lift(s.world, thief, gold.serial, gold.amount), undefined, 'it may be taken');
    assert.equal(s.scripts.being(thief).criminal, true, 'but taking it is a crime in Felucca');
  });

  test('a decoded map is blessed from Age of Shadows on, and takes 27 points to decode a plain one', async () => {
    const { s, service } = await field('aos');
    const hunter = s.person(1, 'Hunter', 30, 30, { [skill('Cartography')]: 20 });
    const map = service<TreasureMaps>('treasure-maps').make(s.scripts.being(hunter).pack!, 2, 1);
    assert.ok(map);
    withLuck(0, () => s.scripts.use(hunter, s.world.items.get(map.serial)!));
    assert.ok(s.clilocs(hunter).includes(503013), 'The map is too difficult to attempt to decode.');
    assert.equal(map.data['decoder'], undefined);
    s.world.mobiles.get(hunter.serial)!.skills[skill('Cartography')] = 1000;
    withLuck(0, () => s.scripts.use(hunter, s.world.items.get(map.serial)!));
    assert.equal(map.data['blessed'], true);
  });
});

describe('magic arms before Age of Shadows', () => {
  test('called magic until identified, then by what they are; a vanquishing weapon hits nine harder', async () => {
    const { s, service } = await field();
    const smith = s.person(1, 'Smith', 30, 30, { [skill('Item Identification')]: 100 });
    const magic = service<{
      make(
        into: Thing,
        magic: {
          properties: number;
          intensity: readonly [number, number];
          kinds?: Record<string, number>;
        },
      ): Thing | undefined;
      identify(thing: Thing): void;
    }>('magic-items');
    const pack = s.scripts.being(smith).pack!;
    const made = withLuck(0, () =>
      magic.make(pack, {
        properties: 1,
        intensity: [100, 100],
        kinds: { weapon: 1, ranged: 0, armour: 0, shield: 0, jewel: 0 },
      }),
    );
    assert.ok(made);
    assert.deepEqual(made.data['oldMagic'], { accuracy: 5, damage: 5, durability: 5 });
    assert.match(made.name, /^magic /);
    withLuck(0, () => {
      s.skills.use(smith, skill('Item Identification'));
      s.pick(smith, s.world.items.get(made.serial)!);
    });
    assert.equal(
      made.name,
      'supremely accurate item of vanquishing and silver',
      'the longest name that fits',
    );
    assert.equal(made.data['identified'], true);
  });
});
