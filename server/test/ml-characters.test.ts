import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Creature, Weapon } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import { hide } from '../src/world/hiding.ts';
import { drop, lift } from '../src/world/inventory.ts';
import { Mobile, raceOfBody } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { found } from '../scripts/game/skills/tracking.ts';
import { stalkingBonus } from '../scripts/game/skills/_tracking.ts';
import { bestiary } from './support/game.ts';
import { scene, withLuck } from './support/scene.ts';

/**
 * Mondain's Legacy's changes to characters, races, the fight, regeneration,
 * skills, pets, the law and the towns, each against Samurai Empire, which
 * keeps its own.
 */

const skill = (name: string): number => SKILL_NAMES.indexOf(name);
/** A sword of the test's own, its numbers changed again in Mondain's Legacy. */
const SWORD = 0x3fff,
  RING = 0x108a,
  MEAT = 0x09f1,
  DAGGER = 0x0f52;

interface Rules {
  swingMs(who: Being, weapon: Weapon): number;
  hitsMs(who: Being): number;
  stamMs(who: Being): number;
  manaMs(who: Being): number;
  status(who: Being): { damage: readonly [number, number]; resists: readonly number[] };
}
interface Service {
  order: string;
  loyalty: number;
  bondingBegin?: number;
  bonded?: boolean;
}

/** A world in an era, its scripts read, with a sword whose numbers changed again in Mondain's Legacy, and the cu sidhe. */
async function world(era: EraKey) {
  const s = scene();
  s.world.content = {
    ...s.world.content,
    weapons: new Map([
      ...s.world.content.weapons,
      [
        SWORD,
        {
          skill: skill('Swordsmanship'),
          damage: [5, 26] as const,
          speed: 58,
          aos: {
            damage: [11, 13] as const,
            speed: 46,
            strength: 25,
            abilities: ['DoubleStrike', 'ArmorIgnore'] as const,
            ml: { damage: [10, 12] as const, seconds: 2.5, strength: 25 },
          },
        },
      ],
    ]),
  };
  for (const kind of await bestiary()) if (kind.key === 'cusidhe') s.scripts.builtin(kind);
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const being = (mobile: Mobile): Being => s.scripts.being(mobile);
  const rules = s.world.services.get('combat-rules') as unknown as Rules;
  /** A player of a race: a human unless said. */
  const player = (
    serial: number,
    x: number,
    skills: Record<number, number> = {},
    race: 'human' | 'elf' = 'human',
  ): Mobile => {
    const m = s.person(serial, `P${serial}`, x, 30, skills);
    if (race === 'elf') {
      m.record.race = m.race = 'elf';
      m.record.body = m.body = 605;
    }
    return m;
  };
  /** Puts something on someone with properties of its own. */
  const wear = (m: Mobile, graphic: number, layer: number, properties: Record<string, number>) =>
    s.world.items.setData(
      s.world.items.create(graphic, { kind: 'equipped', parent: m.serial, layer }),
      { props: { properties } },
    );
  const enter = (m: Mobile): void =>
    s.world.events.emit('player.enter', { serial: m.serial, name: m.name });
  return { s, being, rules, player, wear, enter };
}

/** Runs with dice that roll these, one after another, and then the last of them. */
function withRolls<T>(rolls: readonly number[], run: () => T): T {
  const real = Math.random;
  let at = 0;
  Math.random = () => rolls[Math.min(at++, rolls.length - 1)] ?? 0;
  try {
    return run();
  } finally {
    Math.random = real;
  }
}

describe("races, from Mondain's Legacy", () => {
  test('a character keeps the race it was made as; one saved before it was kept goes by its body', () => {
    assert.deepEqual([400, 401, 605, 606, 607, 666, 667].map(raceOfBody), [
      'human',
      'human',
      'elf',
      'elf',
      'elf',
      'gargoyle',
      'gargoyle',
    ]);
    const base = {
      serial: 9,
      name: 'Old',
      female: false,
      hue: 0,
      map: 0,
      x: 1,
      y: 1,
      z: 0,
      direction: 0,
      str: 50,
      dex: 50,
      int: 50,
    };
    assert.equal(new Mobile({ ...base, body: 606 }).race, 'elf');
    assert.equal(new Mobile({ ...base, body: 400, race: 'elf' }).race, 'elf');
    // A dead elf walks as a ghost but is still an elf.
    assert.equal(new Mobile({ ...base, body: 605, dead: true }).race, 'elf');
  });

  test('every skill of a human counts as at least twenty, though it is not learnt; not before', async () => {
    for (const era of ['se', 'ml'] as const) {
      const { being, player } = await world(era);
      const human = being(player(1, 30, { [skill('Magery')]: 50 }));
      const elf = being(player(2, 32, {}, 'elf'));
      assert.equal(human.race, 'human');
      assert.equal(elf.race, 'elf');
      assert.equal(human.skill('Magery'), 50);
      assert.equal(human.skill('Fishing'), era === 'ml' ? 20 : 0);
      assert.equal(human.baseSkill('Fishing'), 0, 'what is learnt is unchanged');
      assert.equal(elf.skill('Fishing'), 0);
    }
  });

  test('an elf resists five more of energy, sees in the dark and has twenty mana more', async () => {
    for (const era of ['se', 'ml'] as const) {
      const { s, being, rules, player, enter } = await world(era);
      const elf = player(1, 30, {}, 'elf');
      const human = player(2, 32);
      for (const m of [elf, human]) being(m).setResistMod('test', { energy: 90, fire: 90 });
      const [, , , elfEnergy] = rules.status(being(elf)).resists;
      const [humanFire, , , humanEnergy] = rules.status(being(human)).resists;
      assert.equal(elfEnergy, era === 'ml' ? 75 : 70);
      assert.deepEqual([humanFire, humanEnergy], [70, 70]);
      enter(elf);
      enter(human);
      assert.equal(elf.nightSightWorn, era === 'ml');
      assert.equal(human.nightSightWorn, false);
      assert.equal(elf.manaMax, elf.int + (era === 'ml' ? 20 : 0));
      assert.equal(human.manaMax, human.int);
      void s;
    }
  });

  test('an elf takes twice the Tracking to find', async () => {
    for (const era of ['se', 'ml'] as const) {
      const { being, player } = await world(era);
      const tracker = being(player(1, 30, { [skill('Tracking')]: 50 }));
      const hiders = { [skill('Hiding')]: 50, [skill('Stealth')]: 50 };
      const human = being(player(2, 32, hiders));
      const elf = being(player(3, 34, hiders, 'elf'));
      // A chance of 50 against both in Samurai Empire; from Mondain's Legacy 60 against the human
      // (the tracker's Detecting Hidden counting as twenty) and 35 against the elf.
      withLuck(0.4, () => {
        assert.equal(found(tracker, human), true);
        assert.equal(found(tracker, elf), era !== 'ml');
      });
    }
  });

  test('only an elf may tame a cu sidhe, or ride one without the pads', async () => {
    const { s, being, player } = await world('ml');
    const tamers = { [skill('Animal Taming')]: 120, [skill('Animal Lore')]: 120 };
    const human = player(1, 30, tamers);
    const elf = player(2, 40, tamers, 'elf');
    for (const tamer of [human, elf]) {
      const cu = s.npcs.spawn('cusidhe', { map: 0, x: tamer.x + 1, y: 30, z: 0 }, 0);
      assert.ok(cu);
      tamer.nextSkillAt = 0;
      s.skills.use(tamer, skill('Animal Taming'));
      s.pick(tamer, cu);
      assert.equal(s.clilocs(tamer).includes(502801), tamer === human, "You can't tame that!");
      // Made theirs, the elf gets on; the human is refused.
      s.pets().adopt(s.scripts.being(cu), being(tamer));
      s.scripts.usedBeing(tamer, cu);
      const riding = s.world.items.equippedOn(tamer.serial, 25) !== undefined;
      assert.equal(riding, tamer === elf);
      assert.equal(s.clilocs(tamer).includes(1072203), tamer === human, 'Only Elves may use this.');
    }
  });
});

describe("stats, from Mondain's Legacy", () => {
  test("a gain in a skill raises its primary stat one time in twenty, or its secondary a quarter of those; Samurai Empire's weights before", async () => {
    for (const era of ['se', 'ml'] as const) {
      const { s, player } = await world(era);
      const smith = player(1, 30);
      const gain = (rolls: readonly number[]): void =>
        withRolls(rolls, () => s.world.skillExercised?.(smith, skill('Blacksmithy')));
      const raw = (): [number, number, number] => [
        smith.record.str,
        smith.record.dex,
        smith.record.int,
      ];
      const [str, dex, int] = raw();
      if (era === 'ml') {
        // Past the one in twenty: nothing.
        gain([0.06]);
        assert.deepEqual(raw(), [str, dex, int]);
        // Within it, the primary (strength) three times in four...
        gain([0.01, 0.5]);
        assert.deepEqual(raw(), [str + 1, dex, int]);
        // ...and the secondary (dexterity) the fourth.
        s.clock.advance(1000);
        gain([0.01, 0.1]);
        assert.deepEqual(raw(), [str + 1, dex + 1, int]);
        // With strength locked, dexterity.
        s.clock.advance(1000);
        smith.record.props = { ...smith.record.props, statLocks: [2, 0, 0] };
        gain([0.01, 0.5]);
        assert.deepEqual(raw(), [str + 1, dex + 2, int]);
      } else {
        // Blacksmithy's weights: strength 1 in 33.3.
        gain([0.01]);
        assert.deepEqual(raw(), [str + 1, dex, int]);
      }
    }
  });

  test('a stat rises by use to 100 before ML and 125 from it, and with what raises it is held at 150 from ML', async () => {
    for (const era of ['se', 'ml'] as const) {
      const { s, being, player } = await world(era);
      const m = player(1, 30);
      // Just under the era's most, a use raises it to the most, and no further.
      const most = era === 'ml' ? 125 : 100;
      m.record.str = most - 1;
      m.record.dex = 10;
      m.record.int = 10;
      withRolls([0.01, 0.5], () => s.world.skillExercised?.(m, skill('Blacksmithy')));
      assert.equal(m.record.str, most);
      withRolls([0.01, 0.5], () => s.world.skillExercised?.(m, skill('Blacksmithy')));
      assert.equal(m.record.str, most);
      m.record.str = 125;
      being(m).setStatMod('str', 'buff', 50);
      being(m).recomputeStats();
      assert.equal(m.str, era === 'ml' ? 150 : 175);
    }
  });

  test('what is worn adds at most 25 hit points', async () => {
    for (const era of ['se', 'ml'] as const) {
      const { player, wear, enter } = await world(era);
      const m = player(1, 30);
      wear(m, RING, 8, { hitsBonus: 40 });
      enter(m);
      assert.equal(m.hitsMax, 50 + Math.floor(m.str / 2) + (era === 'ml' ? 25 : 40));
    }
  });
});

describe("regeneration, from Mondain's Legacy", () => {
  test('mana by Focus, Meditation, intelligence and the square root of Mana Regeneration, no longer held at eighteen', async () => {
    const mage = { [skill('Meditation')]: 100, [skill('Focus')]: 100 };
    const ml = await world('ml');
    const a = ml.player(1, 30, mage);
    a.int = 100;
    const itemBase = ((50 + 25) / 90) * 0.65 + 2.35;
    const at = (regen: number, meditating: boolean): number =>
      1000 /
      (0.2 +
        0.5 +
        (meditating ? 2 : 1) * (0.0075 * 100 + 0.0025 * 100) +
        (itemBase * Math.min(5.5, Math.sqrt(regen)) - (itemBase - 1)) / 10);
    assert.ok(Math.abs(ml.rules.manaMs(ml.being(a)) - at(0, false)) < 1e-6);
    a.meditating = true;
    assert.ok(Math.abs(ml.rules.manaMs(ml.being(a)) - at(0, true)) < 1e-6);
    a.meditating = false;
    ml.wear(a, RING, 8, { regenMana: 40 });
    // The square root of forty is past 5.5: held there, but not at eighteen.
    assert.ok(Math.abs(ml.rules.manaMs(ml.being(a)) - at(40, false)) < 1e-6);
    // Samurai Empire keeps Age of Shadows' own: (100 + 300) x 0.0275 and five of Focus, then eighteen of the ring.
    const se = await world('se');
    const b = se.player(1, 30, mage);
    b.int = 100;
    assert.ok(Math.abs(se.rules.manaMs(se.being(b)) - 1000 / (0.1 * (2 + 5 + 11))) < 1e-6);
    se.wear(b, RING, 8, { regenMana: 40 });
    assert.ok(Math.abs(se.rules.manaMs(se.being(b)) - 1000 / (0.1 * (2 + 5 + 11 + 18))) < 1e-6);
  });

  test("a human's hit points come back as if with two points more, a player's held at eighteen; stamina regeneration held at 24", async () => {
    for (const era of ['se', 'ml'] as const) {
      const { being, rules, player, wear } = await world(era);
      const human = player(1, 30);
      const elf = player(2, 32, {}, 'elf');
      const near = (ms: number, expected: number): void =>
        assert.ok(Math.abs(ms - expected) < 1e-6, `${ms} is not ${expected}`);
      near(rules.hitsMs(being(human)), era === 'ml' ? 1000 / 0.3 : 10_000);
      near(rules.hitsMs(being(elf)), 10_000);
      wear(human, RING, 8, { regenHits: 30, regenStam: 40 });
      assert.ok(Math.abs(rules.hitsMs(being(human)) - 1000 / (0.1 + 1.8)) < 1e-6);
      // (A human's Focus counts as twenty from Mondain's Legacy: a fiftieth of a point more each second.)
      near(rules.stamMs(being(human)), 1000 / (era === 'ml' ? 0.2 + 0.2 + 2.4 : 0.2 + 4));
    }
  });
});

describe("weapons, from Mondain's Legacy", () => {
  test('a weapon whose numbers changed swings in its seconds, less a tick for each thirty stamina, quickened by Swing Speed Increase', async () => {
    const { s, being, rules, player, wear } = await world('ml');
    const p = player(1, 30, {}, 'elf');
    s.world.items.create(SWORD, { kind: 'equipped', parent: p.serial, layer: 1 });
    const sword = being(p).weapon;
    p.stam = 100;
    // floor(2.5 x 4 - 3) = 7 ticks.
    assert.equal(rules.swingMs(being(p), sword), 1750);
    // floor((10 - 1) x 1) = 9.
    p.stam = 30;
    assert.equal(rules.swingMs(being(p), sword), 2250);
    // floor(7 x 100 / 110) = 6.
    p.stam = 100;
    wear(p, RING, 8, { swingSpeed: 10 });
    assert.equal(rules.swingMs(being(p), sword), 1500);
    // A weapon not known to have changed keeps Samurai Empire's: floor(80000 / (200 x 46) - 2) = 6, at ten per cent floor(46 x 1.1) = 50 and 6.
    const old: Weapon = {
      skill: 'Swordsmanship',
      damage: [1, 1],
      speed: 58,
      aos: { damage: [11, 13], speed: 46 },
    };
    assert.equal(rules.swingMs(being(p), old), Math.floor(80000 / (200 * 50) - 2) * 250);
    // Its damage is the new one: an elf of no strength and no skill deals it as it is.
    p.str = 0;
    assert.deepEqual(rules.status(being(p)).damage, [10, 12]);
    // Bare hands are two and a half seconds.
    s.world.items.delete(s.world.items.equippedOn(p.serial, 1)!);
    s.world.items.delete(s.world.items.equippedOn(p.serial, 8)!);
    assert.equal(rules.swingMs(being(p), being(p).weapon), 1750);
  });

  test("before Mondain's Legacy the same sword is Samurai Empire's", async () => {
    const { s, being, rules, player } = await world('se');
    const p = player(1, 30);
    s.world.items.create(SWORD, { kind: 'equipped', parent: p.serial, layer: 1 });
    p.stam = 100;
    assert.equal(rules.swingMs(being(p), being(p).weapon), 1500);
    p.str = 0;
    assert.deepEqual(rules.status(being(p)).damage, [11, 13]);
  });
});

describe("skills, from Mondain's Legacy", () => {
  test('Stealth takes 30 Hiding, where Samurai Empire took 50', async () => {
    for (const era of ['se', 'ml'] as const) {
      const { s, player } = await world(era);
      const sneak = player(1, 30, { [skill('Hiding')]: 40, [skill('Stealth')]: 80 });
      hide(s.world, sneak);
      s.clock.advance(10_100);
      s.skills.use(sneak, skill('Stealth'));
      // You begin to move quietly. / You are not hidden well enough.  Become better at hiding.
      assert.equal(s.clilocs(sneak).at(-1), era === 'ml' ? 502730 : 502726);
    }
  });

  test('the stalking bonus is at most ten and a tenth of Tracking', async () => {
    for (const era of ['se', 'ml'] as const) {
      const { being, player } = await world(era);
      const tracker = being(player(1, 30, { [skill('Tracking')]: 50 }));
      const quarry = being(player(2, 80));
      tracker.data['trackInfo'] = { target: quarry.serial, map: 0, x: 30, y: 30 };
      assert.equal(stalkingBonus(tracker, quarry), era === 'ml' ? 15 : 50);
    }
  });

  test('a beggar on horseback is given to', async () => {
    for (const era of ['se', 'ml'] as const) {
      const { s, player } = await world(era);
      const beggar = player(1, 10, { [skill('Begging')]: 100 });
      s.world.items.create(0x3ea2, { kind: 'equipped', parent: beggar.serial, layer: 25 });
      const shop = s.npcs.spawn('provisioner', { map: 0, x: 11, y: 30, z: 0 }, 0)!;
      s.skills.use(beggar, skill('Begging'));
      s.pick(beggar, shop);
      assert.equal(s.clilocs(beggar).includes(500404), era !== 'ml');
    }
  });

  test('a ghost who is a grandmaster of Spirit Speak speaks plainly', async () => {
    for (const era of ['se', 'ml'] as const) {
      const { s, player } = await world(era);
      const ghost = player(1, 30, { [skill('Spirit Speak')]: 100 });
      const living = player(2, 31);
      s.combat.kill(ghost);
      const heard = s.world.garbled?.(ghost, [ghost, living], 'hello');
      assert.equal(heard === undefined, era === 'ml');
    }
  });
});

describe("pets, from Mondain's Legacy", () => {
  /** A master and a nightmare of theirs (95.1 to tame), happy. */
  async function stable(era: EraKey, skills: Record<number, number>) {
    const w = await world(era);
    const master = w.player(1, 30, skills);
    const pet = w.s.npcs.spawn('nightmare', { map: 0, x: 31, y: 30, z: 0 }, 0)!;
    w.s.pets().adopt(w.s.scripts.being(pet), w.being(master));
    const service = (): Service => w.s.scripts.being(pet).data['service'] as Service;
    service().loyalty = 100;
    return { ...w, master, pet, service };
  }

  test('Taming and Lore each count on their own toward obedience, and short of the pet a master is far likelier ignored', async () => {
    for (const era of ['se', 'ml'] as const) {
      const { s, master, service } = await stable(era, {
        [skill('Animal Taming')]: 80,
        [skill('Animal Lore')]: 80,
      });
      // Samurai Empire: 700 - 151 x 14. Mondain's Legacy: 700 - (151 x 28 + 151 x 14) / 2. Both below nothing, which
      // is never raised to the fifth a small chance is: the order is not heard.
      withLuck(0.1, () => s.say(master, 'all stay'));
      assert.equal(service().order, 'follow');
    }
  });

  test("bonding needs the master's Taming; from Mondain's Legacy what they wear counts, and one short of it is told", async () => {
    for (const era of ['se', 'ml'] as const) {
      const { s, being, master, pet, service } = await stable(era, {
        [skill('Animal Taming')]: 90,
      });
      const feed = (): void => {
        const meat = s.give(master, MEAT, 1);
        lift(s.world, master, meat.serial, 1);
        withLuck(0, () =>
          drop(s.world, master, master.holding?.item.serial ?? 0, 0, 0, 0, pet.serial),
        );
      };
      feed();
      assert.equal(service().bondingBegin, undefined, 'learnt, 90 is short of 95.1');
      assert.equal(s.clilocs(master).includes(1075268), era === 'ml');
      being(master).setSkillMod('test', 'Animal Taming', 10);
      feed();
      assert.equal(service().bondingBegin !== undefined, era === 'ml');
    }
  });

  test('told to follow, stop or stay, a pet does not fight back; told to guard it does', async () => {
    for (const era of ['se', 'ml'] as const) {
      // A master the pet obeys, who gives the orders as a player does.
      const { s, master, pet, service } = await stable(era, {
        [skill('Animal Taming')]: 120,
        [skill('Animal Lore')]: 120,
      });
      const foe = s.person(5, 'Foe', 32, 30, { [skill('Wrestling')]: 100 });
      // Whether it set upon the foe: whatever its own thinking does with the fight after.
      let answered = false;
      const attack = s.combat.attack.bind(s.combat);
      s.combat.attack = (attacker, target) => {
        if (attacker === pet && target === foe) answered = true;
        return attack(attacker, target);
      };
      for (const order of ['follow', 'stop', 'stay', 'guard'] as const) {
        withLuck(0, () =>
          s.say(
            master,
            order === 'follow' || order === 'guard' ? `all ${order} me` : `all ${order}`,
          ),
        );
        assert.equal(service().order, order);
        pet.combatant = undefined;
        answered = false;
        s.clock.advance(5000);
        // Beside the foe, wherever a stopped pet wandered to.
        s.world.relocate(pet, { map: 0, x: 31, y: 30, z: 0 });
        pet.hits = pet.hitsMax;
        // A foe fresh each time: one worn out by the rounds before swings late or not at all.
        foe.hits = foe.hitsMax;
        foe.stam = foe.stamMax;
        s.combat.attack(foe, pet);
        // Until the foe has landed a blow (a bare-handed swing is slower as its stamina runs down), ten seconds at most: a pet answers a blow.
        // Its blows land, so the first is soon: what matters is that it struck.
        withLuck(0, () => {
          for (let waited = 0; pet.hits === pet.hitsMax && waited < 10_000; waited += 250)
            s.clock.advance(250);
        });
        // A stopped pet wanders (from Mondain's Legacy on) and may be out of the foe's reach: not struck, it has nothing to answer.
        if (!(era === 'ml' && order === 'stop'))
          assert.ok(pet.hits < pet.hitsMax, `${era} ${order}: the foe struck`);
        s.combat.stop(foe);
        assert.equal(answered, era !== 'ml' || order === 'guard', `${era} ${order}`);
      }
    }
  });

  test('told to stop, a pet wanders within three tiles of where it was told', async () => {
    for (const era of ['se', 'ml'] as const) {
      const { s, master, pet } = await stable(era, {
        [skill('Animal Taming')]: 120,
        [skill('Animal Lore')]: 120,
      });
      withLuck(0, () => s.say(master, 'all stop'));
      const creature = s.scripts.being(pet) as Creature;
      assert.equal(creature.range, era === 'ml' ? 3 : 0);
    }
  });
});

describe("the law, from Mondain's Legacy", () => {
  interface Law {
    notoriety(viewer: Being, target: Being): number;
    harmful(by: Being, to: Being): void;
  }
  test('a pet that attacks its master, or that its master attacks, is fair game to them, and it is no crime', async () => {
    for (const era of ['se', 'ml'] as const) {
      const { s, being, player } = await world(era);
      const law = s.world.services.get('law') as unknown as Law;
      const master = player(1, 30);
      const other = player(2, 34);
      const pet = s.npcs.spawn('horse', { map: 0, x: 31, y: 30, z: 0 }, 0)!;
      s.pets().adopt(s.scripts.being(pet), being(master));
      const [m, p] = [being(master), s.scripts.being(pet)];
      assert.equal(law.notoriety(m, p), 1, 'innocent');
      law.harmful(m, p);
      assert.equal(law.notoriety(m, p), era === 'ml' ? 3 : 1);
      assert.equal(master.criminal, false);
      // To anyone else it is still its master's colour.
      assert.equal(law.notoriety(being(other), p), 1);
    }
  });
});

describe("the towns, from Mondain's Legacy", () => {
  test('a banker hands over up to sixty thousand at once', async () => {
    for (const era of ['se', 'ml'] as const) {
      const { s } = await world(era);
      assert.equal(
        s.scripts.engine.settingsOf('system', 'trade')['largestWithdrawal'],
        era === 'ml' ? 60_000 : 5_000,
      );
    }
  });

  test("escorts, seekers of adventure among them, are bound for Cove, Serpent's Hold, Jhelom or Nujel'm", async () => {
    for (const era of ['se', 'ml'] as const) {
      const { s } = await world(era);
      const escorts = s.world.services.get('escorts') as unknown as {
        destination(e: Creature): string | undefined;
      };
      const seeker = s.scripts.engine.makeCreature(
        'seekerofadventure',
        { map: 0, x: 50, y: 50, z: 0 },
        0,
      )!;
      const bound = new Set<string>();
      for (let i = 0; i < 40; i++) {
        delete (seeker.data['escort'] as { bound?: string } | undefined)?.bound;
        bound.add(escorts.destination(seeker) ?? '');
      }
      const ml = ['Cove', "Serpent's Hold", 'Jhelom', "Nujel'm"];
      for (const place of bound) assert.equal(ml.includes(place), era === 'ml', place);
    }
  });

  test('a shopkeeper takes two seconds over each bulk order handed in', async () => {
    for (const era of ['se', 'ml'] as const) {
      const { s, being, player } = await world(era);
      const smith = player(1, 30, { [skill('Blacksmithy')]: 80 });
      const vendor = s.npcs.spawn('blacksmith', { map: 0, x: 31, y: 30, z: 0 }, 0)!;
      const handIn = (): number | undefined => {
        const deed = being(smith).give('small bulk order', 1)!;
        deed.set('order', {
          trade: 'Blacksmith',
          amount: 10,
          exceptional: false,
          entries: [{ type: 'Dagger', graphic: DAGGER, done: 10 }],
        });
        lift(s.world, smith, deed.serial, 1);
        drop(s.world, smith, deed.serial, 0, 0, 0, vendor.serial);
        return s.clilocs(smith).at(-1);
      };
      assert.equal(handIn(), 1045132);
      assert.equal(handIn(), era === 'ml' ? 1079976 : 1045132);
      s.clock.advance(2100);
      assert.equal(handIn(), 1045132);
    }
  });
});

describe("a human's strength of back", () => {
  test("from Mondain's Legacy on a human carries 100 stones and 3.5 a point of strength; an elf, and anyone before it, 40", async () => {
    const { maxWeight } = await import('../src/world/weight.ts');
    assert.equal(maxWeight({ str: 100, race: 'human' }, 'se'), 390);
    assert.equal(maxWeight({ str: 100, race: 'human' }, 'ml'), 450);
    assert.equal(maxWeight({ str: 100, race: 'elf' }, 'ml'), 390);
    // A record that does not say its race goes by its body.
    assert.equal(maxWeight({ str: 100, body: 401 }, 'ml'), 450);
    assert.equal(maxWeight({ str: 100, body: 606 }, 'ml'), 390);
  });
});
