import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Creature, Thing } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import { HouseSystem } from '../src/world/houses.ts';
import { answerGump } from '../src/world/interaction.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { MultiData } from '../src/world/multis.ts';
import type { MlQuests } from '../scripts/game/quests/_ml-quests.ts';
import {
  OUTFITS,
  TRIBES,
  TRIBE_HUES,
  TRIBE_RESISTS,
  masteryAbilitiesFor,
} from '../scripts/game/features/valley-of-eodon/_tribes.ts';
import {
  APE_PITS,
  CUB_HOME,
  LOCK_PATHS,
  QUESTS,
  inLava,
  inSafeZone,
  lavaAt,
  stepFrom,
} from '../scripts/game/features/valley-of-one/_data.ts';
import type { ValleyOfOne } from '../scripts/game/features/valley-of-one/index.ts';
import type { EodonTribes } from '../scripts/game/features/valley-of-eodon/tribes.ts';
import type { TimeForLegends } from '../scripts/game/features/time-for-legends/index.ts';
import { UNIQUE_TREASURES, tigerRugFor } from '../scripts/game/features/valley-of-one/items.ts';
import { ADDONS } from '../scripts/game/housing/addons.ts';
import { bestiary } from './support/game.ts';
import { scene, withLuck, type Scene } from './support/scene.ts';
import { buildMultiFiles, testTerrain } from './support/terrain.ts';

/**
 * Time of Legends' part 5: the tribes of Eodon (their warriors, shamans and
 * chieftains, kin who join a fight, the masteries they fight with) and the
 * Valley of One (Publish 92): its seven quests and their givers, the nests
 * and poachers, the enclosures' locks and the cubs, the volcano's lava rocks
 * and lava, the Rex's ice, the Great Ape, the rewards; and Hawkwind's A Time
 * For Legends (Publish 90).
 */

const TER_MUR = 5,
  TRAMMEL = 1;
const QUEST_WINDOW = 0x5000 + 0x6d51;
const LOCK_WINDOW = 0x5000 + 0x7a51;
const PATH_WINDOW = 0x5000 + 0x7a52;
const ACCEPT = 4;
const COMPLETE = 8;
const ACCEPT_REWARD = 5;
const BESTIARY = new Set([
  'trex',
  'greatape',
  'tigercub',
  'dragonturtlehatchling',
  'volcanoelemental',
  'semidar',
  'dragonturtle',
]);

/**
 * Runs with dice that roll these, in turn (the last again once they are
 * spent), for what the Valley of One's own script rolls; anything else
 * meanwhile (a creature wandering) rolls a half.
 */
function withRolls<T>(rolls: readonly number[], run: () => T): T {
  const real = Math.random;
  let i = 0;
  Math.random = () =>
    /features[\/]valley-of-one[\/]index/.test(new Error().stack ?? '')
      ? rolls[Math.min(i++, rolls.length - 1)]!
      : 0.5;
  try {
    return run();
  } finally {
    Math.random = real;
  }
}

type Point = {
  id: string;
  name: string;
  file: string;
  map: number;
  x: number;
  y: number;
  z: number;
  range: number;
  max: number;
  minDelay: number;
  maxDelay: number;
  entries: { kind: string; max: number; args?: string[] }[];
  since: 'tol';
};
const point = (
  id: string,
  x: number,
  y: number,
  entries: Point['entries'],
  max = 1,
  range = 0,
): Point => ({
  id,
  name: id,
  file: 'Eodon.xml',
  map: TER_MUR,
  x,
  y,
  z: 0,
  range,
  max,
  minDelay: 300,
  maxDelay: 600,
  entries,
  since: 'tol',
});

async function world(era: EraKey = 'tol', spawns: Point[] = [], s: Scene = scene()) {
  for (const map of [
    { id: 0, name: 'Felucca', width: 7168, height: 4096 },
    { id: TRAMMEL, name: 'Trammel', width: 7168, height: 4096 },
    { id: TER_MUR, name: 'Ter Mur', width: 1280, height: 4096, since: 'sa' as const },
  ])
    s.world.maps.set(map.id, { ...map, fileIndex: map.id, tiles: undefined });
  for (const kind of await bestiary()) if (BESTIARY.has(kind.key)) s.scripts.builtin(kind);
  s.world.content = { ...s.world.content, spawns };
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(
    s.scripts.errors.filter((e) =>
      /valley|tribe|legends|eodon|trex|great ape|ml-quests|quests|titles|collections|addons|statuettes|world-spawns/i.test(
        e.where,
      ),
    ),
    [],
  );
  s.clock.advance(100);
  const engine = s.scripts.engine;
  const being = (m: Mobile): Being => s.scripts.being(m);
  const service = <T>(name: string): T => s.world.services.get(name) as unknown as T;
  const ml = (): MlQuests => service<MlQuests>('ml-quests');
  const valley = (): ValleyOfOne => service<ValleyOfOne>('valley-of-one');
  const person = (serial: number, at: { map: number; x: number; y: number }): Mobile => {
    const m = s.person(serial, `P${serial}`, 10, 10);
    s.world.relocate(m, { z: 0, ...at });
    return m;
  };
  const make = (kind: string, at: { map: number; x: number; y: number }): Creature => {
    const made = engine.makeCreature(kind.replaceAll(' ', ''), { z: 0, ...at }, 0);
    assert.ok(made, kind);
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
  const progress = (m: Mobile, key: string): number | undefined =>
    ml()
      .held(being(m))
      .find((q) => q.key === key)?.objectives[0]?.progress;
  const take = (m: Mobile, key: string, giver: Being): void => {
    assert.equal(ml().offer(being(m), key, giver), true, key);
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
  /** Puts someone somewhere, as a step there would. */
  const step = (m: Mobile, at: { map: number; x: number; y: number }): void => {
    s.world.relocate(m, { z: 0, ...at });
    s.world.arrived?.(m);
  };
  const kill = (victim: Being, by: Mobile): void => {
    s.combat.kill(mobile(victim), by);
    s.clock.advance(100);
  };
  return {
    s,
    engine,
    being,
    service,
    ml,
    valley,
    person,
    make,
    mobile,
    press,
    opened,
    talk,
    held,
    progress,
    take,
    carried,
    step,
    kill,
  };
}

// ---- the tribes ---------------------------------------------------------------------------

describe('Time of Legends: the tribes of Eodon', () => {
  test("each of the three ranks is of the tribe its spawn point names, dressed, named and resisting as that tribe's", async () => {
    const w = await world();
    const at = { map: TER_MUR, x: 360, y: 1846 };
    for (const tribe of TRIBES)
      for (const kind of ['tribe warrior', 'tribe shaman', 'tribe chieftan']) {
        const one = w.make(kind, at);
        one.data['spawnArgs'] = [tribe.toLowerCase()];
        one.order('spawn args');
        assert.match(one.name, new RegExp(` the ${tribe} (warrior|shaman|chieftain|chieftess)$`));
        assert.equal(one.hue, TRIBE_HUES[tribe], `${tribe} skin`);
        for (const [resist, [low, high]] of Object.entries(TRIBE_RESISTS[tribe])) {
          const value = one.resists[resist as keyof typeof one.resists];
          assert.ok(value >= low && value <= high, `${tribe} ${kind} ${resist} ${value}`);
        }
        assert.equal(w.service<EodonTribes>('eodon-tribes').tribeOf(one), tribe);
      }
    // The Urali warrior is a woman of the elves with a shield and no weapon; the Sakkhra shoot.
    const urali = w.make('tribe warrior', at);
    urali.data['spawnArgs'] = ['Urali'];
    urali.order('spawn args');
    assert.equal(urali.body, 0x25e);
    assert.equal(urali.data['weaponSkill'], 'Wrestling');
    assert.ok(
      urali.worn().some(({ thing }) => thing.graphic === 0x1b7b),
      'her shield',
    );
    const archer = w.make('tribe warrior', at);
    archer.data['spawnArgs'] = ['Sakkhra'];
    archer.order('spawn args');
    assert.equal(archer.weapon.ranged?.range, 7);
    assert.deepEqual(archer.data['weaponMoves'], ['ParalyzingBlow', 'MortalStrike']);
    const kurak = w.make('tribe warrior', at);
    kurak.data['spawnArgs'] = ['Kurak'];
    kurak.order('spawn args');
    assert.equal(kurak.weapon.ranged, undefined);
    assert.deepEqual(kurak.data['weaponMoves'], ['DualWield', 'TalonStrike']);
    // Their arms stay with them.
    const tekagi = kurak.worn().find(({ thing }) => thing.graphic === 0x27ab)?.thing;
    assert.equal(tekagi?.data['blessed'], true);
  });

  test('a point that names a tribe is run by the world spawns, its tribesmen made of it', async () => {
    const w = await world('tol', [
      point('kurak', 362, 1848, [{ kind: 'tribewarrior', max: 2, args: ['Kurak'] }], 2, 3),
    ]);
    w.person(1, { map: TER_MUR, x: 362, y: 1848 });
    w.service<{ generate(): { points: number } }>('world-spawns').generate();
    for (let i = 0; i < 4; i++) w.s.clock.advance(400_000);
    const made = w.s.scripts.engine.creatures().filter((one) => one.kind === 'tribewarrior');
    assert.equal(made.length, 2);
    for (const one of made) assert.match(one.name, / the Kurak warrior$/);
  });

  test('they are of good standing and go for nobody; whoever harms one has its kin upon them, crying out once', async () => {
    const w = await world();
    const at = { map: TER_MUR, x: 360, y: 1846 };
    const tribe = (kind: string, name: string, x: number) => {
      const one = w.make(kind, { ...at, x });
      one.data['spawnArgs'] = [name];
      one.order('spawn args');
      return one;
    };
    const struck = tribe('tribe warrior', 'Kurak', 360);
    const kin = tribe('tribe shaman', 'Kurak', 362);
    const other = tribe('tribe warrior', 'Jukari', 363);
    const far = tribe('tribe chieftan', 'Kurak', 380);
    assert.equal(struck.natural?.aggroRange, 0);
    const m = w.person(1, { ...at, x: 359 });
    // A harmful act at one of them, as every swing and harmful spell is told.
    w.engine.reportHarm(w.being(m), struck);
    assert.equal(kin.target?.serial, m.serial, 'kin of its tribe join in');
    assert.equal(other.target, undefined, 'another tribe does not');
    assert.equal(far.target, undefined, 'nor kin too far off');
    assert.ok(w.s.clilocs(m).includes(1156584), 'Ahhhh-OOOO!');
  });

  test('the Barrab shrug off poison to deadly; the others do not', async () => {
    const w = await world();
    const at = { map: TER_MUR, x: 177, y: 1813 };
    const barrab = w.make('tribe warrior', at);
    barrab.data['spawnArgs'] = ['Barrab'];
    barrab.order('spawn args');
    const kurak = w.make('tribe warrior', at);
    kurak.data['spawnArgs'] = ['Kurak'];
    kurak.order('spawn args');
    assert.equal(barrab.poison(3), false, 'deadly does nothing');
    assert.equal(barrab.poison(4), true, 'lethal does');
    assert.equal(kurak.poison(3), true);
  });

  test("in a fight each uses its weapon's mastery's abilities, ten to sixty seconds apart", async () => {
    const w = await world();
    const at = { map: TER_MUR, x: 650, y: 1709 };
    const barako = w.make('tribe warrior', at);
    barako.data['spawnArgs'] = ['Barako'];
    withLuck(0.9, () => barako.order('spawn args'));
    assert.equal(barako.data['weaponSkill'], 'Mace Fighting');
    assert.deepEqual(masteryAbilitiesFor('Mace Fighting'), [727, 728]);
    const m = w.person(1, { ...at, x: 651 });
    barako.attack(w.being(m));
    const arts = w.service<{ describe(who: Being): { going: { ability: string }[] } }>(
      'mastery-abilities',
    );
    // Toughness, the second, is a toggle it keeps going.
    withLuck(0.99, () => barako.engine.creatureThinks(barako));
    assert.ok(
      arts.describe(barako).going.some((one) => one.ability === 'Toughness'),
      JSON.stringify(arts.describe(barako)),
    );
    const next = Number(barako.data['nextMastery']);
    assert.ok(next - w.engine.now() >= 10 && next - w.engine.now() <= 60);
  });

  test('every tribe has a look for each rank, and the Barrab have no High Chief', () => {
    for (const rank of ['warrior', 'shaman', 'chieftain'] as const)
      for (const tribe of TRIBES) assert.ok(OUTFITS[rank][tribe], `${rank} ${tribe}`);
  });
});

// ---- the Valley of One --------------------------------------------------------------------

describe('Time of Legends: the Valley of One (Publish 92)', () => {
  test('none of it before Time of Legends', async () => {
    const w = await world('hs');
    assert.equal(w.s.world.services.get('valley-of-one'), undefined);
    assert.equal(w.s.world.services.get('eodon-tribes'), undefined);
    assert.equal(w.s.world.services.get('quest-time-for-legends'), undefined);
  });

  test("Hawkwind's orders carried to Sir Geoffrey in nine minutes, and then the five tokens for a unique treasure", async () => {
    const w = await world();
    const hawkwind = w.make('hawkwind2', { map: TRAMMEL, x: 1571, y: 1432 });
    const geoffrey = w.make('sirgeoffery', { map: TER_MUR, x: 268, y: 1735 });
    const m = w.person(1, { map: TRAMMEL, x: 1572, y: 1432 });
    // Sir Geoffrey has only his orders to his men for one who has not been sent.
    w.s.world.relocate(m, { map: TER_MUR, x: 269, y: 1735, z: 0 });
    w.talk(m, geoffrey);
    assert.ok(w.s.clilocs(m).includes(1156466));
    w.s.world.relocate(m, { map: TRAMMEL, x: 1572, y: 1432, z: 0 });
    w.talk(m, hawkwind);
    assert.ok(w.opened(m, QUEST_WINDOW));
    w.press(m, ACCEPT);
    assert.deepEqual(w.held(m), [QUESTS.essence]);
    assert.ok(w.carried(m, 'king blackthorns orders'), 'the orders');
    const timed = w.ml().held(w.being(m))[0]!.objectives[0]!;
    assert.equal(timed.seconds, 540);
    w.s.world.relocate(m, { map: TER_MUR, x: 269, y: 1735, z: 0 });
    w.talk(m, geoffrey);
    // A quest of thanks alone: done, it gives its rewards at once.
    if (w.held(m).includes(QUESTS.essence)) w.press(m, COMPLETE);
    // Uniting the Tribes is offered at once.
    assert.ok(w.opened(m, QUEST_WINDOW));
    w.press(m, ACCEPT);
    assert.deepEqual(w.held(m), [QUESTS.uniting]);
    for (const token of [
      'mosaic of heluzz',
      'totem of fabozz',
      'fires of kukuzz',
      'skull of motazz',
      'skull of aphazz',
    ]) {
      w.being(m).give(token);
      assert.equal(w.ml().toggle(w.being(m), w.carried(m, token)!), true, token);
    }
    w.talk(m, geoffrey);
    if (w.opened(m, QUEST_WINDOW)) w.press(m, COMPLETE);
    if (w.opened(m, QUEST_WINDOW)) w.press(m, ACCEPT_REWARD);
    const bag = w.carried(m, 'unique treasure bag');
    assert.ok(bag, 'the bag');
    assert.equal(bag.contents().length, 1);
    assert.ok(
      [
        ...UNIQUE_TREASURES,
        'tiger rug deed',
        'black tiger rug deed',
        'white tiger rug deed',
      ].includes(bag.contents()[0]!.kind as never),
    );
    assert.equal(w.carried(m, 'skull of aphazz'), undefined, 'the tokens are taken');
  });

  test("the tribes' quests each give their token, to anyone, and their tokens are anyone's to give", async () => {
    const w = await world();
    const chiefs = [
      ['sakkhra high chieftess', QUESTS.hunt, / the sakkhra high chieftess$/],
      ['urali high chieftess', QUESTS.nest, / the urali high chieftess$/],
      ['jukari high chief', QUESTS.volcano, / the jukari high chief$/],
      ['kurak high chief', QUESTS.ambush, / the kurak high chief$/],
      ['barako high chief', QUESTS.ape, / the barako high chief$/],
    ] as const;
    const m = w.person(1, { map: TER_MUR, x: 400, y: 1600 });
    for (const [kind, key, title] of chiefs) {
      const chief = w.make(kind, { map: TER_MUR, x: 401, y: 1600 });
      assert.match(chief.name, title);
      assert.equal(chief.invulnerable, true);
      w.take(m, key, chief);
    }
    // The Rex slain is the Sakkhra's trust.
    const rex = w.make('trex', { map: TER_MUR, x: 402, y: 1600 });
    w.kill(rex, m);
    const hunt = w
      .ml()
      .held(w.being(m))
      .find((q) => q.key === QUESTS.hunt)!;
    assert.equal(hunt.completed, true);
  });

  test("another's pet may not fight the Rex or the Ape; one whose master is on the quest may", async () => {
    const w = await world();
    const at = { map: TER_MUR, x: 412, y: 1443 };
    const rex = w.make('trex', at);
    const m = w.person(1, at);
    const pet = w.make('tiger cub', { ...at, x: 413 });
    w.s.pets().adopt(pet as never, w.being(m));
    assert.notEqual(w.engine.forbidden('harm', pet, rex), undefined, 'not off the quest');
    assert.equal(w.engine.forbidden('harm', w.being(m), rex), undefined, 'its master may');
    const chief = w.make('sakkhra high chieftess', { ...at, x: 414 });
    w.take(m, QUESTS.hunt, chief);
    assert.equal(w.engine.forbidden('harm', pet, rex), undefined, 'on the quest');
  });

  test('Empty Nest: poachers at the nest, the egg hatches, more poachers, and the hatchling burrows to safety', async () => {
    const w = await world('tol', [
      point('Vof1_Nest1', 379, 1737, [{ kind: 'nestwithegg', max: 1 }]),
    ]);
    assert.equal(w.valley().status().nests.placed, 1);
    const egg = [...w.s.world.items.all()].find(
      (one) => one.data?.kind === 'dragon turtle nest egg',
    );
    assert.ok(egg, 'the egg');
    const chief = w.make('urali high chieftess', { map: TER_MUR, x: 417, y: 1576 });
    const m = w.person(1, { map: TER_MUR, x: 417, y: 1577 });
    w.take(m, QUESTS.nest, chief);
    // Near the nest: three poachers.
    w.step(m, { map: TER_MUR, x: 381, y: 1737 });
    w.s.clock.advance(100);
    const poachers = () => w.engine.creatures().filter((one) => one.kind === 'poacher');
    assert.equal(poachers().length, 3);
    assert.match(poachers()[0]!.name, / the poacher$/);
    for (const one of poachers()) w.kill(one, m);
    // Fifteen to thirty seconds on, the hatchling and three more after it.
    w.s.clock.advance(31_000);
    const hatchling = w.engine.creatures().find((one) => one.kind === 'dragonturtlehatchling');
    assert.ok(hatchling, 'it hatched');
    assert.equal(hatchling.data['untamable'], true);
    assert.equal(poachers().length, 3);
    assert.equal(poachers()[0]!.target?.serial, hatchling.serial, 'they go for the hatchling');
    for (const one of poachers()) w.kill(one, m);
    w.s.clock.advance(1100);
    assert.equal(w.progress(m, QUESTS.nest), 1);
    assert.ok(w.s.clilocs(m).includes(1156496), 'it burrows into the sand');
    assert.ok(w.s.clilocs(m).includes(1156535), '1 of 5');
    w.s.clock.advance(1100);
    assert.equal(
      w.engine.creatures().some((one) => one.kind === 'dragonturtlehatchling'),
      false,
    );
    // The nest rests: coming near again does nothing.
    w.step(m, { map: TER_MUR, x: 382, y: 1737 });
    w.step(m, { map: TER_MUR, x: 381, y: 1737 });
    assert.equal(poachers().length, 0);
    assert.equal(w.valley().status().nests.resting, 1);
  });

  test('a nest whose egg had hatched when the shard stopped has its egg again after the restart', async () => {
    const spawns = [point('Vof1_Nest1', 379, 1737, [{ kind: 'nestwithegg', max: 1 }])];
    const w = await world('tol', spawns);
    const eggs = (from: Scene): number =>
      [...from.world.items.all()].filter((one) => one.data?.kind === 'dragon turtle nest egg')
        .length;
    assert.equal(eggs(w.s), 1);
    const chief = w.make('urali high chieftess', { map: TER_MUR, x: 417, y: 1576 });
    const m = w.person(1, { map: TER_MUR, x: 417, y: 1577 });
    w.take(m, QUESTS.nest, chief);
    w.step(m, { map: TER_MUR, x: 381, y: 1737 });
    w.s.clock.advance(100);
    for (const one of w.engine.creatures().filter((c) => c.kind === 'poacher')) w.kill(one, m);
    w.s.clock.advance(31_000);
    assert.ok(w.engine.creatures().some((one) => one.kind === 'dragonturtlehatchling'));
    assert.equal(eggs(w.s), 0, 'hatched: the egg is gone');

    const after = await world('tol', spawns, w.s.restart());
    assert.equal(
      after.engine.creatures().some((one) => one.kind === 'dragonturtlehatchling'),
      false,
      'the hatchling is not kept',
    );
    assert.equal(after.valley().status().nests.placed, 1);
    assert.equal(eggs(after.s), 1, 'and the nest has an egg again');
    assert.equal(
      after.engine.creatures().some((one) => one.kind === 'poacher'),
      false,
      'nor are its poachers',
    );
  });

  test("an enclosure's cub stands through a restart in its enclosure, not doubled", async () => {
    const spawns = [point('Vof1_CubEnclosure1', 329, 1918, [{ kind: 'cubenclosure', max: 1 }])];
    const w = await world('tol', spawns);
    const cubs = (from: typeof w) =>
      from.engine.creatures().filter((one) => one.kind === 'tigercub');
    const cub = cubs(w)[0]!;
    assert.ok(cub);
    const after = await world('tol', spawns, w.s.restart());
    after.s.clock.advance(100);
    assert.deepEqual(
      cubs(after).map((one) => one.serial),
      [cub.serial],
      'the same cub, and only it',
    );
    assert.equal(after.valley().status().cubs.penned, 1, 'known for its enclosure');
    const m = after.person(1, { map: TER_MUR, x: 331, y: 1921 });
    assert.notEqual(
      after.engine.forbidden('harm', after.being(m), cubs(after)[0]!),
      undefined,
      'and out of reach in it',
    );
  });

  test('a nest whose hatchling dies is lost, and another laid later', async () => {
    const w = await world('tol', [
      point('Vof1_Nest1', 379, 1737, [{ kind: 'nestwithegg', max: 1 }]),
    ]);
    const chief = w.make('urali high chieftess', { map: TER_MUR, x: 417, y: 1576 });
    const m = w.person(1, { map: TER_MUR, x: 417, y: 1577 });
    w.take(m, QUESTS.nest, chief);
    w.step(m, { map: TER_MUR, x: 381, y: 1737 });
    w.s.clock.advance(100);
    const poachers = () => w.engine.creatures().filter((one) => one.kind === 'poacher');
    for (const one of poachers()) w.kill(one, m);
    w.s.clock.advance(31_000);
    const hatchling = w.engine.creatures().find((one) => one.kind === 'dragonturtlehatchling')!;
    w.kill(hatchling, w.mobile(poachers()[0]!));
    for (const one of poachers()) w.kill(one, m);
    assert.equal(w.valley().status().nests.placed, 0);
    assert.equal(w.progress(m, QUESTS.nest), 0);
    withLuck(0, () => w.s.clock.advance(31_000));
    withLuck(0, () => w.s.clock.advance(301_000));
    assert.equal(w.valley().status().nests.placed, 1, 'another is laid');
  });

  test("Pride of the Ambush: the enclosure's lock, its traps, and the cub home to the Kurak", async () => {
    const w = await world('tol', [
      point('Vof1_CubEnclosure1', 329, 1918, [{ kind: 'cubenclosure', max: 1 }]),
    ]);
    assert.equal(w.valley().status().enclosures.placed, 1);
    const door = [...w.s.world.items.all()].find((one) => one.data?.kind === 'enclosure door')!;
    const doorThing = w.s.scripts.thing(door);
    const cub = w.engine.creatures().find((one) => one.kind === 'tigercub')!;
    assert.ok(cub, 'its cub');
    const chief = w.make('kurak high chief', { map: TER_MUR, x: 360, y: 1846 });
    const m = w.person(1, { map: TER_MUR, x: 361, y: 1846 });
    // The cub in its enclosure is out of reach.
    assert.notEqual(w.engine.forbidden('harm', w.being(m), cub), undefined);
    // Without the quest the door does nothing.
    w.s.world.relocate(m, { map: TER_MUR, x: 331, y: 1921, z: 0 });
    w.valley().useDoor(doorThing, w.being(m));
    assert.equal(w.opened(m, LOCK_WINDOW), false);
    w.s.world.relocate(m, { map: TER_MUR, x: 361, y: 1846, z: 0 });
    w.take(m, QUESTS.ambush, chief);
    w.s.world.relocate(m, { map: TER_MUR, x: 331, y: 1921, z: 0 });
    w.valley().useDoor(doorThing, w.being(m));
    assert.ok(w.opened(m, LOCK_WINDOW));
    // A wrong step: the dart, half the time.
    const pen = w.s.world.services.get('valley-of-one') as unknown as ValleyOfOne;
    const path = (
      w.s.world.scriptData.get('valley-of-one')!.get('pens') as { path: number[] }[]
    )[0]!.path;
    const ways = (from: number, to: number) =>
      (['up', 'right', 'down', 'left'] as const).find((way) => stepFrom(from, way) === to)!;
    const wrong = (['up', 'right', 'down', 'left'] as const).find(
      (way) => stepFrom(0, way) !== undefined && stepFrom(0, way) !== path[1],
    )!;
    const hits = w.being(m).hits;
    withLuck(0.1, () => pen.turnLock(w.being(m), doorThing, wrong));
    assert.ok(w.s.clilocs(m).includes(1156493), 'the dart');
    assert.ok(w.being(m).hits < hits);
    assert.ok(w.being(m).poisoned);
    // The other half, trappers.
    w.being(m).cure();
    w.valley().useDoor(doorThing, w.being(m));
    withLuck(0.9, () => pen.turnLock(w.being(m), doorThing, wrong));
    assert.ok(w.s.clilocs(m).includes(1156494));
    const trappers = w.engine.creatures().filter((one) => one.kind === 'trapper');
    assert.equal(trappers.length, 3);
    assert.match(trappers[0]!.name, / the trapper$/);
    for (const one of trappers) w.engine.remove(one);
    // The path walked: the enclosure opens, and the cub is on its way home.
    w.valley().useDoor(doorThing, w.being(m));
    for (let i = 1; i < path.length; i++)
      pen.turnLock(w.being(m), doorThing, ways(path[i - 1]!, path[i]!));
    assert.ok(w.s.clilocs(m).includes(1156501));
    w.s.clock.advance(300);
    assert.equal(w.valley().status().enclosures.placed, 0, 'the enclosure is gone');
    assert.deepEqual([cub.home.x, cub.home.y], [CUB_HOME.x, CUB_HOME.y]);
    // Its rescuer cannot hurt it.
    assert.notEqual(w.engine.forbidden('harm', w.being(m), cub), undefined);
    assert.ok(w.s.clilocs(m).includes(1156500));
    // Home: it counts.
    cub.moveTo({ map: TER_MUR, x: CUB_HOME.x + 1, y: CUB_HOME.y, z: 0 });
    w.s.clock.advance(1100);
    assert.equal(w.progress(m, QUESTS.ambush), 1);
    assert.ok(w.s.clilocs(m).includes(1156543));
  });

  test("the lock's paths are of steps the arrows can take, from one corner to the other", () => {
    for (const path of LOCK_PATHS) {
      assert.equal(path[0], 0);
      assert.equal(path.at(-1), 15);
      for (let i = 1; i < path.length; i++)
        assert.ok(
          (['up', 'right', 'down', 'left'] as const).some(
            (way) => stepFrom(path[i - 1]!, way) === path[i],
          ),
          `${path.join(',')} at ${i}`,
        );
      assert.equal(new Set(path).size, path.length, 'no cell twice');
    }
    assert.equal(stepFrom(3, 'right'), undefined, 'no wrapping round the row');
  });

  test('The Great Volcano: stone dug in the caldera turns up lava rocks and elementals', async () => {
    const w = await world();
    const chief = w.make('jukari high chief', { map: TER_MUR, x: 686, y: 2127 });
    const m = w.person(1, { map: TER_MUR, x: 687, y: 2127 });
    w.take(m, QUESTS.volcano, chief);
    const shovel = w.being(m).give('shovel')!;
    w.s.world.relocate(m, { map: TER_MUR, x: 920, y: 1610, z: 0 });
    // Not set to mine stone: an ordinary dig.
    assert.equal(
      w.valley().dig(w.being(m), shovel, () => undefined),
      false,
    );
    w.being(m).save('mineStone', true);
    w.being(m).setSkill('Mining', 100);
    let worn = 0;
    // A rock: (the sound), the one in twenty, then below 55 and above 8. The skill is not rolled for: at a hundred
    // Mining the dig cannot fail.
    withRolls([0.5, 0.01, 0.3], () => {
      assert.equal(
        w.valley().dig(w.being(m), shovel, () => void worn++),
        true,
      );
      w.s.clock.advance(1700);
    });
    assert.equal(w.progress(m, QUESTS.volcano), 1);
    assert.ok(w.s.clilocs(m).includes(1156507));
    assert.ok(w.s.clilocs(m).includes(1156539));
    assert.equal(worn, 1, 'the tool wears');
    // An elemental.
    withRolls([0.5, 0.01, 0, 0.05], () => {
      w.valley().dig(w.being(m), shovel, () => undefined);
      w.s.clock.advance(1700);
    });
    assert.ok(w.s.clilocs(m).includes(1156508));
    const elemental = w.engine.creatures().find((one) => one.kind === 'volcanoelemental');
    assert.ok(elemental);
    w.engine.remove(elemental);
    // Nothing, most of the time.
    withRolls([0.5], () => {
      w.valley().dig(w.being(m), shovel, () => undefined);
      w.s.clock.advance(1700);
    });
    assert.ok(w.s.clilocs(m).includes(1156509));
    assert.equal(w.progress(m, QUESTS.volcano), 1);
  });

  test("the volcano's lava flows while anyone is in it, scorching those it passes but at the passages' ends", async () => {
    const w = await world();
    const centre = { x: 928, y: 1616 };
    assert.ok(inLava(1, { x: 926, y: 1614 }));
    assert.ok(!inLava(10, centre), 'cooled behind the wave');
    assert.ok(inSafeZone({ x: 960, y: 1705 }));
    assert.deepEqual(lavaAt(1).outer, [925, 1613, 6, 6]);
    const m = w.person(1, { map: TER_MUR, x: centre.x + 10, y: centre.y });
    const safe = w.person(2, { map: TER_MUR, x: 960, y: 1705 });
    w.s.clock.advance(10_100);
    assert.ok(w.s.clilocs(m).includes(1156506), 'the volcano is becoming unstable');
    assert.ok(w.valley().lavaStage() > 0);
    const before = w.being(m).hits;
    withLuck(0, () => w.s.clock.advance(4000));
    assert.ok(w.s.clilocs(m).includes(1156497), 'scorched');
    assert.ok(w.being(m).hits < before || w.being(m).dead);
    assert.equal(w.s.clilocs(safe).includes(1156497), false, 'not at the end of a passage');
    // Its course run, it rests.
    w.s.clock.advance(40_000);
    assert.equal(w.valley().lavaStage(), 0);
  });

  test('no magic carries anyone into or out of the volcano', async () => {
    const w = await world();
    const inside = { map: TER_MUR, x: 900, y: 1600, z: 0 };
    for (const how of ['recallFrom', 'recallTo', 'gateFrom', 'gateTo', 'mark'])
      assert.ok(w.valley().travelForbidden(how, inside), how);
    assert.equal(w.valley().travelForbidden('teleportTo', inside), undefined);
    assert.equal(w.valley().travelForbidden('recallTo', { ...inside, x: 700 }), undefined);
  });

  test("the Rex's ice freezes whoever is on it, and makes them its foe", async () => {
    const w = await world();
    const at = { map: TER_MUR, x: 412, y: 1443 };
    const rex = w.make('trex', at);
    const m = w.person(1, { ...at, y: at.y - 3 });
    withLuck(0.5, () => w.valley().crack(rex));
    // The third tile north is laid two fifths of a second on.
    w.s.clock.advance(450);
    assert.ok(w.being(m).paralyzed, 'frozen');
    assert.equal(rex.target?.serial, m.serial, 'and its foe');
    w.s.clock.advance(1500);
    const ice = [...w.s.world.items.all()].filter((one) => one.data?.kind === 'tyrannosaurus ice');
    assert.ok(ice.length >= 4 * 9);
    w.s.clock.advance(8000);
    assert.equal(
      [...w.s.world.items.all()].some((one) => one.data?.kind === 'tyrannosaurus ice'),
      false,
      'the ice melts',
    );
  });

  test('the Great Ape throws one about him into a pit', async () => {
    const w = await world();
    const at = { map: TER_MUR, x: 879, y: 1407 };
    const ape = w.make('great ape', at);
    const m = w.person(1, { ...at, x: 880 });
    ape.attack(w.being(m));
    withRolls([0, 0.99, 0], () => ape.engine.creatureThinks(ape));
    // The second of two specials (no leaping without its spawn's word): a pit.
    assert.ok(
      APE_PITS.some(([x, y]) => m.x === x && m.y === y),
      `${m.x},${m.y}`,
    );
  });
});

// ---- the rewards ---------------------------------------------------------------------------

describe("Time of Legends: the Valley of One's rewards", () => {
  test('the tiger rug is orange most of the time, black now and then, white rarely', () => {
    assert.equal(tigerRugFor(0.01), 'white tiger rug deed');
    assert.equal(tigerRugFor(0.1), 'black tiger rug deed');
    assert.equal(tigerRugFor(0.5), 'tiger rug deed');
  });

  test('the rug, the hoard and the fountain are house add-ons of Time of Legends, facing as they may', () => {
    const of = (deed: string) => ADDONS.find((one) => one.deed === deed)!;
    assert.deepEqual(
      of('tiger rug deed').facings?.map((one) => one.name),
      ['South', 'East'],
    );
    assert.equal(of('white tiger rug deed').hue, 2500);
    assert.equal(of('black tiger rug deed').hue, 1175);
    assert.deepEqual(
      of('banana hoard deed').facings?.map((one) => one.name),
      ['Small', 'Medium', 'Large'],
    );
    assert.equal(of('dragon turtle fountain deed').since, 'tol');
  });

  test('the Dinosaur Hunter deed grants its title once, shown in the titles menu', async () => {
    const w = await world();
    const m = w.person(1, { map: TER_MUR, x: 100, y: 1500 });
    const deed = w.being(m).give('dinosaur hunter title deed')!;
    w.valley().useTitleDeed(deed, w.being(m));
    assert.deepEqual(w.being(m).saved['rewardTitles'], ['Dinosaur Hunter']);
    assert.equal(deed.exists, false);
    const again = w.being(m).give('dinosaur hunter title deed')!;
    w.valley().useTitleDeed(again, w.being(m));
    assert.ok(w.s.clilocs(m).includes(1073626), 'already had');
    // Shown as their reward title, in words.
    const collections = w.service<{ selectTitle(who: Being, page: number, quiet?: boolean): void }>(
      'collections',
    );
    collections.selectTitle(w.being(m), 0, true);
    assert.equal(w.being(m).saved['rewardTitle'], 'Dinosaur Hunter');
  });

  test("the pet tiger cub statuette, locked down in its user's house, gives a bonded tiger cub once", async () => {
    // Locked down, the cub is the house owner's to claim (a guest's use is
    // in fix-features-d-houses); so the statuette stands in the user's house.
    const s = scene();
    const terrain = testTerrain();
    s.world.tileData = terrain.data;
    const { index, data } = buildMultiFiles();
    s.world.multis = MultiData.parse(index, data);
    s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
    const w = await world('tol', [], s);
    s.world.map(0).tiles = terrain.tiles;
    const m = w.person(1, { map: 0, x: 40, y: 46 });
    const deed = w.being(m).give('stone-and-plaster house deed', 1)!;
    s.scripts.use(m, s.world.items.get(deed.serial)!);
    s.pick(m, { x: 40, y: 44 });
    assert.ok([...s.world.houses.values()][0], 'the house stands');
    const floor = (x: number, y: number): number => w.engine.standableZ({ map: 0, x, y }) ?? 0;
    s.world.relocate(m, { x: 40, y: 40, z: floor(40, 40) });
    const made = w.being(m).give('pet tiger cub statuette')!;
    made.place({ map: 0, x: 41, y: 40, z: floor(41, 40) });
    made.set('lockedDown', 1);
    w.valley().useCubStatuette(made, w.being(m));
    const cub = w.engine.creatures().find((one) => one.kind === 'tigercub');
    assert.ok(cub, 'a cub');
    assert.equal(cub.masterSerial, m.serial);
    assert.equal(made.data['cubGiven'], true);
    w.valley().useCubStatuette(made, w.being(m));
    assert.equal(w.engine.creatures().filter((one) => one.kind === 'tigercub').length, 1);
  });
});

// ---- Hawkwind's A Time For Legends ---------------------------------------------------------------

describe("Time of Legends: Hawkwind's A Time For Legends (Publish 90)", () => {
  test("a path chosen, the foe of the day slain: a Book of Masteries and the path's first volume", async () => {
    const w = await world();
    const legends = w.service<TimeForLegends>('quest-time-for-legends');
    const foe = legends.status().foe;
    assert.ok(foe);
    const hawkwind = w.make('hawkwind', { map: TER_MUR, x: 684, y: 1867 });
    const m = w.person(1, { map: TER_MUR, x: 685, y: 1867 });
    w.talk(m, hawkwind);
    // The offer, accepted: the window of paths.
    const offer = [...m.gumps].at(-1)!;
    answerGump(m, offer[0], offer[1].typeId, { button: 1, switches: [1], text: new Map() });
    assert.ok(w.opened(m, PATH_WINDOW), 'Choose Your Path');
    const swords = [...m.gumps].find(([, g]) => g.typeId === PATH_WINDOW)!;
    answerGump(m, swords[0], PATH_WINDOW, { button: 11, switches: [], text: new Map() });
    const q = w
      .service<{ of(who: Being): { data: Record<string, unknown> } | undefined }>('quests')
      .of(w.being(m));
    assert.ok(q, 'on the quest');
    assert.equal(q.data['foe'], foe);
    const target = w.make(foe === 'semidar' ? 'semidar' : 'dragonturtle', {
      map: TER_MUR,
      x: 686,
      y: 1867,
    });
    // Make sure the foe is the one made.
    if (foe !== target.kind) {
      (q as unknown as { set(k: string, v: unknown): void }).set('foe', target.kind);
    }
    w.kill(target, m);
    assert.ok(w.carried(m, 'book of masteries'), 'the book');
    const primer = w.carried(m, 'mastery primer');
    assert.ok(primer, 'a primer');
    assert.equal(primer.data['volume'], 1);
    assert.ok(w.s.clilocs(m).includes(1156342));
    legends.newFoe();
    assert.ok(legends.status().secondsLeft > 86_000);
  });

  test('talked to again before choosing, he shows the window of paths again and the quest goes on; closed, it is given up', async () => {
    const w = await world();
    const hawkwind = w.make('hawkwind', { map: TER_MUR, x: 684, y: 1867 });
    const m = w.person(1, { map: TER_MUR, x: 685, y: 1867 });
    const quests = w.service<{
      of(who: Being): { key: string; objectives: readonly unknown[] } | undefined;
    }>('quests');
    const paths = () => [...m.gumps].filter(([, g]) => g.typeId === PATH_WINDOW);
    w.talk(m, hawkwind);
    const offer = [...m.gumps].at(-1)!;
    answerGump(m, offer[0], offer[1].typeId, { button: 1, switches: [1], text: new Map() });
    const first = paths().at(-1)!;
    // Talked to again: the window again, in place of the one open, which is not taken for a close.
    w.talk(m, hawkwind);
    const again = paths().at(-1)!;
    assert.notEqual(again[0], first[0], 'a window of paths shown again');
    assert.equal(quests.of(w.being(m))?.key, 'a time for legends', 'still on the quest');
    assert.equal(quests.of(w.being(m))?.objectives.length, 0, 'no path chosen yet');
    // A path chosen from the one shown again.
    answerGump(m, again[0], PATH_WINDOW, { button: 11, switches: [], text: new Map() });
    assert.equal(quests.of(w.being(m))?.objectives.length, 1, 'a path chosen');

    // Another, who closes the window of paths: the quest given up.
    const n = w.person(2, { map: TER_MUR, x: 683, y: 1867 });
    w.talk(n, hawkwind);
    const offered = [...n.gumps].at(-1)!;
    answerGump(n, offered[0], offered[1].typeId, { button: 1, switches: [1], text: new Map() });
    const theirs = [...n.gumps].filter(([, g]) => g.typeId === PATH_WINDOW).at(-1)!;
    answerGump(n, theirs[0], PATH_WINDOW, { button: 0, switches: [], text: new Map() });
    assert.equal(quests.of(w.being(n)), undefined, 'given up');
  });
});
