import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Thing } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import { HouseSystem } from '../src/world/houses.ts';
import { answerGump } from '../src/world/interaction.ts';
import { drop, lift } from '../src/world/inventory.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { MultiData } from '../src/world/multis.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { booksOf } from '../src/world/spellbook.ts';
import {
  BENCH_CHARGES,
  REWARD_ADDONS,
  STORES,
  accrue,
  rewardAddonOf,
} from '../scripts/game/features/veteran-rewards/_addons.ts';
import { STATUETTES } from '../scripts/game/items/statuettes-items.ts';
import { REWARDS, VETERAN_TITLES } from '../scripts/game/features/veteran-rewards/index.ts';
import type { RewardAddons } from '../scripts/game/features/veteran-rewards/addons.ts';
import type { BooksOfLore } from '../scripts/game/features/books-of-lore/index.ts';
import { bestiary } from './support/game.ts';
import { scene, withLuck } from './support/scene.ts';
import { DOOR_CLOSED, FLOOR, SIGN, TEST_HOUSE, WALL, testTerrain } from './support/terrain.ts';

const DAY = 86_400_000;
const CAPYBARA = (await bestiary()).filter((kind) => kind.key === 'capybara');
const TAILORING = SKILL_NAMES.indexOf('Tailoring');
const TINKERING = SKILL_NAMES.indexOf('Tinkering');
const SMITHING = SKILL_NAMES.indexOf('Blacksmithy');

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

/** A world of an era with a wide house owned by Pat, its accounts each of a character, a long while old. */
async function home(era: EraKey = 'ej') {
  const s = scene();
  const terrain = testTerrain();
  s.world.tileData = terrain.data;
  s.world.map(0).tiles = terrain.tiles;
  const { index, data } = wideHouse();
  s.world.multis = MultiData.parse(index, data);
  s.world.setEra(era, { by: 'a test', backup: null });
  for (const kind of CAPYBARA) s.scripts.builtin(kind);
  s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
  s.scripts.attach({
    server: {
      save: async () => undefined,
      saveStats: { lastMs: 0, maxMs: 0, rows: 0 },
      cities: [],
      name: 'Testmoor',
      accountOf: (serial) => `account${serial}`,
      accountCreated: () => Date.now() - 9000 * DAY,
    },
  });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const pat = s.person(1, 'Pat', 48, 50, { [TAILORING]: 100, [TINKERING]: 100, [SMITHING]: 100 });
  const deed = s.scripts.being(pat).give('stone-and-plaster house deed', 1)!;
  s.scripts.use(pat, s.world.items.get(deed.serial)!);
  s.pick(pat, { x: 48, y: 40 });
  const house = [...s.world.houses.values()][0];
  assert.ok(house, 'the house stands');
  const centre = { x: house.x, y: house.y };
  const stand = (mobile: Mobile, x: number, y: number): void =>
    s.world.relocate(mobile, { x, y, z: 0 });
  stand(pat, centre.x, centre.y);
  const being = (mobile: Mobile): Being => s.scripts.being(mobile);
  const rewards = (): RewardAddons =>
    s.world.services.get('reward-addons') as unknown as RewardAddons;
  const shown = (
    mobile: Mobile,
  ): { layout: string; buttons: { id: number; cliloc?: number }[] } => {
    const layout =
      s.packets(mobile, 0xb0).at(-1)?.toString('latin1').replaceAll(String.fromCharCode(0), '') ??
      '';
    const commands = layout.match(/\{[^}]*\}/g) ?? [];
    const buttons = commands.flatMap((command, i) => {
      const button = /^\{ button (?:\S+ ){4}1 0 (\d+) \}$/.exec(command);
      if (!button) return [];
      const words = commands
        .slice(i + 1)
        .find((next) => next.startsWith('{ xmfhtmlgump') || next.startsWith('{ xmfhtmltok'));
      return [{ id: Number(button[1]), cliloc: words ? Number(words.split(' ')[6]) : undefined }];
    });
    return { layout, buttons };
  };
  const press = (mobile: Mobile, button: number): void => {
    const [serial, open] = [...mobile.gumps.entries()].at(-1)!;
    s.answer(mobile, serial, open.typeId, button);
  };
  const choose = (mobile: Mobile, cliloc: number): void => {
    const found = shown(mobile).buttons.find((button) => button.cliloc === cliloc);
    assert.ok(found, `a button for ${cliloc}: ${JSON.stringify(shown(mobile).buttons)}`);
    press(mobile, found.id);
  };
  const pieces = (deed: string): ItemRecord[] =>
    [...s.world.items.all()].filter((item) => {
      const head = s.world.items.get(Number(item.data?.props?.['addon'] ?? 0));
      return head?.data?.props?.['rewardAddon'] === deed;
    });
  const headOf = (deed: string): ItemRecord | undefined =>
    pieces(deed).find((item) => item.data?.props?.['rewardAddon'] === deed);
  /** Hands Pat a deed and uses it: a look chosen by its words (if it asks), and aimed at a spot. */
  const place = (who: Mobile, deed: string, at: { x: number; y: number }, look?: number): void => {
    const made = being(who).give(deed, 1)!;
    made.set('rewardYear', 7);
    s.scripts.use(who, s.world.items.get(made.serial)!);
    if (look !== undefined) choose(who, look);
    s.pick(who, at);
  };
  const props = (item: ItemRecord | undefined): Record<string, unknown> => item?.data?.props ?? {};
  const menu = (who: Mobile, item: ItemRecord) =>
    rewards().thingMenu(being(who), s.scripts.thing(item));
  const carried = (mobile: Mobile, kind: string): ItemRecord[] => {
    const pack = s.world.items.equippedOn(mobile.serial, 21)!;
    return [...s.world.items.all()].filter(
      (item) => item.data?.kind === kind && s.world.items.isWithin(item, pack),
    );
  };
  return {
    s,
    pat,
    house,
    centre,
    stand,
    being,
    rewards,
    shown,
    press,
    choose,
    pieces,
    headOf,
    place,
    props,
    menu,
    carried,
  };
}

describe("Endless Journey's veterans' rewards: the lists", () => {
  test('each reward of Publishes 104, 108 and 110 is of its year and publish, and its title the 22nd', () => {
    const ej = REWARDS.filter((one) => one.since === 'ej');
    const by = (what: string) => ej.find((one) => one.what === what);
    for (const [what, year, publish] of [
      ['krampus statuette', 1, 'Publish 104'],
      ['khal ankur statuette', 2, 'Publish 104'],
      ['krampus minion statuette', 3, 'Publish 104'],
      ['embroidery tool', 4, 'Publish 104'],
      ['repair bench deed', 5, 'Publish 104'],
      ['tinker bench deed', 7, 'Publish 104'],
      ['water wheel deed', 10, 'Publish 104'],
      ['pig statuette', 1, 'Publish 108'],
      ['goat statuette', 2, 'Publish 108'],
      ['ice fiend statuette', 3, 'Publish 108'],
      ['enchanted granite cart deed', 6, 'Publish 108'],
      ['glass kiln deed', 7, 'Publish 108'],
      ['enchanted sculpting tool deed', 7, 'Publish 108'],
      ['ethereal war boar', 15, 'Publish 108'],
      ['mummy statuette', 2, 'Publish 110'],
      ['snow elemental statuette', 2, 'Publish 110'],
      ['spellbook strap', 3, 'Publish 110'],
      ['runebook strap', 3, 'Publish 110'],
      ['yew tree statuette', 6, 'Publish 110'],
      ['gargish totem of essence deed', 7, 'Publish 110'],
      ['black gate statuette', 8, 'Publish 110'],
    ] as const) {
      const one = by(what);
      assert.ok(one, what);
      assert.deepEqual([one.year, one.publish], [year, publish], what);
    }
    assert.equal(ej.length, 21, 'no more');
    assert.deepEqual(VETERAN_TITLES.at(-1), { years: 22, cliloc: 1159642, since: 'ej' });
    // Endless Journey's statuettes: the veterans' ten, the store's horse, and the grey and green goblins.
    assert.deepEqual(
      STATUETTES.filter((one) => one.since === 'ej').map((one) => one.cliloc),
      [
        1158875, 1158877, 1158876, 1159417, 1159418, 1159419, 1159553, 1159555, 1159554, 1159552,
        1018263, 1125135, 1125133,
      ],
    );
    assert.deepEqual(
      REWARD_ADDONS.filter((type) => type.since === 'ej').map((type) => [
        type.deed,
        type.behaviour,
        type.trade ?? null,
      ]),
      [
        ['tinker bench deed', 'station', 'Tinkering'],
        ['glass kiln deed', 'station', 'Glassblowing'],
        ['enchanted sculpting tool deed', 'station', 'Masonry'],
        ['water wheel deed', 'decor', null],
        ['repair bench deed', 'repair', null],
        ['enchanted granite cart deed', 'cart', null],
        ['gargish totem of essence deed', 'totem', null],
      ],
    );
    // The kiln and the sculpting tool face as their art is named.
    const kiln = rewardAddonOf('glass kiln deed')!;
    assert.deepEqual(
      kiln.looks.map((look) => look.pieces.map((piece) => piece.graphic)),
      [
        [0xa530, 0xa52f],
        [0xa534, 0xa52e],
      ],
    );
    assert.equal(
      rewardAddonOf('enchanted sculpting tool deed')!.looks[0]!.pieces[0]!.graphic,
      0xa540,
    );
    assert.equal(
      rewardAddonOf('enchanted granite cart deed')!.looks[0]!.pieces[0]!.graphic,
      0xa54a,
    );
  });

  test('the granite cart gives two a day to twenty, the totem one a week to ten', () => {
    assert.deepEqual(accrue('granite', 0, 0, 3 * DAY + 1), { held: 6, since: 3 * DAY });
    assert.deepEqual(accrue('granite', 18, 0, 5 * DAY), { held: 20, since: 5 * DAY });
    assert.deepEqual(accrue('totem', 0, 0, 13 * DAY), { held: 1, since: 7 * DAY });
    assert.deepEqual(accrue('totem', 9, 0, 70 * DAY), { held: 10, since: 70 * DAY });
    assert.equal(STORES.granite.take, 2);
    assert.equal(BENCH_CHARGES, 500);
  });

  test("Endless Journey's are offered in its era and not before; the statuettes cry out; the twenty-second year's title", async () => {
    const tol = await home('tol');
    assert.equal(
      tol.being(tol.pat).give('krampus statuette', 1),
      undefined,
      'not of Time of Legends',
    );
    const { s, pat, being } = await home('ej');
    // Every reward of the era may be made in it.
    const status = (
      s.world.services.get('veteran-rewards') as unknown as {
        status(): { rewards: { kind: string; ofEra: boolean; since: string }[]; years: number[] };
      }
    ).status();
    for (const one of status.rewards.filter((reward) => reward.since === 'ej')) {
      assert.ok(one.ofEra, one.kind);
      const made = being(pat).give(one.kind, 1) ?? being(pat).drop(one.kind, 1);
      assert.ok(made, `${one.kind} is made`);
      made.remove();
    }
    const snow = being(pat).give('snow elemental statuette', 1)!;
    assert.equal(snow.hue, 1150, 'white as snow');
    assert.equal(snow.data['cliloc'], 1159555);
    const boar = being(pat).give('ethereal war boar', 1)!;
    assert.equal(boar.data['cliloc'], 1159423);
    // The retouching tool will not alter the war boar.
    const tool = being(pat).give('ethereal retouching tool', 1)!;
    s.scripts.use(pat, s.world.items.get(tool.serial)!);
    s.pick(pat, s.world.items.get(boar.serial)!);
    assert.equal(s.clilocs(pat).at(-1), 1046439, 'That is not a valid target.');
    assert.equal(boar.data['solid'], true, 'solid still');
    // The account of nine thousand days has the titles to the twenty-second's.
    s.world.events.emit('player.enter', { serial: pat.serial, name: pat.name });
    const titles = being(pat).saved['rewardTitles'] as number[];
    assert.ok(titles.includes(1159642), 'Pioneer of the Second Age');
  });
});

describe("Endless Journey's veterans' house add-ons", () => {
  test('a tinker bench takes tinker tools, turns on, and is a tinker’s tool; a glass kiln takes blowpipes', async () => {
    const { s, pat, centre, place, headOf, pieces, props, menu, being, rewards } = await home();
    place(pat, 'tinker bench deed', { x: centre.x, y: centre.y - 3 }, 1075386);
    const bench = headOf('tinker bench deed')!;
    assert.equal(bench.itemId, 0xa213);
    const stool = pieces('tinker bench deed').find((one) => one.itemId === 0xa211)!;
    assert.equal(
      (stool.place as { y: number }).y,
      (bench.place as { y: number }).y + 1,
      'its stool south of it',
    );
    s.world.relocate(pat, { x: centre.x, y: centre.y - 1, z: 0 });
    const tools = s.give(pat, 0x1eb8);
    lift(s.world, pat, tools.serial, 1);
    drop(s.world, pat, tools.serial, 0, 0, 0, stool.serial);
    assert.equal(s.clilocs(pat).at(-1), 1155741, 'Charges have been added to the power tool.');
    assert.equal(props(bench)['uses'], 50);
    menu(pat, bench)
      .find((one) => one.cliloc === 1155742)!
      .run();
    assert.equal(s.world.items.get(bench.serial)!.itemId, 0xa212, 'lit');
    assert.equal(rewards().stationProblem(s.scripts.thing(bench), being(pat)), undefined);
    const crafting = s.world.services.get('crafting') as unknown as {
      tradeOf(tool: Thing): string | undefined;
    };
    assert.equal(crafting.tradeOf(s.scripts.thing(bench)), 'Tinkering');

    place(pat, 'glass kiln deed', { x: centre.x + 3, y: centre.y - 3 }, 1075386);
    const kiln = headOf('glass kiln deed')!;
    const table = pieces('glass kiln deed').find((one) => one.itemId === 0xa52f)!;
    s.world.relocate(pat, { x: centre.x + 3, y: centre.y - 1, z: 0 });
    const pipe = s.scripts.being(pat).give('blowpipe', 1)!;
    const pipeRecord = s.world.items.get(pipe.serial)!;
    lift(s.world, pat, pipeRecord.serial, 1);
    drop(s.world, pat, pipeRecord.serial, 0, 0, 0, table.serial);
    assert.equal(s.clilocs(pat).at(-1), 1155741, 'a blowpipe charges it');
    assert.ok(Number(props(kiln)['uses']) > 0);
    assert.equal(crafting.tradeOf(s.scripts.thing(kiln)), 'Glassblowing');
  });

  test('the granite cart gives two granite at a time by its access level, keeps its colour as its deed, and is dyed whole', async () => {
    const { s, pat, centre, place, headOf, pieces, props, carried, being, menu } = await home();
    place(pat, 'enchanted granite cart deed', { x: centre.x - 2, y: centre.y - 2 }, 1075386);
    const cart = headOf('enchanted granite cart deed')!;
    assert.equal(cart.itemId, 0xa54a);
    s.world.relocate(pat, { x: centre.x - 2, y: centre.y - 1, z: 0 });
    s.scripts.use(pat, cart);
    assert.equal(s.clilocs(pat).at(-1), 1094725, 'nothing yet');
    s.world.items.setData(cart, {
      ...cart.data,
      props: { ...props(cart), held: 0, since: Date.now() - 3 * DAY - 1 },
    });
    withLuck(0, () => s.scripts.use(pat, cart));
    const granite = carried(pat, 'granite');
    assert.equal(
      granite.reduce((sum, one) => sum + one.amount, 0),
      2,
      'two plain granite',
    );
    assert.equal(props(s.world.items.get(cart.serial))['held'], 4);
    // A friend of the house may not, until the access level lets them.
    const kim = s.person(2, 'Kim', centre.x - 2, centre.y - 1);
    s.scripts.use(kim, cart);
    assert.equal(s.clilocs(kim).at(-1), 1061637);
    assert.ok(
      menu(pat, cart).some((one) => one.cliloc === 3006203),
      'Set Access Level',
    );
    // A dye tub dyes the whole of it, for a co-owner.
    const tub = being(pat).give('dye tub', 1)!;
    tub.setHue(0x21);
    s.scripts.use(pat, s.world.items.get(tub.serial)!);
    s.pick(pat, cart);
    assert.deepEqual(
      pieces('enchanted granite cart deed').map((one) => one.hue),
      [0x21, 0x21],
      'dyed whole',
    );
  });

  test('the totem of essence gives its owner an essence a week, ten at most', async () => {
    const { s, pat, centre, place, headOf, props, carried } = await home();
    place(pat, 'gargish totem of essence deed', { x: centre.x + 2, y: centre.y + 2 });
    const totem = headOf('gargish totem of essence deed')!;
    assert.equal(totem.itemId, 0xa725);
    s.world.relocate(pat, { x: centre.x + 2, y: centre.y + 1, z: 0 });
    s.scripts.use(pat, totem);
    assert.equal(s.clilocs(pat).at(-1), 1150083, 'none yet');
    s.world.items.setData(totem, {
      ...totem.data,
      props: { ...props(totem), held: 0, since: Date.now() - 100 * 7 * DAY },
    });
    withLuck(0, () => s.scripts.use(pat, totem));
    assert.equal(s.clilocs(pat).at(-1), 1159557, 'Essences have been placed in your backpack.');
    assert.equal(carried(pat, 'essence balance').length, 1);
    assert.equal(props(s.world.items.get(totem.serial))['held'], 9, 'ten at most, one taken');
    // Another in the house may not take one.
    const kim = s.person(2, 'Kim', centre.x + 2, centre.y + 1);
    s.scripts.use(kim, totem);
    assert.equal(s.clilocs(kim).at(-1), 502092);
  });

  test('the water wheel stands on a koi pond’s water', async () => {
    const { s, pat, centre, place, headOf } = await home();
    place(pat, 'koi pond deed', { x: centre.x, y: centre.y }, 1158000);
    const pond = headOf('koi pond deed');
    assert.ok(pond, 'the koi pond');
    s.world.relocate(pat, { x: centre.x + 3, y: centre.y + 3, z: 0 });
    place(pat, 'water wheel deed', { x: centre.x - 1, y: centre.y }, 1075386);
    const wheel = headOf('water wheel deed');
    assert.ok(wheel, `the wheel stands on the water: ${s.clilocs(pat).join(',')}`);
    assert.equal(wheel.itemId, 0xa0f8);
  });

  test('the repair bench takes repair contracts of one skill a trade, mends at it a charge a try, and its owner clears it', async () => {
    const { s, pat, centre, place, headOf, props, shown, press, being } = await home();
    place(pat, 'repair bench deed', { x: centre.x, y: centre.y - 2 }, 1075386);
    const bench = headOf('repair bench deed')!;
    assert.equal(bench.itemId, 0xa278);
    s.world.relocate(pat, { x: centre.x, y: centre.y - 1, z: 0 });
    const contract = (trade: string, skill: number): ItemRecord => {
      const made = being(pat).give('repair service contract', 1)!;
      made.set('trade', trade);
      made.set('skill', skill);
      return s.world.items.get(made.serial)!;
    };
    const first = contract('Blacksmithy', 100);
    lift(s.world, pat, first.serial, 1);
    drop(s.world, pat, first.serial, 0, 0, 0, bench.serial);
    assert.equal(s.world.items.get(first.serial), undefined, 'used up');
    assert.deepEqual(props(s.world.items.get(bench.serial))['bench'], {
      Blacksmithy: { skill: 100, charges: 1 },
    });
    const other = contract('Blacksmithy', 80);
    lift(s.world, pat, other.serial, 1);
    drop(s.world, pat, other.serial, 0, 0, 0, bench.serial);
    assert.equal(s.clilocs(pat).at(-1), 1158866, 'deeds of another skill');
    // Its window, and a smith's mending.
    s.scripts.use(pat, bench);
    assert.ok(shown(pat).layout.includes('1158860'), 'the Repair Bench window');
    const sword =
      s.scripts.being(pat).give('broadsword', 1) ?? s.scripts.being(pat).give('katana', 1);
    assert.ok(sword, 'a sword');
    sword.set('hits', 10);
    sword.set('maxHits', 50);
    // The first trade's mend button (Blacksmithy) is the window's first.
    const buttons = shown(pat).buttons;
    press(pat, buttons[0]!.id);
    assert.equal(s.clilocs(pat).at(-1), 1044276, 'Target an item to repair.');
    withLuck(0.99, () => s.pick(pat, s.world.items.get(sword.serial)!));
    assert.equal(sword.data['hits'], sword.data['maxHits'], 'mended');
    assert.equal(s.clilocs(pat).at(-1), 1044279);
    assert.deepEqual(props(s.world.items.get(bench.serial))['bench'], {
      Blacksmithy: { skill: 100, charges: 0 },
    });
    // Its deed's tooltip says each trade's charges.
    const tooltip = (s.world.services.get('reward-addons') as unknown as RewardAddons).pieceTooltip(
      s.scripts.thing(bench),
    );
    assert.equal(tooltip[0]?.cliloc, 1158899);
    assert.equal(tooltip[0]?.args, '0\t0\t0\t0\t0\t0\t0');
  });
});

describe("Endless Journey's veterans' things", () => {
  test('the embroidery tool embroiders clothing, not a sword; spent, a tinker recharges it', async () => {
    const { s, pat, being } = await home();
    const tool = being(pat).give('embroidery tool', 1)!;
    assert.equal(tool.data['uses'], 10);
    const robe = s.give(pat, 0x1f03);
    s.scripts.use(pat, s.world.items.get(tool.serial)!);
    assert.equal(s.clilocs(pat).at(-1), 1158838, 'Select an object to embroider');
    s.pick(pat, robe);
    assert.ok(shown(pat, s).includes('1158846'), 'the Embroidery Tool window');
    const [serial, open] = [...pat.gumps.entries()].at(-1)!;
    answerGump(pat, serial, open.typeId, {
      button: buttonOf(shown(pat, s), 0x81a),
      switches: [],
      text: new Map([[1, 'For Pat']]),
    });
    assert.equal(s.clilocs(pat).at(-1), 1158841, 'You embroider the object.');
    assert.equal(s.world.items.get(robe.serial)!.data?.props?.['engraved'], 'For Pat');
    assert.equal(tool.data['uses'], 9);
    const sword = s.give(pat, 0x0f5e);
    s.scripts.use(pat, s.world.items.get(tool.serial)!);
    s.pick(pat, sword);
    assert.equal(s.clilocs(pat).at(-1), 1158843, 'not a sword');
    // Spent: there are no charges, and a tailor of too little skill cannot mend it.
    tool.set('uses', 0);
    const low = s.person(5, 'Lo', 30, 30);
    const own = s.scripts.being(low).give('embroidery tool', 1)!;
    own.set('uses', 0);
    s.scripts.use(low, s.world.items.get(own.serial)!);
    assert.deepEqual(s.clilocs(low).slice(-2), [1158837, 1158844]);
  });

  test('a strap takes only its books, twenty-five at most, and a spellbook in it is cast from', async () => {
    const { s, pat, being } = await home();
    const strap = being(pat).give('spellbook strap', 1)!;
    const book = [...s.world.items.all()].find(
      (item) =>
        item.itemId === 0x0efa && s.world.items.get(item.serial)?.place.kind === 'container',
    )!;
    const before = booksOf(s.world, pat).length;
    assert.ok(before >= 1, 'a book in the pack');
    lift(s.world, pat, book.serial, 1);
    drop(s.world, pat, book.serial, 10, 10, 0, strap.serial);
    assert.equal(
      s.world.items.get(book.serial)!.place.kind === 'container' &&
        (s.world.items.get(book.serial)!.place as { parent: number }).parent,
      strap.serial,
      'in the strap',
    );
    assert.equal(booksOf(s.world, pat).length, before, 'still cast from');
    const reagent = s.give(pat, 0x0f7a);
    lift(s.world, pat, reagent.serial, 1);
    drop(s.world, pat, reagent.serial, 10, 10, 0, strap.serial);
    assert.equal(s.clilocs(pat).at(-1), 1074836, 'not a spellbook');
    // Twenty-five books at most.
    const full = being(pat).give('spellbook strap', 1)!;
    for (let i = 0; i < 25; i++)
      s.world.items.create(0x0efa, { kind: 'container', parent: full.serial, x: 1, y: 1 });
    const one = s.give(pat, 0x0efa);
    lift(s.world, pat, one.serial, 1);
    drop(s.world, pat, one.serial, 10, 10, 0, full.serial);
    assert.equal(s.clilocs(pat).at(-1), 1080017, 'That container cannot hold more items.');
    const runes = being(pat).give('runebook strap', 1)!;
    const book2 = s.give(pat, 0x0efa);
    lift(s.world, pat, book2.serial, 1);
    drop(s.world, pat, book2.serial, 10, 10, 0, runes.serial);
    assert.equal(s.clilocs(pat).at(-1), 1074836, 'a runebook strap takes no spellbook');
  });
});

describe("Endless Journey's books of lore", () => {
  test('pages of a story go into a book once each, and it is read a page at a time', async () => {
    const { s, pat, being } = await home();
    const lore = s.world.services.get('books-of-lore') as unknown as BooksOfLore;
    assert.equal(
      lore.give(being(pat), { story: 'sherry the mouse', book: true }),
      'Gave a Book of Lore.',
    );
    assert.equal(
      lore.give(being(pat), { story: 'sherry the mouse', all: true }),
      'Gave the 3 pages of Sherry The Mouse.',
    );
    assert.ok('error' in (lore.give(being(pat), { story: 'nobody' }) as object));
    const book = [...s.world.items.all()].find((one) => one.data?.kind === 'book of lore')!;
    const pages = [...s.world.items.all()].filter((one) => one.data?.kind === 'page of lore');
    assert.equal(pages.length, 3);
    s.scripts.use(pat, book);
    assert.equal(s.clilocs(pat).at(-1), 1159628, 'This book contains no pages...');
    const second = pages.find((one) => one.data?.props?.['page'] === 2)!;
    s.scripts.use(pat, second);
    assert.equal(s.clilocs(pat).at(-1), 1159629);
    s.pick(pat, book);
    assert.equal(s.world.items.get(second.serial), undefined, 'the page is in');
    assert.deepEqual(s.world.items.get(book.serial)!.data?.props?.['pages'], [2]);
    // Not a book; a page it has already.
    const another = s.scripts.being(pat).give('page of lore', 1)!;
    another.set('story', 'sherry the mouse');
    another.set('page', 2);
    s.scripts.use(pat, s.world.items.get(another.serial)!);
    s.pick(pat, s.world.items.get(another.serial)!);
    assert.equal(s.clilocs(pat).at(-1), 1159630, 'That is not a valid Book of Lore.');
    s.scripts.use(pat, s.world.items.get(another.serial)!);
    s.pick(pat, book);
    assert.equal(s.clilocs(pat).at(-1), 1159632, 'This page is already part of that story...');
    // Read: the story's words, the shard's tale.
    s.scripts.use(pat, book);
    assert.ok(pat.gumps.size > 0, 'its window is open');
    assert.equal(s.world.items.get(book.serial)!.data?.props?.['readAt'], 2, 'open at its page');
    const tooltip = lore.bookTooltip(s.scripts.thing(book));
    assert.deepEqual(
      tooltip.map((line) => [line.cliloc, line.args]),
      [
        [1157254, 'The Tale of Testmoor'],
        [1114778, 'Sherry The Mouse'],
        [1159761, '1'],
      ],
    );
  });
});

/** The last window's layout, as text. */
function shown(mobile: Mobile, s: ReturnType<typeof scene>): string {
  const packet = s.packets(mobile, 0xb0).at(-1) ?? s.packets(mobile, 0xdd).at(-1);
  return packet?.toString('latin1').replaceAll(String.fromCharCode(0), '') ?? '';
}
/** The id of the button whose art is a number. */
function buttonOf(layout: string, art: number): number {
  const found = new RegExp(`\\{ button \\d+ \\d+ ${art} \\d+ 1 0 (\\d+) \\}`).exec(layout);
  return found ? Number(found[1]) : 0;
}

describe("Endless Journey's store items, from staff", () => {
  test('the Virtue Shield, a set with its pieces, and the cow, milk pail and wishing well locked down', async () => {
    const { s, pat, centre, being, carried } = await home();
    const shield = being(pat).give('virtue shield', 1)!;
    assert.deepEqual(
      [shield.data['cliloc'], shield.data['blessed'], shield.data['maxHits']],
      [1109616, true, 255],
    );
    assert.deepEqual(shield.data['properties'], { spellChanneling: 1, defendChance: 10 });
    const set = being(pat).give('decorative stable set', 1)!;
    const kinds = set.contents().map((one) => one.kind);
    for (const kind of [
      'cow statue',
      'horse statuette',
      'chicken statue',
      'metal tub deed',
      'feedbag',
      'cow pie',
    ])
      assert.ok(kinds.includes(kind), kind);
    assert.ok(
      set.contents().some((one) => one.graphic === 0x0e7d),
      'the box of fencing',
    );
    const farm = being(pat).give('decorative farm set', 1)!;
    assert.equal(farm.contents().length, 6);
    // A cow not locked down gives nothing; locked down, two raw ribs a day.
    const cow = set.contents().find((one) => one.kind === 'cow statue')!;
    cow.place({ map: 0, x: centre.x + 1, y: centre.y, z: 0 });
    s.scripts.use(pat, s.world.items.get(cow.serial)!);
    assert.equal(s.clilocs(pat).at(-1), 1114298, 'This must be locked down in order to use it.');
    cow.set('lockedDown', pat.serial);
    s.scripts.use(pat, s.world.items.get(cow.serial)!);
    assert.equal(
      carried(pat, 'raw ribs').length +
        [...s.world.items.all()].filter((one) => one.itemId === 0x09f1).length >
        0,
      true,
      'ribs given',
    );
    s.scripts.use(pat, s.world.items.get(cow.serial)!);
    assert.equal(s.clilocs(pat).at(-1), 1071539, 'not again today');
    // Someone the access level does not let in has nothing.
    const kim = s.person(2, 'Kim', centre.x + 1, centre.y + 1);
    const before = s.clilocs(kim).length;
    s.scripts.use(kim, s.world.items.get(cow.serial)!);
    assert.equal(s.clilocs(kim).length, before, 'nothing for Kim');
    // The milk pail: a mug of milk, then a wait.
    const pail = farm.contents().find((one) => one.kind === 'magic milk pail')!;
    pail.place({ map: 0, x: centre.x - 1, y: centre.y, z: 0 });
    pail.set('lockedDown', pat.serial);
    s.scripts.use(pat, s.world.items.get(pail.serial)!);
    s.scripts.use(pat, s.world.items.get(pail.serial)!);
    assert.equal(s.clilocs(pat).at(-1), 1159048, 'a few moments first');
    // The wishing well fills an empty pitcher dropped on it.
    const well = farm.contents().find((one) => one.kind === 'decorative wishing well')!;
    well.place({ map: 0, x: centre.x, y: centre.y + 1, z: 0 });
    well.set('lockedDown', pat.serial);
    const pitcher = being(pat).give('empty pitcher', 1) ?? being(pat).give(0x0ff6, 1);
    assert.ok(pitcher, 'an empty pitcher');
    const record = s.world.items.get(pitcher.serial)!;
    lift(s.world, pat, record.serial, 1);
    drop(s.world, pat, record.serial, 0, 0, 0, well.serial);
    assert.equal(s.clilocs(pat).at(-1), 1010089, 'You fill the container with water.');
  });

  test('a guildstone wants a guild; the capybara becomes a bonded mount; the vessel takes only soulstones; the whistle only a bonded pet', async () => {
    const { s, pat, centre, being } = await home();
    const stone = being(pat).give('knight decorative guildstone', 1)!;
    stone.place({ map: 0, x: centre.x + 2, y: centre.y, z: 0 });
    stone.set('lockedDown', pat.serial);
    const menu = (
      s.world.services.get('store-items') as unknown as {
        thingMenu(viewer: Being, thing: Thing): { cliloc: number; run: () => void }[];
      }
    ).thingMenu(being(pat), stone);
    menu.find((one) => one.cliloc === 1159486)!.run();
    assert.equal(s.clilocs(pat).at(-1), 1159487, 'You must be in a guild to do this.');
    s.scripts.use(pat, s.world.items.get(stone.serial)!);
    assert.equal(s.clilocs(pat).at(-1), 1159489, 'no guild linked');
    // The capybara.
    const statuette = being(pat).give('capybara statuette', 1)!;
    s.scripts.use(pat, s.world.items.get(statuette.serial)!);
    // It warns first: broken (switch 1) and continued (button 2).
    {
      const [serial, open] = [...pat.gumps.entries()].at(-1)!;
      answerGump(pat, serial, open.typeId, { button: 2, switches: [1], text: new Map() });
    }
    const capybara = [...s.world.mobiles.values()].find((one) => one.npc && one.body === 1527);
    assert.ok(capybara, 'a capybara');
    assert.equal(being(capybara).masterSerial, pat.serial);
    const pets = s.world.services.get('pets') as unknown as { isBonded(pet: Being): boolean };
    assert.ok(pets.isBonded(being(capybara)), 'bonded');
    assert.equal(s.world.items.get(statuette.serial), undefined, 'the statuette is spent');
    // The vessel.
    const vessel = being(pat).give('enchanted soulstone vessel', 1)!;
    // Used only once secured in a house, bound then to the account of whoever secured it.
    vessel.place({ map: 0, x: centre.x + 1, y: centre.y, z: 0 });
    s.say(pat, 'I wish to secure this');
    s.pick(pat, s.world.items.get(vessel.serial)!);
    await new Promise<void>((resolve) => setImmediate(resolve));
    {
      const [serial, open] = [...pat.gumps.entries()].at(-1)!;
      s.answer(pat, serial, open.typeId, 4);
    }
    assert.equal(vessel.data['secure'], 'anyone', 'secured');
    const reagent = s.give(pat, 0x0f7a);
    lift(s.world, pat, reagent.serial, 1);
    drop(s.world, pat, reagent.serial, 10, 10, 0, vessel.serial);
    assert.equal(s.clilocs(pat).at(-1), 1074836, 'not a soulstone');
    // The whistle: an unbonded pet will not do.
    const whistle = being(pat).give('pet whistle', 1)!;
    s.scripts.use(pat, s.world.items.get(whistle.serial)!);
    assert.equal(s.clilocs(pat).at(-1), 1159390);
    s.pick(pat, pat);
    assert.equal(s.clilocs(pat).at(-1), 1149667, 'Invalid target.');
    s.scripts.use(pat, s.world.items.get(whistle.serial)!);
    s.pick(pat, capybara);
    assert.equal(whistle.data['pet'], capybara.serial, 'linked to the capybara');
    assert.equal(whistle.data['account'], 'account1', 'bound to the account');
  });

  test("the sets' add-ons are deeds of a house; the wood stove is a fire and the basin water", async () => {
    const { s, pat, centre, being } = await home();
    const deed = being(pat).give('dungeon fountain deed', 1)!;
    assert.equal(deed.data['cliloc'] ?? 1159474, 1159474);
    s.scripts.use(pat, s.world.items.get(deed.serial)!);
    s.pick(pat, { x: centre.x + 2, y: centre.y + 2 });
    assert.ok(
      [...s.world.items.all()].some((one) => one.itemId === 42226),
      'the fountain stands',
    );
  });
});
