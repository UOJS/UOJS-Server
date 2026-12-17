import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Creature, Thing } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { moveMobile } from '../src/world/presence.ts';
import {
  CITIES,
  CREST_SETS,
  INVASIONS,
  REWARDS,
  counterGain,
  crestKind,
  minaxChance,
} from '../scripts/game/features/blackthorn/_data.ts';
import { scene, withLuck } from './support/scene.ts';

/**
 * Castle Blackthorn's dungeon (High Seas, Publish 85, with Publish 84's
 * invasions sealed inside it): its travel rule, Trammel's castle as an event
 * area, Minax's artifacts from its creatures, the Agents of the Crown's turn-ins
 * and rewards, the crest of Blackthorn's artifacts, and the invasions with
 * their captains and beacon.
 *
 * On two bare facets the size of the real ones (Felucca and Trammel), with no
 * terrain.
 */

const FELUCCA = 0,
  TRAMMEL = 1;
const IN_DUNGEON = { x: 6400, y: 2700 };
const IN_CASTLE = { x: 1540, y: 1440 };

interface Service {
  travelForbidden(how: string, spot: { map?: number; x: number; y: number }): string | undefined;
  giveMinax(to: Being, budget: number, how: 'kill' | 'captain' | 'beacon'): Thing | undefined;
  isMinax(thing: Thing): boolean;
  turnIn(agent: Being, by: Being): void;
  claim(by: Being, kind: string): number | undefined;
  menu(viewer: Being, target: Being): { cliloc: number; run: () => void }[];
  beingTooltip(who: Being): readonly { cliloc: number }[];
  begin(map: number, city?: number, type?: number): Invasion | undefined;
  end(map: number): boolean;
  invasionOf(map: number): Invasion | undefined;
  status(): Record<string, unknown>;
  staff(action: string, body?: Record<string, unknown>): string | { error: string };
  describe(saved: Readonly<Record<string, unknown>>): {
    points: number;
    turnedIn: number;
    count: number;
  };
}
interface Invasion {
  map: number;
  city: number;
  type: number;
  wave: number;
  beacon?: number;
  groups: { captain: number; members: number[] }[];
  endedAt?: number;
}

async function world(era: EraKey = 'hs') {
  const s = scene();
  const wide = { ...s.world.map(0), width: 7168, height: 4096, tiles: undefined };
  s.world.maps.set(FELUCCA, { ...wide, id: FELUCCA, name: 'Felucca' });
  s.world.maps.set(TRAMMEL, { ...wide, id: TRAMMEL, name: 'Trammel' });
  // The test's content has few creatures: these stand on a skeleton's numbers, which their scripts lay theirs over.
  const kinds = [
    ...new Set(INVASIONS.flatMap((one) => one.creatures)),
    'invader',
    'invadercaptain',
    'agentofthecrown',
    'horse',
  ];
  s.world.content = {
    ...s.world.content,
    creatures: {
      ...Object.fromEntries(kinds.map((kind) => [kind, s.world.content.creatures['skeleton']!])),
      ...s.world.content.creatures,
    },
  };
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const being = (m: Mobile): Being => s.scripts.being(m);
  const service = (): Service => s.world.services.get('blackthorn-dungeon') as unknown as Service;
  const at = (m: Mobile, map: number, spot: { x: number; y: number }): void =>
    void s.world.relocate(m, { map, x: spot.x, y: spot.y, z: 0 });
  const spawn = (kind: string, map: number, spot: { x: number; y: number }): Creature => {
    const made = s.scripts.engine.makeCreature(kind, { map, ...spot, z: 0 }, 0);
    assert.ok(made, kind);
    return made;
  };
  /** Steps someone onto a tile of a facet, as a walk there would. */
  const step = (m: Mobile, map: number, to: { x: number; y: number; z: number }): void => {
    if (m.map !== map) s.world.relocate(m, { map, x: m.x, y: m.y, z: m.z });
    moveMobile(s.world, m, to, 0);
  };
  const press = (who: Mobile, button: number): void => {
    const [serial, open] = [...who.gumps.entries()].at(-1)!;
    s.answer(who, serial, open.typeId, button);
  };
  return { s, being, service, at, spawn, press, step };
}

describe("Castle Blackthorn's dungeon: its rules", () => {
  test('no Recall, Gate Travel or Mark into or out of the dungeon on either facet, nor the castle on Trammel; teleporting works', async () => {
    const { service } = await world();
    const rule = service();
    for (const map of [FELUCCA, TRAMMEL]) {
      const spot = { map, ...IN_DUNGEON };
      assert.equal(rule.travelForbidden('recallTo', spot), 'You are not allowed to travel there.');
      assert.equal(rule.travelForbidden('gateFrom', spot), 'Thy spell doth not appear to work...');
      assert.ok(rule.travelForbidden('mark', spot));
      assert.equal(rule.travelForbidden('teleportTo', spot), undefined);
    }
    assert.ok(rule.travelForbidden('recallTo', { map: TRAMMEL, ...IN_CASTLE }));
    assert.equal(rule.travelForbidden('recallTo', { map: FELUCCA, ...IN_CASTLE }), undefined);
    assert.equal(rule.travelForbidden('recallTo', { map: TRAMMEL, x: 1000, y: 1000 }), undefined);
  });

  test("the dungeon's hitching post stables a pet as a trainer does", async () => {
    const { s, being, service, spawn } = await world();
    service().staff('place-fixtures');
    const post = s.scripts.engine
      .thingsNear(being(s.person(9, 'Looker', 10, 10)), 99999)
      .find((one) => one.kind === 'dungeon hitching post' && one.map === TRAMMEL);
    assert.ok(post, 'the hitching post by the stairs');
    const m = s.person(1, 'Owner', 10, 10);
    s.world.relocate(m, { map: TRAMMEL, x: post.spot!.x + 1, y: post.spot!.y, z: 0 });
    s.give(m, 0x0eed, 100);
    const horse = spawn('horse', TRAMMEL, { x: post.spot!.x + 2, y: post.spot!.y });
    s.pets().adopt(horse, being(m));
    const stables = s.world.services.get('stables') as unknown as {
      thingMenu(viewer: Being, thing: Thing): { cliloc: number; run(): void }[];
    };
    const menu = stables.thingMenu(being(m), post);
    assert.deepEqual(
      menu.map((one) => one.cliloc),
      [3006126],
    );
    menu[0]!.run();
    s.pick(m, s.world.mobiles.get(horse.serial)!);
    assert.ok(s.clilocs(m).includes(1049677), 'stabled');
    assert.equal(
      stables
        .thingMenu(being(m), post)
        .map((one) => one.cliloc)
        .at(-1),
      3006127,
      'and Claim All',
    );
  });

  test('before High Seas there is no such system', async () => {
    const { s } = await world('sa');
    assert.equal(s.world.services.get('blackthorn-dungeon'), undefined);
  });

  test("Trammel's castle: no spells; a pet is sent to the stables, or out where it cannot be", async () => {
    const { s, being, at, spawn, step } = await world();
    const mage = s.person(1, 'Mage', 10, 10, { 25: 100 });
    at(mage, TRAMMEL, IN_CASTLE);
    const told = s.cast(mage, 4, mage); // Heal
    assert.ok(told.includes('You cannot cast spells here.'), told.join(' | '));
    at(mage, FELUCCA, IN_CASTLE);
    assert.ok(!s.cast(mage, 4, mage).includes('You cannot cast spells here.'));

    const tamer = s.person(2, 'Tamer', 10, 10);
    at(tamer, TRAMMEL, { x: 1540, y: 1500 });
    const pet = spawn('horse', TRAMMEL, { x: 1541, y: 1500 });
    s.pets().adopt(pet, being(tamer));
    step(s.world.mobiles.get(pet.serial)!, TRAMMEL, { ...IN_CASTLE, z: 0 });
    assert.ok(pet.gone, 'stabled: out of the world');
    assert.ok(s.clilocs(tamer).includes(1153050));
    // A person kept as a pet cannot be stabled: it is sent out of the castle.
    const other = spawn('skeleton', TRAMMEL, { x: 1541, y: 1500 });
    s.pets().adopt(other, being(tamer));
    const ghostly = s.world.mobiles.get(other.serial)!;
    ghostly.body = 400;
    step(ghostly, TRAMMEL, { ...IN_CASTLE, z: 0 });
    assert.ok(s.clilocs(tamer).includes(1153053));
    assert.ok(ghostly.y >= 1540, `sent out to the south: ${ghostly.x}, ${ghostly.y}`);
  });

  test("Felucca's stairs lead up to the castle and back down beside them, not onto them", async () => {
    const { s, at, step } = await world();
    const walker = s.person(1, 'Walker', 10, 10);
    step(walker, FELUCCA, { x: 6440, y: 2678, z: 20 });
    assert.deepEqual([walker.map, walker.x, walker.y], [FELUCCA, 1517, 1418]);
    step(walker, FELUCCA, { x: 1517, y: 1419, z: 9 });
    assert.deepEqual([walker.map, walker.x, walker.y], [FELUCCA, 6432, 2679]);
    void at;
  });
});

describe("Minax's artifacts", () => {
  test('the chance grows tenfold every 235,000 of the count: under a tenth of a per cent at first, certain near 720,000', () => {
    assert.ok(Math.abs(minaxChance(0) - 0.000863316841) < 1e-12);
    assert.ok(Math.abs(minaxChance(235_000) / minaxChance(0) - 10) < 1e-6);
    assert.ok(minaxChance(700_000) < 1 && minaxChance(730_000) > 1);
    // Half the fame, more by the square root of luck in a hundred.
    assert.equal(counterGain(24000, 0), 12000);
    assert.equal(counterGain(24000, 400), 14400);
  });

  test("a kill in the dungeon adds to its slayer's count; when the chance comes, a Minax artifact and the count begins again", async () => {
    const { s, being, service, at, spawn } = await world();
    const slayer = s.person(1, 'Slayer', 10, 10);
    at(slayer, TRAMMEL, IN_DUNGEON);
    const foe = spawn('skeleton', TRAMMEL, { x: IN_DUNGEON.x + 1, y: IN_DUNGEON.y });
    const fame = foe.natural?.fame ?? 0;
    withLuck(0.99, () => foe.slay(being(slayer)));
    assert.equal(service().describe(being(slayer).saved).count, counterGain(fame, 0));
    // Outside the dungeon nothing is counted.
    const elsewhere = spawn('skeleton', TRAMMEL, { x: 1000, y: 1000 });
    withLuck(0.99, () => elsewhere.slay(being(slayer)));
    assert.equal(service().describe(being(slayer).saved).count, counterGain(fame, 0));
    // The chance comes.
    const lucky = spawn('skeleton', TRAMMEL, { x: IN_DUNGEON.x + 2, y: IN_DUNGEON.y });
    withLuck(0, () => lucky.slay(being(slayer)));
    const found = (being(slayer).pack?.contents() ?? []).find((thing) => service().isMinax(thing));
    assert.ok(found, 'a Minax artifact in the pack');
    assert.equal(found.hue, 1157);
    assert.deepEqual(found.data['nameLine'], { cliloc: 1154507, args: `#${found.label}` });
    assert.ok(s.clilocs(slayer).includes(1062317));
    assert.equal(service().describe(being(slayer).saved).count, 0);
    assert.ok(
      s.events.some((e) => e.type === 'blackthorn-dungeon.minax' && e.data['how'] === 'kill'),
    );
  });
});

describe('the Agents of the Crown', () => {
  test('Minax artifacts are turned in for a point each; a reward is paid for only once it is in the pack', async () => {
    const { s, being, service, at, spawn, press } = await world();
    const hero = s.person(1, 'Hero', 10, 10);
    at(hero, TRAMMEL, { x: 1488, y: 1474 });
    const agent = spawn('agentofthecrown', TRAMMEL, { x: 1488, y: 1473 });
    assert.deepEqual(service().beingTooltip(agent), [{ cliloc: 1154517 }]);
    const menu = service().menu(being(hero), agent);
    assert.deepEqual(
      menu.map((one) => one.cliloc),
      [1154571, 1154572],
    );
    // Nothing to turn in: the agent says so.
    menu[0]!.run();
    assert.ok(s.clilocs(hero).includes(1154519));
    for (let i = 0; i < 2; i++) withLuck(0.5, () => service().giveMinax(being(hero), 300, 'kill'));
    service().turnIn(agent, being(hero));
    press(hero, 1);
    assert.equal(service().describe(being(hero).saved).points, 1);
    assert.ok(s.clilocs(hero).includes(1154518));
    // The window comes again with the other.
    press(hero, 1);
    assert.equal(service().describe(being(hero).saved).points, 2);
    assert.equal(
      (being(hero).pack?.contents() ?? []).filter((thing) => service().isMinax(thing)).length,
      0,
    );
    // Too few points for a 25-point reward.
    const carapace = crestKind(CREST_SETS[0]!, CREST_SETS[0]!.pieces[3]!);
    assert.equal(service().claim(being(hero), carapace), undefined);
    assert.ok(s.clilocs(hero).includes(1073122));
    service().staff('points', { serial: hero.serial, points: 30 });
    const made = service().claim(being(hero), carapace);
    assert.ok(made);
    assert.equal(service().describe(being(hero).saved).points, 5);
    assert.ok(s.clilocs(hero).includes(1073621));
    assert.ok(s.events.some((e) => e.type === 'blackthorn-dungeon.reward'));
    // A pack too full: nothing given, nothing taken.
    service().staff('points', { serial: hero.serial, points: 100 });
    const pack = being(hero).pack!;
    while (pack.contents().length < 125) pack.add(0x0f7a, 1, { apart: true });
    assert.equal(service().claim(being(hero), carapace), undefined);
    assert.ok(s.clilocs(hero).includes(1074361));
    assert.equal(service().describe(being(hero).saved).points, 100);
  });

  test('the crest of Blackthorn: each likeness on every piece of its kind, the robes among them, with its colour and properties', async () => {
    const { s, being } = await world();
    const hero = s.person(1, 'Hero', 10, 10);
    const pieces = REWARDS.filter((one) => one.kind.startsWith('crest '));
    assert.equal(pieces.length, 6 + 2 + 11 * 7 + 13 * 3 + 4 + 4 * 2);
    assert.ok(pieces.some((one) => one.kind === 'crest 4 robe'));
    const nightEyes = being(hero).give(crestKind(CREST_SETS[4]!, CREST_SETS[4]!.pieces[0]!), 1)!;
    assert.equal(nightEyes.hue, 1233);
    assert.deepEqual(nightEyes.data['properties'], {
      nightSight: 1,
      defendChance: 10,
      castRecovery: 3,
    });
    assert.equal(nightEyes.data['maxHits'], 255);
    assert.equal((nightEyes.data['nameLine'] as { cliloc: number }).cliloc, 1154548);
    const epaulette = being(hero).give(crestKind(CREST_SETS[2]!, CREST_SETS[2]!.pieces[3]!), 1)!;
    assert.deepEqual(epaulette.data['nameLine'], { cliloc: 1154548, args: '#1123325' });
    const silence = being(hero).give(crestKind(CREST_SETS[7]!, CREST_SETS[7]!.pieces[0]!), 1)!;
    assert.deepEqual(silence.data['skillBonuses'], { Stealth: 10 });
    // The Mystic's Garb's plain dress has the garb's own colour.
    const dress = being(hero).give(crestKind(CREST_SETS[3]!, CREST_SETS[3]!.pieces[5]!), 1)!;
    assert.equal(dress.hue, 1306);
  });
});

describe("Minax's invasions", () => {
  test('an invasion: a beacon, two groups each of eight to ten creatures, three invaders and a blessed captain', async () => {
    const { s, service } = await world();
    const inv = withLuck(0, () => service().begin(TRAMMEL, 1, 4))!;
    assert.equal(CITIES[inv.city]!.name, 'Britain');
    assert.equal(INVASIONS[inv.type]!.key, 'orc');
    assert.equal(inv.groups.length, 2);
    for (const group of inv.groups) {
      assert.equal(group.members.length, 8 + 3);
      const captain = s.scripts.engine.creatures().find((one) => one.serial === group.captain)!;
      assert.equal(captain.data['blessed'], true);
    }
    const invader = s.scripts.engine
      .creatures()
      .find((one) => one.kind === 'invader' && inv.groups[0]!.members.includes(one.serial))!;
    assert.deepEqual(service().beingTooltip(invader), [{ cliloc: 1154196 + 4 }]);
    assert.ok(typeof invader.data['specialty'] === 'string');
    // One who fights with weapons alone, and a paladin, binds its own wounds; the rest do not.
    const invaders = s.scripts.engine.creatures().filter((one) => one.kind.startsWith('invader'));
    const binds = (one: (typeof invaders)[number]): boolean =>
      !['Magery', 'Mysticism', 'Spellweaving', 'Necromancy', 'Bushido', 'Ninjitsu'].includes(
        String(one.data['specialty']),
      );
    assert.ok(invaders.every((one) => (one.data['heals'] === true) === binds(one)));
    const binder = invaders.find(binds)!;
    assert.ok(binder.skill('Healing') >= 20);
    const hurt = s.world.mobiles.get(binder.serial)!;
    hurt.hits = Math.floor(hurt.hitsMax / 2);
    binder.engine.creatureThinks(binder);
    withLuck(0, () => s.clock.advance(8_000));
    assert.ok(hurt.hits > Math.floor(hurt.hitsMax / 2), 'bound, six and a half seconds on');
    assert.ok(s.events.some((e) => e.type === 'blackthorn-dungeon.invasion'));
    const status = service().status()['invasions'] as { map: number; beacon: { state: string } }[];
    assert.equal(status.find((one) => one.map === TRAMMEL)?.beacon.state, 'invulnerable');
  });

  test('a captain is vulnerable once his group falls; slain, two Minax artifacts to who harmed him; the beacon once all captains fall', async () => {
    const { s, being, service, at } = await world();
    const hero = s.person(1, 'Hero', 10, 10);
    const inv = withLuck(0, () => service().begin(FELUCCA, 0, 9))!;
    const engine = s.scripts.engine;
    const find = (serial: number) => engine.creatures().find((one) => one.serial === serial)!;
    const beacon = s.scripts.thing(s.world.items.get(inv.beacon!)!);
    const damageable = s.world.services.get('damageable') as unknown as {
      strike(thing: unknown, by: unknown, amount: number): number;
      hitsOf(thing: unknown): { hits: number; hitsMax: number } | undefined;
      attack(by: unknown, thing: unknown): boolean;
    };
    assert.equal(beacon.graphic, 18212, 'the lighthouse itself');
    at(hero, FELUCCA, { x: beacon.spot!.x + 1, y: beacon.spot!.y });
    // The beacon cannot be harmed while captains live.
    assert.equal(damageable.strike(beacon, being(hero), 100), 0);
    for (const group of [...inv.groups]) {
      const captain = find(group.captain);
      assert.ok(engine.forbidden('harm', being(hero), captain) !== undefined, 'blessed');
      for (const serial of group.members) withLuck(0.99, () => find(serial).slay(being(hero)));
      assert.equal(captain.data['blessed'], false);
      assert.equal(engine.forbidden('harm', being(hero), captain), undefined);
      s.world.relocate(s.world.mobiles.get(captain.serial)!, {
        map: FELUCCA,
        x: hero.x + 1,
        y: hero.y,
        z: 0,
      });
      captain.damage(10, being(hero));
      const before = (being(hero).pack?.contents() ?? []).filter((thing) =>
        service().isMinax(thing),
      ).length;
      withLuck(0.99, () => captain.slay(being(hero)));
      const after = (being(hero).pack?.contents() ?? []).filter((thing) =>
        service().isMinax(thing),
      ).length;
      assert.equal(after - before, 2, 'two Minax artifacts to the only one who harmed him');
    }
    assert.ok(s.clilocs(hero).includes(1154530));
    assert.ok(s.clilocs(hero).includes(1154550));
    // Vulnerable now: struck as a creature is, by the hero's swings, half of each blow turned aside.
    assert.ok(damageable.attack(being(hero), beacon));
    s.clock.advance(3_000);
    const struck = damageable.hitsOf(beacon)!;
    assert.ok(struck.hits < struck.hitsMax, `struck: ${struck.hits}`);
    assert.equal(damageable.strike(beacon, being(hero), 100), 50);
    // A blow made of other harm meets the beacon's resistance to that: cold 99, energy 70.
    const kinds = damageable.strike as unknown as (
      thing: unknown,
      by: unknown,
      amount: number,
      kinds: Record<string, number>,
    ) => number;
    assert.equal(kinds(beacon, being(hero), 100, { cold: 100 }), 1);
    assert.equal(kinds(beacon, being(hero), 100, { energy: 100 }), 30);
    assert.equal(s.world.items.get(inv.beacon!)?.transient, true, 'the lighthouse is never saved');
    // Half broken: another wave, and it is invulnerable again.
    damageable.strike(beacon, being(hero), damageable.hitsOf(beacon)!.hits * 2 - 2000);
    s.clock.advance(1_100);
    assert.equal(inv.wave, 2);
    assert.equal(inv.groups.length, 2);
    assert.ok(s.clilocs(hero).includes(1154551));
    assert.equal(damageable.strike(beacon, being(hero), 100), 0);
    // Its captains fall: destroyed, its rubble may hold an artifact; the next invasion two minutes later.
    for (const group of [...inv.groups]) withLuck(0.99, () => find(group.captain).slay());
    withLuck(0.1, () => damageable.strike(beacon, being(hero), 10_000));
    assert.equal(beacon.exists, false, 'fallen to rubble');
    assert.ok(s.clilocs(hero).includes(1154554));
    assert.ok(s.events.some((e) => e.type === 'blackthorn-dungeon.ended'));
    assert.ok(inv.endedAt !== undefined);
    s.clock.advance(121_000);
    const next = service().invasionOf(FELUCCA)!;
    assert.notEqual(next, inv);
    assert.notEqual(next.city, inv.city, 'never the same city twice running');
    assert.notEqual(next.type, inv.type, 'nor the same kind');
  });

  test('one who kills a captain with a single blow, never having harmed him before, has his two Minax artifacts', async () => {
    const { s, being, service } = await world();
    const hero = s.person(1, 'Hero', 10, 10);
    const inv = withLuck(0, () => service().begin(FELUCCA, 0, 9))!;
    const engine = s.scripts.engine;
    const find = (serial: number) => engine.creatures().find((one) => one.serial === serial)!;
    const group = inv.groups[0]!;
    const captain = find(group.captain);
    for (const serial of group.members) withLuck(0.99, () => find(serial).slay());
    assert.equal(captain.data['blessed'], false);
    s.world.relocate(s.world.mobiles.get(captain.serial)!, {
      map: FELUCCA,
      x: hero.x + 1,
      y: hero.y,
      z: 0,
    });
    const minax = (): number =>
      (being(hero).pack?.contents() ?? []).filter((thing) => service().isMinax(thing)).length;
    const before = minax();
    withLuck(0.99, () => captain.damage(1_000_000, being(hero)));
    assert.equal(captain.dead, true);
    assert.equal(minax() - before, 2, 'two Minax artifacts to the one who killed him');
  });

  test("an invasion's creatures are not saved: none of them is left after a restart", async () => {
    const { s, service } = await world();
    const inv = withLuck(0, () => service().begin(TRAMMEL, 1, 4))!;
    const serials = inv.groups.flatMap((group) => [group.captain, ...group.members]);
    assert.ok(serials.length > 0);
    const again = s.restart();
    await again.scripts.load(null);
    assert.deepEqual(
      serials.filter((serial) => again.world.mobiles.has(serial)),
      [],
      'neither captain nor any of his group',
    );
    assert.equal(
      again.scripts.engine.creatures().filter((one) => one.data['invasionType'] !== undefined)
        .length,
      0,
    );
  });

  test('a server begun afresh starts an invasion on each facet ten seconds after; staff end and begin them', async () => {
    const { s, service } = await world();
    s.clock.advance(10_500);
    assert.ok(service().invasionOf(FELUCCA), 'Felucca has one as well as Trammel');
    assert.ok(service().invasionOf(TRAMMEL));
    assert.match(String(service().staff('end')), /Ended 2 invasions/);
    assert.equal(service().invasionOf(FELUCCA), undefined);
    const said = service().staff('start', { map: TRAMMEL, city: 'vesper', invasion: 'fey' });
    assert.match(String(said), /fey on Vesper/);
    assert.ok('error' in (service().staff('start', { city: 'nowhere' }) as object));
  });
});
