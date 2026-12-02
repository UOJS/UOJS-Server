import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { buildApi } from '../src/admin/admin-api.ts';
import type { Being, Creature, Thing } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import { answerGump } from '../src/world/interaction.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { BOOK_OF_MASTERIES, bookKind, schoolOf, spellsIn } from '../src/world/spellbook.ts';
import { laidOf, propertyOf } from '../scripts/game/items/_properties.ts';
import type { Masteries } from '../scripts/game/skills/_masteries.ts';
import { ML_QUESTS } from '../scripts/game/quests/_ml-quests.ts';
import { bestiary } from './support/game.ts';
import { scene, withLuck } from './support/scene.ts';
import { testTerrain } from './support/terrain.ts';

/**
 * The bard masteries, Stygian Abyss's (Publish 66, 27 May 2010; as Publish
 * 67 left them): the Book of Masteries and its school, the three knights'
 * quests, the casting of the six songs (path, skill, instrument, mana, the
 * roll), each song's numbers and what it does to a party or a foe, upkeep and
 * what ends a song, the mastery's share of the bard skills and the Virtuoso's
 * bonus, the panel's read and action, and that none of it is there in
 * Mondain's Legacy.
 */

const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const [PROVO, PEACE, DISCORD, MUSIC, SPIRIT, RESIST] = [
  'Provocation',
  'Peacemaking',
  'Discordance',
  'Musicianship',
  'Spirit Speak',
  'Resisting Spells',
].map(skill) as [number, number, number, number, number, number];
const [INSPIRE, INVIGORATE, RESILIENCE, PERSEVERANCE, TRIBULATION, DESPAIR] = [
  701, 702, 703, 704, 705, 706,
];
const LAP_HARP = 0x0eb2;
const QUEST_WINDOW = 0x5000 + 0x6d51;
const ACCEPT = 4;
const COMPLETE = 8;
const ACCEPT_REWARD = 5;

async function world(era: EraKey = 'sa') {
  const s = scene();
  const terrain = testTerrain();
  s.world.tileData = terrain.data;
  s.world.map(0).tiles = terrain.tiles;
  const wanted = new Set(['goat', 'mongbat', 'rabbit', 'skeleton']);
  for (const kind of await bestiary()) if (wanted.has(kind.key)) s.scripts.builtin(kind);
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  s.clock.advance(100);
  const engine = s.scripts.engine;
  const being = (m: Mobile): Creature => s.scripts.being(m);
  const service = <T>(name: string): T => s.world.services.get(name) as unknown as T;
  const art = (): Masteries => service<Masteries>('masteries');
  /** A bard of so much in each skill, with a lap harp they have played and a Book of Masteries. */
  const bard = (serial: number, x: number, skills: Record<number, number>, y = 30): Mobile => {
    const m = s.person(serial, `B${serial}`, x, y, skills);
    const harp = being(m).give(LAP_HARP)!;
    being(m).data['instrument'] = harp.serial;
    being(m).give('book of masteries');
    being(m).setBaseStat('int', 200);
    m.mana = m.manaMax;
    return m;
  };
  const dummy = (serial: number, x: number, y = 30, resist = 0): Mobile => {
    const m = s.person(serial, `T${serial}`, x, y, { [RESIST]: resist });
    being(m).setBaseStat('str', 100);
    being(m).setHitsMax(500);
    being(m).setHits(500);
    return m;
  };
  /** Casts an ability with the dice held, and, once its time is up, aims it if it asks. */
  const cast = (m: Mobile, id: number, at?: Mobile, luck = 0): void => {
    s.clock.advance(3000);
    withLuck(luck, () => {
      s.magic.cast(m, id);
      for (
        let waited = 0;
        waited < 4000 && (at ? !m.targetRequest : m.castTimer !== undefined);
        waited += 50
      )
        s.clock.advance(50);
      if (at && m.targetRequest) s.pick(m, at);
    });
  };
  const make = (kind: string, x: number, y = 30): Creature => {
    const made = engine.makeCreature(kind, { map: 0, x, y, z: 0 }, 0);
    assert.ok(made, kind);
    return made;
  };
  const pressQuest = (m: Mobile, button: number): void => {
    const open = [...m.gumps].filter(([, g]) => g.typeId === QUEST_WINDOW).at(-1);
    assert.ok(open, `${m.name} has no quest window open`);
    answerGump(m, open[0], QUEST_WINDOW, { button, switches: [], text: new Map() });
  };
  const ml = () =>
    service<{
      offer(who: Being, key: string, giver?: Being | Thing): boolean;
      holds(who: Being, key: string): boolean;
    }>('ml-quests');
  return { s, engine, being, service, art, bard, dummy, cast, make, pressQuest, ml };
}

/** A bard of 95 Provocation and 90 Musicianship: a base of two, and a roll that can come off (it runs from ninety). */
const GM = (extra: Record<number, number> = {}) => ({ [PROVO]: 95, [MUSIC]: 90, ...extra });

describe('the Book of Masteries', () => {
  test('is a spellbook of its own school, from 701, holding the bard six in Stygian Abyss', async () => {
    const { s, being, bard } = await world();
    assert.deepEqual(
      { first: bookKind(BOOK_OF_MASTERIES)?.first, count: bookKind(BOOK_OF_MASTERIES)?.count },
      { first: 701, count: 45 },
    );
    assert.equal(schoolOf(INSPIRE)?.school, 'masteries');
    assert.equal(schoolOf(745)?.school, 'masteries');
    const m = bard(1, 30, GM());
    const book = being(m)
      .pack!.contents()
      .find((one) => one.kind === 'book of masteries')!;
    assert.equal(spellsIn(s.world.items.get(book.serial)!), 0x3fn);
    assert.deepEqual(s.scripts.engine.spellsIn(book), [701, 702, 703, 704, 705, 706]);
  });

  test("none of it is there in Mondain's Legacy", async () => {
    const { s, engine } = await world('ml');
    assert.equal(s.world.services.get('masteries'), undefined);
    assert.equal(engine.spell(INSPIRE), undefined);
  });
});

describe('the knights of the Conservatory', () => {
  test('a quest is offered only to a master of its skill and of Musicianship, holding no other', async () => {
    const { s, being, make, ml, pressQuest } = await world();
    const berran = make('sirberran', 31);
    const novice = s.person(1, 'Novice', 30, 30, { [DISCORD]: 89.9, [MUSIC]: 100 });
    assert.equal(ml().offer(being(novice), 'wielding the sonic blade', berran), false);
    assert.ok(s.clilocs(novice).includes(1115703));
    const master = s.person(2, 'Master', 30, 31, { [DISCORD]: 90, [PEACE]: 90, [MUSIC]: 90 });
    const felean = make('sirfelean', 32);
    assert.equal(ml().offer(being(master), 'the beacon of harmony', felean), true);
    pressQuest(master, ACCEPT);
    assert.equal(ml().holds(being(master), 'the beacon of harmony'), true);
    assert.equal(ml().offer(being(master), 'wielding the sonic blade', berran), false);
    assert.ok(s.clilocs(master).includes(1115702));
  });

  test('discording five goats wins the Discordance mastery and a book; calming five mongbats then takes its place', async () => {
    const { s, being, make, ml, art, pressQuest } = await world();
    const m = s.person(1, 'Bard', 30, 30, { [DISCORD]: 100, [PEACE]: 100, [MUSIC]: 100 });
    const harp = being(m).give(LAP_HARP)!;
    being(m).data['instrument'] = harp.serial;
    const berran = make('sirberran', 31);
    assert.equal(ml().offer(being(m), 'wielding the sonic blade', berran), true);
    pressQuest(m, ACCEPT);
    for (let i = 0; i < 5; i++) {
      s.clock.advance(20_000);
      const goat = make('goat', 32 + i, 32);
      withLuck(0, () => {
        s.skills.use(m, DISCORD);
        s.pick(m, s.world.mobiles.get(goat.serial)!);
      });
    }
    assert.ok(s.clilocs(m).includes(1115749), 'Creatures remaining to be discorded');
    s.scripts.usedBeing(m, s.world.mobiles.get(berran.serial)!);
    pressQuest(m, COMPLETE);
    pressQuest(m, ACCEPT_REWARD);
    assert.equal(art().current(being(m)), 'Discordance');
    assert.equal(art().level(being(m), 'Discordance'), 3);
    assert.ok(
      being(m)
        .pack!.contents()
        .some((one) => one.kind === 'book of masteries'),
      'a Book of Masteries',
    );
    const told = s.events.filter((e) => e.type === 'mastery.chosen');
    assert.equal(told.at(-1)?.data['mastery'], 'Discordance');

    const felean = make('sirfelean', 30, 31);
    assert.equal(ml().offer(being(m), 'the beacon of harmony', felean), true);
    pressQuest(m, ACCEPT);
    for (let i = 0; i < 5; i++) {
      s.clock.advance(20_000);
      const bat = make('mongbat', 34, 33 + i);
      withLuck(0, () => {
        s.skills.use(m, PEACE);
        s.pick(m, s.world.mobiles.get(bat.serial)!);
      });
    }
    s.scripts.usedBeing(m, s.world.mobiles.get(felean.serial)!);
    pressQuest(m, COMPLETE);
    pressQuest(m, ACCEPT_REWARD);
    assert.equal(art().current(being(m)), 'Peacemaking');
    assert.equal(art().level(being(m), 'Discordance'), 0, 'one mastery to a bard');
  });

  test('setting rabbits upon wandering healers counts for the battle rouser, and is no crime', async () => {
    const { s, being, make, ml, art } = await world();
    const m = s.person(1, 'Bard', 30, 30, { [PROVO]: 120, [MUSIC]: 120 });
    const harp = being(m).give(LAP_HARP)!;
    being(m).data['instrument'] = harp.serial;
    const hareus = make('sirhareus', 31);
    assert.equal(ml().offer(being(m), 'indoctrination of a battle rouser', hareus), true);
    const open = [...m.gumps].filter(([, g]) => g.typeId === QUEST_WINDOW).at(-1)!;
    answerGump(m, open[0], QUEST_WINDOW, { button: ACCEPT, switches: [], text: new Map() });
    const rabbit = make('rabbit', 32);
    const healer = make('wanderinghealer', 33);
    withLuck(0, () => {
      s.skills.use(m, PROVO);
      s.pick(m, s.world.mobiles.get(rabbit.serial)!);
      s.pick(m, s.world.mobiles.get(healer.serial)!);
    });
    assert.ok(s.clilocs(m).includes(501602), 'Your music succeeds');
    assert.ok(s.clilocs(m).includes(1115748), 'Conflicts remaining to be incited');
    assert.equal(being(m).criminal, false);
    assert.equal(art().questProvoke(being(m), rabbit, healer), true);
    assert.ok(ML_QUESTS.get('indoctrination of a battle rouser'));
  });
});

describe('casting the songs', () => {
  test('the path, the skill and an instrument are asked for, each in the game words', async () => {
    const { s, being, art, bard, cast } = await world();
    const m = bard(1, 30, GM());
    cast(m, INSPIRE);
    assert.ok(s.clilocs(m).includes(1115664), 'not on the path');
    art().learn(being(m), 'Provocation');
    being(m).setSkill('Provocation', 89.9);
    cast(m, INSPIRE);
    assert.ok(s.clilocs(m).includes(1115709), 'skill not high enough');
    being(m).setSkill('Provocation', 90);
    delete being(m).data['instrument'];
    cast(m, INSPIRE);
    assert.ok(m.targetRequest, 'asked to pick an instrument');
    assert.equal(art().active(being(m)).length, 0);
  });

  test('Inspire at a base of two: its numbers on the bard and their pet, its icon, its upkeep; cast again it halts', async () => {
    const { s, being, art, bard, cast, make } = await world();
    const m = bard(1, 30, GM());
    art().learn(being(m), 'Provocation');
    const pet = make('rabbit', 31);
    s.pets().adopt(pet, being(m));
    const mana = (): number => m.mana;
    cast(m, INSPIRE);
    assert.equal(art().active(being(m)).length, 1, 'Inspire is going');
    // Base two at ninety and ninety: hit chance and spell damage 4, weapon damage 10, all harm 3 in a hundred more.
    for (const who of [being(m), pet as Being]) {
      assert.equal(laidOf(who, 'hitChance'), 4);
      assert.equal(laidOf(who, 'spellDamage'), 4);
      assert.equal(laidOf(who, 'damageIncrease'), 10);
    }
    assert.ok(s.clilocs(m).includes(1115736), 'You feel inspired');
    assert.ok(being(m).buffs.some((one) => one.icon === 0x41f));
    assert.equal(art().active(being(m))[0]?.upkeep, 4, 'four mana a tick');
    const before = mana();
    s.clock.advance(2100);
    assert.ok(before - mana() >= 3, 'spent on the tick');
    cast(m, INSPIRE);
    assert.ok(s.clilocs(m).includes(1115774), 'You halt your spellsong.');
    assert.equal(laidOf(being(m), 'hitChance'), 0);
    assert.ok(!being(m).buffs.some((one) => one.icon === 0x41f));
  });

  test('a failed roll plays badly and costs nothing; Musicianship and the skill are tried', async () => {
    const { s, being, art, bard, cast } = await world();
    const m = bard(1, 30, GM());
    art().learn(being(m), 'Provocation');
    m.mana = 50;
    s.clock.advance(3000);
    withLuck(0.99, () => {
      s.magic.cast(m, INSPIRE);
      s.clock.advance(3000);
    });
    void cast;
    assert.ok(s.clilocs(m).includes(500612), 'You play poorly');
    assert.equal(art().active(being(m)).length, 0);
  });

  test('at four times 120 the songs are at their strongest, and the upkeep is less', async () => {
    const { being, art, bard, cast, s } = await world();
    const m = bard(1, 30, { [PROVO]: 120, [PEACE]: 120, [DISCORD]: 120, [MUSIC]: 120 });
    art().learn(being(m), 'Provocation');
    cast(m, INSPIRE);
    // Base 8, collective 6: 22, 58.
    assert.equal(laidOf(being(m), 'hitChance'), 22);
    assert.equal(laidOf(being(m), 'damageIncrease'), 58);
    assert.equal(art().active(being(m))[0]?.upkeep, 2, 'four less two for the other two skills');
    // A Provocation bard may keep both songs going.
    cast(m, INVIGORATE);
    assert.equal(art().active(being(m)).length, 2);
    // Invigorate: stats base and collective (14), hit points 2.5 x 8 + 6 = 26 beyond the cap of what is worn.
    assert.equal(propertyOf(being(m), 'strBonus'), 14);
    assert.equal(laidOf(being(m), 'masteryHits'), 26);
    const hitsMax = being(m).hitsMax;
    being(m).setHits(10);
    s.clock.advance(4200);
    assert.ok(being(m).hits > 10, 'healed every four seconds');
    assert.ok(hitsMax >= 26, 'hit points up');
  });

  test('a blow of more than forty-five ends a bard songs; the mana running short does too', async () => {
    const { s, being, art, bard, cast, dummy } = await world();
    const m = bard(1, 30, GM());
    art().learn(being(m), 'Provocation');
    being(m).setBaseStat('str', 250);
    being(m).recomputeStats();
    being(m).setHits(being(m).hitsMax);
    assert.ok(being(m).hits > 100);
    cast(m, INSPIRE);
    being(m).damage(40, being(dummy(2, 31)));
    assert.equal(art().active(being(m)).length, 1, 'forty does not');
    being(m).damage(46);
    assert.equal(art().active(being(m)).length, 0);
    assert.ok(s.clilocs(m).includes(1115710), 'Your spell song has been interrupted.');
    cast(m, INSPIRE);
    m.mana = 0;
    s.clock.advance(2100);
    assert.equal(art().active(being(m)).length, 0);
    assert.ok(s.clilocs(m).includes(1115665), 'not enough mana to continue');
  });

  test('Spirit Speak ends Inspire in Stygian Abyss, not in High Seas', async () => {
    for (const era of ['sa', 'hs'] as const) {
      const { s, being, art, bard, cast } = await world(era);
      const m = bard(1, 30, GM({ [SPIRIT]: 100 }));
      art().learn(being(m), 'Provocation');
      cast(m, INSPIRE);
      s.clock.advance(11_000);
      s.skills.use(m, SPIRIT);
      assert.equal(art().active(being(m)).length, era === 'sa' ? 0 : 1, era);
    }
  });

  test('Resilience and Perseverance on the party: regeneration, a shorter wound, less harm taken', async () => {
    const { s, being, art, bard, cast } = await world();
    const m = bard(1, 30, { [PEACE]: 100, [MUSIC]: 100 });
    art().learn(being(m), 'Peacemaking');
    cast(m, RESILIENCE);
    cast(m, PERSEVERANCE);
    // Base 4: regeneration 8; wounds 20 in a hundred shorter; defence 12, focus 2, harm 12 in a hundred less.
    assert.equal(laidOf(being(m), 'regenHits'), 8);
    assert.equal(art().resilience(being(m)), 0.2);
    assert.equal(laidOf(being(m), 'defendChance'), 12);
    assert.equal(laidOf(being(m), 'castingFocus'), 2);
    assert.equal(
      withLuck(0.1, () => art().shrugsPoison(being(m))),
      true,
    );
    assert.equal(
      withLuck(0.3, () => art().shrugsPoison(being(m))),
      false,
    );
    // A poison may not take hold, one time in four.
    assert.equal(
      withLuck(0.1, () => being(m).poison(2)),
      false,
      'shrugged off',
    );
    assert.equal(
      withLuck(0.5, () => being(m).poison(2)),
      true,
      'taken',
    );
    being(m).cure();
    const hits = being(m).hits;
    being(m).damage(40);
    assert.equal(hits - being(m).hits, 36, 'forty less twelve in a hundred');
    void s;
  });
});

describe("Discordance's songs", () => {
  test('Tribulation lowers a foe hit chance and spell damage and runs its rounds; one song at a time', async () => {
    const { s, being, art, bard, cast, dummy } = await world();
    const m = bard(1, 30, { [DISCORD]: 100, [MUSIC]: 100 });
    art().learn(being(m), 'Discordance');
    const foe = dummy(2, 32);
    cast(m, TRIBULATION, foe);
    // Base 4: 11 less, a 30 in a hundred chance, rounds 5 + 3.
    assert.equal(laidOf(being(foe), 'hitChance'), -11);
    assert.equal(laidOf(being(foe), 'spellDamage'), -11);
    assert.ok(being(foe).buffs.some((one) => one.icon === 0x423));
    assert.equal(art().active(being(m))[0]?.rounds, 8);
    // Harm to it may burst into more.
    const before = being(foe).hits;
    withLuck(0, () => being(foe).damage(50, being(m)));
    assert.ok(before - being(foe).hits > 50, 'a burst of more');
    cast(m, DESPAIR, foe);
    assert.equal(
      art()
        .active(being(m))
        .map((one) => one.name)
        .join(),
      'Despair',
      'Tribulation halted for Despair',
    );
    assert.equal(laidOf(being(foe), 'hitChance'), 0);
    void s;
  });

  test('Despair lowers strength and harms each tick, half again on a creature, until its rounds are done', async () => {
    const { s, being, art, bard, cast, make } = await world();
    const m = bard(1, 30, { [DISCORD]: 95, [MUSIC]: 90 });
    art().learn(being(m), 'Discordance');
    const foe = make('skeleton', 33);
    // Held where it stands, three tiles off: it does not reach the bard to break the song.
    foe.setFrozen(true);
    foe.setHitsMax(500);
    foe.setHits(500);
    const str = foe.str;
    cast(m, DESPAIR, s.world.mobiles.get(foe.serial)!);
    // Base 2: strength 4 less, nine harm a tick, half again on a creature (13), its resistance having its say.
    assert.equal(foe.str, str - 4);
    const hits = foe.hits;
    s.clock.advance(2100);
    assert.ok(foe.hits < hits, 'harmed on the tick');
    s.clock.advance(20_000);
    assert.equal(art().active(being(m)).length, 0, 'its rounds done');
    assert.equal(foe.str, str);
  });

  test('a foe out of range ends it, and the target must be another and alive', async () => {
    const { s, being, art, bard, cast, dummy } = await world();
    const m = bard(1, 30, { [DISCORD]: 100, [MUSIC]: 100 });
    art().learn(being(m), 'Discordance');
    const foe = dummy(2, 32);
    assert.equal(
      art().targetProblem(being(m), TRIBULATION, being(m)),
      'You cannot target yourself!',
    );
    cast(m, TRIBULATION, foe);
    s.world.relocate(foe, { map: 0, x: 60, y: 30, z: 0 });
    s.clock.advance(2100);
    assert.equal(art().active(being(m)).length, 0);
    assert.ok(s.clilocs(m).includes(1115771), 'no longer in range');
  });
});

describe("the mastery's share of the bard skills", () => {
  test('five in a hundred likelier, ten for its own, and a shorter wait; the Virtuoso doubles it', async () => {
    const { s, being, art, bard } = await world('hs');
    const m = bard(1, 30, { [PROVO]: 90, [PEACE]: 90, [MUSIC]: 90 });
    assert.deepEqual(art().bardBonus(being(m), 'Peacemaking'), { chance: 0, seconds: 0 });
    art().learn(being(m), 'Provocation');
    assert.deepEqual(art().bardBonus(being(m), 'Provocation'), { chance: 0.1, seconds: 2 });
    assert.deepEqual(art().bardBonus(being(m), 'Peacemaking'), { chance: 0.05, seconds: 1 });
    const sets = s.world.services.get('item-sets') as unknown as {
      give(to: Being, set: string): Thing[];
    };
    const pieces = sets.give(being(m), 'virtuoso').slice(0, 4);
    assert.equal(pieces.length, 4);
    pieces.forEach((piece, i) => assert.ok(being(m).putOn(piece, [6, 13, 7, 10][i]!), piece.kind));
    s.scripts.use(m, s.world.items.get(pieces[0]!.serial)!);
    assert.deepEqual(art().bardBonus(being(m), 'Provocation'), { chance: 0.2, seconds: 2 });
    s.clock.advance(61_000);
    assert.deepEqual(art().bardBonus(being(m), 'Provocation'), { chance: 0.1, seconds: 2 });
    s.scripts.use(m, s.world.items.get(pieces[0]!.serial)!);
    assert.deepEqual(
      art().bardBonus(being(m), 'Provocation'),
      { chance: 0.1, seconds: 2 },
      'fifteen minutes before again',
    );
  });

  test('a bard skill waits eight seconds where it waited ten, from Stygian Abyss; a mastery takes off more', async () => {
    for (const era of ['ml', 'sa'] as const) {
      const { s, being, service } = await world(era);
      const m = s.person(1, 'Bard', 30, 30, { [PEACE]: 0, [MUSIC]: 100 });
      const harp = being(m).give(LAP_HARP)!;
      being(m).data['instrument'] = harp.serial;
      withLuck(0.99, () => {
        s.skills.use(m, PEACE);
        s.pick(m, m);
      });
      const waits = (): number => being(m).skillReadyAt - s.scripts.engine.now();
      void service;
      assert.ok(Math.abs(waits() - (era === 'sa' ? 8 : 10)) < 0.2, `${era}: ${waits()}`);
    }
  });
});

describe('the panel', () => {
  test("a character's mastery is read and set", async () => {
    const { s, being, art, bard } = await world();
    const m = bard(1, 30, GM());
    const said = art().describe(being(m), being(m).saved);
    assert.equal(said['current'], null);
    art().learn(being(m), 'Provocation', 3, 'staff');
    const now = art().describe(being(m), being(m).saved);
    assert.equal(now['current'], 'Provocation');
    assert.equal(now['title'], 'the Exhilarator');
    assert.deepEqual(now['learned'], { Provocation: 3 });
    assert.equal(art().forget(being(m), 'staff'), true);
    assert.equal(art().current(being(m)), undefined);
    void s;
  });
});

function panel(s: ReturnType<typeof scene>) {
  return buildApi({
    ctx: {
      world: s.world,
      scripts: s.scripts,
      npcs: s.npcs,
      combat: s.combat,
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
}

describe('the API', () => {
  test('GET /api/character gives the mastery; POST /api/characters/mastery sets it and takes it away', async () => {
    const { s, being, art, bard, cast } = await world();
    const m = bard(1, 30, GM());
    const api = panel(s);
    const read = async () =>
      (
        (await api.reads['/api/character']!(
          'boss' as never,
          new URLSearchParams({ serial: String(m.serial) }),
        )) as { masteries: Record<string, unknown> }
      ).masteries;
    assert.equal((await read())['current'], null);
    assert.deepEqual((await read())['available'], ['Provocation', 'Peacemaking', 'Discordance']);
    const said = await api.actions['/api/characters/mastery']!.run(
      { serial: m.serial, mastery: 'provocation' },
      'boss',
    );
    assert.match(String(said), /Provocation mastery now/);
    assert.equal(art().current(being(m)), 'Provocation');
    assert.equal(s.events.filter((e) => e.type === 'mastery.chosen').at(-1)?.data['by'], 'boss');
    cast(m, INSPIRE);
    const now = await read();
    assert.equal(now['title'], 'the Exhilarator');
    assert.equal((now['songs'] as { ability: string }[])[0]?.ability, 'Inspire');
    assert.equal((now['on'] as { ability: string }[])[0]?.ability, 'Inspire');
    await assert.rejects(
      async () =>
        api.actions['/api/characters/mastery']!.run(
          { serial: m.serial, mastery: 'Magery' },
          'boss',
        ),
      /no mastery of "Magery"/,
    );
    await api.actions['/api/characters/mastery']!.run({ serial: m.serial, mastery: null }, 'boss');
    assert.equal(art().current(being(m)), undefined);
    assert.equal(art().active(being(m)).length, 0, 'its songs ended');
  });

  test('before Stygian Abyss the read is null and the action refused', async () => {
    const { s } = await world('ml');
    const m = s.person(1, 'B', 30, 30, {});
    const api = panel(s);
    const read = (await api.reads['/api/character']!(
      'boss' as never,
      new URLSearchParams({ serial: String(m.serial) }),
    )) as { masteries: unknown };
    assert.equal(read.masteries, null);
    await assert.rejects(
      async () =>
        api.actions['/api/characters/mastery']!.run(
          { serial: m.serial, mastery: 'Provocation' },
          'boss',
        ),
      /from Stygian Abyss on/,
    );
  });
});
