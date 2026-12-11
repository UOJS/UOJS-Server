import assert from 'node:assert/strict';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { createLogger } from '../src/log.ts';
import type { Being, Creature, Thing } from '../src/scripting/index.ts';
import { loadContent } from '../src/world/content.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { Mobile } from '../src/world/mobile.ts';
import {
  CAMP,
  CHAMPION_AT,
  CHESTS_PER_FACET,
  FENCES,
  KHALDUN_SEASON,
  REWARDS,
  WORKPLACES,
  artifactChance,
  countGain,
  inLostLands,
} from '../scripts/game/features/treasures-of-khaldun/_data.ts';
import type { SeasonalEvents } from '../scripts/game/features/seasonal-events/index.ts';
import type { TreasuresOfKhaldun } from '../scripts/game/features/treasures-of-khaldun/index.ts';
import { bestiary } from './support/game.ts';
import { scene, withLuck, type Scene } from './support/scene.ts';

/**
 * Endless Journey's part 5: the Treasures of Khaldun (Publish 101): its
 * season and setting, the camp and its fences, Khal Ankur's champion spawn
 * with its scroll rule and his shield, the invulnerability of its creatures
 * to all but Caddellite, Caddellite's harvest and crafting, the tasty
 * treats, the meteorites, the Artifacts of the Cult and the Researcher's
 * rewards, and the hidden chests. On Felucca and Trammel at their own size,
 * without terrain, with the content's regions.
 */

const FELUCCA = 0;
const TRAMMEL = 1;
const real = loadContent(join(import.meta.dirname, '..', 'content'), createLogger('silent'));
const KINDS = new Set([
  'khalankur',
  'khalankurwarrior',
  'skelementalknight',
  'skelementalmage',
  'khaldunblood',
  'viscera',
  'cultistambusher',
  'shadowfiend',
  'mongbat',
]);
const BEASTS = (await bestiary()).filter((kind) => KINDS.has(kind.key));
const at = (x: number, y: number, z = 0, map = TRAMMEL) => ({ map, x, y, z });

async function world(era: EraKey = 'ej', running = true, s: Scene = scene()) {
  for (const map of [
    { id: FELUCCA, name: 'Felucca', width: 7168, height: 4096 },
    { id: TRAMMEL, name: 'Trammel', width: 7168, height: 4096, since: 'uor' as const },
  ])
    s.world.maps.set(map.id, { ...map, fileIndex: map.id, tiles: undefined });
  for (const kind of BEASTS) s.scripts.builtin(kind);
  s.world.content = { ...s.world.content, regions: real.regions };
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  // Only this part's scripts are asked to load cleanly: others are being written beside it.
  assert.deepEqual(
    s.scripts.errors.filter((one) =>
      /khaldun|khal ankur|cultist|skelemental|gumshoe|champion|seasonal/i.test(String(one.where)),
    ),
    [],
  );
  if (running && era === 'ej') s.scripts.setSetting('system:treasures-of-khaldun', 'running', 'on');
  s.clock.advance(2000);
  const engine = s.scripts.engine;
  const being = (m: Mobile): Being => s.scripts.being(m);
  const service = <T>(name: string): T => s.world.services.get(name) as unknown as T;
  const tk = (): TreasuresOfKhaldun => service<TreasuresOfKhaldun>('treasures-of-khaldun');
  const person = (
    serial: number,
    spot: ReturnType<typeof at>,
    skills: Record<number, number> = {},
  ): Mobile => {
    const m = s.person(serial, `P${serial}`, 10, 10, skills);
    s.world.relocate(m, spot);
    return m;
  };
  const make = (kind: string, spot: ReturnType<typeof at>): Creature => {
    const made = withLuck(0.99, () => engine.makeCreature(kind.replaceAll(' ', ''), spot, 0));
    assert.ok(made, kind);
    return made;
  };
  const kinds = (kind: string): Being[] =>
    engine.creatures().filter((one) => one.kind === kind && !one.dead);
  const pack = (m: Mobile): Thing[] => being(m).pack!.contents();
  const combat = () =>
    service<{
      damage(target: Being, amount: number, from?: Being): void;
      asSpell<T>(run: () => T): T;
    }>('combat');
  return { s, engine, being, service, tk, person, make, kinds, pack, combat };
}

describe('the Treasures of Khaldun: the event and the camp', () => {
  test('its season and setting: off by default, in season from 1 October for 61 days, from Endless Journey', async () => {
    assert.deepEqual(KHALDUN_SEASON, { from: [10, 1], days: 61 });
    const off = await world('ej', false);
    assert.equal(off.tk().running(), false);
    const event = off
      .service<SeasonalEvents>('seasonal-events')
      .list()
      .find((one) => one.key === 'treasures-of-khaldun')!;
    assert.equal(event.publish, 'Publish 101');
    assert.equal(event.since, 'ej');
    assert.equal(event.mode, 'off');
    assert.deepEqual(event.season, { from: [10, 1], days: 61 });
    assert.equal(off.kinds('khaldunresearcher').length, 0);
    // The camp is laid from Endless Journey whether or not the event runs: its guards stand, on Trammel.
    assert.equal(off.tk().status().camp, true);
    assert.equal(off.tk().status().campMap, TRAMMEL);
    assert.equal(off.kinds('khalduncampguard').length, 5);
    // Before Endless Journey, none of it.
    const tol = await world('tol', false);
    assert.equal(tol.s.world.services.get('treasures-of-khaldun'), undefined);
    assert.ok(
      !tol
        .service<SeasonalEvents>('seasonal-events')
        .list()
        .some((one) => one.key === 'treasures-of-khaldun'),
    );
  });

  test('on, its people stand at the camp, Khal Ankur spawns on both facets and five chests hide in Khaldun on each', async () => {
    const w = await world();
    const s = w.tk().status();
    assert.equal(s.running, true);
    assert.equal(s.placed, true);
    assert.equal(s.researcher, true);
    assert.equal(s.investigator, true);
    assert.equal(s.tinker, true);
    assert.deepEqual(
      s.champions.map((one) => [one.id, one.raised]),
      [
        ['khaldun felucca', true],
        ['khaldun trammel', true],
      ],
    );
    assert.equal(s.chests.filter((one) => one.map === FELUCCA).length, CHESTS_PER_FACET);
    assert.equal(s.chests.filter((one) => one.map === TRAMMEL).length, CHESTS_PER_FACET);
    assert.ok(s.chests.every((one) => one.hidden));
    assert.ok(w.s.events.some((e) => e.type === 'treasures-of-khaldun.placed'));
    // Krett sells the three Caddellite tools, 500 each.
    const krett = w.kinds('krettthetinker')[0]!;
    assert.deepEqual((krett.shop?.sells ?? []).map((one) => [one.item, one.price]).sort(), [
      ['caddellite fishing pole', 500],
      ['caddellite hatchet', 500],
      ['caddellite pickaxe', 500],
    ]);
    // Off again: they go, the spawns and the chests with them; the camp stays.
    w.s.scripts.setSetting('system:treasures-of-khaldun', 'running', 'off');
    w.s.clock.advance(61_000);
    const after = w.tk().status();
    assert.equal(after.placed, false);
    assert.equal(after.researcher, false);
    assert.equal(after.chests.length, 0);
    assert.ok(after.champions.every((one) => !one.raised));
    assert.equal(after.camp, true);
  });

  test("Khaldun on Trammel is Endless Journey's: its way down from the camp, and its spawn as Felucca's", async () => {
    const tp = (real.teleporters ?? []).find(
      (one) => one.from.map === TRAMMEL && one.from.x === 6012 && one.from.y === 3787,
    );
    assert.ok(tp, 'the way down, in the content');
    for (const [era, opens] of [
      ['tol', false],
      ['ej', true],
    ] as const) {
      const w = await world(era, false);
      w.s.world.content = { ...w.s.world.content, teleporters: real.teleporters };
      const p = w.person(1, at(tp.from.x, tp.from.y, tp.from.z));
      w.s.scripts.stepped(p);
      assert.equal(p.x === tp.to.x && p.y === tp.to.y, opens, `${era}: the way down`);
    }
    const w = await world('ej', false);
    w.s.world.content = { ...w.s.world.content, spawns: real.spawns };
    const points = w.tk().spawnPoints();
    assert.ok(points.length > 0);
    assert.ok(points.every((one) => one.map === TRAMMEL && one.since === 'ej'));
    assert.ok(
      points.every((one) => one.x >= 5381 && one.x < 5628 && one.y >= 1284 && one.y < 1509),
    );
  });

  test('the fences: only a detective passes inward; anyone passes out; one tile shuts everyone without', async () => {
    const w = await world('ej', false);
    const fence = FENCES[1]!; // the north fence, crossed going north to leave
    const [fx, fy] = fence.tiles[0]!;
    const p = w.person(1, at(fx, fy + 1));
    const blocked = (spot: ReturnType<typeof at>) =>
      w.engine.forbidden('step', w.being(p), spot) !== undefined;
    // From inside going north (out): passes.
    w.s.world.relocate(p, at(fx, fy + 1));
    assert.equal(blocked(at(fx, fy)), false);
    // From outside going south (in): stopped, and a guard near says so.
    w.s.world.relocate(p, at(fx, fy - 1));
    assert.equal(blocked(at(fx, fy)), true);
    // With the credential about the neck: passes.
    const credential = w.being(p).give('rbg detective credential', 1)!;
    assert.ok(w.being(p).putOn(credential, 10));
    assert.equal(w.tk().isDetective(w.being(p)), true);
    assert.equal(blocked(at(fx, fy)), false);
    // The shut tile: nobody without a credential, whichever way, but one already on the fence.
    const q = w.person(2, at(5990, 3749));
    assert.equal(w.engine.forbidden('step', w.being(q), at(5991, 3749)) !== undefined, true);
    // No magic in, out or about the camp.
    assert.ok(w.tk().inCamp(at(CAMP[0] + 1, CAMP[1] + 1)));
    assert.ok(w.tk().travelForbidden('recallTo', at(CAMP[0] + 1, CAMP[1] + 1)));
    assert.ok(w.tk().travelForbidden('recallFrom', at(CAMP[0] + 1, CAMP[1] + 1)));
    assert.equal(w.tk().travelForbidden('recallTo', at(1000, 1000)), undefined);
  });
});

describe("the Treasures of Khaldun: Khal Ankur's champion spawn", () => {
  test('on Felucca four of his six scrolls are 120s, each shard bound and refused by a power scroll book', async () => {
    const w = await world();
    const p = w.person(1, at(CHAMPION_AT.x + 2, CHAMPION_AT.y, 0, FELUCCA));
    const ankur = w.make('khal ankur', at(CHAMPION_AT.x, CHAMPION_AT.y, 0, FELUCCA));
    ankur.data['championOf'] = 'khaldun felucca';
    // Dice that roll high: every other scroll would be a 110.
    withLuck(0.99, () => w.s.combat.kill(w.s.world.mobiles.get(ankur.serial)!, p));
    w.s.clock.advance(200);
    const scrolls = w.pack(p).filter((one) => one.kind === 'power scroll');
    assert.equal(scrolls.length, 6);
    assert.equal(scrolls.filter((one) => one.data['value'] === 120).length, 4);
    assert.equal(scrolls.filter((one) => one.data['value'] === 110).length, 2);
    assert.ok(scrolls.every((one) => one.data['shardBound'] === true));
    assert.ok(w.s.events.some((e) => e.type === 'champion.scroll'));
  });

  test('on Trammel no scrolls; the spawn is of its four ranks, the cultists last', async () => {
    const w = await world();
    const types = w
      .service<{
        types(): { key: string; champion: string; levels: string[][]; since: string | null }[];
      }>('champion-spawns')
      .types();
    const khaldun = types.find((one) => one.key === 'khaldun')!;
    assert.equal(khaldun.champion, 'khal ankur');
    assert.equal(khaldun.since, 'ej');
    assert.deepEqual(khaldun.levels, [
      ['skelemental knight', 'khaldun blood'],
      ['skelemental mage', 'viscera'],
      ['cultist ambusher', 'shadow fiend'],
      ['khal ankur warrior'],
    ]);
    const p = w.person(1, at(CHAMPION_AT.x + 2, CHAMPION_AT.y));
    const ankur = w.make('khal ankur', at(CHAMPION_AT.x, CHAMPION_AT.y));
    ankur.data['championOf'] = 'khaldun trammel';
    withLuck(0.99, () => w.s.combat.kill(w.s.world.mobiles.get(ankur.serial)!, p));
    w.s.clock.advance(200);
    assert.equal(w.pack(p).filter((one) => one.kind === 'power scroll').length, 0);
  });

  test('Khal Ankur is shielded while a General he calls lives, and speaks the while', async () => {
    const w = await world();
    const spot = at(CHAMPION_AT.x, CHAMPION_AT.y, 0, FELUCCA);
    const p = w.person(1, at(spot.x + 2, spot.y, 0, FELUCCA));
    const ankur = w.make('khal ankur', spot);
    ankur.data['championOf'] = 'khaldun felucca';
    w.tk().khalAnkurThinks(ankur);
    assert.equal(w.tk().shielded(ankur), true);
    const generals = w.kinds('khalankurwarrior').filter((one) => one.data['rank'] === 'general');
    assert.equal(generals.length, 1);
    assert.match(generals[0]!.name, / the General$/);
    assert.ok(generals[0]!.hitsMax >= 1000);
    // Harm does not reach him while shielded.
    const before = ankur.hits;
    w.combat().damage(ankur, 100, w.being(p));
    assert.equal(ankur.hits, before);
    // His General slain, he is shielded no longer once he thinks again (and no other is due yet).
    generals[0]!.slay();
    w.s.clock.advance(1000);
    w.tk().khalAnkurThinks(ankur);
    assert.equal(w.tk().shielded(ankur), false);
  });

  test('a restart: Khal Ankur is shielded still by the General he called, the same one, and no other', async () => {
    const w = await world();
    const spot = at(CHAMPION_AT.x, CHAMPION_AT.y, 0, FELUCCA);
    const ankur = w.make('khal ankur', spot);
    ankur.data['championOf'] = 'khaldun felucca';
    w.tk().khalAnkurThinks(ankur);
    const general = w.kinds('khalankurwarrior').find((one) => one.data['rank'] === 'general')!;
    assert.ok(general);

    const after = await world('ej', true, w.s.restart());
    const again = after.engine.creatures().find((one) => one.serial === ankur.serial)!;
    assert.ok(again && again.kind === 'khalankur', 'he is saved');
    assert.equal(after.tk().shielded(again), true, 'shielded still');
    after.tk().khalAnkurThinks(again);
    const generals = after
      .kinds('khalankurwarrior')
      .filter((one) => one.data['rank'] === 'general');
    assert.deepEqual(
      generals.map((one) => one.serial),
      [general.serial],
      'his General, the same, and no second',
    );
    // His General slain: he is shielded no longer.
    generals[0]!.slay();
    after.s.clock.advance(1000);
    after.tk().khalAnkurThinks(again);
    assert.equal(after.tk().shielded(again), false);
  });

  test('his warriors are Scouts to Captains, each with its title; a Captain has 1,000 to 1,500 hits', async () => {
    const w = await world();
    const ranks = new Set<string>();
    for (let i = 0; i < 40; i++) {
      const one = w.make('khal ankur warrior', at(5400 + i, 1400, 0, FELUCCA));
      ranks.add(String(one.data['rank']));
      if (one.data['rank'] === 'captain') assert.ok(one.hitsMax >= 1000 && one.hitsMax <= 1500);
      assert.match(one.name, / the (Scout|Corporal|Lieutenant|Captain)$/);
    }
    assert.ok(!ranks.has('general'));
  });

  test('the skelementals are of one element each, weak to its opposite', async () => {
    const w = await world();
    const knight = w.make('skelemental knight', at(5400, 1400, 0, FELUCCA));
    const element = String(knight.data['element']);
    assert.ok(['energy', 'poison'].includes(element));
    const weak = element === 'energy' ? 'poison' : 'energy';
    assert.ok(knight.resists[weak] <= 5, `weak to ${weak}`);
    assert.equal(knight.hue, element === 'energy' ? 2717 : 2688);
    const mage = w.make('skelemental mage', at(5401, 1400, 0, FELUCCA));
    assert.ok(['fire', 'cold'].includes(String(mage.data['element'])));
  });
});

describe('the Treasures of Khaldun: Caddellite and the invulnerability', () => {
  test("the spawn's creatures in Khaldun take harm only from Caddellite: a weapon, a spellbook or the mask, a treated pet", async () => {
    const w = await world();
    const spot = at(5420, 1400, 0, FELUCCA);
    const p = w.person(1, at(spot.x + 1, spot.y, 0, FELUCCA));
    const knight = w.make('skelemental knight', spot);
    knight.data['championSpawn'] = 'khaldun felucca';
    assert.equal(w.tk().guarded(knight), true);
    const hit = (from: Being | undefined, spell = false): number => {
      const before = knight.hits;
      const deal = () => w.combat().damage(knight, 5, from);
      if (spell) w.combat().asSpell(deal);
      else deal();
      const dealt = before - knight.hits;
      knight.heal(1000);
      return dealt;
    };
    // Bare hands, a plain weapon: nothing.
    assert.equal(hit(w.being(p)), 0);
    const sword = w.being(p).give(0x0f61, 1)!;
    assert.ok(w.being(p).putOn(sword, 1));
    assert.equal(hit(w.being(p)), 0);
    // A Caddellite infused weapon: harm.
    sword.setInfused('caddellite');
    assert.ok(hit(w.being(p)) > 0);
    // A spell: not by the weapon; by an infused spellbook in hand, or the mask worn.
    assert.equal(hit(w.being(p), true), 0);
    sword.setInfused(undefined);
    const mask = w.being(p).give('mask of khal ankur', 1)!;
    assert.equal(mask.infused, 'caddellite');
    assert.ok(w.being(p).putOn(mask, 6));
    assert.ok(hit(w.being(p), true) > 0);
    // A pet: only fed an infused treat.
    const pet = w.make('mongbat', at(spot.x + 2, spot.y, 0, FELUCCA));
    pet.setMaster(w.being(p));
    assert.equal(hit(pet), 0);
    const plain = w.being(p).give('khaldun tasty treat', 1)!;
    w.tk().feedTreat(plain, w.being(p), pet);
    assert.equal(w.tk().treated(pet), false);
    const treat = w.being(p).pack!.add('khaldun tasty treat', 1, { infused: 'caddellite' })!;
    w.tk().feedTreat(treat, w.being(p), pet);
    assert.equal(w.tk().treated(pet), true);
    assert.ok(w.s.clilocs(p).includes(1158685));
    assert.ok(hit(pet) > 0);
    // Not of the spawn, anything harms it.
    knight.data['championSpawn'] = undefined;
    assert.ok(hit(w.being(p)) > 0);
    // Thirty minutes on the treat wears off, its master told (the knight taken away, that nobody fights meanwhile).
    knight.remove();
    w.s.clock.advance(30 * 60_000 + 6000);
    assert.equal(w.tk().treated(pet), false);
    assert.ok(w.s.clilocs(p).includes(1158687));
  });

  test('the icon follows a pet fed a treat at a change of gear, found without looking at everyone in the world', async () => {
    const w = await world();
    const p = w.person(1, at(5420, 1400, 0, FELUCCA));
    const who = w.being(p);
    const shown = () => who.buffs.find((one) => JSON.stringify(one).includes('mongbat'));
    const pet = w.make('mongbat', at(5421, 1400, 0, FELUCCA));
    pet.setMaster(who);
    w.tk().feedTreat(who.pack!.add('khaldun tasty treat', 1, { infused: 'caddellite' })!, who, pet);
    assert.ok(shown());
    // Every death and every rising changes several things worn: none of them may walk the whole world.
    const mobiles = w.s.world.mobiles;
    const values = mobiles.values.bind(mobiles);
    let walks = 0;
    mobiles.values = () => {
      walks++;
      return values();
    };
    try {
      assert.ok(who.putOn(who.give(0x0f61, 1)!, 1));
    } finally {
      mobiles.values = values;
    }
    assert.equal(walks, 0);
    assert.ok(shown());
    // Given to another, it is its old master's no longer.
    pet.setMaster(undefined);
    assert.ok(who.putOn(who.give(0x1515, 1)!, 20));
    assert.equal(shown(), undefined);
  });

  test('a Caddellite tool in the Lost Lands harvests Caddellite while the event runs, and now and then a meteorite', async () => {
    const w = await world();
    const p = w.person(1, at(5600, 3000));
    const pick = w.being(p).give('caddellite pickaxe', 1)!;
    const plain = w.being(p).give(0x0e86, 1)!;
    assert.equal(pick.data['caddelliteTool'], true);
    assert.equal(w.tk().harvestInfusion(w.being(p), pick), 'caddellite');
    assert.equal(w.tk().harvestInfusion(w.being(p), plain), undefined);
    assert.ok(inLostLands(TRAMMEL, 5600, 3000));
    // Outside the Lost Lands, nothing.
    w.s.world.relocate(p, at(1000, 1000));
    assert.equal(w.tk().harvestInfusion(w.being(p), pick), undefined);
    w.s.world.relocate(p, at(5600, 3000));
    // A meteorite one time in two hundred.
    withLuck(0.001, () => w.tk().harvested(w.being(p), pick, 'mining'));
    const rock = w.pack(p).find((one) => one.kind === 'rough meteorite');
    assert.ok(rock, 'a rough meteorite');
    assert.equal(rock.hue, 1910);
    assert.ok(w.s.clilocs(p).includes(1158663));
    withLuck(0.5, () => w.tk().harvested(w.being(p), pick, 'fishing'));
    assert.equal(w.pack(p).filter((one) => one.kind === 'rough meteorite').length, 1);
    // Polished with an oil cloth, every time.
    assert.equal(w.tk().polish(rock, w.being(p)), true);
    assert.equal(rock.data['polished'], true);
    assert.equal(rock.hue, 0);
    assert.ok(rock.graphic >= 0xa1ce && rock.graphic < 0xa1ce + 12);
    // Off, the tools gather nothing of it.
    w.s.scripts.setSetting('system:treasures-of-khaldun', 'running', 'off');
    assert.equal(w.tk().harvestInfusion(w.being(p), pick), undefined);
  });

  test('infused piles pile only with their like', async () => {
    const w = await world();
    const p = w.person(1, at(1000, 1000));
    const packed = w.being(p).pack!;
    const plain = packed.add(0x1bf2, 10)!;
    const infused = packed.add(0x1bf2, 5, { infused: 'caddellite' })!;
    assert.notEqual(plain.serial, infused.serial);
    assert.equal(infused.infused, 'caddellite');
    const more = packed.add(0x1bf2, 3, { infused: 'caddellite' })!;
    assert.equal(more.serial, infused.serial);
    assert.equal(infused.amount, 8);
    const again = packed.add(0x1bf2, 2)!;
    assert.equal(again.serial, plain.serial);
    assert.equal(plain.amount, 12);
  });

  test('what is infused stays so as it is worked: fish into steaks, the camp troughs give infused water', async () => {
    const w = await world();
    const p = w.person(1, at(1000, 1000));
    const fish = w.being(p).pack!.add(0x09cc, 1, { infused: 'caddellite' })!;
    assert.equal(
      w.service<{ carve(by: Being, thing: Thing): boolean }>('sea-fishing').carve(w.being(p), fish),
      true,
    );
    const steaks = w.pack(p).filter((one) => one.graphic === 0x097a);
    assert.ok(steaks.length > 0, 'steaks');
    assert.ok(steaks.every((one) => one.infused === 'caddellite'));
    // A trough in the camp gives infused water; one anywhere else, plain.
    const pitcher = w.being(p).give(0x0ff8, 1)!;
    const campTrough = w.s.scripts.thing(
      w.s.world.items.create(0x0b41, {
        kind: 'world',
        map: TRAMMEL,
        x: CAMP[0] + 5,
        y: CAMP[1] + 5,
        z: 0,
      }),
    );
    w.tk().troughFilled(w.being(p), pitcher, campTrough);
    assert.equal(pitcher.infused, 'caddellite');
    const townTrough = w.s.scripts.thing(
      w.s.world.items.create(0x0b41, { kind: 'world', map: TRAMMEL, x: 1001, y: 1000, z: 0 }),
    );
    w.tk().troughFilled(w.being(p), pitcher, townTrough);
    assert.equal(pitcher.infused, undefined);
  });

  test('what is made all of infused things in the camp corner of its trade is infused, while the event runs', async () => {
    const w = await world();
    const [wx, wy] = WORKPLACES.workshop;
    const p = w.person(1, at(wx + 1, wy + 1));
    assert.equal(w.tk().craftInfusion(w.being(p), 'Blacksmithy', true), 'caddellite');
    assert.equal(w.tk().craftInfusion(w.being(p), 'Blacksmithy', false), undefined);
    // A cook works it at the fire, not in the workshop.
    assert.equal(w.tk().craftInfusion(w.being(p), 'Cooking', true), undefined);
    const [cx, cy] = WORKPLACES.cooking;
    w.s.world.relocate(p, at(cx, cy));
    assert.equal(w.tk().craftInfusion(w.being(p), 'Cooking', true), 'caddellite');
    const [sx, sy] = WORKPLACES.scribe;
    w.s.world.relocate(p, at(sx, sy));
    assert.equal(w.tk().craftInfusion(w.being(p), 'Inscription', true), 'caddellite');
    // Away from the camp, never.
    w.s.world.relocate(p, at(1000, 1000));
    assert.equal(w.tk().craftInfusion(w.being(p), 'Blacksmithy', true), undefined);
  });
});

describe('the Treasures of Khaldun: the artifacts, the rewards and the chests', () => {
  test('a kill in Khaldun counts toward an Artifact of the Cult; the Researcher takes it for a point', async () => {
    assert.equal(countGain(4000, 0), 1000);
    assert.ok(Math.abs(artifactChance(0) - 0.000863316841) < 1e-12);
    const w = await world();
    const spot = at(5430, 1400, 0, FELUCCA);
    const p = w.person(1, at(spot.x + 1, spot.y, 0, FELUCCA));
    const victim = w.make('shadow fiend', spot);
    withLuck(0, () => w.s.combat.kill(w.s.world.mobiles.get(victim.serial)!, p));
    w.s.clock.advance(200);
    const artifact = w.pack(p).find((one) => w.tk().isArtifact(one));
    assert.ok(artifact, 'an Artifact of the Cult');
    assert.equal(artifact.hue, 2745);
    assert.ok(w.s.clilocs(p).includes(1062317));
    assert.equal(w.tk().describe(w.being(p).saved).count, 0);
    // Outside Khaldun, nothing counts.
    const q = w.person(2, at(1001, 1000, 0, FELUCCA));
    const outside = w.make('shadow fiend', at(1000, 1000, 0, FELUCCA));
    withLuck(0.99, () => w.s.combat.kill(w.s.world.mobiles.get(outside.serial)!, q));
    assert.equal(w.tk().describe(w.being(q).saved).count, 0);
    // Turned in: a point.
    const researcher = w.kinds('khaldunresearcher')[0]!;
    w.s.world.relocate(p, at(researcher.x + 1, researcher.y));
    w.tk().turnIn(researcher, w.being(p));
    const [serial, open] = [...p.gumps.entries()].at(-1)!;
    w.s.answer(p, serial, open.typeId, 1);
    assert.equal(artifact.exists, false);
    assert.equal(w.tk().describe(w.being(p).saved).points, 1);
    assert.ok(w.s.clilocs(p).includes(1158674));
  });

  test('the rewards cost what the page says, and are given only to one with the points', async () => {
    assert.deepEqual(
      REWARDS.map((one) => [one.key, one.cost]),
      [
        ['first aid belt', 30],
        ['mask of khal ankur', 50],
        ['pendant of khal ankur', 50],
        ['title 1158682', 20],
        ['title 1158684', 30],
        ['title 1158683', 50],
        ['cultists ritual tome', 50],
        ['sterling silver ring', 50],
        ['talons of escaping', 50],
        ['boots of escaping', 50],
      ],
    );
    const w = await world();
    const p = w.person(1, at(1000, 1000));
    assert.equal(w.tk().claim(w.being(p), 'first aid belt'), undefined);
    assert.ok(w.s.clilocs(p).includes(1073122));
    assert.equal(w.tk().staff('points', { serial: p.serial, points: 200 }), 'P1 has 200 points.');
    const belt = w.tk().claim(w.being(p), 'first aid belt')!;
    assert.equal(belt.kind, 'khaldun first aid belt');
    assert.equal(belt.data['blessed'], true);
    assert.equal(belt.data['weightReduction'], 50);
    assert.equal(belt.data['bandageBonus'], 10);
    assert.deepEqual(belt.data['properties'], { regenHits: 2 });
    assert.equal(w.tk().describe(w.being(p).saved).points, 170);
    // The mask and the pendant: the notes' numbers, Caddellite, Meteor Breath's one charge.
    const mask = w.tk().claim(w.being(p), 'mask of khal ankur')!;
    assert.deepEqual(mask.data['properties'], {
      hitsBonus: 10,
      manaBonus: 10,
      enhancePotions: 35,
      lowerManaCost: 10,
    });
    assert.equal(mask.infused, 'caddellite');
    assert.equal(mask.data['charges'], 1);
    const pendant = w.tk().claim(w.being(p), 'pendant of khal ankur')!;
    assert.equal((pendant.data['properties'] as Record<string, number>)['mageArmour'], 1);
    // Meteor Breath only worn.
    w.tk().meteorBreath(mask, w.being(p));
    assert.ok(w.s.clilocs(p).includes(1116250));
    // The tome: a blessed mage's book of the notes' numbers and a super slayer.
    const tome = w.tk().claim(w.being(p), 'title 1158682');
    assert.ok(tome);
    w.tk().useTitleDeed(tome, w.being(p));
    assert.ok(w.s.clilocs(p).includes(1155605));
    const book = w.being(p).give('cultists ritual tome', 1)!;
    assert.deepEqual(book.data['properties'], {
      defendChance: 5,
      spellDamage: 25,
      castRecovery: 2,
      lowerManaCost: 4,
    });
    assert.equal(book.hue, 2745);
    assert.equal(book.infused, 'caddellite');
    assert.equal(typeof book.data['slayer'], 'string');
  });

  test('the First Aid Belt holds bandages, a thousand at most, and adds ten to the healing', async () => {
    const w = await world();
    const p = w.person(1, at(1000, 1000));
    const belt = w.being(p).give('khaldun first aid belt', 1)!;
    const put = (thing: Thing) => w.engine.forbidden('put', w.being(p), { thing, into: belt });
    assert.equal(put(w.being(p).give(0x0e21, 50)!), undefined);
    assert.ok(put(w.being(p).give(0x0eed, 50)!), 'gold is no bandage');
    // (The test's world knows no tiles, so nothing piles: a pile of a thousand and one is made so.)
    const lot = w.being(p).give(0x0e21, 1)!;
    lot.setAmount(1001);
    assert.ok(put(lot), 'a thousand at most');
  });

  test('the hidden chests: found by Detecting Hidden of 80, locked and trapped, gone five minutes after opened and another hidden', async () => {
    const w = await world();
    const chest = w
      .tk()
      .status()
      .chests.find((one) => one.map === FELUCCA)!;
    const p = w.person(1, at(chest.x + 1, chest.y, 0, FELUCCA), { 14: 100 });
    // At least this one: the chests are hidden at random, and another may by chance lie within the same reach.
    assert.ok(
      withLuck(0, () => w.tk().reveal(w.being(p), at(chest.x, chest.y, 0, FELUCCA), 3)) >= 1,
    );
    const found = w
      .tk()
      .status()
      .chests.find((one) => one.serial === chest.serial)!;
    assert.equal(found.hidden, false);
    assert.equal(found.locked, true);
    const thing = w.s.scripts.thing(w.s.world.items.get(chest.serial)!);
    assert.equal(thing.hue, 2745);
    assert.ok(
      thing.contents().some((one) => one.graphic === 0x0eed),
      'gold',
    );
    // Unlocked by magic (as a pick would): it goes five minutes on, and another is hidden after.
    w.engine.service<{ unlock(chest: Thing): void }>('locks')!.unlock(thing);
    w.s.clock.advance(5 * 60_000 + 6000);
    assert.equal(thing.exists, false);
    w.s.clock.advance(70_000);
    assert.equal(
      w
        .tk()
        .status()
        .chests.filter((one) => one.map === FELUCCA).length,
      CHESTS_PER_FACET,
    );
  });
});

describe('the Treasures of Khaldun over a restart, and Meteor Breath recharging', () => {
  test('Khal Ankur unshielded stays so over a restart; taken away, nothing is kept of him', async () => {
    const w = await world();
    const spot = at(CHAMPION_AT.x, CHAMPION_AT.y, 0, FELUCCA);
    const ankur = w.make('khal ankur', spot);
    ankur.data['championOf'] = 'khaldun felucca';
    w.tk().khalAnkurThinks(ankur);
    // His General slain, he stands unshielded, and that is kept.
    for (const one of w.kinds('khalankurwarrior')) one.slay();
    w.s.clock.advance(1000);
    w.tk().khalAnkurThinks(ankur);
    assert.equal(w.tk().shielded(ankur), false);
    const kept = (from: Scene): Record<string, unknown> =>
      (from.world.scriptData.get('treasures-of-khaldun')?.get('ankurs') ?? {}) as Record<
        string,
        unknown
      >;
    assert.ok(kept(w.s)[String(ankur.serial)]);

    const after = await world('ej', true, w.s.restart());
    // He is saved, and comes back as he stood: not shielded again, nor calling Generals.
    const again = after.engine.creatures().find((one) => one.serial === ankur.serial)!;
    assert.ok(again && again.kind === 'khalankur');
    after.tk().khalAnkurThinks(again);
    assert.equal(after.tk().shielded(again), false, 'unshielded still');
    assert.equal(after.kinds('khalankurwarrior').length, 0);
    after.engine.remove(again);
    after.s.clock.advance(6000);
    assert.deepEqual(kept(after.s), {}, 'and nothing is kept of one who is gone');
  });

  test('a spent charge of Meteor Breath comes back after five minutes worn, and not while the piece is put away', async () => {
    const w = await world();
    // Far from Khaldun and its spawn.
    const p = w.person(1, at(1000, 1000));
    const mask = w.being(p).give('mask of khal ankur', 1)!;
    w.being(p).setBaseStat('str', 100);
    assert.equal(w.being(p).putOn(mask, 6), true);
    mask.set('charges', 0);
    w.s.clock.advance(100_000);
    assert.equal(mask.data['charges'], 0);
    assert.ok(Number(mask.data['chargeSeconds']) <= 201, 'counted down while worn');
    // Put away, its time stands still.
    w.being(p).stow(mask);
    const left = Number(mask.data['chargeSeconds']);
    w.s.clock.advance(100_000);
    assert.equal(mask.data['chargeSeconds'], left);
    // Worn again, the rest runs out and the charge is back.
    assert.equal(w.being(p).putOn(mask, 6), true);
    w.s.clock.advance((left + 2) * 1000);
    assert.equal(mask.data['charges'], 1);
    assert.equal(mask.data['chargeSeconds'], undefined);
  });
});
