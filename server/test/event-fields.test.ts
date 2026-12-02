import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being } from '../src/scripting/index.ts';
import { checkSkill, SKILL_NAMES } from '../src/world/skills.ts';
import { scene, withLuck } from './support/scene.ts';

const MAGERY = SKILL_NAMES.indexOf('Magery');
const TACTICS = SKILL_NAMES.indexOf('Tactics');

async function setUp() {
  const s = scene();
  await s.scripts.load(null);
  const being = (m: Parameters<typeof s.scripts.being>[0]): Being => s.scripts.being(m);
  const last = (type: string) =>
    s.world.events
      .since(0)
      .filter((event) => event.type === type)
      .at(-1)?.data;
  return { s, being, last };
}

describe('the events told widely carry what one outside the game needs of them', () => {
  test("a death: what the dead and the killer are, a pet's master, and everyone who hurt it, most first", async () => {
    const { s, being, last } = await setUp();
    const hero = s.person(1, 'Hero', 30, 30);
    const tamer = s.person(2, 'Tamer', 31, 30);
    const victim = s.npcs.spawn('orc', { map: 0, x: 32, y: 30, z: 0 }, 0)!;
    const pet = s.npcs.spawn('orc', { map: 0, x: 33, y: 30, z: 0 }, 0)!;
    pet.npc!.master = tamer.serial;
    being(victim).damage(10, being(hero));
    being(victim).damage(3, being(pet));
    being(victim).damage(5, being(hero));
    const left = victim.hits;
    being(victim).damage(victim.hits + 10, being(pet));
    const death = last('mobile.death') as Record<string, any>;
    // What it was: its kind, the creature group a slayer knows it by (an orc, humanoid), and that it was no paragon.
    assert.equal(death.victim.serial, victim.serial);
    assert.equal(death.victim.kind, 'orc');
    assert.ok(death.victim.groups.includes('humanoid'));
    assert.equal(death.victim.paragon, false);
    assert.ok(Array.isArray(death.victim.regions));
    // The killer is the wolf, and its master is told.
    assert.equal(death.killer.serial, pet.serial);
    assert.equal(death.owner.serial, tamer.serial);
    // The hero did 15; the wolf 3, and the killing blow counted as what was left.
    assert.deepEqual(
      death.damagers.map((one: { serial: number; harm: number }) => [one.serial, one.harm]),
      [
        ...(3 + left > 15
          ? [
              [pet.serial, 3 + left],
              [hero.serial, 15],
            ]
          : [
              [hero.serial, 15],
              [pet.serial, 3 + left],
            ]),
      ],
    );
    assert.equal(
      death.damagers.find((one: { serial: number }) => one.serial === pet.serial).owner,
      tamer.serial,
    );
    // A player's death says no kind.
    being(hero).damage(hero.hits + 10, being(pet));
    assert.equal((last('mobile.death') as Record<string, any>).victim.kind, undefined);
  });

  test('a death says what landed the killing blow: a weapon or bare hands, a spell, or nothing for other harm', async () => {
    const { s, being, last } = await setUp();
    const WRESTLING = SKILL_NAMES.indexOf('Wrestling');
    // Harm from nothing in particular (a script's, as poison or a field would be): no blow.
    const first = s.npcs.spawn('orc', { map: 0, x: 31, y: 30, z: 0 }, 0)!;
    being(first).damage(first.hits + 10);
    assert.equal((last('mobile.death') as Record<string, unknown>)['blow'], null);
    // A blow by hand.
    const brawler = s.person(1, 'Brawler', 30, 30, { [WRESTLING]: 100, [TACTICS]: 100 });
    const second = s.npcs.spawn('orc', { map: 0, x: 31, y: 30, z: 0 }, 0)!;
    being(second).damage(second.hits - 1);
    withLuck(0, () => {
      s.combat.attack(brawler, second);
      for (let i = 0; i < 40 && !second.dead && s.npcs.npcs.has(second); i++) s.clock.advance(250);
    });
    const byHand = last('mobile.death') as Record<string, any>;
    assert.equal(byHand.victim.serial, second.serial);
    assert.deepEqual(byHand.blow, { kind: 'weapon', name: 'bare hands', graphic: 0, serial: null });
    // A spell that lands a moment after it leaves the caster's hands.
    s.combat.stop(brawler);
    const mage = s.person(2, 'Mage', 50, 50, { [MAGERY]: 100 });
    // A cow, which does not come at the mage to be finished by hand.
    const third = s.npcs.spawn('cow', { map: 0, x: 52, y: 50, z: 0 }, 0)!;
    being(third).damage(third.hits - 1);
    withLuck(0, () => s.cast(mage, 5, third)); // Magic Arrow
    s.clock.advance(2000);
    const bySpell = last('mobile.death') as Record<string, any>;
    assert.equal(bySpell.victim.serial, third.serial);
    assert.deepEqual(bySpell.blow, { kind: 'spell', name: 'Magic Arrow' });
  });

  test('a skill gain says what it was, and how much it rose', async () => {
    const { s } = await setUp();
    const p = s.person(1, 'P', 30, 30, { [TACTICS]: 20 });
    withLuck(0, () => checkSkill(s.world, p, TACTICS, 0));
    const gain = s.world.events
      .since(0)
      .filter((event) => event.type === 'skill.gain')
      .at(-1)?.data as Record<string, number>;
    assert.ok(gain, 'a gain was made');
    assert.equal(gain['was'], 20);
    assert.equal(gain['points'], Math.round((20 + gain['gained']!) * 10) / 10);
    assert.ok(gain['gained']! > 0);
  });

  test('a spell: its school when begun, and its target when it comes off', async () => {
    const { s, last } = await setUp();
    const mage = s.person(1, 'Mage', 30, 30, { [MAGERY]: 100 });
    const foe = s.person(2, 'Foe', 32, 30);
    withLuck(0, () => s.cast(mage, 5, foe)); // Magic Arrow
    assert.equal((last('spell.cast') as Record<string, unknown>)['school'], 'magery');
    const loosed = last('spell.loosed') as Record<string, any>;
    assert.equal(loosed.serial, mage.serial);
    assert.equal(loosed.spell, 'Magic Arrow');
    assert.equal(loosed.target.serial, foe.serial);
    assert.equal(loosed.thing, null);
    assert.equal(loosed.reflectedBy, null);
  });
});
