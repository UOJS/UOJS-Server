import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { PacketReader } from '@uojs/protocol';
import { magicHandlers } from '../src/network/handlers/magic.ts';
import type { Connection } from '../src/network/connection.ts';
import type { Thing } from '../src/scripting/index.ts';
import type { Mobile } from '../src/world/mobile.ts';
import {
  ML_CHAINS,
  ML_QUESTERS,
  ML_QUESTS,
  type MlQuests,
} from '../scripts/game/quests/_ml-quests.ts';
import { ML_BUTTON, ML_WINDOW, mlWorld } from './support/ml-quests.ts';

/**
 * Mondain's Legacy's quests as the game has them (game/quests/<place>.ts, generated
 * from the game's quest data, and game/quests/ml-by-hand.ts), its givers in the world, heritage
 * (game/features/heritage/index.ts) and the reward bags (game/quests/reward-bags.ts).
 */

type World = Awaited<ReturnType<typeof mlWorld>>;

/** One of the game's givers, by its kind, where asked. */
function giverOf(w: World, kind: string, x: number, y: number): Mobile {
  const made = w.s.scripts.engine.makeCreature(kind, { map: 0, x, y, z: 0 }, 0);
  assert.ok(made, `no giver "${kind}"`);
  return w.s.world.mobiles.get(made.serial)!;
}

const quests = (w: World): MlQuests => w.s.world.services.get('ml-quests') as unknown as MlQuests;

/** Offers a quest from a giver, and accepts it. */
function accept(w: World, hero: Mobile, key: string, giver: Mobile): void {
  assert.ok(quests(w).offer(w.being(hero), key, w.being(giver)), `"${key}" is offered`);
  w.press(hero, ML_BUTTON.acceptQuest);
  assert.ok(w.keys(hero).includes(key), `"${key}" is held`);
}

/** Does what a quest asks but for its deliveries and escorts: kills counted, and what is to be had brought and marked. */
function fulfil(w: World, hero: Mobile, key: string): void {
  const def = ML_QUESTS.get(key)!;
  const who = w.being(hero);
  def.objectives.forEach((o, i) => {
    if (o.kind === 'obtain') {
      const what = typeof o.items === 'object' ? o.items[0]! : o.items;
      const graphic = typeof what === 'number' ? what : w.s.scripts.engine.named(what)!.graphic;
      const piles = w.s.scripts.engine.stacks(graphic);
      for (let left = o.amount; left > 0; left -= piles ? left : 1) {
        const thing = who.pack!.add(what, piles ? left : 1, { apart: true });
        assert.ok(thing, `${String(what)} made`);
        assert.ok(quests(w).toggle(who, thing), `${String(what)} is wanted`);
      }
    } else if (o.kind === 'slay' || o.kind === 'simple')
      quests(w).progress(who, key, i, o.kind === 'slay' ? o.amount : (o.amount ?? 1));
  });
}

/** Takes the rewards of a quest done from the window its giver shows: its words of it being done first, where it has them. */
function rewards(w: World, hero: Mobile): void {
  if (/ 1 0 8 }/.test(w.layout(hero))) w.press(hero, ML_BUTTON.complete);
  if (/ 1 0 5 }/.test(w.layout(hero))) w.press(hero, ML_BUTTON.acceptReward);
}

/** Talks to the giver of a quest done, and takes its rewards. */
function collect(w: World, hero: Mobile, giver: Mobile): void {
  w.talk(hero, giver);
  if (w.has(hero, ML_WINDOW.quest)) rewards(w, hero);
}

const packed = (w: World, hero: Mobile): Thing[] => w.being(hero).pack?.contents() ?? [];

describe("Mondain's Legacy's quests: the game's own", () => {
  test('every place is read without a mistake, with its quests, chains and givers', async () => {
    const w = await mlWorld();
    assert.deepEqual(w.s.scripts.errors, []);
    assert.ok(ML_QUESTS.size > 200, `${ML_QUESTS.size} quests`);
    for (const key of ['circle of life', 'vile poison', 'unnatural creations', 'kodars rescue'])
      assert.ok(ML_QUESTS.has(key), key);
    assert.deepEqual(ML_CHAINS.get('blighted grove')?.slice(0, 2), [
      'vile poison',
      'rock and hard place',
    ]);
    assert.ok(ML_QUESTERS.has('aniel') && ML_QUESTERS.has('jamal'));
    assert.equal(ML_QUESTERS.get('kodar')?.escort, true);
  });

  test('a slaying quest: Aniel’s bog things, counted, and a large treasure bag of four magic things', async () => {
    const w = await mlWorld();
    const hero = w.s.person(1, 'Hero', 120, 120);
    const aniel = giverOf(w, 'aniel', 121, 120);
    accept(w, hero, 'circle of life', aniel);
    for (let i = 0; i < 8; i++) w.kill(w.creature('bogthing', 122, 122), hero);
    assert.equal(w.held(hero)[0]?.objectives[0]?.progress, 8);
    collect(w, hero, aniel);
    assert.deepEqual(w.keys(hero), []);
    const bag = packed(w, hero).find((one) => one.kind === 'large treasure bag');
    assert.ok(bag, 'the large treasure bag');
    assert.equal(bag.contents().length, 4);
    // Magic: a property, a skill raised, a resistance, a slayer or harm of another kind; or, one time in twenty, a talisman.
    for (const thing of bag.contents())
      assert.ok(
        ['properties', 'skillBonuses', 'resists', 'slayer', 'damageKinds', 'talisman'].some(
          (key) => thing.data[key] !== undefined,
        ),
        'magic',
      );
  });

  test('an obtaining quest: ten foot stools marked as quest items, taken, and a craftsman’s satchel given', async () => {
    const w = await mlWorld();
    const hero = w.s.person(1, 'Hero', 120, 120);
    const aniel = giverOf(w, 'aniel', 121, 120);
    accept(w, hero, 'arch support', aniel);
    fulfil(w, hero, 'arch support');
    assert.equal(w.held(hero)[0]?.objectives[0]?.progress, 10);
    collect(w, hero, aniel);
    assert.equal(packed(w, hero).filter((one) => one.graphic === 0x0b5e).length, 0, 'taken');
    assert.ok(packed(w, hero).some((one) => one.kind === 'carpenters craftsman satchel'));
  });

  test('a delivering quest: the gift for Arielle made in the pack and taken to her; the chain’s next quest offered at once', async () => {
    const w = await mlWorld();
    const hero = w.s.person(1, 'Hero', 120, 120);
    const arielle = giverOf(w, 'arielle', 125, 125);
    w.start(hero, 'token of friendship');
    const gift = packed(w, hero).find((one) => one.kind === 'gift for arielle');
    assert.ok(gift?.questItem, 'the gift, a quest item');
    w.talk(hero, arielle);
    assert.ok(w.s.clilocs(hero).includes(1046258), 'Your quest is complete.');
    w.press(hero, ML_BUTTON.complete);
    w.press(hero, ML_BUTTON.acceptReward);
    assert.ok(!packed(w, hero).some((one) => one.kind === 'gift for arielle'), 'delivered');
    assert.match(w.layout(hero), /1074298/, 'Alliance, offered at once');
  });

  test('an escort: Kodar led to the Palace of Paroxysmus’s way out, and paid with a bag', async () => {
    const w = await mlWorld();
    w.s.world.content = {
      ...w.s.world.content,
      regions: [
        ...w.s.world.content.regions,
        {
          name: 'Paroxysmus Exit',
          map: 0,
          kind: 'dungeon',
          guarded: false,
          rects: [[300, 100, 20, 20]],
        },
      ],
    };
    const hero = w.s.person(1, 'Hero', 120, 120);
    const kodar = giverOf(w, 'kodar', 121, 120);
    accept(w, hero, 'kodars rescue', kodar);
    assert.equal(w.escorted(kodar).masterSerial, hero.serial, 'he follows');
    w.being(hero).moveTo({ x: 305, y: 105 });
    w.escorted(kodar).moveTo({ x: 306, y: 105 });
    w.s.clock.advance(1100);
    assert.ok(w.s.clilocs(hero).includes(1046258), 'Your quest is complete.');
    rewards(w, hero);
    assert.ok(packed(w, hero).some((one) => one.kind === 'large treasure bag'));
    assert.ok(w.being(hero).saved['mlQuestsDone'], 'done once, and remembered');
  });

  test('a chain end to end: Aeluva’s five lessons teach Spellweaving, with its book and two scrolls', async () => {
    const w = await mlWorld();
    const hero = w.s.person(1, 'Hero', 120, 120);
    const aeluva = giverOf(w, 'aeluva', 121, 120);
    w.talk(hero, aeluva);
    w.press(hero, ML_BUTTON.acceptQuest);
    const chain = ML_CHAINS.get('spellweaving of heartwood')!;
    assert.equal(chain.length, 5);
    for (const [i, key] of chain.entries()) {
      assert.deepEqual(w.keys(hero), [key]);
      fulfil(w, hero, key);
      collect(w, hero, aeluva);
      if (i < chain.length - 1) w.press(hero, ML_BUTTON.acceptQuest);
    }
    assert.deepEqual(w.keys(hero), []);
    assert.equal(w.being(hero).saved['spellweaving'], true, 'the art is learnt');
    assert.ok(packed(w, hero).some((one) => one.kind === 'spellweaving book'));
    assert.ok(
      packed(w, hero).some((one) => one.graphic === 0x2d51),
      'Arcane Circle',
    );
    assert.ok(
      packed(w, hero).some((one) => one.graphic === 0x2d52),
      'Gift of Renewal',
    );
    assert.deepEqual(
      Object.keys(w.being(hero).saved['mlQuestsDone'] ?? {}),
      [],
      'nothing to wait out',
    );
  });

  test('the Black Order’s men alone count for Acob', async () => {
    const w = await mlWorld();
    w.s.world.content = {
      ...w.s.world.content,
      regions: [
        ...w.s.world.content.regions,
        {
          name: 'TheCitadel',
          map: 0,
          kind: 'dungeon',
          guarded: false,
          rects: [[100, 300, 50, 50]],
        },
      ],
    };
    const hero = w.s.person(1, 'Hero', 120, 320);
    w.start(hero, 'ex assassins');
    const man = w.creature('serpentsfangassassin', 121, 321);
    const woman = w.creature('serpentsfangassassin', 121, 322);
    woman.female = true;
    w.kill(woman, hero);
    assert.equal(w.held(hero)[0]?.objectives[0]?.progress, 0, 'a woman does not count');
    w.kill(man, hero);
    assert.equal(w.held(hero)[0]?.objectives[0]?.progress, 1);
  });
});

describe("Mondain's Legacy's givers in the world", () => {
  const point = {
    id: 'aniel-point',
    name: 'Aniel',
    map: 0,
    x: 160,
    y: 160,
    z: 0,
    range: 2,
    max: 1,
    minDelay: 60,
    maxDelay: 60,
    entries: [{ kind: 'aniel', max: 1 }],
  };
  const raise = async (era: 'ml' | 'se') => {
    const w = await mlWorld(era);
    w.s.world.content = { ...w.s.world.content, spawns: [point] };
    const spawns = w.s.world.services.get('world-spawns') as unknown as {
      generate(): { points: number; skipped: number; unknown: string[] };
    };
    const made = spawns.generate();
    w.s.clock.advance(6000);
    return { w, made };
  };

  test('a giver is where the world’s spawns put it, in Mondain’s Legacy, dressed as its look says', async () => {
    const { w, made } = await raise('ml');
    // Aniel's, the town escorts' thirteen beside the townsfolk escorts on Felucca (game/quests/town-escorts.ts),
    // and Felucca's twenty-one fields of crops (game/world/region-spawns.ts), and Kane and
    // Sanctuary's four battered buckets (game/quests/ml-by-hand.ts).
    assert.equal(made.points, 1 + 13 + 21 + 5);
    const aniel = w.s.scripts.engine.creatures().find((one) => one.kind === 'aniel');
    assert.ok(aniel, 'Aniel stands there');
    assert.equal(aniel.name, 'Aniel the aborist');
    assert.equal(aniel.body, 605, 'an elf');
    assert.ok(
      aniel.worn().some(({ layer }) => layer === 3),
      'his elven boots',
    );
  });

  test('and is not, before it', async () => {
    const { w, made } = await raise('se');
    assert.deepEqual(made.unknown, ['aniel']);
    assert.equal(w.s.scripts.engine.creatures().filter((one) => one.kind === 'aniel').length, 0);
  });
});

describe('heritage', () => {
  /** A human with nothing on but a pack, before Darius. */
  const setup = async () => {
    const w = await mlWorld();
    const hero = w.s.person(1, 'Hero', 120, 120);
    const darius = giverOf(w, 'darius', 121, 120);
    w.s.packets(hero, 0xbf).length = 0;
    return { w, hero, darius };
  };
  const LESSONS = [
    'the joys of life',
    'defending the herd',
    'caretaker of the land',
    'seasons',
    'the balance of nature',
    'wisdom of the sphynx',
  ];
  const remember = (w: World, hero: Mobile, keys: readonly string[]): void =>
    w
      .being(hero)
      .save(
        'mlQuestsDone',
        Object.fromEntries(keys.map((key) => [key, { until: 0, forever: true }])),
      );
  const said = (w: World, hero: Mobile): number[] => w.s.clilocs(hero);

  test('to one who has done none of the lessons, why one comes and where to go; to one who has done some, what is left', async () => {
    const { w, hero, darius } = await setup();
    w.talk(hero, darius);
    // Seven opening lines, ten seconds apart: he is done talking before he is spoken to again.
    w.s.clock.advance(71_000);
    for (const line of [1073998, 1073999, 1074000, 1074001, 1074398, 1074399, 1074400])
      assert.ok(said(w, hero).includes(line), String(line));
    remember(w, hero, LESSONS.slice(0, 4));
    w.talk(hero, darius);
    w.s.clock.advance(7000);
    assert.ok(said(w, hero).includes(1074002), 'more yet to learn');
    assert.ok(said(w, hero).includes(1074003), 'You yet must perform these services:');
    assert.ok(said(w, hero).includes(1072786) && said(w, hero).includes(1072784), 'the two left');
    assert.ok(!said(w, hero).includes(1074004), 'no story yet');
  });

  test('an elf is ignored by Darius', async () => {
    const { w, hero, darius } = await setup();
    w.being(hero).setRace('elf');
    w.talk(hero, darius);
    assert.ok(said(w, hero).includes(1074017), "He's too busy right now, so he ignores you.");
  });

  test('all done: the story, the window, the conditions, the race window both ways, the race changed and the lessons forgotten', async () => {
    const { w, hero, darius } = await setup();
    remember(w, hero, LESSONS);
    const shirt = w.s.give(hero, 0x1517);
    w.s.world.items.move(shirt, { kind: 'equipped', parent: hero.serial, layer: 5 });
    w.talk(hero, darius);
    w.s.clock.advance(41_000);
    assert.ok(said(w, hero).includes(1074007), 'the story told');
    // The window: Okay is its first button. Wearing a shirt, they may not go on.
    w.press(hero, 1, 0x5000 + 0x6d60);
    assert.ok(said(w, hero).includes(1073650), 'To proceed you must be unburdened by equipment...');
    w.s.world.items.delete(shirt);
    w.talk(hero, darius);
    w.s.clock.advance(41_000);
    w.press(hero, 1, 0x5000 + 0x6d60);
    const window = w.s.packets(hero, 0xbf).find((p) => p.readUInt16BE(3) === 0x2a);
    assert.ok(window, 'the race window');
    assert.deepEqual([...window.subarray(5)], [0, 2], 'for a man, an elf');
    // The client answers: a skin of the elves', elven hair, and a beard an elf may not have.
    const answer = Buffer.alloc(15);
    answer.writeUInt8(0xbf, 0);
    answer.writeUInt16BE(15, 1);
    answer.writeUInt16BE(0x2a, 3);
    [0x24d, 0x2fc1, 0x34, 0x203e, 0x44e].forEach((n, i) => answer.writeUInt16BE(n, 5 + i * 2));
    const handle = magicHandlers.find(([id]) => id === 0xbf)![1].handle;
    void handle(
      { mobile: hero, ctx: { world: w.s.world } } as unknown as Connection,
      new PacketReader(answer, 3),
    );
    assert.equal(hero.race, 'elf');
    assert.equal(hero.body, 605);
    assert.equal(hero.record.body, 605, 'kept');
    assert.equal(hero.hue, 0x24d | 0x8000);
    const worn = w.being(hero).worn();
    assert.equal(worn.find(({ layer }) => layer === 11)?.thing.graphic, 0x2fc1, 'elven hair');
    assert.equal(
      worn.find(({ layer }) => layer === 16),
      undefined,
      'no beard on an elf',
    );
    assert.ok(
      said(w, hero).includes(1073653),
      'You are now fully initiated into the Elven culture.',
    );
    for (const key of LESSONS) assert.equal(quests(w).done(w.being(hero), key), false, key);
    assert.ok(w.s.events.some((e) => e.type === 'heritage.changed'));
  });

  test('one going about under Incognito may not proceed', async () => {
    const { w, hero, darius } = await setup();
    remember(w, hero, LESSONS);
    (
      w.s.world.services.get('disguises') as unknown as {
        incognito(who: unknown, seconds: number): void;
      }
    ).incognito(w.being(hero), 600);
    w.talk(hero, darius);
    w.s.clock.advance(41_000);
    w.press(hero, 1, 0x5000 + 0x6d60);
    assert.ok(
      said(w, hero).includes(1073648),
      'You may only proceed while in your original state...',
    );
    assert.equal(
      w.s.packets(hero, 0xbf).find((p) => p.readUInt16BE(3) === 0x2a),
      undefined,
      'no race window',
    );
  });

  test('a race window not answered within a minute is closed: an answer after it changes nothing', async () => {
    const { w, hero, darius } = await setup();
    remember(w, hero, LESSONS);
    w.talk(hero, darius);
    w.s.clock.advance(41_000);
    w.press(hero, 1, 0x5000 + 0x6d60);
    w.s.clock.advance(66_000);
    const answer = Buffer.alloc(15);
    answer.writeUInt8(0xbf, 0);
    answer.writeUInt16BE(15, 1);
    answer.writeUInt16BE(0x2a, 3);
    [0x24d, 0x2fc1, 0x34, 0, 0].forEach((n, i) => answer.writeUInt16BE(n, 5 + i * 2));
    const handle = magicHandlers.find(([id]) => id === 0xbf)![1].handle;
    void handle(
      { mobile: hero, ctx: { world: w.s.world } } as unknown as Connection,
      new PacketReader(answer, 3),
    );
    assert.equal(hero.race, 'human');
    assert.equal(hero.body, 400);
    for (const key of LESSONS) assert.equal(quests(w).done(w.being(hero), key), true, key);
  });

  test('the race window closed is tried again later', async () => {
    const { w, hero } = await setup();
    const closed = Buffer.from([0xbf, 0, 5, 0, 0x2a]);
    const handle = magicHandlers.find(([id]) => id === 0xbf)![1].handle;
    void handle(
      { mobile: hero, ctx: { world: w.s.world } } as unknown as Connection,
      new PacketReader(closed, 3),
    );
    assert.ok(said(w, hero).includes(1073645), 'You may try this again later...');
    assert.equal(hero.race, 'human');
  });
});

describe('reward bags', () => {
  test('each bag holds as many magic things as it should, and a satchel its trade’s', async () => {
    const w = await mlWorld();
    const hero = w.s.person(1, 'Hero', 120, 120);
    const who = w.being(hero);
    for (const [kind, count] of [
      ['small trinket bag', 1],
      ['trinket bag', 2],
      ['treasure bag', 3],
      ['large treasure bag', 4],
      ['reward box', 6],
    ] as const) {
      const bag = who.pack!.add(kind, 1)!;
      // A reward box holds a talisman besides, one time in four.
      const extra = kind === 'reward box' && bag.contents().some((one) => one.data['talisman']);
      assert.equal(bag.contents().length, count + (extra ? 1 : 0), kind);
      assert.notEqual(bag.kind, undefined);
    }
    const satchel = who.pack!.add('smiths craftsman satchel', 1)!;
    assert.ok(satchel.contents().length >= 1 && satchel.contents().length <= 2);
  });
});
