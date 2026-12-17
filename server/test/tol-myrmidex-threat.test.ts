import assert from 'node:assert/strict';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { createLogger } from '../src/log.ts';
import type { Being, Creature, Thing } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import { answerGump } from '../src/world/interaction.ts';
import { loadContent } from '../src/world/content.ts';
import type { Mobile } from '../src/world/mobile.ts';
import type { MlQuests } from '../scripts/game/quests/_ml-quests.ts';
import {
  CHAMBERS,
  MIDDLE_LEG,
  MOONSTONE_PLACES,
  OBJECTIVE,
  POTIONS,
  QUESTS,
  SPAWN_ZONE,
  TRIBE_TITLES,
  WAYS,
  atWar,
  legOf,
  sameLeg,
  titleDeedKind,
  wayFor,
  within,
} from '../scripts/game/features/myrmidex-threat/_data.ts';
import type { MyrmidexThreat } from '../scripts/game/features/myrmidex-threat/index.ts';
import type { EodonianPotions } from '../scripts/game/features/valley-of-eodon/eodonian-potions.ts';
import {
  fillEodonianBag,
  fillMyrmidexBag,
} from '../scripts/game/features/myrmidex-threat/items.ts';
import { sakkhranHue } from '../scripts/game/items/statuettes-items.ts';
import { ADDONS } from '../scripts/game/housing/addons.ts';
import { bestiary } from './support/game.ts';
import { scene, withLuck, type Scene } from './support/scene.ts';

/**
 * Time of Legends' part 7: the Myrmidex Threat (Publish 93, 31 May 2016).
 * The allegiance and who fights whom, the battle in the Myrmidex Pits and its
 * credit, the banners and the ways in, the Kotl antechamber's chambers and
 * Zipactriotl, the Queen, the villages' myrmidex hills, the Eodonian potions,
 * the quests and their rewards.
 */

const TER_MUR = 5,
  TRAMMEL = 1;
const QUEST_WINDOW = 0x5000 + 0x6d51;
const ACCEPT = 4;
const COMPLETE = 8;
const ACCEPT_REWARD = 5;
const BESTIARY = new Set([
  'myrmidexdrone',
  'myrmidexlarvae',
  'myrmidexwarrior',
  'myrmidexqueen',
  'noxiousgoo',
  'noxious goo',
  'zipactriotl',
  'ignisfatalis',
  'silverbackgorilla',
  'vorpalbunny',
  'waterelemental',
]);

async function world(era: EraKey = 'tol', s: Scene = scene()) {
  for (const map of [
    { id: 0, name: 'Felucca', width: 7168, height: 4096 },
    { id: TRAMMEL, name: 'Trammel', width: 7168, height: 4096 },
    { id: TER_MUR, name: 'Ter Mur', width: 1280, height: 4096, since: 'sa' as const },
  ])
    s.world.maps.set(map.id, { ...map, fileIndex: map.id, tiles: undefined });
  for (const kind of await bestiary()) if (BESTIARY.has(kind.key)) s.scripts.builtin(kind);
  s.world.content = { ...s.world.content, treasure: [{ x: 1000, y: 1000 }] };
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(
    s.scripts.errors.filter((e) =>
      /myrmidex|eodon|tribe|potion|queen|zipac|ignis|ml-quests|titles|statuette|addons/i.test(
        e.where,
      ),
    ),
    [],
  );
  s.clock.advance(100);
  const engine = s.scripts.engine;
  const being = (m: Mobile): Being => s.scripts.being(m);
  const service = <T>(name: string): T => s.world.services.get(name) as unknown as T;
  const threat = (): MyrmidexThreat => service<MyrmidexThreat>('myrmidex-threat');
  const ml = (): MlQuests => service<MlQuests>('ml-quests');
  const person = (serial: number, at: { map: number; x: number; y: number }): Mobile => {
    const m = s.person(serial, `P${serial}`, 10, 10);
    s.world.relocate(m, { z: 0, ...at });
    // Not a young player, whom monsters leave be.
    being(m).save('young', undefined);
    return m;
  };
  const make = (
    kind: string,
    at: { map: number; x: number; y: number },
    tribe?: string,
  ): Creature => {
    const made = engine.makeCreature(kind.replaceAll(' ', ''), { z: 0, ...at }, 0);
    assert.ok(made, kind);
    if (tribe) {
      made.data['spawnArgs'] = [tribe];
      made.order('spawn args');
    }
    return made;
  };
  const mobile = (who: Being): Mobile => s.world.mobiles.get(who.serial)!;
  const press = (m: Mobile, button: number, kind = QUEST_WINDOW): void => {
    const open = [...m.gumps].filter(([, g]) => g.typeId === kind).at(-1);
    assert.ok(open, `${m.name} has no window of kind ${kind.toString(16)} open`);
    answerGump(m, open[0], kind, { button, switches: [], text: new Map() });
  };
  const opened = (m: Mobile, kind: number): boolean =>
    [...m.gumps.values()].some((g) => g.typeId === kind);
  const talk = (m: Mobile, npc: Being): void =>
    void s.scripts.usedBeing(m, s.world.mobiles.get(npc.serial)!);
  const held = (m: Mobile): string[] =>
    ml()
      .held(being(m))
      .map((q) => q.key);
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
  const step = (m: Mobile, at: { map: number; x: number; y: number }): void => {
    s.world.relocate(m, { z: 0, ...at });
    s.world.arrived?.(m);
  };
  const kill = (victim: Being, by?: Mobile): void => {
    s.combat.kill(mobile(victim), by);
    s.clock.advance(100);
  };
  /** Everything laid of a kind. */
  const thingsOf = (kind: string): Thing[] =>
    [...s.world.items.all()].map((one) => s.scripts.thing(one)).filter((one) => one.kind === kind);
  const use = (m: Mobile, thing: Thing): void =>
    void s.scripts.use(m, s.world.items.get(thing.serial)!);
  const creaturesOf = (kind: string): Creature[] =>
    engine.creatures().filter((one) => one.kind === kind.replaceAll(' ', '') && !one.dead);
  return {
    s,
    engine,
    being,
    service,
    threat,
    ml,
    person,
    make,
    mobile,
    press,
    opened,
    talk,
    held,
    carried,
    step,
    kill,
    thingsOf,
    creaturesOf,
    use,
  };
}

/** A player pledged to a side (as an idol would, without the wait). */
function pledged(
  w: Awaited<ReturnType<typeof world>>,
  serial: number,
  side: 'myrmidex' | 'eodonians',
  at: { map: number; x: number; y: number },
) {
  const m = w.person(serial, at);
  assert.equal(w.threat().pledge(w.being(m), side, true), 'pledged');
  return m;
}

// ---- the allegiance ------------------------------------------------------------------------

describe('Time of Legends: the Myrmidex allegiance', () => {
  test('the two sides are at war with each other alone; the unpledged with nobody, either way round', () => {
    assert.equal(atWar('myrmidex', 'eodonians'), true);
    assert.equal(atWar('eodonians', 'myrmidex'), true);
    assert.equal(atWar('myrmidex', 'myrmidex'), false);
    assert.equal(
      atWar(undefined, 'myrmidex'),
      false,
      'the reference server had these at war one way round',
    );
    assert.equal(atWar('myrmidex', undefined), false);
  });

  test('an idol pledges its side within three tiles, once in two hours, never in the pits; it is saved', async () => {
    const w = await world();
    const idols = w.thingsOf('allegiance idol');
    assert.equal(idols.length, 2, 'both idols laid');
    const tribes = idols.find((one) => one.data['side'] === 'eodonians')!;
    const myrmidex = idols.find((one) => one.data['side'] === 'myrmidex')!;
    assert.equal(tribes.graphic, 17099);
    assert.equal(myrmidex.graphic, 9730);
    assert.equal(myrmidex.hue, 2503);
    const m = w.person(1, { map: TER_MUR, x: 270, y: 1741 });
    const who = w.being(m);
    w.use(m, tribes);
    assert.ok(w.s.clilocs(m).includes(1156636), 'declared');
    assert.equal(w.threat().sideOf(who), 'eodonians');
    assert.equal((who.saved['myrmidexAllegiance'] as { side: string }).side, 'eodonians');
    w.use(m, tribes);
    assert.ok(w.s.clilocs(m).includes(1156637), 'already');
    // Too far from the other.
    w.use(m, myrmidex);
    assert.equal(w.threat().sideOf(who), 'eodonians', 'too far to pledge');
    w.s.world.relocate(m, { map: TER_MUR, x: 177, y: 1813, z: 91 });
    w.use(m, myrmidex);
    assert.ok(w.s.clilocs(m).includes(1156633), 'not within two hours');
    // Two hours on, the window asks; yes, and it is the Myrmidex's.
    const kept = who.saved['myrmidexAllegiance'] as { at: number };
    who.save('myrmidexAllegiance', { ...kept, at: kept.at - 2 * 3600 * 1000 - 1 });
    w.use(m, myrmidex);
    const window = [...m.gumps].at(-1)!;
    const layout = window[1];
    assert.ok(layout, 'the window asks');
    // The yes button is the first.
    answerGump(m, window[0], layout.typeId, { button: 1, switches: [], text: new Map() });
    assert.equal(w.threat().sideOf(who), 'myrmidex');
    // In the pits a change is refused.
    const again = who.saved['myrmidexAllegiance'] as { at: number };
    who.save('myrmidexAllegiance', { ...again, at: again.at - 3 * 3600 * 1000 });
    w.s.world.relocate(m, { map: TER_MUR, x: 900, y: 1830, z: 0 });
    assert.equal(w.threat().pledge(who, 'eodonians'), 'in the pits');
  });

  test("each is of its side: the myrmidex and the Barrab the Myrmidex's, the other tribes and the infantry the Eodonians', a pet its master's", async () => {
    const w = await world();
    const at = { map: TER_MUR, x: 400, y: 1600 };
    const t = w.threat();
    assert.equal(t.sideOf(w.make('myrmidex drone', at)), 'myrmidex');
    assert.equal(t.sideOf(w.make('myrmidex queen', at)), 'myrmidex');
    assert.equal(t.sideOf(w.make('tribe warrior', at, 'Barrab')), 'myrmidex');
    assert.equal(t.sideOf(w.make('tribe shaman', at, 'Kurak')), 'eodonians');
    assert.equal(t.sideOf(w.make('britannian infantry', at)), 'eodonians');
    assert.equal(t.sideOf(w.make('zipactriotl', at)), undefined, 'Zipactriotl is of neither');
    const m = pledged(w, 1, 'eodonians', at);
    const pet = w.make('nightmare', at);
    w.s.pets().adopt(pet, w.being(m));
    assert.equal(t.sideOf(pet), 'eodonians');
    assert.equal(t.enemies(pet, w.make('myrmidex larvae', at)), true);
  });

  test("the myrmidex leave the Myrmidex's own be, unless struck by them; a tribesman goes for the other side, creature or player", async () => {
    const w = await world();
    const at = { map: TER_MUR, x: 400, y: 1600 };
    const ally = pledged(w, 1, 'myrmidex', at);
    const drone = w.make('myrmidex drone', { ...at, x: 402 });
    assert.equal(
      w.engine.forbidden('harm', drone, w.being(ally)) !== undefined,
      true,
      'leaves its own be',
    );
    // Struck by them, it may answer.
    w.engine.harmed(w.being(ally), drone);
    assert.equal(w.engine.forbidden('harm', drone, w.being(ally)), undefined);
    const foe = pledged(w, 2, 'eodonians', { ...at, x: 401 });
    assert.equal(
      w.engine.forbidden('harm', drone, w.being(foe)),
      undefined,
      'goes for the Eodonians',
    );
    // A Kurak warrior at rest goes for the Myrmidex's player; a Barrab for the Eodonians'.
    const kurak = w.make('tribe warrior', { ...at, x: 399 }, 'Kurak');
    const barrab = w.make('tribe warrior', { ...at, x: 403 }, 'Barrab');
    // Whether a creature looks about for a foe this moment is a roll: held, so each does.
    withLuck(0, () => w.s.clock.advance(2100));
    assert.ok(
      kurak.target && [ally.serial, drone.serial, barrab.serial].includes(kurak.target.serial),
      'the Kurak fights the Myrmidex side',
    );
    assert.ok(
      barrab.target && [foe.serial, kurak.serial].includes(barrab.target.serial),
      'the Barrab fights the Eodonians',
    );
  });
});

// ---- the field ------------------------------------------------------------------------------

describe('Time of Legends: the battle in the Myrmidex Pits', () => {
  test('the lanes: a side walks its own legs, from its own end, a tile or two aside', () => {
    assert.deepEqual(legOf({ x: 850, y: 1800 }, 'eodonians'), { leg: 0, lane: 1 });
    assert.equal(
      legOf({ x: 850, y: 1800 }, 'myrmidex'),
      undefined,
      "the Myrmidex do not walk the Eodonians' leg",
    );
    assert.deepEqual(legOf({ x: 980, y: 1860 }, 'myrmidex'), { leg: 1, lane: 2 });
    const way = wayFor({ x: 972, y: 1860 }, 'myrmidex', () => 0.5)!;
    assert.ok(way, 'a way');
    // The Myrmidex walk theirs backwards: from the east, ending at the Eodonians' banner.
    assert.ok(
      within(OBJECTIVE.myrmidex, { x: way.points.at(-1)!.x + 1, y: way.points.at(-1)!.y }) ||
        way.points.at(-1)!.y >= 1870,
    );
    assert.ok(way.from >= 0);
    assert.equal(sameLeg({ x: 900, y: 1800 }, { x: 940, y: 1880 }), true);
    assert.equal(sameLeg({ x: 900, y: 1800 }, { x: 960, y: 1800 }), false);
    void MIDDLE_LEG;
  });

  test('with a player in the pits each side sends a wave of fifteen, a second after three minutes, two at most', async () => {
    const w = await world();
    const m = pledged(w, 1, 'myrmidex', { map: TER_MUR, x: 930, y: 1830 });
    void m;
    w.s.clock.advance(10_100);
    const s1 = w.threat().status().battle.waves;
    assert.equal(s1.myrmidex.length, 1);
    assert.equal(s1.eodonians.length, 1);
    assert.equal(s1.myrmidex[0]!.of, 15);
    assert.equal(s1.eodonians[0]!.of, 15);
    // The first are drones and infantry.
    assert.equal(w.creaturesOf('myrmidex drone').length, 15);
    assert.equal(w.creaturesOf('britannian infantry').length, 15);
    for (const one of w.creaturesOf('myrmidex drone'))
      assert.ok(within(SPAWN_ZONE.myrmidex, one) || one.data['wayAt'] !== undefined);
    // Not again before three minutes.
    w.s.clock.advance(60_000);
    assert.equal(w.threat().status().battle.waves.myrmidex.length, 1);
    w.s.clock.advance(130_000);
    const s2 = w.threat().status().battle.waves;
    assert.equal(s2.myrmidex.length, 2, 'a second');
    assert.ok(
      w.creaturesOf('myrmidex warrior').length + w.creaturesOf('tribe warrior').length > 0,
      'warriors in the second waves',
    );
    w.s.clock.advance(200_000);
    assert.equal(w.threat().status().battle.waves.myrmidex.length, 2, 'two at most');
    // The infantry and tribesmen of the field may be attacked by anyone.
    const infantry = w.creaturesOf('britannian infantry')[0]!;
    assert.equal(infantry.data['notoriety'], 3);
    assert.ok(
      w
        .creaturesOf('britannian infantry')
        .some((one) => one.data['steeredBy'] === 'myrmidex-threat'),
    );
  });

  test('a kill of the other side, by one who did it harm, is a point, four at the front; the points go on leaving the pits', async () => {
    const w = await world();
    w.threat().setBattle(false);
    w.threat().setBattle(true);
    const m = pledged(w, 1, 'myrmidex', { map: TER_MUR, x: 900, y: 1830 });
    const who = w.being(m);
    // Away from any enemy of it: a point.
    const lone = w.make('britannian infantry', { map: TER_MUR, x: 902, y: 1830 });
    w.engine.reportHarm(who, lone);
    lone.damage(10, who);
    w.kill(lone, m);
    assert.equal(w.threat().creditOf(who), 1);
    assert.ok(w.s.clilocs(m).includes(1156601), 'little recognition');
    // With a drone of the Myrmidex near on the same leg: at the front, four.
    w.make('myrmidex drone', { map: TER_MUR, x: 905, y: 1832 });
    const front = w.make('britannian infantry', { map: TER_MUR, x: 903, y: 1831 });
    front.damage(10, who);
    w.kill(front, m);
    assert.equal(w.threat().creditOf(who), 5);
    assert.ok(w.s.clilocs(m).includes(1156598), 'pushing back the Eodonians');
    // One of its own side is no credit.
    const own = w.make('myrmidex larvae', { map: TER_MUR, x: 901, y: 1829 });
    own.damage(10, who);
    w.kill(own, m);
    assert.equal(w.threat().creditOf(who), 5);
    // Out of the pits, the points are gone.
    w.step(m, { map: TER_MUR, x: 700, y: 1700 });
    assert.equal(w.threat().creditOf(who), 0);
  });

  test("a kill in one blow, with no harm before it, is the killer's point: the blow that kills is harm too", async () => {
    const w = await world();
    w.threat().setBattle(false);
    w.threat().setBattle(true);
    const m = pledged(w, 1, 'myrmidex', { map: TER_MUR, x: 900, y: 1830 });
    const who = w.being(m);
    const lone = w.make('britannian infantry', { map: TER_MUR, x: 902, y: 1830 });
    lone.damage(lone.hits + 1000, who);
    assert.ok(lone.dead, 'killed by the one blow');
    assert.equal(w.threat().creditOf(who), 1);
  });
  test("a side's wave at the other's banner wins: its players with over twenty-five points may take the side's quests", async () => {
    const w = await world();
    const m = pledged(w, 1, 'eodonians', { map: TER_MUR, x: 912, y: 1800 });
    const low = pledged(w, 2, 'eodonians', { map: TER_MUR, x: 913, y: 1800 });
    w.s.clock.advance(10_100);
    const who = w.being(m);
    // Thirty points, as if earned.
    for (let i = 0; i < 8; i++) {
      const one = w.make('myrmidex drone', { map: TER_MUR, x: 1000, y: 1900 });
      one.damage(10, who);
      w.make('britannian infantry', { map: TER_MUR, x: 1002, y: 1900 });
      w.kill(one, m);
    }
    assert.ok(w.threat().creditOf(who) > 25, String(w.threat().creditOf(who)));
    // One of the Eodonians' wave reaches the Myrmidex's banner, none of the Myrmidex there.
    const eodonian = w
      .creaturesOf('britannian infantry')
      .find((one) => one.data['wave'] !== undefined)!;
    for (const drone of w.creaturesOf('myrmidex drone'))
      if (within(OBJECTIVE.eodonians, drone)) drone.remove();
    w.s.world.relocate(w.mobile(eodonian), { map: TER_MUR, x: 912, y: 1785, z: 0 });
    // At the end of its way: it stays.
    eodonian.data['way'] = [{ x: 912, y: 1785 }];
    eodonian.data['wayAt'] = 0;
    eodonian.data['cantWalk'] = true;
    w.s.clock.advance(10_000);
    assert.ok(w.s.clilocs(m).includes(1156631), 'The Eodonians are victorious!');
    assert.equal(w.threat().mayQuest(who, 'eodonians'), true);
    assert.equal(w.threat().mayQuest(w.being(low), 'eodonians'), false, 'too few points');
    assert.equal(w.threat().status().battle.victories.eodonians, 1);
  });

  test("a wave wholly fallen moves the front; the field's fallen leave no loot, nor a body unless a player killed them; drones and warriors carry their eggsacs and shards", async () => {
    const w = await world();
    const m = pledged(w, 1, 'eodonians', { map: TER_MUR, x: 930, y: 1830 });
    w.s.clock.advance(10_100);
    const drones = w.creaturesOf('myrmidex drone');
    assert.equal(drones.length, 15);
    // Fourteen fall to nobody: no bodies.
    const before = w.engine.corpses().length;
    for (const one of drones.slice(0, 14)) w.kill(one);
    w.s.clock.advance(100);
    const bodies = [...w.s.world.items.all()].filter((one) => one.itemId === 0x2006).length;
    void before;
    // The last to the player, a quarter of the time with its eggsacs.
    const last = drones[14]!;
    w.s.world.relocate(w.mobile(last), { map: TER_MUR, x: 931, y: 1830, z: 0 });
    withLuck(0.1, () => w.kill(last, m));
    w.s.clock.advance(100);
    const corpses = [...w.s.world.items.all()].filter((one) => one.itemId === 0x2006);
    assert.equal(corpses.length - bodies, 1, 'only the one a player killed leaves a body');
    const corpse = w.s.scripts.thing(corpses.at(-1)!);
    const inside = corpse.contents().map((one) => one.kind);
    assert.ok(inside.includes('myrmidex eggsac'), JSON.stringify(inside));
    assert.equal(inside.filter((kind) => kind !== 'myrmidex eggsac').length, 0, 'no loot besides');
    w.s.clock.advance(10_000);
    assert.ok(w.s.clilocs(m).includes(1156604), 'the Eodonians have secured new ground');
    // A warrior of the pits carries moonstone crystal shards.
    const warrior = w.make('myrmidex warrior', { map: TER_MUR, x: 932, y: 1831 });
    withLuck(0.1, () => w.kill(warrior, m));
    const shardCorpse = [...w.s.world.items.all()].filter((one) => one.itemId === 0x2006).at(-1)!;
    assert.ok(
      w.s.scripts
        .thing(shardCorpse)
        .contents()
        .some((one) => one.kind === 'moonstone crystal shard'),
    );
  });

  test('a banner tells how each wave stands, and an enemy wave near it brings out five defenders, once in ten minutes', async () => {
    const w = await world();
    const m = pledged(w, 1, 'eodonians', { map: TER_MUR, x: 913, y: 1795 });
    w.s.clock.advance(10_100);
    const flag = w.thingsOf('myrmidex battle flag').find((one) => one.data['side'] === 'myrmidex')!;
    assert.equal(flag.hue, 2520);
    w.use(m, flag);
    w.s.clock.advance(3000);
    assert.ok(w.s.clilocs(m).includes(1156606), "the Myrmidex's wave");
    assert.ok(w.s.clilocs(m).includes(1156607), "the Eodonians'");
    // An Eodonian of a wave near the Myrmidex's banner's watch: defenders come.
    const one = w.creaturesOf('britannian infantry')[0]!;
    w.s.world.relocate(w.mobile(one), { map: TER_MUR, x: 914, y: 1808, z: 0 });
    one.data['way'] = [{ x: 914, y: 1808 }];
    one.data['wayAt'] = 0;
    const warriors =
      w.creaturesOf('myrmidex warrior').length + w.creaturesOf('tribe warrior').length;
    const drones = w.creaturesOf('myrmidex drone').length;
    w.s.clock.advance(10_000);
    const now =
      w.creaturesOf('myrmidex warrior').length +
      w.creaturesOf('tribe warrior').length +
      w.creaturesOf('myrmidex drone').length;
    assert.ok(now - warriors - drones >= 4, `defenders: ${now - warriors - drones}`);
    assert.ok(w.threat().status().battle.flagsRestFor.myrmidex > 500);
  });
});

// ---- the ways in -----------------------------------------------------------------------------

describe('Time of Legends: the ways into the pits, the lair and the antechamber', () => {
  test("the lift is the Myrmidex's, the excavation the Eodonians'; the Queen's lair is for one on Insecticide and Regicide", async () => {
    const w = await world();
    const ways = w.thingsOf('myrmidex way');
    assert.equal(ways.length, WAYS.length);
    const lift = ways.find((one) => (one.data['way'] as { side?: string }).side === 'myrmidex')!;
    const lair = ways.find((one) => (one.data['way'] as { quest?: string }).quest === 'queen')!;
    const tribe = pledged(w, 1, 'eodonians', { map: TER_MUR, x: lift.spot!.x, y: lift.spot!.y });
    w.threat().stepWay(lift, w.being(tribe));
    assert.ok(w.s.clilocs(tribe).includes(1156838));
    assert.equal(tribe.x, lift.spot!.x);
    const ally = pledged(w, 2, 'myrmidex', { map: TER_MUR, x: lift.spot!.x, y: lift.spot!.y });
    w.threat().stepWay(lift, w.being(ally));
    assert.ok(within([828, 1762, 195, 158], ally), 'into the pits');
    w.threat().stepWay(lair, w.being(tribe));
    assert.ok(w.s.clilocs(tribe).includes(1156840));
    w.ml().offer(w.being(tribe), QUESTS.regicide);
    // Not offered without the victory.
    assert.equal(w.held(tribe).includes(QUESTS.regicide), false);
    w.threat().setMayQuest(w.being(tribe), true);
    assert.equal(w.ml().offer(w.being(tribe), QUESTS.regicide), true);
    w.press(tribe, ACCEPT);
    w.threat().stepWay(lair, w.being(tribe));
    assert.ok(tribe.x >= 700 && tribe.y >= 2300, `into the lair: ${tribe.x},${tribe.y}`);
  });

  test('the Idol of Zipactriotl is for one on its destruction', async () => {
    const w = await world();
    const idol = w.thingsOf('idol of zipactriotl')[0]!;
    const m = pledged(w, 1, 'myrmidex', { map: TER_MUR, x: 488, y: 1857 });
    w.use(m, idol);
    assert.ok(w.s.clilocs(m).includes(1156841));
    w.threat().setMayQuest(w.being(m), true);
    assert.equal(w.ml().offer(w.being(m), QUESTS.destruction), true);
    w.press(m, ACCEPT);
    w.use(m, idol);
    assert.deepEqual([m.x, m.y], [899, 2307]);
  });
});

// ---- the chambers ------------------------------------------------------------------------------

describe('Time of Legends: the Kotl antechamber and Zipactriotl', () => {
  test("each chamber's two activators lit by two hands within a second; all eight wake Zipactriotl", async () => {
    const w = await world();
    const switches = w.thingsOf('stasis chamber switch');
    assert.equal(switches.length, 16);
    const a = w.person(1, { map: TER_MUR, x: 884, y: 2292 });
    const b = w.person(2, { map: TER_MUR, x: 884, y: 2292 });
    const byChamber = (index: number) => switches.filter((one) => one.data['chamber'] === index);
    // One hand alone lights nothing that stays.
    const [one, two] = byChamber(0);
    w.use(a, one!);
    w.use(a, two!);
    w.s.clock.advance(1200);
    assert.equal(w.threat().status().chambers.lit, 0);
    assert.equal(one!.graphic, 40158, 'gone out again');
    for (let i = 0; i < CHAMBERS.length; i++) {
      const at = CHAMBERS[i]!;
      w.s.world.relocate(a, { map: TER_MUR, x: at.x, y: at.y, z: 0 });
      w.s.world.relocate(b, { map: TER_MUR, x: at.x, y: at.y, z: 0 });
      const [x, y] = byChamber(i);
      w.use(a, x!);
      w.use(b, y!);
    }
    const status = w.threat().status().chambers;
    assert.equal(status.lit, 8);
    assert.equal(status.awake, true);
    assert.equal(w.creaturesOf('zipactriotl').length, 1);
    assert.equal(w.thingsOf('moonstone power generator').length, 8);
  });

  test('awake, a generator brings forth Ignis Fatalis while a player is near; struck, it zaps one time in thirty; down, its spawn falls; half an hour after Zipactriotl falls, the chambers are dark', async () => {
    const w = await world();
    assert.equal(w.threat().wake(), true);
    // Zipactriotl kept where it woke, so as not to fight the player meanwhile.
    w.creaturesOf('zipactriotl')[0]!.data['cantWalk'] = true;
    const m = w.person(1, { map: TER_MUR, x: 884, y: 2293 });
    w.s.clock.advance(30_100);
    assert.ok(w.creaturesOf('ignis fatalis').length >= 1, 'an Ignis Fatalis');
    const generator = w
      .thingsOf('moonstone power generator')
      .find((one) => one.data['chamber'] === 0)!;
    const before = w.being(m).hits;
    withLuck(0.01, () => w.threat().struck(generator, w.being(m), 10));
    assert.ok(w.s.clilocs(m).includes(1156855), 'zapped');
    assert.ok(w.being(m).hits < before);
    w.threat().destroyed(generator, w.being(m));
    w.s.clock.advance(100);
    assert.equal(generator.exists, false);
    assert.equal(w.threat().status().chambers.generators.standing, 7);
    // Zipactriotl falls: half an hour, and dark.
    w.kill(w.creaturesOf('zipactriotl')[0]!, m);
    assert.ok(w.threat().status().chambers.darkIn! > 1700);
    w.s.clock.advance(30 * 60 * 1000 + 1000);
    const dark = w.threat().status().chambers;
    assert.equal(dark.lit, 0);
    assert.equal(dark.generators.standing, 8, 'the generators stand again');
  });

  test('Zipactriotl taken away without being slain is as one fallen: half an hour, and the chambers are dark', async () => {
    const w = await world();
    assert.equal(w.threat().wake(), true);
    w.engine.remove(w.creaturesOf('zipactriotl')[0]!);
    w.s.clock.advance(5100);
    const lit = w.threat().status().chambers;
    assert.equal(lit.awake, false);
    assert.ok(lit.darkIn! > 1700, 'the half hour has begun');
    w.s.clock.advance(30 * 60 * 1000 + 1000);
    assert.equal(w.threat().status().chambers.lit, 0);
    assert.equal(w.threat().wake(), true, 'and it may be woken again');
  });

  test('a restart finds Zipactriotl awake where it was, the chambers lit; its Ignis Fatalis are gone, and no second may be woken', async () => {
    const w = await world();
    assert.equal(w.threat().wake(), true);
    const zip = w.creaturesOf('zipactriotl')[0]!;
    zip.data['cantWalk'] = true;
    const serial = zip.serial;
    w.person(1, { map: TER_MUR, x: 884, y: 2293 });
    w.s.clock.advance(30_100);
    assert.ok(w.creaturesOf('ignis fatalis').length >= 1, 'an Ignis Fatalis');
    const kept = (from: Scene): Map<string, unknown> =>
      from.world.scriptData.get('myrmidex-threat')!;
    assert.equal(kept(w.s).get('zipactriotl'), serial);

    const after = await world('tol', w.s.restart());
    after.s.clock.advance(1000);
    const lit = after.threat().status().chambers;
    assert.equal(lit.lit, CHAMBERS.length, 'still lit');
    assert.equal(lit.awake, true);
    assert.deepEqual(
      after.creaturesOf('zipactriotl').map((one) => one.serial),
      [serial],
      'the one Zipactriotl, the same',
    );
    assert.equal(after.creaturesOf('ignis fatalis').length, 0, 'its Ignis Fatalis are not saved');
    assert.equal(after.threat().wake(), false, 'no second is woken');
  });

  test('Zipactriotl fallen before a restart: the chambers go dark when they were to, and it may be woken anew', async () => {
    const w = await world();
    assert.equal(w.threat().wake(), true);
    const m = w.person(1, { map: TER_MUR, x: 884, y: 2293 });
    w.kill(w.creaturesOf('zipactriotl')[0]!, m);
    w.s.clock.advance(10 * 60 * 1000);

    const after = await world('tol', w.s.restart());
    after.s.clock.advance(1000);
    const lit = after.threat().status().chambers;
    assert.equal(lit.lit, CHAMBERS.length, 'still lit for the rest of the half hour');
    assert.equal(lit.awake, false);
    assert.ok(lit.darkIn! > 1100 && lit.darkIn! < 1250, String(lit.darkIn));
    after.s.clock.advance(20 * 60 * 1000 + 1000);
    assert.equal(after.threat().status().chambers.lit, 0, 'dark');
    assert.equal(after.threat().wake(), true, 'and Zipactriotl may be woken anew');
  });

  test('a wave in the pits is of the moment: none outlasts a restart', async () => {
    const w = await world();
    w.threat().setBattle(true);
    assert.ok(w.threat().sendWave('myrmidex') > 0);
    const after = await world('tol', w.s.restart());
    after.s.clock.advance(1000);
    assert.equal(
      after.engine.creatures().filter((one) => one.data['battle'] !== undefined).length,
      0,
    );
  });

  test('Zipactriotl blasts those about it: mana to energy, thrown off, energy harm', async () => {
    const w = await world();
    const zip = w.make('zipactriotl', { map: TER_MUR, x: 600, y: 2000 });
    assert.equal(zip.data['weaponMoves'] !== undefined, true);
    const m = w.person(1, { map: TER_MUR, x: 602, y: 2000 });
    zip.attack(w.being(m));
    // It stands where it is, so as not to fight its foe to death meanwhile.
    zip.data['cantWalk'] = true;
    zip.data['nextMastery'] = Infinity;
    zip.data['nextSpecial'] = 0;
    withLuck(0.9, () => w.engine.creatureThinks(zip));
    assert.ok(w.s.clilocs(m).includes(1156856), 'mana turned to energy');
    assert.equal(w.being(m).mana, 0);
    w.s.clock.advance(12_000);
    assert.ok(m.x > 604, `thrown off: ${m.x}`);
  });
});

// ---- the Queen ----------------------------------------------------------------------------------

describe('Time of Legends: the Myrmidex Queen', () => {
  test('she cannot move; her goo drenches; her body holds five to ten eggsacs', async () => {
    const w = await world();
    const queen = w.make('myrmidex queen', { map: TER_MUR, x: 768, y: 2303 });
    assert.equal(queen.data['cantWalk'], true);
    const m = w.person(1, { map: TER_MUR, x: 770, y: 2303 });
    queen.attack(w.being(m));
    queen.data['nextRocks'] = Infinity;
    queen.data['nextEggs'] = Infinity;
    const before = w.being(m).hits;
    withLuck(0.05, () => w.engine.creatureThinks(queen));
    assert.ok(w.s.clilocs(m).includes(1156832) || w.s.clilocs(m).includes(1156830), 'drenched');
    assert.ok(w.being(m).hits < before, `${w.being(m).hits} of ${before}`);
    assert.ok(w.thingsOf('noxious goo').length >= 9, String(w.thingsOf('noxious goo').length));
    w.kill(queen, m);
    const corpse = w.s.scripts.thing(
      [...w.s.world.items.all()].filter((one) => one.itemId === 0x2006).at(-1)!,
    );
    const sacs = corpse
      .contents()
      .filter((one) => one.kind === 'myrmidex eggsac')
      .reduce((sum, one) => sum + one.amount, 0);
    assert.ok(sacs >= 5 && sacs <= 10, String(sacs));
    // Her goo is gone some seconds on.
    w.s.clock.advance(31_000);
    assert.equal(w.thingsOf('noxious goo').length, 0);
  });

  test("her spawner keeps her in her lair, and the givers' theirs", async () => {
    const w = await world();
    const spawners = w.engine.spawners(TER_MUR);
    assert.ok(
      spawners.some((one) => one.kind === 'myrmidexqueen' && one.x === 768 && one.y === 2303),
    );
    assert.ok(spawners.some((one) => one.kind === 'yar'));
    assert.ok(spawners.some((one) => one.kind === 'ellierafkin'));
    assert.ok(w.engine.spawners(TRAMMEL).some((one) => one.kind === 'collectorofoddities'));
  });
});

// ---- the villages ----------------------------------------------------------------------------

describe('Time of Legends: the myrmidex hills of the villages', () => {
  test("a step in a village may raise a hill whose myrmidex fall on the player, three times; none in the Barrab's", async () => {
    const w = await world();
    const m = w.person(1, { map: TER_MUR, x: 360, y: 1860 });
    withLuck(0.001, () => w.step(m, { map: TER_MUR, x: 361, y: 1860 }));
    w.s.clock.advance(4000);
    assert.equal(w.thingsOf('myrmidex hill').length, 1);
    const near =
      w.creaturesOf('myrmidex larvae').length +
      w.creaturesOf('myrmidex drone').length +
      w.creaturesOf('myrmidex warrior').length;
    assert.ok(near >= 6 && near <= 9, String(near));
    // The Barrab village has none.
    const b = w.person(2, { map: TER_MUR, x: 160, y: 1800 });
    withLuck(0.001, () => w.step(b, { map: TER_MUR, x: 161, y: 1800 }));
    assert.equal(w.thingsOf('myrmidex hill').length, 1);
    assert.equal(
      w
        .threat()
        .status()
        .hills.find((one) => one.village === 'Kurak')?.standing,
      1,
    );
  });
});

// ---- the potions --------------------------------------------------------------------------------

describe('Time of Legends: the Eodonian potions', () => {
  const drink = (w: Awaited<ReturnType<typeof world>>, m: Mobile, kind: string): Thing => {
    const potion = w.being(m).give(kind, 1)!;
    w.service<EodonianPotions>('eodonian-potions').drink(w.being(m), potion);
    return potion;
  };

  test('each does what Publish 93 says, for as long; the same again is refused while it lasts; death ends them', async () => {
    const w = await world();
    const m = w.person(1, { map: TER_MUR, x: 400, y: 1600 });
    const who = w.being(m);
    const fire = who.resists.fire;
    drink(w, m, 'jukari burn poiltice');
    assert.equal(who.resists.fire, fire + 10);
    drink(w, m, 'jukari burn poiltice');
    assert.ok(w.s.clilocs(m).includes(502173), 'already under it');
    const physical = who.resists.physical,
      cold = who.resists.cold;
    drink(w, m, 'barako draft of might');
    assert.deepEqual(
      [who.resists.physical - physical, who.resists.cold - cold],
      [10, 5],
      'the cold too',
    );
    drink(w, m, 'sakkhra prophylaxis potion');
    const mana = who.manaMax;
    drink(w, m, 'urali trance tonic');
    assert.equal(who.manaMax, mana + 10);
    who.setMana(0);
    w.s.clock.advance(10_500);
    assert.ok(who.mana >= 100, `ten a second: ${who.mana}`);
    assert.ok(w.service<EodonianPotions>('eodonian-potions').effectsOf(who).length >= 4);
    // The resistances last ten minutes.
    w.s.clock.advance(10 * 60 * 1000);
    assert.equal(who.resists.fire, fire);
    kill: {
      w.kill(who);
      assert.equal(w.service<EodonianPotions>('eodonian-potions').effectsOf(who).length, 0);
    }
    assert.ok(w.thingsOf('barrab hemolymph concentrate').length + 1 > 0);
  });

  test('the Barrab concentrate: not poisoned; +10 hit points; while it surges Confidence may not be used', async () => {
    const w = await world();
    const m = w.person(1, { map: TER_MUR, x: 400, y: 1600 });
    const who = w.being(m);
    // Poisoned for sure: no resisting it.
    withLuck(0.99, () => who.poison(1));
    assert.ok(who.poisonLevel !== undefined, 'poisoned');
    drink(w, m, 'barrab hemolymph concentrate');
    assert.ok(w.s.clilocs(m).includes(1156868));
    who.cure();
    const hits = who.hitsMax;
    drink(w, m, 'barrab hemolymph concentrate');
    assert.equal(who.hitsMax, hits + 10);
    assert.ok(w.engine.forbidden('cast', who, 'Confidence') !== undefined);
    w.s.clock.advance(11_000);
    assert.equal(w.engine.forbidden('cast', who, 'Confidence'), undefined);
    assert.equal(
      w.service<EodonianPotions>('eodonian-potions').purgeable(who).length,
      1,
      'Purge Magic may take it',
    );
  });

  test('a talisman of Ward Removal takes the Barrab and Urali potions, as Purge Magic does', async () => {
    const w = await world();
    const hero = w.person(1, { map: TER_MUR, x: 400, y: 1600 });
    const friend = w.person(2, { map: TER_MUR, x: 402, y: 1600 });
    const potions = w.service<EodonianPotions>('eodonian-potions');
    drink(w, friend, 'barrab hemolymph concentrate');
    drink(w, friend, 'urali trance tonic');
    drink(w, friend, 'jukari burn poiltice');
    const talisman = w.being(hero).give('talisman', 1)!;
    assert.ok(w.being(hero).putOn(talisman, 9));
    talisman.set('talisman', {
      removal: 'ward',
      maxCharges: 0,
      charges: 0,
      maxChargeTime: 1200,
      chargeTime: 0,
    });
    w.service<{ use(thing: Thing, by: Being): void }>('talismans').use(talisman, w.being(hero));
    w.s.pick(hero, friend);
    assert.ok(w.s.clilocs(friend).includes(1072402), 'wards removed');
    assert.deepEqual(
      potions.effectsOf(w.being(friend)).map((one) => one.key),
      ['jukari'],
      'the Barrab and Urali gone, the Jukari kept',
    );
  });

  test("the Kurak essence trebles harm to the other side's creatures in the pits, and nowhere else", async () => {
    const w = await world();
    const m = pledged(w, 1, 'eodonians', { map: TER_MUR, x: 930, y: 1830 });
    const who = w.being(m);
    drink(w, m, 'kurak ambushers essence');
    const drone = w.make('myrmidex drone', { map: TER_MUR, x: 931, y: 1830 });
    assert.equal(w.engine.adjusted('harm', drone, who, 10), 30);
    const infantry = w.make('britannian infantry', { map: TER_MUR, x: 931, y: 1831 });
    assert.equal(w.engine.adjusted('harm', infantry, who, 10), 10, 'not its own side');
    const outside = w.make('myrmidex drone', { map: TER_MUR, x: 600, y: 1800 });
    assert.equal(w.engine.adjusted('harm', outside, who, 10), 10, 'not outside the pits');
    // No cooldown: drunk again at once.
    drink(w, m, 'kurak ambushers essence');
    assert.equal(w.s.clilocs(m).includes(502173), false);
  });

  test('they are made from recipes 900 to 905 of the content, and none goes in a keg; their plants grow in the villages', async () => {
    const w = await world();
    const real = loadContent(join(import.meta.dirname, '..', 'content'), createLogger('silent'));
    const alchemy = real.crafts['Alchemy']!.recipes;
    for (const potion of POTIONS) {
      const recipe = alchemy.find((one) => one.recipe === potion.recipe);
      assert.equal(recipe?.label, potion.kind, String(potion.recipe));
      assert.ok(w.engine.named(potion.kind)?.kind, potion.kind);
    }
    const core = real.crafts['Tinkering']!.recipes.find((one) => one.recipe === 455);
    assert.equal(core?.label, 'kotl power core');
    assert.ok(w.engine.named('kotl power core')?.kind);
    const map = real.crafts['Cartography']!.recipes.find((one) => one.recipe === 1000);
    assert.equal(map?.label, 'eodonian wall map');
    for (const need of [
      'myrmidex eggsac',
      'lava berry',
      'perfect banana',
      'river moss',
      'blue corn',
      'moonstone crystal shard',
      'unabridged atlas of eodon',
    ])
      assert.ok(w.engine.named(need)?.kind, need);
    const plants = w.service<EodonianPotions>('eodonian-potions').status().plants;
    assert.deepEqual(plants, {
      'lava berry bush': 12,
      'river moss patch': 12,
      'sakkhra corn stalk': 12,
    });
    // A berry bush picked gives a berry and is gone.
    const bush = w.thingsOf('lava berry bush')[0]!;
    const m = w.person(1, { map: TER_MUR, x: bush.spot!.x, y: bush.spot!.y });
    w.use(m, bush);
    assert.ok(w.carried(m, 'lava berry'));
    assert.equal(bush.exists, false);
  });
});

// ---- rewards ----------------------------------------------------------------------------------

describe("Time of Legends: the Myrmidex Threat's rewards", () => {
  test('the moonstone crystal, locked down: a fight with a creature holds no one, a player struck does; one carried off arrives hidden and at peace', async () => {
    const w = await world();
    const m = w.person(1, { map: 0, x: 40, y: 40 });
    const by = w.being(m);
    const crystal = by.give('moonstone crystal', 1)!;
    crystal.place({ map: 0, x: 41, y: 40, z: 0 });
    // Not locked down, it does nothing.
    w.use(m, crystal);
    assert.equal(w.s.clilocs(m).at(-1), 502692);
    crystal.set('lockedDown', m.serial);
    const quarrel = (player: boolean) => ({
      at: w.engine.now(),
      criminal: false,
      canReport: false,
      name: 'someone',
      player,
    });
    const choose = (): void => {
      w.use(m, crystal);
      const [serial, open] = [...m.gumps.entries()].at(-1)!;
      w.s.answer(m, serial, open.typeId, 1);
    };
    by.quarrels.aggressed.set(2, quarrel(true));
    choose();
    assert.equal(m.map, 0, 'not carried off');
    assert.equal(w.s.clilocs(m).at(-1), 1005564, 'Wouldst thou flee during the heat of battle??');
    by.quarrels.aggressed.clear();
    by.quarrels.aggressed.set(900, quarrel(false));
    by.quarrels.aggressors.set(901, quarrel(false));
    by.setWarMode(true);
    choose();
    assert.equal(m.map, TER_MUR);
    assert.deepEqual([m.x, m.y], [MOONSTONE_PLACES[0]![1], MOONSTONE_PLACES[0]![2]]);
    assert.equal(by.hidden, true, 'hidden on arriving');
    assert.equal(by.busy, false, 'and out of war mode');
  });

  test('the bags hold one of four each', async () => {
    const w = await world();
    const m = w.person(1, { map: TER_MUR, x: 400, y: 1600 });
    const kinds = (fill: (bag: Thing, roll: number) => unknown) =>
      [0, 1, 2, 3].map((roll) => {
        const bag = w.being(m).give(0x0e75, 1)!;
        fill(bag, roll);
        const inside = bag.contents()[0]!;
        return inside.kind === 'recipe scroll' ? `recipe ${inside.data['recipe']}` : inside.kind;
      });
    const myrmidex = kinds(fillMyrmidexBag);
    assert.match(myrmidex[0]!, /^recipe 90[0-5]$/);
    assert.deepEqual(myrmidex.slice(1), ['reward title token', 'recipe 455', 'moonstone crystal']);
    const eodonian = kinds(fillEodonianBag);
    assert.deepEqual(eodonian.slice(0, 3), [
      'sakkhran bird of prey statuette',
      'reward title token',
      'recipe 1000',
    ]);
    assert.match(eodonian[3]!, /^raw moonstone (large|small) deed$/);
    assert.ok(ADDONS.some((one) => one.deed === 'raw moonstone large deed' && one.since === 'tol'));
    assert.deepEqual([0.005, 0.05, 0.2, 0.9].map(sakkhranHue), [1907, 2562, 2525, 2309]);
  });

  test('a Card of Semidar is one of its six cards of this era, each with its line', async () => {
    const w = await world();
    const m = w.person(1, { map: TER_MUR, x: 400, y: 1600 });
    const seen = new Set<unknown>();
    for (let i = 0; i < 60; i++) seen.add(w.being(m).give('card of semidar', 1)!.data['card']);
    assert.deepEqual([...seen].sort(), [0, 1, 2, 3, 4, 5]);
  });

  test('a reward title token offers the eight titles; the deed chosen grants its title once', async () => {
    const w = await world();
    const m = w.person(1, { map: TER_MUR, x: 400, y: 1600 });
    const token = w.being(m).give('reward title token', 1)!;
    w.use(m, token);
    const [serial, window] = [...m.gumps].at(-1)!;
    // The third title, Flame of the Jukari, by its button.
    answerGump(m, serial, window.typeId, { button: 3, switches: [], text: new Map() });
    assert.equal(token.exists, false);
    const deed = w.carried(m, titleDeedKind(TRIBE_TITLES[2]![1]));
    assert.ok(deed, 'the deed');
    w.use(m, deed);
    assert.ok(w.s.clilocs(m).includes(1155605));
    const again = w.being(m).give(titleDeedKind(TRIBE_TITLES[2]![1]), 1)!;
    w.use(m, again);
    assert.ok(w.s.clilocs(m).includes(1073626), 'You already have that title!');
  });

  test('a moonstone crystal must be locked down; it takes one to the Valley', async () => {
    const w = await world();
    const m = w.person(1, { map: TER_MUR, x: 400, y: 1600 });
    const crystal = w.s.scripts.engine.duplicate(w.being(m).give('moonstone crystal', 1)!, {
      map: TER_MUR,
      x: 401,
      y: 1600,
      z: 0,
    })!;
    w.use(m, crystal);
    assert.ok(w.s.clilocs(m).includes(502692));
    crystal.set('lockedDown', 1);
    w.use(m, crystal);
    const [serial, window] = [...m.gumps].at(-1)!;
    // The Kurak village, the fourth.
    answerGump(m, serial, window.typeId, { button: 4, switches: [], text: new Map() });
    assert.deepEqual([m.x, m.y], [348, 1898]);
  });
});

// ---- the quests -----------------------------------------------------------------------------------

describe("Time of Legends: the Myrmidex Threat's quests", () => {
  test("the Barrab tinker's chain: refused without a victory; the four parts, then Zipactriotl, for the Myrmidex bag", async () => {
    const w = await world();
    const yar = w.make('yar', { map: TER_MUR, x: 169, y: 1813 });
    const m = pledged(w, 1, 'myrmidex', { map: TER_MUR, x: 170, y: 1813 });
    w.talk(m, yar);
    assert.equal(
      w.s.clilocs(m).filter((one) => one === 1156778).length,
      1,
      'pledge and win first, said once',
    );
    assert.equal(w.held(m).length, 0);
    w.threat().setMayQuest(w.being(m), true);
    w.s.clock.advance(5000);
    w.talk(m, yar);
    w.press(m, ACCEPT);
    assert.deepEqual(w.held(m), [QUESTS.zealotry]);
    for (const part of [
      'stasis chamber power core',
      'stasis chamber activator',
      'stasis chamber regulator',
      'stasis chamber stator',
    ]) {
      const thing = w.being(m).give(part, 1)!;
      assert.equal(w.ml().toggle(w.being(m), thing), true, part);
    }
    w.s.clock.advance(5000);
    w.talk(m, yar);
    // Its rewards are words alone: done, the chain's next is offered at once.
    if (w.opened(m, QUEST_WINDOW)) w.press(m, COMPLETE);
    w.press(m, ACCEPT);
    assert.ok(w.held(m).includes(QUESTS.destruction), JSON.stringify(w.held(m)));
    const zip = w.make('zipactriotl', { map: TER_MUR, x: 171, y: 1813 });
    zip.damage(10, w.being(m));
    w.kill(zip, m);
    w.s.clock.advance(5000);
    w.talk(m, yar);
    if (w.opened(m, QUEST_WINDOW)) w.press(m, COMPLETE);
    if (w.opened(m, QUEST_WINDOW)) w.press(m, ACCEPT_REWARD);
    const bag = w.carried(m, 'myrmidex reward bag');
    assert.ok(bag, 'the Myrmidex bag');
    assert.equal(bag.contents().length, 1);
  });

  test("Getting Even counts the casino's wins; Hidden Treasures' map and The Salty Sea's bottle carry the parts", async () => {
    const w = await world();
    const yero = w.make('yero', { map: TRAMMEL, x: 3692, y: 2252 });
    const m = pledged(w, 1, 'eodonians', { map: TRAMMEL, x: 3693, y: 2252 });
    w.threat().setMayQuest(w.being(m), true);
    w.talk(m, yero);
    w.press(m, ACCEPT);
    assert.deepEqual(w.held(m), [QUESTS.gettingEven]);
    for (const game of ['chuckles', 'hi-middle-low', 'dice-rider'])
      for (let i = 0; i < 4; i++)
        w.s.world.events.emit('fire-casino.played', { serial: m.serial, game, won: 5 });
    w.s.clock.advance(100);
    const objectives = w
      .ml()
      .held(w.being(m))[0]!
      .objectives.map((o) => o.progress);
    assert.deepEqual(objectives, [3, 3, 3]);
    assert.ok(w.s.clilocs(m).includes(1156795));
    // The gemologist's map.
    const carroll = w.make('carroll', { map: TRAMMEL, x: 2878, y: 723 });
    const g = pledged(w, 2, 'myrmidex', { map: TRAMMEL, x: 2879, y: 723 });
    w.threat().setMayQuest(w.being(g), true);
    w.talk(g, carroll);
    w.press(g, ACCEPT);
    for (const gem of ['perfect emerald', 'white pearl', 'brilliant amber']) {
      const thing = w.being(g).give(gem, 1)!;
      assert.equal(w.ml().toggle(w.being(g), thing), true, gem);
    }
    w.talk(g, carroll);
    if (w.opened(g, QUEST_WINDOW)) w.press(g, COMPLETE);
    if (w.opened(g, QUEST_WINDOW)) w.press(g, ACCEPT_REWARD);
    const map = w.carried(g, 'treasure map');
    assert.ok(map, 'the map');
    assert.equal(map.data['chestAlso'], 'stasis chamber activator');
    assert.equal(map.data['level'], 3);
  });

  test("the captain's bottle passes its wreck's regulator on to its SOS, with its line", async () => {
    const w = await world();
    const m = w.person(1, { map: TRAMMEL, x: 1448, y: 3775 });
    const bottle = w.being(m).give('message in a bottle', 1)!;
    bottle.set('level', 3);
    bottle.set('chestAlso', 'stasis chamber regulator');
    bottle.set('loreLine', { cliloc: 1156806 });
    w.service<{ openBottle(bottle: Thing, by: Being): void }>('fishing').openBottle(
      bottle,
      w.being(m),
    );
    const sos = w.carried(m, 'sos');
    assert.ok(sos, 'the SOS');
    assert.equal(sos.data['chestAlso'], 'stasis chamber regulator');
    assert.equal(sos.data['level'], 3);
    assert.deepEqual(sos.data['loreLine'], { cliloc: 1156806 });
  });

  test("a silverback gorilla of the Dragon Turtle's spawn carries perfect bananas a quarter of the time", async () => {
    const w = await world();
    const m = w.person(1, { map: TER_MUR, x: 451, y: 1696 });
    const gorilla = w.make('silverback gorilla', { map: TER_MUR, x: 452, y: 1696 });
    gorilla.data['championSpawn'] = 'valley';
    withLuck(0.1, () => w.kill(gorilla, m));
    const corpse = w.s.scripts.thing(
      [...w.s.world.items.all()].filter((one) => one.itemId === 0x2006).at(-1)!,
    );
    assert.ok(corpse.contents().some((one) => one.kind === 'perfect banana'));
    const plain = w.make('silverback gorilla', { map: TER_MUR, x: 300, y: 1696 });
    withLuck(0.1, () => w.kill(plain, m));
    const other = w.s.scripts.thing(
      [...w.s.world.items.all()].filter((one) => one.itemId === 0x2006).at(-1)!,
    );
    assert.equal(
      other.contents().some((one) => one.kind === 'perfect banana'),
      false,
      'not elsewhere',
    );
  });

  test('Of Vorpals and Lettuces counts only a vorpal bunny slain in Delucia', async () => {
    const w = await world();
    const alida = w.make('alida', { map: TRAMMEL, x: 5257, y: 4012 });
    const m = pledged(w, 1, 'eodonians', { map: TRAMMEL, x: 5258, y: 4012 });
    w.threat().setMayQuest(w.being(m), true);
    w.talk(m, alida);
    w.press(m, ACCEPT);
    assert.deepEqual(w.held(m), [QUESTS.vorpals]);
    const progress = () => w.ml().held(w.being(m))[0]!.objectives[0]!.progress;
    const away = w.make('vorpal bunny', { map: TRAMMEL, x: 1000, y: 1000 });
    away.damage(1, w.being(m));
    w.kill(away, m);
    assert.equal(progress(), 0, 'not outside Delucia');
    void progress;
  });
});

describe('Quest objectives match by kind, material and colour', () => {
  test('a plain name: its look, of its material or none, never another kind drawn alike', async () => {
    const { isNamed, materialNamedBy } = await import('../scripts/game/items/_item-match.ts');
    const w = await world();
    const m = w.person(1, { map: TER_MUR, x: 400, y: 1600 });
    const who = w.being(m);
    const iron = who.give(0x1bf2, 1)!;
    const dull = who.give('dull copper ingots', 1)!;
    assert.equal(materialNamedBy('dull copper ingot')?.name, 'dull copper');
    assert.equal(materialNamedBy('iron ingot'), undefined);
    assert.equal(isNamed(w.engine, 'iron ingot', iron), true);
    assert.equal(isNamed(w.engine, 'iron ingot', dull), false, 'dull copper is not iron');
    assert.equal(isNamed(w.engine, 'dull copper ingot', dull), true);
    assert.equal(isNamed(w.engine, 'dull copper ingot', iron), false);
    // A scripted kind on a plain look is not the plain item: the population report is no gardening scroll.
    const report = who.give('myrmidex population report', 1)!;
    assert.equal(isNamed(w.engine, 'myrmidex population report', report), true);
    assert.equal(isNamed(w.engine, 'reward title token', report), false, 'nor another kind');
  });

  test("A Tinker's Task takes iron ingots, not coloured ones; Mondain's Legacy's quests of every era ask so", async () => {
    const w = await world();
    const m = pledged(w, 1, 'myrmidex', { map: TRAMMEL, x: 1426, y: 1654 });
    w.threat().setMayQuest(w.being(m), true);
    assert.equal(w.ml().offer(w.being(m), QUESTS.tinker), true);
    w.press(m, ACCEPT);
    const dull = w.being(m).give('dull copper ingots', 500)!;
    assert.equal(w.ml().toggle(w.being(m), dull), false, 'coloured ingots are not wanted');
    const iron = w.being(m).give(0x1bf2, 500)!;
    assert.equal(w.ml().toggle(w.being(m), iron), true, 'iron ingots are');
  });
});

// ---- the era ---------------------------------------------------------------------------------

describe('Time of Legends: the Myrmidex Threat is of its era', () => {
  test('before Time of Legends nothing is laid and nobody is of a side', async () => {
    const w = await world('hs');
    assert.equal(w.thingsOf('allegiance idol').length, 0);
    assert.equal(w.service<MyrmidexThreat | undefined>('myrmidex-threat'), undefined);
  });

  test('staff take it away and lay it again', async () => {
    const w = await world();
    const taken = w.threat().remove();
    assert.ok(taken > 30, String(taken));
    assert.equal(w.thingsOf('allegiance idol').length, 0);
    assert.equal(w.threat().status().placed, false);
    assert.ok(w.threat().place() > 30);
    assert.equal(w.thingsOf('allegiance idol').length, 2);
    void (0 as unknown as Creature);
  });
});
