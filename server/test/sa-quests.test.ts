import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Thing } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import { answerGump } from '../src/world/interaction.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { ML_QUESTERS, ML_QUESTS, ML_VARIANTS } from '../scripts/game/quests/_ml-quests.ts';
import { QUEST_POINTS, type QueensLoyalty } from '../scripts/game/people/queens-loyalty.ts';
import type { SaQuests } from '../scripts/game/quests/sa-quests.ts';
import type { Underworld } from '../scripts/game/features/underworld/index.ts';
import type { SacredQuest } from '../scripts/game/quests/sacred-quest.ts';
import {
  HUES,
  MAZE_PATH,
  MAZE_PUZZLES,
  compassFrom,
  isTrapped,
  movePiece,
  randomCircuit,
  revertedBy,
  scoreGuess,
  solved,
  stepCircuit,
  type Board,
} from '../scripts/game/features/underworld/_data.ts';
import { bestiary } from './support/game.ts';
import { scene, withLuck } from './support/scene.ts';

/**
 * Stygian Abyss's part 7: its quests on Mondain's Legacy's engine (the
 * tiered quests and the quests of several forms among them), what they give
 * and ask for, and the Underworld's secrets and puzzles. On the game's maps
 * at their own size, without terrain.
 */

const TER_MUR = 5;
const at = (x: number, y: number, z = 0) => ({ map: TER_MUR, x, y, z });
const QUEST_WINDOW = 0x5000 + 0x6d51;
const CONFIRM_WINDOW = 0x5000 + 0x7a42;
const CIRCUIT_WINDOW = 0x5000 + 0x7a43;
const COMPLETE = 8;
const ACCEPT_REWARD = 5;

async function world(era: EraKey = 'sa') {
  const maps = [
    { id: 0, name: 'Felucca', width: 7168, height: 4096 },
    { id: 1, name: 'Trammel', width: 7168, height: 4096 },
    { id: TER_MUR, name: 'Ter Mur', width: 1280, height: 4096, since: 'sa' as const },
  ].map((map) => ({ ...map, fileIndex: map.id }));
  // The maps given to the scene, so that a restart has them too.
  const s = scene(maps);
  for (const map of maps) s.world.maps.set(map.id, { ...map, tiles: undefined });
  s.world.content = {
    ...s.world.content,
    regions: [
      {
        name: 'Underworld',
        map: TER_MUR,
        kind: 'dungeon',
        guarded: false,
        rects: [[960, 840, 300, 380]],
      },
    ],
    decoration: {
      lists: [],
      books: {
        'TerMurQuestRewardBook:Kodeks Rit': {
          title: 'Kodeks Rit',
          author: 'Naxatilor',
          pages: [['vas praetim, vas '], ['kodeks']],
        },
      },
      classes: {},
    },
  };
  const wanted = new Set([
    'navrey',
    'snake',
    'rotworm',
    'tyballsshadow',
    'horse',
    'raptor',
    'slith',
    'lowlandboura',
    'ruddyboura',
  ]);
  for (const kind of await bestiary()) if (wanted.has(kind.key)) s.scripts.builtin(kind);
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  s.clock.advance(100);
  const engine = s.scripts.engine;
  const being = (m: Mobile): Being => s.scripts.being(m);
  const service = <T>(name: string): T => s.world.services.get(name) as unknown as T;
  const person = (serial: number, spot: { map: number; x: number; y: number; z?: number }) => {
    const m = s.person(serial, `P${serial}`, 10, 10);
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
  const give = (m: Mobile, kind: string, amount = 1): Thing => {
    const made = being(m).give(kind, amount);
    assert.ok(made, kind);
    return made;
  };
  const pack = (m: Mobile): Thing[] => being(m).pack?.contents() ?? [];
  const kinds = (m: Mobile): string[] => pack(m).flatMap((one) => (one.kind ? [one.kind] : []));
  const press = (m: Mobile, button: number, kind = QUEST_WINDOW): void => {
    const open = [...m.gumps].filter(([, g]) => g.typeId === kind).at(-1);
    assert.ok(open, `${m.name} has no window of kind ${kind.toString(16)} open`);
    answerGump(m, open[0], kind, { button, switches: [], text: new Map() });
  };
  const opened = (m: Mobile, kind: number): boolean =>
    [...m.gumps.values()].some((g) => g.typeId === kind);
  const layout = (m: Mobile, kind = QUEST_WINDOW): string => {
    const packet = s
      .packets(m, 0xb0)
      .filter((p) => p.readUInt32BE(7) === kind)
      .at(-1);
    assert.ok(packet, `no window of kind ${kind.toString(16)}`);
    return packet.subarray(21, 21 + packet.readUInt16BE(19)).toString('latin1');
  };
  const talk = (m: Mobile, npc: Being): void =>
    void s.scripts.usedBeing(m, s.world.mobiles.get(npc.serial)!);
  const held = (m: Mobile): string[] =>
    ((being(m).saved['mlQuests'] as { key: string }[] | undefined) ?? []).map((q) => q.key);
  const ml = () =>
    service<{
      offer(who: Being, key: string, giver?: Being | Thing): boolean;
      progress(who: Being, key: string, objective: number, progress: number): void;
      toggle(who: Being, thing: Thing): boolean;
      tiersDone(who: Being): Readonly<Record<string, number>>;
      describe(saved: Readonly<Record<string, unknown>>): {
        tiers: { quest: string; done: number }[];
        tieredQuests: string[];
      };
      staffQuest(
        serial: number,
        name: string,
        saved: Readonly<Record<string, unknown>>,
        save: (props: Record<string, unknown>) => void,
        change: { quest: string; action: string },
      ): string | { error: string };
      staffTier(
        serial: number,
        name: string,
        saved: Readonly<Record<string, unknown>>,
        save: (props: Record<string, unknown>) => void,
        change: { quest: string; done: number },
      ): string | { error: string };
    }>('ml-quests');
  /** Has a giver offer someone a quest, and accepts it. */
  const takeFrom = (m: Mobile, key: string, giver: Being): void => {
    assert.equal(ml().offer(being(m), key, giver), true, key);
    press(m, 4);
    assert.ok(held(m).includes(key), `${key} held`);
  };
  const startQuest = (m: Mobile, key: string): void => {
    const said = ml().staffQuest(m.serial, m.name, being(m).saved, () => undefined, {
      quest: key,
      action: 'start',
    });
    assert.equal(typeof said, 'string', JSON.stringify(said));
  };
  /** Meets every objective of a held quest, talks to its giver and takes the rewards. */
  const finish = (m: Mobile, key: string, giver: Being): void => {
    const def = ML_QUESTS.get(key)!;
    def.objectives.forEach((o, i) =>
      ml().progress(being(m), key, i, 'amount' in o && o.amount ? o.amount : 1),
    );
    talk(m, giver);
    if (opened(m, QUEST_WINDOW)) press(m, COMPLETE);
    if (opened(m, QUEST_WINDOW)) press(m, ACCEPT_REWARD);
  };
  /** Drops something on a creature, as the client would. */
  const giveTo = (m: Mobile, to: Being, thing: Thing): boolean =>
    (
      s.scripts as unknown as {
        systems: { given(giver: Mobile, receiver: Mobile, item: unknown): boolean };
      }
    ).systems.given(m, mobileOf(to), s.world.items.get(thing.serial));
  const thingAt = (spot: ReturnType<typeof at>, kind: string): Thing | undefined =>
    s.world.items
      .inRange(spot.map, spot.x, spot.y, 0)
      .map((record) => s.scripts.thing(record))
      .find((one) => one.kind === kind);
  return {
    s,
    engine,
    being,
    service,
    person,
    step,
    make,
    mobileOf,
    give,
    pack,
    kinds,
    press,
    opened,
    layout,
    talk,
    held,
    ml,
    takeFrom,
    startQuest,
    finish,
    giveTo,
    thingAt,
  };
}

// ---- the quests -----------------------------------------------------------------------

describe("Stygian Abyss's quests", () => {
  test("on Mondain's Legacy's engine from Stygian Abyss on: the tiers, the forms, the words put right", () => {
    const sa = [...ML_QUESTS.values()].filter((def) => def.since === 'sa');
    assert.ok(sa.length >= 50, `${sa.length} quests of Stygian Abyss`);
    for (const key of Object.keys(QUEST_POINTS))
      assert.ok(ML_QUESTS.get(key), `${key}, which gives loyalty`);
    assert.deepEqual(
      ML_QUESTERS.get('percolem')!.tiers?.map((tier) => [tier.unlock, tier.quests.length]),
      [
        [0, 3],
        [5, 4],
        [10, 3],
      ],
    );
    assert.deepEqual(
      ML_QUESTERS.get('thepem')!.tiers?.map((tier) => tier.unlock),
      [0, 5],
    );
    assert.equal(ML_QUESTS.get('raptorlicious')?.restartDelay, 1800, "the first tier's half hour");
    assert.equal(ML_QUESTS.get('it makes me sick')?.restartDelay, 86_400, "the third tier's day");
    assert.deepEqual(ML_VARIANTS.get('boura boura'), [
      'boura boura, lowland',
      'boura boura, ruddy',
    ]);
    assert.equal(ML_QUESTS.get('boura boura, ruddy')?.recordAs, 'boura boura');
    assert.equal(ML_VARIANTS.get('the arisen')?.length, 3);
    for (const later of [
      'gathering proof',
      'gathering of evidence',
      'journey to the athenaeum isle',
    ])
      assert.equal(ML_QUESTS.get(later)?.since, 'hs', `${later} is of later years`);
    assert.equal(ML_QUESTS.get('something fishy')?.title, 1095041, "Barreraak's own title");
    assert.equal(ML_QUESTS.get('curiosities')?.refuse, 1094979, "Gretchen's own words");
    assert.equal(ML_QUESTS.get('thieves be afoot')?.onObtained !== undefined, true);
  });

  test('a tiered giver offers only its first tier until five of it are done; then the second too', async () => {
    const w = await world();
    const hero = w.person(1, at(708, 3426));
    const percolem = w.make('percolem', at(708, 3425));
    const first = new Set([1112784, 1112785, 1112786]);
    const second = new Set([1112787, 1112788, 1112789, 1112790]);
    const offered = (): number =>
      Number(/(111278\d)/.exec(w.layout(hero).replace(/1112798|1112803|1112807/g, ''))?.[1]);
    const seen = new Set<number>();
    for (let i = 0; i < 12; i++) {
      w.talk(hero, percolem);
      seen.add(offered());
      w.press(hero, 0);
    }
    assert.ok(
      [...seen].every((one) => first.has(one)),
      `only the first tier: ${[...seen].join(', ')}`,
    );
    const said = w.ml().staffTier(hero.serial, hero.name, w.being(hero).saved, () => undefined, {
      quest: 'raptorlicious',
      done: 5,
    });
    assert.match(String(said), /5 times/);
    const later = new Set<number>();
    for (let i = 0; i < 40; i++) {
      w.talk(hero, percolem);
      later.add(offered());
      w.press(hero, 0);
    }
    assert.ok(
      [...later].some((one) => second.has(one)),
      'the second tier is offered',
    );
    assert.ok(![...later].includes(1112791), 'not the third');
  });

  test('"Boura, Boura", one of its two forms, counts toward its tier when done and waits half an hour', async () => {
    const w = await world();
    const hero = w.person(1, at(708, 3426));
    const percolem = w.make('percolem', at(708, 3425));
    w.takeFrom(hero, 'boura boura, ruddy', percolem);
    w.finish(hero, 'boura boura, ruddy', percolem);
    assert.deepEqual(w.held(hero), []);
    assert.ok(w.kinds(hero).includes('dusty adventurers backpack'));
    assert.equal(w.ml().tiersDone(w.being(hero))['boura boura'], 1);
    const done = w.being(hero).saved['mlQuestsDone'] as Record<string, { until: number }>;
    assert.ok(done['boura boura'], 'remembered under its name');
    assert.equal(w.ml().offer(w.being(hero), 'boura boura, lowland'), false, 'neither form');
    const view = w.ml().describe(w.being(hero).saved);
    assert.deepEqual(view.tiers, [{ quest: 'boura boura', done: 1 }]);
    assert.ok(view.tieredQuests.includes('boura boura'));
  });

  test("Axem's quest gives its museum bag and the Gargoyle Queen's loyalty", async () => {
    const w = await world();
    const hero = w.person(1, at(657, 3417, 12));
    const axem = w.make('axem', at(657, 3416, 12));
    w.takeFrom(hero, 'a broken vase', axem);
    // Ten fragments, which raptors and sliths carry, marked for it.
    w.give(hero, 'ancient pottery fragments', 10);
    const fragments = w.pack(hero).filter((one) => one.kind === 'ancient pottery fragments');
    assert.equal(fragments[0]?.data['cliloc'], 1112990);
    for (const one of fragments) assert.equal(w.ml().toggle(w.being(hero), one), true);
    w.finish(hero, 'a broken vase', axem);
    const bag = w.pack(hero).find((one) => one.kind === 'meager museum bag');
    assert.ok(bag, 'the bag');
    const inside = bag.contents();
    assert.ok(
      inside.some((one) => one.graphic === 0x0eed && one.amount === 3000),
      '3,000 gold',
    );
    assert.ok(
      inside.some((one) => one.kind === 'ter mur reward book'),
      'a reward book',
    );
    assert.equal(w.service<QueensLoyalty>('queens-loyalty').points(w.being(hero)), 5);
  });

  test('"The Arisen" is not offered to one who may already enter the Abyss', async () => {
    const w = await world();
    const hero = w.person(1, at(1016, 3936, -42));
    assert.equal(w.ml().offer(w.being(hero), 'the arisen, gargoyle shades'), true);
    const other = w.person(2, at(1017, 3936, -42));
    w.service<SacredQuest>('sacred-quest').setEntry(w.being(other), true);
    assert.equal(w.ml().offer(w.being(other), 'the arisen, gargoyle shades'), false);
  });

  test('Dugan offers "Ending the Threat" once both "Missing" and "The Lost Brightwhistle" are done', async () => {
    const w = await world();
    const hero = w.person(1, at(1040, 1196, -46));
    const dugan = w.make('dugan', at(1041, 1196, -46));
    w.takeFrom(hero, 'missing', dugan);
    w.give(hero, 'ariel haven writ of membership', 4);
    for (const one of w
      .pack(hero)
      .filter((thing) => thing.kind === 'ariel haven writ of membership'))
      assert.equal(w.ml().toggle(w.being(hero), one), true);
    w.finish(hero, 'missing', dugan);
    assert.deepEqual(w.held(hero), []);
    assert.ok(w.kinds(hero).includes('candlewood torch'));
    assert.equal(w.ml().offer(w.being(hero), 'missing', dugan), false, 'once only');
    w.talk(hero, dugan);
    assert.equal(w.opened(hero, QUEST_WINDOW), false, 'nothing till Neville is led out');
    w.being(hero).save('mlQuestsDone', {
      ...(w.being(hero).saved['mlQuestsDone'] as object),
      'the lost brightwhistle': { until: 0, once: true, forever: true },
    });
    w.talk(hero, dugan);
    assert.match(w.layout(hero), /1095014/, 'then "Ending the Threat"');
    w.press(hero, 4);
    assert.deepEqual(w.held(hero), ['ending the threat']);
    w.finish(hero, 'ending the threat', dugan);
    assert.deepEqual(w.held(hero), []);
    w.talk(hero, dugan);
    assert.equal(w.opened(hero, QUEST_WINDOW), false, 'and never again');
  });

  test('before Stygian Abyss none of it is here', async () => {
    const w = await world('ml');
    const hero = w.person(1, { map: 0, x: 40, y: 40 });
    assert.equal(w.ml().offer(w.being(hero), 'a broken vase'), false);
    assert.equal(w.s.world.services.get('sa-quests'), undefined);
    assert.equal(w.s.world.services.get('underworld'), undefined);
  });
});

describe("what Stygian Abyss's quests give and ask for", () => {
  test('an elixir of conversion turns exactly five hundred ingots of its metal', async () => {
    const w = await world();
    const hero = w.person(1, at(800, 3400));
    const quests = w.service<SaQuests>('sa-quests');
    const elixir = w.give(hero, 'elixir of gold conversion');
    const ingots = w.give(hero, 'dull copper ingots', 499);
    quests.convert(elixir, w.being(hero));
    assert.ok(w.s.clilocs(hero).includes(1113046), 'five hundred at a time');
    ingots.setAmount(500);
    quests.convert(elixir, w.being(hero));
    assert.ok(w.s.clilocs(hero).includes(1113048));
    assert.ok(w.kinds(hero).includes('golden ingots'));
    assert.ok(!w.kinds(hero).includes('dull copper ingots'));
    assert.equal(elixir.exists, false, 'used up');
  });

  test("a treat is fed to one's own pet: its stats up, and no other until its wait is over", async () => {
    const w = await world();
    const hero = w.person(1, at(800, 3400));
    const pet = w.make('horse', at(801, 3400));
    w.s.pets().adopt(pet, w.being(hero));
    const str = pet.str;
    const treat = w.give(hero, 'irresistibly tasty treat', 2);
    w.service<SaQuests>('sa-quests').feed(treat, w.being(hero), pet);
    assert.ok(w.s.clilocs(hero).includes(1113050), 'Your pet looks much happier.');
    assert.equal(pet.str, str + Math.floor(str * 0.15));
    w.service<SaQuests>('sa-quests').feed(treat, w.being(hero), pet);
    assert.ok(w.s.clilocs(hero).includes(1113051), 'still enjoying the last');
    assert.equal(treat.amount, 1);
  });

  test('a treat fed holds through a restart: the pet has its stats again, and no other until its wait is over', async () => {
    const w = await world();
    const hero = w.person(1, at(800, 3400));
    const pet = w.make('horse', at(801, 3400));
    w.s.pets().adopt(pet, w.being(hero));
    // Carrying something, it is not stabled of itself while its master is away (from Samurai Empire on): it stays where it is.
    const pack = w.s.world.items.create(0x0e75, {
      kind: 'equipped',
      parent: pet.serial,
      layer: 21,
    });
    w.s.world.items.create(0x0eed, { kind: 'container', parent: pack.serial, x: 1, y: 1 }, 5);
    const str = pet.str;
    const treat = w.give(hero, 'irresistibly tasty treat', 2);
    w.service<SaQuests>('sa-quests').feed(treat, w.being(hero), pet);
    assert.equal(pet.str, str + Math.floor(str * 0.15));
    const again = w.s.restart();
    await again.scripts.load(null);
    again.clock.advance(100);
    const back = again.scripts.engine.creatures().find((one) => one.serial === pet.serial)!;
    assert.ok(back, 'the pet is back');
    assert.equal(back.str, str + Math.floor(str * 0.15), 'with what the treat gave');
    const quests = again.world.services.get('sa-quests') as unknown as SaQuests;
    assert.deepEqual(
      (quests.status() as { serial: number; what: string }[]).map((one) => [one.serial, one.what]),
      [[pet.serial, 'irresistibly tasty treat']],
      'and the treat is remembered',
    );
  });

  test('a treat and the vial of armor essence are two things apart: one fed after the other, each keeps its time and its wait', async () => {
    const w = await world();
    const quests = w.service<SaQuests>('sa-quests');
    const hero = w.person(1, at(800, 3400));
    const pet = w.make('horse', at(801, 3400));
    w.s.pets().adopt(pet, w.being(hero));
    const str = pet.str;
    const count = (kind: string): number => w.kinds(hero).filter((one) => one === kind).length;
    const feed = (kind: string): void => quests.feed(w.give(hero, kind), w.being(hero), pet);
    feed('tasty treat');
    feed('vial of armor essence');
    assert.equal(count('vial of armor essence'), 0, 'the vial is drunk while the treat lasts');
    assert.equal(pet.str, str + Math.floor(str * 0.05), 'and the treat is not forgotten');
    // The treat is still the treat: no other is taken, and none is piled on what it gave.
    feed('tasty treat');
    assert.equal(count('tasty treat'), 1, 'not eaten');
    assert.ok(w.s.clilocs(hero).includes(1113051), 'still enjoying the last');
    feed('vial of armor essence');
    assert.equal(count('vial of armor essence'), 1, 'not drunk');
    assert.ok(w.s.clilocs(hero).includes(1113075), 'still under the effect of armor essence');
    assert.equal(pet.str, str + Math.floor(str * 0.05));
    const status = quests.status() as { serial: number; what: string }[];
    assert.deepEqual(status.map((one) => [one.serial, one.what]).sort(), [
      [pet.serial, 'tasty treat'],
      [pet.serial, 'vial of armor essence'],
    ]);
  });

  test('the goblin floor trap kit sets a hidden trap that hurts another; Remove Trap takes traps apart', async () => {
    const w = await world();
    const quests = w.service<SaQuests>('sa-quests');
    const tinker = w.person(1, at(1100, 1100, -42));
    w.being(tinker).setSkill('Tinkering', 80);
    const kit = w.give(tinker, 'goblin floor trap kit');
    quests.setTrap(kit, w.being(tinker));
    w.s.pick(tinker, { x: 1101, y: 1100 });
    assert.ok(w.s.clilocs(tinker).includes(1113294));
    const trap = w.thingAt(at(1101, 1100), 'goblin floor trap');
    assert.ok(trap?.hidden, 'hidden');
    const victim = w.person(2, at(1101, 1100, -42));
    const hits = w.being(victim).hits;
    quests.stepTrap(trap, w.being(victim));
    w.s.clock.advance(1000);
    assert.ok(w.being(victim).hits < hits, 'hurt');
    assert.ok(w.s.clilocs(victim).includes(1095157));
    assert.equal(quests.disarmTrap(w.being(tinker), trap), true);
    assert.equal(trap.exists, false);
    assert.ok(!w.kinds(tinker).includes('floor trap component'), 'a set trap gives none');
    const wild = w.give(tinker, 'goblin floor trap');
    wild.place(at(1100, 1101, -42));
    quests.disarmTrap(w.being(tinker), wild);
    assert.ok(w.kinds(tinker).includes('floor trap component'));
  });

  test('Thepem inspects exactly twenty coloured ingots, copper among them, for a tiered quest', async () => {
    const w = await world();
    const hero = w.person(1, at(771, 3476, -20));
    const thepem = w.make('thepem', at(771, 3475, -20));
    const ingots = w.give(hero, 'copper ingots', 19);
    assert.equal(w.giveTo(hero, thepem, ingots), false);
    assert.ok(!w.kinds(hero).includes('pile of inspected copper ingots'), 'not enough');
    ingots.setAmount(20);
    assert.equal(w.giveTo(hero, thepem, ingots), true);
    assert.ok(w.kinds(hero).includes('pile of inspected copper ingots'));
    assert.ok(w.s.clilocs(hero).includes(1113041));
  });

  test('the exploding tar potion leaves everyone else within twenty tiles walking for a minute', async () => {
    const w = await world();
    const thrower = w.person(1, at(800, 3400));
    const near = w.person(2, at(810, 3400));
    const far = w.person(3, at(840, 3400));
    const tar = w.give(thrower, 'exploding tar potion');
    w.service<SaQuests>('sa-quests').throwTar(tar, w.being(thrower));
    w.s.pick(thrower, { x: 805, y: 3400 });
    w.s.clock.advance(1500);
    assert.equal(w.being(near).speed, 'walk');
    assert.equal(w.being(far).speed, 'normal');
    assert.equal(w.being(thrower).speed, 'normal');
    w.s.clock.advance(61_000);
    assert.equal(w.being(near).speed, 'normal');
  });

  test("Barreraak's ring gives its wearer a gray goblin's shape; the candlewood torch lights", async () => {
    const w = await world();
    const hero = w.person(1, at(800, 3400));
    const quests = w.service<SaQuests>('sa-quests');
    const ring = w.give(hero, 'barreraaks ring');
    assert.equal(ring.data['blessed'], true);
    quests.takeShape(ring, w.being(hero));
    assert.equal(w.being(hero).body, 334);
    quests.loseShape(ring, w.being(hero));
    assert.equal(w.being(hero).body, 400);
    const torch = w.give(hero, 'candlewood torch');
    quests.lightTorch(torch, w.being(hero));
    assert.equal(torch.graphic, 0x0a12, 'lit');
    assert.equal((torch.data['properties'] as Record<string, number>)['spellChanneling'], 1);
    quests.lightTorch(torch, w.being(hero));
    assert.equal(torch.graphic, 0x0f6b, 'put out');
  });

  test('a rotworm within two tiles of one who bears a lit candlewood torch runs from them', async () => {
    const w = await world();
    const hero = w.person(1, at(800, 3400));
    const torch = w.give(hero, 'candlewood torch');
    w.service<SaQuests>('sa-quests').lightTorch(torch, w.being(hero));
    assert.ok(w.being(hero).putOn(torch, 2), 'held in both hands');
    const worm = w.make('rotworm', at(802, 3400));
    worm.attack(w.being(hero));
    w.step(hero, at(801, 3400));
    // It turns tail for five seconds, stepping away from its prey as it thinks.
    w.s.clock.advance(2_000);
    assert.ok(worm.distanceTo(w.being(hero)) > 1, `the rotworm at ${worm.x},${worm.y}`);
  });

  test('the Abyss Reaver and the Necklace of Diligence are artifacts with their properties', async () => {
    const w = await world();
    const hero = w.person(1, at(800, 3400));
    const reaver = w.give(hero, 'abyss reaver');
    const damage = (reaver.data['properties'] as Record<string, number>)['damageIncrease']!;
    assert.ok(damage >= 25 && damage <= 35);
    assert.equal(reaver.data['slayer'], 'exorcism');
    const throwing = (reaver.data['skillBonuses'] as Record<string, number>)['Throwing']!;
    assert.ok(throwing >= 5 && throwing <= 10);
    const necklace = w.give(hero, 'necklace of diligence');
    assert.deepEqual(necklace.data['properties'], { regenMana: 1, intBonus: 5 });
    assert.equal(necklace.data['cliloc'], 1113137);
  });

  test('a rotworm slain by one on "Missing" may give up a writ; fishing the Underworld on Xenrr\'s quest, a mud puppy', async () => {
    const w = await world();
    const hero = w.person(1, at(1040, 1196, -46));
    w.startQuest(hero, 'missing');
    w.startQuest(hero, 'scraping the bottom');
    withLuck(0.05, () => {
      const worm = w.make('rotworm', at(1041, 1196, -46));
      w.s.combat.kill(w.mobileOf(worm), hero);
      w.s.clock.advance(100);
      assert.equal(
        w.service<SaQuests>('sa-quests').fished(w.being(hero), at(1040, 1196, -46)),
        true,
      );
    });
    assert.ok(w.kinds(hero).includes('ariel haven writ of membership'));
    assert.ok(w.kinds(hero).includes('mud puppy'));
    assert.equal(
      w.service<SaQuests>('sa-quests').fished(w.being(hero), at(800, 3400)),
      false,
      'not outside it',
    );
  });
});

describe("Stygian Abyss's quests written by hand", () => {
  test("Farmer Nash's field of weeds is sown with his quest; a weed pulled grows back", async () => {
    const w = await world();
    const hero = w.person(1, at(922, 3863, -40));
    const givers = w.service<{
      sowWeeds(): number;
      pullWeed(weed: Thing, by: Being): void;
      status(): { weeds: { standing: number; growing: number } };
    }>('sa-givers');
    ML_QUESTS.get('in the weeds')!.onAccept!(w.being(hero));
    assert.equal(givers.status().weeds.standing, 130);
    assert.equal(givers.sowWeeds(), 0, 'once');
    const weed = w.thingAt(at(922, 3864, -40), 'creepy weeds')!;
    withLuck(0.9, () => givers.pullWeed(weed, w.being(hero)));
    assert.equal(weed.exists, false);
    assert.equal(givers.status().weeds.growing, 1);
    const now = Date.now;
    Date.now = () => now() + 11 * 60_000;
    try {
      w.s.clock.advance(31_000);
    } finally {
      Date.now = now;
    }
    assert.equal(givers.status().weeds.standing, 130, 'grown back');
    // What hides in a weed comes out beside whoever pulled it, on their own facet.
    const before = new Set(w.s.scripts.engine.creatures().map((one) => one.serial));
    const another = w.thingAt(at(922, 3864, -40), 'creepy weeds')!;
    withLuck(0, () => givers.pullWeed(another, w.being(hero)));
    const out = w.s.scripts.engine.creatures().filter((one) => !before.has(one.serial));
    assert.deepEqual(
      out.map((one) => one.map),
      [hero.map],
    );
  });

  test('Laifem, a gargoyle, sells her carpets only to one who has helped her master Britannian weaving', async () => {
    const w = await world();
    const hero = w.person(1, at(805, 3399));
    const laifem = w.make('laifem', at(805, 3398));
    assert.equal(laifem.body, 667);
    const ask = (): string | undefined =>
      w.s.world.forbidden?.('buy', hero, w.mobileOf(laifem)) ?? undefined;
    assert.match(ask() ?? '', /don't have any carpets/);
    w.being(hero).save('laifemCarpets', true);
    assert.equal(ask(), undefined);
  });

  test('Garamon answers what he is asked of the way into the Abyss', async () => {
    const w = await world();
    const hero = w.person(1, at(1128, 1166, -12));
    w.make('garamon', at(1128, 1165, -12));
    w.s.say(hero, 'parts');
    w.s.clock.advance(100);
    assert.ok(
      [...w.s.packets(hero, 0x1c), ...w.s.packets(hero, 0xae)].some(
        (p) =>
          p.toString('latin1').includes('secret rooms') ||
          p.toString('utf16le').includes('secret rooms') ||
          Buffer.from(p).swap16().toString('utf16le').includes('secret rooms'),
      ),
      'his answer',
    );
  });
});

// ---- the Underworld ------------------------------------------------------------------------

describe("the Underworld's puzzles, as rules", () => {
  test("the Maze of Death's path: its compass shows the ways on, and the rest of its trapped ground is traps", () => {
    const [x, y] = MAZE_PATH[0]!;
    assert.equal(isTrapped(x, y), false);
    assert.equal(isTrapped(1063, 1060), true);
    assert.deepEqual(compassFrom(1062, 1060), { n: true, e: false, s: false, w: false });
    assert.equal(isTrapped(1070, 1060), false, 'beyond the trapped ground');
  });

  test('the puzzle board: moved up, crystals join or mix; down, they wear away; an even piece splits into an empty row', () => {
    const board: Board = [
      { colour: 'red', count: 1 },
      { colour: 'blue', count: 1 },
      null,
      { colour: 'green', count: 2 },
    ];
    assert.deepEqual(movePiece(board, 0, true)?.[3], { colour: 'green', count: 3 });
    assert.deepEqual(movePiece(board, 1, true)?.[0], { colour: 'green', count: 2 });
    assert.equal(movePiece(board, 1, false), undefined, 'a single will not go into an empty row');
    assert.deepEqual(movePiece(board, 3, false)?.[0], { colour: 'red', count: 1 });
    const split = movePiece([null, null, null, { colour: 'red', count: 2 }], 3, true)!;
    assert.deepEqual(split[2], { colour: 'blue', count: 1 });
    assert.deepEqual(split[3], { colour: 'green', count: 1 });
    assert.equal(solved(MAZE_PUZZLES[0]!.goal, MAZE_PUZZLES[0]!.goal), true);
  });

  test("the circuit runs from the first cell to the last without crossing itself; the cylinders are scored as a chest's", () => {
    const path = randomCircuit();
    assert.equal(path[0], 0);
    assert.equal(path.at(-1), 35);
    assert.equal(new Set(path).size, path.length);
    assert.equal(stepCircuit(0, 'n'), undefined);
    assert.equal(stepCircuit(0, 'e'), 1);
    assert.deepEqual(scoreGuess([1, 2, 3, 4, 5], [1, 3, 2, 0, 0]), { placed: 1, misplaced: 2 });
  });

  test("the experimental gem comes right on its opposite's floor, a worse colour first to its milder one", () => {
    assert.equal(revertedBy(HUES.white, HUES.pink), HUES.neutral);
    assert.equal(revertedBy(HUES.red, HUES.white), HUES.pink);
    assert.equal(revertedBy(HUES.red, HUES.blue), HUES.neutral);
    assert.equal(revertedBy(HUES.white, HUES.white), undefined);
  });
});

describe('the Underworld', () => {
  async function underworld() {
    const w = await world();
    const u = w.service<Underworld>('underworld');
    assert.ok(u.generate() > 0, 'placed');
    assert.equal(u.generate(), 0, 'once');
    return { ...w, u };
  }

  test('a vine-covered wall: the vines are in the way until an acid sac burns them, and grow back', async () => {
    const w = await underworld();
    const hero = w.person(1, at(1066, 1184, -42));
    const wall = w.thingAt(at(1064, 1184, -42), 'vine covered wall')!;
    const vines = w.thingAt(at(1065, 1184, -42), 'magic vines')!;
    w.u.useVineWall(wall, w.being(hero));
    assert.ok(w.s.clilocs(hero).includes(1111659), 'the vines get in the way');
    const sac = w.give(hero, 'acid sac');
    w.u.useAcid(sac, w.being(hero));
    w.s.pick(hero, w.s.world.items.get(vines.serial)!);
    assert.equal(vines.hidden, true, 'burnt away');
    w.u.useVineWall(wall, w.being(hero));
    w.s.clock.advance(2000);
    assert.equal(wall.hidden, true, 'the wall slides aside');
    w.s.clock.advance(15_000);
    assert.equal(vines.hidden, false, 'the vines are back');
  });

  test('the key fragments are copied and joined with the yellow one into the Tripartite Key, which opens the Abyss', async () => {
    const w = await underworld();
    const hero = w.person(1, at(1069, 1195, -42));
    const blueFragment = w.thingAt(at(1069, 1196, -42), 'blue key fragment')!;
    w.u.copyFragment(blueFragment, w.being(hero));
    w.u.copyFragment(blueFragment, w.being(hero));
    assert.equal(w.kinds(hero).filter((k) => k === 'blue key').length, 1, 'one copy');
    w.step(hero, at(1004, 1050, -30));
    w.u.copyFragment(w.thingAt(at(1004, 1051, -30), 'red key fragment')!, w.being(hero));
    const blue = w.pack(hero).find((one) => one.kind === 'blue key')!;
    w.u.joinKey(blue, w.being(hero));
    assert.ok(!w.kinds(hero).includes('tripartite key'), 'not without the yellow');
    const shadow = w.make('tyballsshadow', at(1005, 1050, -30));
    w.s.combat.kill(w.mobileOf(shadow), hero);
    w.s.clock.advance(100);
    assert.ok(w.kinds(hero).includes('yellow key'), "Tyball's Shadow gives the yellow one");
    w.u.joinKey(blue, w.being(hero));
    const key = w.pack(hero).find((one) => one.kind === 'tripartite key')!;
    assert.ok(key);
    const sacred = w.service<SacredQuest>('sacred-quest');
    assert.equal(sacred.mayEnter(w.being(hero)), false);
    w.u.useTripartiteKey(key, w.being(hero));
    assert.equal(sacred.mayEnter(w.being(hero)), true);
    assert.ok(w.s.events.some((e) => e.type === 'underworld.key'));
  });

  test('the Maze of Death: off its path a trap springs; the compass is lent at its mouth; the puzzle box gives a board once a day', async () => {
    const w = await underworld();
    const hero = w.person(1, at(1070, 1056, -34));
    w.u.useCompass(w.thingAt(at(1070, 1055, -34), 'golden compass stand')!, w.being(hero));
    assert.ok(w.kinds(hero).includes('golden compass'));
    assert.ok(w.s.clilocs(hero).includes(1113584));
    w.step(hero, at(1062, 1060, -42));
    const hits = w.being(hero).hits;
    w.step(hero, at(1062, 1059, -42));
    assert.equal(w.being(hero).hits, hits, 'safe on the path');
    w.step(hero, at(1063, 1059, -42));
    assert.ok(w.being(hero).hits < hits || w.being(hero).dead, 'a trap');
    w.step(hero, at(1068, 1027, -37));
    const box = w.thingAt(at(1068, 1026, -37), 'underworld puzzle box')!;
    w.u.usePuzzleBox(box, w.being(hero));
    const board = w.pack(hero).find((one) => one.kind === 'underworld puzzle board')!;
    assert.ok(board);
    board.remove();
    w.u.usePuzzleBox(box, w.being(hero));
    assert.ok(w.s.clilocs(hero).includes(1113413), 'a day before another');
  });

  test("Navrey's lair keeps her; her three ruins hot at once bring the roof down; her web is burnt by a popper", async () => {
    const w = await underworld();
    const navrey = w.engine.creatures().find((one) => one.kind === 'navrey');
    assert.ok(navrey, 'she is there');
    const status = w.u.status() as {
      navrey: { alive: boolean; pillars: { seconds: number }[] };
    };
    assert.equal(status.navrey.alive, true);
    assert.deepEqual(
      status.navrey.pillars.map((one) => one.seconds),
      [3, 6, 9],
    );
    const hero = w.person(1, at(1071, 848));
    const hits = navrey.hits;
    for (const spot of [at(1071, 847), at(1039, 879), at(1039, 850)]) {
      w.s.world.relocate(hero, { ...spot, y: spot.y + 1 });
      w.u.usePillar(w.thingAt(spot, 'navreys pillar')!, w.being(hero));
    }
    assert.ok(w.s.events.some((e) => e.type === 'underworld.navrey' && e.data['rain'] === true));
    w.s.clock.advance(5000);
    assert.ok(navrey.hits < hits, 'the roof comes down on her');
    w.u.web(navrey, w.being(hero));
    assert.equal(w.being(hero).frozen, true);
    const web = w.engine.thingsNear(w.being(hero), 0).find((one) => one.kind === 'spider webbing')!;
    assert.ok(web);
    assert.equal(w.u.burnWeb(web, w.being(hero)), true);
    assert.equal(w.being(hero).frozen, false);
    w.s.combat.kill(w.mobileOf(navrey), hero);
    w.s.clock.advance(100);
    assert.ok(w.s.events.some((e) => e.type === 'underworld.navrey' && e.data['slain'] === true));
  });

  test('the Puzzle Room: its teleporter wants the magic key; the circuit solved gives the copper key', async () => {
    const w = await underworld();
    const hero = w.person(1, at(1097, 1175, 0));
    w.u.stepPuzzleTeleporter(
      w.thingAt(at(1097, 1175, 0), 'puzzle room teleporter')!,
      w.being(hero),
    );
    assert.ok(w.s.clilocs(hero).includes(1113393));
    w.step(hero, at(1109, 1151, -12));
    w.u.takeMagicKey(w.thingAt(at(1109, 1150, -12), 'magic key stand')!, w.being(hero));
    w.press(hero, 2, CONFIRM_WINDOW);
    assert.ok(w.kinds(hero).includes('magic key'));
    w.step(hero, at(1091, 1170, 11));
    w.u.usePuzzleRoomBox(w.thingAt(at(1090, 1171, 11), 'puzzle room box')!, w.being(hero));
    const board = w.pack(hero).find((one) => one.kind === 'maze puzzle board')!;
    assert.ok(board);
    const path = board.data['path'] as number[];
    for (let i = 1; i < path.length; i++) {
      const from = path[i - 1]!;
      const to = path[i]!;
      const way = to === from - 6 ? 1 : to === from + 1 ? 2 : to === from + 6 ? 3 : 4;
      w.u.useMazeBoard(board, w.being(hero));
      w.press(hero, way, CIRCUIT_WINDOW);
    }
    assert.ok(w.kinds(hero).includes('copper puzzle key'));
    assert.ok(w.s.clilocs(hero).includes(1113382));
  });

  test("the Experimental Room's gem comes alive at its door", async () => {
    const w = await underworld();
    const hero = w.person(1, at(985, 1118, -42));
    const gem = w.give(hero, 'experimental gem');
    w.u.useGem(gem, w.being(hero));
    w.press(hero, 2, CONFIRM_WINDOW);
    assert.equal(gem.data['active'], true);
    assert.ok(w.s.clilocs(hero).includes(1113405));
    const status = w.u.status() as { gems: { room: number }[] };
    assert.equal(status.gems[0]?.room, 1);
    // Without a gem the first door bars the way.
    const other = w.person(2, at(984, 1117, -42));
    const barred = w.s.world.forbidden?.('step', other, at(984, 1116, -42));
    assert.ok(barred !== undefined, 'barred');
  });
});

describe("the Underworld's gem set down", () => {
  test('an experimental gem set down is not put right: it turns worse, then goes out', async () => {
    const w = await world();
    const u = w.service<Underworld>('underworld');
    assert.ok(u.generate() > 0, 'placed');
    const hero = w.person(1, at(985, 1118, -42));
    const gem = w.give(hero, 'experimental gem');
    u.useGem(gem, w.being(hero));
    w.press(hero, 2, CONFIRM_WINDOW);
    w.s.clock.advance(5500);
    assert.equal((u.status() as { gems: unknown[] }).gems.length, 1);
    gem.place(at(985, 1118, -42));
    w.s.clock.advance(20_000);
    assert.equal(gem.data['active'], undefined);
    assert.equal((u.status() as { gems: unknown[] }).gems.length, 0);
  });
});

describe('the panel and the API', () => {
  test("POST /api/characters/ml-quest-tier, GET /api/world's terMur.underworld, and POST /api/world/ter-mur underworld", async () => {
    const w = await world();
    const hero = w.person(1, at(708, 3426));
    const { buildApi } = await import('../src/admin/admin-api.ts');
    const api = buildApi({
      ctx: {
        world: w.s.world,
        scripts: w.s.scripts,
        npcs: w.s.npcs,
        combat: w.s.combat,
        accounts: { all: () => [], get: () => undefined },
        sessions: new Map(),
      } as never,
      store: undefined as never,
      settings: undefined as never,
      metrics: undefined as never,
      audit: undefined as never,
      access: undefined as never,
      webhooks: undefined as never,
      startedAt: Date.now(),
      endSessionsOf: () => undefined,
      shutdown: undefined,
    });
    const act = async (path: string, body: Record<string, unknown>): Promise<string> =>
      ((r: unknown) => (typeof r === 'string' ? r : (r as { message: string }).message))(
        await api.actions[path]!.run(body, 'boss'),
      );
    assert.match(
      await act('/api/characters/ml-quest-tier', {
        serial: hero.serial,
        quest: 'tasty treats',
        done: 5,
      }),
      /5 times/,
    );
    await assert.rejects(
      act('/api/characters/ml-quest-tier', {
        serial: hero.serial,
        quest: 'a broken vase',
        done: 1,
      }),
      /not one of a giver's tiered quests/,
    );
    const sheet = api.reads['/api/character']!('boss', new URLSearchParams({ serial: '1' })) as {
      mlQuests: { tiers: { quest: string; done: number }[] };
    };
    assert.deepEqual(sheet.mlQuests.tiers, [{ quest: 'tasty treats', done: 5 }]);
    assert.match(await act('/api/world/ter-mur', { part: 'underworld' }), /Placed \d+/);
    const read = (await api.reads['/api/world']!('boss', new URLSearchParams())) as {
      terMur: { underworld: { placed: boolean; navrey: { alive: boolean } }; quests: unknown };
    };
    assert.equal(read.terMur.underworld.placed, true);
    assert.equal(read.terMur.underworld.navrey.alive, true);
    assert.ok(read.terMur.quests);
    assert.match(
      await act('/api/world/ter-mur', { part: 'underworld', remove: true }),
      /Took away/,
    );
  });
});

describe("Ter Mur's reward books", () => {
  test('a reward book is one whose words the extractor has, with them on its pages, sealed', async () => {
    const w = await world();
    const hero = w.person(1, at(708, 3426));
    const books = w.s.world.services.get('books') as unknown as {
      read(book: Thing): { title?: string; author?: string; writable: boolean; pages: string[][] };
    };
    const book = w.being(hero).pack!.add('ter mur reward book', 1)!;
    const read = books.read(book);
    assert.equal(read.title, 'Kodeks Rit');
    assert.equal(read.author, 'Naxatilor');
    assert.equal(read.writable, false);
    assert.deepEqual(read.pages.slice(0, 2), [['vas praetim, vas '], ['kodeks']]);
  });
});

describe("Ter Mur's alchemists and the imbuing bags", () => {
  test("Thepem and Zosilem keep an alchemist's shop, Zosilem's with the glassblower's books; the meager bag is named in words", async () => {
    const w = await world();
    const thepem = w.make('thepem', at(800, 3400));
    const zosilem = w.make('zosilem', at(802, 3400));
    const shopOf = (who: Being) => who.shop;
    assert.ok(shopOf(thepem)?.sells.some((ware) => ware.item === 'refresh potion'));
    assert.ok(!shopOf(thepem)?.sells.some((ware) => ware.item === 'glassblowing book'));
    assert.ok(shopOf(zosilem)?.sells.some((ware) => ware.item === 'glassblowing book'));
    assert.ok(shopOf(zosilem)?.sells.some((ware) => ware.item === 'blowpipe'));
    const hero = w.person(1, at(801, 3401));
    const bag = w.being(hero).pack!.add('meager imbuing bag', 1)!;
    assert.equal(bag.data['cliloc'], undefined);
    assert.equal(bag.name, 'Meager Imbuing Bag');
    assert.equal(bag.contents().length, 1);
  });
});
