import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { scene } from './support/scene.ts';

/** The Honor virtue, from Samurai Empire on (ServUO's Services/Virtues/Honor.cs). */

interface Virtues {
  points(who: Being, virtue: string): number;
  award(who: Being, virtue: string, amount: number): boolean;
}
interface Honor {
  damageBonus(attacker: Being, target: Being): number;
  targetHit(target: Being, attacker: Being): void;
  targetMissed(target: Being, attacker: Being): void;
  active(who: Being): boolean;
  perfection(source: Being, target: Being): number;
  luckBonus(killer: Being, victim: Being): number;
}

const BUSHIDO = SKILL_NAMES.indexOf('Bushido');

async function world(era: EraKey = 'se') {
  const s = scene();
  Object.assign(s.world.map(0), { width: 7168, height: 4096 });
  s.world.setEra(era, { by: 'a test', backup: null });
  // A creature with fame to learn from.
  const bones = s.world.content.creatures['skeleton']!;
  s.world.content = {
    ...s.world.content,
    creatures: { ...s.world.content.creatures, skeleton: { ...bones, fame: 3000 } },
  };
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const virtues = s.world.services.get('virtues') as unknown as Virtues;
  const honor = s.world.services.get('honor') as unknown as Honor;
  const being = (mobile: Mobile): Being => s.scripts.being(mobile);
  /** Uses Honor from the virtue window (or the client's macro, which comes to the same) and picks a target. */
  const honour = (by: Mobile, target: Mobile): void => {
    s.world.virtueRequest?.(by, by.serial, 107, []);
    s.pick(by, target);
  };
  const skeleton = (x: number, y: number): Mobile => {
    const made = s.npcs.spawn('skeleton', { map: 0, x, y, z: 0 }, 0);
    assert.ok(made);
    return made;
  };
  return { s, virtues, honor, being, honour, skeleton };
}

describe('Honor, from Samurai Empire on', () => {
  test('before Samurai Empire Honor is not active yet, and adds nothing to a blow', async () => {
    const { s, honor, being } = await world('aos');
    const who = s.person(1, 'Who', 30, 30);
    s.world.virtueRequest?.(who, who.serial, 107, []);
    assert.ok(s.clilocs(who).includes(1052066), 'That virtue is not active yet.');
    assert.equal(who.targetRequest, undefined);
    const other = s.person(2, 'Other', 31, 30);
    assert.equal(honor.damageBonus(being(who), being(other)), 0);
  });

  test('honouring a target: its conditions and messages', async () => {
    const { s, honour, skeleton } = await world();
    const [samurai, rival] = [s.person(1, 'Samurai', 30, 30), s.person(2, 'Rival', 30, 31)];
    const bones = skeleton(31, 30);
    s.world.virtueRequest?.(samurai, samurai.serial, 107, []);
    assert.ok(s.clilocs(samurai).includes(1063160), 'Target what you wish to honor.');
    s.pick(samurai, bones);
    assert.ok(s.clilocs(samurai).includes(1115884), 'You Started Honorable Combat!');
    honour(samurai, bones);
    assert.ok(s.clilocs(samurai).includes(1115882), 'already under Honorable Combat with it');
    honour(rival, bones);
    assert.ok(s.clilocs(rival).includes(1063233), 'Somebody else is honoring this opponent');

    const hurt = skeleton(32, 31);
    s.scripts.being(hurt).damage(1);
    honour(rival, hurt);
    assert.ok(s.clilocs(rival).includes(1063166), 'too damaged');

    const far = skeleton(50, 30);
    honour(rival, far);
    assert.ok(s.clilocs(rival).includes(1063232), 'too far away');
  });

  test('Perfection grows by a tenth of Bushido with each blow that lands, falls by 25 with each miss, and is lost by helping the target', async () => {
    const { s, honor, being, honour, skeleton } = await world();
    const samurai = s.person(1, 'Samurai', 30, 30, { [BUSHIDO]: 100 });
    const other = s.person(2, 'Other', 30, 31, { [BUSHIDO]: 100 });
    const bones = skeleton(31, 30);
    honour(samurai, bones);
    const [me, it] = [being(samurai), being(bones)];
    assert.equal(honor.damageBonus(me, it), 0);
    honor.targetHit(it, me);
    assert.equal(honor.damageBonus(me, it), 10, 'a tenth of Bushido');
    assert.ok(s.clilocs(samurai).includes(1063255), 'You gain in Perfection');
    // Another's blow is nothing to it.
    honor.targetHit(it, being(other));
    assert.equal(honor.perfection(me, it), 10);
    for (let i = 0; i < 12; i++) honor.targetHit(it, me);
    assert.equal(honor.perfection(me, it), 100, 'at most a hundred');
    assert.ok(s.clilocs(samurai).includes(1063254), 'Achieved Perfection');
    assert.equal(honor.luckBonus(me, it), 1000, "Perfection's square, a tenth of it, as luck");
    honor.targetMissed(it, me);
    assert.equal(honor.perfection(me, it), 75);
    assert.ok(s.clilocs(samurai).includes(1063257), 'lost some Perfection');
    s.scripts.engine.helped(me, it);
    assert.equal(honor.perfection(me, it), 0, 'helping the target');
    assert.ok(s.clilocs(samurai).includes(1063256), 'lost all Perfection');

    // Under fifty Bushido there is none.
    const novice = s.person(3, 'Novice', 33, 30, { [BUSHIDO]: 49 });
    const more = skeleton(34, 30);
    honour(novice, more);
    honor.targetHit(being(more), being(novice));
    assert.equal(honor.perfection(being(novice), being(more)), 0);
  });

  test('killing the honoured target restores by Perfection and earns Honor: half as much again for a fight it began, a tenth less otherwise', async () => {
    const { s, virtues, honor, being, honour, skeleton } = await world();
    const samurai = s.person(1, 'Samurai', 30, 30, { [BUSHIDO]: 100 });
    const bones = skeleton(31, 30);
    const fame = being(bones).natural?.fame ?? 0;
    assert.equal(fame, 3000);
    honour(samurai, bones);
    const me = being(samurai);
    honor.targetHit(being(bones), me);
    me.setHits(me.hitsMax - 20);
    me.setStam(me.stamMax - 20);
    const before = { hits: me.hits, stam: me.stam };
    // Struck first by the samurai, beside it, and only by them.
    being(bones).damage(5, me);
    being(bones).damage(being(bones).hits + 5, me);
    assert.ok(bones.dead || being(bones).gone);
    const restore = Math.min(Math.trunc((10 * (fame + 5000)) / 25000), 10);
    assert.equal(me.hits, before.hits + restore, 'hit points restored by Perfection');
    assert.equal(me.stam, before.stam + restore);
    assert.equal(
      virtues.points(me, 'honor'),
      Math.max(1, Math.min(200, Math.trunc(Math.trunc(fame / 100) * 0.9))),
      'a hundredth of its fame, a tenth less: the samurai struck first',
    );
    assert.ok(s.clilocs(samurai).includes(1063225), 'You have gained in Honor.');

    // The next lets the target strike first: half as much again.
    const other = s.person(2, 'Other', 40, 40, { [BUSHIDO]: 100 });
    const next = skeleton(41, 40);
    honour(other, next);
    being(other).damage(1, being(next));
    being(next).damage(being(next).hits + 5, being(other));
    assert.equal(
      virtues.points(being(other), 'honor'),
      Math.max(1, Math.min(200, Math.trunc(Math.trunc(fame / 100) * 1.5))),
    );
  });

  test('harm done from afar counts four fifths', async () => {
    const { s, virtues, being, honour, skeleton } = await world();
    const samurai = s.person(1, 'Samurai', 30, 30);
    const bones = skeleton(36, 30);
    honour(samurai, bones);
    s.world.relocate(samurai, { map: 0, x: 32, y: 30, z: 0 });
    being(samurai).damage(1, being(bones));
    being(bones).damage(being(bones).hits + 5, being(samurai));
    const fame = being(bones).natural?.fame ?? 0;
    // Not beside it, and not where the honour was declared: four fifths honourable.
    assert.equal(
      virtues.points(being(samurai), 'honor'),
      Math.max(1, Math.min(200, Math.trunc(Math.trunc(fame / 100) * 0.8 * 0.9))),
    );
  });

  test('Embrace Honor: on oneself, for points by the path, a quarter more harm within a tile, and a wait of five minutes after', async () => {
    const { s, virtues, honor, being, skeleton } = await world();
    const knight = s.person(1, 'Knight', 30, 30);
    const me = being(knight);
    s.world.virtueRequest?.(knight, knight.serial, 107, []);
    s.pick(knight, knight);
    assert.ok(s.clilocs(knight).includes(1063234), 'not enough honor');

    virtues.award(me, 'honor', 5000);
    s.world.virtueRequest?.(knight, knight.serial, 107, []);
    s.pick(knight, knight);
    const [serial, open] = [...knight.gumps.entries()].at(-1)!;
    s.answer(knight, serial, open.typeId, 1); // Yes
    assert.ok(s.clilocs(knight).includes(1063235), 'You embrace your honor');
    assert.equal(virtues.points(me, 'honor'), 5000 - 600, 'six hundred from 4,399');
    assert.equal(honor.active(me), true);

    const near = skeleton(31, 30);
    const away = skeleton(33, 30);
    assert.equal(honor.damageBonus(me, being(near)), 25);
    assert.equal(honor.damageBonus(me, being(away)), 0);
    // A creature not fighting them does not set upon them; one they have set upon may answer.
    assert.ok(s.scripts.engine.forbidden('harm', being(away), me));
    s.scripts.engine.harmed(me, being(away));
    assert.equal(s.scripts.engine.forbidden('harm', being(away), me), undefined);
    for (const one of [near, away]) s.scripts.engine.remove(being(one));

    s.world.virtueRequest?.(knight, knight.serial, 107, []);
    s.pick(knight, knight);
    assert.ok(s.clilocs(knight).includes(1063230), 'already embraced');

    s.clock.advance(31_000);
    assert.ok(s.clilocs(knight).includes(1063236), 'You no longer embrace your honor');
    assert.equal(honor.active(me), false);
    s.world.virtueRequest?.(knight, knight.serial, 107, []);
    s.pick(knight, knight);
    assert.ok(s.clilocs(knight).includes(1063240), 'five minutes before embracing again');
  });
});
