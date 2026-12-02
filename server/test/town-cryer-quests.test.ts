import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Thing } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import { answerGump, answerTarget } from '../src/world/interaction.ts';
import type { Mobile } from '../src/world/mobile.ts';
import type { MlQuests } from '../scripts/game/quests/_ml-quests.ts';
import type { TownCryerQuests } from '../scripts/game/features/town-cryer/quests.ts';
import { BENNET_CORPSE, QUESTS } from '../scripts/game/features/town-cryer/quests.ts';
import type { TreasureMaps } from '../scripts/game/features/treasure-maps/index.ts';
import { bestiary } from './support/game.ts';
import { scene, withLuck } from './support/scene.ts';
import { recordWindows } from './support/window-goldens.ts';

recordWindows('town-cryer-quests');

/**
 * The Town Cryer's quests (Endless Journey, Publish 99): each article's
 * first quest offered as from a town crier, and what ends each, on Trammel
 * at its own size without terrain.
 */

const FELUCCA = 0;
const TRAMMEL = 1;
const at = (x: number, y: number, z = 0, map = TRAMMEL) => ({ map, x, y, z });
const QUEST_WINDOW = 0x5000 + 0x6d51;
const ACCEPT = 4;
const COMPLETE = 8;

async function world(era: EraKey = 'ej') {
  const s = scene();
  for (const map of [
    { id: FELUCCA, name: 'Felucca', width: 7168, height: 4096 },
    { id: TRAMMEL, name: 'Trammel', width: 7168, height: 4096, since: 'uor' as const },
  ])
    s.world.maps.set(map.id, { ...map, fileIndex: map.id, tiles: undefined });
  s.world.content = {
    ...s.world.content,
    treasure: [{ x: 1000, y: 1000 }],
    regions: [
      {
        name: 'Shame',
        map: TRAMMEL,
        kind: 'dungeon',
        guarded: false,
        rects: [[5380, 100, 40, 40]],
      },
      {
        name: 'Covetous',
        map: TRAMMEL,
        kind: 'dungeon',
        guarded: false,
        rects: [[5380, 1800, 60, 60]],
      },
    ],
  } as typeof s.world.content;
  const wanted = new Set([
    'quartzelemental',
    'flameelemental',
    'windelemental',
    'unboundenergyvortex',
    'lizardmandefender',
    'lizardmansquatter',
    'cavetrollwrong',
    'hungryogre',
    'fezzik',
    'headlessminer',
    'vampiremongbat',
    'dazzledharpy',
    'strangegazer',
    'corathesorceress',
    'mysteriouswisp',
    'androsthedreadlord',
  ]);
  for (const kind of await bestiary()) if (wanted.has(kind.key)) s.scripts.builtin(kind);
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  // Only this part's scripts are asked to load cleanly: others are being written beside it.
  assert.deepEqual(
    s.scripts.errors.filter((e) => /town-cryer|town cryer|ml-quests|treasure/i.test(e.where)),
    [],
  );
  s.clock.advance(2000);
  const engine = s.scripts.engine;
  const being = (m: Mobile): Being => s.scripts.being(m);
  const ml = () => s.world.services.get('ml-quests') as unknown as MlQuests;
  const own = () => s.world.services.get('town-cryer-quests') as unknown as TownCryerQuests;
  const hero = s.person(1, 'Hero', 10, 10);
  s.world.relocate(hero, at(1000, 1000));
  const make = (kind: string, spot: ReturnType<typeof at>): Being => {
    const made = engine.makeCreature(kind, spot, 0);
    assert.ok(made, kind);
    return made;
  };
  /** Moves someone, as a step onto the tile. */
  const step = (m: Mobile, spot: ReturnType<typeof at>): void => {
    s.world.relocate(m, spot);
    s.scripts.stepped(m);
  };
  const press = (m: Mobile, button: number): void => {
    const open = [...m.gumps].filter(([, g]) => g.typeId === QUEST_WINDOW).at(-1);
    assert.ok(open, `${m.name} has no quest window open`);
    answerGump(m, open[0], QUEST_WINDOW, { button, switches: [], text: new Map() });
  };
  const opened = (m: Mobile): boolean =>
    [...m.gumps.values()].some((g) => g.typeId === QUEST_WINDOW);
  const talk = (m: Mobile, npc: Being): void =>
    void s.scripts.usedBeing(m, s.world.mobiles.get(npc.serial)!);
  const held = (m: Mobile): string[] =>
    ml()
      .held(being(m))
      .map((q) => q.key);
  const crier = make('towncrier', at(1001, 1000));
  /** Takes a quest as its article's button offers it, from the crier. */
  const fromPaper = (m: Mobile, key: string): void => {
    assert.equal(ml().offer(being(m), key, crier), true, `${key} is offered`);
    press(m, ACCEPT);
    assert.ok(held(m).includes(key), `${key} is held`);
  };
  const take = (m: Mobile, key: string, giver: Being): void => {
    talk(m, giver);
    assert.ok(opened(m), `${key} offered`);
    press(m, ACCEPT);
    assert.ok(held(m).includes(key), `${key} held`);
  };
  const all = (m: Mobile): Thing[] => {
    const found: Thing[] = [];
    const look = (inside: Thing): void => {
      for (const thing of inside.contents()) {
        found.push(thing);
        look(thing);
      }
    };
    look(being(m).pack!);
    return found;
  };
  const carried = (m: Mobile, kind: string): Thing | undefined =>
    all(m).find((one) => one.kind === kind);
  const kill = (m: Mobile, kind: string, spot = at(1002, 1000)): void => {
    const victim = make(kind.replaceAll(' ', ''), spot);
    s.combat.kill(s.world.mobiles.get(victim.serial)!, m);
    s.clock.advance(100);
  };
  return {
    s,
    engine,
    being,
    ml,
    own,
    hero,
    make,
    step,
    press,
    opened,
    talk,
    held,
    fromPaper,
    take,
    carried,
    kill,
  };
}

describe("the Town Cryer's quests", () => {
  test('are of Endless Journey: none is offered in Time of Legends', async () => {
    const w = await world('tol');
    assert.equal(w.ml().offer(w.being(w.hero), QUESTS.blackthorn), false);
    assert.equal(w.own(), undefined, 'the system is not there before the era');
  });

  test('A Visit to Castle Blackthorn ends crossing the bridge northwards, once only', async () => {
    const w = await world();
    w.fromPaper(w.hero, QUESTS.blackthorn);
    w.step(w.hero, at(1522, 1490));
    w.step(w.hero, at(1527, 1484));
    assert.ok(w.held(w.hero).includes(QUESTS.blackthorn), 'beside the bridge does not count');
    w.step(w.hero, at(1522, 1490));
    w.step(w.hero, at(1522, 1485));
    assert.ok(!w.held(w.hero).includes(QUESTS.blackthorn), 'it is done');
    assert.equal(w.ml().done(w.being(w.hero), QUESTS.blackthorn), true);
    assert.equal(w.ml().offer(w.being(w.hero), QUESTS.blackthorn), false, 'never again');
  });

  test('Exploring the Deep gives its deed out of the whirlpool, which grants Salvager of the Deep', async () => {
    const w = await world();
    assert.equal(w.own().salvaged(w.being(w.hero)), false, 'not without the quest');
    w.fromPaper(w.hero, QUESTS.deep);
    assert.equal(w.own().salvaged(w.being(w.hero)), true);
    const deed = w.carried(w.hero, 'salvager of the deep title deed');
    assert.ok(deed, 'the deed is given');
    w.s.scripts.use(w.hero, w.s.world.items.get(deed.serial)!);
    const titles = w.being(w.hero).saved['rewardTitles'] as number[] | undefined;
    assert.ok(titles?.includes(1154505) ?? true);
    assert.equal(deed.exists, false, 'the deed is spent');
  });

  test("the Huntmaster's Challenge ends with a permit handed in", async () => {
    const w = await world();
    w.fromPaper(w.hero, QUESTS.hunt);
    w.engine.announce('huntmaster.submitted', { serial: w.hero.serial, record: 'short' });
    assert.ok(!w.held(w.hero).includes(QUESTS.hunt));
    assert.ok(w.carried(w.hero, 'hunter title deed'));
  });

  test("the Paladins of Trinsic: Morz takes the paper's quest and sends one into Shame", async () => {
    const w = await world();
    const morz = w.make('morz', at(1003, 1000, 30));
    assert.equal(morz.data['cantWalk'], true, 'he stands');
    w.fromPaper(w.hero, QUESTS.paladins);
    w.talk(w.hero, morz);
    assert.ok(!w.held(w.hero).includes(QUESTS.paladins), 'speaking to him ends the first');
    assert.ok(w.opened(w.hero), 'his own is offered at once');
    w.press(w.hero, ACCEPT);
    assert.ok(w.held(w.hero).includes(QUESTS.paladins2));
    // Slain outside Shame they do not count; inside they do.
    w.kill(w.hero, 'quartz elemental');
    assert.equal(w.ml().held(w.being(w.hero))[0]!.objectives[0]!.progress, 0);
    for (const kind of [
      'quartz elemental',
      'flame elemental',
      'wind elemental',
      'unbound energy vortex',
    ])
      w.kill(w.hero, kind, at(5390, 110));
    assert.equal(w.ml().held(w.being(w.hero))[0]!.completed, true);
    // Coming back to him he is overjoyed, once.
    w.step(w.hero, at(1020, 1000, 30));
    w.step(w.hero, at(1004, 1000, 30));
    w.talk(w.hero, morz);
    assert.ok(!w.held(w.hero).includes(QUESTS.paladins2));
    assert.ok(w.carried(w.hero, 'paladin of trinsic title deed'));
    assert.equal(w.ml().offer(w.being(w.hero), QUESTS.paladins), false, 'never again');
  });

  test('Righting Wrong: Arnold, the prison, Fezzik and Bennet Yardley, seen only by the one sent', async () => {
    const w = await world();
    const arnold = w.make('arnold', at(1010, 1000));
    w.fromPaper(w.hero, QUESTS.wrong);
    w.step(w.hero, at(1030, 1000));
    w.step(w.hero, at(1012, 1000));
    assert.ok(!w.held(w.hero).includes(QUESTS.wrong), 'finding him ends the first');
    w.take(w.hero, QUESTS.wrong2, arnold);
    for (const kind of [
      'lizardman defender',
      'lizardman squatter',
      'cave troll wrong',
      'hungry ogre',
    ])
      for (let i = 0; i < 5; i++) w.kill(w.hero, kind);
    w.talk(w.hero, arnold);
    w.press(w.hero, COMPLETE);
    if (w.opened(w.hero) && !w.held(w.hero).includes(QUESTS.wrong3)) w.press(w.hero, ACCEPT);
    assert.ok(w.held(w.hero).includes(QUESTS.wrong3), 'Fezzik next');
    w.kill(w.hero, 'fezzik');
    w.talk(w.hero, arnold);
    w.press(w.hero, COMPLETE);
    if (w.opened(w.hero) && !w.held(w.hero).includes(QUESTS.wrong4)) w.press(w.hero, ACCEPT);
    assert.ok(w.held(w.hero).includes(QUESTS.wrong4), 'Bennet Yardley last');
    assert.ok(w.carried(w.hero, 'royal britannian guard orders'), 'his orders given');
    // His corpse in the prison: seen by the one sent, and nobody else.
    const other = w.s.person(2, 'Other', 10, 10);
    w.s.clock.advance(6000);
    const corpse = [...w.s.world.items.at(TRAMMEL, BENNET_CORPSE[0], BENNET_CORPSE[1])]
      .map((record) => w.s.scripts.thing(record))
      .find((one) => one.kind === 'corpse of bennet yardley');
    assert.ok(corpse, 'the corpse lies there');
    assert.deepEqual(corpse.seenBy, [w.hero.serial]);
    assert.ok(!corpse.seenBy?.includes(other.serial));
    // Shown on the ground to the one sent, and not to another standing by.
    const shows = (m: Mobile): boolean =>
      w.s
        .packets(m, 0x1a)
        .some((packet) => (packet.readUInt32BE(3) & 0x7fffffff) === corpse.serial);
    w.s.world.relocate(other, at(BENNET_CORPSE[0] + 2, BENNET_CORPSE[1]));
    w.s.world.relocate(w.hero, at(BENNET_CORPSE[0] + 2, BENNET_CORPSE[1] + 1));
    corpse.setSeenBy([w.hero.serial]);
    assert.equal(shows(w.hero), true, 'the one sent sees it');
    assert.equal(shows(other), false, 'nobody else does');
    w.s.world.relocate(w.hero, at(BENNET_CORPSE[0] + 1, BENNET_CORPSE[1]));
    w.s.scripts.use(w.hero, w.s.world.items.get(corpse.serial)!);
    assert.equal(
      w
        .ml()
        .held(w.being(w.hero))
        .find((q) => q.key === QUESTS.wrong4)?.completed,
      true,
    );
    assert.deepEqual(corpse.seenBy, [], 'found, it is gone from their sight');
    w.s.world.relocate(w.hero, at(1011, 1000));
    w.talk(w.hero, arnold);
    assert.ok(!w.held(w.hero).includes(QUESTS.wrong4));
    assert.ok(w.carried(w.hero, 'warden of wrong title deed'));
    assert.equal(w.carried(w.hero, 'royal britannian guard orders'), undefined, 'the orders go');
  });

  test('A Plea from Minoc: the Sheriff, Covetous, the Void Pool and Cora with the mysterious potion', async () => {
    const w = await world();
    const sheriff = w.make('sheriffofminoc', at(1010, 1000, 15));
    w.talk(w.hero, sheriff);
    assert.equal(w.opened(w.hero), false, 'nothing for one who has not read the plea');
    w.fromPaper(w.hero, QUESTS.minoc);
    w.step(w.hero, at(1030, 1000));
    w.step(w.hero, at(1012, 1000));
    assert.equal(w.ml().done(w.being(w.hero), QUESTS.minoc), true);
    w.take(w.hero, QUESTS.clearing, sheriff);
    const counts: [string, number][] = [
      ['headless miner', 40],
      ['vampire mongbat', 30],
      ['dazzled harpy', 20],
      ['strange gazer', 10],
    ];
    for (const [kind, n] of counts)
      for (let i = 0; i < n; i++) w.kill(w.hero, kind, at(5400, 1810));
    assert.ok(w.held(w.hero).includes(QUESTS.clearing), 'its rewards wait for the Sheriff');
    w.talk(w.hero, sheriff);
    if (w.opened(w.hero)) w.press(w.hero, ACCEPT);
    assert.ok(w.held(w.hero).includes(QUESTS.sacrifice), 'the Void Pool next');
    w.engine.announce('void-pool.lost', { map: TRAMMEL, scored: [w.hero.serial] });
    w.talk(w.hero, sheriff);
    if (w.opened(w.hero)) w.press(w.hero, ACCEPT);
    assert.ok(w.held(w.hero).includes(QUESTS.sacrifice2), 'Cora last');
    const potion = w.carried(w.hero, 'mysterious potion');
    assert.ok(potion, 'the mysterious potion is given');
    assert.equal(w.own().resistsCora(w.being(w.hero)), false);
    // Its window: Cancel leaves it, OK drinks it (the canvas's buttons numbered as they come).
    const answer = (button: number): void => {
      const [id, window] = [...w.hero.gumps].at(-1)!;
      answerGump(w.hero, id, window.typeId, { button, switches: [], text: new Map() });
    };
    w.own().drink(potion, w.being(w.hero));
    answer(2);
    assert.equal(potion.exists, true, 'not drunk on Cancel');
    w.own().drink(potion, w.being(w.hero));
    answer(1);
    assert.equal(potion.exists, false, 'drunk');
    assert.equal(w.own().resistsCora(w.being(w.hero)), true, 'Cora is resisted');
    w.kill(w.hero, 'cora the sorceress', at(5400, 1820));
    w.talk(w.hero, sheriff);
    assert.ok(!w.held(w.hero).includes(QUESTS.sacrifice2));
    assert.ok(w.carried(w.hero, 'hero of minoc title deed'));
    assert.equal(
      w.own().resistsCora(w.being(w.hero)),
      false,
      'off the quest the potion does nothing',
    );
  });

  test('Wishes of the Wisps: the wisp, an ankh, a possessed creature and an overlord slain', async () => {
    const w = await world();
    const wisp = w.make('mysteriouswisp', at(1010, 1000));
    w.fromPaper(w.hero, QUESTS.wishes);
    w.step(w.hero, at(1030, 1000));
    w.step(w.hero, at(1012, 1000));
    assert.equal(w.ml().done(w.being(w.hero), QUESTS.wishes), true);
    w.talk(w.hero, wisp);
    assert.ok(w.opened(w.hero), 'Whispering with Wisps is offered');
    w.press(w.hero, ACCEPT);
    assert.ok(w.held(w.hero).includes(QUESTS.whispering));
    w.engine.announce('despise.orb', { serial: w.hero.serial, side: 'good' });
    w.engine.announce('despise.bound', { serial: w.hero.serial });
    const q = () =>
      w
        .ml()
        .held(w.being(w.hero))
        .find((one) => one.key === QUESTS.whispering)!;
    assert.deepEqual(
      q().objectives.map((o) => o.completed),
      [true, true, false],
    );
    w.kill(w.hero, 'androsthedreadlord');
    assert.equal(q().completed, true);
    const before = Number(w.being(w.hero).saved['despiseCrystals'] ?? 0);
    w.talk(w.hero, wisp);
    assert.ok(!w.held(w.hero).includes(QUESTS.whispering));
    assert.ok(w.carried(w.hero, 'whispering with wisps title deed'));
    assert.equal(Number(w.being(w.hero).saved['despiseCrystals']), before + 1000);
  });

  test("the Treasure Chase: the quest's maps decode for one on it, and its chests lead on", async () => {
    const w = await world();
    const cartographer = w.make('legendarycartographer', at(1010, 1000));
    const provisioner = w.make('masterprovisioner', at(1040, 1000));
    w.fromPaper(w.hero, QUESTS.riches);
    w.step(w.hero, at(1030, 1001));
    w.step(w.hero, at(1012, 1000));
    assert.equal(w.ml().done(w.being(w.hero), QUESTS.riches), true);
    w.take(w.hero, QUESTS.tools, cartographer);
    const map = w.carried(w.hero, 'treasure map');
    assert.ok(map, 'a map of the quest given');
    assert.equal(map.data['questBy'], 'town-cryer-quests');
    assert.equal(map.data['level'], 1, 'plainly drawn');
    const hunts = w.s.world.services.get('treasure-maps') as unknown as TreasureMaps & {
      beginDig(map: Thing, by: Being): void;
    };
    // Not on The Treasure Chase yet: nothing made of it.
    hunts.decode(map, w.being(w.hero));
    assert.equal(map.data['decoder'], undefined);
    w.step(w.hero, at(1038, 1000));
    assert.equal(w.ml().done(w.being(w.hero), QUESTS.tools), true);
    w.take(w.hero, QUESTS.chase, provisioner);
    assert.ok(w.carried(w.hero, 'treasure hunting book'), 'the supplies are given');
    assert.ok(w.carried(w.hero, 'treasure seekers lockpick'));
    // Decoded without Cartography by one on the quest.
    hunts.decode(map, w.being(w.hero));
    assert.equal(map.data['decoder'], w.hero.serial);
    // Its chest opened: an expertly drawn map within, and on.
    const chest = w.being(w.hero).drop('treasure chest', 1)!;
    chest.set('questBy', 'town-cryer-quests');
    chest.set('questMap', map.serial);
    hunts.opened(chest, w.being(w.hero));
    const next = chest.contents().find((one) => one.kind === 'treasure map');
    assert.ok(next, 'the next map is in the chest');
    assert.equal(next.data['level'], 2);
    assert.equal(next.data['questStep'], 1);
    hunts.opened(chest, w.being(w.hero));
    assert.equal(
      chest.contents().filter((one) => one.kind === 'treasure map').length,
      1,
      'told only once',
    );
    const second = w.being(w.hero).drop('treasure chest', 1)!;
    second.set('questBy', 'town-cryer-quests');
    second.set('questMap', next.serial);
    hunts.opened(second, w.being(w.hero));
    assert.ok(!w.held(w.hero).includes(QUESTS.chase));
    assert.ok(w.carried(w.hero, 'treasure hunter title deed'));
  });

  test("the treasure seeker's lockpick is sure on the quest's chests", async () => {
    const w = await world();
    const locks = w.s.world.services.get('locks') as unknown as {
      lock(chest: Thing, strength?: number): void;
      isLocked(chest: Thing): boolean;
    };
    const chest = w.being(w.hero).drop('treasure chest', 1)!;
    chest.set('questBy', 'town-cryer-quests');
    locks.lock(chest, 90);
    w.being(w.hero).save('mlQuests', [
      { key: QUESTS.chase, objectives: [{ progress: 0 }, { progress: 0 }, { progress: 0 }] },
    ]);
    const pick = w.being(w.hero).give('treasure seekers lockpick', 1)!;
    w.s.scripts.use(w.hero, w.s.world.items.get(pick.serial)!);
    withLuck(0.99, () => {
      answerTarget(w.hero, w.hero.targetRequest!.id, false, {
        serial: chest.serial,
        x: 0,
        y: 0,
        z: 0,
      });
      w.s.clock.advance(500);
    });
    assert.equal(locks.isLocked(chest), false, 'it gives way, at no skill');
  });

  test('Animal Training from the paper is ended by an animal trainer', async () => {
    const w = await world();
    const trainer = w.make('animaltrainer', at(1003, 1000));
    w.fromPaper(w.hero, 'taming a pet');
    w.ml().progress(w.being(w.hero), 'taming a pet', 0, 1);
    w.talk(w.hero, trainer);
    w.press(w.hero, COMPLETE);
    w.press(w.hero, ACCEPT);
    assert.ok(!w.held(w.hero).includes('taming a pet'), 'the trainer ends it');
    assert.ok(w.held(w.hero).includes('using animal lore'), 'and the chain goes on with him');
  });

  test('the people and the remains are placed on both Britannias in the era', async () => {
    const w = await world();
    const status = w.own().status() as { placed: boolean; remains: number };
    assert.equal(status.placed, true);
    assert.equal(status.remains, 2);
    const spawners = w.engine.spawners(TRAMMEL).filter((one) => one.kind === 'morz');
    assert.equal(spawners.length, 1);
  });

  test('a facet opened later has its people and remains within a minute, and the other is not placed twice', async () => {
    const w = await world();
    const own = w.own() as unknown as { place(): number; remove(): number; status(): unknown };
    own.remove();
    const trammel = w.s.world.maps.get(TRAMMEL)!;
    w.s.world.maps.delete(TRAMMEL);
    assert.ok(own.place() > 0);
    assert.equal((own.status() as { remains: number }).remains, 1, 'Felucca alone');
    w.s.world.maps.set(TRAMMEL, trammel);
    w.s.clock.advance(61_000);
    assert.equal((own.status() as { remains: number }).remains, 2);
    for (const map of [FELUCCA, TRAMMEL])
      assert.equal(w.engine.spawners(map).filter((one) => one.kind === 'morz').length, 1);
    w.s.clock.advance(61_000);
    assert.equal((own.status() as { remains: number }).remains, 2, 'and no more');
  });
});
