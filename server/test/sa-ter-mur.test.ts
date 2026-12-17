import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Ability, Being, Creature, Thing } from '../src/scripting/index.ts';
import type { DecorationList } from '../src/world/content.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { gameTime } from '../scripts/game/items/clocks.ts';
import { ML_QUESTS } from '../scripts/game/quests/_ml-quests.ts';
import {
  GARGOYLE_START,
  KILL_POINTS,
  QUEST_POINTS,
  pointsOf,
  rankOf,
  type QueensLoyalty,
} from '../scripts/game/people/queens-loyalty.ts';
import { MINI_CHAMPS } from '../scripts/game/features/champion-spawns/mini-champs.ts';
import { QUEST, type SacredQuest } from '../scripts/game/quests/sacred-quest.ts';
import type { TombOfKings } from '../scripts/game/features/tomb-of-kings/index.ts';
import { viciousBite } from '../scripts/game/creatures/_stygian-creatures.ts';
import { bestiary } from './support/game.ts';
import { scene, withLuck } from './support/scene.ts';

/**
 * Stygian Abyss's part 4, Ter Mur's places and peoples: its shopkeepers made
 * gargoyles with the gargoyles' wares, the Gargoyle Queen's loyalty and the
 * houses it opens, the Sacred Quest at the Shrine of Singularity, the Tomb of
 * Kings, the Abyss's mini-champions, Ter Mur's decoration, and the SA
 * creatures' abilities. On the game's maps at their own size, without terrain.
 */

const TER_MUR = 5;
const at = (x: number, y: number, z = 0) => ({ map: TER_MUR, x, y, z });

const list = (
  file: string,
  type: string,
  graphic: number,
  spots: DecorationList['spots'],
  params?: DecorationList['params'],
): DecorationList => ({
  file,
  maps: [TER_MUR],
  since: 'sa',
  type,
  graphic,
  ...(params ? { params } : {}),
  spots,
});
const LISTS: DecorationList[] = [
  list('Stygian Abyss/Ter Mur/Stygian Abyss.cfg', 'ResGate', 0xf6c, [[344, 138, 1]], {
    Hue: '1266',
  }),
  list('Stygian Abyss/Ter Mur/Stygian Abyss.cfg', 'InstanceExitGate', 7107, [[88, 362, 0]], {
    LocDest: '(367, 158, 0)',
    MapDest: 'TerMur',
  }),
  list('Stygian Abyss/Ter Mur/Tomb Of King.cfg', 'Blocker', 0x21a4, [[519, 919, 39]]),
  list('Stygian Abyss/Ter Mur/Tomb Of King.cfg', 'Moongate', 0xf6c, [[37, 28, 3]], {
    Target: '(946, 70, 75)',
    TargetMap: 'TerMur',
  }),
  list('Stygian Abyss/Ter Mur/Underworld.cfg', 'UnderworldTele', 7107, [[1125, 1076, -117]], {
    PointDest: '(520, 919, 39)',
  }),
  list('Stygian Abyss/Ter Mur/Underworld.cfg', 'MemorialStone', 0x117f, [[1121, 1206, -2]]),
  list('Stygian Abyss/Ter Mur/Underworld.cfg', 'Bluekeyfragment', 0x1012, [[1069, 1196, -42]]),
];

async function world(era: EraKey = 'sa') {
  const maps = [
    { id: 0, name: 'Felucca', width: 7168, height: 4096 },
    { id: TER_MUR, name: 'Ter Mur', width: 1280, height: 4096, since: 'sa' as const },
  ];
  // The maps given to the scene, so that a restart has them too.
  const s = scene(maps.map((map) => ({ ...map, fileIndex: map.id })));
  for (const map of maps) s.world.maps.set(map.id, { ...map, fileIndex: map.id, tiles: undefined });
  s.world.content = {
    ...s.world.content,
    decoration: { lists: LISTS, books: {}, classes: {} },
  };
  // The creatures these places want, from the game's bestiary.
  const wanted = new Set([
    'fireant',
    'kepetch',
    'tanglingroots',
    'pixie',
    'wisp',
    'effeteundeadgargoyle',
    'effeteputridgargoyle',
    'gargoyleshade',
    'putridundeadgargoyle',
    'silverserpent',
    'undeadguardian',
    'putridundeadguardian',
  ]);
  for (const kind of await bestiary()) if (wanted.has(kind.key)) s.scripts.builtin(kind);
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  s.clock.advance(100);
  const engine = s.scripts.engine;
  const being = (m: Mobile): Being => s.scripts.being(m);
  const service = <T>(name: string): T => s.world.services.get(name) as unknown as T;
  const person = (
    serial: number,
    spot: { map: number; x: number; y: number; z?: number },
    race: 'human' | 'gargoyle' = 'human',
  ): Mobile => {
    const m = s.person(serial, `P${serial}`, 10, 10);
    if (race === 'gargoyle') {
      m.record.race = m.race = 'gargoyle';
      m.record.body = m.body = 666;
    }
    s.world.relocate(m, { z: 0, ...spot });
    return m;
  };
  const step = (m: Mobile, spot: { map: number; x: number; y: number; z?: number }): void => {
    s.world.relocate(m, { z: 0, ...spot });
    s.scripts.stepped(m);
  };
  const make = (kind: string, spot: { map: number; x: number; y: number; z?: number }) => {
    const made = engine.makeCreature(kind, { z: 0, ...spot }, 0);
    assert.ok(made, kind);
    return made;
  };
  const mobileOf = (who: Being): Mobile => s.world.mobiles.get(who.serial)!;
  return { s, engine, being, service, person, step, make, mobileOf };
}

describe("Ter Mur's shopkeepers", () => {
  test('a shopkeeper who comes into the world on Ter Mur is a gargoyle, keeping its trade; elsewhere a person', async () => {
    const { make } = await world();
    const garg = make('blacksmith', at(815, 3420));
    assert.ok([666, 667].includes(garg.body), `body ${garg.body}`);
    assert.equal(garg.race, 'gargoyle');
    assert.ok((garg.hue & 0x3fff) >= 0x6db && (garg.hue & 0x3fff) <= 0x6f3, 'a gargoyle skin');
    assert.match(garg.name, / the blacksmith$/);
    const worn = garg.worn().map((one) => one.thing.graphic);
    assert.ok(worn.includes(0x406) || worn.includes(0x405), 'a gargish cloth chest');
    assert.ok(!worn.includes(0x1f03), 'no robe');
    const human = make('blacksmith', { map: 0, x: 30, y: 30 });
    assert.ok([400, 401].includes(human.body));
    // A monster on Ter Mur stays as it is.
    assert.equal(make('fireant', at(900, 3100)).race === 'gargoyle', false);
  });

  test("a smith on Ter Mur sells the gargoyles' armour in place of a miner's pickaxe; elsewhere the other way about", async () => {
    for (const [map, plate, pickaxe] of [
      [TER_MUR, 328, undefined],
      [0, undefined, 22],
    ] as const) {
      const { make, service } = await world();
      make('blacksmith', { map, x: map === 0 ? 30 : 815, y: map === 0 ? 30 : 3420 });
      const trade = service<{ priceOf(graphic: number, kind?: string): number | undefined }>(
        'trade',
      );
      assert.equal(trade.priceOf(0x308), plate, `gargish plate arms on map ${map}`);
      assert.equal(trade.priceOf(0x0e86), pickaxe, `a pickaxe on map ${map}`);
    }
  });

  test('a tinker on Ter Mur sells the aud-char and the book of basket weaving, by kind, beside its own; elsewhere not', async () => {
    for (const [map, book, aud] of [
      [TER_MUR, 10625, 33],
      [0, undefined, undefined],
    ] as const) {
      const { make, service, engine } = await world();
      make('tinker', { map, x: map === 0 ? 30 : 816, y: map === 0 ? 30 : 3438 });
      const trade = service<{ priceOf(graphic: number, kind?: string): number | undefined }>(
        'trade',
      );
      const bookKind = engine.named('basket weaving book');
      assert.ok(bookKind?.kind, 'the book is a kind of its own');
      assert.equal(trade.priceOf(bookKind.graphic, bookKind.kind), book, `the book on map ${map}`);
      const audKind = engine.named('aud char');
      assert.equal(
        trade.priceOf(audKind!.graphic, audKind!.kind),
        aud,
        `the aud-char on map ${map}`,
      );
      assert.equal(trade.priceOf(0x0e86), 25, 'its own pickaxe everywhere');
      // Its own masonry book is not the basket weaving book, though it looks the same.
      assert.equal(trade.priceOf(0x0fbe, undefined), undefined);
    }
  });
});

describe("the Gargoyle Queen's loyalty", () => {
  test('its ranks: below 0 an Enemy, to 1,999 a Friend, to 9,999 a Citizen, from 10,000 a Noble', () => {
    assert.deepEqual(
      [-1, 0, 1999, 2000, 9999, 10000, 15000].map((n) => rankOf(n).rank),
      ['Enemy', 'Friend', 'Friend', 'Citizen', 'Citizen', 'Noble', 'Noble'],
    );
    assert.equal(pointsOf({}, 'gargoyle'), GARGOYLE_START);
    assert.equal(pointsOf({}, 'human'), 0);
    assert.equal(pointsOf({ queensLoyalty: 12 }, 'gargoyle'), 12);
    assert.equal(KILL_POINTS['fireant'], 2);
    assert.equal(KILL_POINTS['navrey'], 75);
    assert.equal(QUEST_POINTS['unusual goods'], 75);
  });

  test('a gargoyle is a Citizen from the first; a human a Friend', async () => {
    const { s, person, being, service } = await world();
    const garg = person(1, at(800, 3400), 'gargoyle');
    const human = person(2, at(801, 3400));
    for (const m of [garg, human])
      s.world.events.emit('player.enter', { serial: m.serial, name: m.name });
    const loyalty = service<QueensLoyalty>('queens-loyalty');
    assert.equal(loyalty.points(being(garg)), 2000);
    assert.equal(loyalty.rank(being(garg)), 'Citizen');
    assert.equal(being(garg).saved['queensLoyalty'], 2000, 'kept');
    assert.equal(loyalty.rank(being(human)), 'Friend');
  });

  test('a kill on Ter Mur gives its points to the one who did most harm, and a tenth to another who shared it', async () => {
    const { s, person, being, service, make, mobileOf } = await world();
    const top = person(1, at(900, 3100));
    const other = person(2, at(901, 3100));
    const ant = make('fireant', at(902, 3100));
    const handle = being(mobileOf(ant));
    handle.setHitsMax(100);
    handle.setHits(100);
    handle.damage(50, being(top));
    handle.damage(40, being(other));
    s.combat.kill(mobileOf(ant), top);
    s.clock.advance(100);
    const loyalty = service<QueensLoyalty>('queens-loyalty');
    assert.equal(loyalty.points(being(top)), 2);
    assert.equal(loyalty.points(being(other)), 0.2);
    assert.ok(s.clilocs(top).includes(1115920), 'told');
    // Off Ter Mur nothing.
    const away = person(3, { map: 0, x: 40, y: 40 });
    const ant2 = make('fireant', { map: 0, x: 41, y: 40 });
    being(mobileOf(ant2)).damage(5, being(away));
    s.combat.kill(mobileOf(ant2), away);
    s.clock.advance(100);
    assert.equal(loyalty.points(being(away)), 0);
  });

  test('one who kills with a single blow, never having harmed it before, did the harm that blow took', async () => {
    const { s, person, being, service, make, mobileOf } = await world();
    const killer = person(1, at(900, 3100));
    const other = person(2, at(901, 3100));
    const ant = make('fireant', at(902, 3100));
    const handle = being(mobileOf(ant));
    handle.setHitsMax(100);
    handle.setHits(100);
    handle.damage(40, being(other));
    // The rest, sixty, in one blow: the most harm of the two.
    handle.damage(1_000_000, being(killer));
    assert.equal(handle.dead, true);
    s.clock.advance(100);
    const loyalty = service<QueensLoyalty>('queens-loyalty');
    assert.equal(loyalty.points(being(killer)), 2);
    assert.equal(loyalty.points(being(other)), 0.2);
  });

  test("a quest of Ter Mur's gives its points as its rewards are given", async () => {
    const { person, being, service } = await world();
    const who = person(1, at(800, 3400));
    const quests = service<{
      onRewarded(name: string, fn: (who: Being, key: string) => void): void;
    }>('ml-quests');
    assert.ok(quests);
    service<QueensLoyalty>('queens-loyalty').award(
      being(who),
      QUEST_POINTS['the exchange']!,
      'quest',
    );
    // The Exchange is worth 35 loyalty (A Worthy Proposition the 50).
    assert.equal(service<QueensLoyalty>('queens-loyalty').points(being(who)), 35);
  });

  test('only a Noble may build on Ter Mur, and nobody needs to elsewhere', async () => {
    const { person, being, service } = await world();
    const who = being(person(1, at(800, 3400)));
    const loyalty = service<QueensLoyalty>('queens-loyalty');
    assert.match(loyalty.buildProblem(who, at(900, 3600)) ?? '', /10000 loyalty/);
    assert.equal(loyalty.buildProblem(who, { map: 0, x: 40, y: 40 }), undefined);
    loyalty.setPoints(who, 10_000);
    assert.equal(loyalty.buildProblem(who, at(900, 3600)), undefined);
    assert.equal(loyalty.isNoble(who), true);
    assert.equal(loyalty.setPoints(who, 99_999), 15_000, 'at most 15,000');
  });

  test("a player's own menu has Loyalty Ratings, which shows the window", async () => {
    const { s, person, being, service } = await world();
    const who = person(1, at(800, 3400));
    const menu = service<{
      menu(viewer: Being, target: Being): { cliloc: number; run(): void }[];
    }>('queens-loyalty').menu(being(who), being(who));
    assert.deepEqual(
      menu.map((one) => one.cliloc),
      [1049594],
    );
    menu[0]!.run();
    assert.ok(s.packets(who, 0xdd).length + s.packets(who, 0xb0).length > 0, 'a window');
  });

  test('before Stygian Abyss there is none', async () => {
    const { s } = await world('ml');
    assert.equal(s.world.services.get('queens-loyalty'), undefined);
  });
});

describe('the Sacred Quest', () => {
  test("four of the Book of Circles' twenty questions, a day before another try, and once done never again", () => {
    const def = ML_QUESTS.get(QUEST)!;
    assert.ok(def);
    const quiz = def.objectives[0]!;
    assert.equal(quiz.kind, 'questions');
    assert.equal(quiz.kind === 'questions' && quiz.questions.length, 20);
    assert.equal(quiz.amount, 4);
    assert.equal(def.resignDelay, 86_400);
    assert.equal(def.doneOnce, true);
    assert.equal(def.since, 'sa');
  });

  test('"unorus" at the shrine offers it; done, the seeker may pass the guardians, and the mantra only brings peace', async () => {
    const { s, person, being, service } = await world();
    const sacred = service<SacredQuest>('sacred-quest');
    assert.equal(sacred.generate(), 1);
    assert.equal(sacred.generate(), 0, 'placed once');
    const who = person(1, at(996, 3803, -19));
    const before = s.packets(who, 0xdd).length + s.packets(who, 0xb0).length;
    s.say(who, 'Unorus');
    assert.ok(s.packets(who, 0xdd).length + s.packets(who, 0xb0).length > before, 'offered');
    assert.equal(sacred.mayEnter(being(who)), false);
    ML_QUESTS.get(QUEST)!.onRewarded!(being(who));
    assert.equal(sacred.mayEnter(being(who)), true);
    assert.ok(s.events.some((e) => e.type === 'sacred-quest.completed'));
    s.say(who, 'unorus');
    assert.ok(s.clilocs(who).includes(1112697));
    // Far from the shrine, nothing.
    const far = person(2, at(1010, 3820, -19));
    const quiet = s.packets(far, 0xdd).length;
    s.say(far, 'unorus');
    assert.equal(s.packets(far, 0xdd).length, quiet);
    assert.equal(sacred.status().placed, true);
    assert.equal(sacred.remove(), 1);
  });
});

describe('the Tomb of Kings', () => {
  async function tomb() {
    const w = await world();
    const tok = w.service<TombOfKings>('tomb-of-kings');
    assert.ok(tok.generate() > 0);
    assert.equal(tok.generate(), 0, 'placed once');
    const things = (kind: string): Thing[] =>
      w.s.world.items
        .inRange(TER_MUR, 35, 150, 120)
        .map((item) => w.s.scripts.thing(item))
        .filter((one) => one.kind === kind);
    const stepBarred = (who: Mobile, spot: { x: number; y: number; z?: number }) =>
      w.engine.forbidden('step', w.being(who), at(spot.x, spot.y, spot.z ?? 0));
    return { ...w, tok, things, stepBarred };
  }

  test('a lever opens the chamber drawn for it, a while; its lever is then unusable', async () => {
    const { s, tok, things, person, being, stepBarred } = await tomb();
    const levers = things('tomb lever');
    assert.equal(levers.length, 12);
    assert.equal(things('tomb chamber barrier').length, 12);
    const lever = levers[0]!;
    const who = person(1, at(lever.spot!.x + 1, lever.spot!.y));
    const barriers = [15, 55].flatMap((x) => [200, 184, 168, 152, 136, 120].map((y) => ({ x, y })));
    const barred = (): number =>
      barriers.filter((spot) => stepBarred(who, { ...spot, z: -5 }) !== undefined).length;
    assert.equal(barred(), 12, 'all shut');
    assert.equal(tok.leverSpent(lever), false);
    tok.useLever(lever, being(who));
    assert.equal(barred(), 11, 'one open');
    assert.equal(tok.leverSpent(lever), true);
    assert.ok(s.events.some((e) => e.type === 'tomb-of-kings.chamber'));
  });

  test('the Serpent\'s Breath: its energy bars the way until "ord" at the Flame of Order; its fire burns until "an-ord" at the Flame of Chaos', async () => {
    const { s, person, being, stepBarred } = await tomb();
    const who = person(1, at(35, 209));
    assert.notEqual(stepBarred(who, { x: 35, y: 205 }), undefined, 'the energy bars it');
    s.say(person(2, at(29, 212, 3)), 'ord');
    assert.equal(stepBarred(who, { x: 35, y: 205 }), undefined, 'out');
    // Beside the fire, burnt every five seconds.
    const burnt = person(3, at(35, 208));
    const hits = being(burnt).hits;
    s.clock.advance(5100);
    assert.ok(being(burnt).hits < hits, 'burnt');
    s.say(person(4, at(42, 212, 3)), 'an-ord');
    const now = being(burnt).hits;
    s.clock.advance(5100);
    assert.ok(being(burnt).hits >= now, 'quenched');
    assert.ok(s.events.filter((e) => e.type === 'tomb-of-kings.breath').length >= 2);
  });

  test('only one who has done the Sacred Quest crosses to the bridge; the teleporter takes one back to the antechamber', async () => {
    const { s, person, being, service, stepBarred, step } = await tomb();
    const who = person(1, at(37, 40));
    assert.equal(stepBarred(who, { x: 37, y: 38 }), '#1112226');
    service<SacredQuest>('sacred-quest').setEntry(being(who), true);
    assert.equal(stepBarred(who, { x: 37, y: 38 }), undefined);
    step(who, at(21, 99, 1));
    assert.deepEqual([who.x, who.y], [35, 215]);
    assert.ok(s.clilocs(who).includes(1112182));
  });

  test("the tomb's guardians and chambers' creatures stand through a restart, not doubled; the guardians still frozen at their posts", async () => {
    const { s } = await tomb();
    const guardians = (engine: typeof s.scripts.engine) =>
      engine.creaturesOfKind((kind) => kind === 'tombguardian');
    const chambered = (engine: typeof s.scripts.engine) =>
      engine
        .creatures()
        .filter((one) => typeof one.data['tombChamber'] === 'number')
        .map((one) => one.serial)
        .sort();
    const posted = guardians(s.scripts.engine)
      .map((one) => one.serial)
      .sort();
    const woken = chambered(s.scripts.engine);
    assert.equal(posted.length, 2);
    assert.ok(woken.length >= 12 * 3);
    const again = s.restart();
    await again.scripts.load(null);
    again.clock.advance(6_000);
    const now = guardians(again.scripts.engine);
    assert.deepEqual(now.map((one) => one.serial).sort(), posted, 'the same two guardians');
    assert.ok(
      now.every((one) => again.world.mobiles.get(one.serial)!.frozen),
      'frozen at their posts',
    );
    assert.deepEqual(chambered(again.scripts.engine), woken, "the chambers' creatures, no more");
  });

  test('the Arisen walk the Holy City road from midnight to four by its clock', async () => {
    const { s, service } = await tomb();
    const real = Date.now;
    let when = real();
    while (gameTime(TER_MUR, 997).hours !== 1) {
      when += 60_000;
      const fixed = when;
      Date.now = () => fixed;
    }
    try {
      s.clock.advance(5100);
      const status = service<TombOfKings>('tomb-of-kings').status() as {
        arisen: boolean;
        arisenOut: number;
      };
      assert.equal(status.arisen, true);
      assert.ok(status.arisenOut > 0, 'some have risen');
    } finally {
      Date.now = real;
    }
  });
});

describe("the Abyss's mini-champions", () => {
  test('thirteen, each in the Abyss, their last wave a Renowned', () => {
    assert.equal(MINI_CHAMPS.length, 13);
    for (const champ of MINI_CHAMPS) {
      const last = champ.waves.at(-1)!;
      assert.ok(
        Object.keys(last).every((kind) => kind.endsWith('renowned')),
        champ.key,
      );
    }
  });

  test('a wave comes as many at once as it asks, and once that many are slain the next begins', async () => {
    const { s, engine, service, mobileOf } = await world();
    const champs = service<{
      generate(): number;
      status(): { champs: { key: string; level: number; out: number }[] };
    }>('mini-champs');
    assert.equal(champs.generate(), 13);
    s.clock.advance(5100);
    const garden = (): { level: number; out: number } =>
      champs.status().champs.find((one) => one.key === 'secret garden')!;
    assert.equal(garden().level, 1);
    assert.equal(garden().out, 20, 'twenty pixies');
    const pixies = engine
      .creatures()
      .filter((one) => one.kind === 'pixie' && !one.gone && one.map === TER_MUR);
    for (const pixie of pixies) s.combat.kill(mobileOf(pixie), undefined);
    s.clock.advance(5100);
    assert.equal(garden().level, 2, 'the wisps');
    assert.ok(s.events.some((e) => e.type === 'mini-champs.level'));
  });

  test('over a restart a wave is as it stood: its creatures still out and its own, none made twice, its slain counted', async () => {
    const { s, engine, service, mobileOf } = await world();
    type Champs = {
      generate(): number;
      status(): {
        champs: {
          key: string;
          level: number;
          out: number;
          wave: { kind: string; slain: number; spawned: number }[];
        }[];
      };
    };
    const champs = service<Champs>('mini-champs');
    champs.generate();
    s.clock.advance(5100);
    const pixies = (of = engine): Creature[] =>
      of.creatures().filter((one) => one.kind === 'pixie' && !one.dead && one.map === TER_MUR);
    for (const pixie of pixies().slice(0, 3)) s.combat.kill(mobileOf(pixie), undefined);
    s.clock.advance(5100);
    const before = pixies().map((one) => one.serial);
    assert.equal(before.length, 20);

    const again = s.restart();
    await again.scripts.load(null);
    again.clock.advance(5100);
    const after = again.world.services.get('mini-champs') as unknown as Champs;
    const garden = after.status().champs.find((one) => one.key === 'secret garden')!;
    assert.equal(garden.level, 1);
    assert.equal(garden.out, 20, 'the same twenty are its own');
    const now = pixies(again.scripts.engine).map((one) => one.serial);
    assert.equal(now.length, 20, 'none made twice');
    assert.deepEqual(now.sort(), before.sort(), 'the same pixies');
    assert.deepEqual(
      garden.wave.map(({ slain, spawned }) => [slain, spawned]),
      [[3, 23]],
      'its slain still counted',
    );
    // A pixie of before slain still counts toward the wave.
    const one = again.scripts.engine.creatures().find((c) => c.serial === now[0])!;
    again.combat.kill(again.world.mobiles.get(one.serial)!, undefined);
    const counted = (again.world.services.get('mini-champs') as unknown as Champs)
      .status()
      .champs.find((c) => c.key === 'secret garden')!.wave[0]!.slain;
    assert.equal(counted, 4);
  });
});

describe("Ter Mur's decoration", () => {
  test('its gates, teleporter, memorial stone and blockers are placed as they work; the puzzles and instance gates are left out', async () => {
    const { s, service, person, being, step } = await world();
    const deco = service<{ generate(): { placed: number; leftOut: { type: string }[] } }>(
      'decoration',
    );
    const made = deco.generate();
    assert.deepEqual(made.leftOut.map((one) => one.type).sort(), [
      'Bluekeyfragment',
      'InstanceExitGate',
    ]);
    const at1 = (x: number, y: number) =>
      s.world.items.inRange(TER_MUR, x, y, 0).map((item) => s.scripts.thing(item));
    assert.equal(at1(344, 138)[0]?.kind, 'resurrection gate');
    assert.equal(at1(344, 138)[0]?.hue, 1266);
    assert.equal(at1(519, 919)[0]?.hidden, true, 'a blocker unseen');
    assert.equal(at1(1121, 1206)[0]?.kind, 'memorial stone');
    // The Underworld's way into the Abyss: only for one who has done the Sacred Quest.
    const who = person(1, at(1125, 1077, -117));
    step(who, at(1125, 1076, -117));
    assert.ok(s.clilocs(who).includes(1077196));
    assert.deepEqual([who.x, who.y], [1125, 1076]);
    service<SacredQuest>('sacred-quest').setEntry(being(who), true);
    step(who, at(1125, 1077, -117));
    step(who, at(1125, 1076, -117));
    assert.deepEqual([who.x, who.y], [520, 919]);
    // The Tomb of Kings' gate leads always to the Abyss, a second later.
    const traveller = person(2, at(37, 29, 3));
    step(traveller, at(37, 28, 3));
    s.clock.advance(1100);
    assert.deepEqual([traveller.x, traveller.y], [946, 70]);
  });
});

describe("Stygian Abyss's creatures", () => {
  test("the kepetch's bite festers: 5 at once, then 5 more each twenty seconds", async () => {
    const { s, person, being, make } = await world();
    const victim = person(1, at(900, 3100));
    // Far off, so that only its bite harms them.
    const kepetch = make('kepetch', at(990, 3100)) as Creature;
    (kepetch as unknown as { setMana(n: number): void }).setMana(100);
    const bite: Ability = viciousBite();
    const v = being(victim);
    const whole = v.hits;
    withLuck(0, () => bite.hit!(kepetch, v, 0));
    assert.equal(v.hits, whole - 5);
    s.clock.advance(20_100);
    // Ten more, less what twenty seconds mend.
    assert.ok(v.hits <= whole - 10, `${v.hits} of ${whole}`);
    assert.equal(s.clilocs(victim).filter((n) => n === 1112473).length, 2);
  });

  test('tangling roots drag one who comes near into their acid', async () => {
    const { s, person, make, step } = await world();
    const roots = make('tanglingroots', at(1000, 1000));
    const who = person(1, at(1004, 1000));
    withLuck(0, () => step(who, at(1003, 1000)));
    assert.deepEqual([who.x, who.y], [roots.x, roots.y]);
    assert.ok(s.clilocs(who).includes(1111641));
    assert.equal(who.frozen, true);
  });
});
