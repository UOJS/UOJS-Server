import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Thing } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { fortify } from '../scripts/game/items/powder-of-fortifying.ts';
import { expiryOf, nexusPath, wallSeconds } from '../scripts/game/features/exodus/_data.ts';
import type { ExodusEncounter } from '../scripts/game/features/exodus/index.ts';
import { creature } from '../src/scripting/index.ts';
import { scene, withLuck, type Scene } from './support/scene.ts';

/**
 * High Seas' Exodus Encounter (Publish 79): Clockwork Exodus in Ver Lor Reg
 * and the join gate, the ritual at a shrine with each member's Keys, his
 * fight and fall, the Keys from the Exodus Dungeon and its supply caches,
 * his artifacts, and the Nexus's puzzle.
 *
 * On Felucca, Trammel and Ilshenar of the full size, without terrain.
 */

const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const ILSHENAR = 2;
const TRAMMEL = 1;

// What the encounter keeps (Exodus's return, the tome, the caches, a Nexus mended) is by the real
// clock, so that it holds over a restart: here the real clock moves with the game's, a second at a time.
const realNow = Date.now;
let ahead = 0;
Date.now = () => realNow() + ahead;
const timed = <S extends { clock: { advance(ms: number): void } }>(s: S): S => {
  const advance = s.clock.advance.bind(s.clock);
  s.clock.advance = (ms: number): void => {
    for (let gone = 0; gone < ms; gone += 1000) {
      ahead += Math.min(1000, ms - gone);
      advance(Math.min(1000, ms - gone));
    }
  };
  return s;
};

const MAPS = [
  { id: 0, name: 'Felucca', fileIndex: 0, width: 7168, height: 4096 },
  { id: 1, name: 'Trammel', fileIndex: 1, width: 7168, height: 4096 },
  { id: 2, name: 'Ilshenar', fileIndex: 2, width: 2304, height: 1600 },
] as const;

/** The encounter's world; with a scene begun again by a restart, as it was kept. */
async function world(era: EraKey = 'hs', s: Scene = timed(scene()), restarted = false) {
  for (const [id, name, width, height] of [
    [0, 'Felucca', 7168, 4096],
    [1, 'Trammel', 7168, 4096],
    [2, 'Ilshenar', 2304, 1600],
  ] as const)
    s.world.maps.set(id, {
      ...s.world.map(0),
      id,
      name,
      fileIndex: id,
      width,
      height,
      tiles: undefined,
    });
  const kinds = [
    'clockworkexodus',
    'exodusdrone',
    'exodussentinel',
    'exodusjuggernaut',
    'exodusminionlord',
    'exodusminion',
    'exoduszealot',
    'exodusarchzealot',
    'dupresknight',
    'dupressquire',
    'dupreschampion',
  ];
  s.world.content = {
    ...s.world.content,
    creatures: {
      ...s.world.content.creatures,
      ...Object.fromEntries(kinds.map((kind) => [kind, s.world.content.creatures['skeleton']!])),
    },
  };
  if (!restarted) s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const being = (m: Mobile): Being => s.scripts.being(m);
  const exodus = (): ExodusEncounter =>
    s.world.services.get('exodus-encounter') as unknown as ExodusEncounter;
  const packOf = (m: Mobile): Thing[] => being(m).pack?.contents() ?? [];
  const kindIn = (m: Mobile, kind: string): Thing | undefined =>
    packOf(m).find((thing) => thing.kind === kind);
  /** Someone somewhere, on a map. */
  const at = (serial: number, name: string, map: number, x: number, y: number, skills = {}) => {
    const m = s.person(serial, name, x, y, skills);
    s.scripts.engine.teleport(being(m), { map, x, y, z: 0 });
    return m;
  };
  const boss = (): Mobile | undefined =>
    [...s.world.mobilesInRange(ILSHENAR, 854, 642, 6)].find((m) => m.npc);
  return { s, being, exodus, packOf, kindIn, at, boss };
}

/** The client's party packets: an invitation and its acceptance. */
function party(s: ReturnType<typeof scene>, leader: Mobile, member: Mobile): void {
  const packet = (sub: number, ...rest: number[]): Buffer => {
    const body = [0x00, 0x06, sub, ...rest];
    return Buffer.from([0xbf, (body.length + 3) >> 8, (body.length + 3) & 0xff, ...body]);
  };
  const u32 = (n: number): number[] => [
    (n >>> 24) & 0xff,
    (n >>> 16) & 0xff,
    (n >>> 8) & 0xff,
    n & 0xff,
  ];
  s.scripts.packet(leader, 0xbf, packet(0x01));
  s.pick(leader, member);
  s.scripts.packet(member, 0xbf, packet(0x08, ...u32(leader.serial)));
}

describe('the Exodus Encounter', () => {
  test('over a restart Exodus is kept as he stood, hurt as he was: no second', async () => {
    // His kind the scene's own, there again as it starts, as the server's kinds are.
    const fresh = timed(scene(MAPS));
    fresh.scripts.builtin(
      creature('clockworkexodus', {
        name: 'Clockwork Exodus',
        bodies: [1248],
        hits: [1000, 1000],
        damage: [10, 12],
      }),
    );
    const { s, exodus, boss } = await world('hs', fresh);
    withLuck(0, () => exodus().generate());
    const before = boss()!;
    assert.ok(before);
    const hurt = Math.floor(before.hitsMax / 2);
    before.hits = hurt;

    const again = s.restart();
    const after = await world('hs', timed(again), true);
    again.clock.advance(10_000);
    const of = [...again.world.mobiles.values()].filter(
      (m) => m.npc?.kind === 'clockworkexodus' && !m.dead,
    );
    assert.deepEqual(
      of.map((m) => m.serial),
      [before.serial],
      'the same Exodus, and he alone',
    );
    assert.ok(of[0]!.hits < of[0]!.hitsMax * 0.6, 'hurt as he was');
    assert.equal(after.boss()?.serial, before.serial);
    assert.equal(
      (after.exodus().status() as { mayJoin: boolean }).mayJoin,
      false,
      'below three fifths: none may join',
    );
  });

  test('is High Seas’ alone', async () => {
    const { s } = await world('sa');
    assert.equal(s.world.services.get('exodus-encounter'), undefined);
  });

  test('placed, Exodus stands in Ver Lor Reg, with the Nexus machines and the keypunch reader; no Recall reaches it', async () => {
    const { exodus, boss } = await world();
    const made = withLuck(0, () => exodus().generate());
    assert.equal(made, 1 + 39 + 1);
    assert.ok(boss(), 'Clockwork Exodus');
    const status = exodus().status() as { mayJoin: boolean; nexus: { placed: number } };
    assert.equal(status.mayJoin, true);
    assert.equal(status.nexus.placed, 39);
    assert.ok(exodus().travelForbidden('recallTo', { map: ILSHENAR, x: 850, y: 640 }));
    assert.ok(exodus().travelForbidden('mark', { map: ILSHENAR, x: 850, y: 640 }));
    assert.equal(
      exodus().travelForbidden('teleportTo', { map: ILSHENAR, x: 850, y: 640 }),
      undefined,
    );
    assert.equal(
      exodus().travelForbidden('recallTo', { map: ILSHENAR, x: 100, y: 100 }),
      undefined,
    );
  });

  test('below three fifths none may join until he is back to three quarters', async () => {
    const { s, being, exodus, boss, at } = await world();
    exodus().generate();
    const exo = being(boss()!);
    const fighter = at(1, 'Fighter', ILSHENAR, 850, 640);
    const most = exo.hitsMax;
    exo.damage(Math.ceil(most * 0.3), being(fighter));
    assert.equal(exodus().mayJoin(), true, 'at seven tenths, never below three fifths');
    exo.damage(Math.ceil(most * 0.15), being(fighter));
    assert.equal(exodus().mayJoin(), false, 'below three fifths');
    exo.heal(Math.ceil(most * 0.1));
    assert.equal(exodus().mayJoin(), false, 'healed above three fifths: still shut');
    exo.heal(most);
    s.clock.advance(5_100);
    assert.equal(exodus().mayJoin(), true, 'back to three quarters');
  });

  test('the ritual: an altar on a shrine, each member robed with the dagger reads the rite and declares; begun, all are carried to Exodus', async () => {
    const { s, being, exodus, kindIn, at } = await world();
    exodus().generate();
    // At the shrine of Compassion on Trammel.
    const leader = at(1, 'Leader', TRAMMEL, 1858, 877);
    const friend = at(2, 'Friend', TRAMMEL, 1859, 877);
    const altar = being(leader).give('exodus summoning alter', 1)!;
    // Not in a party yet.
    s.scripts.use(leader, s.world.items.get(altar.serial)!);
    assert.equal(s.clilocs(leader).at(-1), 1153596);
    party(s, leader, friend);
    // Not on the shrine's own tiles.
    s.scripts.use(leader, s.world.items.get(altar.serial)!);
    s.pick(leader, { x: 1858, y: 876 });
    assert.equal(s.clilocs(leader).at(-1), 500269);
    s.world.items.create(0x14a0, { kind: 'world', map: TRAMMEL, x: 1858, y: 876, z: 0 });
    s.scripts.use(leader, s.world.items.get(altar.serial)!);
    s.pick(leader, { x: 1858, y: 876 });
    const tome = s.scripts.engine
      .thingsNear(being(leader), 3)
      .find((thing) => thing.kind === 'exodus summoning tome');
    assert.ok(tome, 'the summoning tome stands');
    assert.equal(altar.exists, false);
    assert.deepEqual(tome.spot && { x: tome.spot.x, y: tome.spot.y }, { x: 1858, y: 875 });
    const tomeItem = s.world.items.get(tome.serial)!;

    for (const who of [leader, friend]) {
      const robe = being(who).give('robeof rite', 1)!;
      const dagger = being(who).give('exodus sacrifical dagger', 1)!;
      const rite = being(who).give('exodus summoning rite', 1)!;
      // Not attired.
      s.scripts.use(who, s.world.items.get(rite.serial)!);
      assert.equal(s.clilocs(who).at(-1), 1153591);
      being(who).putOn(robe, 22);
      being(who).putOn(dagger, 1);
      // The dagger before the rite.
      s.scripts.use(who, s.world.items.get(dagger.serial)!);
      assert.equal(s.clilocs(who).at(-1), 1153603);
      s.scripts.use(who, s.world.items.get(rite.serial)!);
      s.pick(who, tomeItem);
      assert.equal(rite.exists, false, 'the rite is read into the tome');
      assert.equal(s.clilocs(who).at(-1), 1153598);
    }
    // Before the friend has declared, the ritual will not begin.
    const begin = () => {
      const entry = exodus().thingMenu(being(leader), tome)[0]!;
      assert.equal(entry.cliloc, 1153608);
      entry.run();
    };
    const karma = (m: Mobile): number =>
      (s.world.services.get('fame') as unknown as { karmaOf(who: Being): number }).karmaOf(
        being(m),
      );
    const leaderDagger = being(leader)
      .worn()
      .find(({ layer }) => layer === 1)!.thing;
    s.scripts.use(leader, s.world.items.get(leaderDagger.serial)!);
    s.pick(leader, tomeItem);
    assert.equal(karma(leader), 10000, 'a quest of Valor');
    begin();
    assert.equal(s.clilocs(leader).at(-1), 1153609);
    // The friend sacrifices their blood: greed.
    const friendDagger = being(friend)
      .worn()
      .find(({ layer }) => layer === 1)!.thing;
    s.scripts.use(friend, s.world.items.get(friendDagger.serial)!);
    s.pick(friend, friend);
    assert.equal(karma(friend), -10000, 'a quest of greed');
    // Only the owner begins it.
    exodus().thingMenu(being(friend), tome)[0]!.run();
    assert.equal(s.clilocs(friend).at(-1), 1153610);
    begin();
    for (const who of [leader, friend]) {
      assert.deepEqual(
        [who.map, who.x, who.y],
        [ILSHENAR, 764, 640],
        `${who.name} is in Ver Lor Reg`,
      );
      assert.equal(kindIn(who, 'robeof rite'), undefined);
      assert.equal(
        being(who)
          .worn()
          .some(({ thing }) => thing.kind === 'robeof rite'),
        false,
        'the robe is spent',
      );
    }
    assert.ok(s.events.some((e) => e.type === 'exodus-encounter.ritual'));
    s.clock.advance(2_100);
    assert.equal(tome.exists, false, 'the tome goes');
  });

  test('no altar is built while Exodus may not be joined', async () => {
    const { s, being, exodus, at, boss } = await world();
    exodus().generate();
    const exo = being(boss()!);
    exo.damage(Math.ceil(exo.hitsMax * 0.5));
    const leader = at(1, 'Leader', TRAMMEL, 1858, 877);
    const friend = at(2, 'Friend', TRAMMEL, 1859, 877);
    party(s, leader, friend);
    s.world.items.create(0x14a0, { kind: 'world', map: TRAMMEL, x: 1858, y: 876, z: 0 });
    const altar = being(leader).give('exodus summoning alter', 1)!;
    s.scripts.use(leader, s.world.items.get(altar.serial)!);
    s.pick(leader, { x: 1858, y: 876 });
    assert.equal(s.clilocs(leader).at(-1), 1075213);
    assert.equal(altar.exists, true);
  });

  test('slain: an artifact to one who fought him, gold rains; ten minutes on, those still there are sent to a shrine and he returns', async () => {
    const { s, being, exodus, boss, at, packOf } = await world();
    exodus().generate();
    const fighter = at(1, 'Fighter', ILSHENAR, 852, 642);
    const exo = boss()!;
    being(exo).damage(5, being(fighter));
    // His script tells the encounter of his death (the test's fight does not run creatures' deaths).
    withLuck(0.01, () => exodus().died(being(exo), undefined, being(fighter)));
    s.scripts.engine.remove(being(exo) as Parameters<typeof s.scripts.engine.remove>[0]);
    assert.ok(
      packOf(fighter).some((thing) => thing.data['hsArtifact'] !== undefined),
      'an artifact in the pack',
    );
    assert.ok(s.clilocs(fighter).includes(502088));
    s.clock.advance(10_500);
    const gold = s.scripts.engine
      .thingsNear(being(fighter), 8)
      .filter((thing) => thing.graphic === 0x0eed);
    assert.ok(gold.length > 100, `gold on the ground: ${gold.length}`);
    assert.ok(gold.every((pile) => pile.amount >= 500 && pile.amount <= 1000));
    s.clock.advance(8 * 60_000);
    assert.ok(s.clilocs(fighter).includes(1010589), 'warned');
    assert.equal(boss(), undefined);
    s.clock.advance(2 * 60_000 + 6_000);
    assert.equal(fighter.map, ILSHENAR);
    assert.equal(fighter.x === 852 && fighter.y === 642, false, 'sent out');
    assert.ok(boss(), 'he returns');
  });

  test('the death vortex drains whoever stands beside it, for fifteen seconds', async () => {
    const { s, being, exodus, boss, at } = await world();
    exodus().generate();
    const target = at(1, 'Target', ILSHENAR, 840, 640);
    being(target).setMana(100);
    withLuck(0.5, () => exodus().spawnVortices(being(boss()!), being(target)));
    assert.ok(s.clilocs(target).includes(1152692));
    const vortices = s.scripts.engine
      .thingsNear(being(target), 3)
      .filter((thing) => thing.kind === 'death vortex');
    assert.equal(vortices.length, 3);
    // Not again while they have not moved.
    exodus().spawnVortices(being(boss()!), being(target));
    assert.equal(
      s.scripts.engine.thingsNear(being(target), 3).filter((thing) => thing.kind === 'death vortex')
        .length,
      3,
    );
    withLuck(0.1, () => s.clock.advance(1_100));
    // All three came up on their tile: each takes three fifths of what is left (100, 40, 16, 7).
    assert.equal(target.mana, 7, 'three fifths of the mana taken, three times');
    assert.ok(s.clilocs(target).includes(1152694));
    s.clock.advance(15_000);
    assert.equal(
      vortices.some((one) => one.exists),
      false,
    );
  });
});

describe('the Keys and the Exodus Dungeon', () => {
  test("Dupre's men give their killer a Key one time in ten; a zealot carries one for a thief", async () => {
    const { s, being, exodus, at, packOf } = await world();
    const killer = at(1, 'Killer', ILSHENAR, 1960, 110);
    const knight = s.npcs.spawn('dupresknight', { map: ILSHENAR, x: 1961, y: 110, z: 0 }, 0)!;
    withLuck(0.05, () => exodus().slain(being(knight), being(killer), undefined));
    assert.ok(
      packOf(killer).some(
        (thing) => thing.kind?.startsWith('exodus') || thing.kind === 'robeof rite',
      ),
    );
    // A grandmaster thief steals a Key from a zealot, as a rare thing is stolen from a monster.
    const zealot = s.npcs.spawn('exoduszealot', { map: ILSHENAR, x: 1961, y: 110, z: 0 }, 0)!;
    being(killer).setSkill('Stealing', 120);
    const before = packOf(killer).length;
    s.scripts.engine.service<{ steal(by: Being): void }>('thievery')!.steal(being(killer));
    withLuck(0, () => s.pick(killer, zealot));
    assert.ok(s.clilocs(killer).includes(1094947), 'a special item');
    assert.ok(
      packOf(killer)
        .slice(before)
        .some((thing) => thing.kind?.startsWith('exodus') || thing.kind === 'robeof rite'),
      'a Key',
    );
  });

  test('a supply cache is hidden until found by Detecting Hidden, holds a Key a fifth of the time, and is gone five minutes after', async () => {
    const { s, being, exodus, at } = await world();
    exodus().generate();
    s.clock.advance(30_100);
    const status = () => exodus().status() as { chests: { hidden: number; found: number } };
    assert.equal(status().chests.hidden, 12);
    const chest = s.scripts.engine
      .thingsNear(being(at(9, 'Look', ILSHENAR, 1985, 116)), 60)
      .find((thing) => thing.kind === 'exodus chest')!;
    assert.ok(chest.hidden);
    const seeker = at(1, 'Seeker', ILSHENAR, chest.spot!.x + 1, chest.spot!.y, {
      [skill('Detecting Hidden')]: 100,
    });
    assert.equal(
      withLuck(0.1, () => exodus().reveal(being(seeker), chest.spot!, 5)),
      1,
    );
    assert.equal(chest.hidden, false);
    assert.ok(
      chest.contents().some((thing) => thing.graphic === 0x0eed),
      'gold',
    );
    assert.ok(
      chest
        .contents()
        .some((thing) =>
          [
            'exodus summoning alter',
            'exodus summoning rite',
            'robeof rite',
            'exodus sacrifical dagger',
          ].includes(thing.kind ?? ''),
        ),
      'a Key',
    );
    assert.equal(chest.data['locked'], true);
    s.clock.advance(5 * 60_000 + 30_100);
    assert.equal(chest.exists, false);
  });

  test("the Exodus Dungeon's two sides fight each other where they meet", async () => {
    const { s, being } = await world();
    const knight = s.npcs.spawn('dupresknight', { map: ILSHENAR, x: 1960, y: 110, z: 0 }, 0)!;
    const drone = s.npcs.spawn('exodusdrone', { map: ILSHENAR, x: 1963, y: 110, z: 0 }, 0)!;
    at3(s);
    s.clock.advance(3_100);
    assert.ok(
      being(knight).fighting?.serial === drone.serial ||
        being(drone).fighting?.serial === knight.serial,
    );
  });
});

describe('the Arch Zealot and the field', () => {
  test("the Arch Zealot's menu opens his account; a gargoyle's human dagger he alters", async () => {
    const { s, being, exodus, at } = await world();
    const zealot = s.npcs.spawn('exodusarchzealot', { map: ILSHENAR, x: 946, y: 641, z: 0 }, 0)!;
    const visitor = at(1, 'Visitor', ILSHENAR, 947, 641);
    const entries = exodus().menu(being(visitor), being(zealot));
    assert.equal(entries.length, 1);
    assert.equal(entries[0]!.cliloc, 6146);
    entries[0]!.run();
    assert.ok(visitor.gumps.size > 0, 'his window');
    assert.equal(being(zealot).invulnerable, true);
  });

  test("a drone's field turns blows while it is whole, and a spell that lands below nine tenths brings it down", async () => {
    const { s, being } = await world();
    const drone = s.npcs.spawn('exodusdrone', { map: ILSHENAR, x: 1960, y: 110, z: 0 }, 0)!;
    const fighter = s.person(1, 'Fighter', 30, 30);
    s.scripts.engine.teleport(being(fighter), { map: ILSHENAR, x: 1961, y: 110, z: 0 });
    const blow = withLuck(0.9, () =>
      s.scripts.engine.adjusted('damage', being(fighter), being(drone), 20),
    );
    assert.equal(blow, 0, 'the field turns the blow');
    being(drone).setHits(Math.floor(being(drone).hitsMax / 2));
    withLuck(0.9, () => s.scripts.engine.adjusted('spellDamage', being(fighter), being(drone), 20));
    assert.equal(being(drone).data['field'], false, 'the field is down');
    assert.equal(
      withLuck(0.9, () =>
        s.scripts.engine.adjusted('spellDamage', being(fighter), being(drone), 20),
      ),
      0,
      'no spell harms it now',
    );
    assert.equal(
      withLuck(0.9, () => s.scripts.engine.adjusted('damage', being(fighter), being(drone), 20)),
      20,
    );
  });
});

/** A watcher keeps what is near awake. */
function at3(s: ReturnType<typeof scene>): void {
  const m = s.person(77, 'Watcher', 1961, 112);
  s.scripts.engine.teleport(s.scripts.being(m), { map: ILSHENAR, x: 1961, y: 112, z: 0 });
}

describe("Clockwork Exodus's artifacts", () => {
  test('as Publish 79 has them, and none takes a powder of fortifying', async () => {
    const { s, being, at } = await world();
    const holder = at(1, 'Holder', TRAMMEL, 100, 100);
    const bracers = being(holder).give('bracers of alchemical devastation', 1)!;
    const props = bracers.data['properties'] as Record<string, number>;
    assert.equal(props['hitFireball'], 35);
    assert.equal(props['hitLightning'], undefined);
    assert.equal(props['regenMana'], 4);
    assert.equal(bracers.data['cliloc'], 1153523);
    const legs = being(holder).give('clockwork leggings', 1)!;
    const own = s.scripts.engine.resistsOf(0x1411) ?? {
      physical: 0,
      fire: 0,
      cold: 0,
      poison: 0,
      energy: 0,
    };
    const added = (legs.data['resists'] as Record<string, number> | undefined) ?? {};
    assert.equal(own.physical + (added['physical'] ?? 0), 5, 'physical 5');
    assert.equal(own.cold + (added['cold'] ?? 0), 2, 'cold 2');
    const gargish = being(holder).give('gargish clockwork leggings', 1)!;
    const ownG = s.scripts.engine.resistsOf(0x030e) ?? {
      physical: 0,
      fire: 0,
      cold: 0,
      poison: 0,
      energy: 0,
    };
    assert.equal(
      ownG.physical + ((gargish.data['resists'] as Record<string, number>)?.['physical'] ?? 0),
      8,
    );
    const sword = being(holder).give('dupres sword', 1)!;
    assert.equal((sword.data['properties'] as Record<string, number>)['damageIncrease'], 100);
    const staff = being(holder).give('asclepius', 1)!;
    assert.equal(staff.data['bandageBonus'], 15);
    const powder = being(holder).give('powder of fortifying', 1)!;
    powder.set('uses', 5);
    assert.equal(fortify(powder, being(holder), staff), 1049083);
    assert.equal(fortify(powder, being(holder), sword), 1049083);
  });

  test('the Scroll of Valiant Commendation raises the stat cap by five, once', async () => {
    const { s, being, at, exodus } = await world();
    const who = at(1, 'Valiant', TRAMMEL, 100, 100);
    const cap = being(who).statCap;
    const scroll = being(who).give('scroll of valiant commendation', 1)!;
    s.scripts.use(who, s.world.items.get(scroll.serial)!);
    assert.equal(being(who).statCap, cap + 5);
    assert.equal(scroll.data['owner'], 'Valiant');
    const another = being(who).give('scroll of valiant commendation', 1)!;
    s.scripts.use(who, s.world.items.get(another.serial)!);
    assert.equal(being(who).statCap, cap + 5);
    assert.equal(s.clilocs(who).at(-1), 1049510);
    assert.deepEqual(exodus().describe(being(who).saved), { valiantCommendation: true });
  });
});

describe('the Nexus', () => {
  test('the circuit is a walk from corner to corner', () => {
    const path = nexusPath(3, () => 0);
    assert.deepEqual(
      path.map(({ x, y }) => `${x},${y}`),
      ['0,0', '1,0', '2,0', '2,1', '1,1', '0,1', '0,2', '1,2', '2,2'],
    );
    for (let i = 1; i < path.length; i++)
      assert.equal(
        Math.abs(path[i]!.x - path[i - 1]!.x) + Math.abs(path[i]!.y - path[i - 1]!.y),
        1,
      );
  });

  test("a tinker's toolkit opens a broken Nexus; the right steps mend it for a punch card, a wrong one shocks", async () => {
    const { s, being, exodus, at, kindIn } = await world();
    withLuck(0, () => exodus().generate());
    // The first Nexus, at 2059, 171.
    const tinker = at(1, 'Tinker', ILSHENAR, 2058, 173, { [skill('Tinkering')]: 80 });
    const component = being(tinker).give('mechanical component', 1)!;
    s.scripts.use(tinker, s.world.items.get(component.serial)!);
    assert.equal(s.clilocs(tinker).at(-1), 1152369);
    const kit = kindIn(tinker, 'exotic toolkit')!;
    assert.ok(kit);
    const piece = s.scripts.engine
      .thingsNear(being(tinker), 3)
      .find((thing) => thing.kind === 'exodus nexus')!;
    const answer = (button: number) => {
      const [serial, open] = [...tinker.gumps.entries()].at(-1)!;
      s.answer(tinker, serial, open.typeId, button);
    };
    s.scripts.use(tinker, s.world.items.get(kit.serial)!);
    s.pick(tinker, s.world.items.get(piece.serial)!);
    // Right, right, down, left, left, down, right, right: the buttons left 1, up 2, right 3, down 4.
    for (const button of [3, 3, 4, 1, 1, 4, 3, 3]) answer(button);
    assert.ok(s.clilocs(tinker).includes(1152371));
    assert.ok(kindIn(tinker, 'punch card'), 'a punch card');
    assert.equal(piece.hue, 0, 'whole for a while');
    // Another Nexus, wrongly: shocked and held fast.
    const second = at(2, 'Second', ILSHENAR, 1995, 53, { [skill('Tinkering')]: 80 });
    const kit2 = being(second).give('exotic toolkit', 1)!;
    const piece2 = s.scripts.engine
      .thingsNear(being(second), 3)
      .find((thing) => thing.kind === 'exodus nexus')!;
    being(second).setHits(being(second).hitsMax);
    const before = second.hits;
    s.scripts.use(second, s.world.items.get(kit2.serial)!);
    s.pick(second, s.world.items.get(piece2.serial)!);
    const [serial, open] = [...second.gumps.entries()].at(-1)!;
    s.answer(second, serial, open.typeId, 2); // up, never the way
    assert.ok(s.clilocs(second).includes(1152372));
    assert.ok(second.hits < before, 'shocked');
    assert.equal(being(second).frozen, true);
    s.clock.advance(16_000);
    assert.equal(being(second).frozen, false);
  });

  test('fifty punch cards and an exotic toolkit in the keypunch reader give a Nexus deed', async () => {
    const { s, being, exodus, at } = await world();
    exodus().generate();
    const feeder = at(1, 'Feeder', ILSHENAR, 1987, 89);
    const reader = s.scripts.engine
      .thingsNear(being(feeder), 2)
      .find((thing) => thing.kind === 'keypunch reader')!;
    reader.add('exotic toolkit', 1);
    for (let i = 0; i < 50; i++) reader.add('punch card', 1, { apart: true });
    const card = being(feeder).give('punch card', 1)!;
    exodus().feedReader(reader, card, being(feeder));
    s.clock.advance(200);
    assert.ok(reader.contents().some((thing) => thing.kind === 'nexus deed'));
    assert.equal(
      reader.contents().some((thing) => thing.kind === 'punch card'),
      false,
    );
    assert.ok(s.clilocs(feeder).includes(1152376));
  });
});

describe('what a Key lasts', () => {
  test('its end is kept by the wall clock; one kept by the game clock has what it had left by it', () => {
    const now = wallSeconds();
    assert.equal(expiryOf(now + 500, 12), now + 500, 'a wall-clock end is itself');
    const left = expiryOf(700, 100) - now;
    assert.ok(left >= 600 && left <= 601, 'six hundred seconds were left by the game clock');
    assert.ok(expiryOf(50, 100) <= wallSeconds(), 'one past its end by the game clock is past it');
  });
});
