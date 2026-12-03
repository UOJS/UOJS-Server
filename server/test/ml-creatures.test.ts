import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { EraKey } from '../src/world/eras.ts';
import { bestiary } from './support/game.ts';
import { scene } from './support/scene.ts';

const bare = (key: string): string => key.toLowerCase().replaceAll(' ', '');

/** A few of Mondain's Legacy's creatures, and a few that look as if they were but came before it (the gibberling with the Doom Gauntlet, of Age of Shadows). */
const OF_ML = ['changeling', 'hydra', 'cu sidhe', 'minotaur', 'travesty', 'lady melisande'];
const BEFORE_ML = ['pixie', 'treefellow', 'gibberling'];
const IGNORE_YOUNG = [
  'shadow knight',
  'abysmal horror',
  'darknight creeper',
  'demon knight',
  'flesh renderer',
  'impaler',
  'the butcher',
];
const BEETLES = ['deathwatch beetle', 'deathwatch beetle hatchling'];

/** A world of the era, with these creatures' scripts and Trammel, where the young are looked after. */
async function world(era: EraKey, keys: readonly string[]) {
  const s = scene();
  s.world.maps.set(1, {
    id: 1,
    name: 'Trammel',
    fileIndex: 1,
    width: 7168,
    height: 4096,
    trammelRules: true,
    since: 'uor',
    tiles: undefined,
  });
  const wanted = new Set([...keys, 'skeleton'].map(bare));
  for (const kind of await bestiary()) if (wanted.has(kind.key)) s.scripts.builtin(kind);
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  return s;
}

describe("Mondain's Legacy's creatures", () => {
  test("they are Mondain's Legacy's, Ilhenir the Stygian Abyss's, and the pixie's kin older", async () => {
    const all = await bestiary();
    const since = (key: string): string[] =>
      all
        .filter((kind) => kind.key === bare(key))
        .map((kind) => (kind as { script?: { since?: string } }).script?.since ?? 'always');
    for (const key of OF_ML) assert.deepEqual(since(key), ['ml'], key);
    for (const key of BEFORE_ML)
      assert.deepEqual(since(key), key === 'gibberling' ? ['aos'] : ['always'], key);
    assert.deepEqual(since('ilhenir'), ['sa']);
  });

  test("absent before Mondain's Legacy, there from it", async () => {
    const se = await world('se', [...OF_ML, ...BEFORE_ML]);
    for (const key of OF_ML) assert.equal(se.world.content.creatures[bare(key)], undefined, key);
    for (const key of BEFORE_ML) assert.ok(se.world.content.creatures[bare(key)], key);
    assert.equal(se.npcs.spawn('changeling', { map: 0, x: 30, y: 30, z: 0 }, 0), undefined);

    const ml = await world('ml', [...OF_ML, ...BEFORE_ML]);
    for (const key of [...OF_ML, ...BEFORE_ML])
      assert.ok(ml.world.content.creatures[bare(key)], key);
    const changeling = ml.npcs.spawn('changeling', { map: 0, x: 30, y: 30, z: 0 }, 0);
    assert.ok(changeling);
    assert.equal(ml.scripts.being(changeling).name, 'a changeling');
  });

  test("the deathwatch beetles go for people on sight in Samurai Empire, and wait to be attacked from Mondain's Legacy", async () => {
    for (const [era, range, hostile] of [
      ['se', 10, true],
      ['ml', 0, false],
    ] as const) {
      const s = await world(era, BEETLES);
      for (const key of BEETLES) {
        const beetle = s.npcs.spawn(bare(key), { map: 0, x: 30, y: 30, z: 0 }, 0);
        assert.ok(beetle, `${key} in ${era}`);
        const being = s.scripts.being(beetle);
        assert.deepEqual(
          [being.natural?.aggroRange, being.hostile, being.natural?.taming !== undefined],
          [range, hostile, key === 'deathwatch beetle'],
          `${key} in ${era}`,
        );
      }
    }
  });

  test("a shadow knight and its like spare the young in Samurai Empire, and not from Mondain's Legacy; other monsters still do", async () => {
    for (const era of ['se', 'ml'] as const) {
      const s = await world(era, IGNORE_YOUNG);
      const fresh = s.person(1, 'Fresh', 30, 30);
      s.world.events.emit('character.created', {
        serial: 1,
        name: 'Fresh',
        account: 'newcomer',
        profession: 0,
      });
      s.world.relocate(fresh, { x: 30, y: 30, z: 0, map: 1 });
      const harm = (key: string): string | undefined => {
        const one = s.npcs.spawn(bare(key), { map: 1, x: 31, y: 30, z: 0 }, 0);
        assert.ok(one, `${key} in ${era}`);
        return s.scripts.engine.forbidden('harm', s.scripts.being(one), s.scripts.being(fresh));
      };
      for (const key of IGNORE_YOUNG) {
        if (era === 'se') assert.notEqual(harm(key), undefined, `${key} spares them in ${era}`);
        else assert.equal(harm(key), undefined, `${key} goes for them in ${era}`);
      }
      assert.notEqual(harm('skeleton'), undefined, `a skeleton spares them in ${era}`);
    }
  });
});
