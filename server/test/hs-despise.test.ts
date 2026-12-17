import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Creature, Thing } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { client } from '../src/scripting/index.ts';
import {
  AREAS,
  BOSS_ENTRANCE,
  KICK,
  artifactChance,
  karmaForKill,
  powerLabel,
  within,
} from '../scripts/game/features/despise/_data.ts';
import type { Despise } from '../scripts/game/features/despise/index.ts';
import { bestiary } from './support/game.ts';
import { scene, withLuck, type Scene } from './support/scene.ts';

/**
 * Despise's revamp (High Seas, Publish 78, Trammel): its armies' powers and
 * growth, the wisp orbs, the levels' rules, the Call to Arms and the Final
 * Battle, putrid hearts and the mysterious wisp's shop, the artifacts, and
 * nothing of it before High Seas. On Trammel at its own size, without
 * terrain.
 */

// The times Despise keeps (the next Call to Arms, a battle's phases, the shop's restock) are by the
// real clock, so that they hold over a restart: here the real clock moves with the game's.
const realNow = Date.now;
let ahead = 0;
Date.now = () => realNow() + ahead;

const TRAMMEL = 1;
const GOOD = { x: 5450, y: 560 };
const EVIL = { x: 5450, y: 700 };
const LOWER = { x: 5450, y: 850 };

const KINDS = new Set([
  'phantom',
  'naba',
  'darkmane',
  'hellion',
  'silenii',
  'fairy',
  'despiseunicorn',
  'ursadane',
  'adrianthegloriouslord',
  'androsthedreadlord',
  'ensorcledwisp',
  'corruptedwisp',
  'mysteriouswisp',
  'horse',
]);

async function world(era: EraKey = 'hs', s: Scene = scene()) {
  s.world.maps.set(TRAMMEL, {
    id: TRAMMEL,
    name: 'Trammel',
    width: 7168,
    height: 4096,
    fileIndex: TRAMMEL,
    tiles: undefined,
  });
  for (const kind of await bestiary()) if (KINDS.has(kind.key)) s.scripts.builtin(kind);
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  // Despise's own scripts load (what other systems in the making say is theirs).
  assert.deepEqual(
    s.scripts.errors.filter((e) => /despise|wisp|adrian|andros|phantom|silenii/i.test(e.where)),
    [],
  );
  s.clock.advance(100);
  const engine = s.scripts.engine;
  const being = (m: Mobile): Being => s.scripts.being(m);
  const despise = (): Despise => s.world.services.get('despise') as unknown as Despise;
  const step = (m: Mobile, spot: { x: number; y: number; z?: number }): void => {
    s.world.relocate(m, { map: TRAMMEL, z: 0, ...spot });
    s.scripts.stepped(m);
  };
  const person = (serial: number, spot: { x: number; y: number }, karma = 0) => {
    const m = s.person(serial, `P${serial}`, 10, 10);
    s.world.relocate(m, { map: TRAMMEL, z: 0, ...spot });
    being(m).save('young', undefined);
    being(m).save('karma', karma);
    return m;
  };
  const make = (kind: string, spot: { x: number; y: number }): Creature => {
    const made = engine.makeCreature(kind, { map: TRAMMEL, z: 0, ...spot }, 0);
    assert.ok(made, kind);
    return made;
  };
  const pack = (m: Mobile): Thing[] => being(m).pack?.contents() ?? [];
  const has = (m: Mobile, kind: string): Thing | undefined =>
    pack(m).find((one) => one.kind === kind);
  const use = (m: Mobile, thing: Thing): void =>
    void s.scripts.use(m, s.world.items.get(thing.serial)!);
  const pickBeing = (m: Mobile, who: Being): void => s.pick(m, s.world.mobiles.get(who.serial)!);
  const pickThing = (m: Mobile, thing: Thing): void => s.pick(m, s.world.items.get(thing.serial)!);
  /** Time passes, a second at a time, as the game's clocks see it. */
  const pass = (ms: number): void => {
    for (let gone = 0; gone < ms; gone += 1000) {
      ahead += Math.min(1000, ms - gone);
      s.clock.advance(Math.min(1000, ms - gone));
    }
  };
  return {
    s,
    engine,
    pass,
    being,
    despise,
    step,
    person,
    make,
    pack,
    has,
    use,
    pickBeing,
    pickThing,
  };
}

type World = Awaited<ReturnType<typeof world>>;

/** An ankh of a side placed by the system, and a player given its orb. */
function ankhOrb(w: World, m: Mobile, side: 'good' | 'evil'): Thing {
  w.despise().generate();
  const ankh = w.s.scripts.engine
    .thingsNear(w.being(m), 9999)
    .find((one) => one.kind === 'despise ankh' && one.data['side'] === side);
  assert.ok(ankh, `the ${side} ankh`);
  const spot = ankh.spot!;
  w.s.world.relocate(w.s.world.mobiles.get(w.being(m).serial)!, {
    map: TRAMMEL,
    x: spot.x + 1,
    y: spot.y + 1,
    z: 0,
  });
  w.use(m, ankh);
  const orb = w.has(m, 'wisp orb');
  assert.ok(orb, 'an orb');
  return orb;
}

describe("Despise's revamp", () => {
  test('nothing of it before High Seas', async () => {
    const w = await world('sa');
    assert.equal(w.s.world.services.get('despise'), undefined);
  });

  test("the armies' power is their level's, their standing their side's, their karma their power's", async () => {
    const w = await world();
    const up = withLuck(0, () => w.make('phantom', EVIL));
    const growth = w.despise().growthOf(up)!;
    assert.equal(growth.power, 1);
    assert.equal(growth.side, 'evil');
    assert.equal(growth.karma, -500);
    assert.equal(up.data['notoriety'], client.noto.murderer);
    const deep = withLuck(0.99, () => w.make('silenii', LOWER));
    assert.equal(w.despise().growthOf(deep)!.power, 8);
    assert.equal(w.despise().growthOf(deep)!.karma, 8 * 500);
    assert.equal(deep.data['notoriety'], client.noto.innocent);
    // Grown to its power: strength forty a point, at least (give or take five).
    assert.ok(deep.str >= 8 * 40 - 5, `strength ${deep.str}`);
    assert.equal(powerLabel(8), 1153300);
    assert.equal(powerLabel(15), 1153308);
  });

  test('the good go for players of less than 1,000 karma, the evil for those of 1,000 or more', async () => {
    const w = await world();
    const good = withLuck(0, () => w.make('silenii', GOOD));
    const evil = withLuck(0, () => w.make('phantom', GOOD));
    const plain = w.being(w.person(1, GOOD, 0));
    const virtuous = w.being(w.person(2, GOOD, 1000));
    assert.equal(w.engine.forbidden('harm', good, plain), undefined);
    assert.notEqual(w.engine.forbidden('harm', good, virtuous), undefined);
    assert.notEqual(w.engine.forbidden('harm', evil, plain), undefined);
    assert.equal(w.engine.forbidden('harm', evil, virtuous), undefined);
  });

  test('an ankh gives an orb of its side to one of that karma, one at a time', async () => {
    const w = await world();
    const neutral = w.person(1, GOOD, 0);
    w.despise().generate();
    const ankh = w.engine
      .thingsNear(w.being(neutral), 9999)
      .find((one) => one.kind === 'despise ankh' && one.data['side'] === 'good')!;
    w.s.world.relocate(neutral, { map: TRAMMEL, x: ankh.spot!.x + 1, y: ankh.spot!.y, z: 0 });
    w.use(neutral, ankh);
    assert.ok(w.s.clilocs(neutral).includes(1153350));
    assert.equal(w.has(neutral, 'wisp orb'), undefined);
    const good = w.person(2, GOOD, 500);
    const orb = ankhOrb(w, good, 'good');
    assert.equal((orb.data['despiseOrb'] as { side: string }).side, 'good');
    w.use(good, ankh);
    assert.ok(w.s.clilocs(good).includes(1153357));
    assert.ok(w.s.events.some((e) => e.type === 'despise.orb'));
  });

  test('an orb possesses a creature of power five or less, sets its leash and aggression, and releases it', async () => {
    const w = await world();
    const m = w.person(1, GOOD, -500);
    const orb = ankhOrb(w, m, 'evil');
    w.s.world.relocate(m, { map: TRAMMEL, ...EVIL, z: 0 });
    const strong = withLuck(0.99, () => w.make('phantom', LOWER));
    w.s.world.relocate(w.s.world.mobiles.get(strong.serial)!, {
      map: TRAMMEL,
      x: EVIL.x + 1,
      y: EVIL.y,
      z: 0,
    });
    w.use(m, orb);
    w.pickBeing(m, strong);
    assert.ok(w.s.clilocs(m).includes(1153336), 'too powerful');
    const weak = withLuck(0, () => w.make('phantom', { x: EVIL.x + 2, y: EVIL.y }));
    w.use(m, orb);
    w.pickBeing(m, weak);
    assert.equal(weak.data['boundTo'], w.being(m).serial);
    assert.equal(weak.data['steeredBy'], 'despise');
    // The orb aimed at itself: the long leash; at the creature: aggressive.
    w.use(m, orb);
    w.pickThing(m, orb);
    assert.equal((orb.data['despiseOrb'] as { leash: string }).leash, 'long');
    w.use(m, orb);
    w.pickBeing(m, weak);
    assert.equal((orb.data['despiseOrb'] as { aggression: string }).aggression, 'aggressive');
    assert.equal(orb.hue, 1914);
    const lines = w
      .despise()
      .orbTooltip(orb)
      .map((line) => line.cliloc);
    assert.deepEqual(lines, [1153329, 1153306, 1153272, 1153265, 1153260, 1153267]);
    // Too weak to conscript (power one); released.
    w.despise().conscript(orb, w.being(m));
    assert.ok(w.s.clilocs(m).includes(1153311));
    w.despise().release(orb);
    assert.equal(weak.data['boundTo'], undefined);
    assert.ok(w.s.clilocs(m).includes(1153335));
  });

  test('a kill grows the possessed creature: karma, progress, power, hearts, and turned it reaches fifteen', async () => {
    const w = await world();
    const m = w.person(1, EVIL, -500);
    const orb = ankhOrb(w, m, 'evil');
    const pet = withLuck(0, () => w.make('phantom', EVIL));
    w.despise().bind(orb, pet);
    const victim = withLuck(0, () => w.make('silenii', GOOD));
    // A good victim costs karma: a tenth of its 500, all its health done.
    assert.equal(karmaForKill(500, victim.hitsMax, victim.hitsMax), -50);
    withLuck(0.5, () => w.despise().credit(victim, pet, victim.hitsMax));
    const growth = w.despise().growthOf(pet)!;
    assert.equal(growth.power, 2, 'progress of one reached its power of one');
    assert.equal(growth.progress, 0);
    assert.equal(growth.karma, -550);
    assert.ok(w.s.clilocs(m).includes(1153294));
    assert.ok(w.s.clilocs(m).includes(1153282));
    const hearts = w.has(m, 'putrid heart');
    const count = hearts ? w.despise().heartsIn(hearts) : 0;
    assert.ok(count >= 8 && count <= 10, `hearts ${count}`);
    // Evil victims raise its karma until it is good: the other side, its most fifteen.
    const evilOne = withLuck(0.99, () => w.make('hellion', LOWER));
    for (let i = 0; i < 30 && growth.side === 'evil'; i++)
      withLuck(0.5, () => w.despise().credit(evilOne, pet, evilOne.hitsMax));
    assert.equal(growth.side, 'good');
    assert.equal(growth.maxPower, 15);
    assert.equal(pet.data['notoriety'], client.noto.innocent);
    assert.ok(w.s.clilocs(m).includes(1153293));
    // It never passes its most.
    for (let i = 0; i < 200; i++) withLuck(0.5, () => w.despise().credit(evilOne, pet, 1));
    assert.ok(growth.power <= 15);
  });

  test('a possessed creature that kills with a single blow, never having harmed its victim before, is credited the kill', async () => {
    const w = await world();
    const m = w.person(1, EVIL, -500);
    const orb = ankhOrb(w, m, 'evil');
    const pet = withLuck(0, () => w.make('phantom', EVIL));
    w.despise().bind(orb, pet);
    const victim = withLuck(0, () => w.make('silenii', { x: EVIL.x + 1, y: EVIL.y }));
    withLuck(0.5, () => victim.damage(1_000_000, pet));
    assert.equal(victim.dead, true);
    const growth = w.despise().growthOf(pet)!;
    assert.equal(growth.power, 2, 'grown by the kill');
    assert.equal(growth.karma, -550);
  });

  test('a possessed creature follows its anchor, and defends its master', async () => {
    const w = await world();
    const m = w.person(1, EVIL, -500);
    const orb = ankhOrb(w, m, 'evil');
    w.s.world.relocate(m, { map: TRAMMEL, ...EVIL, z: 0 });
    const pet = withLuck(0, () => w.make('phantom', { x: EVIL.x + 6, y: EVIL.y }));
    w.despise().bind(orb, pet);
    assert.equal(orb.hue, 1912, 'following: out of its leash');
    for (let i = 0; i < 40 && pet.distanceTo(w.being(m)) > 1; i++) w.pass(500);
    assert.ok(pet.distanceTo(w.being(m)) <= 1, `beside its master, ${pet.distanceTo(w.being(m))}`);
    const foe = withLuck(0, () => w.make('silenii', { x: EVIL.x - 2, y: EVIL.y }));
    (foe as Creature).attack(w.being(m));
    for (let i = 0; i < 10 && !pet.fighting; i++) w.pass(500);
    assert.ok(pet.fighting?.is(foe), 'it defends its master');
  });

  test('a possessed creature is saved, still bound to its orb after a restart, and follows its master back in the game', async () => {
    const w = await world();
    const m = w.person(1, EVIL, -500);
    const orb = ankhOrb(w, m, 'evil');
    w.s.world.relocate(m, { map: TRAMMEL, ...EVIL, z: 0 });
    const pet = withLuck(0, () => w.make('phantom', { x: EVIL.x + 6, y: EVIL.y }));
    w.despise().bind(orb, pet);
    const power = w.despise().growthOf(pet)!.power;

    const after = await world('hs', w.s.restart());
    const back = after.engine.creatures().find((one) => one.serial === pet.serial);
    assert.ok(back, 'it is back');
    assert.equal(back.data['despiseOrb'], orb.serial, 'it knows its orb');
    assert.equal(after.despise().growthOf(back)?.power, power, 'as strong as it was');
    const master = after.s.enter(m.serial);
    after.s.world.relocate(master, { map: TRAMMEL, ...EVIL, z: 0 });
    for (let i = 0; i < 40 && back.distanceTo(after.being(master)) > 1; i++) after.pass(500);
    assert.ok(back.distanceTo(after.being(master)) <= 1, 'beside its master again');
  });

  test('no magic carries anyone into Despise; recall leaves it', async () => {
    const w = await world();
    const despise = w.despise();
    const spot = { map: TRAMMEL, ...GOOD };
    assert.ok(despise.travelForbidden('recallTo', spot));
    assert.ok(despise.travelForbidden('gateFrom', spot));
    assert.ok(despise.travelForbidden('mark', spot));
    assert.equal(despise.travelForbidden('recallFrom', spot), undefined);
    assert.equal(despise.travelForbidden('teleportTo', spot), undefined);
    // Magic asks with whoever travels: staff go where they will.
    const magic = w.s.world.services.get('magic') as unknown as {
      travelForbidden(how: string, spot: object, who?: Being): string | undefined;
    };
    const player = w.being(w.person(1, { x: 1000, y: 1000 }));
    const gm = w.person(2, { x: 1000, y: 1000 });
    gm.accessLevel = 2;
    assert.ok(magic.travelForbidden('recallTo', spot, player));
    assert.equal(magic.travelForbidden('recallTo', spot, w.being(gm)), undefined);
    assert.equal(
      despise.travelForbidden('recallTo', { map: 0, ...GOOD }),
      undefined,
      'Felucca has none of it',
    );
  });

  test('a pet past the way in is sent out, and nobody goes into the depths without an orb', async () => {
    const w = await world();
    const m = w.person(1, { x: KICK[0], y: KICK[1] }, 500);
    const horse = w.make('horse', { x: KICK[0] + 1, y: KICK[1] });
    w.s.pets().adopt(horse, w.being(m));
    w.step(w.s.world.mobiles.get(horse.serial)!, GOOD);
    w.pass(1000);
    assert.ok(within(KICK, horse.x, horse.y), `the horse at ${horse.x}, ${horse.y}`);
    assert.ok(w.s.clilocs(m).includes(1153192));
    w.step(m, LOWER);
    w.pass(1500);
    const me = w.being(m);
    assert.ok(within(KICK, me.x, me.y), 'sent back');
    assert.ok(w.s.clilocs(m).includes(1153347));
  });

  test('the orb is lost carried out of Despise', async () => {
    const w = await world();
    const m = w.person(1, GOOD, 500);
    const orb = ankhOrb(w, m, 'good');
    w.step(m, GOOD);
    w.step(m, { x: 1000, y: 1000 });
    assert.equal(orb.exists, false);
    assert.ok(w.s.clilocs(m).includes(1153233));
  });

  test("the Call to Arms, the Final Battle, the overlord's shield and lieutenant, his artifacts and the clearing", async () => {
    const w = await world();
    const m = w.person(1, GOOD, -500);
    const orb = ankhOrb(w, m, 'evil');
    w.s.world.relocate(m, { map: TRAMMEL, ...EVIL, z: 0 });
    const pet = withLuck(0.99, () => w.make('phantom', LOWER));
    w.s.world.relocate(w.s.world.mobiles.get(pet.serial)!, {
      map: TRAMMEL,
      x: EVIL.x + 1,
      y: EVIL.y,
      z: 0,
    });
    w.despise().bind(orb, pet);
    w.despise().conscript(orb, w.being(m));
    assert.ok(w.s.clilocs(m).includes(1153310));
    assert.match(w.despise().callToArms(), /evil army/);
    assert.ok(w.s.clilocs(m).includes(1153332));
    assert.ok(w.s.clilocs(m).includes(1153337));
    // A minute later: Adrian rises, and the conscripted are carried to the depths.
    w.pass(66_000);
    const status = w.despise().status() as {
      battle: { phase: string; boss: { kind: string; serial: number } };
    };
    assert.equal(status.battle.phase, 'battle');
    assert.equal(status.battle.boss.kind, 'adrianthegloriouslord');
    const me = w.being(m);
    assert.ok(
      within(BOSS_ENTRANCE, me.x, me.y) || within(BOSS_ENTRANCE, me.x - 1, me.y),
      `at ${me.x}, ${me.y}`,
    );
    assert.ok(within(AREAS.lower, pet.x, pet.y), 'its creature with it');
    const boss = w.s.scripts.being(w.s.world.mobiles.get(status.battle.boss.serial)!);
    // Only the possessed harm him.
    const before = boss.hits;
    boss.damage(500, me);
    assert.equal(boss.hits, before, 'a player does nothing');
    boss.damage(500, pet);
    assert.equal(boss.hits, before - 500);
    // His lieutenant comes; with it a third less.
    w.pass(6_000);
    w.s.scripts.engine.creatureThinks(boss);
    assert.ok(
      w.engine.creatures().some((one) => one.kind === 'ensorcledwisp'),
      'the lieutenant',
    );
    const now = boss.hits;
    boss.damage(300, pet);
    assert.equal(boss.hits, now - 201);
    // Slain: an artifact to who fought him, five minutes to loot, then home.
    withLuck(0, () => boss.slay(pet));
    assert.ok(w.s.clilocs(m).includes(1153343));
    assert.ok(w.s.events.some((e) => e.type === 'despise.slain'));
    const artifact = w.pack(m).find((one) => one.data['despiseArtifact'] !== undefined);
    assert.ok(artifact, 'an artifact');
    assert.ok(within(AREAS.lower, me.x, me.y), 'still there to loot');
    w.pass(5 * 60_000 + 10_000);
    assert.ok(!within(AREAS.lower, me.x, me.y), 'sent to the stronghold');
    assert.equal(w.despise().status()['battle'], null);
  });

  test('the Doom Spell: warned five minutes before, then it slays those left in the depths', async () => {
    const w = await world();
    const m = w.person(1, GOOD, 500);
    const orb = ankhOrb(w, m, 'good');
    w.s.world.relocate(m, { map: TRAMMEL, ...GOOD, z: 0 });
    const pet = withLuck(0.99, () => w.make('silenii', LOWER));
    w.s.world.relocate(w.s.world.mobiles.get(pet.serial)!, {
      map: TRAMMEL,
      x: GOOD.x + 1,
      y: GOOD.y,
      z: 0,
    });
    w.despise().bind(orb, pet);
    w.despise().conscript(orb, w.being(m));
    w.despise().callToArms();
    w.pass(66_000);
    w.pass(85 * 60_000 + 10_000);
    assert.ok(
      w.s.told(m).some((line) => /Doom Spell/.test(line)),
      'warned',
    );
    w.pass(5 * 60_000 + 10_000);
    assert.ok(w.s.clilocs(m).includes(1153348));
    assert.ok(w.s.events.some((e) => e.type === 'despise.doom'));
    assert.ok(w.being(m).dead, 'slain by it');
  });

  test('putrid hearts are points, spent with the mysterious wisp', async () => {
    const w = await world();
    const m = w.person(1, { x: 1303, y: 1089 }, 0);
    w.despise().giveHearts(w.being(m), 40);
    w.use(m, w.has(m, 'putrid heart')!);
    assert.equal(w.despise().points(w.being(m)), 40);
    assert.ok(w.s.clilocs(m).includes(1153423));
    withLuck(0.5, () => w.despise().generate());
    const status = w.despise().status() as { shop: { stock: number } };
    // Fourteen to twenty made (seventeen by these dice), each with magic to price it.
    assert.ok(status.shop.stock > 0 && status.shop.stock <= 17, `stock ${status.shop.stock}`);
    assert.equal(w.despise().describe({ despiseCrystals: 40 }).crystals, 40);
    // Each priced by its weight; bought, it is the buyer's and the points spent.
    const [ware] = w.despise().stock();
    const price = Number(ware!.data['despisePrice']);
    assert.ok(price > 0, `priced ${price}`);
    w.despise().buy(w.being(m), ware!.serial);
    assert.ok(
      w.s.told(m).some((line) => /more Despise dungeon crystal points/.test(line)) || price <= 40,
    );
    w.being(m).save('despiseCrystals', price);
    w.despise().buy(w.being(m), ware!.serial);
    assert.ok(ware!.isWithin(w.being(m).pack!), 'in the pack');
    assert.equal(w.despise().points(w.being(m)), 0);
    assert.ok(w.s.clilocs(m).includes(1153427));
    assert.match(
      String(w.despise().staff('points', { serial: w.being(m).serial, points: 1_000_000 })),
      /1000000/,
    );
  });

  test('the artifacts as the publish gives them', async () => {
    const w = await world();
    const m = w.person(1, GOOD, 0);
    const eye = w.being(m).give('compassions eye', 1)!;
    assert.deepEqual(eye.data['properties'], {
      intBonus: 10,
      manaBonus: 10,
      regenMana: 2,
      luck: 250,
      spellDamage: 20,
      lowerReagentCost: 20,
    });
    const storm = w.being(m).give('hailstorm', 1)!;
    assert.equal((storm.data['properties'] as Record<string, number>)['hitColdArea'], 100);
    assert.equal(typeof storm.data['slayer'], 'string', 'a random super slayer');
    const sandals = withLuck(0, () => w.being(m).give('unicorn mane woven sandals', 1)!);
    assert.equal((sandals.data['properties'] as Record<string, number>)['eaterKinetic'], 2);
    assert.equal(artifactChance(0), 0.05);
    assert.equal(artifactChance(5000), 0.15);
  });
});
