import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Creature, CreatureScript, Thing } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import { graphicNamed } from '../src/world/item-names.ts';
import { GAME, bestiary } from './support/game.ts';
import { scene } from './support/scene.ts';

const bare = (key: string): string => key.toLowerCase().replaceAll(' ', '');

/** The monsters from a to l whose packs, skills or eras these tests are about. */
const NECROMANCERS = [
  'lich',
  'lich lord',
  'ancient lich',
  'bone magi',
  'dark guardian',
  'dream wraith',
  'lifestealer',
  'devourer',
  'demon knight',
  'abyssal abomination',
  'dark wisp',
  'jack in the box',
];
/** Mages that know a little Necromancy in the game but never cast it. */
const MAGES_ONLY = ['imp', 'dread spider', 'abysmal horror'];
const VOID = ['anlorlem', 'anlorvaglem', 'anlorzen', 'anzuanord', 'ballem', 'betballem', 'korpre'];
/** Each with something it carries, by name or graphic, and how many. */
const CARRIES: readonly (readonly [string, string | number, number | readonly [number, number]])[] =
  [
    ['gazer', 0x0f88, 4],
    ['gazer larva', 0x0f88, [2, 3]],
    ['hell hound', 0x0f8c, 5],
    ['horde minion', 'bone', 3],
    ['balron', 'longsword', 1],
    ['agapite elemental', 'agapite ore', 2],
    ['bronze elemental', 'bronze ore', 2],
    ['copper elemental', 'copper ore', 2],
    ['dull copper elemental', 'dull copper ore', 2],
    ['golden elemental', 'golden ore', 2],
    ['earth elemental', 'iron ore', 5],
    ['fire elemental', 0x0f8c, 3],
    ['giant spider', 0x0f8d, 5],
    ['dread spider', 0x0f8d, 8],
    ['frost spider', 0x0f8d, 7],
    ['centaur', 'arrow', [80, 90]],
    ['frost troll', 'double axe', 1],
    ['arctic ogre lord', 'club', 1],
    ['feral treefellow', 'log', [23, 34]],
    ['anlorvaglem', 'daemon bone', 30],
    ['hydra', 'hydra scale', 1],
    ['lich', 'gnarled staff', 1],
    ['lich lord', 'gnarled staff', 1],
  ];

async function monsters(): Promise<Map<string, CreatureScript>> {
  const found = new Map<string, CreatureScript>();
  for (const kind of await bestiary())
    if (kind.made === 'creature') found.set(kind.key, kind.script);
  return found;
}

/** A world of the era with these creatures' scripts read into it. */
async function world(era: EraKey, keys: readonly string[]) {
  const s = scene();
  const wanted = new Set(keys.map(bare));
  for (const kind of await bestiary()) if (wanted.has(kind.key)) s.scripts.builtin(kind);
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  return s;
}

describe('the monsters from a to l', () => {
  test('what they carry beside their packs: reagents, ore, bones, arms', async () => {
    const all = await monsters();
    for (const [key, item, amount] of CARRIES) {
      const line = all.get(bare(key))?.loot?.find((one) => one.item === item);
      assert.ok(line, `${key} carries ${String(item)}`);
      assert.deepEqual(line.amount ?? 1, amount, `${key}: how many`);
    }
    // A corpser's and a bog thing's ten logs are ten boards one time in four.
    for (const key of ['corpser', 'bogthing'])
      assert.ok(
        all
          .get(key)
          ?.loot?.some(
            (one) =>
              Array.isArray(one.item) &&
              one.item.filter((name) => name === 'log').length === 3 &&
              one.item.filter((name) => name === 'board').length === 1 &&
              one.amount === 10,
          ),
        key,
      );
    // A golem's parts, each by its own chance.
    const golem = all.get('golem')?.loot ?? [];
    assert.deepEqual(
      ['power crystal', 'clockwork assembly', 'arcane gem'].map(
        (name) => golem.find((one) => one.item === name)?.chance,
      ),
      [0.1, 0.15, 0.2],
    );
  });

  test('everything they carry by name is a thing the server knows', async () => {
    const all = await monsters();
    const kinds = new Set(GAME.filter((kind) => kind.made === 'item').map((kind) => kind.key));
    const keys = new Set([
      ...CARRIES.map(([key]) => bare(key)),
      ...NECROMANCERS.map(bare),
      ...VOID,
      'corpser',
      'bogthing',
      'bogling',
      'golem',
      'juggernaut',
      'betrayer',
      'exodusdrone',
      'exodusjuggernaut',
      'exodussentinel',
      'exodusminionlord',
      'cavetroll',
      'boneknight',
      'bogle',
      'antlion',
      'giantblackwidow',
      'changeling',
      'firerabbit',
      'hungryogre',
      'graygoblin',
      'greengoblin',
      'enslavedgraygoblin',
      'greaterpoisonelemental',
      'lavaelemental',
      'capturedhordeminion',
    ]);
    for (const key of keys) {
      const script = all.get(key);
      assert.ok(script, key);
      for (const line of script.loot ?? []) {
        const names =
          line.item === undefined ? [] : typeof line.item === 'object' ? line.item : [line.item];
        for (const name of names)
          assert.ok(
            typeof name === 'number' || kinds.has(name) || graphicNamed(name) !== undefined,
            `${key} carries "${String(name)}", which is nothing`,
          );
      }
    }
  });

  test('the necromancers among them know Necromancy and Spirit Speak; the plain mages do not', async () => {
    const all = await monsters();
    for (const key of NECROMANCERS) {
      const script = all.get(bare(key));
      assert.ok((script?.skills?.['Necromancy'] ?? 0) > 0, `${key}: Necromancy`);
      assert.ok((script?.skills?.['Spirit Speak'] ?? 0) > 0, `${key}: Spirit Speak`);
      assert.ok(
        script?.abilities?.some((one) => one.name === 'casts spells'),
        `${key} casts`,
      );
    }
    for (const key of MAGES_ONLY)
      assert.equal(all.get(bare(key))?.skills?.['Necromancy'], undefined, key);
    assert.deepEqual(
      [all.get('lich')?.skills?.['Necromancy'], all.get('lich')?.skills?.['Spirit Speak']],
      [94.1, 94.5],
    );
  });

  test("a necromancer's reagents lie in its body from Age of Shadows on, each one at random, and never in a pet's", async () => {
    const all = await monsters();
    const died = (key: string, aos: boolean, pet = false): number[] => {
      const added: number[] = [];
      const self = {
        engine: { era: { atLeast: () => aos } },
        summoned: false,
        masterSerial: pet ? 7 : undefined,
      } as unknown as Creature;
      const corpse = {
        add: (what: number, amount: number) => {
          for (let i = 0; i < amount; i++) added.push(what);
        },
      } as unknown as Thing;
      all.get(key)?.onDeath?.(self, undefined, corpse);
      return added;
    };
    const NECRO = [0x0f7d, 0x0f78, 0x0f8a, 0x0f8e, 0x0f8f];
    for (const [key, least, most] of [
      ['lich', 17, 24],
      ['lichlord', 12, 40],
      ['ancientlich', 100, 200],
      ['bonemagi', 3, 10],
      ['darkguardian', 15, 25],
      ['devourer', 24, 45],
      ['lifestealer', 24, 45],
    ] as const) {
      for (let i = 0; i < 20; i++) {
        const got = died(key, true);
        assert.ok(got.length >= least && got.length <= most, `${key}: ${got.length}`);
        assert.ok(
          got.every((one) => NECRO.includes(one)),
          key,
        );
      }
      assert.deepEqual(died(key, false), [], `${key} before Age of Shadows`);
      assert.deepEqual(died(key, true, true), [], `${key} as a pet`);
    }
  });

  test('the creatures of the void came with Stygian Abyss, and are always named as murderers are', async () => {
    const all = await monsters();
    for (const key of VOID) {
      assert.equal(all.get(key)?.since, 'sa', key);
      assert.equal(all.get(key)?.notoriety, 'murderer', key);
    }
    const ml = await world('ml', VOID);
    for (const key of VOID) assert.equal(ml.world.content.creatures[key], undefined, key);
    const sa = await world('sa', VOID);
    for (const key of VOID) assert.equal(sa.world.content.creatures[key]?.notoriety, 6, key);
  });

  test('a captured horde minion has no fight in it and is named as an innocent is', async () => {
    const s = await world('aos', ['captured horde minion']);
    const made = s.world.content.creatures['capturedhordeminion'];
    assert.deepEqual([made?.aggroRange, made?.notoriety], [0, 1]);
  });

  test('the crystal creatures leave what the Prism of Light quests ask for', async () => {
    const all = await monsters();
    const left = (key: string): string[] => {
      const added: string[] = [];
      const corpse = { add: (what: string) => added.push(what) } as unknown as Thing;
      const random = Math.random;
      Math.random = () => 0;
      try {
        all.get(key)?.onDeath?.({} as Creature, undefined, corpse);
      } finally {
        Math.random = random;
      }
      return added;
    };
    assert.ok(left('crystalhydra').includes('crystalline fragments'));
    assert.ok(left('crystallatticeseeker').includes('crystalline fragments'));
    assert.ok(left('crystalvortex').includes('crystalline fragments'));
    assert.deepEqual(
      ['icy heart', 'lucky dagger'].map((name) => left('crystalseaserpent').includes(name)),
      [true, true],
    );
  });
});
