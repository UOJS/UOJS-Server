import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { UoClient } from '@uojs/client';
import { clientVersion, type ClientVersion } from '@uojs/protocol';
import { defaultConfig } from '../src/config.ts';
import { UoServer } from '../src/server.ts';
import { DEFAULT_MAPS, DEFAULT_START_CITIES } from '../src/world/definitions.ts';
import type { ServerServices } from '../src/scripting/runtime.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { spellsIn } from '../src/world/spellbook.ts';
import { scene, withLuck } from './support/scene.ts';
import { TEST_CITIES, TEST_MAPS, writeClientData } from './support/terrain.ts';

const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const GOLD = 0x0eed;
const BANDAGE = 0x0e21;
/** What piles up, as the client's data says: the test world has none. */
const STACKS = new Set([
  GOLD,
  BANDAGE,
  0x0f3f,
  0x1bf2,
  0x0f7a,
  0x0f7b,
  0x0f84,
  0x0f85,
  0x0f86,
  0x0f88,
  0x0f8c,
  0x0f8d,
]);
const SPELLBOOK = 0x0efa;
const KATANA = 0x13ff;
const BOW = 0x13b2;
const WOODEN_SHIELD = 0x1b7a;
const ROBE = 0x1f03;
const WIZARDS_HAT = 0x1718;
const BAG = 0x0e76;

type Made = { s: ReturnType<typeof scene>; m: Mobile };

/** A character just made, come into the world: as character creation tells the game of one. */
async function made(
  era: EraKey,
  data: {
    profession?: number;
    skills?: [string, number][];
    female?: boolean;
    shirtHue?: number;
    pantsHue?: number;
  } = {},
): Promise<Made> {
  const s = scene();
  Object.assign(s.world.map(0), { width: 7168, height: 4096 });
  for (const id of [3, 4]) {
    const map = DEFAULT_MAPS.find((one) => one.id === id)!;
    s.world.maps.set(id, { ...map, tiles: undefined });
  }
  const traits = s.world.traits.bind(s.world);
  s.world.traits = (graphic) =>
    STACKS.has(graphic) ? { ...traits(graphic), stackable: true } : traits(graphic);
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  const skills = data.skills ?? [];
  const m = s.person(
    1,
    'New',
    30,
    30,
    Object.fromEntries(skills.map(([name, points]) => [skill(name), points])),
  );
  m.record.female = m.female = data.female === true;
  // A new character's pack is empty.
  const pack = s.world.items.equippedOn(m.serial, 21)!;
  for (const item of s.world.items.childrenOf(pack.serial)) s.world.items.delete(item);
  s.world.events.emit('character.created', {
    serial: m.serial,
    name: m.name,
    account: 'new',
    profession: data.profession ?? 0,
    race: 'human',
    skills: skills.map(([name, points]) => [skill(name), points * 10]),
    shirtHue: data.shirtHue ?? 0,
    pantsHue: data.pantsHue ?? 0,
  });
  withLuck(0, () => s.world.events.emit('player.enter', { serial: m.serial, name: m.name }));
  return { s, m };
}

const wornOn = ({ s, m }: Made, layer: number): ItemRecord | undefined =>
  s.world.items.equippedOn(m.serial, layer);
const packed = ({ s, m }: Made): readonly ItemRecord[] =>
  s.world.items.childrenOf(s.world.items.equippedOn(m.serial, 21)!.serial);
const inPack = (kit: Made, graphic: number): ItemRecord | undefined =>
  packed(kit).find((item) => item.itemId === graphic);
const blessed = (item: ItemRecord | undefined): boolean =>
  (item?.data?.props?.['blessed'] ?? item?.data?.['blessed' as never]) === true;

describe('what a new character starts with', () => {
  test('everyone has a book, a thousand gold, a candle and a dagger, and is dressed in the hues chosen', async () => {
    const kit = await made('t2a', { shirtHue: 0x21, pantsHue: 5000 });
    for (const graphic of [0x0ff1, 0x0a28, 0x0f52])
      assert.ok(inPack(kit, graphic), graphic.toString(16));
    assert.equal(inPack(kit, GOLD)?.amount, 1000);
    const shirt = wornOn(kit, 5) ?? wornOn(kit, 17);
    assert.ok(shirt && [0x1517, 0x1efd, 0x1f7b].includes(shirt.itemId));
    assert.equal(shirt.hue, 0x21);
    // A man's trousers, long or short, of a dye tub's hue at most.
    const pants = wornOn(kit, 4);
    assert.ok(pants && [0x1539, 0x152e].includes(pants.itemId));
    assert.equal(pants.hue, 1001);
    const shoes = wornOn(kit, 3);
    assert.equal(shoes?.itemId, 0x170f);
    assert.ok(shoes.hue >= 1701 && shoes.hue <= 1754);
  });

  test('a woman wears a skirt or a kilt', async () => {
    const kit = await made('aos', { female: true });
    assert.ok([0x1516, 0x1537].includes(wornOn(kit, 23)?.itemId ?? 0));
    assert.equal(wornOn(kit, 4), undefined);
  });

  test("a mage's kit: reagents, three scrolls, a book of their spells in hand, a wizard's hat and a blue robe; then a sword to the pack, the hand being taken, and a shield on the arm", async () => {
    const kit = await made('t2a', {
      skills: [
        ['Magery', 50],
        ['Swordsmanship', 30],
        ['Parrying', 20],
      ],
    });
    const book = wornOn(kit, 1);
    assert.equal(book?.itemId, SPELLBOOK);
    assert.equal(spellsIn(book), 0x382a8c38n);
    assert.equal(wornOn(kit, 6)?.itemId, WIZARDS_HAT);
    const robe = wornOn(kit, 22);
    assert.equal(robe?.itemId, ROBE);
    assert.ok(robe.hue >= 1301 && robe.hue <= 1354);
    const bag = inPack(kit, BAG);
    assert.ok(bag);
    const reagents = kit.s.world.items.childrenOf(bag.serial);
    assert.equal(reagents.length, 8);
    assert.ok(reagents.every((pile) => pile.amount === 50));
    const scrolls = packed(kit).filter((item) => item.itemId >= 0x1f2d && item.itemId <= 0x1f44);
    assert.equal(scrolls.length, 3);
    assert.ok(inPack(kit, KATANA), 'the katana goes in the pack: the hand holds the book');
    assert.equal(wornOn(kit, 2)?.itemId, WOODEN_SHIELD);
  });

  test('before Age of Shadows what does not pile up is newbied; from it on, only the spellbook is blessed', async () => {
    const early = await made('t2a', {
      skills: [
        ['Magery', 50],
        ['Healing', 50],
      ],
    });
    assert.ok(blessed(wornOn(early, 22)), 'the robe');
    assert.ok(blessed(inPack(early, 0x0f52)), 'the dagger');
    assert.ok(!blessed(inPack(early, GOLD)), 'not the gold');
    assert.ok(!blessed(inPack(early, BANDAGE)), 'nor the bandages');
    const later = await made('aos', {
      skills: [
        ['Magery', 50],
        ['Healing', 50],
      ],
    });
    assert.ok(!blessed(wornOn(later, 22)));
    assert.ok(!blessed(inPack(later, 0x0f52)));
    assert.ok(blessed(wornOn(later, 1)), 'the spellbook');
  });

  test('a bow takes both hands: a sword after it goes in the pack', async () => {
    const kit = await made('aos', {
      skills: [
        ['Archery', 50],
        ['Swordsmanship', 50],
      ],
    });
    assert.equal(wornOn(kit, 2)?.itemId, BOW);
    assert.equal(inPack(kit, 0x0f3f)?.amount, 25);
    assert.equal(wornOn(kit, 1), undefined);
    assert.ok(inPack(kit, KATANA));
  });

  test('a tracker wears boots in place of shoes, with a skinning knife in hand', async () => {
    const kit = await made('aos', { skills: [['Tracking', 50]] });
    assert.equal(wornOn(kit, 3)?.itemId, 0x170b);
    assert.equal(wornOn(kit, 1)?.itemId, 0x0ec4);
    assert.ok(!packed(kit).some((item) => item.itemId === 0x170f));
  });

  test('a warrior has a leather tunic besides what their skills give', async () => {
    const kit = await made('aos', {
      profession: 1,
      skills: [
        ['Anatomy', 30],
        ['Healing', 30],
        ['Swordsmanship', 30],
        ['Tactics', 30],
      ],
    });
    assert.equal(wornOn(kit, 13)?.itemId, 0x13cc);
    assert.equal(wornOn(kit, 1)?.itemId, KATANA);
    assert.ok(packed(kit).filter((item) => item.itemId === KATANA).length === 1, "Tactics' katana");
    assert.equal(
      packed(kit)
        .filter((item) => item.itemId === BANDAGE)
        .reduce((sum, item) => sum + item.amount, 0),
      53,
    );
  });

  test('a necromancer is in leather of their hue with a bone helm and a bone harvester, their reagents and their book, and wears no shirt', async () => {
    const kit = await made('aos', { profession: 4 });
    assert.equal(wornOn(kit, 6)?.itemId, 0x1451);
    assert.equal(wornOn(kit, 1)?.itemId, 0x26bb);
    for (const [layer, graphic] of [
      [13, 0x13cc],
      [19, 0x13cd],
      [7, 0x13c6],
      [10, 0x13c7],
      [4, 0x13cb],
      [23, 0x1516],
    ] as const) {
      assert.equal(wornOn(kit, layer)?.itemId, graphic);
      assert.equal(wornOn(kit, layer)?.hue, 0x2c3);
    }
    assert.deepEqual([wornOn(kit, 3)?.itemId, wornOn(kit, 3)?.hue], [0x170d, 0x8fd]);
    assert.equal(wornOn(kit, 5), undefined);
    const book = inPack(kit, 0x2253);
    assert.ok(book && blessed(book));
    assert.equal(kit.s.world.items.childrenOf(inPack(kit, BAG)!.serial).length, 5);
  });

  test('a paladin is in ringmail with a broadsword, and has the Book of Chivalry', async () => {
    const kit = await made('aos', { profession: 5 });
    for (const [layer, graphic] of [
      [1, 0x0f5e],
      [6, 0x140a],
      [10, 0x1413],
      [19, 0x13ee],
      [13, 0x13ec],
      [4, 0x13f0],
      [3, 0x1711],
      [20, 0x1515],
      [17, 0x1541],
    ] as const)
      assert.equal(wornOn(kit, layer)?.itemId, graphic, `layer ${layer}`);
    assert.ok(inPack(kit, 0x2252));
  });

  test('a profession of a later era is none: a necromancer made before Age of Shadows is dressed as anyone', async () => {
    const kit = await made('t2a', { profession: 4 });
    assert.ok(wornOn(kit, 5) ?? wornOn(kit, 17));
    assert.equal(wornOn(kit, 6), undefined);
    assert.ok(!inPack(kit, 0x2253));
  });
});

describe('making a character', () => {
  let uoDataDir: string;
  let dataDir: string;
  let server: UoServer;
  const clients: UoClient[] = [];
  const make = async (
    account: string,
    options: Parameters<UoClient['createCharacter']>[0],
    version?: ClientVersion,
  ): Promise<Mobile> => {
    const client = new UoClient({ port: server.ctx.listenPort, timeoutMs: 20_000, version });
    clients.push(client);
    await client.login(account, 'secret');
    await client.createCharacter(options);
    const mobile = [...server.ctx.world.mobiles.values()].find(
      (one) => one.serial === client.player?.serial,
    );
    assert.ok(mobile);
    return mobile;
  };

  before(async () => {
    uoDataDir = await writeClientData();
    dataDir = await mkdtemp(join(tmpdir(), 'uojs-kits-'));
    server = await UoServer.create({
      ...defaultConfig,
      port: 0,
      dataDir,
      logLevel: 'silent',
      uoDataDir,
      maps: TEST_MAPS,
      startCities: TEST_CITIES,
    });
    await server.listen();
  });
  after(async () => {
    for (const client of clients) client.disconnect();
    await server.stop();
    await rm(uoDataDir, { recursive: true, force: true });
    await rm(dataDir, { recursive: true, force: true });
  });

  test('a man keeps the beard he chose; a woman has none', async () => {
    const man = await make('bearded', {
      name: 'Bearded',
      hair: { graphic: 0x203b, hue: 0x44e },
      beard: { graphic: 0x203e, hue: 0x44e },
    });
    const beard = server.ctx.world.items.equippedOn(man.serial, 16);
    assert.deepEqual([beard?.itemId, beard?.hue], [0x203e, 0x44e]);
    assert.equal(server.ctx.world.items.equippedOn(man.serial, 11)?.itemId, 0x203b);
    const woman = await make('beardless', {
      name: 'Beardless',
      female: true,
      beard: { graphic: 0x203e },
    });
    assert.equal(server.ctx.world.items.equippedOn(woman.serial, 16), undefined);
  });

  test("an elf asked for before Mondain's Legacy is made a human", async () => {
    const one = await make('elfish', { name: 'Elfish', race: 'elf' });
    assert.equal(one.body, 400);
    assert.equal(one.record.race, 'human');
  });

  test("from Mondain's Legacy an elf is made an elf, and kept one", async () => {
    const world = server.ctx.world;
    const was = world.era;
    world.setEra('ml', { by: 'a test', backup: null });
    try {
      const one = await make('elven', { name: 'Elven', race: 'elf', female: true });
      assert.deepEqual([one.body, one.race, one.record.race], [606, 'elf', 'elf']);
    } finally {
      world.setEra(was, { by: 'a test', backup: null });
    }
  });

  test("a mage is given a mage's four skills, whatever the client sends, and from Mondain's Legacy a human nothing for the twenty they count as having at anything", async () => {
    const world = server.ctx.world;
    const was = world.era;
    world.setEra('ej', { by: 'a test', backup: null });
    try {
      // As ClassicUO sends the Mage profession: three of its four skills, the "Evaluate
      // Intelligence" of the client's Prof.txt matching no skill it knows.
      const one = await make(
        'magely',
        {
          name: 'Magely',
          profession: 2,
          str: 25,
          dex: 20,
          int: 45,
          skills: [
            [skill('Magery'), 30],
            [skill('Meditation'), 30],
            [skill('Wrestling'), 30],
          ],
        },
        clientVersion(7, 0, 95, 0),
      );
      await new Promise((resolve) => setTimeout(resolve, 200));
      const chosen = Object.fromEntries(
        Object.entries(one.record.skills ?? {}).filter(([, points]) => points > 0),
      );
      assert.deepEqual(chosen, {
        [skill('Evaluating Intelligence')]: 300,
        [skill('Magery')]: 300,
        [skill('Wrestling')]: 300,
        [skill('Meditation')]: 300,
      });
      const pack = world.items.equippedOn(one.serial, 21)!;
      const graphics = world.items.childrenOf(pack.serial).map((item) => item.itemId);
      // A mage's bag of reagents and scrolls, but no smith's ingots, no bow, no lockpicks.
      assert.ok(graphics.includes(BAG));
      for (const graphic of [0x1bf2, 0x13b2, 0x14fc])
        assert.ok(!graphics.includes(graphic), `no ${graphic.toString(16)}`);
      assert.ok(graphics.length < 20, `a pack of ${graphics.length} things`);
    } finally {
      world.setEra(was, { by: 'a test', backup: null });
    }
  });

  test("from Mondain's Legacy a human whose choice of skills is refused is given nothing for the twenty they count as having at anything", async () => {
    const world = server.ctx.world;
    const was = world.era;
    world.setEra('ej', { by: 'a test', backup: null });
    try {
      // Ninety points among four skills, where a client of four starting skills spends 120.
      const one = await make(
        'unskilled',
        {
          name: 'Unskilled',
          str: 30,
          dex: 30,
          int: 30,
          skills: [
            [skill('Magery'), 30],
            [skill('Meditation'), 30],
            [skill('Wrestling'), 30],
          ],
        },
        clientVersion(7, 0, 95, 0),
      );
      await new Promise((resolve) => setTimeout(resolve, 200));
      assert.deepEqual(
        Object.values(one.record.skills ?? {}).filter((points) => points > 0),
        [],
      );
      const pack = world.items.equippedOn(one.serial, 21)!;
      const things = world.items.childrenOf(pack.serial).length;
      // A book, gold, a candle and a dagger: nothing for any skill.
      assert.equal(things, 4, `a pack of ${things} things`);
    } finally {
      world.setEra(was, { by: 'a test', backup: null });
    }
  });

  test('nobody but a ninja starts with Stealth', async () => {
    const one = await make('sneaky', {
      name: 'Sneaky',
      skills: [
        [skill('Stealth'), 50],
        [skill('Hiding'), 50],
        [skill('Tactics'), 20],
      ],
    });
    assert.equal(one.record.skills?.[skill('Stealth')], undefined);
    assert.equal(one.record.skills?.[skill('Hiding')], 500);
    // And comes into the world dressed, with what Hiding gives: a cloak.
    assert.equal(server.ctx.world.items.equippedOn(one.serial, 20)?.itemId, 0x1515);
  });
});

describe('where a new character starts', () => {
  /**
   * A character made on a new account, as the server makes one: kept, told of while not yet in the
   * world, then come into it. Where Trammel is open, so that they are young.
   */
  async function youngMade(
    era: EraKey,
    { young = true, race = 'human', maps = [1, 3, 4] } = {},
  ): Promise<Made> {
    const s = scene();
    for (const id of maps) {
      const map = DEFAULT_MAPS.find((one) => one.id === id)!;
      s.world.maps.set(id, { ...map, tiles: undefined });
    }
    s.world.setEra(era, { by: 'a test', backup: null });
    // The start cities a shard offers, as the server hands them to its scripts.
    s.scripts.attach({
      server: { cities: DEFAULT_START_CITIES } as unknown as ServerServices,
    });
    await s.scripts.load(null);
    s.world.remove(s.person(1, 'New', 30, 30));
    s.world.events.emit('character.created', {
      serial: 1,
      name: 'New',
      // One of no account is never young.
      account: young ? 'new' : '',
      profession: 0,
      race,
      skills: [],
    });
    const m = withLuck(0, () => s.enter(1));
    return { s, m };
  }
  const at = (kit: Made, young = true): number[] => {
    const service = kit.s.world.services.get('young') as unknown as {
      isYoung(who: unknown): boolean;
    };
    assert.equal(service.isYoung(kit.s.scripts.being(kit.m)), young, 'young or not');
    return [kit.m.map, kit.m.x, kit.m.y];
  };

  test("from Age of Shadows to Mondain's Legacy the young begin in Haven, by Uzeraan's Mansion, whatever city they chose", async () => {
    for (const era of ['aos', 'se'] as const) {
      assert.deepEqual(at(await youngMade(era)), [1, 3618, 2591], era);
    }
  });

  test("from Mondain's Legacy to High Seas, in New Haven", async () => {
    for (const era of ['ml', 'sa'] as const)
      assert.deepEqual(at(await youngMade(era)), [1, 3503, 2574], era);
  });

  test('from High Seas (Publish 70) the young begin in the city they chose, as anyone does', async () => {
    for (const era of ['hs', 'ej'] as const)
      assert.deepEqual(at(await youngMade(era)), [0, 30, 30], era);
  });

  test("before Age of Shadows the young go straight to the Haven of then, Buckler's Hideaway, whatever city they chose (Publish 5's offer of Haven); one not young begins in the city chosen", async () => {
    for (const era of ['uor', 'td', 'lbr'] as const) {
      assert.deepEqual(at(await youngMade(era)), [1, 3667, 2625], era);
      assert.deepEqual(at(await youngMade(era, { young: false }), false), [0, 30, 30], era);
    }
    // Young by Ilshenar alone, Trammel closed: Haven is on Felucca then, where they would not be
    // spared, so they begin in the city chosen.
    assert.deepEqual(at(await youngMade('lbr', { maps: [0, 2] })), [0, 30, 30]);
  });

  test("from Age of Shadows to Mondain's Legacy one not young begins in the city chosen", async () => {
    for (const era of ['aos', 'se'] as const)
      assert.deepEqual(at(await youngMade(era, { young: false }), false), [0, 30, 30], era);
  });

  test("from Mondain's Legacy to High Seas everyone begins in New Haven, whatever they chose (Publish 44)", async () => {
    for (const era of ['ml', 'sa'] as const)
      assert.deepEqual(at(await youngMade(era, { young: false }), false), [1, 3503, 2574], era);
  });

  test('from High Seas one not young begins in the city chosen too', async () => {
    assert.deepEqual(at(await youngMade('hs', { young: false }), false), [0, 30, 30]);
  });

  test('a gargoyle, young or not, is left in the Royal City where Ter Mur is open; where it is not, it goes to New Haven too', async () => {
    const open = await youngMade('sa', { young: false, race: 'gargoyle', maps: [1, 3, 4, 5] });
    assert.deepEqual(at(open, false), [0, 30, 30]);
    const shut = await youngMade('sa', { young: false, race: 'gargoyle' });
    assert.deepEqual(at(shut, false), [1, 3503, 2574]);
    // Young, the same: a young gargoyle stays in the Royal City, a young human still goes to New Haven.
    const youngGargoyle = await youngMade('sa', { race: 'gargoyle', maps: [1, 3, 4, 5] });
    assert.deepEqual(at(youngGargoyle), [0, 30, 30]);
    const youngHuman = await youngMade('sa', { maps: [1, 3, 4, 5] });
    assert.deepEqual(at(youngHuman), [1, 3503, 2574]);
  });
});
