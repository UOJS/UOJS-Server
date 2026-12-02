import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Recipe, Thing } from '../src/scripting/index.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { mlQuest, mlQuester, obtain } from '../scripts/game/quests/_ml-quests.ts';
import { mlWorld } from './support/ml-quests.ts';
import { withLuck } from './support/scene.ts';

/**
 * Mondain's Legacy's woodworking: the coloured woods cut from trees
 * (game/crafting/gathering.ts), worked by carpenters and bowyers with what each wood gives
 * (game/crafting/crafting.ts, game/crafting/_materials.ts), their runic tools (crafting/runic-tools.ts) from
 * the craftsmen's satchels (quests/reward-bags.ts), and making things as quest
 * items for the quests that ask for them (game/quests/ml-quests.ts).
 */

const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const [FLETCHING, CARPENTRY, LUMBERJACKING] = [
  skill('Bowcraft and Fletching'),
  skill('Carpentry'),
  skill('Lumberjacking'),
];
const FLETCHERS_TOOLS = 0x1022;
const SAW = 0x1034;
const HATCHET = 0x0f43;
const BOARD = 0x1bd7;
const SHAFT = 0x1bd4;
const BOW = 0x13b2;
const TREE = 0x0cca;

mlQuest({
  key: 'bows for the watch',
  title: 'Bows for the Watch',
  description: 'Make me a bow.',
  objectives: [obtain(BOW, 'bow', 1)],
  rewards: [{ name: 'thanks' }],
});
mlQuest({
  key: 'shafts for the fletcher',
  title: 'Shafts',
  description: 'Make me shafts.',
  objectives: [obtain(SHAFT, 'shafts', 10)],
  rewards: [{ name: 'thanks' }],
});
mlQuester('bowgiver', { quests: ['bows for the watch'] });
mlQuester('shaftgiver', { quests: ['shafts for the fletcher'] });

interface Crafting {
  recipes(trade: string): readonly Recipe[];
  make(by: Being, tool: Thing, trade: string, recipe: Recipe): void;
  enhance(by: Being, tool: Thing, thing: Thing): void;
}

const BOARDS = (amount: number) => ({ label: 'boards', graphics: [BOARD], amount });
const STAFF = 0x0e89;
const WOODLAND_CHEST = 0x2b67;
/** A carpenter's list of the tests' own: a staff, a shield, a piece of woodland armour, a box, a chair. */
const CARPENTRY_LIST = {
  skill: CARPENTRY,
  chanceAtMin: 0.5,
  recipes: [
    {
      label: 'quarter staff',
      graphic: STAFF,
      group: 'Weapons',
      skill: [0, 50],
      needs: [BOARDS(6)],
    },
    { label: 'wooden shield', graphic: 0x1b7a, group: 'Armor', skill: [0, 50], needs: [BOARDS(9)] },
    {
      label: 'woodland chest',
      graphic: WOODLAND_CHEST,
      group: 'Armor',
      skill: [0, 50],
      since: 'ml',
      needs: [BOARDS(20), { label: 'bark fragments', graphics: [0x318f], amount: 6 }],
    },
    {
      label: 'wooden box',
      graphic: 0x09aa,
      group: 'Containers',
      skill: [0, 50],
      needs: [BOARDS(10)],
    },
    {
      label: 'wooden chair',
      graphic: 0x0b57,
      group: 'Furniture',
      skill: [0, 50],
      needs: [BOARDS(13)],
    },
  ],
} as const;

async function woodshop(era: 'ml' | 'se' = 'ml') {
  const w = await mlWorld(era);
  const { s } = w;
  s.world.content = {
    ...s.world.content,
    crafts: { ...s.world.content.crafts, Carpentry: CARPENTRY_LIST as never },
    weapons: new Map([
      ...s.world.content.weapons,
      [
        STAFF,
        {
          skill: SKILL_NAMES.indexOf('Mace Fighting'),
          damage: [8, 28],
          speed: 48,
          strength: 30,
          action: 12,
          hitSound: 0x233,
          missSound: 0x239,
          twoHanded: true,
        } as never,
      ],
    ]),
    armor: new Map([...s.world.content.armor, [WOODLAND_CHEST, 30]]),
  };
  // Without the client's data: the shield is carried as a shield, the box holds things, wood piles up, as the data has them.
  const traits = s.world.traits.bind(s.world);
  s.world.traits = (id: number) =>
    id === 0x1b7a
      ? { layer: 2, container: false, stackable: false }
      : id === 0x09aa
        ? { layer: 0, container: true, stackable: false }
        : id === BOARD || id === 0x1bdd || id === SHAFT
          ? { layer: 0, container: false, stackable: true }
          : traits(id);
  const crafting = s.world.services.get('crafting') as unknown as Crafting;
  const pack = (m: Mobile): Thing => w.being(m).pack!;
  const recipe = (trade: string, label: string): Recipe => {
    const found = crafting.recipes(trade).find((r) => r.label === label);
    assert.ok(found, `no recipe for ${label}`);
    return found;
  };
  const record = (thing: Thing): ItemRecord => s.world.items.get(thing.serial) as ItemRecord;
  /** Makes a thing with a tool, waits, and returns what the maker was told. */
  const make = (m: Mobile, tool: Thing, trade: string, label: string): string[] => {
    const before = s.told(m).length;
    crafting.make(w.being(m), tool, trade, recipe(trade, label));
    s.clock.advance(2600);
    return s.told(m).slice(before);
  };
  const newest = (m: Mobile, graphic: number): Thing | undefined =>
    pack(m)
      .contents()
      .filter((one) => one.graphic === graphic)
      .at(-1);
  const props = (thing: Thing | undefined): Record<string, number> =>
    (thing?.data['properties'] as Record<string, number> | undefined) ?? {};
  const resists = (thing: Thing | undefined): Record<string, number> =>
    (thing?.data['resists'] as Record<string, number> | undefined) ?? {};
  return { ...w, crafting, pack, recipe, record, make, newest, props, resists };
}

describe("Mondain's Legacy's coloured woods", () => {
  test('a bowyer works a wood with the skill for it: its colour, its name, and what it gives a bow', async () => {
    const w = await woodshop();
    const bowyer = w.s.person(1, 'Wat', 120, 120, { [FLETCHING]: 100 });
    const tools = w.pack(bowyer).add(FLETCHERS_TOOLS, 1)!;
    w.pack(bowyer).add('oak board', 20);
    w.pack(bowyer).add(BOARD, 7);
    w.being(bowyer).data['craft wood'] = 'oak';
    const made = withLuck(0.99, () => w.make(bowyer, tools, 'BowFletching', 'bow'));
    assert.deepEqual(made, ['You create the item.']);
    const bow = w.newest(bowyer, BOW);
    assert.equal(bow?.hue, 0x7da);
    assert.equal(bow?.data['material'], 'oak');
    assert.deepEqual(w.props(bow), { luck: 40, damageIncrease: 5 });
    // Seven of the oak taken; the plain boards left as they were.
    const oak = w
      .pack(bowyer)
      .contents()
      .filter((one) => one.kind === 'oak board')
      .reduce((n, one) => n + one.amount, 0);
    assert.equal(oak, 13);
    assert.equal(
      w
        .pack(bowyer)
        .contents()
        .filter((one) => one.graphic === BOARD && one.kind === undefined)
        .reduce((n, one) => n + one.amount, 0),
      7,
    );
    // Frostwood takes 95: below it, the client's words.
    w.being(bowyer).data['craft wood'] = 'frostwood';
    w.pack(bowyer).add('frostwood board', 7);
    const bowyerSkill = bowyer.skills[FLETCHING];
    bowyer.skills[FLETCHING] = 900;
    assert.deepEqual(w.make(bowyer, tools, 'BowFletching', 'bow'), [
      'You cannot work this strange and unusual wood.',
    ]);
    bowyer.skills[FLETCHING] = bowyerSkill!;
    withLuck(0.99, () => w.make(bowyer, tools, 'BowFletching', 'bow'));
    const cold = w.newest(bowyer, BOW);
    assert.deepEqual(cold?.data['damageKinds'], { cold: 40 });
    assert.deepEqual(w.props(cold), { damageIncrease: 12 });
    // Without enough of the wood chosen, it says which.
    w.being(bowyer).data['craft wood'] = 'ash';
    assert.match(w.make(bowyer, tools, 'BowFletching', 'bow')[0] ?? '', /not have enough ash/);
    // Shafts of oak are plain shafts, the oak spent.
    w.being(bowyer).data['craft wood'] = 'oak';
    assert.deepEqual(w.make(bowyer, tools, 'BowFletching', 'shaft'), ['You create 13 of them.']);
    assert.equal(w.newest(bowyer, SHAFT)?.hue, 0);
    assert.deepEqual(
      w.s.events
        .filter((e) => e.type === 'craft.made')
        .map((e) => [e.data['item'], e.data['material']]),
      [
        ['bow', 'oak'],
        ['bow', 'frostwood'],
        ['shaft', 'oak'],
      ],
    );
    assert.deepEqual(w.s.scripts.errors, []);
  });

  test('a carpenter: armour and shields take their own resistances; heartwood one thing of its list; furniture keeps its colour', async () => {
    const w = await woodshop();
    const carpenter = w.s.person(1, 'Joe', 120, 120, { [CARPENTRY]: 120 });
    const saw = w.pack(carpenter).add(SAW, 1)!;
    w.being(carpenter).data['craft wood'] = 'ash';
    w.pack(carpenter).add('ash board', 9);
    withLuck(0.99, () => w.make(carpenter, saw, 'Carpentry', 'wooden shield'));
    const shield = w.newest(carpenter, w.recipe('Carpentry', 'wooden shield').graphic);
    assert.equal(shield?.hue, 0x4a7);
    assert.equal(w.resists(shield)['energy'], 3);
    assert.equal(w.props(shield)['lowerRequirements'], 3);
    // An exceptional shield is given no resistance for its make, nor for Arms Lore: only its wood's. Before Mondain's Legacy it was.
    w.pack(carpenter).add('ash board', 9);
    assert.deepEqual(
      withLuck(0, () => w.make(carpenter, saw, 'Carpentry', 'wooden shield')),
      ["You create an exceptional quality item and affix your maker's mark."],
    );
    const fine = w.newest(carpenter, w.recipe('Carpentry', 'wooden shield').graphic);
    assert.deepEqual([fine?.data['quality'], w.resists(fine)], ['exceptional', { energy: 3 }]);
    const old = await woodshop('se');
    const joiner = old.s.person(1, 'Jon', 120, 120, { [CARPENTRY]: 120 });
    const plane = old.pack(joiner).add(SAW, 1)!;
    old.pack(joiner).add(BOARD, 9);
    withLuck(0, () => old.make(joiner, plane, 'Carpentry', 'wooden shield'));
    const older = old.newest(joiner, old.recipe('Carpentry', 'wooden shield').graphic);
    assert.deepEqual(
      [older?.data['quality'], Object.values(old.resists(older)).reduce((sum, n) => sum + n, 0)],
      ['exceptional', 15],
    );

    w.being(carpenter).data['craft wood'] = 'yew';
    w.pack(carpenter).add('yew board', 20);
    w.pack(carpenter).add('bark fragment', 6);
    withLuck(0.99, () => w.make(carpenter, saw, 'Carpentry', 'woodland chest'));
    const chest = w.newest(carpenter, w.recipe('Carpentry', 'woodland chest').graphic);
    assert.equal(chest?.data['material'], 'yew');
    assert.equal(w.props(chest)['regenHits'], 1);
    assert.ok((w.resists(chest)['physical'] ?? 0) >= 6, JSON.stringify(chest?.data));

    // Heartwood: one of its six, nothing else.
    w.being(carpenter).data['craft wood'] = 'heartwood';
    for (let i = 0; i < 6; i++) {
      w.pack(carpenter).add('heartwood board', 6);
      withLuck((i + 0.5) / 6, () => w.make(carpenter, saw, 'Carpentry', 'quarter staff'));
    }
    const staves = w
      .pack(carpenter)
      .contents()
      .filter((one) => one.data['material'] === 'heartwood' && one.arms?.weapon);
    assert.ok(staves.length > 0);
    for (const staff of staves) {
      const own = w.props(staff);
      // An exceptional one has a point of Damage Increase besides for its maker's twenty Arms Lore (every human's least).
      const fine = staff.data['quality'] === 'exceptional';
      const keys = Object.keys(own).filter(
        (key) => !(fine && key === 'damageIncrease' && own[key] === 1),
      );
      assert.equal(keys.length, 1, JSON.stringify(own));
    }

    // A wooden box of bloodwood is of its colour; a chair keeps its own.
    w.being(carpenter).data['craft wood'] = 'bloodwood';
    w.pack(carpenter).add('bloodwood board', 30);
    withLuck(0.99, () => w.make(carpenter, saw, 'Carpentry', 'wooden box'));
    const box = w.newest(carpenter, w.recipe('Carpentry', 'wooden box').graphic);
    assert.equal(box?.hue, 0x4aa);
    assert.equal(box?.data['material'], undefined);
    withLuck(0.99, () => w.make(carpenter, saw, 'Carpentry', 'wooden chair'));
    assert.equal(w.newest(carpenter, w.recipe('Carpentry', 'wooden chair').graphic)?.hue, 0);
    assert.deepEqual(w.s.scripts.errors, []);
  });

  test('a carpenter enhances a plain staff with a wood; before Mondain’s Legacy no wood is offered', async () => {
    const w = await woodshop();
    const carpenter = w.s.person(1, 'Joe', 120, 120, { [CARPENTRY]: 120 });
    const saw = w.pack(carpenter).add(SAW, 1)!;
    w.pack(carpenter).add(BOARD, 6);
    withLuck(0.99, () => w.make(carpenter, saw, 'Carpentry', 'quarter staff'));
    const staff = w.newest(carpenter, w.recipe('Carpentry', 'quarter staff').graphic)!;
    assert.equal(staff.data['material'], undefined);
    w.being(carpenter).data['craft wood'] = 'oak';
    w.pack(carpenter).add('oak board', 6);
    withLuck(0.5, () => w.crafting.enhance(w.being(carpenter), saw, staff));
    assert.ok(w.s.clilocs(carpenter).includes(1061008), 'enhanced');
    assert.equal(staff.data['material'], 'oak');
    assert.equal(staff.hue, 0x7da);
    assert.equal(w.props(staff)['luck'], 40);

    const old = await woodshop('se');
    const before = old.s.person(1, 'Ned', 120, 120, { [CARPENTRY]: 120 });
    const tool = old.pack(before).add(SAW, 1)!;
    old.pack(before).add(BOARD, 6);
    old.being(before).data['craft wood'] = 'oak';
    withLuck(0.99, () => old.make(before, tool, 'Carpentry', 'quarter staff'));
    const plain = old.newest(before, old.recipe('Carpentry', 'quarter staff').graphic);
    assert.equal(plain?.hue, 0, 'no wood is worked before Mondain’s Legacy');
    assert.equal(plain?.data['material'], undefined);
  });

  test('a runic saw of a wood gives what it makes of that wood magic properties', async () => {
    const w = await woodshop();
    const carpenter = w.s.person(1, 'Joe', 120, 120, { [CARPENTRY]: 120 });
    const saw = w.pack(carpenter).add('heartwood runic dovetail saw', 1)!;
    assert.equal(saw.hue, 0x4a9);
    w.being(carpenter).data['craft wood'] = 'heartwood';
    w.pack(carpenter).add('heartwood board', 6);
    w.make(carpenter, saw, 'Carpentry', 'quarter staff');
    const staff = w.newest(carpenter, w.recipe('Carpentry', 'quarter staff').graphic)!;
    const data = staff.data;
    const given =
      Object.keys(w.props(staff)).length +
      Object.keys(w.resists(staff)).length +
      (data['slayer'] ? 1 : 0) +
      (data['damageKinds'] ? 1 : 0);
    // Heartwood's runic gives four, and the wood one of its own (a property may be given twice over).
    assert.ok(given >= 3, JSON.stringify(data));
    assert.equal(saw.data['uses'], 49);
    // The fletcher's tools of a wood open bowcraft.
    const bowyer = w.s.person(2, 'Wat', 121, 120, { [FLETCHING]: 100 });
    const fletcher = w.pack(bowyer).add('oak runic fletcher tool', 1)!;
    assert.equal(w.s.scripts.use(bowyer, w.record(fletcher)), true);
    assert.ok(bowyer.gumps.size > 0, 'its trade opens');
  });

  test("a fletcher's satchel may hold runic fletcher's tools, and a carpenter's a runic saw", async () => {
    const w = await woodshop();
    const hero = w.s.person(1, 'Hero', 120, 120);
    let tools: Thing | undefined;
    for (let i = 0; i < 2000 && !tools; i++) {
      const satchel = w.pack(hero).add('fletcher craftsman satchel', 1)!;
      tools = satchel.contents().find((one) => one.kind?.endsWith('runic fletcher tool'));
      satchel.remove();
    }
    assert.ok(tools, 'one in a hundred');
    assert.ok([45, 35, 25, 15].includes(Number(tools.data['uses'])));
    let saw: Thing | undefined;
    for (let i = 0; i < 2000 && !saw; i++) {
      const satchel = w.pack(hero).add('carpenters craftsman satchel', 1)!;
      saw = satchel.contents().find((one) => one.kind?.endsWith('runic dovetail saw'));
      satchel.remove();
    }
    assert.ok(saw);
    const uses: Record<string, number> = { oak: 45, ash: 35, yew: 25, heartwood: 15 };
    assert.equal(saw.data['uses'], uses[saw.kind!.split(' ')[0]!]);
  });

  test('a tree is of one wood, coloured logs for the skilled; a grandmaster finds more besides', async () => {
    const w = await woodshop();
    const { s } = w;
    s.world.map(0).tiles = {
      contains: () => true,
      landId: () => 3,
      landZ: () => 0,
      // A forest: a tree every fourth tile, each in a bank of its own.
      staticsAt: (x: number, y: number) => (x % 4 === 1 && y % 4 === 0 ? [{ id: TREE, z: 0 }] : []),
    } as never;
    const novice = s.person(1, 'Ned', 124, 120, { [LUMBERJACKING]: 60 });
    const master = s.person(2, 'Meg', 126, 120, { [LUMBERJACKING]: 100 });
    const axes = [novice, master].map((m) => {
      const axe = w.pack(m).add(HATCHET, 1)!;
      axe.set('uses', 100_000);
      return w.record(axe);
    });
    // A tree afresh each time: one row of trees each, two hundred along it.
    for (let round = 0; round < 200; round++) {
      for (const [i, m] of [novice, master].entries()) {
        const tree = { x: 1 + 4 * round, y: 400 + 40 * i };
        // The novice learns nothing on the way: sixty, short of oak, all along.
        novice.skills[LUMBERJACKING] = 600;
        s.world.relocate(m, { x: tree.x - 1, y: tree.y, z: 0 });
        s.scripts.use(m, axes[i]!);
        s.pick(m, tree);
        s.clock.advance(3300);
      }
    }
    const kinds = (m: Mobile): string[] => [
      ...new Set(
        w
          .pack(m)
          .contents()
          .flatMap((one) => (one.kind?.endsWith(' log') ? [one.kind] : [])),
      ),
    ];
    assert.deepEqual(kinds(novice), [], 'sixty is short of oak');
    assert.ok(kinds(master).length > 0, 'a master finds coloured logs');
    for (const kind of kinds(master)) {
      const log = w
        .pack(master)
        .contents()
        .find((one) => one.kind === kind);
      assert.ok(log && log.hue !== 0);
    }
    assert.ok(
      s.events.some((e) => e.type === 'resource.gathered' && typeof e.data['wood'] === 'string'),
    );
    assert.ok(
      s.events.some((e) => e.type === 'resource.gathered' && e.data['bonus'] === true),
      'a grandmaster finds bark, fungi, a switch, a plant or amber now and then',
    );
    assert.ok(!s.events.some((e) => e.data['bonus'] === true && e.data['name'] === 'Ned'));
    assert.deepEqual(s.scripts.errors, []);
  });
});

describe("Mondain's Legacy's races at harvesting", () => {
  /** Cuts a fresh tree (and, for ore, digs a fresh bank) so many times each, for each of some people: what each had, a pile at a time. */
  async function harvest(era: 'ml' | 'se', what: 'wood' | 'ore', times: number) {
    const w = await woodshop(era);
    const { s } = w;
    s.world.map(0).tiles = {
      contains: () => true,
      landId: (x: number, y: number) => (what === 'ore' && y % 4 === 0 && x % 8 === 1 ? 220 : 3),
      landZ: () => 0,
      staticsAt: (x: number, y: number) =>
        what === 'wood' && x % 4 === 1 && y % 4 === 0 ? [{ id: TREE, z: 0 }] : [],
    } as never;
    const skillName = what === 'wood' ? LUMBERJACKING : skill('Mining');
    const human = s.person(1, 'Hal', 0, 400, { [skillName]: 100 });
    const elf = s.person(2, 'Eli', 0, 440, { [skillName]: 100 });
    elf.record.race = elf.race = 'elf';
    elf.record.body = elf.body = 605;
    const got = new Map<Mobile, number[]>([
      [human, []],
      [elf, []],
    ]);
    const coloured = new Map<Mobile, number>([
      [human, 0],
      [elf, 0],
    ]);
    // The odds are compared over many digs: seeded, so a run is never unlucky enough to tip them.
    const random = Math.random;
    let seed = 20261129;
    Math.random = () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    try {
      for (const [row, m] of [human, elf].entries()) {
        const tool = w.pack(m).add(what === 'wood' ? HATCHET : 0x0e86, 1)!;
        tool.set('uses', 100_000);
        for (let i = 0; i < times; i++) {
          m.skills[skillName] = 1000;
          const spot = { x: 1 + (what === 'wood' ? 4 : 8) * i, y: 400 + 40 * row };
          s.world.relocate(m, { x: spot.x - 1, y: spot.y, z: 0 });
          const before = s.events.length;
          s.scripts.use(m, w.record(tool));
          s.pick(m, spot);
          s.clock.advance(3300);
          for (const e of s.events.slice(before))
            if (e.type === 'resource.gathered' && e.data['what'] === what) {
              got.get(m)!.push(Number(e.data['amount']));
              if (e.data['wood'] || e.data['metal']) coloured.set(m, coloured.get(m)! + 1);
            }
        }
      }
    } finally {
      Math.random = random;
    }
    return { w, human, elf, got, coloured };
  }

  test('a human one time in ten has a tenth more; an elf is the likelier to have the colour', async () => {
    const { human, elf, got, coloured } = await harvest('ml', 'wood', 400);
    const humans = got.get(human)!;
    assert.ok(humans.includes(11), 'eleven logs now and then');
    assert.ok(humans.filter((n) => n === 11).length < humans.length / 4);
    assert.ok(!got.get(elf)!.includes(11), 'an elf has no more');
    assert.ok(
      coloured.get(elf)! > coloured.get(human)!,
      `elf ${coloured.get(elf)}, human ${coloured.get(human)}`,
    );
  });

  test('ore too: three for two, now and then, for a human', async () => {
    const { human, elf, got, coloured } = await harvest('ml', 'ore', 300);
    assert.ok(got.get(human)!.includes(3));
    assert.ok(!got.get(elf)!.includes(3));
    assert.ok(coloured.get(elf)! > coloured.get(human)!);
  });

  test('before Mondain’s Legacy no race harvests otherwise', async () => {
    const { got } = await harvest('se', 'wood', 150);
    for (const amounts of got.values()) assert.deepEqual([...new Set(amounts)], [10]);
  });
});

describe("Mondain's Legacy's quests: things made as quest items", () => {
  test('made as quest items, what a quest asks for counts toward it; a handful is a pile of its own', async () => {
    const w = await woodshop();
    const bowyer = w.s.person(1, 'Wat', 120, 120, { [FLETCHING]: 100 });
    const tools = w.pack(bowyer).add(FLETCHERS_TOOLS, 1)!;
    w.pack(bowyer).add(BOARD, 40);
    w.pack(bowyer).add(SHAFT, 5);
    w.take(bowyer, w.giver('bowgiver', 121, 120));
    w.take(bowyer, w.giver('shaftgiver', 119, 120));
    assert.deepEqual(w.keys(bowyer), ['bows for the watch', 'shafts for the fletcher']);

    // The list's row turns it on.
    w.s.scripts.use(bowyer, w.record(tools));
    // The quest item row comes just before MAKE LAST, the list's last.
    const pressRow = (label: RegExp): void => {
      const [serial, open] = [...bowyer.gumps.entries()].at(-1)!;
      w.s.answer(
        bowyer,
        serial,
        open.typeId,
        lastRow(w.s.packets(bowyer, 0xb0).at(-1)!, label) - 1,
      );
    };
    pressRow(/Make quest items: no/);
    assert.equal(w.being(bowyer).data['craftQuestItem'], true);

    withLuck(0.99, () => w.make(bowyer, tools, 'BowFletching', 'bow'));
    const bow = w.newest(bowyer, BOW)!;
    assert.equal(bow.questItem, true);
    assert.ok(w.s.clilocs(bowyer).includes(1072353), 'You set the item to Quest Item status');
    assert.ok(w.s.clilocs(bowyer).includes(1072273), "You've completed a quest!");

    // Shafts: a pile of their own, not the five already had.
    w.make(bowyer, tools, 'BowFletching', 'shaft');
    const shafts = w
      .pack(bowyer)
      .contents()
      .filter((one) => one.graphic === SHAFT);
    assert.equal(shafts.length, 2);
    assert.ok(shafts.some((one) => one.questItem && one.amount === 33));
    assert.ok(shafts.some((one) => !one.questItem && one.amount === 5));
    assert.ok(w.s.events.some((e) => e.type === 'craft.made' && e.data['questItem'] === true));

    // What no quest asks for: said to match none.
    w.pack(bowyer).add(0x1bd1, 1);
    const before = w.s.clilocs(bowyer).length;
    w.make(bowyer, tools, 'BowFletching', 'crossbow bolt');
    assert.ok(w.s.clilocs(bowyer).slice(before).includes(1072355));
    // The bolt was of a shaft not marked: what is marked for a quest is kept for it.
    assert.ok(
      w
        .pack(bowyer)
        .contents()
        .some((one) => one.graphic === SHAFT && one.questItem && one.amount === 33),
    );
    // Off again, nothing is marked.
    w.s.scripts.use(bowyer, w.record(tools));
    pressRow(/Make quest items: yes/);
    assert.equal(w.being(bowyer).data['craftQuestItem'], false);
  });
});

/** The last row's button of a list, once its words are seen to match among the window's lines. */
function lastRow(packet: Buffer, label: RegExp): number {
  const length = packet.readUInt16BE(19);
  const layout = packet.subarray(21, 21 + length).toString('latin1');
  let at = 21 + length;
  const count = packet.readUInt16BE(at);
  at += 2;
  const lines: string[] = [];
  for (let i = 0; i < count; i++) {
    const chars = packet.readUInt16BE(at);
    at += 2;
    lines.push(
      Buffer.from(packet.subarray(at, at + chars * 2))
        .swap16()
        .toString('utf16le'),
    );
    at += chars * 2;
  }
  assert.ok(
    lines.some((one) => label.test(one)),
    `no row "${String(label)}" in ${lines.join(' / ')}`,
  );
  const buttons = [...layout.matchAll(/button (?:\S+ ){4}1 0 (\d+)/g)].map((m) => Number(m[1]));
  return Math.max(...buttons);
}
