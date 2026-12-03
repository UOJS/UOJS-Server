import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Creature } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES, checkSkill } from '../src/world/skills.ts';
import { scene, withLuck } from './support/scene.ts';

/**
 * The skills, further: a tamer's former pet, the fifth master, two tamers at
 * one animal and a beast angered; stats rising from a skill at its cap;
 * Meditation with Spell Channeling in hand; the bards' deaf; deep water in
 * Tokuno; and a mastery's wait kept over a restart.
 */

const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const TAMING = skill('Animal Taming');
const MEDITATION = skill('Meditation');
const MINING = skill('Mining');

async function world(era: EraKey | 'pre-aos' = 'pre-aos') {
  const s = scene();
  if (era !== 'pre-aos') s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  s.clock.advance(100);
  const being = (m: Mobile): Being => s.scripts.being(m);
  const spawn = (kind: string, x: number, y = 30): Mobile => {
    const made = s.npcs.spawn(kind, { map: 0, x, y, z: 0 }, 0);
    assert.ok(made, `a ${kind} is made`);
    return made;
  };
  /** One taming from the pick to its end: the pick at one roll, the rest at another. */
  const tame = (tamer: Mobile, animal: Mobile, pick: number, rest: number): void => {
    s.clock.advance(11_000);
    withLuck(rest, () => s.skills.use(tamer, TAMING));
    withLuck(pick, () => s.pick(tamer, animal));
    withLuck(rest, () => s.clock.advance(16_000));
  };
  return { s, being, spawn, tame };
}

describe('Animal Taming, the rest of it', () => {
  test('a master it has had before tames it again without a roll, and is counted once', async () => {
    const { s, being, spawn, tame } = await world();
    const tamer = s.person(1, 'Tamer', 30, 30, { [TAMING]: 100 });
    const horse = spawn('horse', 31);
    const h = being(horse) as Creature;
    tame(tamer, horse, 0, 0);
    assert.equal(horse.npc?.master, tamer.serial);
    assert.equal(s.clilocs(tamer).at(-1), 502799); // It seems to accept you as master.
    assert.equal(h.data['masters'], 1);
    // What the tamer said to it was the client's own words.
    const said = s
      .packets(tamer, 0xc1)
      .map((p) => p.readUInt32BE(14))
      .filter(
        (n) =>
          (n >= 502790 && n <= 502793) ||
          (n >= 1005608 && n <= 1005613) ||
          (n >= 1010593 && n <= 1010596),
      );
    assert.ok(said.length >= 3, `coaxed ${said.length} times by number`);

    (s.pets() as unknown as { release(pet: unknown, why: string): void }).release(h, 'released');
    assert.equal(horse.npc?.master, undefined);
    // Every roll lost: it comes back all the same (wherever it has wandered to meanwhile).
    s.clock.advance(11_000);
    s.world.relocate(tamer, { x: horse.x - 1, y: horse.y, z: horse.z });
    withLuck(0.99, () => {
      s.skills.use(tamer, TAMING);
      s.pick(tamer, horse);
      for (let i = 0; i < 6 && horse.npc?.master === undefined; i++) {
        s.world.relocate(tamer, { x: horse.x - 1, y: horse.y, z: horse.z });
        s.clock.advance(3000);
      }
    });
    assert.equal(horse.npc?.master, tamer.serial, 'taken back');
    assert.equal(s.clilocs(tamer).at(-1), 502797); // That wasn't even challenging.
    assert.equal(h.data['masters'], 1, 'the same master is one master');
  });

  test('an animal that has had five masters will have no sixth', async () => {
    const { s, being, spawn, tame } = await world();
    const tamer = s.person(1, 'Tamer', 30, 30, { [TAMING]: 100 });
    const horse = spawn('horse', 31);
    being(horse).data['masters'] = 5;
    tame(tamer, horse, 0, 0);
    assert.equal(horse.npc?.master, undefined);
    assert.equal(s.clilocs(tamer).at(-1), 1005615); // This animal has had too many owners and is too upset for you to tame.
  });

  test('nobody tames what someone else is taming', async () => {
    const { s, spawn } = await world();
    const first = s.person(1, 'First', 30, 30, { [TAMING]: 100 });
    const second = s.person(2, 'Second', 31, 31, { [TAMING]: 100 });
    const horse = spawn('horse', 31);
    s.clock.advance(11_000);
    withLuck(0, () => {
      s.skills.use(first, TAMING);
      s.pick(first, horse);
      s.skills.use(second, TAMING);
      s.pick(second, horse);
    });
    assert.equal(s.clilocs(second).at(-1), 502802); // Someone else is already taming this.
    withLuck(0, () => s.clock.advance(16_000));
    assert.equal(horse.npc?.master, first.serial);
    // Once it is over, the animal is nobody's to wait for.
    (s.pets() as unknown as { release(pet: unknown, why: string): void }).release(
      s.scripts.being(horse) as Creature,
      'released',
    );
    s.clock.advance(11_000);
    withLuck(0, () => {
      s.skills.use(second, TAMING);
      s.pick(second, horse);
    });
    assert.notEqual(s.clilocs(second).at(-1), 502802);
  });

  test('a nightmare is angered by the attempt nineteen times in twenty, and no taming is begun', async () => {
    const { s, spawn, tame } = await world();
    const tamer = s.person(1, 'Tamer', 30, 30, { [TAMING]: 120 });
    tamer.skills[TAMING] = 1200;
    const dragon = spawn('nightmare', 31);
    tame(tamer, dragon, 0, 0);
    assert.ok(s.clilocs(tamer).includes(502805), 'You seem to anger the beast!');
    assert.ok(!s.clilocs(tamer).includes(1010597), 'no taming was begun');
    assert.equal(dragon.npc?.master, undefined);
    assert.equal(dragon.combatant, tamer, 'it turns on the tamer');
  });
});

describe('stats from a skill at its cap', () => {
  test('a grandmaster miner still grows strong by mining', async () => {
    const { s } = await world();
    const miner = s.person(1, 'Miner', 30, 30, { [MINING]: 100 });
    assert.equal(miner.skills[MINING], 1000);
    const before = miner.record.str;
    // One use at the luckiest throw (no loop: before Mondain's Legacy the anti-macro rule stops a fourth gain at one spot).
    s.clock.advance(1000);
    withLuck(0, () => checkSkill(s.world, miner, MINING, 0.5));
    assert.equal(miner.skills[MINING], 1000, 'the skill is where it was');
    assert.ok(miner.record.str > before, 'strength rose');
  });
});

describe('Meditation, from Age of Shadows', () => {
  test('a weapon with Spell Channeling stays in hand; one without is put away', async () => {
    const { s } = await world('aos');
    const mage = s.person(1, 'Mage', 30, 30, { [MEDITATION]: 100 });
    const staff = s.world.items.create(0x0e89, { kind: 'equipped', parent: mage.serial, layer: 2 });
    s.world.items.setData(staff, { props: { properties: { spellChanneling: 1 } } });
    mage.mana = 0;
    withLuck(0, () => s.skills.use(mage, MEDITATION));
    assert.equal(mage.meditating, true);
    assert.equal(s.clilocs(mage).at(-1), 501851); // You enter a meditative trance.
    assert.equal(s.world.items.equippedOn(mage.serial, 2)?.serial, staff.serial, 'still in hand');

    const other = s.person(2, 'Other', 40, 40, { [MEDITATION]: 100 });
    const plain = s.world.items.create(0x0e89, {
      kind: 'equipped',
      parent: other.serial,
      layer: 2,
    });
    other.mana = 0;
    withLuck(0, () => s.skills.use(other, MEDITATION));
    assert.equal(other.meditating, true);
    assert.equal(s.world.items.equippedOn(other.serial, 2), undefined, 'put away');
    assert.ok(s.world.items.get(plain.serial), 'and kept');
  });
});

describe('the bards and the deaf', () => {
  test('the Kotl automatons, the obsidian wyvern, the demonic jailor and the clockwork scorpion are in the lists of those that hear no bard', async () => {
    const { BARD_IMMUNE, BARD_IMMUNE_BEFORE_SE, BARD_IMMUNE_BEFORE_AOS } =
      await import('../scripts/game/skills/_barding.ts');
    for (const kind of ['kotlautomaton', 'blackrockautomaton', 'obsidianwyvern'])
      assert.ok(BARD_IMMUNE.has(kind), kind);
    assert.ok(BARD_IMMUNE_BEFORE_SE.has('demonicjailor'));
    assert.ok(BARD_IMMUNE_BEFORE_AOS.has('clockworkscorpion'));
  });
});

describe('deep water', () => {
  test("the sea about the Tokuno Islands is deep water, as Felucca's and Trammel's is, and Malas's is not", async () => {
    const { s } = await world('se');
    const fishing = s.world.services.get('fishing') as unknown as {
      isDeepWater(at: { map: number; x: number; y: number }): boolean;
    };
    // The scene's sea is the same floor on every map: only the map decides.
    const sea = (() => {
      for (let x = 0; x < 200; x++)
        for (let y = 0; y < 200; y++) if (fishing.isDeepWater({ map: 0, x, y })) return { x, y };
      return undefined;
    })();
    if (!sea) return; // a scene with no sea has nothing to say
    assert.equal(fishing.isDeepWater({ map: 1, ...sea }), true);
    assert.equal(fishing.isDeepWater({ map: 4, ...sea }), true);
    assert.equal(fishing.isDeepWater({ map: 3, ...sea }), false);
  });
});

describe('a mastery wait over a restart', () => {
  test('the ten minutes before switching masteries again are kept with the character', async () => {
    const { s, being } = await world('tol');
    const who = s.person(1, 'Blade', 30, 30, {
      [skill('Swordsmanship')]: 100,
      [skill('Fencing')]: 100,
    });
    being(who).save('masteries', { learned: { Swordsmanship: 3, Fencing: 3 } });
    type Masteries = {
      choose(who: Being, skill: string | undefined): string | undefined;
      switchWait(who: Being): number;
    };
    const masteries = s.world.services.get('masteries') as unknown as Masteries;
    assert.equal(masteries.choose(being(who), 'Swordsmanship'), undefined);
    assert.ok(masteries.switchWait(being(who)) > 590, 'ten minutes to wait');

    const again = s.restart();
    await again.scripts.load(null);
    const back = again.enter(who.serial);
    const after = again.world.services.get('masteries') as unknown as Masteries;
    const left = after.switchWait(again.scripts.being(back));
    assert.ok(left > 580 && left <= 600, `still waiting after the restart: ${left}`);
  });
});
