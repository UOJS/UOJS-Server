import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Creature } from '../src/scripting/index.ts';
import type { CraftTrade } from '../src/world/content.ts';
import type { EraKey } from '../src/world/eras.ts';
import { HouseSystem } from '../src/world/houses.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { MultiData } from '../src/world/multis.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import {
  INNARD,
  INNARDS_PACK,
  MUTATION_CORE,
  innardsOf,
} from '../scripts/game/creatures/monsters/slimes-and-worms/plague-beast-dissection.ts';
import { bestiary } from './support/game.ts';
import { scene, withLuck } from './support/scene.ts';
import { SIGN, buildMultiFiles, testTerrain } from './support/terrain.ts';

/**
 * The third pass of the 3 December audit, crafting and housing: the pre-AOS house sign's condition line, the
 * crafting window in the client's own words, scissors on a plague beast lord's innards, and smelting counted by
 * the forge for the anti-macro rule.
 */

const DAY = 86_400_000;

describe('the house sign, single-clicked', () => {
  async function town(era: EraKey) {
    const s = scene();
    const terrain = testTerrain();
    s.world.tileData = terrain.data;
    s.world.map(0).tiles = terrain.tiles;
    const multis = buildMultiFiles();
    s.world.multis = MultiData.parse(multis.index, multis.data);
    s.world.setEra(era, { by: 'a test', backup: null });
    s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
    await s.scripts.load(null);
    assert.deepEqual(s.scripts.errors, []);
    const owner = s.person(1, 'Owner', 40, 46);
    const deed = s.scripts.being(owner).give('stone-and-plaster house deed', 1)!;
    s.scripts.use(owner, s.world.items.get(deed.serial)!);
    s.pick(owner, { x: 40, y: 44 });
    const house = [...s.world.houses.values()][0]!;
    assert.ok(house, 'the house stands');
    const sign = [...s.world.items.all()].find(
      (item) => item.itemId === SIGN && item.place.kind === 'world',
    )!;
    const edit = (change: Record<string, unknown>): void =>
      s.world.setScriptData('houses', `house:${house.serial}`, {
        ...(s.world.scriptData.get('houses')?.get(`house:${house.serial}`) as object),
        ...change,
      });
    const looks = (viewer: Mobile) => s.scripts.looks(s.world.items.get(sign.serial)!, viewer);
    return { s, owner, house, edit, looks };
  }

  test('before Age of Shadows: how worn the house is, above its name', async () => {
    const { s, owner, house, edit, looks } = await town('uor');
    const viewer = s.person(2, 'Passer', 43, 44);
    assert.deepEqual(looks(viewer), ['This house is like new.', house.name]);
    edit({ lastRefreshed: Date.now() - 1 * DAY });
    assert.deepEqual(looks(viewer), ['This house is slightly worn.', house.name]);
    edit({ lastRefreshed: Date.now() - 4.9 * DAY });
    assert.deepEqual(looks(owner), ['This house is in danger of collapsing.', house.name]);
  });

  test("a house that never decays (a staff member's) shows its name alone", async () => {
    const { s, owner, house, looks } = await town('uor');
    owner.accessLevel = 4;
    assert.equal(looks(s.person(2, 'Passer', 43, 44)), house.name);
  });

  test('from Age of Shadows the name alone: the condition is on its tooltip', async () => {
    const { s, house, looks } = await town('aos');
    assert.equal(looks(s.person(2, 'Passer', 43, 44)), house.name);
  });
});

describe("the crafting window in the client's words", () => {
  const SMITHING = SKILL_NAMES.indexOf('Blacksmithy');
  const [KATANA, DAGGER, TONGS, ANVIL, FORGE, INGOTS] = [
    0x13ff, 0x0f52, 0x0fbb, 0x0faf, 0x0fb1, 0x1bf2,
  ];
  const gid = (type: number, index: number): number => 1 + type + index * 7;
  const CRAFTS: Record<string, CraftTrade> = {
    Blacksmithy: {
      skill: SMITHING,
      chanceAtMin: 0,
      recipes: [
        {
          label: 'katana',
          nameCliloc: 1025119,
          graphic: KATANA,
          group: 'Bladed',
          groupCliloc: 1011081,
          skill: [44.1, 94.1],
          needs: [{ label: 'iron ingot', graphics: [INGOTS], amount: 8 }],
        },
        {
          label: 'a smith dagger',
          graphic: DAGGER,
          group: 'Bladed',
          skill: [0, 50],
          needs: [{ label: 'iron ingot', graphics: [INGOTS], amount: 3 }],
        },
      ],
    },
  };

  test("a group, a thing and the thing's own window say the client's words where the content has them", async () => {
    const s = scene();
    s.world.content = {
      ...s.world.content,
      crafts: { ...s.world.content.crafts, ...CRAFTS },
    } as typeof s.world.content;
    await s.scripts.load(null);
    assert.deepEqual(s.scripts.errors, []);
    s.clock.advance(100);
    s.world.items.create(ANVIL, { kind: 'world', map: 0, x: 31, y: 30, z: 0 });
    s.world.items.create(FORGE, { kind: 'world', map: 0, x: 30, y: 32, z: 0 });
    const hob = s.person(1, 'Hob', 30, 30, { [SMITHING]: 100 });
    const tongs = s.give(hob, TONGS);
    s.give(hob, INGOTS, 80);
    const layout = (): string =>
      (s.packets(hob, 0xb0).at(-1)?.toString('latin1') ?? '').replace(/\0/g, '');
    const press = (button: number): void => {
      const [serial, open] = [...hob.gumps.entries()].at(-1) ?? [];
      assert.ok(serial !== undefined && open, 'no window is open');
      s.answer(hob, serial, open.typeId, button);
    };
    s.scripts.use(hob, tongs);
    // The group, by its number, a little lower than a plain label, as the client sets it.
    assert.match(layout(), /xmfhtmlgumpcolor 50 83 150 18 1011081 /);
    assert.doesNotMatch(layout(), /Bladed/);
    press(gid(0, 0));
    // The katana by its number; the dagger, which has none, by its words.
    assert.match(layout(), /xmfhtmlgumpcolor 255 63 220 18 1025119 /);
    assert.doesNotMatch(layout(), /katana/);
    assert.match(layout(), /a smith dagger/);
    press(gid(2, 0));
    assert.match(layout(), /xmfhtmlgumpcolor 330 40 180 18 1025119 /, "the thing's own window");
    press(0);
    press(gid(1, 0));
    withLuck(0.99, () => s.clock.advance(2600));
    press(gid(6, 3)); // LAST TEN
    assert.match(layout(), /xmfhtmlgumpcolor 255 63 220 18 1025119 /, 'LAST TEN too');
  });
});

describe("scissors on a plague beast lord's innards", () => {
  const KEYS = new Set([
    'plaguebeastlord',
    'plaguebeast',
    INNARD,
    INNARDS_PACK,
    MUTATION_CORE,
    'plague-beast-dissection',
  ]);

  test('the scissors a player holds cut a rock organ open, as the dissection says', async () => {
    const s = scene();
    for (const kind of (await bestiary()).filter((one) => KEYS.has(one.key)))
      s.scripts.builtin(kind);
    s.world.setEra('lbr', { by: 'a test', backup: null });
    await s.scripts.load(null);
    const made = s.npcs.spawn('plaguebeastlord', { map: 0, x: 34, y: 30, z: 0 }, 0);
    assert.ok(made);
    const lord = s.scripts.being(made) as Creature;
    const cutter = s.person(0x7501, 'Cutter', 35, 30);
    const who: Being = s.scripts.being(cutter);
    lord.order('paralyzed', who);
    withLuck(0, () => lord.order('carve', who));
    const pack = innardsOf(lord);
    assert.ok(pack, 'its innards are laid out');
    const organs = (): { opened: boolean; serial?: number }[] =>
      pack.data['organs'] as { opened: boolean; serial?: number }[];
    const rock = s.world.items.get(organs()[0]!.serial!)!;
    const scissors = s.give(cutter, 0x0f9f);
    s.scripts.use(cutter, scissors);
    s.pick(cutter, rock);
    assert.ok(
      !s.clilocs(cutter).includes(502440),
      'not "Scissors can not be used on that to produce anything."',
    );
    for (let i = 0; i < 7; i++) s.clock.advance(500);
    assert.equal(organs()[0]!.opened, true, 'cut open in three seconds');
    // On the lord itself: its skin is too tough (said over the scissors), and nothing else is said.
    const told = s.clilocs(cutter).length;
    s.scripts.use(cutter, scissors);
    s.pick(cutter, made);
    assert.deepEqual(
      s.clilocs(cutter).slice(told),
      [502434, 1071918],
      "What should I use these scissors on? / You can't cut through the plague beast's amorphous skin with scissors!",
    );
  });
});

describe('smelting and the anti-macro rule', () => {
  const MINING = SKILL_NAMES.indexOf('Mining');
  const [ORE, FORGE] = [0x19b9, 0x0fb1];

  async function smelter(era: EraKey) {
    const s = scene();
    s.world.setEra(era, { by: 'a test', backup: null });
    await s.scripts.load(null);
    s.world.items.create(FORGE, { kind: 'world', map: 0, x: 35, y: 31, z: 0 });
    const miner = s.person(1, 'Smelter', 34, 30, { [MINING]: 50 });
    /** Smelts a fresh pile, standing at one spot and then the next (blocks of five tiles apart). */
    const smeltFrom = (x: number): void => {
      s.world.relocate(miner, { map: 0, x, y: 30, z: 0 });
      const ore = s.give(miner, ORE, 2);
      withLuck(0, () => s.scripts.use(miner, ore));
      s.clock.advance(1000);
    };
    return { s, miner, smeltFrom };
  }

  test("before Mondain's Legacy a forge teaches three times running, wherever about it the smelter stands", async () => {
    const { miner, smeltFrom } = await smelter('lbr');
    for (const x of [34, 35, 34, 35]) smeltFrom(x);
    assert.equal(miner.skills[MINING], 503, 'three gains, not four');
  });

  test("from Mondain's Legacy there is no such rule", async () => {
    const { miner, smeltFrom } = await smelter('ml');
    for (const x of [34, 35, 34, 35]) smeltFrom(x);
    assert.equal(miner.skills[MINING], 504);
  });
});
