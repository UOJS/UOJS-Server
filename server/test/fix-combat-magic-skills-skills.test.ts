import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { creature } from '../src/scripting/index.ts';
import { scene, withLuck, type Scene } from './support/scene.ts';
import { testTerrain } from './support/terrain.ts';

/**
 * The 3 December audit's fixes to the bard skills, stealing, fishing,
 * Detecting Hidden, Animal Lore, Animal Taming and Stealth.
 */

const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const LAP_HARP = 0x0eb2;
const POLE = 0x0dc0;
const GOLD = 0x0eed;

async function world(era?: EraKey): Promise<Scene> {
  const s = scene();
  // A kind every bard's skill is lost on, and two alike but for the poison their blows carry.
  const beast = {
    bodies: [51],
    hits: [60, 60] as [number, number],
    damage: [1, 1] as [number, number],
  };
  s.scripts.builtin(creature('golem', { name: 'a golem', ...beast }));
  s.scripts.builtin(creature('test plain', { name: 'a plain beast', ...beast }));
  s.scripts.builtin(
    creature('test venomous', {
      name: 'a venomous beast',
      ...beast,
      abilities: [{ name: 'test venom', poisonLevel: 1 }],
    }),
  );
  if (era) s.world.setEra(era, { by: 'a test', backup: null });
  const terrain = testTerrain();
  s.world.tileData = terrain.data;
  s.world.map(0).tiles = terrain.tiles;
  await s.scripts.load(null);
  return s;
}

const bardOf = (s: Scene, x = 30, y = 30): Mobile =>
  s.person(1, 'Bard', x, y, {
    [skill('Peacemaking')]: 100,
    [skill('Provocation')]: 100,
    [skill('Discordance')]: 90,
    [skill('Musicianship')]: 100,
  });

interface Barding {
  pacified(who: Being): boolean;
  inDiscord(who: Being): boolean;
  difficulty(who: Being): number;
}

describe('the bard skills', () => {
  test('Peacemaking at oneself leaves a creature deaf to bards fighting', async () => {
    const s = await world();
    const bard = bardOf(s);
    const harp = s.give(bard, LAP_HARP);
    const golem = s.npcs.spawn('golem', { map: 0, x: 32, y: 30, z: 0 }, 0)!;
    const skeleton = s.npcs.spawn('skeleton', { map: 0, x: 31, y: 31, z: 0 }, 0)!;
    withLuck(0, () => {
      s.skills.use(bard, skill('Peacemaking'));
      s.pick(bard, harp);
      s.pick(bard, bard);
    });
    const barding = s.world.services.get('barding') as unknown as Barding;
    assert.equal(barding.pacified(s.scripts.being(skeleton)), true, 'the skeleton is calmed');
    assert.equal(barding.pacified(s.scripts.being(golem)), false, 'the golem is not');
  });

  test('a bard cannot calm, set upon or discord what is beyond the reach of the song', async () => {
    const s = await world();
    const bard = bardOf(s);
    const harp = s.give(bard, LAP_HARP);
    // Reach at 100 points: eight and six more, fourteen tiles.
    const far = s.npcs.spawn('skeleton', { map: 0, x: 46, y: 30, z: 0 }, 0)!;
    const near = s.npcs.spawn('skeleton', { map: 0, x: 32, y: 30, z: 0 }, 0)!;
    withLuck(0, () => {
      s.skills.use(bard, skill('Peacemaking'));
      s.pick(bard, harp);
      s.pick(bard, far);
    });
    assert.equal(s.clilocs(bard).at(-1), 500446, 'That is too far away.');
    s.clock.advance(11_000);
    withLuck(0, () => {
      s.skills.use(bard, skill('Provocation'));
      s.pick(bard, near);
      s.pick(bard, far);
    });
    assert.equal(s.clilocs(bard).at(-1), 500446, 'the second pick is measured from the bard');
    s.clock.advance(11_000);
    withLuck(0, () => {
      s.skills.use(bard, skill('Discordance'));
      s.pick(bard, far);
    });
    assert.equal(s.clilocs(bard).at(-1), 500446);
    const barding = s.world.services.get('barding') as unknown as Barding;
    assert.equal(barding.inDiscord(s.scripts.being(far)), false);
  });

  test('a provoked creature keeps to its target past half a minute while its bard is near, and through a restart', async () => {
    let s = await world('ml');
    const bard = bardOf(s);
    const harp = s.give(bard, LAP_HARP);
    const one = s.npcs.spawn('skeleton', { map: 0, x: 32, y: 30, z: 0 }, 0)!;
    const two = s.npcs.spawn('skeleton', { map: 0, x: 33, y: 31, z: 0 }, 0)!;
    withLuck(0, () => {
      s.skills.use(bard, skill('Provocation'));
      s.pick(bard, harp);
      s.pick(bard, one);
      s.pick(bard, two);
    });
    assert.ok(s.clilocs(bard).includes(501602), 'Your music succeeds, as you start a fight.');
    // Kept from killing each other, so the fight goes on as long as the test needs.
    for (const mobile of [one, two]) s.scripts.being(mobile).setHitsMax(10_000);
    s.clock.advance(40_000);
    const first = s.world.mobiles.get(one.serial)!;
    assert.equal(first.combatant?.serial, two.serial, 'still at it after forty seconds');
    s = s.restart();
    s.enter(bard.serial);
    s.clock.advance(2_000);
    assert.equal(
      s.world.mobiles.get(one.serial)?.combatant?.serial,
      two.serial,
      'and after a restart',
    );
    // The bard walks off out of sight: the half minute is long over, so it ends.
    s.world.relocate(s.world.mobiles.get(bard.serial)!, { map: 0, x: 60, y: 30, z: 0 });
    s.clock.advance(2_000);
    assert.equal(s.scripts.being(s.world.mobiles.get(one.serial)!).data['provoked'], undefined);
  });

  test('before Mondain\'s Legacy a provoked creature "looks furious"; from it, not', async () => {
    for (const [era, furious] of [
      ['se', true],
      ['ml', false],
    ] as const) {
      const s = await world(era);
      const bard = bardOf(s);
      const harp = s.give(bard, LAP_HARP);
      const one = s.npcs.spawn('skeleton', { map: 0, x: 32, y: 30, z: 0 }, 0)!;
      const two = s.npcs.spawn('skeleton', { map: 0, x: 33, y: 31, z: 0 }, 0)!;
      withLuck(0, () => {
        s.skills.use(bard, skill('Provocation'));
        s.pick(bard, harp);
        s.pick(bard, one);
        s.pick(bard, two);
      });
      const heard = s
        .packets(bard, 0xae)
        .some(
          (packet) =>
            packet.toString('utf16le').includes('looks furious') ||
            packet.swap16().toString('utf16le').includes('looks furious'),
        );
      assert.equal(
        heard || s.told(bard).some((line) => line.includes('looks furious')),
        furious,
        `in ${era}`,
      );
    }
  });

  test('before AOS a discord stands beside a curse: a stronger curse ending and the discord ending leave no bonus', async () => {
    const s = await world('t2a');
    const bard = bardOf(s);
    const harp = s.give(bard, LAP_HARP);
    const beast = s.npcs.spawn('skeleton', { map: 0, x: 32, y: 30, z: 0 }, 0)!;
    const target = s.scripts.being(beast);
    const str = beast.str;
    withLuck(0, () => {
      s.skills.use(bard, skill('Discordance'));
      s.pick(bard, harp);
      s.pick(bard, beast);
    });
    const discorded = beast.str;
    assert.ok(discorded < str, 'the discord lowers strength');
    const afflictions = s.world.services.get('afflictions') as unknown as {
      curse(who: Being, stats: readonly string[], by: number, seconds: number): boolean;
      liftCurses(who: Being): boolean;
    };
    // A curse weaker than the discord still takes: the two stand side by side.
    assert.equal(afflictions.curse(target, ['str'], 1, 5), true);
    assert.equal(beast.str, discorded - 1);
    // Lifting curses leaves the discord.
    afflictions.liftCurses(target);
    assert.equal(beast.str, discorded);
    // A stronger curse, which ends before the discord does.
    assert.equal(afflictions.curse(target, ['str'], 30, 5), true);
    s.clock.advance(6_000);
    assert.equal(beast.str, discorded);
    // The bard leaves: fifteen seconds after, the discord ends, and strength is as it was.
    s.world.relocate(bard, { map: 0, x: 90, y: 90, z: 0 });
    s.clock.advance(20_000);
    assert.equal(beast.str, str);
  });

  test('from AOS a discord lowers resistances by a whole number, and a hidden bard counts as away', async () => {
    const s = await world('aos');
    const bard = bardOf(s);
    const harp = s.give(bard, LAP_HARP);
    const beast = s.npcs.spawn('skeleton', { map: 0, x: 32, y: 30, z: 0 }, 0)!;
    withLuck(0, () => {
      s.skills.use(bard, skill('Discordance'));
      s.pick(bard, harp);
      s.pick(bard, beast);
    });
    const target = s.scripts.being(beast);
    // 90 points: a quarter is 22.5, of which 22 is taken.
    assert.equal(target.resistMod('discordance')?.fire, -22);
    s.scripts.being(bard).hide();
    s.clock.advance(20_000);
    const barding = s.world.services.get('barding') as unknown as Barding;
    assert.equal(barding.inDiscord(target), false, 'ended fifteen seconds after the bard hid');
    assert.equal(target.resistMod('discordance'), undefined);
  });

  test('a discord laid before the scripts are read again is lifted as they are', async () => {
    const s = await world('aos');
    const bard = bardOf(s);
    const harp = s.give(bard, LAP_HARP);
    const beast = s.npcs.spawn('skeleton', { map: 0, x: 32, y: 30, z: 0 }, 0)!;
    withLuck(0, () => {
      s.skills.use(bard, skill('Discordance'));
      s.pick(bard, harp);
      s.pick(bard, beast);
    });
    assert.notEqual(s.scripts.being(beast).resistMod('discordance'), undefined);
    await s.scripts.load(null);
    assert.equal(s.scripts.being(beast).resistMod('discordance'), undefined);
  });

  test("a poisonous creature's blows count twenty for each strength of poison, lesser's too", async () => {
    const s = await world();
    const barding = s.world.services.get('barding') as unknown as Barding;
    const venomous = s.scripts.being(
      s.npcs.spawn('testvenomous', { map: 0, x: 32, y: 30, z: 0 }, 0)!,
    );
    const plain = s.scripts.being(s.npcs.spawn('testplain', { map: 0, x: 33, y: 30, z: 0 }, 0)!);
    assert.equal(venomous.natural?.poisonLevel, 1, 'lesser poison');
    // What the poison adds, a tenth of it (below 700): twenty for lesser.
    assert.equal(Math.round((barding.difficulty(venomous) - barding.difficulty(plain)) * 10), 20);
  });
});

describe('stealing', () => {
  test('a pile of gold too heavy as a whole may be stolen from, a few coins of it', async () => {
    const s = await world('t2a');
    const thief = s.person(1, 'Thief', 30, 30, { [skill('Stealing')]: 100 });
    const chest = s.world.items.create(0x0e42, { kind: 'world', map: 0, x: 31, y: 30, z: 0 });
    const gold = s.world.items.create(
      GOLD,
      { kind: 'container', parent: chest.serial, x: 1, y: 1 },
      5_000,
    );
    withLuck(0, () => {
      s.skills.use(thief, skill('Stealing'));
      s.pick(thief, gold);
    });
    assert.ok(!s.told(thief).includes('That is too heavy to steal.'), 'one coin is light enough');
    assert.ok(s.clilocs(thief).includes(502724), 'You succesfully steal the item.');
    assert.ok(s.world.items.get(gold.serial)!.amount < 5_000);
  });
});

describe('fishing', () => {
  test('a cast whose skill held may still catch nothing, a quarter of the time at grandmaster, and the water keeps its fish', async () => {
    for (const [roll, caught] of [
      [0.2, false],
      [0.3, true],
    ] as const) {
      const s = await world('aos');
      const fisher = s.person(1, 'Fisher', 18, 10, { [skill('Fishing')]: 100 });
      const pole = s.give(fisher, POLE);
      s.scripts.use(fisher, pole);
      withLuck(roll, () => {
        s.pick(fisher, { x: 20, y: 10 });
        s.clock.advance(8_100);
      });
      const pack = s.world.items.equippedOn(fisher.serial, 21)!;
      const fish = s.world.items
        .childrenOf(pack.serial)
        .some((item) => item.itemId >= 0x09cc && item.itemId <= 0x09cf);
      assert.equal(fish, caught, `a roll of ${roll}`);
      if (!caught)
        assert.equal(
          s.clilocs(fisher).at(-1),
          503171,
          'You fish a while, but fail to catch anything.',
        );
    }
  });
});

describe('Detecting Hidden', () => {
  test("a search asks and answers in the client's words", async () => {
    const s = await world();
    const seeker = s.person(1, 'Seeker', 30, 30, { [skill('Detecting Hidden')]: 100 });
    s.skills.use(seeker, skill('Detecting Hidden'));
    assert.equal(s.clilocs(seeker).at(-1), 500819, 'Where will you search?');
    withLuck(0, () => s.pick(seeker, { x: 31, y: 30 }));
    assert.equal(s.clilocs(seeker).at(-1), 500817, 'You can see nothing hidden there.');
    const hider = s.person(2, 'Hider', 32, 30, { [skill('Hiding')]: 10 });
    s.scripts.being(hider).hide();
    s.clock.advance(11_000);
    s.skills.use(seeker, skill('Detecting Hidden'));
    withLuck(0.5, () => s.pick(seeker, { x: 32, y: 30 }));
    assert.equal(hider.hidden, false);
    assert.ok(s.clilocs(hider).includes(500814), 'You have been revealed!');
  });

  test('from High Seas a walker may find one hiding near them without searching; before it, not', async () => {
    for (const [era, found] of [
      ['ml', false],
      ['hs', true],
    ] as const) {
      const s = await world(era);
      const walker = s.person(1, 'Walker', 30, 30, { [skill('Detecting Hidden')]: 100 });
      // A creature, which is fair game to anyone: a player innocent to the walker is never found in passing.
      const hider = s.npcs.spawn('skeleton', { map: 0, x: 33, y: 30, z: 0 }, 0)!;
      const innocent = s.person(2, 'Hider', 31, 30, {});
      s.scripts.being(hider).hide();
      s.scripts.being(innocent).hide();
      withLuck(0, () => s.scripts.stepped(walker));
      assert.equal(!hider.hidden, found, `in ${era}`);
      assert.equal(innocent.hidden, true, 'an innocent player stays hidden');
    }
  });

  test('a walker finds nobody beyond four tiles, and tries once in two seconds', async () => {
    const s = await world('hs');
    const walker = s.person(1, 'Walker', 30, 30, { [skill('Detecting Hidden')]: 100 });
    const far = s.npcs.spawn('skeleton', { map: 0, x: 35, y: 30, z: 0 }, 0)!;
    s.scripts.being(far).hide();
    withLuck(0, () => s.scripts.stepped(walker));
    assert.equal(far.hidden, true, 'five tiles off');
    const near = s.npcs.spawn('skeleton', { map: 0, x: 32, y: 30, z: 0 }, 0)!;
    s.scripts.being(near).hide();
    withLuck(0, () => s.scripts.stepped(walker));
    assert.equal(near.hidden, true, 'too soon after the last try');
    s.clock.advance(2_100);
    withLuck(0, () => s.scripts.stepped(walker));
    assert.equal(near.hidden, false);
  });
});

describe('Animal Lore and Animal Taming', () => {
  test("Animal Lore asks in the client's words and holds other skills a second", async () => {
    const s = await world();
    const lorer = s.person(1, 'Lorer', 30, 30, { [skill('Animal Lore')]: 100 });
    s.skills.use(lorer, skill('Animal Lore'));
    assert.equal(s.clilocs(lorer).at(-1), 500328, 'What animal should I look at?');
    s.pick(lorer, lorer);
    assert.equal(s.clilocs(lorer).at(-1), 500329, "That's not an animal!");
    assert.ok(lorer.nextSkillAt <= s.loop.now() + 1_000);
  });

  test('a taming refused at the cursor frees the other skills at once', async () => {
    const s = await world();
    const tamer = s.person(1, 'Tamer', 30, 30, { [skill('Animal Taming')]: 10 });
    const beast = s.npcs.spawn('nightmare', { map: 0, x: 31, y: 30, z: 0 }, 0)!;
    s.skills.use(tamer, skill('Animal Taming'));
    assert.ok(tamer.nextSkillAt > s.loop.now() + 30_000, 'held while the cursor is up');
    s.pick(tamer, beast);
    assert.ok(s.clilocs(tamer).includes(502806), 'You have no chance of taming this creature.');
    assert.ok(tamer.nextSkillAt <= s.loop.now(), 'and free again');
  });
});

describe('Stealth', () => {
  test('a piece of mage armour does not weigh against moving quietly from AOS', async () => {
    const s = await world('aos');
    const sneak = s.person(1, 'Sneak', 30, 30, {
      [skill('Hiding')]: 100,
      [skill('Stealth')]: 100,
    });
    // A plate chest weighs 25 of the most 42; with plate legs (15) as well it is 40, and a plate gorget (5) makes 45.
    const wear = (graphic: number, layer: number, mage = false) => {
      const item = s.world.items.create(graphic, { kind: 'equipped', parent: sneak.serial, layer });
      if (mage) s.scripts.thing(item).set('properties', { mageArmour: 1 });
      return item;
    };
    wear(0x1415, 13);
    wear(0x1411, 4);
    wear(0x1413, 10, true);
    s.scripts.being(sneak).hide();
    withLuck(0, () => s.skills.use(sneak, skill('Stealth')));
    assert.ok(
      !s.clilocs(sneak).includes(502727),
      'not too much armour, the gorget being mage armour',
    );
  });
});
