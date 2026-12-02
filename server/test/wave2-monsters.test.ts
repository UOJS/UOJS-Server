import assert from 'node:assert/strict';
import { before, describe, test } from 'node:test';
import type { Being, Creature } from '../src/scripting/index.ts';
import { readScripts } from '../src/scripting/runtime.ts';
import { graphicNamed } from '../src/world/item-names.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { GAME, GAME_DIR } from './support/game.ts';
import { scene, withLuck } from './support/scene.ts';
import { testTerrain } from './support/terrain.ts';

/**
 * The monsters' folder: what each kind says of its sounds, its swimming, whom it goes for and what its body
 * yields; what they carry; and what the meer, the orcs, the dryads, the vorpal bunny and the ore elementals do.
 */

const ERAS = ['t2a', 'uor', 'td', 'lbr', 'aos', 'se', 'ml', 'sa', 'hs', 'tol', 'ej'];
const CORPSE = 0x2006;

interface Line {
  item?: string | number | readonly (string | number)[];
  since?: string;
  of?: readonly Line[];
  times?: number | readonly [number, number];
}
interface Kind {
  made: string;
  key: string;
  script: {
    since?: string;
    aggroRange?: number;
    goesFor?: string;
    notoriety?: string;
    initialInnocent?: boolean;
    noKillAwards?: boolean;
    swims?: boolean;
    waterOnly?: boolean;
    sound?: number;
    sounds?: Record<string, number>;
    skills?: Record<string, number>;
    ranged?: { range: number };
    carves?: {
      meatKind?: string;
      dragonBlood?: number;
      scales?: { amount: number; colour: unknown; byBody?: Record<number, string> };
    };
    loot?: readonly Line[];
  };
}

describe("the monsters' folder", () => {
  let all: Kind[];
  let kinds: Kind[];
  before(async () => {
    all = (await readScripts(GAME_DIR, (file) =>
      /^creatures\/(monsters\/[^/]+|summoned)\/[^/]*\.ts$/.test(file),
    )) as unknown as Kind[];
    kinds = all.filter((kind) => kind.made === 'creature');
  });
  const kind = (key: string): Kind['script'] => {
    const found = kinds.find((one) => one.key === key);
    assert.ok(found, `no creature ${key}`);
    return found.script;
  };
  async function world(era: string, ...keys: string[]) {
    const s = scene();
    const terrain = testTerrain();
    s.world.tileData = terrain.data;
    s.world.map(0).tiles = terrain.tiles;
    for (const one of all) if (keys.includes(one.key)) s.scripts.builtin(one as never);
    s.world.setEra(era as never, { by: 'a test', backup: null });
    await s.scripts.load(null);
    assert.deepEqual(s.scripts.errors, []);
    const being = (mobile: Mobile): Being => s.scripts.being(mobile);
    const mobileOf = (who: Being): Mobile => s.world.mobiles.get(who.serial)!;
    const spawn = (key: string, x: number, y = 30): Creature => {
      const made = s.scripts.engine.makeCreature(key, { map: 0, x, y, z: 0 }, 0);
      assert.ok(made, `a ${key} is made`);
      return made;
    };
    return { s, being, mobileOf, spawn };
  }

  test('what each carries is a thing the server knows, and of no later era than its creature or its line', () => {
    assert.ok(kinds.length > 440, `${kinds.length} read`);
    const items = new Map(
      (GAME as unknown as { made: string; key: string; script: { since?: string } }[])
        .filter((one) => one.made === 'item')
        .map((one) => [one.key, one.script.since]),
    );
    const check = (key: string, since: string | undefined, line: Line, outer?: string): void => {
      for (const inner of line.of ?? []) check(key, since, inner, line.since ?? outer);
      const names =
        line.item === undefined ? [] : typeof line.item === 'object' ? line.item : [line.item];
      for (const name of names) {
        if (typeof name === 'number') continue;
        const scripted = items.has(name.toLowerCase());
        assert.ok(
          scripted || graphicNamed(name) !== undefined,
          `${key} carries "${name}", which is nothing`,
        );
        const from = scripted ? items.get(name.toLowerCase()) : undefined;
        if (from === undefined) continue;
        const gate = Math.max(
          ERAS.indexOf(since ?? ''),
          ERAS.indexOf(line.since ?? ''),
          ERAS.indexOf(outer ?? ''),
        );
        assert.ok(
          gate >= ERAS.indexOf(from),
          `${key} carries "${name}" before ${from}, the era it is of`,
        );
      }
    };
    for (const { key, script } of kinds)
      for (const line of script.loot ?? []) check(key, script.since, line);
  });

  test('sounds, swimming, whom they go for, and what a blade has of them', () => {
    // A wyvern has a voice of its own, not a dragon's; a meer warrior only cries out and dies.
    assert.deepEqual(kind('wyvern').sounds, {
      idle: 0x2d5,
      anger: 0x2ce,
      attack: 0x2c9,
      hurt: 0x2d1,
      death: 0x2cc,
    });
    assert.deepEqual(kind('meerwarrior').sounds, { hurt: 0x156, death: 0x15c });
    assert.equal(kind('parasiticeel').sound, 589);
    // The sea's own keep to the water; a water elemental goes over it and over land.
    for (const key of ['seaserpent', 'deepseaserpent', 'kraken', 'leviathan', 'parasiticeel'])
      assert.deepEqual([kind(key).swims, kind(key).waterOnly], [true, true], key);
    assert.deepEqual(
      [kind('waterelemental').swims, kind('waterelemental').waterOnly],
      [true, undefined],
    );
    // The void's creatures go for the good, from ten tiles.
    for (const key of [
      'anlorlem',
      'anlorvaglem',
      'anlorzen',
      'anzuanord',
      'ballem',
      'betballem',
      'korpre',
      'relanord',
      'usagralemballem',
      'vasanord',
    ])
      assert.deepEqual([kind(key).goesFor, kind(key).aggroRange], ['good', 10], key);
    // Those that go only for the evil.
    for (const key of [
      'pixie',
      'serpentinedragon',
      'mldryad',
      'meercaptain',
      'treefellow',
      'treefellowguardian',
      'etherealwarrior',
    ])
      assert.deepEqual([kind(key).goesFor, kind(key).aggroRange], ['evil', 10], key);
    assert.equal(kind('insanedryad').goesFor, undefined);
    // Blue by kind, and fought with no crime in it.
    for (const key of ['meercaptain', 'meereternal', 'meermage', 'meerwarrior', 'pixie', 'mldryad'])
      assert.deepEqual([kind(key).notoriety, kind(key).initialInnocent], ['innocent', true], key);
    assert.equal(kind('banedragon').notoriety, 'murderer');
    // Despise's good army is free to fight; the ursadane hunts with the bears.
    assert.deepEqual(
      [kind('ursadane').initialInnocent, (kind('ursadane') as { pack?: string }).pack],
      [true, 'bear'],
    );
    assert.equal(kind('hellion').initialInnocent, undefined);
    assert.equal(kind('khaldunzealot').noKillAwards, true);
    // The Harrower's first fall gives nothing; its true one does.
    assert.deepEqual(
      [kind('harrower').noKillAwards, kind('trueharrower').noKillAwards],
      [true, undefined],
    );
    // Scales and dragon's blood.
    assert.deepEqual(kind('dragon').carves?.scales, {
      amount: 7,
      colour: 'red',
      byBody: { 12: 'yellow' },
    });
    assert.equal(kind('dragon').carves?.dragonBlood, 8);
    assert.deepEqual(kind('ancientwyrm').carves?.scales?.colour, [
      'red',
      'yellow',
      'black',
      'green',
    ]);
    assert.deepEqual(kind('seaserpent').carves?.scales, { amount: 8, colour: 'blue' });
    assert.deepEqual(kind('whitewyrm').carves?.scales, { amount: 9, colour: 'white' });
    assert.equal(kind('harpy').carves?.meatKind, 'bird');
    // Loot drawn a number of times.
    const times = (key: string): unknown[] =>
      (kind(key).loot ?? []).filter((line) => line.of).map((line) => line.times);
    assert.deepEqual(times('demonknight'), [[6, 60]]);
    assert.deepEqual(times('gargoyle'), [[1, 4]]);
    assert.deepEqual(times('blacksolenworker'), [[1, 2]]);
    assert.deepEqual(times('windelemental'), [[3, 5]]);
    // The later creatures' other schools, and the satyr's music.
    assert.equal(kind('maddeninghorror').skills?.['Necromancy'], 120);
    assert.equal(kind('voidmanifestation').skills?.['Mysticism'], 120);
    assert.equal(kind('mantraeffervescence').skills?.['Spellweaving'], 93);
    assert.equal(kind('satyr').skills?.['Discordance'], 100);
    // Their eras.
    assert.deepEqual(
      [kind('mantraeffervescence').since, kind('usagralemballem').since],
      ['ml', 'sa'],
    );
    // An archer shoots from its bow's reach.
    for (const key of ['ratmanarcher', 'orcscout', 'jukalord'])
      assert.equal(kind(key).ranged?.range, 10, key);
    assert.equal(kind('meercaptain').ranged?.range, 8);
  });

  test('the definitions the world keeps carry them', async () => {
    const { s } = await world('ej', 'dragon', 'seaserpent', 'pixie', 'anlorzen', 'harrower');
    const made = s.world.content.creatures;
    assert.equal(made['dragon']?.carves?.scales?.amount, 7);
    assert.deepEqual([made['seaserpent']?.swims, made['seaserpent']?.waterOnly], [true, true]);
    assert.deepEqual([made['pixie']?.goesFor, made['pixie']?.notoriety], ['evil', 1]);
    assert.deepEqual([made['anlorzen']?.goesFor, made['anlorzen']?.notoriety], ['good', 6]);
    assert.equal(made['seaserpent']?.sounds, undefined);
  });

  test('a meer warrior answers harm from afar, and a captain mends its warriors and wards itself in a fight', async () => {
    const { s, being, mobileOf, spawn } = await world('ej', 'meerwarrior', 'meercaptain');
    const warrior = spawn('meerwarrior', 30);
    const archer = s.person(1, 'Archer', 40, 30);
    const full = archer.hits;
    being(mobileOf(warrior)).damage(10, being(archer));
    s.clock.advance(1100);
    assert.ok(full - archer.hits >= 30, `struck back for ${full - archer.hits}`);
    // From beside it, nothing is thrown.
    const near = s.person(2, 'Near', 31, 30);
    const before = near.hits;
    being(mobileOf(warrior)).damage(10, being(near));
    s.clock.advance(1100);
    assert.ok(before - near.hits < 30);

    const captain = spawn('meercaptain', 32, 32);
    assert.equal(mobileOf(captain).npc?.definition.ranged?.range, 8);
    const hurt = warrior.hits;
    assert.ok(hurt < warrior.hitsMax);
    s.clock.advance(20_000);
    assert.ok(warrior.hits > hurt, 'the captain mended it');
    assert.deepEqual(s.scripts.errors, []);

    const alone = await world('ej', 'meercaptain');
    const second = alone.spawn('meercaptain', 32, 32);
    const third = alone.s.person(3, 'Third', 33, 33);
    alone.s.scripts.engine.harmed(alone.being(third), second);
    second.attack(alone.being(third));
    alone.s.clock.advance(2000);
    assert.ok(second.wards.magicReflect >= 5, 'a ward against magic');
    assert.deepEqual(alone.s.scripts.errors, []);
  });

  test("a meer eternal leeches its foe's life, and a meer mage calls a plague of insects that a lit torch scatters", async () => {
    const first = await world('ej', 'meereternal');
    const eternal = first.spawn('meereternal', 30);
    const prey = first.s.person(1, 'Prey', 38, 30);
    eternal.attack(first.being(prey));
    // A focused leech: the dice held where it is not the leech of all about.
    withLuck(0.2, () => first.s.clock.advance(8000));
    assert.ok(prey.hits < prey.hitsMax || prey.hits === 0, 'leeched');
    assert.deepEqual(first.s.scripts.errors, []);

    const { s, being, spawn } = await world(
      'ej',
      'meermage',
      'enragedrabbit',
      'enragedhind',
      'enragedhart',
      'enragedblackbear',
      'enragedeagle',
    );
    const mage = spawn('meermage', 30, 40);
    const foe = s.person(1, 'Foe', 38, 40);
    mage.attack(being(foe));
    mage.data['nextCalling'] = 0;
    const keepAlive = (luck: number, until: () => boolean): void => {
      for (let step = 0; step < 30 && !until(); step++) {
        s.combat.setHits(foe, foe.hitsMax);
        if (!mage.fighting) mage.attack(being(foe));
        withLuck(luck, () => s.clock.advance(500));
      }
    };
    keepAlive(0.5, () => being(foe).data['meerInsects'] === true && foe.hits < foe.hitsMax);
    assert.equal(being(foe).data['meerInsects'], true, 'the swarm is on them');
    assert.ok(foe.hits < foe.hitsMax, 'stung');
    // A lit torch in hand ends it at the next sting.
    being(foe).dress(0x0a12, 2);
    keepAlive(0.5, () => being(foe).data['meerInsects'] === undefined);
    assert.equal(being(foe).data['meerInsects'], undefined, 'scattered');
    assert.equal(being(foe).dead, false);
    // One time in ten it calls the forest's creatures instead.
    mage.data['nextCalling'] = 0;
    const called = (): Creature[] =>
      s.scripts.engine.creatures().filter((one) => one.kind.startsWith('enraged'));
    keepAlive(0.05, () => called().length > 0);
    assert.ok(called().length > 0, 'the forest answers');
    assert.deepEqual(s.scripts.errors, []);
  });

  test('an orc brute calls orcish lords against whoever hurts it, and an orc scout hides when nothing is afoot', async () => {
    const { s, being, mobileOf, spawn } = await world(
      'ej',
      'orcbrute',
      'orcscout',
      'spawnedorcishlord',
    );
    const brute = spawn('orcbrute', 30);
    const foe = s.person(1, 'Foe', 33, 30);
    const lords = (): Creature[] =>
      s.scripts.engine.creatures().filter((one) => one.kind === 'spawnedorcishlord');
    withLuck(0.9, () => being(mobileOf(brute)).damage(5, being(foe)));
    assert.equal(lords().length, 0, 'four times in five none comes');
    withLuck(0.1, () => being(mobileOf(brute)).damage(5, being(foe)));
    assert.equal(lords().length, 1);
    const lord = lords()[0]!;
    assert.ok(Math.max(Math.abs(lord.x - foe.x), Math.abs(lord.y - foe.y)) <= 1, 'beside them');
    s.npcs.remove(mobileOf(brute));
    for (const one of lords()) s.npcs.remove(mobileOf(one));

    s.world.relocate(foe, { map: 0, x: 60, y: 60, z: 0 });
    const scout = spawn('orcscout', 60, 70);
    const watcher = s.person(2, 'Watcher', 64, 74);
    being(watcher).hide();
    assert.ok(watcher.hidden);
    // The dice low: it looks for the hidden and finds them, and hides itself.
    withLuck(0.001, () => s.clock.advance(3000));
    assert.ok(scout.hidden || !watcher.hidden, 'it hid, or found the watcher');
    assert.deepEqual(s.scripts.errors, []);
  });

  test("a dryad's beauty ends the fight of those about it, and a vorpal bunny digs its way home", async () => {
    const { s, being, mobileOf, spawn } = await world(
      'ej',
      'mldryad',
      'vorpalbunny',
      'mysterious rabbit hole',
    );
    const dryad = spawn('mldryad', 30);
    const man = s.person(1, 'Man', 33, 30);
    being(man).setWarMode(true);
    dryad.attack(being(man));
    withLuck(0.05, () => s.clock.advance(2000));
    assert.ok(s.clilocs(man).includes(1072065), 'they forget the battle');
    assert.equal(being(man).warMode, false);
    s.npcs.remove(mobileOf(dryad));

    const bunny = spawn('vorpalbunny', 50, 50);
    const serial = bunny.serial;
    s.clock.advance(181_000);
    const hole = s.world.items.inRange(0, 50, 50, 3).find((item) => item.itemId === 0x913);
    assert.ok(hole, 'a rabbit hole');
    assert.equal(hole.transient, true, 'never saved');
    assert.ok(mobileOf(bunny).frozen, 'it digs');
    s.clock.advance(6000);
    assert.equal(s.world.mobiles.get(serial), undefined, 'and is gone');
    s.clock.advance(35_000);
    assert.equal(s.world.items.get(hole.serial), undefined, 'the hole closes after forty seconds');
    assert.deepEqual(s.scripts.errors, []);
  });

  test('a copper elemental gives half a blow back, and a dull copper one bursts as it dies', async () => {
    const { s, being, mobileOf, spawn } = await world(
      'ej',
      'copperelemental',
      'dullcopperelemental',
    );
    const copper = spawn('copperelemental', 30);
    const striker = s.person(1, 'Striker', 31, 30);
    const full = striker.hits;
    being(mobileOf(copper)).damage(40, being(striker));
    copper.order('got melee attack', being(striker));
    assert.equal(full - striker.hits, 20);
    // Told of a blow with no harm noted, it gives nothing.
    copper.order('got melee attack', being(striker));
    assert.equal(full - striker.hits, 20);
    assert.ok(copper.abilities.some((ability) => ability.name === 'reflects spells'));
    s.npcs.remove(mobileOf(copper));

    s.combat.setHits(striker, striker.hitsMax);
    const dull = spawn('dullcopperelemental', 32, 30);
    s.combat.kill(mobileOf(dull), striker);
    s.clock.advance(600);
    const burnt = striker.hitsMax - striker.hits;
    assert.ok(burnt >= 1 && burnt <= 50, `burnt for ${burnt}`);
    assert.ok(s.world.items.inRange(0, 32, 30, 0).some((item) => item.itemId === CORPSE));
    assert.deepEqual(s.scripts.errors, []);
  });

  test('the juka: a mage gives a fighting lord its power for twenty seconds, and a warrior holds whom it strikes', async () => {
    const { s, being, mobileOf, spawn } = await world('ej', 'jukalord', 'jukamage', 'jukawarrior');
    const lord = spawn('jukalord', 30);
    const mage = spawn('jukamage', 32, 32);
    const foe = s.person(1, 'Foe', 36, 30);
    const most = lord.hitsMax;
    const strength = lord.rawStats.str;
    s.scripts.engine.harmed(being(foe), lord);
    lord.attack(being(foe));
    mage.data['nextEmpowering'] = 0;
    for (let step = 0; step < 12 && lord.data['jukaEmpowered'] !== true; step++) {
      s.combat.setHits(foe, foe.hitsMax);
      if (!lord.fighting) lord.attack(being(foe));
      s.clock.advance(500);
    }
    assert.equal(lord.data['jukaEmpowered'], true);
    assert.equal(lord.hitsMax, most + Math.floor(most * 0.75));
    assert.equal(lord.rawStats.str, strength + Math.floor(strength / 2));
    s.npcs.remove(mobileOf(mage));
    for (let step = 0; step < 42; step++) {
      s.combat.setHits(foe, foe.hitsMax);
      s.clock.advance(500);
    }
    assert.deepEqual(
      [lord.hitsMax, lord.rawStats.str, lord.data['jukaEmpowered']],
      [most, strength, undefined],
    );

    const warrior = kinds.find((one) => one.key === 'jukawarrior') as unknown as {
      script: { onHit?: (self: unknown, target: unknown, damage: number) => void };
    };
    const made = spawn('jukawarrior', 50, 50);
    // Out of its reach, so that no blow of its own holds them again.
    const struck = s.person(2, 'Struck', 50, 25);
    withLuck(0, () => warrior.script.onHit?.(made, being(struck), 5));
    assert.ok(s.clilocs(struck).includes(1004014), 'stunned');
    assert.equal(struck.frozen, true);
    s.clock.advance(4100);
    assert.equal(struck.frozen, false);
    assert.deepEqual(s.scripts.errors, []);
  });

  test('the soulbound mages are named as evil mage lords with their titles; a shadow fiend leaves no body; a servant of Semidar stands and cannot be hurt', async () => {
    const { s, mobileOf, spawn } = await world(
      'ej',
      'soulboundbattlemage',
      'soulboundspellslinger',
      'shadowfiend',
      'servantofsemidar',
    );
    const mage = spawn('soulboundbattlemage', 30);
    const slinger = spawn('soulboundspellslinger', 34);
    assert.deepEqual(
      [mage.title, slinger.title],
      ['the soulbound battle mage', 'the soulbound spellslinger'],
    );
    assert.notEqual(mage.name, 'an evil mage lord');
    const fiend = spawn('shadowfiend', 50, 50);
    s.combat.kill(mobileOf(fiend), s.person(1, 'Killer', 51, 50));
    assert.ok(!s.world.items.inRange(0, 50, 50, 1).some((item) => item.itemId === CORPSE));
    const servant = spawn('servantofsemidar', 70, 70);
    assert.deepEqual(
      [servant.invulnerable, servant.data['cantWalk'], servant.title, mobileOf(servant).notoriety],
      [true, true, 'enslaved', 7],
    );
    assert.deepEqual(s.scripts.errors, []);
  });

  test('tangling roots catch one who moves near and burn one beside them; a triton binds its wounds; a minion of Scelestus goes home', async () => {
    const { s, mobileOf, spawn } = await world(
      'ej',
      'tanglingroots',
      'triton',
      'minionofscelestus',
    );
    const root = spawn('tanglingroots', 30);
    const walker = s.person(1, 'Walker', 34, 30);
    // It walks to and fro beside the roots until they catch it.
    for (let step = 0; step < 20 && !walker.frozen; step++) {
      s.world.relocate(walker, { map: 0, x: root.x + 4 + (step % 2), y: root.y, z: 0 });
      withLuck(0.1, () => s.clock.advance(500));
    }
    assert.ok(s.clilocs(walker).includes(1111641), 'caught');
    assert.equal(walker.frozen, true);
    assert.deepEqual([walker.x, walker.y], [root.x, root.y], 'drawn onto its spot');
    s.combat.setHits(walker, walker.hitsMax);
    s.clock.advance(2000);
    assert.ok(s.clilocs(walker).includes(1111643), 'the acid burns');
    s.clock.advance(6000);
    assert.equal(walker.frozen, false);
    assert.ok(s.clilocs(walker).includes(1111642), 'untangled');
    s.npcs.remove(mobileOf(root));
    s.world.relocate(walker, { map: 0, x: 5, y: 60, z: 0 });

    const triton = spawn('triton', 50, 50);
    s.person(2, 'Near', 56, 50);
    s.combat.setHits(mobileOf(triton), 100);
    withLuck(0.01, () => s.clock.advance(8000));
    assert.ok(triton.hits > 100, `mended to ${triton.hits}`);
    s.npcs.remove(mobileOf(triton));

    const minion = spawn('minionofscelestus', 5, 5);
    s.world.relocate(mobileOf(minion), { map: 0, x: 58, y: 58, z: 0 });
    s.person(3, 'Witness', 60, 58);
    s.clock.advance(3000);
    assert.deepEqual([minion.x, minion.y], [5, 5], 'back home');
    assert.deepEqual(s.scripts.errors, []);
  });
});
