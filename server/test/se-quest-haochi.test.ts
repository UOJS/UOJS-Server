import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Thing } from '../src/scripting/index.ts';
import type { DecorationList, SpawnPoint } from '../src/world/content.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { drop, lift } from '../src/world/inventory.ts';
import { QUEST_WINDOW, questHelpers } from './support/quests.ts';
import { bestiary } from './support/game.ts';
import { scene } from './support/scene.ts';
import { recordWindows } from './support/window-goldens.ts';

recordWindows('se-quest-haochi');

const FILE = "Malas/haochi's trials quest.cfg";
const LISTS: DecorationList[] = [
  {
    file: FILE,
    maps: [3],
    since: 'se',
    type: 'HonorCandle',
    graphic: 0x1433,
    spots: [[419, 731, 17]],
  },
  {
    file: FILE,
    maps: [3],
    since: 'se',
    type: 'HaochisTreasureChest',
    graphic: 0x2811,
    spots: [[424, 704, 8]],
  },
  {
    file: FILE,
    maps: [3],
    since: 'se',
    type: 'HaochisKatanaGenerator',
    graphic: 0x1b7b,
    spots: [[415, 703, 1]],
  },
];
const point = (kind: string, x: number, y: number): SpawnPoint =>
  ({
    id: `${kind}:${x}:${y}`,
    name: 'Haochi Quest',
    file: 'malas.xml',
    map: 3,
    x,
    y,
    z: -1,
    range: 0,
    max: 1,
    minDelay: 300,
    maxDelay: 600,
    entries: [{ kind, max: 1 }],
    since: 'se',
  }) as SpawnPoint;
const SPAWNS: SpawnPoint[] = [
  point('haochi', 377, 742),
  point('haochisguardsman', 367, 749),
  point('relnia', 379, 710),
  point('fiercedragon', 339, 741),
  point('deadlyimp', 342, 736),
];

interface Haochi {
  generate(): number;
  remove(): number;
  status(): { raised: boolean; people: number; things: number; spawners: number; on: number };
}

/** Malas open in Samurai Empire, the quest raised at the samurai's dojo, and a new samurai in the courtyard below. */
async function dojo(profession = 6) {
  const s = scene();
  s.world.maps.set(3, {
    id: 3,
    name: 'Malas',
    fileIndex: 3,
    width: 2560,
    height: 2048,
    trammelRules: true,
    tiles: undefined,
  });
  s.world.setEra('se', { by: 'a test', backup: null });
  s.world.content = {
    ...s.world.content,
    spawns: SPAWNS,
    decoration: { lists: LISTS, books: {}, classes: {} },
  };
  // The trials' cursed souls, deadly imp, injured wolves and diseased cats are the creatures of every era, of the bestiary.
  const everyEra = new Set(['cursedsoul', 'deadlyimp', 'injuredwolf', 'diseasedcat']);
  for (const kind of await bestiary()) if (everyEra.has(kind.key)) s.scripts.builtin(kind);
  await s.scripts.load(null);
  s.clock.advance(100);
  const service = s.world.services.get('haochi') as unknown as Haochi;
  const placed = service.generate();
  // The spawners fill at once.
  s.clock.advance(2000);
  const hero = s.person(1, 'Hero', 30, 30);
  const q = questHelpers(s);
  q.being(hero).save('profession', profession);
  const go = (m: Mobile, x: number, y: number, z = -1): void => {
    s.world.relocate(m, { map: 3, x, y, z });
    s.world.arrived?.(m);
  };
  go(hero, 368, 780);
  const npc = (kind: string): Mobile => {
    const found = [...s.world.mobiles.values()].find(
      (m) => m.npc && m.npc.kind.replaceAll(' ', '') === kind,
    );
    assert.ok(found, `${kind} stands`);
    return found;
  };
  const inPack = (m: Mobile, kind: string): Thing | undefined => {
    const look = (inside: Thing): Thing | undefined => {
      for (const thing of inside.contents()) {
        if (thing.kind === kind) return thing;
        const deeper = thing.contents().length > 0 ? look(thing) : undefined;
        if (deeper) return deeper;
      }
      return undefined;
    };
    return look(q.being(m).pack!);
  };
  const graphicInPack = (m: Mobile, graphic: number): Thing[] => {
    const all: Thing[] = [];
    const look = (inside: Thing): void => {
      for (const thing of inside.contents()) {
        if (thing.graphic === graphic) all.push(thing);
        look(thing);
      }
    };
    look(q.being(m).pack!);
    return all;
  };
  const last = (m: Mobile) => q.state(m)?.objectives.at(-1);
  /** Starts the quest at an objective, with what each before it kept. */
  const jump = (
    m: Mobile,
    objective: string,
    data: Record<string, Record<string, unknown>> = {},
  ) => {
    q.being(m).save('quest', {
      key: 'haochis trials',
      data: { sentRadar: true },
      objectives: [
        ...Object.entries(data)
          .filter(([key]) => key !== objective)
          .map(([key, kept]) => ({
            key,
            progress: 9,
            done: true,
            read: true,
            data: kept,
          })),
        { key: objective, progress: 0, done: false, read: true, data: data[objective] ?? {} },
      ],
      conversations: [],
    });
  };
  const kill = (kind: string, m: Mobile): void => {
    const one = s.npcs.spawn(kind, { map: 3, x: m.x + 1, y: m.y, z: -1 }, 0)!;
    assert.ok(one, kind);
    s.combat.kill(one, m);
    s.clock.advance(100);
  };
  const near = (m: Mobile, to: Mobile, dx = 1): void => go(m, to.x + dx, to.y);
  return { s, q, service, placed, hero, go, npc, inPack, graphicInPack, last, jump, kill, near };
}

describe("Haochi's Trials", () => {
  test('raised once: its things, spawners for its people and fighters; offered to a samurai entering the courtyard', async () => {
    const { s, q, service, placed, hero, go } = await dojo();
    assert.equal(placed, 3 + 5 + 5, 'three things, five people, five spawners of fighters');
    assert.equal(service.generate(), 0, 'nothing is raised twice');
    const status = service.status();
    assert.equal(status.raised, true);
    assert.equal(status.things, 3);
    assert.equal(status.people, 5);
    const generator = s.world.items
      .at(3, 415, 703)
      .find((item) => s.scripts.thing(item).kind === 'haochis katana generator');
    assert.ok(generator && s.scripts.thing(generator).hidden, 'the katana tile is unseen');
    const chest = s.world.items
      .at(3, 424, 704)
      .map((item) => s.scripts.thing(item))
      .find((thing) => thing.kind === 'haochis treasure chest')!;
    assert.equal(chest.contents().length, 75, 'full of treasure');

    // Not a samurai: nothing.
    const other = s.person(2, 'Other', 30, 30);
    q.being(other).save('profession', 7);
    go(other, 370, 774);
    assert.ok(!q.has(other, QUEST_WINDOW.offer));

    go(hero, 370, 774);
    assert.ok(q.has(hero, QUEST_WINDOW.offer), 'offered in the courtyard');
    assert.match(q.layout(hero, QUEST_WINDOW.offer), /1063023/);
    assert.match(q.layout(hero, QUEST_WINDOW.offer), /gumppic 379 60 5591/, 'the samurai picture');
    q.accept(hero);
    assert.match(q.layout(hero, QUEST_WINDOW.conversation), /1049092/);
    q.read(hero);
    assert.equal(q.state(hero)?.objectives.at(-1)?.key, 'find haochi');

    // Leaving the courtyard explains the radar map, once.
    go(hero, 370, 790);
    s.clock.advance(600);
    assert.match(q.layout(hero, QUEST_WINDOW.conversation), /1063033/);
    assert.equal(q.state(hero)?.data['sentRadar'], true);

    assert.ok(service.remove() >= 13);
    assert.equal(service.status().raised, false);
  });

  test('the gates stay shut until the trial is given; the shrine asks to cancel', async () => {
    const { s, q, hero, jump } = await dojo();
    const step = (x: number, y: number) =>
      s.world.forbidden?.('step', hero, { map: 3, x, y, z: -1 });
    assert.equal(step(365, 749), '#1063163', 'the first gate, off the quest');
    jump(hero, 'find haochi');
    assert.equal(step(365, 749), '#1063163', 'before the first trial');
    jump(hero, 'first trial intro', { 'find haochi': {} });
    assert.equal(step(365, 749), undefined, 'the first gate opens');
    assert.equal(step(365, 739), '#1063163', 'the second does not');
    assert.equal(step(390, 775), '#', 'the shrine, silently');
    assert.ok(q.has(hero, QUEST_WINDOW.cancel), 'and they are asked whether to cancel');
  });

  test('the first three trials: kills, courage and the wounded wolf, each rewarded by Haochi', async () => {
    const { s, q, hero, go, npc, inPack, graphicInPack, last, jump, kill, near } = await dojo();
    jump(hero, 'find haochi');
    const haochi = npc('haochi');
    near(hero, haochi, 3);
    near(hero, haochi, 1);
    assert.match(
      q.layout(hero, QUEST_WINDOW.conversation),
      /1063029/,
      'Greetings. I am Daimyo Haochi',
    );
    q.read(hero);
    assert.equal(last(hero)?.key, 'first trial intro');
    go(hero, 335, 769);
    assert.match(q.layout(hero, QUEST_WINDOW.conversation), /1063031/, 'two troubled groups');
    q.read(hero);
    assert.equal(last(hero)?.key, 'first trial kill');
    kill('cursedsoul', hero);
    assert.match(q.layout(hero, QUEST_WINDOW.conversation), /1063040/, 'a word on karma');
    kill('youngronin', hero);
    kill('cursedsoul', hero);
    kill('cursedsoul', hero);
    assert.ok(s.clilocs(hero).includes(1063038));
    assert.ok(s.clilocs(hero).includes(1063039));
    assert.equal(last(hero)?.key, 'first trial return');
    assert.equal(last(hero)?.data['cursedSoul'], true);

    near(hero, haochi, 3);
    near(hero, haochi, 1);
    assert.equal(graphicInPack(hero, 0x27c6).length, 1, 'a leather do');
    assert.match(q.layout(hero, QUEST_WINDOW.conversation), /1063045/, 'the cursed souls');
    q.read(hero);
    go(hero, 340, 745);
    assert.match(q.layout(hero, QUEST_WINDOW.conversation), /1063057/, 'a test of courage');
    q.read(hero);
    assert.equal(last(hero)?.key, 'second trial attack');
    const dragon = npc('fiercedragon');
    q.being(hero).engine.reportHarm(q.being(hero), q.being(dragon));
    assert.equal(last(hero)?.key, 'second trial return');
    assert.equal(last(hero)?.data['dragon'], true);
    near(hero, haochi, 3);
    near(hero, haochi, 1);
    assert.equal(graphicInPack(hero, 0x2786).length, 1, 'leather suneate for facing the dragon');
    assert.match(q.layout(hero, QUEST_WINDOW.conversation), /1063060/);
    q.read(hero);
    go(hero, 340, 712);
    q.read(hero);
    assert.equal(last(hero)?.key, 'third trial kill');
    kill('youngronin', hero);
    assert.equal(last(hero)?.key, 'third trial kill', 'only the wolf will do');
    kill('injuredwolf', hero);
    assert.equal(last(hero)?.key, 'third trial return');
    near(hero, haochi, 3);
    near(hero, haochi, 1);
    assert.equal(graphicInPack(hero, 0x277e).length, 1, 'leather hiro sode');
    assert.match(q.layout(hero, QUEST_WINDOW.conversation), /1063065/);
    assert.equal(inPack(hero, 'haochis katana'), undefined);
  });

  test('the fourth and fifth: gold for Relnia, the katana from the treasure room, a treasure taken and known', async () => {
    const { s, q, hero, go, npc, inPack, graphicInPack, last, jump, near } = await dojo();
    jump(hero, 'fourth trial cats', { 'fourth trial intro': {} });
    const relnia = npc('relnia');
    near(hero, relnia);
    const gold = s.give(hero, 0x0eed, 50);
    lift(s.world, hero, gold.serial, 50);
    drop(s.world, hero, gold.serial, 0, 0, 0, relnia.serial);
    assert.ok(s.clilocs(hero).includes(1063241), 'I thank thee');
    assert.equal(q.being(hero).gold, 49, 'she takes one coin');
    assert.equal(last(hero)?.key, 'fourth trial return');
    assert.equal(last(hero)?.data['killedCat'], false);
    const haochi = npc('haochi');
    near(hero, haochi, 3);
    near(hero, haochi, 1);
    assert.equal(graphicInPack(hero, 0x27a1).length, 1, 'a jin-baori in a bag');
    assert.match(q.layout(hero, QUEST_WINDOW.conversation), /1063070/);
    q.read(hero);
    assert.equal(last(hero)?.key, 'fifth trial intro');

    // A treasure taken: once, and then the guard is watching.
    const chest = s.world.items
      .at(3, 424, 704)
      .map((item) => s.scripts.thing(item))
      .find((thing) => thing.kind === 'haochis treasure chest')!;
    go(hero, 423, 704);
    const [first, second] = chest.contents();
    assert.equal(lift(s.world, hero, first!.serial, 1), undefined, 'one may be taken');
    // As the client's lift is told to the scripts (network/handlers/items.ts).
    s.world.itemHandled?.(
      hero,
      s.world.items.get(first!.serial)!,
      'lift',
      s.world.items.get(chest.serial)!,
    );
    drop(s.world, hero, first!.serial, 0, 0, 0, q.being(hero).pack!.serial);
    assert.notEqual(lift(s.world, hero, second!.serial, 1), undefined, 'not a second');
    s.clock.advance(121_000);
    assert.equal(chest.contents().length, 75, 'full again two minutes later');

    go(hero, 415, 703);
    assert.ok(inPack(hero, 'haochis katana'), 'the tile hands over the katana');
    assert.match(q.layout(hero, QUEST_WINDOW.conversation), /1063248/);
    q.read(hero);
    assert.equal(last(hero)?.key, 'fifth trial return');
    // Lost, Haochi says so, and the tile gives another.
    inPack(hero, 'haochis katana')!.remove();
    near(hero, haochi, 3);
    near(hero, haochi, 1);
    assert.match(q.layout(hero, QUEST_WINDOW.conversation), /1063074/);
    go(hero, 416, 703);
    go(hero, 415, 703);
    assert.ok(inPack(hero, 'haochis katana'));
    near(hero, haochi, 3);
    near(hero, haochi, 1);
    assert.equal(inPack(hero, 'haochis katana'), undefined, 'taken back');
    assert.match(q.layout(hero, QUEST_WINDOW.conversation), /1063077/, 'he knows of the theft');
  });

  test('the last two: a candle lit in honour, three young ninja; a magic daisho and do, and the quest is done', async () => {
    const { s, q, hero, go, npc, graphicInPack, last, jump, kill, near } = await dojo();
    jump(hero, 'sixth trial intro');
    const candle = s.world.items
      .at(3, 419, 731)
      .find((item) => s.scripts.thing(item).kind === 'honor candle')!;
    go(hero, 419, 732);
    s.scripts.use(hero, candle);
    assert.equal(candle.itemId, 0x1430, 'lit');
    assert.ok(s.clilocs(hero).includes(1063251), 'You light a candle in honor.');
    assert.equal(last(hero)?.key, 'sixth trial return');
    s.clock.advance(21_000);
    assert.equal(candle.itemId, 0x1433, 'out again after twenty seconds');
    // One left burning as the shard stopped (lit, its time long past) is lit afresh, not lit for ever.
    const kept = s.scripts.thing(candle);
    s.scripts.engine.setGraphic(kept, 0x1430);
    kept.set('litUntil', Date.now() - 60_000);
    s.scripts.use(hero, candle);
    assert.ok(Number(kept.data['litUntil']) > Date.now(), 'lit again');
    s.clock.advance(21_000);
    assert.equal(candle.itemId, 0x1433, 'and out after its twenty seconds');
    const haochi = npc('haochi');
    near(hero, haochi, 3);
    near(hero, haochi, 1);
    assert.match(q.layout(hero, QUEST_WINDOW.conversation), /1063079/);
    q.read(hero);
    assert.equal(last(hero)?.key, 'seventh trial intro');
    for (let i = 0; i < 3; i++) kill('youngninja', hero);
    assert.equal(last(hero)?.key, 'seventh trial return');
    near(hero, haochi, 3);
    near(hero, haochi, 1);
    const [daisho] = graphicInPack(hero, 0x27a9);
    const [doArmour] = graphicInPack(hero, 0x27c6);
    assert.ok(
      daisho &&
        // Whatever it was given: properties, skill bonuses, resistances, a slayer, or harm of another kind.
        Object.keys(daisho.data['properties'] ?? {}).length +
          Object.keys(daisho.data['skillBonuses'] ?? {}).length +
          Object.keys(daisho.data['resists'] ?? {}).length +
          Object.keys(daisho.data['damageKinds'] ?? {}).length +
          (daisho.data['slayer'] ? 1 : 0) >=
          1,
      'a magic daisho',
    );
    assert.ok(doArmour, 'a leather do');
    assert.match(q.layout(hero, QUEST_WINDOW.conversation), /1063125/);
    q.read(hero);
    assert.equal(q.state(hero), undefined, 'done');
    assert.equal(
      (q.being(hero).saved['questsDone'] as Record<string, number>)['haochis trials'] !== undefined,
      true,
      'never offered again',
    );
  });

  test('a young ghost in the dojo stays where it fell, not carried to a healer', async () => {
    const { s, q, hero, go } = await dojo();
    q.being(hero).save('young', true);
    go(hero, 340, 712);
    const soul = s.npcs.spawn('cursedsoul', { map: 3, x: 341, y: 712, z: -1 }, 0)!;
    s.combat.kill(hero, soul);
    s.clock.advance(100);
    assert.deepEqual([hero.map, hero.x, hero.y], [3, 340, 712]);
  });

  test("the trials' gates keep out pets and the summoned, however far their master has come; the wild come and go", async () => {
    const { s, q, hero, go, jump } = await dojo();
    jump(hero, 'second trial intro', { 'first trial intro': {} });
    // Its master may go through the first gate: their pet may not.
    go(hero, 365, 750);
    const pet = s.npcs.spawn('horse', { map: 3, x: 365, y: 753, z: -1 }, 0)!;
    const pets = s.world.services.get('pets') as unknown as {
      adopt(pet: unknown, master: unknown): void;
    };
    pets.adopt(q.being(pet), q.being(hero));
    const gate = { map: 3, x: 365, y: 752, z: -1 };
    assert.equal(s.world.forbidden?.('creatureStep', pet, gate), 'It may not go that way.');
    assert.equal(q.being(pet).step(0), false, 'held at the gate');
    assert.deepEqual([pet.x, pet.y], [365, 753]);
    // Outside the gates, and along the cancelling ground, it walks as it will.
    assert.equal(
      s.world.forbidden?.('creatureStep', pet, { map: 3, x: 365, y: 760, z: -1 }),
      undefined,
    );
    assert.equal(
      s.world.forbidden?.('creatureStep', pet, { map: 3, x: 390, y: 775, z: -1 }),
      undefined,
    );
    // A wild one goes in.
    const wild = s.npcs.spawn('horse', { map: 3, x: 366, y: 753, z: -1 }, 0)!;
    assert.equal(
      s.world.forbidden?.('creatureStep', wild, { map: 3, x: 366, y: 752, z: -1 }),
      undefined,
    );
    assert.equal(q.being(wild).step(0), true);
    // One already within a gate (put there) may move about inside it.
    s.world.relocate(pet, { map: 3, x: 365, y: 750, z: -1 });
    assert.equal(
      s.world.forbidden?.('creatureStep', pet, { map: 3, x: 365, y: 749, z: -1 }),
      undefined,
    );
  });
});
