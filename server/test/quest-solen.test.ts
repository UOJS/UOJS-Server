import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Creature, Thing } from '../src/scripting/index.ts';
import { answerTarget } from '../src/world/interaction.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { drop, lift } from '../src/world/inventory.ts';
import { bestiary } from './support/game.ts';
import { QUEST_WINDOW, questHelpers } from './support/quests.ts';
import { scene, withLuck } from './support/scene.ts';
import { recordWindows } from './support/window-goldens.ts';

recordWindows('quest-solen');

/**
 * The Solen quests (game/features/solen-hives/index.ts): the Ambitious Solen Queen,
 * the Solen Matriarch and her colony's friendship, and the Naturalist's
 * study of the egg nests; with the bag of sending and powder of
 * translocation they give (game/items/translocation.ts), and what solens carry.
 */

const KINDS = [
  'redsolenqueen',
  'blacksolenqueen',
  'redsolenworker',
  'blacksolenworker',
  'redsolenwarrior',
  'blacksolenwarrior',
  'redsoleninfiltratorwarrior',
  'blacksoleninfiltratorwarrior',
  'redsoleninfiltratorqueen',
  'blacksoleninfiltratorqueen',
  'redambitioussolenqueen',
  'blackambitioussolenqueen',
  'redsolenmatriarch',
  'blacksolenmatriarch',
];
const TALK = 6146;
const HIVE = { x: 5790, y: 1985 };

// A nest's study is timed by the real clock (what an objective knows is kept, and must hold over a restart):
// here the real clock moves with the game's.
const realNow = Date.now;
let ahead = 0;
Date.now = () => realNow() + ahead;

async function hive() {
  const s = scene();
  const advance = s.clock.advance.bind(s.clock);
  s.clock.advance = (ms: number) => {
    ahead += ms;
    advance(ms);
  };
  s.world.maps.set(0, {
    id: 0,
    name: 'Felucca',
    fileIndex: 0,
    width: 7168,
    height: 4096,
    tiles: undefined,
  });
  s.world.maps.set(1, {
    id: 1,
    name: 'Trammel',
    fileIndex: 1,
    width: 7168,
    height: 4096,
    trammelRules: true,
    tiles: undefined,
  });
  for (const kind of await bestiary()) if (KINDS.includes(kind.key)) s.scripts.builtin(kind);
  s.world.setEra('aos', { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  s.clock.advance(100);
  const q = questHelpers(s);
  const spawn = (kind: string, map: number, x = HIVE.x + 1, y = HIVE.y): Mobile => {
    const made = s.scripts.engine.makeCreature(kind, { map, x, y, z: 0 }, 0);
    assert.ok(made, kind);
    return s.world.mobiles.get(made.serial)!;
  };
  const hero = s.person(1, 'Hero', 30, 30);
  const at = (m: Mobile, map: number, x: number, y: number): void =>
    s.world.relocate(m, { map, x, y, z: 0 });
  at(hero, 1, HIVE.x, HIVE.y);
  const give = (from: Mobile, item: ItemRecord | Thing, to: Mobile): void => {
    const amount = 'amount' in item ? item.amount : 1;
    lift(s.world, from, item.serial, amount);
    drop(s.world, from, item.serial, 0, 0, 0, to.serial);
  };
  const pile = (m: Mobile, kind: string, amount = 1): Thing => q.being(m).give(kind, amount)!;
  const packed = (m: Mobile, kind: string): Thing[] =>
    q
      .being(m)
      .pack!.contents()
      .filter((one) => one.kind === kind);
  const kill = (victim: Mobile, killer: Mobile): void => {
    s.combat.kill(victim, killer);
    s.clock.advance(100);
  };
  const solen = () =>
    s.world.services.get('solen') as unknown as {
      friendOf(who: Being): string | undefined;
      befriend(who: Being, colony: string | undefined): void;
    };
  const conversation = (m: Mobile): string => q.layout(m, QUEST_WINDOW.conversation);
  return { s, q, hero, spawn, at, give, pile, packed, kill, solen, conversation };
}

describe('the Ambitious Solen Queen', () => {
  test('offered by Talk; five queens of her own colony, then fifty zoogi fungus; her rewards end it', async () => {
    const { s, q, hero, spawn, give, pile, packed, kill, conversation } = await hive();
    const queen = spawn('redambitioussolenqueen', 1);
    assert.equal(s.scripts.being(queen).invulnerable, true, 'a quester cannot be hurt');
    q.choose(hero, queen, TALK);
    assert.match(q.layout(hero, QUEST_WINDOW.offer), /1054060/);
    q.accept(hero);
    assert.match(conversation(hero), /1054061/);
    q.read(hero);
    assert.deepEqual(
      q.state(hero)?.objectives.map((o) => o.key),
      ['kill queens'],
    );
    assert.match(q.layout(hero, QUEST_WINDOW.updated), /1049079/);
    q.press(hero, QUEST_WINDOW.updated);
    assert.match(q.layout(hero, QUEST_WINDOW.log), /1054062/, 'Kill 5 red solen queens.');
    assert.match(q.layout(hero, QUEST_WINDOW.log), /1054064/, 'Red Solen Queens killed:');

    // Back too soon.
    q.choose(hero, queen, TALK);
    assert.match(conversation(hero), /1054066/);
    // Only queens of her own colony count: not the other colony's, nor infiltrator queens.
    kill(spawn('blacksolenqueen', 1), hero);
    kill(spawn('redsoleninfiltratorqueen', 1), hero);
    assert.equal(q.state(hero)?.objectives[0]?.progress, 0);
    const quests = s.world.services.get('quests') as unknown as {
      ignoresYoung(who: Being, creature: Being): boolean;
    };
    const redQueen = spawn('redsolenqueen', 1);
    assert.equal(
      quests.ignoresYoung(q.being(hero), s.scripts.being(redQueen)),
      true,
      'a red queen may set upon them though they are young',
    );
    assert.equal(
      quests.ignoresYoung(q.being(hero), s.scripts.being(spawn('blacksolenqueen', 1))),
      false,
    );
    kill(redQueen, hero);
    for (let i = 0; i < 4; i++) kill(spawn('redsolenqueen', 1), hero);
    assert.equal(q.state(hero)?.objectives[0]?.done, true);
    assert.deepEqual(
      q.state(hero)?.objectives.map((o) => o.key),
      ['kill queens', 'return after kills'],
    );

    q.choose(hero, queen, TALK);
    assert.match(conversation(hero), /1054068/, 'now the zoogi fungus');
    q.read(hero);
    assert.equal(q.state(hero)?.objectives.at(-1)?.key, 'gather fungi');
    q.choose(hero, queen, TALK);
    assert.match(conversation(hero), /1054070/, 'Do you have the zoogi fungus?');

    // Fewer than fifty are handed back.
    const few = pile(hero, 'zoogi fungus', 30);
    give(hero, few, queen);
    assert.ok(s.clilocs(hero).includes(1054072), 'Our arrangement was for 50 of the zoogi fungus.');
    assert.equal(
      packed(hero, 'zoogi fungus').reduce((sum, one) => sum + one.amount, 0),
      30,
    );
    // Seventy: she takes fifty, and twenty come back.
    give(hero, pile(hero, 'zoogi fungus', 70), queen);
    assert.equal(
      packed(hero, 'zoogi fungus').reduce((sum, one) => sum + one.amount, 0),
      50,
      'the thirty, and twenty of the seventy',
    );
    assert.match(conversation(hero), /1054073/);
    const goldBefore = q.being(hero).gold;
    q.read(hero);
    assert.ok(s.clilocs(hero).includes(1054074), 'a bag of sending');
    assert.ok(s.clilocs(hero).includes(1054075), 'some powder of translocation');
    assert.ok(s.clilocs(hero).includes(1054076), 'some gold');
    assert.equal(packed(hero, 'bag of sending').length, 1);
    const powder = packed(hero, 'powder of translocation')[0]!;
    assert.ok(powder.amount >= 10 && powder.amount <= 12);
    const gold = q.being(hero).gold - goldBefore;
    assert.ok(gold >= 250 && gold <= 350, `${gold} gold`);
    assert.equal(q.state(hero), undefined, 'the quest is done');
    // And may be taken again at once.
    q.choose(hero, queen, TALK);
    assert.ok(q.has(hero, QUEST_WINDOW.offer));
  });

  test('with a full pack the rewards are owed until there is room', async () => {
    const { s, q, hero, spawn, give, pile, packed, kill, conversation } = await hive();
    const queen = spawn('blackambitioussolenqueen', 0);
    const { at } = {
      at: (m: Mobile) => s.world.relocate(m, { map: 0, x: HIVE.x, y: HIVE.y, z: 0 }),
    };
    at(hero);
    q.choose(hero, queen, TALK);
    q.accept(hero);
    q.read(hero);
    for (let i = 0; i < 5; i++) kill(spawn('blacksolenqueen', 0), hero);
    q.choose(hero, queen, TALK);
    q.read(hero);
    give(hero, pile(hero, 'zoogi fungus', 50), queen);
    // The pack is filled to the brim before the reward is read of.
    const filler: Thing[] = [];
    while (q.being(hero).pack!.fits(0x0e76, 1)) filler.push(q.being(hero).give(0x1bfb, 1)!);
    assert.ok(filler.length > 0);
    assert.match(conversation(hero), /1054073/);
    q.read(hero);
    assert.match(conversation(hero), /1054077/, 'overloaded with equipment');
    q.read(hero);
    assert.equal(q.state(hero)?.objectives.at(-1)?.key, 'get reward');
    assert.equal(packed(hero, 'bag of sending').length, 0);
    q.choose(hero, queen, TALK);
    assert.match(conversation(hero), /1054077/, 'still too full');
    assert.notEqual(q.state(hero), undefined);
    for (const one of filler.slice(0, 5)) one.remove();
    q.choose(hero, queen, TALK);
    assert.equal(packed(hero, 'bag of sending').length, 1);
    assert.match(conversation(hero), /1054078/, 'any remaining rewards I owe you');
    q.read(hero);
    assert.equal(q.state(hero), undefined);
  });

  test('a queen of the other colony, or one asked while on another quest, does not offer it; cancelled, it can be taken again', async () => {
    const { q, hero, spawn, conversation } = await hive();
    const red = spawn('redambitioussolenqueen', 1);
    const black = spawn('blackambitioussolenqueen', 1, HIVE.x - 1);
    q.choose(hero, red, TALK);
    q.accept(hero);
    q.read(hero);
    q.choose(hero, black, TALK);
    assert.match(conversation(hero), /1054059/, 'you seem to be busy with another task');
    assert.equal(q.state(hero)?.key, 'ambitious queen');
    assert.equal(q.state(hero)?.conversations.length, 1, 'not kept in the log');
    q.read(hero);
    q.choose(hero, hero, 6155);
    q.press(hero, QUEST_WINDOW.cancel, 1, [1]);
    assert.equal(q.state(hero), undefined);
    q.choose(hero, black, TALK);
    assert.ok(q.has(hero, QUEST_WINDOW.offer));
  });
});

describe('the Solen Matriarch', () => {
  test('a seed has her offer it; seven infiltrators, eight gallons of water, and they are a friend of her colony; she processes fungus and pays', async () => {
    const { s, q, hero, spawn, give, pile, packed, kill, solen, conversation } = await hive();
    const matriarch = spawn('redsolenmatriarch', 1);
    // She does not talk with strangers.
    assert.equal(
      q
        .quests()
        .menu(q.being(hero), s.scripts.being(matriarch))
        .some((one) => one.cliloc === TALK),
      false,
    );
    const seed = pile(hero, 'seed');
    give(hero, seed, matriarch);
    assert.equal(seed.exists, false, 'she eats the seed');
    assert.match(q.layout(hero, QUEST_WINDOW.offer), /1054082/, 'the offer to a stranger');
    q.accept(hero);
    assert.match(conversation(hero), /1054084/);
    q.read(hero);
    assert.equal(q.state(hero)?.objectives[0]?.key, 'kill infiltrators');
    // Now she will talk.
    q.choose(hero, matriarch, TALK);
    assert.match(conversation(hero), /1054089/);
    // Another seed, while on her quest: she thanks them for it.
    give(hero, pile(hero, 'seed'), matriarch);
    assert.ok(s.clilocs(hero).includes(1054080));
    // The other colony's infiltrators count; her own do not.
    kill(spawn('redsoleninfiltratorwarrior', 1), hero);
    assert.equal(q.state(hero)?.objectives[0]?.progress, 0);
    for (let i = 0; i < 4; i++) kill(spawn('blacksoleninfiltratorwarrior', 1), hero);
    for (let i = 0; i < 3; i++) kill(spawn('blacksoleninfiltratorqueen', 1), hero);
    assert.equal(q.state(hero)?.objectives[0]?.done, true);
    q.choose(hero, matriarch, TALK);
    assert.match(conversation(hero), /1054091/, 'now the water');
    q.read(hero);
    assert.equal(q.state(hero)?.objectives.at(-1)?.key, 'gather water');

    // Water poured into a vat of her lair, under Trammel; the Felucca vat does nothing for the red colony.
    const vat = s.world.items.create(0x1558, { kind: 'world', map: 1, x: 5806, y: 1919, z: 5 });
    const feluccaVat = s.world.items.create(0x1558, {
      kind: 'world',
      map: 0,
      x: 5806,
      y: 1919,
      z: 5,
    });
    const pour = (into: ItemRecord): Thing => {
      const pitcher = pile(hero, 'pitcher of water');
      s.scripts.use(hero, s.world.items.get(pitcher.serial)!);
      s.pick(hero, into);
      return pitcher;
    };
    const wasted = pour(feluccaVat);
    assert.equal(q.state(hero)?.objectives.at(-1)?.progress, 0);
    void wasted;
    const pitcher = pour(vat);
    assert.equal(q.state(hero)?.objectives.at(-1)?.progress, 5, 'a pitcher is a gallon');
    assert.equal(pitcher.name, 'a pitcher', 'emptied');
    q.choose(hero, matriarch, TALK);
    assert.match(conversation(hero), /1054094/, 'not yet 8 gallons');
    q.read(hero);
    for (let i = 0; i < 7; i++) pour(vat);
    assert.equal(q.state(hero)?.objectives.find((o) => o.key === 'gather water')?.progress, 40);
    assert.equal(q.state(hero)?.objectives.at(-1)?.key, 'return after water');
    q.press(hero, QUEST_WINDOW.updated);
    assert.match(q.layout(hero, QUEST_WINDOW.log), /1054095/);
    q.readLog(hero);

    q.choose(hero, matriarch, TALK);
    assert.match(conversation(hero), /1054096/, 'made a friend of the colony');
    assert.equal(solen().friendOf(q.being(hero)), 'red');
    q.read(hero);
    assert.equal(q.state(hero)?.objectives.at(-1)?.key, 'process fungi');
    q.choose(hero, matriarch, TALK);
    assert.match(conversation(hero), /1054099/);
    q.read(hero);

    // "Process zoogi fungus" from her menu: cancelled, then a pile of 250 in the pack.
    q.choose(hero, matriarch, 6184);
    answerTarget(hero, hero.targetRequest!.id, true, { serial: 0, x: 0, y: 0, z: 0 });
    assert.ok(s.clilocs(hero).includes(1042021), 'Cancelled.');
    const fungi = pile(hero, 'zoogi fungus', 250);
    const goldBefore = q.being(hero).gold;
    q.choose(hero, matriarch, 6184);
    s.pick(hero, s.world.items.get(fungi.serial)!);
    assert.equal(fungi.amount, 50, 'two hundred are taken');
    assert.equal(
      packed(hero, 'powder of translocation').reduce((sum, one) => sum + one.amount, 0),
      100,
    );
    assert.ok(s.clilocs(hero).includes(1054100), 'You receive some powder of translocation.');
    assert.ok(q.being(hero).gold - goldBefore >= 250);
    assert.equal(q.state(hero), undefined, 'done');

    // A friend now: she talks, and offers it again in other words; fungus handed to her is processed.
    assert.ok(
      q
        .quests()
        .menu(q.being(hero), s.scripts.being(matriarch))
        .some((one) => one.cliloc === TALK),
    );
    q.choose(hero, matriarch, TALK);
    assert.match(q.layout(hero, QUEST_WINDOW.offer), /1054083/, 'Hello again');
    q.decline(hero);
  });

  test('fungus handed to her is processed; with a full pack her gold waits until they come back', async () => {
    const { s, q, hero, spawn, give, pile, packed, solen, conversation } = await hive();
    const matriarch = spawn('blacksolenmatriarch', 0);
    s.world.relocate(hero, { map: 0, x: HIVE.x, y: HIVE.y, z: 0 });
    solen().befriend(q.being(hero), 'black');
    q.choose(hero, matriarch, TALK);
    q.accept(hero);
    q.read(hero);
    // Brought to where she processes fungus (her quest's own steps are tested above).
    const state = q.state(hero)!;
    q.being(hero).save('quest', {
      ...state,
      objectives: [
        { key: 'kill infiltrators', progress: 7, done: true, read: true, data: {} },
        { key: 'return after kills', progress: 1, done: true, read: true, data: {} },
        { key: 'gather water', progress: 40, done: true, read: true, data: {} },
        { key: 'return after water', progress: 0, done: false, read: true, data: {} },
      ],
    });
    q.choose(hero, matriarch, TALK);
    assert.match(conversation(hero), /1054097/, 'the words for a friend');
    q.read(hero);
    // A single fungus is not enough for a measure, and comes back.
    const one = pile(hero, 'zoogi fungus', 1);
    give(hero, one, matriarch);
    assert.equal(packed(hero, 'zoogi fungus').length, 1);
    const filler: Thing[] = [];
    const fungi = pile(hero, 'zoogi fungus', 9);
    while (q.being(hero).pack!.fits(0x0eed, 300)) filler.push(q.being(hero).give(0x1bfb, 1)!);
    give(hero, fungi, matriarch);
    assert.equal(fungi.exists, true, 'one of the nine is left');
    assert.equal(fungi.amount, 1);
    assert.match(conversation(hero), /1054102/, 'overloaded with equipment');
    q.read(hero);
    assert.equal(q.state(hero)?.objectives.at(-1)?.key, 'get reward');
    q.choose(hero, matriarch, TALK);
    assert.match(conversation(hero), /1054102/);
    for (const thing of filler.slice(0, 3)) thing.remove();
    q.choose(hero, matriarch, TALK);
    assert.ok(s.clilocs(hero).includes(1054076), 'You have been given some gold.');
    assert.match(conversation(hero), /1054101/);
    q.read(hero);
    assert.equal(q.state(hero), undefined);
  });

  test('busy with another quest, she says so in the words for a friend or a stranger', async () => {
    const { s, q, hero, spawn, give, pile, solen, conversation } = await hive();
    const matriarch = spawn('blacksolenmatriarch', 1);
    const queen = spawn('redambitioussolenqueen', 1, HIVE.x - 1);
    q.choose(hero, queen, TALK);
    q.accept(hero);
    q.read(hero);
    give(hero, pile(hero, 'seed'), matriarch);
    assert.match(conversation(hero), /1054079/, 'thank you for that seed, but you are busy');
    solen().befriend(q.being(hero), 'black');
    q.choose(hero, matriarch, TALK);
    assert.match(conversation(hero), /1054081/, 'good to see you again, but you are busy');
    void s;
  });
});

describe("the solens' friendship", () => {
  test('the colony leaves its friends and their pets alone, their pets leave it alone, and hurting one ends it', async () => {
    const { s, q, hero, spawn, kill, solen } = await hive();
    const me = q.being(hero);
    const worker = s.scripts.being(spawn('redsolenworker', 1)) as Creature;
    const black = s.scripts.being(spawn('blacksolenwarrior', 1, HIVE.x - 1)) as Creature;
    const engine = s.scripts.engine;
    assert.equal(engine.forbidden('harm', worker, me), undefined, 'a stranger is an intruder');
    solen().befriend(me, 'red');
    assert.notEqual(engine.forbidden('harm', worker, me), undefined, 'not its prey');
    for (const kind of [
      'redsolenqueen',
      'redsoleninfiltratorwarrior',
      'redsoleninfiltratorqueen',
      'redsolenwarrior',
    ]) {
      assert.notEqual(
        engine.forbidden('harm', s.scripts.being(spawn(kind, 1)), me),
        undefined,
        kind,
      );
    }
    assert.equal(
      engine.forbidden('harm', black, me),
      undefined,
      'the other colony is not a friend',
    );
    // A pet of theirs.
    const pet = s.scripts.being(spawn('blacksolenworker', 1, HIVE.x + 2)) as Creature;
    s.pets().adopt(pet, me);
    assert.notEqual(engine.forbidden('harm', worker, pet), undefined, "nor their pet's");
    assert.notEqual(
      engine.forbidden('harm', pet, worker),
      undefined,
      'and their pet will not go for it',
    );
    // Hurt by them, the solen revoke it.
    worker.damage(5, me);
    s.clock.advance(100);
    assert.ok(s.clilocs(hero).includes(1054103), 'The solen revoke their friendship.');
    assert.equal(solen().friendOf(me), undefined);
    assert.equal(engine.forbidden('harm', worker, me), undefined);
    void kill;
  });

  test('solens carry zoogi fungus, now and then a great deal of it', async () => {
    const { s, hero, spawn, kill } = await hive();
    const fungusOn = (victim: Mobile): number => {
      const corpse = s.world.items
        .inRange(1, victim.x, victim.y, 0)
        .find((item) => item.itemId === 0x2006)!;
      return s.world.items
        .childrenOf(corpse.serial)
        .filter((item) => item.itemId === 0x26b7)
        .reduce((sum, item) => sum + item.amount, 0);
    };
    const queen = spawn('redsolenqueen', 1, 5800, 1990);
    withLuck(0.5, () => kill(queen, hero));
    assert.equal(fungusOn(queen), 5);
    const lucky = spawn('blacksolenqueen', 1, 5810, 1990);
    withLuck(0.02, () => kill(lucky, hero));
    assert.equal(fungusOn(lucky), 25);
    const worker = spawn('redsolenworker', 1, 5820, 1990);
    withLuck(0.5, () => kill(worker, hero));
    assert.equal(fungusOn(worker), 1);
  });
});

describe('the study of the Solen Hive', () => {
  test("the Naturalist's four nests studied, thirty seconds each, and the secret one: a rare seed", async () => {
    const { s, q, hero, at, conversation } = await hive();
    at(hero, 0, 1414, 1594);
    s.world.content = {
      ...s.world.content,
      creatures: {
        ...s.world.content.creatures,
        naturalist: s.world.content.creatures['skeleton']!,
      },
    };
    const made = s.scripts.engine.makeCreature(
      'naturalist',
      { map: 0, x: 1415, y: 1594, z: 0 },
      0,
    )!;
    assert.match(made.name, / the Naturalist$/);
    const naturalist = s.world.mobiles.get(made.serial)!;
    q.choose(hero, naturalist, TALK);
    assert.match(q.layout(hero, QUEST_WINDOW.offer), /1054042/);
    q.accept(hero);
    assert.match(conversation(hero), /1054043/);
    q.read(hero);
    q.choose(hero, naturalist, TALK);
    assert.match(conversation(hero), /1054049/, 'not yet');
    q.read(hero);

    const wait = (seconds: number): void => {
      for (let t = 0; t < seconds * 2; t++) s.clock.advance(500);
    };
    // The first nest; abandoned at once.
    at(hero, 0, 5870, 1795);
    wait(1);
    assert.ok(s.clilocs(hero).includes(1054045), 'You begin studying the Solen Egg Nest');
    at(hero, 0, 5800, 1700);
    wait(1);
    assert.ok(s.clilocs(hero).includes(1054046), 'You abandon your study');
    // Studied through.
    at(hero, 1, 5870, 1795);
    wait(16);
    assert.ok(s.clilocs(hero).includes(1054058), 'You begin recording your completed notes');
    wait(16);
    assert.ok(
      s.clilocs(hero).includes(1054054),
      'You have completed your study of this Solen Egg Nest.',
    );
    assert.equal(q.state(hero)?.objectives[0]?.progress, 1);
    // The same nest again.
    at(hero, 1, 5800, 1700);
    wait(1);
    at(hero, 1, 5870, 1795);
    wait(1);
    assert.ok(
      s.clilocs(hero).includes(1054047),
      "You glance at the Egg Nest, realizing you've already studied this one.",
    );
    // The secret nest.
    at(hero, 1, 5660, 1860);
    wait(32);
    assert.ok(s.clilocs(hero).includes(1054056));
    assert.ok(s.clilocs(hero).includes(1054057));
    assert.equal(
      q.state(hero)?.objectives[0]?.progress,
      1,
      'the secret nest is not one of the four',
    );
    for (const [x, y] of [
      [5740, 1800],
      [5915, 1920],
      [5730, 1940],
    ] as const) {
      at(hero, 0, x, y);
      wait(32);
    }
    assert.equal(q.state(hero)?.objectives[0]?.done, true);
    assert.equal(q.state(hero)?.objectives.at(-1)?.key, 'return to naturalist');

    at(hero, 0, 1414, 1594);
    q.choose(hero, naturalist, TALK);
    const seed = q
      .being(hero)
      .pack!.contents()
      .find((one) => one.kind === 'seed');
    assert.ok(seed, 'a seed');
    assert.ok(
      ['fire red', 'white', 'black'].includes(String(seed.data['plantHue'])),
      'one of the rarest',
    );
    assert.match(conversation(hero), /1054051/, 'the secret nest');
    q.read(hero);
    assert.equal(q.state(hero), undefined);
  });

  test('without the secret nest the seed is a rare pink, magenta or aqua one; with a full pack it waits', async () => {
    const { s, q, hero, at, conversation } = await hive();
    at(hero, 0, 1414, 1594);
    const naturalist = s.world.mobiles.get(
      s.scripts.engine.makeCreature('naturalist', { map: 0, x: 1415, y: 1594, z: 0 }, 0)!.serial,
    )!;
    q.choose(hero, naturalist, TALK);
    q.accept(hero);
    q.read(hero);
    for (const [x, y] of [
      [5870, 1795],
      [5740, 1800],
      [5915, 1920],
      [5730, 1940],
    ] as const) {
      at(hero, 1, x, y);
      for (let t = 0; t < 64; t++) s.clock.advance(500);
    }
    assert.equal(q.state(hero)?.objectives.at(-1)?.key, 'return to naturalist');
    at(hero, 0, 1414, 1594);
    const filler: Thing[] = [];
    while (q.being(hero).pack!.fits(0x0dcf, 1)) filler.push(q.being(hero).give(0x1bfb, 1)!);
    q.choose(hero, naturalist, TALK);
    assert.match(conversation(hero), /1054053/, 'free up some room');
    assert.notEqual(q.state(hero), undefined);
    filler[0]!.remove();
    q.choose(hero, naturalist, TALK);
    const seed = q
      .being(hero)
      .pack!.contents()
      .find((one) => one.kind === 'seed')!;
    assert.ok(['pink', 'magenta', 'aqua'].includes(String(seed.data['plantHue'])));
    assert.equal(
      seed.hue,
      { pink: 0x48e, magenta: 0x486, aqua: 0x495 }[String(seed.data['plantHue']) as 'pink'],
    );
    assert.match(conversation(hero), /1054050/);
    q.read(hero);
    assert.equal(q.state(hero), undefined);
  });

  test('asked while on another quest, the Naturalist says so', async () => {
    const { s, q, hero, spawn, at, conversation } = await hive();
    q.choose(hero, spawn('redambitioussolenqueen', 1), TALK);
    q.accept(hero);
    s.world.content = {
      ...s.world.content,
      creatures: {
        ...s.world.content.creatures,
        naturalist: s.world.content.creatures['skeleton']!,
      },
    };
    const naturalist = s.world.mobiles.get(
      s.scripts.engine.makeCreature('naturalist', { map: 1, x: HIVE.x, y: HIVE.y + 1, z: 0 }, 0)!
        .serial,
    )!;
    at(hero, 1, HIVE.x, HIVE.y);
    q.choose(hero, naturalist, TALK);
    assert.match(conversation(hero), /1054052/);
  });
});

describe('the bag of sending and powder of translocation', () => {
  test('the bag sends a thing from the pack to the bank for a charge, but not a container; the powder recharges it', async () => {
    const { s, q, hero, pile } = await hive();
    const me = q.being(hero);
    const bag = pile(hero, 'bag of sending');
    assert.ok([0x8a5, 0x8ad, 0x89b].includes(bag.hue));
    const charges = Number(bag.data['charges']);
    assert.ok(charges >= 3 && charges <= 9);
    assert.deepEqual(bag.ownTooltip, [{ cliloc: 1060741, args: String(charges) }]);
    const dagger = me.give(0x0f52, 1)!;
    s.scripts.use(hero, s.world.items.get(bag.serial)!);
    s.pick(hero, s.world.items.get(dagger.serial)!);
    assert.ok(s.clilocs(hero).includes(1054150), 'The item was placed in your bank box.');
    assert.ok(dagger.isWithin(me.bankBox));
    assert.equal(bag.data['charges'], charges - 1);
    // Not a container.
    const pouch = me.give(0x0e75, 1)!;
    s.scripts.use(hero, s.world.items.get(bag.serial)!);
    s.pick(hero, s.world.items.get(pouch.serial)!);
    assert.ok(s.told(hero).includes('You cannot send a container through the bag of sending.'));
    // Recharged with powder: as many as it lacks, the rest of the powder left.
    const powder = pile(hero, 'powder of translocation', 40);
    s.scripts.use(hero, s.world.items.get(powder.serial)!);
    s.pick(hero, s.world.items.get(bag.serial)!);
    assert.equal(bag.data['charges'], 30);
    assert.equal(powder.amount, 40 - (30 - (charges - 1)));
    assert.ok(s.clilocs(hero).includes(1054139), 'glows with green energy');
    s.scripts.use(hero, s.world.items.get(powder.serial)!);
    s.pick(hero, s.world.items.get(bag.serial)!);
    assert.ok(s.clilocs(hero).includes(1054137), 'cannot absorb any more');
    // Out of charges.
    bag.set('charges', 0);
    s.scripts.use(hero, s.world.items.get(bag.serial)!);
    assert.ok(s.clilocs(hero).includes(1042544), 'This item is out of charges.');
  });
});
