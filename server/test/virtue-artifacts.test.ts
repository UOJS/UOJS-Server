import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { buildApi } from '../src/admin/admin-api.ts';
import type { Being, Thing } from '../src/scripting/index.ts';
import type { Region } from '../src/world/content.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { Mobile } from '../src/world/mobile.ts';
import type { ItemSets } from '../scripts/game/items/item-sets.ts';
import type { VirtueArtifacts } from '../scripts/game/features/virtue-artifacts/index.ts';
import { VIRTUE_GIVEN, shrineBonus } from '../scripts/game/features/virtue-artifacts/_data.ts';
import { propertyOf } from '../scripts/game/items/_properties.ts';
import { bestiary } from './support/game.ts';
import { scene, withLuck } from './support/scene.ts';

/**
 * The tenth anniversary's virtue artifacts: who earns one in the seven
 * dungeons and how likely, the fifteen as they are made, the Ankh Pendant's
 * shrines and the sculpture's luck; and the Darkwood pieces' woods.
 */

const map = (id: number, name: string) => ({
  id,
  name,
  fileIndex: id,
  width: 7168,
  height: 4096,
  trammelRules: id !== 0,
  tiles: undefined,
});
/** Despise, one of the seven, and a town. */
const REGIONS: Region[] = [
  { name: 'Despise', map: 0, kind: 'dungeon', guarded: false, rects: [[100, 100, 100, 100]] },
  { name: 'Britain', map: 0, kind: 'town', guarded: true, rects: [[1400, 1500, 200, 200]] },
];
const BEASTS = new Set(['golem']);
const BESTIARY = (await bestiary()).filter((kind) => BEASTS.has(kind.key));

async function world(era: EraKey = 'ml') {
  const s = scene();
  s.world.maps.set(0, map(0, 'Felucca') as never);
  s.world.maps.set(1, map(1, 'Trammel') as never);
  for (const kind of BESTIARY) s.scripts.builtin(kind);
  s.world.content = { ...s.world.content, regions: REGIONS };
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  s.clock.advance(100);
  const being = (m: Mobile): Being => s.scripts.being(m);
  const service = <T>(name: string): T => s.world.services.get(name) as unknown as T;
  const all = (m: Mobile): Thing[] => being(m).pack!.contents();
  const slay = (by: Mobile, roll: number, at = { x: 150, y: 150 }): Mobile => {
    const victim = s.npcs.spawn('golem', { map: 0, ...at, z: 0 }, 0)!;
    assert.ok(victim);
    withLuck(roll, () => {
      s.combat.kill(victim, by);
      s.clock.advance(100);
    });
    return victim;
  };
  return { s, being, service, all, slay };
}

const virtueOf = (things: Thing[]): Thing[] =>
  things.filter((one) => one.kind !== undefined && VIRTUE_GIVEN.includes(one.kind));

describe('the virtue artifacts', () => {
  test('a kill in one of the seven earns points, and by the chance an artifact', async () => {
    const { s, being, service, all, slay } = await world();
    const hero = s.person(1, 'Hero', 151, 150);
    const virtue = service<VirtueArtifacts>('virtue-artifacts');
    slay(hero, 0.99);
    const fame =
      being(s.npcs.spawn('golem', { map: 0, x: 10, y: 10, z: 0 }, 0)!).natural?.fame ?? 0;
    assert.ok(fame > 0);
    assert.equal(virtue.pointsOf(being(hero)), fame, 'its fame, and no luck');
    assert.equal(virtueOf(all(hero)).length, 0);
    slay(hero, 0);
    assert.equal(virtueOf(all(hero)).length, 1);
    assert.ok(s.clilocs(hero).includes(1062317));
    assert.equal(virtue.pointsOf(being(hero)), 0, 'back to nothing');
    const told = s.events.filter((e) => e.type === 'virtue.artifact');
    assert.equal(told.length, 1);
    assert.equal(told[0]!.data['from'], 'golem');
    assert.equal(told[0]!.data['where'], 'pack');
  });

  test('none outside the seven, none to a ghost or from afar, none with the setting off', async () => {
    const { s, being, service, all, slay } = await world();
    const hero = s.person(1, 'Hero', 1501, 1600);
    slay(hero, 0, { x: 1500, y: 1600 });
    assert.equal(virtueOf(all(hero)).length, 0, 'a town is not one of them');
    s.world.relocate(hero, { map: 0, x: 151, y: 150, z: 0 });
    slay(hero, 0, { x: 190, y: 190 });
    assert.equal(virtueOf(all(hero)).length, 0, 'more than eighteen tiles off');
    assert.equal(service<VirtueArtifacts>('virtue-artifacts').pointsOf(being(hero)), 0);
    s.world.relocate(hero, { map: 0, x: 151, y: 150, z: 0 });
    s.scripts.setSetting('system:virtue-artifacts', 'drops', false);
    slay(hero, 0);
    assert.equal(virtueOf(all(hero)).length, 0, 'the setting off');
  });

  test("none before Mondain's Legacy", async () => {
    const { s } = await world('se');
    assert.equal(s.world.services.get('virtue-artifacts'), undefined);
  });

  test('one given to a full pack goes to the bank box, and is said to', async () => {
    const { s, being, service } = await world();
    const hero = s.person(1, 'Hero', 151, 150);
    const pack = being(hero).pack!;
    for (let i = 0; i < 125; i++) pack.add(0x0f0e, 1, { apart: true });
    assert.equal(pack.fits(0x0f0e, 1), false, 'the pack is full');
    const held = pack.contents().length;
    const key = VIRTUE_GIVEN[0]!;
    const made = service<VirtueArtifacts>('virtue-artifacts').give(being(hero), key);
    assert.ok(made);
    assert.ok(made.isWithin(being(hero).bankBox), 'in the bank box');
    assert.equal(pack.contents().length, held, 'not in the pack');
    assert.ok(s.clilocs(hero).includes(1079730), 'The item has been placed into your bank box.');
  });

  test('the fifteen, each made as its script makes it', async () => {
    const { s, being, service } = await world();
    const hero = s.person(1, 'Hero', 151, 150);
    const virtue = service<VirtueArtifacts>('virtue-artifacts');
    for (const key of VIRTUE_GIVEN) assert.equal(virtue.give(being(hero), key)?.kind, key, key);
    const made = (kind: string): Thing =>
      being(hero)
        .pack!.contents()
        .find((one) => one.kind === kind)!;
    assert.equal(made('katrinas crook').data['cliloc'], 1079789);
    assert.equal((made('jaanas staff').data['properties'] as Record<string, number>)['luck'], 220);
    assert.equal(made('dragons end').data['slayer'], 'dragon slaying');
    assert.deepEqual(made('dragons end').data['damageKinds'], { cold: 100 });
    assert.equal(made('sentinels guard').arms?.resists?.physical, 16);
    assert.equal(made('map of the known world').data['blessed'], true);
    assert.equal(made('justice breastplate').data['itemSet'], 'virtue');
    assert.ok([2213, 0].includes(made('ankh pendant').hue));
  });

  test('the Ankh Pendant: a virtue spoken on its shrine, an hour of its regeneration, then a day', async () => {
    const { s, being } = await world();
    const hero = s.person(1, 'Hero', 1857, 874);
    const who = being(hero);
    const pendant = who.give('ankh pendant', 1)!;
    // Not worn: nothing.
    s.scripts.heard(hero, 'mu');
    assert.ok(!s.clilocs(hero).includes(1079546));
    assert.ok(who.putOn(pendant, 10));
    // The wrong word for the shrine: nothing.
    s.scripts.heard(hero, 'ahm');
    assert.ok(!s.clilocs(hero).includes(1079546));
    s.scripts.heard(hero, 'mu');
    assert.ok(s.clilocs(hero).includes(1079546), 'You feel compassionate');
    assert.equal(propertyOf(who, 'regenHits'), 2);
    s.scripts.heard(hero, 'mu');
    assert.ok(s.clilocs(hero).includes(1079544), 'already');
    // The hour over: gone, and a day's wait.
    who.save('ankhPendant', { ...(who.saved['ankhPendant'] as object), until: Date.now() - 1 });
    s.clock.advance(61_000);
    assert.ok(s.clilocs(hero).includes(1079553));
    assert.equal(propertyOf(who, 'regenHits'), 0);
    s.scripts.heard(hero, 'mu');
    assert.ok(s.clilocs(hero).includes(1079550), 'again in about 23 hours');
    // Humility's: three of one of the three.
    const humble = withLuck(0.5, () => shrineBonus('humility'));
    assert.deepEqual(humble, { regenHits: 0, regenStam: 3, regenMana: 0 });
  });

  test('the 10th Anniversary Sculpture: an hour of luck, then a day', async () => {
    const { s, being, service } = await world();
    const hero = s.person(1, 'Hero', 151, 150);
    const who = being(hero);
    const virtue = service<VirtueArtifacts>('virtue-artifacts');
    const sculpture = who.drop('tenth anniversary sculpture', 1)!;
    assert.equal(sculpture.data['cliloc'], 1079532);
    const luck = propertyOf(who, 'luck');
    virtue.touchSculpture(who);
    assert.ok(s.clilocs(hero).includes(1079551));
    assert.equal(propertyOf(who, 'luck'), luck + 200, 'no veteran years: 200');
    virtue.touchSculpture(who);
    assert.ok(s.clilocs(hero).includes(1079534));
    who.save('sculptureLuckUntil', Date.now() - 1);
    s.clock.advance(61_000);
    assert.ok(s.clilocs(hero).includes(1079552));
    assert.equal(propertyOf(who, 'luck'), luck);
    virtue.touchSculpture(who);
    assert.ok(s.clilocs(hero).includes(1079550), 'a day');
  });
});

describe('Darkwood of a coloured wood', () => {
  test("its wood's colour, and only what the set has of it", async () => {
    const { s, being, service } = await world();
    const hero = s.person(1, 'Hero', 151, 150);
    const sets = service<ItemSets>('item-sets');
    const chest = being(hero).give('darkwood chest', 1)!;
    const resists = chest.data['resists'];
    assert.equal(sets.madeOf(chest, 'bloodwood'), true);
    assert.equal(chest.data['material'], 'bloodwood');
    assert.notEqual(chest.hue, 0x455);
    assert.equal((chest.data['properties'] as Record<string, number>)['regenHits'], 2);
    assert.deepEqual(chest.data['resists'], resists, "none of the wood's resistances");
    const crown = being(hero).give('darkwood crown', 1)!;
    sets.madeOf(crown, 'heartwood');
    assert.equal((crown.data['properties'] as Record<string, number>)['luck'], 40);
    const legs = being(hero).give('darkwood legs', 1)!;
    sets.madeOf(legs, 'oak');
    assert.equal((legs.data['properties'] as Record<string, number>)['luck'], undefined);
    // Not a Darkwood piece: the trade's own way.
    assert.equal(sets.madeOf(being(hero).give('grizzle helm', 1)!, 'oak'), false);
  });
});

describe('the panel and the API', () => {
  test("a character's points read, and an artifact given or points set", async () => {
    const { s } = await world();
    s.person(1, 'Hero', 151, 150);
    const api = panel(s);
    const act = async (body: object): Promise<string> =>
      String(
        await api.actions['/api/characters/virtue-artifact']!.run({ serial: 1, ...body }, 'boss'),
      );
    assert.match(await act({ points: 5000 }), /5000 points/);
    assert.match(await act({ artifact: 'valor gauntlets' }), /valor gauntlets/);
    await assert.rejects(act({ artifact: 'nothing' }), /no virtue artifact/);
    const read = (await api.reads['/api/character']!(
      'boss' as never,
      new URLSearchParams({ serial: '1' }),
    )) as { virtueArtifacts: { points: number } };
    assert.equal(read.virtueArtifacts.points, 5000);
    const w = (await api.reads['/api/world']!('boss' as never, new URLSearchParams())) as {
      virtueArtifacts: { drops: boolean; artifacts: { key: string; given: number }[] };
    };
    assert.equal(w.virtueArtifacts.drops, true);
    assert.equal(
      w.virtueArtifacts.artifacts.find((one) => one.key === 'valor gauntlets')?.given,
      1,
    );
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
