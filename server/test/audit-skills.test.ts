import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { scene, withLuck } from './support/scene.ts';

/**
 * The skills, where their numbers and their words are the game's: what an
 * animal takes to tame, how hard a creature is for a bard, what Animal Lore
 * may look over from Age of Shadows on, fishing from the saddle, and the
 * waits of a monster's rare things across a restart.
 */

const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const TAMING = skill('Animal Taming');
const LORE = skill('Animal Lore');
const FISHING_POLE = 0x0dc0;

async function world(era: EraKey) {
  const s = scene();
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  s.clock.advance(100);
  const being = (m: Mobile): Being => s.scripts.being(m);
  return { s, being };
}

describe('the skills, by the numbers', () => {
  test('nobody tries an animal that takes more Animal Taming than they have, and at just what it takes the roll all but never comes off', () => {
    const s = scene();
    // A horse takes 29.1.
    const horse = s.npcs.spawn('horse', { map: 0, x: 31, y: 30, z: 0 }, 0)!;
    const novice = s.person(1, 'Novice', 30, 30, { [TAMING]: 29 });
    s.skills.use(novice, TAMING);
    s.pick(novice, horse);
    assert.equal(s.clilocs(novice).at(-1), 502806); // You have no chance of taming this creature.

    // At 29.1 the chance is a tenth of a point in fifty: a roll of one in a hundred is not enough.
    const learner = s.person(2, 'Learner', 30, 31, { [TAMING]: 29.1 });
    withLuck(0.01, () => {
      s.skills.use(learner, TAMING);
      s.pick(learner, horse);
      s.clock.advance(20_000);
    });
    assert.equal(horse.npc?.master, undefined, 'not tamed');
    assert.equal(s.clilocs(learner).at(-1), 502798); // You fail to tame the creature.

    // Twenty-five points over, it is even: a roll under a half tames it.
    const tamer = s.person(3, 'Tamer', 31, 31, { [TAMING]: 54.1 });
    withLuck(0.49, () => {
      s.skills.use(tamer, TAMING);
      s.pick(tamer, horse);
      s.clock.advance(20_000);
    });
    assert.equal(horse.npc?.master, tamer.serial, 'tamed');
  });

  test("a creature's difficulty for a bard counts every point of its skills", () => {
    const s = scene();
    const horse = s.npcs.spawn('horse', { map: 0, x: 31, y: 30, z: 0 }, 0)!;
    const it = s.scripts.being(horse);
    const barding = s.world.services.get('barding') as unknown as {
      difficulty(target: Being): number;
    };
    const skills = SKILL_NAMES.reduce((sum, name) => sum + it.baseSkill(name), 0);
    assert.ok(skills > 50, 'a horse has its skills');
    assert.ok(
      Math.abs(
        barding.difficulty(it) - (it.hitsMax * 1.6 + it.stamMax + it.manaMax + skills) / 10,
      ) < 0.001,
    );
  });

  test('from Age of Shadows on Animal Lore looks over only pets below a hundred points, and what can be tamed below 110', async () => {
    const { s } = await world('aos');
    const horse = s.npcs.spawn('horse', { map: 0, x: 31, y: 30, z: 0 }, 0)!;
    const student = s.person(1, 'Student', 30, 30, { [LORE]: 99 });
    withLuck(0, () => {
      s.skills.use(student, LORE);
      s.pick(student, horse);
    });
    assert.equal(s.clilocs(student).at(-1), 1049674); // At your skill level, you can only lore tamed creatures.

    const master = s.person(2, 'Master', 30, 31, { [LORE]: 100 });
    // What can be tamed is tried from eighty to a hundred and twenty: even, at a hundred.
    withLuck(0.6, () => {
      s.skills.use(master, LORE);
      s.pick(master, horse);
    });
    assert.equal(s.clilocs(master).at(-1), 500334); // You can't think of anything you know offhand.
    s.clock.advance(11_000);
    const before = s.packets(master, 0xb0).length;
    withLuck(0.4, () => {
      s.skills.use(master, LORE);
      s.pick(master, horse);
    });
    assert.equal(s.packets(master, 0xb0).length, before + 1, 'the lore window');
  });

  test('nobody fishes from the saddle', () => {
    const s = scene();
    const rider = s.person(1, 'Rider', 30, 30, { [skill('Fishing')]: 100 });
    const pole = s.give(rider, FISHING_POLE);
    const fishing = s.scripts.engine.service<{
      begin(by: Being, pole: unknown): void;
    }>('fishing')!;
    const by = s.scripts.being(rider);
    // Something worn where a mount is ridden.
    by.dress(0x3ea2, 25);
    fishing.begin(
      by,
      by.pack!.contents().find((one) => one.serial === pole.serial),
    );
    assert.equal(s.clilocs(rider).at(-1), 500971); // You can't fish while riding!
  });

  test("a seed of life's wait does not grow by as long as the server had run before it started again", async () => {
    const { s, being } = await world('ml');
    const thief = s.person(1, 'Thief', 30, 30, {});
    const me = being(thief);
    // Kept by the game's clock alone, by a server that had run a long while; read by one newly started.
    me.save('seedAt', 5_000_000);
    me.setHits(1);
    const use = (roll: number): void => {
      const seed = me.give('seed of life', 1)!;
      withLuck(roll, () => void s.scripts.use(thief, s.world.items.get(seed.serial)!));
    };
    use(0);
    assert.equal(me.hits, 26);
    // Used, it is kept by both clocks: ten minutes by the game's.
    me.setHits(1);
    use(0);
    assert.equal(s.clilocs(thief).at(-1), 1079263); // You must wait ~1_seconds~ seconds before you can use this item.
    assert.equal(me.hits, 1);
    s.clock.advance(601_000);
    use(0);
    assert.equal(me.hits, 26);
  });
});
