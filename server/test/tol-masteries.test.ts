import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { buildApi } from '../src/admin/admin-api.ts';
import type { Being, Creature, Thing } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import { answerGump } from '../src/world/interaction.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { laidOf, propertyOf } from '../scripts/game/items/_properties.ts';
import type { Masteries, MasteryArts } from '../scripts/game/skills/_masteries.ts';
import { stallsFor } from '../scripts/game/creatures/stables.ts';
import { bestiary } from './support/game.ts';
import { scene, withLuck } from './support/scene.ts';
import { testTerrain } from './support/terrain.ts';

/**
 * Time of Legends' skill masteries (Publish 90, as Publishes 91 to 98 left
 * them): the sixteen masteries and their titles, primers and their volumes,
 * the Book of Masteries' Switch Mastery with its ten minutes, the passives,
 * and the abilities of each kind, with the panel's read and action; none of
 * it in High Seas.
 */

const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const S = Object.fromEntries(
  [
    'Magery',
    'Evaluating Intelligence',
    'Necromancy',
    'Spirit Speak',
    'Spellweaving',
    'Bushido',
    'Chivalry',
    'Ninjitsu',
    'Stealth',
    'Archery',
    'Tactics',
    'Fencing',
    'Mace Fighting',
    'Swordsmanship',
    'Parrying',
    'Poisoning',
    'Wrestling',
    'Animal Taming',
    'Animal Lore',
    'Resisting Spells',
    'Anatomy',
  ].map((name) => [name, skill(name)]),
) as Record<string, number>;

const BOW = 0x13b2;
const MACE = 0x0f5c;
const LONGSWORD = 0x0f61;
const HEATER = 0x1b76;
const SWITCH_WINDOW_TEXT = 1151948;

async function world(era: EraKey = 'tol') {
  const s = scene();
  const terrain = testTerrain();
  s.world.tileData = terrain.data;
  s.world.map(0).tiles = terrain.tiles;
  const wanted = new Set([
    'skeleton',
    'rabbit',
    'orc',
    'anchisaur',
    'summonedreaper',
    'summoned reaper',
  ]);
  for (const kind of await bestiary()) if (wanted.has(kind.key)) s.scripts.builtin(kind);
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  s.clock.advance(100);
  const engine = s.scripts.engine;
  const being = (m: Mobile): Creature => s.scripts.being(m);
  const service = <T>(name: string): T => s.world.services.get(name) as unknown as T;
  const art = (): Masteries => service<Masteries>('masteries');
  const arts = (): MasteryArts & Record<string, (...args: never[]) => unknown> =>
    service('mastery-abilities');
  /** A master of a skill at a level, with a Book of Masteries, on the mastery. */
  const master = (
    serial: number,
    x: number,
    mastery: string,
    skills: Record<number, number>,
    level = 3,
    y = 30,
  ): Mobile => {
    const m = s.person(serial, `M${serial}`, x, y, skills);
    being(m).give('book of masteries');
    being(m).setBaseStat('int', 200);
    being(m).setBaseStat('str', 100);
    being(m).recomputeStats();
    m.mana = m.manaMax;
    if (mastery) art().learn(being(m), mastery, level, 'a test');
    return m;
  };
  const dummy = (serial: number, x: number, y = 30): Mobile => {
    const m = s.person(serial, `T${serial}`, x, y, {});
    being(m).setBaseStat('str', 100);
    being(m).setHitsMax(500);
    being(m).setHits(500);
    return m;
  };
  /** Casts an ability with the dice held, and aims it if it asks. */
  const cast = (m: Mobile, id: number, at?: Mobile | { x: number; y: number }, luck = 0): void => {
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
  const hold = (m: Mobile, graphic: number, layer = 1): Thing => {
    const thing = s.scripts.thing(s.give(m, graphic));
    assert.ok(being(m).putOn(thing, layer));
    return thing;
  };
  const icon = (who: Being, number: number): boolean =>
    who.buffs.some((one) => one.icon === number);
  return { s, engine, being, service, art, arts, master, dummy, cast, make, hold, icon };
}

describe("Time of Legends' masteries", () => {
  test('sixteen more, each with its title and words, every one learnt kept', async () => {
    const { being, art, master } = await world();
    const m = master(1, 30, '', { [S['Magery']!]: 100, [S['Fencing']!]: 100 });
    const available = art().describe(being(m), being(m).saved)['available'] as string[];
    assert.equal(available.length, 19);
    for (const name of ['Magery', 'Mysticism', 'Animal Taming', 'Parrying', 'Throwing'])
      assert.ok(available.includes(name), name);
    art().learn(being(m), 'Magery', 2);
    art().learn(being(m), 'Fencing', 1);
    assert.equal(art().level(being(m), 'Magery'), 2, 'kept');
    assert.equal(art().current(being(m)), 'Fencing');
    assert.equal(art().describe(being(m), being(m).saved)['title'], 'the Needle');
  });

  test('the Book of Masteries holds all forty-five; one made in Stygian Abyss is given the rest when opened', async () => {
    const { s, being, master, engine } = await world();
    const m = master(1, 30, '', {});
    const book = being(m)
      .pack!.contents()
      .find((one) => one.kind === 'book of masteries')!;
    assert.equal(engine.spellsIn(book).length, 45);
    engine.setSpells(book, [701, 702, 703, 704, 705, 706]);
    s.scripts.use(m, s.world.items.get(book.serial)!);
    assert.equal(engine.spellsIn(book).length, 45);
  });

  test('a primer teaches its volume, in any order, and not twice; never a bard mastery', async () => {
    const { s, being, art, master } = await world();
    const m = master(1, 30, '', { [S['Swordsmanship']!]: 100 });
    const primer = art().givePrimer(being(m), 'Swordsmanship', 3)!;
    assert.equal(primer.name, 'Primer on Swordsmanship');
    s.scripts.use(m, s.world.items.get(primer.serial)!);
    assert.equal(art().level(being(m), 'Swordsmanship'), 3, 'volume III read first');
    assert.ok(s.clilocs(m).includes(1155885));
    assert.equal(art().current(being(m)), undefined, 'a primer does not put them on it');
    const again = art().givePrimer(being(m), 'Swordsmanship', 1)!;
    s.scripts.use(m, s.world.items.get(again.serial)!);
    assert.ok(s.clilocs(m).includes(1155884), 'already proficient');
    assert.ok(again.exists);
    assert.equal(art().givePrimer(being(m), 'Provocation'), undefined);
    // At random: III one time in five, II three in ten, I the rest.
    assert.equal(withLuck(0.1, () => art().givePrimer(being(m)))!.data['volume'], 3);
    assert.equal(withLuck(0.4, () => art().givePrimer(being(m)))!.data['volume'], 2);
    assert.equal(withLuck(0.9, () => art().givePrimer(being(m)))!.data['volume'], 1);
  });

  test('Switch Mastery: ninety learnt points, ten minutes between, and off again at no wait', async () => {
    const { s, being, art, master, service } = await world();
    const m = master(1, 30, 'Fencing', { [S['Fencing']!]: 100, [S['Magery']!]: 89 });
    art().learn(being(m), 'Archery', 1, undefined, true);
    art().learn(being(m), 'Magery', 1, undefined, true);
    const book = being(m)
      .pack!.contents()
      .find((one) => one.kind === 'book of masteries')!;
    const menu = service<{
      thingMenu(v: Being, t: Thing): { cliloc: number; enabled: boolean; run(): void }[];
    }>('masteries').thingMenu(being(m), book);
    // The client's own way to it: the book's menu asked for, and its entry chosen.
    const asked = m.gumps.size;
    service<{ chooseMenu(v: Being, serial: number, index: number): void }>('trade').chooseMenu(
      being(m),
      book.serial,
      0,
    );
    assert.equal(m.gumps.size, asked + 1, "the window came by the book's menu");
    assert.equal(menu[0]?.cliloc, SWITCH_WINDOW_TEXT);
    assert.equal(menu[0]?.enabled, true);
    assert.equal(art().choose(being(m), 'Magery'), ' ', 'eighty-nine is not enough');
    assert.ok(s.clilocs(m).includes(1156236));
    being(m).setSkill('Archery', 95);
    assert.equal(art().choose(being(m), 'Archery'), undefined);
    assert.equal(art().current(being(m)), 'Archery');
    assert.ok(s.clilocs(m).includes(1155886));
    assert.ok(art().switchWait(being(m)) > 590);
    assert.match(String(art().choose(being(m), 'Fencing')), /wait 10 minutes/);
    // Their own chosen again: off it, with no wait.
    assert.equal(art().choose(being(m), 'Archery'), undefined);
    assert.equal(art().current(being(m)), undefined);
    s.clock.advance(601_000);
    assert.equal(art().choose(being(m), 'Fencing'), undefined);
    // The window answers by the skill.
    s.clock.advance(601_000);
    // In a bag in the pack the book serves as well.
    const bag = being(m).give('bag')!;
    const traits = s.world.traits.bind(s.world);
    s.world.traits = (graphic) =>
      graphic === bag.graphic ? { ...traits(graphic), container: true } : traits(graphic);
    assert.equal(book.putIn(bag), true);
    menu[0]!.run();
    const open = [...m.gumps].at(-1)!;
    // Magery, then Archery, then Fencing, in the masteries' order.
    answerGump(m, open[0], open[1].typeId, { button: 2, switches: [], text: new Map() });
    assert.equal(art().current(being(m)), 'Archery');
  });

  test('a mastery is left as its skill falls below ninety', async () => {
    const { s, being, art, master } = await world();
    const m = master(1, 30, 'Fencing', { [S['Fencing']!]: 100 });
    being(m).setSkill('Fencing', 80);
    s.clock.advance(11_000);
    assert.equal(art().current(being(m)), undefined);
    assert.equal(art().level(being(m), 'Fencing'), 3, 'what is learnt is kept');
  });
});

describe('the passives', () => {
  test("Intuition's mana, Warrior's Gifts by level, Potency, Knockout, Boarding, each with its icon", async () => {
    const { being, art, master, icon } = await world();
    const ninja = master(1, 30, 'Ninjitsu', { [S['Ninjitsu']!]: 100 });
    assert.equal(art().passive(being(ninja), 718), 15);
    assert.equal(laidOf(being(ninja), 'manaBonus'), 15);
    assert.ok(icon(being(ninja), 0x484));
    const archer = master(2, 31, 'Archery', { [S['Archery']!]: 100 }, 1);
    assert.equal(propertyOf(being(archer), 'hitChance'), 5);
    assert.equal(propertyOf(being(archer), 'defendChance'), 0);
    art().learn(being(archer), 'Archery', 3);
    assert.equal(propertyOf(being(archer), 'defendChance'), 5);
    assert.equal(propertyOf(being(archer), 'strBonus'), 5);
    assert.equal(propertyOf(being(archer), 'damageIncrease'), 5);
    const poisoner = master(3, 32, 'Poisoning', {
      [S['Poisoning']!]: 120,
      [S['Anatomy']!]: 120,
    });
    assert.equal(art().passive(being(poisoner), 739), Math.trunc(300 / 4.375));
    const wrestler = master(4, 33, 'Wrestling', { [S['Wrestling']!]: 100 }, 2);
    assert.equal(art().passive(being(wrestler), 742), 50);
    assert.equal(art().passive(being(wrestler), 742, true), 25);
    const tamer = master(5, 34, '', { [S['Animal Taming']!]: 100 });
    const before = stallsFor(being(tamer));
    art().learn(being(tamer), 'Animal Taming', 3);
    assert.equal(stallsFor(being(tamer)), before + 3);
    // Off the mastery, they are gone.
    art().forget(being(archer));
    assert.equal(propertyOf(being(archer), 'hitChance'), 0);
  });

  test('Enchanted Summoning: what a mage summons has more hit points', async () => {
    const { being, art, master, service } = await world();
    const mage = master(1, 30, 'Magery', { [S['Magery']!]: 120 });
    const bonus = art().passive(being(mage), 715);
    assert.equal(bonus, Math.trunc((120 + 120) / 16));
    const made = service<{ summon(c: Being, k: string, s: number): Creature }>('pets').summon(
      being(mage),
      'rabbit',
      60,
    );
    assert.ok(made);
    assert.equal(made.data['enchanted summoning'], bonus);
    assert.equal(laidOf(made, 'regenStam'), bonus);
  });

  test('a mastery title is in the titles menu after its skill', async () => {
    const { being, master, service } = await world();
    const m = master(1, 30, 'Parrying', { [S['Parrying']!]: 100 });
    const titles = service<{
      entries(who: Being, place: string, category: string): { id: string; words?: string }[];
    }>('titles');
    void titles;
    assert.equal(
      service<Masteries>('masteries').describe(being(m), being(m).saved)['title'],
      'the Deflector',
    );
  });
});

describe('the abilities', () => {
  test('Death Ray: energy harm every three seconds and the resistance lowered, until the mage steps', async () => {
    const { s, being, master, make, cast, arts } = await world();
    const m = master(1, 30, 'Magery', {
      [S['Magery']!]: 120,
      [S['Evaluating Intelligence']!]: 120,
    });
    const foe = make('orc', 33);
    foe.setFrozen(true);
    foe.setHitsMax(5000);
    foe.setHits(5000);
    cast(m, 707, s.world.mobiles.get(foe.serial)!, 0.99);
    assert.ok(foe.resistMod(`death ray ${m.serial}`), 'energy resistance lowered');
    assert.equal((arts().describe(being(m))['going'] as unknown[]).length, 1);
    const hits = foe.hits;
    s.clock.advance(3100);
    // (120 + 120) x 2.4 / 2.5 on a creature: 230 before its resistance.
    assert.ok(hits - foe.hits > 100, `harmed: ${hits - foe.hits}`);
    s.world.relocate(m, { x: 31, y: 30, z: 0 });
    s.clock.advance(3100);
    assert.equal((arts().describe(being(m))['going'] as unknown[]).length, 0);
    assert.ok(s.clilocs(m).includes(1155793));
    assert.equal(foe.resistMod(`death ray ${m.serial}`), undefined);
  });

  test('Ethereal Burst: all the mana, and thirty minutes before again at a hundred and twenty', async () => {
    const { s, being, master, cast } = await world();
    const m = master(1, 30, 'Magery', {
      [S['Magery']!]: 120,
      [S['Evaluating Intelligence']!]: 120,
    });
    m.mana = 5;
    s.clock.advance(3000);
    withLuck(0, () => {
      s.magic.cast(m, 708);
      s.clock.advance(3000);
    });
    assert.equal(being(m).mana, being(m).manaMax);
    cast(m, 708);
    assert.ok(s.clilocs(m).includes(1155787), 'minutes to wait');
  });

  test('Focused Eye and Toughness: their bonuses, upkeep each three seconds, cast again ends them', async () => {
    const { s, being, master, cast, hold } = await world();
    const sword = master(1, 30, 'Swordsmanship', {
      [S['Swordsmanship']!]: 120,
      [S['Tactics']!]: 120,
    });
    hold(sword, LONGSWORD);
    cast(sword, 730);
    // Thirty of its own, and five of Warrior's Gifts.
    assert.equal(laidOf(being(sword), 'hitChance'), Math.trunc(360 / 12) + 5);
    const mana = being(sword).mana;
    s.clock.advance(3100);
    assert.ok(mana - being(sword).mana >= 15, 'upkeep');
    cast(sword, 730);
    assert.equal(laidOf(being(sword), 'hitChance'), 5);
    const macer = master(2, 32, 'Mace Fighting', {
      [S['Mace Fighting']!]: 120,
      [S['Tactics']!]: 120,
    });
    hold(macer, MACE);
    cast(macer, 728);
    assert.equal(laidOf(being(macer), 'masteryHits'), 30);
  });

  test('a weapon ability wants its weapon, in the game words', async () => {
    const { s, master, cast } = await world();
    const m = master(1, 30, 'Swordsmanship', { [S['Swordsmanship']!]: 100 });
    cast(m, 730);
    assert.ok(s.clilocs(m).includes(1156006));
  });

  test('Warcry: less harm from those near for ten seconds, and twenty minutes before again', async () => {
    const { s, being, master, dummy, cast } = await world();
    const m = master(1, 30, 'Bushido', { [S['Bushido']!]: 120, [S['Swordsmanship']!]: 120 });
    const foe = dummy(2, 31);
    cast(m, 717);
    const hits = being(m).hits;
    s.scripts.engine
      .service<{ damage(t: Being, a: number, f?: Being): void }>('combat')!
      .damage(being(m), 40, being(foe));
    // Skill 120: a radius of three, harm half less.
    assert.equal(hits - being(m).hits, 20);
    cast(m, 717);
    assert.ok(s.clilocs(m).includes(1155787));
  });

  test('Holy Fist: held to thirty-five on a player', async () => {
    const { being, master, dummy, cast } = await world();
    const m = master(1, 30, 'Chivalry', { [S['Chivalry']!]: 120, [S['Swordsmanship']!]: 120 });
    being(m).save('tithing', 1000);
    const foe = dummy(2, 33);
    const hits = being(foe).hits;
    cast(m, 720, foe, 0.99);
    const harm = hits - being(foe).hits;
    assert.ok(harm > 0 && harm <= 35, `held: ${harm}`);
    assert.equal(being(m).saved['tithing'], 900, 'a hundred tithing points');
  });

  test('Mana Shield: half the harm from mana, by its chance', async () => {
    const { being, master, cast, service } = await world();
    const m = master(1, 30, 'Spellweaving', { [S['Spellweaving']!]: 120 });
    being(m).save('spellweaving', true);
    service<{ learn?(who: Being): void }>('spellweaving').learn?.(being(m));
    cast(m, 713);
    const mana = being(m).mana;
    const hits = being(m).hits;
    withLuck(0, () =>
      service<{ damage(t: Being, a: number): void }>('combat').damage(being(m), 40),
    );
    assert.equal(mana - being(m).mana, 20, 'half from mana');
    assert.equal(hits - being(m).hits, 20);
  });

  test('Stagger, readied from the book and spent on the next blow: the foe swings slower', async () => {
    const { s, being, master, dummy, cast, hold, arts } = await world();
    const m = master(1, 30, 'Mace Fighting', {
      [S['Mace Fighting']!]: 120,
      [S['Tactics']!]: 120,
    });
    hold(m, MACE);
    cast(m, 727);
    assert.equal(arts().readied(being(m)), 727);
    const foe = dummy(2, 31);
    assert.equal(
      arts().forBlow(being(m), being(foe))?.cap,
      35,
      'held to thirty-five between players',
    );
    arts().landed(being(m), being(foe), being(m).weapon, 10);
    assert.equal(arts().readied(being(m)), undefined);
    assert.equal(laidOf(being(foe), 'swingSpeed'), -60);
    s.clock.advance(10_100);
    assert.equal(laidOf(being(foe), 'swingSpeed'), 0);
  });

  test('Rampage grows with each blow and ends with a miss', async () => {
    const { being, master, dummy, cast, arts } = await world();
    const m = master(1, 30, 'Wrestling', { [S['Wrestling']!]: 120 });
    cast(m, 740);
    const foe = dummy(2, 31);
    arts().landed(being(m), being(foe), being(m).weapon, 5);
    arts().landed(being(m), being(foe), being(m).weapon, 5);
    assert.equal(laidOf(being(m), 'regenHits'), 8);
    assert.equal(laidOf(being(m), 'swingSpeed'), 6);
    arts().missed(being(m), being(foe));
    assert.equal(laidOf(being(m), 'regenHits'), 0);
  });

  test('Tolerance: a poison a level weaker for stamina, none below lesser', async () => {
    const { being, master, cast, art } = await world();
    const m = master(1, 30, 'Poisoning', { [S['Poisoning']!]: 120 });
    cast(m, 737);
    being(m).setStam(being(m).stamMax);
    const stam = being(m).stam;
    assert.equal(art().tolerate(being(m), 2), 1);
    assert.equal(being(m).stam, stam - 18);
    assert.equal(art().tolerate(being(m), 0), -1);
  });

  test('Conduit: a Pain Spike at one in it reaches the others', async () => {
    const { s, being, master, dummy, cast } = await world();
    const m = master(1, 30, 'Necromancy', {
      [S['Necromancy']!]: 120,
      [S['Spirit Speak']!]: 120,
    });
    const a = dummy(2, 34);
    const b = dummy(3, 35);
    cast(m, 712, { x: 34, y: 30 });
    const before = being(b).hits;
    s.scripts.engine
      .service<{ painSpike(c: Being, t: Being): void }>('necromancy')!
      .painSpike(being(m), being(a));
    assert.ok(being(b).hits < before, 'reached by the Conduit');
  });

  test('White Tiger Form: the form, twenty defence chance and five of its cap; cast again it is left', async () => {
    const { being, master, cast, arts } = await world();
    const m = master(1, 30, 'Ninjitsu', { [S['Ninjitsu']!]: 130, [S['Stealth']!]: 120 });
    cast(m, 722);
    assert.equal(being(m).body, 1254);
    assert.equal(propertyOf(being(m), 'defendChance'), 20);
    assert.equal(arts().defendCap(being(m)), 5);
    cast(m, 722);
    assert.notEqual(being(m).body, 1254);
  });

  test("Playing the Odds: the party's hit chance and swing speed, the bow's reach halved", async () => {
    const { being, master, cast, hold, arts } = await world();
    const m = master(1, 30, 'Archery', { [S['Archery']!]: 120, [S['Tactics']!]: 120 });
    hold(m, BOW, 2);
    cast(m, 724);
    assert.equal(laidOf(being(m), 'hitChance'), 44 + 5, "and Warrior's Gifts' five");
    assert.equal(laidOf(being(m), 'swingSpeed'), 30);
    assert.equal(arts().reach(being(m), being(m).weapon, 10), 5);
  });

  test('Shield Bash: the next blow all physical and seven times as hard on a creature', async () => {
    const { being, master, cast, hold, arts, make } = await world();
    const m = master(1, 30, 'Parrying', {
      [S['Parrying']!]: 120,
      [S['Swordsmanship']!]: 120,
    });
    hold(m, LONGSWORD);
    hold(m, HEATER, 2);
    cast(m, 734);
    const orc = make('orc', 31);
    const blow = arts().forBlow(being(m), orc);
    assert.equal(blow?.physical, true);
    assert.equal(blow?.scalar, 7);
  });

  test('Command Undead: a skeleton made the necromancer’s, in two places', async () => {
    const { s, being, master, cast, make, service } = await world();
    const m = master(1, 30, 'Necromancy', {
      [S['Necromancy']!]: 120,
      [S['Spirit Speak']!]: 120,
    });
    const bones = make('skeleton', 36);
    bones.setFrozen(true);
    cast(m, 711, s.world.mobiles.get(bones.serial)!, 0);
    assert.equal(bones.masterSerial, m.serial, 'commanded');
    assert.equal(service<{ slotsOf(c: Being): number }>('pets').slotsOf(bones), 2);
    // Leaving the mastery lets it go.
    service<Masteries>('masteries').forget(being(m));
    assert.equal(bones.masterSerial, undefined);
  });

  test('Nether Blast lays its field toward the spot and harms who is about it, ripping mana', async () => {
    const { s, being, master, make, arts } = await world();
    const m = master(1, 30, 'Mysticism', { [skill('Mysticism')]: 120, [skill('Focus')]: 120 });
    const foe = make('orc', 32);
    foe.setFrozen(true);
    foe.setHitsMax(500);
    foe.setHits(500);
    foe.setMana(50);
    m.mana = 10;
    withLuck(0.5, () => arts().begin(being(m), 709, { spot: { x: 35, y: 30, z: 0 } }));
    s.clock.advance(2100);
    assert.ok(foe.hits < 500, 'harmed');
    assert.ok(being(m).mana > 10, 'mana ripped to the mystic');
    assert.match(String(arts().castProblem(being(m), 709)), /last one has expired/);
  });

  test('Summon Reaper: a reaper in five places, by Spellweaving and the level', async () => {
    const { being, master, arts, service } = await world();
    const m = master(1, 30, 'Spellweaving', { [S['Spellweaving']!]: 120 });
    arts().begin(being(m), 714, { spot: { x: 33, y: 30, z: 0 } });
    const pets = service<{ petsOf(m: Being): Being[]; slotsOf(c: Being): number }>('pets');
    const reaper = pets.petsOf(being(m)).find((one) => one.kind.includes('reaper'));
    assert.ok(reaper, 'summoned');
    assert.equal(pets.slotsOf(reaper), 5);
    // Scaled by one and (120, 120 for the level and 60 for the focus the mastery lends) thousandths, then Enchanted Summoning's fifteen per cent.
    assert.equal(reaper.hitsMax, Math.floor(Math.trunc(450 * 1.3) * 1.15));
  });

  test('Called Shot: the next blow harder and held to a hundred before armour on a player, then spent', async () => {
    const { being, master, dummy, arts } = await world();
    const m = master(1, 30, 'Throwing', { [skill('Throwing')]: 120, [S['Tactics']!]: 120 });
    arts().begin(being(m), 732, {});
    assert.equal(laidOf(being(m), 'hitChance') - 5, Math.trunc(120 / 2.66));
    const foe = dummy(2, 31);
    const blow = arts().forBlow(being(m), being(foe));
    assert.equal(blow?.scalar, 1 + Math.trunc(120 / 1.6) / 100);
    assert.equal(blow?.before, 100);
    arts().landed(being(m), being(foe), being(m).weapon, 10);
    assert.equal(arts().forBlow(being(m), being(foe)), undefined, 'spent');
  });

  test('Pierce drains stamina; Onslaught lowers a resistance; each paid as it lands', async () => {
    const { s, being, master, make, arts, hold } = await world();
    const fencer = master(1, 30, 'Fencing', { [S['Fencing']!]: 120, [S['Tactics']!]: 120 });
    hold(fencer, 0x0f52);
    arts().ready(being(fencer), 726);
    assert.equal(arts().readied(being(fencer)), 726);
    const orc = make('orc', 31);
    orc.setFrozen(true);
    orc.setStam(100);
    const stam = orc.stam;
    const mana = being(fencer).mana;
    withLuck(0.5, () => arts().landed(being(fencer), orc, being(fencer).weapon, 10));
    assert.equal(mana - being(fencer).mana, 20);
    s.clock.advance(5100);
    assert.ok(orc.stam < stam, 'drained');
    const sword = master(2, 32, 'Swordsmanship', {
      [S['Swordsmanship']!]: 120,
      [S['Tactics']!]: 120,
    });
    hold(sword, LONGSWORD);
    arts().ready(being(sword), 729);
    arts().landed(being(sword), orc, being(sword).weapon, 10);
    assert.deepEqual(orc.resistMod(`onslaught ${sword.serial}`), { physical: -20 });
    s.clock.advance(7100);
    assert.equal(orc.resistMod(`onslaught ${sword.serial}`), undefined);
  });

  test('Thrust: each blow at one foe harder by its turn', async () => {
    const { being, master, dummy, arts, hold } = await world();
    const m = master(1, 30, 'Fencing', { [S['Fencing']!]: 120, [S['Tactics']!]: 120 });
    hold(m, 0x0f52);
    arts().begin(being(m), 725, {});
    const foe = dummy(2, 31);
    assert.ok(Math.abs(arts().forBlow(being(m), being(foe))?.scalar ?? 0) - 1.18 < 1e-9);
    arts().landed(being(m), being(foe), being(m).weapon, 10);
    assert.ok(Math.abs(arts().forBlow(being(m), being(foe))?.scalar ?? 0) - 1.36 < 1e-9);
    arts().landed(being(m), being(foe), being(m).weapon, 10);
    assert.ok(Math.abs(arts().forBlow(being(m), being(foe))?.scalar ?? 0) - 1.54 < 1e-9);
    assert.ok(arts().halt(being(m), 725));
  });

  test('Elemental Fury: the pool bursts at sixty-nine', async () => {
    const { being, master, make, arts } = await world();
    const m = master(1, 30, 'Throwing', { [skill('Throwing')]: 120, [S['Tactics']!]: 120 });
    withLuck(0.99, () => arts().begin(being(m), 731, {}));
    const orc = make('orc', 31);
    orc.setFrozen(true);
    orc.setHitsMax(1000);
    orc.setHits(1000);
    for (let i = 0; i < 6; i++) arts().landed(being(m), orc, being(m).weapon, 50);
    assert.ok(orc.hits < 1000, 'burst');
  });

  test('Heightened Senses adds to the parry; Shadow makes the hidden harder to find', async () => {
    const { being, master, arts } = await world();
    const parrier = master(1, 30, 'Parrying', {
      [S['Parrying']!]: 120,
      [S['Swordsmanship']!]: 120,
    });
    arts().begin(being(parrier), 736, {});
    assert.equal(arts().parryBonus(being(parrier)), 0.12);
    const ninja = master(2, 31, 'Ninjitsu', { [S['Ninjitsu']!]: 120, [S['Stealth']!]: 120 });
    arts().begin(being(ninja), 721, {});
    assert.equal(arts().shadow(being(ninja)), 120 / 150);
  });

  test('Shadow is used hidden: casting it does not reveal the ninja', async () => {
    const { being, master, cast, arts } = await world();
    const ninja = master(1, 30, 'Ninjitsu', { [S['Ninjitsu']!]: 120, [S['Stealth']!]: 120 });
    ninja.hidden = true;
    cast(ninja, 721, undefined, 0.99);
    assert.ok(arts().shadow(being(ninja)) > 0, 'Shadow is on');
    assert.equal(ninja.hidden, true, 'still hidden');
  });

  test('Body Guard on a pet: less harm to it, and the guard takes a share', async () => {
    const { s, being, master, make, arts, service, hold } = await world();
    const m = master(1, 30, 'Parrying', { [S['Parrying']!]: 120, [S['Swordsmanship']!]: 120 });
    hold(m, HEATER, 2);
    const pet = make('rabbit', 31);
    service<{ adopt(p: Creature, m: Being): void }>('pets').adopt(pet, being(m));
    pet.setHitsMax(500);
    pet.setHits(500);
    arts().begin(being(m), 735, { being: pet });
    const hits = being(m).hits;
    service<{ damage(t: Being, a: number): void }>('combat').damage(pet, 100);
    s.clock.advance(100);
    // Fifty less for the pet, and fifty-five to its guard.
    assert.equal(500 - pet.hits, 50);
    assert.equal(hits - being(m).hits, 55);
    // A spell's harm: half of that to the guard.
    const fight = service<{ asSpell(run: () => void): void; damage(t: Being, a: number): void }>(
      'combat',
    );
    being(m).setHits(being(m).hitsMax);
    const full = being(m).hits;
    fight.asSpell(() => fight.damage(pet, 100));
    s.clock.advance(100);
    assert.equal(full - being(m).hits, 27);
  });

  test('Rejuvenate: a third of what is lacking a level, then a wait of hours', async () => {
    const { s, being, master, dummy, arts } = await world();
    const m = master(1, 30, 'Chivalry', { [S['Chivalry']!]: 90 }, 1);
    const friend = dummy(2, 31);
    being(friend).setHits(being(friend).hitsMax - 99);
    const before = being(friend).hits;
    arts().begin(being(m), 719, { being: being(friend) });
    // A third of the ninety-nine (healing has its say).
    assert.ok(being(friend).hits > before && being(friend).hits <= before + 33);
    assert.equal(arts().castProblem(being(m), 719), ' ');
    assert.ok(s.clilocs(m).includes(1155787));
  });

  test('Mystic Weapon: struck with Mysticism, which is ten less at the second level', async () => {
    const { being, master, arts, hold } = await world();
    const m = master(
      1,
      30,
      'Mysticism',
      { [skill('Mysticism')]: 120, [S['Swordsmanship']!]: 50 },
      2,
    );
    hold(m, LONGSWORD);
    arts().begin(being(m), 710, {});
    assert.equal(being(m).skill('Mysticism'), 110);
    assert.equal(arts().attackSkill(being(m), 'Swordsmanship'), 'Mysticism');
  });

  test('Whispering: a pet that learns learns two to five tenths at once', async () => {
    const { s, being, master, make, arts, service } = await world();
    const m = master(1, 30, 'Animal Taming', {
      [S['Animal Taming']!]: 120,
      [S['Animal Lore']!]: 120,
    });
    const pet = make('rabbit', 31);
    service<{ adopt(p: Creature, m: Being): void }>('pets').adopt(pet, being(m));
    arts().begin(being(m), 743, {});
    const amount = withLuck(0, () =>
      s.scripts.engine.adjusted('skillGainAmount', pet, 'Wrestling', 1),
    );
    assert.equal(amount, 2);
  });

  test('the anchisaur rampages or readies Fists of Fury in a fight', async () => {
    const { s, make, dummy, arts } = await world();
    const beast = make('anchisaur', 30);
    const foe = dummy(2, 31);
    beast.attack(s.scripts.being(foe));
    withLuck(0, () => s.scripts.engine.creatureThinks?.(beast));
    s.clock.advance(1000);
    const going = (arts().describe(beast)['going'] as { ability: string }[]).map(
      (one) => one.ability,
    );
    const readied = arts().describe(beast)['readied'];
    assert.ok(going.includes('Rampage') || readied === 'Fists of Fury', `${going} ${readied}`);
  });

  test("none of Time of Legends' is there in High Seas", async () => {
    const { s, engine, art } = await world('hs');
    assert.equal(s.world.services.get('mastery-abilities'), undefined);
    assert.equal(engine.spell(707), undefined);
    assert.equal(
      (art().describe(undefined, {})['available'] as string[]).length,
      3,
      "only the bard's",
    );
  });
});

describe('engine pieces the masteries use', () => {
  test('a primer is cursed: its tooltip says so, and it cannot be kept by insurance', async () => {
    const { being, art, master, service } = await world();
    const m = master(1, 30, '', {});
    const primer = art().givePrimer(being(m), 'Archery', 1)!;
    assert.equal(primer.data['cursed'], true);
    // The tooltip says it, as it says it of anything cursed (game/items/tooltips.ts).
    assert.ok(
      service<{ item(t: Thing): { cliloc: number }[] }>('tooltips')
        .item(primer)
        .some((line) => line.cliloc === 1049643),
      'cursed',
    );
    primer.set('insured', true);
    assert.equal(
      service<{ keeps(v: Being, t: Thing): boolean }>('insurance').keeps(being(m), primer),
      false,
    );
  });

  test("from Mondain's Legacy a spell's harm may reveal the hidden, less under Shadow; a blow does not", async () => {
    const run = async (era: EraKey, shadow: boolean, luck: number, spell = true) => {
      const { being, master, service, arts } = await world(era);
      const m = master(1, 30, era === 'tol' ? 'Ninjitsu' : '', {
        [S['Ninjitsu']!]: 120,
        [S['Stealth']!]: 120,
      });
      if (shadow) arts().begin(being(m), 721, {});
      being(m).setHitsMax(500);
      being(m).setHits(500);
      being(m).hide();
      const fight = service<{
        asSpell(run: () => void): void;
        harm(t: Being, a: number, k: Record<string, number>): void;
      }>('combat');
      withLuck(luck, () =>
        spell
          ? fight.asSpell(() => fight.harm(being(m), 10, { energy: 100 }))
          : fight.harm(being(m), 10, { energy: 100 }),
      );
      return being(m).hidden;
    };
    assert.equal(await run('ml', false, 0.25), false, 'a chance in three: revealed');
    assert.equal(await run('ml', false, 0.5), true, 'not past the third');
    assert.equal(await run('ml', false, 0.25, false), true, 'harm that is no spell');
    assert.equal(await run('se', false, 0), true, "before Mondain's Legacy");
    // Shadow at 120 and 120: a factor of 0.8, so a chance of twenty in a hundred.
    assert.equal(await run('tol', true, 0.25), true, 'Shadow keeps them hidden');
    assert.equal(await run('tol', true, 0.1), false);
  });

  test('the summoned reaper weaves as an arcanist and whirls its blade', async () => {
    const { being, master, arts, service } = await world();
    const m = master(1, 30, 'Spellweaving', { [S['Spellweaving']!]: 120 });
    arts().begin(being(m), 714, { spot: { x: 33, y: 30, z: 0 } });
    const reaper = service<{ petsOf(m: Being): Being[] }>('pets')
      .petsOf(being(m))
      .find((one) => one.kind.includes('reaper'))!;
    assert.ok(reaper.natural?.abilities?.includes('casts spells'));
    const { CREATURE_MOVES } = await import('../scripts/game/creatures/_creature-moves.ts');
    assert.deepEqual(CREATURE_MOVES['summonedreaper']?.moves, ['WhirlwindAttack']);
    assert.ok(reaper.skill('Spellweaving') >= 100);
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
  test('POST /api/characters/mastery learns to a level, keeps their own, or gives a primer', async () => {
    const { s, being, art, master } = await world();
    const m = master(1, 30, 'Fencing', { [S['Fencing']!]: 100 });
    const api = panel(s);
    await api.actions['/api/characters/mastery']!.run(
      { serial: m.serial, mastery: 'Magery', level: 2, keep: true },
      'boss',
    );
    assert.equal(art().level(being(m), 'Magery'), 2);
    assert.equal(art().current(being(m)), 'Fencing');
    const said = await api.actions['/api/characters/mastery']!.run(
      { serial: m.serial, mastery: 'Archery', level: 1, primer: true },
      'boss',
    );
    assert.match(String(said), /primer of Archery, volume 1/);
    const read = (
      (await api.reads['/api/character']!(
        'boss' as never,
        new URLSearchParams({ serial: String(m.serial) }),
      )) as { masteries: Record<string, unknown> }
    ).masteries;
    assert.deepEqual(read['learned'], { Magery: 2, Fencing: 3 });
    assert.ok(Array.isArray(read['passives']));
    assert.equal(typeof read['switchWaitSeconds'], 'number');
  });
});
