import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rename, rm, rmdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { ManualClock } from '@uojs/protocol';
import { createLogger } from '../src/log.ts';
import { CombatSystem } from './support/engines.ts';
import { loadContent, suggestedContentDir } from '../src/world/content.ts';
import { GameLoop } from '../src/world/game-loop.ts';
import { Mobile, type CharacterRecord } from '../src/world/mobile.ts';
import { NpcSystem } from './support/engines.ts';
import { playable } from './support/playable.ts';
import { Skill } from '../src/world/skills.ts';
import { World } from '../src/world/world.ts';
import { TEST_MAPS } from './support/terrain.ts';

const KATANA = 0x13ff,
  PLATE_CHEST = 0x1415;
const log = createLogger('silent');

/** Entries in the form tools/content-extract writes them. */
const CREATURES = {
  GreatHart: {
    name: 'a great hart',
    bodyIds: [234],
    hits: [27, 41],
    damage: [5, 9],
    skills: { Wrestling: [29.8, 47.5] },
    fightMode: 'Aggressor',
    rangePerception: 10,
    passiveSpeed: 0.4,
    virtualArmor: 24,
  },
  Ettin: {
    nameList: 'ettin',
    bodyIds: [18],
    hits: [82, 99],
    damage: [7, 17],
    skills: { Wrestling: [50, 60] },
    fightMode: 'Closest',
    rangePerception: 14,
    passiveSpeed: 0.2,
    gold: [50, 100],
  },
  Orc: {
    nameList: 'orc',
    bodyIds: [17],
    hits: [58, 72],
    damage: [5, 7],
    skills: { Wrestling: [50.1, 70] },
    fightMode: 'Closest',
    rangePerception: 10,
  },
  Brigand: { bodyIds: [401, 400], hits: [50, 60], damage: [10, 23], fightMode: 'Closest' },
  Baker: { title: 'the baker', skills: { Cooking: [75, 98] } },
};
const CRAFTS = {
  Blacksmithy: {
    skill: 'Blacksmith',
    chanceAtMin: 0,
    recipes: [
      {
        item: 'PlateChest',
        itemIds: [PLATE_CHEST, 0x1416],
        group: 'Platemail',
        groupCliloc: 1111704,
        skill: [75, 125],
        needs: [{ item: 'IronIngot', itemIds: [0x1bf2, 0x1bef], amount: 25 }],
        // Made only once learnt from a recipe scroll, with 25 less skill than it shows; from Time of Legends on, by anyone.
        recipe: 300,
        recipeUntil: 'tol',
        minSkillOffset: 25,
      },
      {
        item: 'Arrow',
        itemIds: [0x0f3f],
        name: 'a fine arrow',
        groupCliloc: 1044565,
        skill: [0, 40],
        needs: [
          { item: 'Shaft', itemIds: [0x1bd4], amount: 1 },
          { item: 'Feather', itemIds: [0x1bd1], amount: 1 },
        ],
        alsoSkills: [{ skill: 'Tinkering', min: 10, max: 20 }],
        useAllRes: true,
        neverExceptional: true,
      },
      // A deed is made as anything is; a recipe with a need or a skill that cannot be read is not one to offer.
      {
        item: 'SmallForgeDeed',
        itemIds: [0x14f0],
        skill: [73.6, 98.6],
        needs: [{ item: 'IronIngot', itemIds: [0x1bf2], amount: 75 }],
      },
      {
        item: 'Riddle',
        itemIds: [0x9999],
        skill: [0, 10],
        needs: [{ item: 'Unknown', amount: 1 }],
      },
      {
        item: 'Puzzle',
        itemIds: [0x9998],
        skill: [0, 10],
        needs: [{ item: 'IronIngot', itemIds: [0x1bf2], amount: 1 }],
        alsoSkills: [{ skill: 'Juggling', min: 1, max: 2 }],
      },
      {
        item: 'NoSkill',
        itemIds: [0x9997],
        needs: [{ item: 'IronIngot', itemIds: [0x1bf2], amount: 1 }],
      },
    ],
  },
  Tailoring: {
    skill: 'Tailoring',
    chanceAtMin: 0.5,
    recipes: [
      {
        item: 'Cloak',
        itemIds: [0x1515],
        groupCliloc: 424242,
        skill: [41.4, 66.4],
        needs: [{ item: 'Cloth', itemIds: [0x1766], amount: 14 }],
      },
    ],
  },
  Juggling: {
    skill: 'Juggling',
    recipes: [
      {
        item: 'Ball',
        itemIds: [0x1],
        skill: [0, 1],
        needs: [{ item: 'Cloth', itemIds: [0x1766], amount: 1 }],
      },
    ],
  },
  Empty: { skill: 'Carpentry', recipes: [] },
};
describe('extracted content', () => {
  let dir: string;

  before(async () => {
    dir = await mkdtemp(join(tmpdir(), 'uojs-content-'));
    await writeFile(join(dir, 'creatures.json'), JSON.stringify(CREATURES));
    await writeFile(join(dir, 'crafts.json'), JSON.stringify(CRAFTS));
    await writeFile(
      join(dir, 'harvest.json'),
      JSON.stringify({
        ore: { land: [220, 221], fixtures: [0x53b] },
        sand: { land: [22], fixtures: [] },
        broken: { land: 'no' },
      }),
    );
  });

  after(() => rm(dir, { recursive: true, force: true }));

  test('suggests the correct content folder and loads it through a legacy config after the move', async () => {
    const server = join(dir, 'server');
    const content = join(server, 'content');
    const legacy = join(content, 'generated');
    await mkdir(legacy, { recursive: true });
    await writeFile(join(legacy, 'creatures.json'), JSON.stringify(CREATURES));
    assert.equal(suggestedContentDir(server), 'content/generated');
    assert.ok(loadContent(legacy, log).creatures['greathart']);

    await rename(join(legacy, 'creatures.json'), join(content, 'creatures.json'));
    await rmdir(legacy);

    assert.equal(suggestedContentDir(server), 'content');
    assert.ok(loadContent(legacy, log).creatures['greathart']);
  });

  test('without a content folder only the built-in set exists', () => {
    const content = loadContent(null, log);
    assert.ok(content.creatures['rabbit'] && content.creatures['orc']);
    // Townsfolk are not data: they are among the game's scripts.
    assert.equal(content.creatures['healer'], undefined);
    assert.equal(content.creatures['greathart'], undefined);
    // A dagger, a bow and the two crossbows, each in both the ways it can lie; and the seven shields.
    assert.equal(content.weapons.size, 8);
    assert.equal(content.armor.size, 7);
    assert.equal(loadContent(join(dir, 'missing'), log).weapons.size, 8);
  });

  test('creatures are taken when they have a body and numbers, and turned into what the server uses', () => {
    const { creatures } = loadContent(dir, log);
    assert.deepEqual(creatures['greathart'], {
      name: 'a great hart',
      bodies: [234],
      hits: [27, 41],
      stepMs: 400,
      notoriety: 3,
      damage: [5, 9],
      swingMs: 2000,
      wrestling: 39,
      aggroRange: 0,
      armor: 24,
    });
    // A creature that attacks on sight, named from a name list, with its gold.
    assert.deepEqual(creatures['ettin'], {
      name: 'an ettin',
      bodies: [18],
      hits: [82, 99],
      stepMs: 200,
      notoriety: 6,
      damage: [7, 17],
      swingMs: 2000,
      wrestling: 55,
      aggroRange: 10,
      gold: [50, 100],
    });
    // Extracted numbers replace the built-in ones, but gold the extract does not state is kept.
    assert.deepEqual(
      [creatures['orc']?.hits, creatures['orc']?.damage, creatures['orc']?.gold],
      [
        [58, 72],
        [5, 7],
        [30, 70],
      ],
    );
    // People are left out (they need clothes), as is anything without a body, and built-ins are untouched.
    assert.equal(creatures['brigand'], undefined);
    assert.equal(creatures['baker'], undefined);
    assert.equal(creatures['rabbit']?.name, 'a rabbit');
  });

  test('trades and where things are gathered are read from the data, over what is built in', () => {
    const bare = loadContent(null, log);
    assert.deepEqual(Object.keys(bare.crafts), ['BowFletching', 'Blacksmithy', 'Tinkering']);
    assert.deepEqual(Object.keys(bare.harvest), ['ore', 'wood']);

    const { crafts, harvest } = loadContent(dir, log);
    // A trade in the data is taken whole; one that is not keeps what is built in; one whose skill is unknown is left out.
    assert.deepEqual(Object.keys(crafts).sort(), [
      'Blacksmithy',
      'BowFletching',
      'Tailoring',
      'Tinkering',
    ]);
    assert.deepEqual(crafts['BowFletching'], bare.crafts['BowFletching']);
    const smith = crafts['Blacksmithy'];
    assert.deepEqual([smith?.skill, smith?.chanceAtMin], [Skill.blacksmithy, 0]);
    assert.deepEqual(smith?.recipes, [
      // The graphic it is made with, and the one it has turned the other way; the recipe scroll it is learnt from.
      {
        label: 'plate chest',
        graphic: PLATE_CHEST,
        alsoGraphics: [0x1416],
        group: 'Platemail',
        groupCliloc: 1111704,
        skill: [75, 125],
        needs: [{ label: 'iron ingot', graphics: [0x1bf2, 0x1bef], amount: 25 }],
        recipe: 300,
        recipeUntil: 'tol',
        minSkillOffset: 25,
      },
      // Named in words, grouped by a number the server has words for, made by the handful, and never exceptional.
      {
        label: 'a fine arrow',
        graphic: 0x0f3f,
        group: 'Ammunition',
        groupCliloc: 1044565,
        skill: [0, 40],
        needs: [
          { label: 'shaft', graphics: [0x1bd4], amount: 1 },
          { label: 'feather', graphics: [0x1bd1], amount: 1 },
        ],
        alsoSkills: [{ skill: Skill.tinkering, min: 10, max: 20 }],
        all: true,
        plain: true,
      },
      {
        label: 'small forge deed',
        graphic: 0x14f0,
        group: 'Other',
        skill: [73.6, 98.6],
        needs: [{ label: 'iron ingot', graphics: [0x1bf2], amount: 75 }],
      },
    ]);
    assert.deepEqual(
      crafts['Tailoring']?.recipes.map((r) => [r.label, r.group]),
      [['cloak', 'Other']],
    );

    assert.deepEqual(
      [harvest['ore'], harvest['sand'], harvest['wood'], harvest['broken']],
      [
        { land: [220, 221], fixtures: [0x53b] },
        { land: [22], fixtures: [] },
        bare.harvest['wood'],
        undefined,
      ],
    );
  });

  test('armour absorbs part of a blow, more where it is heavier, and never for the unarmoured', () => {
    const world = new World(TEST_MAPS);
    // A plate chest's rating, as its item script says (game/items/catalogue).
    world.content = { ...loadContent(dir, log), armor: new Map([[PLATE_CHEST, 40]]) };
    const loop = new GameLoop(new ManualClock());
    const npcs = new NpcSystem(world, loop);
    const combat = new CombatSystem(world, loop, npcs);
    playable(world, loop, npcs, combat);
    const record: CharacterRecord = {
      serial: 1,
      name: 'A',
      female: false,
      body: 400,
      hue: 0,
      map: 0,
      x: 5,
      y: 5,
      z: 0,
      direction: 0,
      str: 50,
      dex: 50,
      int: 10,
    };
    const fighter = new Mobile(record);
    world.add(fighter);

    const sample = (target: Mobile): number[] =>
      Array.from({ length: 4000 }, () => 1000 - combat.absorbed(target, 1000));
    assert.deepEqual(new Set(sample(fighter)), new Set([0]), 'bare skin absorbed something');

    // A plate chest is rated 40. Struck there, it takes 20 to 39 itself and the armour as a whole (14) another 2 to 4; elsewhere only a point or two.
    world.items.create(PLATE_CHEST, { kind: 'equipped', parent: fighter.serial, layer: 13 });
    const armoured = sample(fighter);
    assert.equal(Math.max(...armoured), 43);
    assert.equal(Math.min(...armoured.filter((a) => a > 4)), 22);
    const hits = armoured.filter((a) => a > 4).length / armoured.length;
    assert.ok(hits > 0.3 && hits < 0.4, `chest was hit ${(hits * 100).toFixed(0)}% of the time`);

    // A creature's natural armour applies wherever it is hit.
    const hart = npcs.spawn('greathart', { map: 0, x: 6, y: 5, z: 0 });
    assert.ok(hart);
    const natural = sample(hart);
    assert.ok(
      Math.max(...natural) <= 8 && natural.filter((a) => a > 0).length > natural.length * 0.8,
    );
    npcs.remove(hart);
  });

  test('a weapon in hand is what a fighter swings', async () => {
    const world = new World(TEST_MAPS);
    // A katana's numbers, as its item script says (game/items/catalogue).
    const content = loadContent(dir, log);
    world.content = {
      ...content,
      weapons: new Map([
        ...content.weapons,
        [KATANA, { skill: Skill.swordsmanship, damage: [5, 26] as const, speed: 58 }],
      ]),
    };
    const clock = new ManualClock();
    const loop = new GameLoop(clock);
    const npcs = new NpcSystem(world, loop);
    const combat = new CombatSystem(world, loop, npcs);
    playable(world, loop, npcs, combat);
    npcs.combat = combat;
    loop.start();

    const record: CharacterRecord = {
      serial: 1,
      name: 'A',
      female: false,
      body: 400,
      hue: 0,
      map: 0,
      x: 5,
      y: 5,
      z: 0,
      direction: 0,
      str: 50,
      dex: 50,
      int: 10,
    };
    const fighter = new Mobile(record);
    world.add(fighter);
    world.items.create(KATANA, { kind: 'equipped', parent: fighter.serial, layer: 1 });
    const hart = npcs.spawn('greathart', { map: 0, x: 6, y: 5, z: 0 });
    assert.ok(hart);

    assert.equal(combat.attack(fighter, hart), true);
    clock.advance(60_000);
    // Swordsmanship, not wrestling, is the skill that was used and so the one that rose.
    assert.ok((fighter.skills[Skill.swordsmanship] ?? 0) > 0, 'swordsmanship did not rise');
    assert.equal(fighter.skills[Skill.wrestling], 0);
    loop.stop();
  });
});
