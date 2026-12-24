import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Loot, Recipe, Thing, TooltipLine } from '../src/scripting/index.ts';
import { lootPack } from '../src/scripting/loot.ts';
import { atLeast, type EraKey } from '../src/world/eras.ts';
import { HouseSystem } from '../src/world/houses.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { MultiData } from '../src/world/multis.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { pileWeight, unitWeight, weightLimit } from '../src/world/weight.ts';
import { BOOK_OF_BUSHIDO, BOOK_OF_NINJITSU, SPELLBOOK } from '../src/world/spellbook.ts';
import { fill } from '../scripts/game/economy/commodity-deed.ts';
import { scene, withLuck } from './support/scene.ts';
import { SIGN, buildMultiFiles, testTerrain } from './support/terrain.ts';

/**
 * Mondain's Legacy's changes to the items and services there were already:
 * runic tools, magic shields, weight, potions, runebooks, wands, crafting,
 * houses, parties, Honor, plants, moongates and gathering, champion spawns,
 * factions, weapon special moves and the bola, loot scrolls, tooltips, bank
 * checks and commodity deeds. Each is tried in Mondain's Legacy and in the
 * era before it (Samurai Empire), where it must be as it was.
 */

const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const [SMITHING, ARMS_LORE, TAILORING, NINJITSU, BUSHIDO, SWORDS, TACTICS, WRESTLING] = [
  'Blacksmithy',
  'Arms Lore',
  'Tailoring',
  'Ninjitsu',
  'Bushido',
  'Swordsmanship',
  'Tactics',
  'Wrestling',
].map(skill) as [number, number, number, number, number, number, number, number];
const [MAGERY, MINING, FISHING] = ['Magery', 'Mining', 'Fishing'].map(skill) as [
  number,
  number,
  number,
];
const ANVIL = 0x0faf,
  FORGE = 0x0fb1,
  TONGS = 0x0fbb,
  INGOT = 0x1bf2,
  DAGGER = 0x0f52,
  BUCKLER = 0x1b73,
  PICKAXE = 0x0e86,
  POLE = 0x0dc0,
  KATANA = 0x13ff,
  BARDICHE = 0x0f4d,
  BOKUTO = 0x27a8,
  GOLD = 0x0eed;
const MOUNTAIN = 220;
const ANIMAL_FORM = 503;
const MAGIC_ARROW = 5;
const BOTH = ['se', 'ml'] as const;

interface Crafting {
  open(by: Being, tool: Thing): void;
  recipes(trade: string): readonly Recipe[];
  make(by: Being, tool: Thing, trade: string, recipe: Recipe): void;
  enhance(by: Being, tool: Thing, thing: Thing): void;
}
interface MagicItems {
  enchant(
    thing: Thing,
    kind: string,
    magic: NonNullable<Loot['magic']>,
    luck?: number,
    crafted?: boolean,
  ): void;
}
interface Potions {
  enhancement(who: Being): number;
}
interface Specials {
  choose(who: Being, index: number): void;
  chosen(who: Being): string | undefined;
  beforeSwing(attacker: Being, target: Being): void;
  landed(attacker: Being, target: Being, weapon: Being['weapon'], dealt: number): boolean;
}
interface Moves {
  formOf(who: Being): string | undefined;
}
interface Honor {
  damageBonus(attacker: Being, target: Being): number;
}
interface Virtues {
  award(who: Being, virtue: string, amount: number): boolean;
}
interface Parties {
  mayLoot(looter: Being, owner: number): boolean;
}
interface Tooltips {
  item(thing: Thing): TooltipLine[];
}

/** A world in an era, with the test map's terrain (water at 20, 10), and the weapons the tests fight with. */
async function world(era: EraKey) {
  const s = scene();
  const terrain = testTerrain();
  s.world.tileData = terrain.data;
  s.world.map(0).tiles = terrain.tiles;
  s.world.content = {
    ...s.world.content,
    weapons: new Map([
      ...s.world.content.weapons,
      [
        KATANA,
        {
          skill: SWORDS,
          damage: [10, 28],
          speed: 56,
          aos: { damage: [10, 14], speed: 46, abilities: ['DoubleStrike', 'ArmorIgnore'] },
        },
      ],
      [
        BARDICHE,
        {
          skill: SWORDS,
          damage: [5, 43],
          speed: 26,
          aos: { damage: [17, 18], speed: 28, abilities: ['ParalyzingBlow', 'Dismount'] },
        },
      ],
      [
        BOKUTO,
        {
          skill: SWORDS,
          damage: [9, 11],
          speed: 53,
          aos: { damage: [9, 11], speed: 53, abilities: ['Feint', 'NerveStrike'] },
        },
      ],
    ]),
  };
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const being = (mobile: Mobile): Being => s.scripts.being(mobile);
  const thing = (item: ItemRecord): Thing => s.scripts.thing(item);
  const service = <T>(name: string): T => s.world.services.get(name) as unknown as T;
  const packOf = (mobile: Mobile): ItemRecord => s.world.items.equippedOn(mobile.serial, 21)!;
  const hold = (mobile: Mobile, graphic: number, layer = 1): ItemRecord =>
    s.world.items.create(graphic, { kind: 'equipped', parent: mobile.serial, layer });
  return { s, being, thing, service, packOf, hold };
}

/** The lines of text of the last window someone was sent. */
function windowLines(s: ReturnType<typeof scene>, m: Mobile): string[] {
  const packet = s.packets(m, 0xb0).at(-1);
  assert.ok(packet, `${m.name} has been sent no window`);
  const length = packet.readUInt16BE(19);
  let at = 21 + length;
  const count = packet.readUInt16BE(at);
  at += 2;
  const lines: string[] = [];
  for (let i = 0; i < count; i++) {
    const size = packet.readUInt16BE(at);
    at += 2;
    let line = '';
    for (let c = 0; c < size; c++, at += 2) line += String.fromCharCode(packet.readUInt16BE(at));
    lines.push(line);
  }
  return lines;
}

/** Whether a loot line is had in an era. */
const inEra = (line: Loot, era: EraKey): boolean =>
  (line.since === undefined || atLeast(era, line.since)) &&
  (line.until === undefined || !atLeast(era, line.until));

/** A smithy: an anvil and a forge beside a master smith. */
async function smithy(era: EraKey, skills: Record<number, number> = {}) {
  const w = await world(era);
  const { s, being } = w;
  s.world.items.create(ANVIL, { kind: 'world', map: 0, x: 31, y: 30, z: 0 });
  s.world.items.create(FORGE, { kind: 'world', map: 0, x: 30, y: 32, z: 0 });
  const smith = s.person(1, 'Hob', 30, 30, { [SMITHING]: 100, ...skills });
  const crafting = w.service<Crafting>('crafting');
  const make = (tool: Thing, label: string, luck: number): void => {
    const recipe = crafting.recipes('Blacksmithy').find((r) => r.label === label);
    assert.ok(recipe, label);
    withLuck(luck, () => {
      crafting.make(being(smith), tool, 'Blacksmithy', recipe);
      s.clock.advance(2600);
    });
  };
  return { ...w, smith, crafting, make };
}

describe("runic tools and magic shields from Mondain's Legacy on", () => {
  test('a runic hammer is stronger: valorite from 85 to 100 in place of 50 to 100', async () => {
    // Where an intensity puts a property in its range, as the magic-items script scales it.
    const scaled = (percent: number, low: number, high: number): number =>
      low +
      Math.trunc(
        ((high - low) * percent * (10000 + Math.trunc(10000 / (Math.abs(high - low) + 1)))) /
          1000001,
      );
    for (const era of BOTH) {
      const { s, being, packOf, thing, make } = await smithy(era);
      const pack = thing(packOf(s.world.mobiles.get(1)!));
      pack.add('valorite runic hammer', 1);
      pack.add('valorite ingots', 20);
      const hammer = pack.contents().find((one) => one.kind === 'valorite runic hammer')!;
      being(s.world.mobiles.get(1)!).data['craft metal'] = 'valorite';
      // With the dice at nothing the first property is a hit area, at the least of the hammer's range.
      make(hammer, 'dagger', 0);
      const dagger = pack.contents().find((one) => one.graphic === DAGGER);
      const properties = (dagger?.data['properties'] ?? {}) as Record<string, number>;
      const least = era === 'ml' ? 85 : 50;
      assert.equal(properties['hitPhysicalArea'], scaled(least, 1, 25) * 2, era);
    }
  });

  test("a shield's third property is Reflect Physical where it was Hit Chance Increase", async () => {
    for (const era of BOTH) {
      const { s, packOf, thing, service } = await world(era);
      const m = s.person(1, 'Who', 30, 30);
      const shield = thing(s.give(m, BUCKLER));
      void packOf;
      // The fourth of seven (after Spell Channeling, Defense Chance and Lower Requirements).
      withLuck(0.5, () =>
        service<MagicItems>('magic-items').enchant(
          shield,
          'shield',
          { properties: 1, intensity: [100, 100] },
          0,
          true,
        ),
      );
      const properties = Object.keys((shield.data['properties'] ?? {}) as object);
      assert.deepEqual(properties, [era === 'ml' ? 'reflectPhysical' : 'hitChance'], era);
    }
  });
});

describe("weight from Mondain's Legacy on", () => {
  test("a player's own backpack holds 550 stones, and gold weighs a third as much", async () => {
    for (const era of BOTH) {
      const { s, packOf } = await world(era);
      const ml = era === 'ml';
      const m = s.person(1, 'Who', 30, 30);
      assert.equal(weightLimit(s.world, packOf(m)), ml ? 550 : 400, era);
      // A creature's pack, and a bag in the player's pack, are as they were.
      const beast = s.npcs.spawn('skeleton', { map: 0, x: 32, y: 30, z: 0 }, 0)!;
      const theirs = s.world.items.create(0x0e75, {
        kind: 'equipped',
        parent: beast.serial,
        layer: 21,
      });
      assert.equal(weightLimit(s.world, theirs), 400, era);
      const bag = s.give(m, 0x0e76);
      assert.equal(weightLimit(s.world, bag), 400, era);
      assert.equal(unitWeight(s.world, GOLD), ml ? 0.02 / 3 : 0.02, era);
      const gold = s.give(m, GOLD, 3000);
      assert.equal(pileWeight(s.world, gold), ml ? 20 : 60, era);
    }
  });
});

describe("potions from Mondain's Legacy on", () => {
  test("a player's Enhance Potions counts up to 50", async () => {
    for (const era of BOTH) {
      const { s, being, thing, hold, service } = await world(era);
      const m = s.person(1, 'Who', 30, 30);
      thing(hold(m, 0x108a, 8)).set('properties', { enhancePotions: 60 });
      assert.equal(service<Potions>('potions').enhancement(being(m)), era === 'ml' ? 50 : 60);
    }
  });

  test("an explosion potion's count begins after a second and goes a second and a quarter apart", async () => {
    for (const era of BOTH) {
      const { s, being } = await world(era);
      const m = s.person(1, 'Who', 30, 30);
      m.hits = m.hitsMax = 200;
      const potion = being(m).give('explosion potion', 1)!;
      s.scripts.use(m, s.world.items.get(potion.serial)!);
      s.clock.advance(4250);
      assert.equal(potion.exists, era === 'ml', `${era}: gone off at 3.75 seconds before`);
      s.clock.advance(750);
      assert.equal(potion.exists, false, `${era}: gone off at 4.75 seconds from it`);
    }
  });
});

describe("runebooks and wands from Mondain's Legacy on", () => {
  test('a runebook opens from three paces away, where it took one', async () => {
    for (const era of BOTH) {
      const { s } = await world(era);
      const m = s.person(1, 'Who', 30, 30);
      const book = s.scripts.createItem('runebook', { kind: 'world', map: 0, x: 33, y: 30, z: 0 })!;
      s.scripts.use(m, book);
      assert.equal(m.gumps.size, era === 'se' ? 0 : 1, `${era}: its window`);
      assert.equal(s.clilocs(m).includes(500446), era === 'se', `${era}: That is too far away.`);
    }
  });

  test('the six newer wands are made with up to 109 charges, and are the only wands found', async () => {
    for (const era of BOTH) {
      const { s, packOf } = await world(era);
      const ml = era === 'ml';
      const m = s.person(1, 'Who', 30, 30);
      const make = (kind: string): number =>
        withLuck(
          0.99,
          () =>
            s.scripts.createItem(kind, {
              kind: 'container',
              parent: packOf(m).serial,
              x: 1,
              y: 1,
            })!.data?.props?.['charges'] as number,
        );
      assert.equal(make('fireball wand'), ml ? 108 : 15, era);
      assert.equal(make('greater heal wand'), ml ? 108 : 5, era);
      assert.equal(make('clumsy wand'), 30, era);
      const found = lootPack('wands')
        .filter((line) => inEra(line, era))
        .flatMap((line) => line.item as string[]);
      assert.deepEqual(
        [...found].sort(),
        (ml
          ? [
              'magic arrow wand',
              'harm wand',
              'fireball wand',
              'lightning wand',
              'heal wand',
              'greater heal wand',
            ]
          : [
              'clumsy wand',
              'feeblemind wand',
              'weakness wand',
              'mana drain wand',
              'magic arrow wand',
              'harm wand',
              'fireball wand',
              'lightning wand',
              'heal wand',
              'greater heal wand',
            ]
        ).sort(),
        era,
      );
    }
  });
});

describe("crafting from Mondain's Legacy on", () => {
  test("an exceptional weapon hits a point harder for every twenty of its maker's Arms Lore, and armour resists as many points more", async () => {
    for (const era of BOTH) {
      const { s, packOf, thing, make } = await smithy(era, { [ARMS_LORE]: 100 });
      const ml = era === 'ml';
      const smith = s.world.mobiles.get(1)!;
      s.give(smith, INGOT, 100);
      const tongs = thing(s.give(smith, TONGS));
      make(tongs, 'dagger', 0);
      const pack = thing(packOf(smith));
      const dagger = pack.contents().find((one) => one.graphic === DAGGER)!;
      assert.equal(dagger.data['quality'], 'exceptional');
      const properties = (dagger.data['properties'] ?? {}) as Record<string, number>;
      assert.equal(properties['damageIncrease'], ml ? 5 : undefined, era);
      make(tongs, 'buckler', 0);
      const buckler = pack.contents().find((one) => one.graphic === BUCKLER)!;
      const resists = (buckler.data['resists'] ?? {}) as Record<string, number>;
      assert.equal(
        Object.values(resists).reduce((sum, n) => sum + n, 0),
        ml ? 20 : 15,
        era,
      );
    }
  });

  test('a tailor enhances, with coloured leather', async () => {
    for (const era of BOTH) {
      const { s, being, thing, service } = await world(era);
      const ml = era === 'ml';
      s.world.content = {
        ...s.world.content,
        crafts: {
          ...s.world.content.crafts,
          Tailoring: {
            skill: TAILORING,
            chanceAtMin: 0.5,
            recipes: [
              {
                label: 'leather gorget',
                graphic: 0x13c7,
                group: 'Leather Armor',
                skill: [0, 50],
                needs: [{ label: 'leather', graphics: [0x1081], amount: 4 }],
              },
            ],
          },
        },
      };
      await s.scripts.load(null);
      const tailor = s.person(1, 'Taylor', 30, 30, { [TAILORING]: 100 });
      const kit = thing(s.give(tailor, 0x0f9d));
      service<Crafting>('crafting').open(being(tailor), kit);
      // ENHANCE ITEM (1061001), in the window's layout.
      const layout = (s.packets(tailor, 0xb0).at(-1)?.toString('latin1') ?? '').replace(/\0/g, '');
      assert.equal(/ 1061001 /.test(layout), ml, era);
      const cloth = thing(s.give(tailor, 0x1766));
      service<Crafting>('crafting').enhance(being(tailor), kit, cloth);
      // You must select a special material... / You cannot enhance this type of item...
      assert.equal(s.clilocs(tailor).at(-1), ml ? 1061010 : 1061011, era);
    }
  });
});

describe("houses from Mondain's Legacy on", () => {
  async function town(era: EraKey) {
    const w = await world(era);
    const { s } = w;
    const { index, data } = buildMultiFiles();
    s.world.multis = MultiData.parse(index, data);
    s.world.map(0).tiles = undefined as never;
    s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
    await s.scripts.load(null);
    const settle = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));
    const owner = s.person(1, 'Owner', 40, 46);
    const bank = s.scripts.engine.showBankBox(s.scripts.being(owner));
    bank.add(GOLD, 60000);
    const tool = s.scripts.being(owner).give('house placement tool', 1)!;
    s.scripts.use(owner, s.world.items.get(tool.serial)!);
    const last = (): [number, number] => {
      const [serial, open] = [...owner.gumps.entries()].at(-1)!;
      return [serial, open.typeId];
    };
    s.answer(owner, ...last(), 1); // Classic Houses
    s.answer(owner, ...last(), 1); // the first: stone-and-plaster
    s.pick(owner, { x: 40, y: 44 });
    await settle();
    s.answer(owner, ...last(), 1); // Okay
    await settle();
    const house = [...s.world.houses.values()][0];
    assert.ok(house, 'the house stands');
    const key = `house:${house.serial}`;
    const stored = (): Record<string, unknown> =>
      s.world.scriptData.get('houses')?.get(key) as Record<string, unknown>;
    const store = (change: Record<string, unknown>): void =>
      s.world.setScriptData('houses', key, { ...stored(), ...change });
    const sign = [...s.world.items.all()].find(
      (item) => item.itemId === SIGN && item.place.kind === 'world',
    )!;
    return { ...w, settle, owner, house, stored, store, sign };
  }

  test('a house holds a fifth more (from High Seas two fifths), and a friend of it may be put out', async () => {
    for (const era of [...BOTH, 'hs'] as const) {
      const { s, owner, store, sign } = await town(era);
      const ml = era !== 'se';
      s.world.relocate(owner, { x: 42, y: 44, z: 0 });
      s.scripts.use(owner, sign);
      // The sign's STORAGE page (32): the most it holds, the most locked down, and how much more than it did.
      const [serial, open] = [...owner.gumps.entries()].at(-1)!;
      s.answer(owner, serial, open.typeId, 32);
      const lines = windowLines(s, owner);
      const most = { se: ['489', '244'], ml: ['20%', '586', '292'], hs: ['40%', '684', '341'] }[
        era
      ];
      assert.ok(
        most.every((one) => lines.includes(one)) && (ml || !lines.some((one) => one.endsWith('%'))),
        `${era}: ${lines.join(' | ')}`,
      );
      const friend = s.person(2, 'Friend', 41, 40);
      store({ friends: [friend.serial] });
      s.world.relocate(owner, { x: 40, y: 40, z: 0 });
      s.say(owner, 'remove thyself');
      s.pick(owner, friend);
      // The player has been ejected. / You cannot eject a friend of the house!
      assert.equal(s.clilocs(owner).at(-1), ml ? 1042840 : 501348, era);
    }
  });

  test('only a friend refreshes it at its sign, and it is not pulled down in its first hour', async () => {
    for (const era of BOTH) {
      const { s, owner, stored, store, sign, settle } = await town(era);
      const ml = era === 'ml';
      store({ lastRefreshed: 0 });
      const stranger = s.person(3, 'Stranger', 42, 44);
      s.scripts.use(stranger, sign);
      assert.equal(stored()['lastRefreshed'] === 0, ml, era);
      // The owner's sign: its OWNERSHIP page (62), and Demolish House (7).
      s.world.relocate(owner, { x: 42, y: 44, z: 0 });
      const demolish = (): void => {
        s.scripts.use(owner, sign);
        for (const button of [62, 7]) {
          const [serial, open] = [...owner.gumps.entries()].at(-1)!;
          s.answer(owner, serial, open.typeId, button);
        }
      };
      demolish();
      await settle();
      assert.equal(s.clilocs(owner).includes(1080178), ml, `${era}: one hour between demolitions`);
      store({ builtOn: Date.now() - 2 * 3600 * 1000 });
      const before = s.clilocs(owner).length;
      demolish();
      await settle();
      assert.equal(s.clilocs(owner).slice(before).includes(1080178), false, era);
    }
  });
});

describe("parties and Honor from Mondain's Legacy on", () => {
  test('a new member lets the party loot their corpse before it, and not from it', async () => {
    for (const era of BOTH) {
      const { s, being, service } = await world(era);
      const party = (sub: number, ...rest: number[]): Buffer => {
        const body = [0x00, 0x06, sub, ...rest];
        return Buffer.from([0xbf, (body.length + 3) >> 8, (body.length + 3) & 0xff, ...body]);
      };
      const u32 = (n: number): number[] => [
        (n >>> 24) & 0xff,
        (n >>> 16) & 0xff,
        (n >>> 8) & 0xff,
        n & 0xff,
      ];
      const leader = s.person(1, 'Leader', 30, 30);
      const friend = s.person(2, 'Friend', 31, 30);
      s.scripts.packet(leader, 0xbf, party(0x01));
      s.pick(leader, friend);
      s.scripts.packet(friend, 0xbf, party(0x08, ...u32(leader.serial)));
      const parties = service<Parties>('parties');
      assert.equal(parties.mayLoot(being(leader), friend.serial), era === 'se', era);
      assert.equal(parties.mayLoot(being(friend), leader.serial), era === 'se', era);
      s.scripts.packet(friend, 0xbf, party(0x06, 1));
      assert.equal(parties.mayLoot(being(leader), friend.serial), true, era);
    }
  });

  test('a player may not be honoured, and Embrace Honor adds nothing to a blow at one', async () => {
    for (const era of BOTH) {
      const { s, being, service } = await world(era);
      const ml = era === 'ml';
      const knight = s.person(1, 'Knight', 30, 30);
      const other = s.person(2, 'Other', 31, 30);
      s.world.virtueRequest?.(knight, knight.serial, 107, []);
      s.pick(knight, other);
      // You cannot honor other players. / You Started Honorable Combat!
      assert.equal(s.clilocs(knight).at(-1), ml ? 1075614 : 1115884, era);
      service<Virtues>('virtues').award(being(knight), 'honor', 5000);
      s.world.virtueRequest?.(knight, knight.serial, 107, []);
      s.pick(knight, knight);
      const [serial, open] = [...knight.gumps.entries()].at(-1)!;
      s.answer(knight, serial, open.typeId, 1); // Yes
      const beast = s.npcs.spawn('skeleton', { map: 0, x: 30, y: 31, z: 0 }, 0)!;
      const honor = service<Honor>('honor');
      assert.equal(honor.damageBonus(being(knight), being(beast)), 25, era);
      assert.equal(honor.damageBonus(being(knight), being(other)), ml ? 0 : 25, era);
    }
  });
});

describe("plants, moongates and gathering from Mondain's Legacy on", () => {
  test('a plant bowl takes twenty fertile dirt, where it took forty', async () => {
    for (const era of BOTH) {
      const { s, being, thing } = await world(era);
      const who = s.person(1, 'Gardener', 12, 12);
      const bowl = being(who).give('plant bowl')!;
      const dirt = thing(s.give(who, 0x0f81, 25));
      s.scripts.use(who, s.world.items.get(bowl.serial)!);
      s.pick(who, s.world.items.get(dirt.serial)!);
      if (era === 'ml') {
        assert.equal(s.clilocs(who).at(-1), 1061895, 'You fill the bowl with fresh dirt.');
        assert.equal(dirt.amount, 5);
      } else {
        assert.equal(s.clilocs(who).at(-1), 1061896, 'You need more dirt to fill a plant bowl!');
        assert.equal(dirt.amount, 25);
      }
    }
  });

  test('a hidden player who uses a moongate, or casts a line, is seen', async () => {
    for (const era of BOTH) {
      const { s, being } = await world(era);
      const ml = era === 'ml';
      const walker = s.person(1, 'Walker', 30, 30);
      const gate = s.scripts.createItem('moongate', { kind: 'world', map: 0, x: 31, y: 30, z: 0 })!;
      being(walker).hide();
      s.scripts.use(walker, gate);
      assert.equal(being(walker).hidden, !ml, `${era}: the moongate`);
      const fisher = s.person(2, 'Fisher', 18, 10, { [FISHING]: 100 });
      const pole = s.give(fisher, POLE);
      being(fisher).hide();
      s.scripts.use(fisher, pole);
      withLuck(0.5, () => {
        s.pick(fisher, { x: 20, y: 10 });
        s.clock.advance(1600);
      });
      assert.equal(being(fisher).hidden, !ml, `${era}: the splash`);
    }
  });

  test('a hidden miner is seen as they dig', async () => {
    for (const era of BOTH) {
      const { s, being } = await world(era);
      s.world.map(0).tiles = {
        contains: () => true,
        landId: (x: number) => (x >= 40 ? MOUNTAIN : 3),
        landZ: () => 0,
        staticsAt: () => [],
      } as never;
      s.world.tileData = undefined as never;
      const miner = s.person(1, 'Dig', 39, 30, { [MINING]: 100 });
      const pick = s.give(miner, PICKAXE);
      being(miner).hide();
      s.scripts.use(miner, pick);
      withLuck(0.99, () => {
        s.pick(miner, { x: 40, y: 30 });
        s.clock.advance(200);
      });
      assert.equal(being(miner).hidden, era === 'se', era);
    }
  });
});

describe("champion spawns and factions from Mondain's Legacy on", () => {
  test("the star room's gate opens only where the altar is on Felucca", async () => {
    const kinds = [
      'greatermongbat',
      'imp',
      'gargoyle',
      'harpy',
      'firegargoyle',
      'stonegargoyle',
      'daemon',
      'succubus',
      'scorpion',
      'giantspider',
      'terathandrone',
      'terathanwarrior',
      'dreadspider',
      'terathanmatriarch',
      'poisonelemental',
      'terathanavenger',
      'lizardman',
      'snake',
      'lavalizard',
      'ophidianwarrior',
      'drake',
      'ophidianarchmage',
      'dragon',
      'ophidianknight',
      'pixie',
      'shadowwisp',
      'kirin',
      'wisp',
      'centaur',
      'unicorn',
      'etherealwarrior',
      'serpentinedragon',
      'giantrat',
      'slime',
      'direwolf',
      'ratman',
      'hellhound',
      'ratmanmage',
      'ratmanarcher',
      'silverserpent',
      'ghoul',
      'shade',
      'spectre',
      'wraith',
      'bonemagi',
      'mummy',
      'skeletalmage',
      'boneknight',
      'lich',
      'skeletalknight',
      'lichlord',
      'rottingcorpse',
      'semidar',
      'mephitis',
      'rikktor',
      'lordoaks',
      'barracoon',
      'neira',
    ];
    for (const era of BOTH) {
      const s = scene();
      for (const [id, name] of [
        [0, 'Felucca'],
        [2, 'Ilshenar'],
      ] as const)
        s.world.maps.set(id, {
          id,
          name,
          fileIndex: id,
          width: 7168,
          height: 4096,
          tiles: undefined,
        });
      s.world.content = {
        ...s.world.content,
        creatures: {
          ...s.world.content.creatures,
          ...Object.fromEntries(
            kinds.map((kind) => [kind, s.world.content.creatures['skeleton']!]),
          ),
        },
      };
      s.world.setEra(era, { by: 'a test', backup: null });
      await s.scripts.load(null);
      const spawns = s.world.services.get('champion-spawns') as unknown as { generate(): number };
      spawns.generate();
      const stateOf = (id: string): { champion?: number } & Record<string, unknown> =>
        s.world.scriptData.get('champion-spawns')?.get(`spawn:${id}`) as never;
      // Valor, on Ilshenar, always runs.
      s.clock.advance(1_000);
      s.world.setScriptData('champion-spawns', 'spawn:valor', {
        ...stateOf('valor'),
        active: true,
        level: 15,
        kills: 40,
      });
      s.clock.advance(1_000);
      const champion = s.world.mobiles.get(stateOf('valor').champion ?? 0);
      assert.ok(champion, `${era}: the champion has come`);
      const hero = s.person(1, 'Hero', 10, 10);
      s.world.relocate(hero, { x: champion.x + 1, y: champion.y, z: champion.z, map: 2 });
      s.combat.kill(champion, hero);
      const gates = [...s.world.items.all()].filter(
        (item) => item.data?.kind === 'champion moongate',
      );
      assert.equal(gates.length, era === 'se' ? 1 : 0, era);
    }
  });

  test('a faction has one trap to a tile, and anyone may walk through its shopkeepers', async () => {
    for (const era of BOTH) {
      const s = scene();
      s.world.maps.set(0, {
        id: 0,
        name: 'Felucca',
        fileIndex: 0,
        width: 7168,
        height: 4096,
        tiles: undefined,
      });
      s.world.setEra(era, { by: 'a test', backup: null });
      await s.scripts.load(null);
      s.world.content = {
        ...s.world.content,
        regions: [{ name: 'Britain', kind: 'town', guarded: false, rects: [[400, 400, 300, 300]] }],
      };
      const factions = s.world.services.get('factions') as unknown as {
        generate(): number;
        mayWalkThrough(who: Being): boolean;
      };
      factions.generate();
      const built = (key: string): ItemRecord =>
        s.world.items.get(
          (s.world.scriptData.get('factions')?.get('built') as { things: Record<string, number> })
            .things[key]!,
        )!;
      const setter = s.person(1, 'Setter', 30, 30);
      const stone = built('join:true');
      const spot = stone.place as { x: number; y: number };
      s.world.relocate(setter, { x: spot.x, y: spot.y + 1, z: 0, map: 0 });
      s.scripts.use(setter, stone);
      const [serial, open] = [...setter.gumps.entries()].at(-1)!;
      s.answer(setter, serial, open.typeId, 1);
      const vendor = s.npcs.spawn('skeleton', { map: 0, x: 510, y: 500, z: 0 }, 0)!;
      s.world.setScriptData('factions', 'town:britain', {
        owner: 'true',
        silver: 0,
        tax: 0,
        guards: [],
        vendors: [{ serial: vendor.serial, kind: 'faction provisioner' }],
      });
      s.world.relocate(setter, { x: 500, y: 500, z: 0, map: 0 });
      const place = (): number | undefined => {
        const deed = s.scripts.being(setter).give('faction spike trap deed', 1)!;
        deed.set('faction', 'true');
        s.scripts.use(setter, s.world.items.get(deed.serial)!);
        return s.clilocs(setter).at(-1);
      };
      assert.equal(place(), 1010360, 'You arm the trap and carefully hide it from view');
      // There is already a trap belonging to your faction at this location.
      assert.equal(place(), era === 'ml' ? 1075263 : 1010360, era);
      assert.equal(factions.mayWalkThrough(s.scripts.being(vendor)), era === 'ml', era);
      assert.equal(factions.mayWalkThrough(s.scripts.being(setter)), false, era);
    }
  });
});

describe("weapon special moves and the bola from Mondain's Legacy on", () => {
  test('a move needs Tactics too, and none is chosen while casting', async () => {
    for (const era of BOTH) {
      const { s, being, hold, service } = await world(era);
      const ml = era === 'ml';
      const specials = service<Specials>('weapon-abilities');
      const novice = s.person(1, 'Novice', 30, 30, { [SWORDS]: 100 });
      novice.mana = novice.manaMax = 100;
      hold(novice, KATANA);
      specials.choose(being(novice), 7); // Double Strike
      assert.equal(specials.chosen(being(novice)), ml ? undefined : 'DoubleStrike', era);
      if (ml) assert.equal(s.clilocs(novice).at(-1), 1079308, 'weapon and tactics skill');
      // Bare hands stay bare as a spell is begun: Disarm, which wants no Tactics.
      const mage = s.person(2, 'Mage', 32, 30, { [WRESTLING]: 100, [MAGERY]: 100 });
      mage.mana = mage.manaMax = 100;
      s.magic.cast(mage, MAGIC_ARROW);
      assert.ok(being(mage).casting);
      specials.choose(being(mage), 5); // Disarm
      assert.equal(specials.chosen(being(mage)), ml ? undefined : 'Disarm', era);
      if (ml) assert.equal(s.clilocs(mage).at(-1), 1063024, 'not right now');
    }
  });

  test('Disarm takes a spellbook from the hand', async () => {
    for (const era of BOTH) {
      const { s, being, hold, service, packOf } = await world(era);
      const ml = era === 'ml';
      const specials = service<Specials>('weapon-abilities');
      const brawler = s.person(1, 'Brawler', 30, 30, { [WRESTLING]: 100 });
      brawler.mana = brawler.manaMax = 100;
      const mage = s.person(2, 'Mage', 31, 30);
      const book = hold(mage, SPELLBOOK);
      specials.choose(being(brawler), 5); // Disarm
      specials.landed(being(brawler), being(mage), being(brawler).weapon, 5);
      const stowed =
        s.world.items.get(book.serial)?.place.kind === 'container' &&
        (s.world.items.get(book.serial)!.place as { parent: number }).parent ===
          packOf(mage).serial;
      assert.equal(stowed, ml, era);
      // You disarm their weapon! / Your target is already unarmed!
      assert.equal(s.clilocs(brawler).at(-1), ml ? 1060092 : 1060849, era);
    }
  });

  test('Nerve Strike: 0 to 25 harm, a chance to paralyse, and the frozen may be struck', async () => {
    for (const era of BOTH) {
      const { s, being, hold, service } = await world(era);
      const ml = era === 'ml';
      const specials = service<Specials>('weapon-abilities');
      const samurai = s.person(1, 'Samurai', 30, 30, {
        [SWORDS]: 100,
        [TACTICS]: 100,
        [BUSHIDO]: 100,
      });
      samurai.mana = samurai.manaMax = 100;
      hold(samurai, BOKUTO);
      const foe = s.person(2, 'Foe', 31, 30);
      /** The harm last shown on the foe. */
      const dealt = (): number | undefined => s.packets(foe, 0x0b).at(-1)?.readUInt16BE(5);
      being(foe).setFrozen(true);
      specials.choose(being(samurai), 18); // Nerve Strike
      specials.beforeSwing(being(samurai), being(foe));
      assert.equal(specials.chosen(being(samurai)), ml ? 'NerveStrike' : undefined, era);
      if (ml) {
        withLuck(0, () => specials.landed(being(samurai), being(foe), being(samurai).weapon, 5));
        // Fifteen seventieths of the Bushido past fifty, and nothing by chance.
        assert.equal(dealt(), 10);
        assert.equal(being(foe).paralyzed, true, 'paralysed by the chance');
      } else {
        being(foe).setFrozen(false);
        specials.choose(being(samurai), 18);
        withLuck(0, () => specials.landed(being(samurai), being(foe), being(samurai).weapon, 5));
        assert.equal(dealt(), 20);
        assert.equal(being(foe).frozen, true, 'held where they stand');
      }
    }
  });

  test('Dismount and the bola knock a ninja out of an animal form', async () => {
    for (const era of BOTH) {
      const { s, being, hold, service } = await world(era);
      const ml = era === 'ml';
      const specials = service<Specials>('weapon-abilities');
      const moves = service<Moves>('moves');
      const rabbit = (serial: number, x: number): Mobile => {
        const ninja = s.person(serial, `Ninja${serial}`, x, 30, { [NINJITSU]: 100 });
        ninja.mana = ninja.manaMax = 100;
        s.give(ninja, BOOK_OF_NINJITSU);
        s.give(ninja, BOOK_OF_BUSHIDO);
        withLuck(0, () => {
          s.clock.advance(3000);
          s.magic.cast(ninja, ANIMAL_FORM);
          s.clock.advance(1000);
        });
        const [serial2, open] = [...ninja.gumps.entries()].at(-1)!;
        withLuck(0, () => s.answer(ninja, serial2, open.typeId, 13));
        assert.equal(moves.formOf(being(ninja)), 'rabbit');
        return ninja;
      };
      const knight = s.person(1, 'Knight', 30, 30, { [SWORDS]: 100, [TACTICS]: 100 });
      knight.mana = knight.manaMax = 100;
      hold(knight, BARDICHE, 2);
      const ninja = rabbit(2, 31);
      specials.choose(being(knight), 6); // Dismount
      withLuck(0.5, () => specials.landed(being(knight), being(ninja), being(knight).weapon, 5));
      s.clock.advance(1100);
      assert.equal(moves.formOf(being(ninja)), ml ? undefined : 'rabbit', era);
      if (ml) assert.ok(s.clilocs(ninja).includes(1114066), 'knocked out of animal form');
      else assert.equal(s.clilocs(knight).at(-1), 1060848, 'only on mounted targets');

      const thrower = s.person(3, 'Thrower', 30, 32);
      const other = rabbit(4, 31);
      s.world.relocate(other, { x: 31, y: 32, z: 0 });
      const bola = s.scripts.being(thrower).give('bola', 1)!;
      s.scripts.use(thrower, s.world.items.get(bola.serial)!);
      s.pick(thrower, other);
      s.clock.advance(3100);
      s.clock.advance(1100);
      assert.equal(moves.formOf(being(other)), ml ? undefined : 'rabbit', `${era}: the bola`);
      if (!ml) assert.ok(s.clilocs(thrower).includes(1049628), 'no reason to throw a bola at that');
    }
  });
});

describe("loot, tooltips, bank checks and commodity deeds from Mondain's Legacy on", () => {
  test("a scroll in loot is a mage's four times in six, a necromancer's once, and none the sixth", async () => {
    for (const era of BOTH) {
      const lines = lootPack('low scrolls').filter((line) => inEra(line, era));
      assert.equal(lines.length, 1, era);
      const line = lines[0]!;
      const items = line.item as (string | number)[];
      const mage = items.filter((one) => typeof one === 'string').length;
      const necro = items.length - mage;
      assert.equal(mage / necro, 4, era);
      assert.equal(line.chance ?? 1, era === 'ml' ? 5 / 6 : 1, era);
    }
  });

  test('a veteran reward says its year, and a bank check its worth with the thousands marked', async () => {
    for (const era of BOTH) {
      const { s, thing, service } = await world(era);
      const ml = era === 'ml';
      const m = s.person(1, 'Who', 30, 30);
      const tooltips = service<Tooltips>('tooltips');
      const reward = thing(s.give(m, 0x0e76));
      reward.set('rewardYear', 2);
      assert.equal(
        tooltips.item(reward).some((line) => line.cliloc === 1076218),
        ml,
        `${era}: 2nd Year Veteran Reward`,
      );
      const check = s.scripts.being(m).give('bank check', 1)!;
      check.set('worth', 5000);
      const value = tooltips.item(check).find((line) => line.cliloc === 1060738);
      assert.equal(value?.args, ml ? '5,000' : '5000', era);
    }
  });

  test('a commodity deed takes potions, scrolls and bottles', async () => {
    for (const era of BOTH) {
      const { s, being } = await world(era);
      const ml = era === 'ml';
      const m = s.person(1, 'Who', 30, 30);
      for (const what of ['heal potion', 0x0ef3, 0x0f0e] as const) {
        const deed = being(m).give('commodity deed', 1)!;
        const pile = being(m).give(what, 5)!;
        assert.equal(fill(deed, pile), ml, `${era}: ${what}`);
      }
      const deed = being(m).give('commodity deed', 1)!;
      assert.equal(fill(deed, being(m).give(INGOT, 10)!), true, `${era}: ingots, always`);
    }
  });
});
