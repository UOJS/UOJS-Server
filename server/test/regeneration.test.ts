import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { ERAS } from '../src/world/eras.ts';
import { areasAt, placeAt, regionCovers, regionOpen } from '../src/world/law.ts';
import type { Region } from '../src/world/content.ts';
import type { Being } from '../src/scripting/index.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { scene, withLuck } from './support/scene.ts';

type Pace = (who: Being, starting?: boolean) => number;
type Combat = { setHits(who: Being, hits: number): void; recover(who: Being): void };

describe('health, stamina and mana coming back', () => {
  for (const { key } of ERAS)
    test(`in ${key}, what is full is not timed, and what is spent waits a full interval for its first point`, async () => {
      const s = scene();
      s.world.setEra(key, { by: 'a test', backup: null });
      await s.scripts.load(null);
      const rules = s.world.services.get('combat-rules') as unknown as Record<string, Pace>;
      const combat = s.world.services.get('combat') as unknown as Combat;
      const asked: Record<string, (boolean | undefined)[]> = {};
      for (const what of ['hitsMs', 'stamMs', 'manaMs']) {
        const pace = rules[what]!;
        asked[what] = [];
        rules[what] = (who, starting) => {
          if (who.serial === 0x100) asked[what]!.push(starting);
          return pace(who, starting);
        };
      }
      const mobile = s.person(0x100, 'Pat', 20, 20, { [SKILL_NAMES.indexOf('Meditation')]: 50 });
      const who = s.scripts.being(mobile);
      const passes = (ms: number): void => {
        // Waiting may not raise a skill, nor a stat with it: what was full would be so no more.
        for (let at = 0; at < ms; at += 50) withLuck(0.999, () => s.clock.advance(50));
      };

      // Tired for a good while: the health and mana that are full are never asked about.
      who.setStam(0);
      combat.recover(who);
      passes(10_000);
      assert.ok(who.stam > 0 && who.stam < who.stamMax);
      assert.deepEqual([asked['hitsMs'], asked['manaMs']], [[], []]);
      // Once as it began, and once for each point.
      assert.equal(asked['stamMs']!.length, 1 + who.stam);

      // Then mana and health are spent: each is timed from then, its start being no wait that trains.
      const [mana, hits] = [who.manaMax - 20, who.hitsMax - 20];
      const due = { mana: rules['manaMs']!(who, true), hits: rules['hitsMs']!(who, true) };
      for (const list of Object.values(asked)) list.length = 0;
      who.setMana(mana);
      combat.setHits(who, hits);
      const came = { mana: 0, hits: 0 };
      for (let at = 50; at <= 20_000 && !(came.mana && came.hits); at += 50) {
        withLuck(0.999, () => s.clock.advance(50));
        if (!came.mana && who.mana > mana) came.mana = at;
        if (!came.hits && who.hits > hits) came.hits = at;
      }
      // Looked at four times a second: within two looks of when it is due.
      for (const what of ['mana', 'hits'] as const)
        assert.ok(
          Math.abs(came[what] - due[what]) <= 500,
          `the first point of ${what} came after ${came[what]} ms, not ${due[what]}`,
        );
      assert.equal(asked['manaMs']![0], true);
      assert.ok(asked['manaMs']!.slice(1).every((starting) => starting === undefined));
      assert.deepEqual(s.scripts.errors, []);
      s.loop.stop();
    });

  test('a stat raised by the wait for the last point leaves one still mending to the new full', async () => {
    const s = scene();
    await s.scripts.load(null);
    const rules = s.world.services.get('combat-rules') as unknown as Record<string, Pace>;
    const combat = s.world.services.get('combat') as unknown as Combat;
    const who = s.scripts.being(s.person(0x100, 'Pat', 20, 20));
    const pace = rules['stamMs']!;
    const most = who.stamMax;
    rules['stamMs'] = (one, starting) => {
      // As Focus may, from Mondain's Legacy on.
      if (one.serial === 0x100 && one.stam === most - 1 && who.stamMax === most)
        who.setRawStat('dex', who.rawStats.dex + 1);
      return pace(one, starting);
    };
    who.setStam(most - 2);
    combat.recover(who);
    for (let at = 0; at < 60_000; at += 50) withLuck(0.999, () => s.clock.advance(50));
    assert.equal(who.stamMax, most + 1);
    assert.equal(who.stam, most + 1);
    s.loop.stop();
  });
});

describe('the place a spot is in', () => {
  test('is found by its square of the map as by looking through every region', () => {
    const s = scene();
    let seed = 5;
    const below = (n: number): number => {
      seed = (Math.imul(seed, 22695477) + 1) >>> 0;
      return Math.floor((seed / 2 ** 32) * n);
    };
    const kinds = ['town', 'dungeon', 'no housing', 'area'] as const;
    const regions: Region[] = Array.from({ length: 120 }, (_, i) => ({
      name: `region ${i}`,
      map: below(2),
      kind: kinds[below(4)]!,
      guarded: false,
      ...(below(5) === 0 ? { since: 'aos' as const } : {}),
      ...(below(4) === 0 ? { z: { min: 0, max: 20 } } : {}),
      rects: Array.from(
        { length: 1 + below(3) },
        () => [below(300), below(300), below(90), below(90)] as const,
      ),
    }));
    s.world.content = { ...s.world.content, regions };
    for (const era of ['lbr', 'aos'] as const) {
      s.world.setEra(era, { by: 'a test', backup: null });
      const open = regions.filter((region) => regionOpen(s.world, region));
      const kindOf = (region: Region): string => region.kind ?? 'town';
      for (let i = 0; i < 20_000; i++) {
        const at = { map: below(3), x: below(420) - 10, y: below(420) - 10, z: below(40) - 10 };
        for (const kind of ['town', 'dungeon', 'no housing'] as const)
          assert.equal(
            placeAt(s.world, at, kind),
            open.find(
              (region) => kindOf(region) === kind && regionCovers(region, { ...at, z: undefined }),
            ),
          );
        assert.deepEqual(
          areasAt(s.world, at),
          open.filter((region) => kindOf(region) === 'area' && regionCovers(region, at)),
        );
      }
    }
    // Off every map it is answered too.
    assert.equal(placeAt(s.world, { map: 0, x: 90_000, y: -4 }, 'town'), undefined);
    s.loop.stop();
  });
});
