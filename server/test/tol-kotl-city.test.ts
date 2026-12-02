import assert from 'node:assert/strict';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { createLogger } from '../src/log.ts';
import type { Being, Creature, Thing } from '../src/scripting/index.ts';
import { loadContent } from '../src/world/content.ts';
import { DEFAULT_MAPS } from '../src/world/definitions.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import {
  REPAIR_AMOUNT,
  automatonDamage,
  automatonKindOf,
  automatonResists,
  isAutomaton,
} from '../scripts/game/features/kotl-city/_automatons.ts';
import {
  BARRIER_PIECES,
  CHESTS,
  DOOR,
  HAL,
  PUZZLE,
  REWARDS,
  SIMULATION,
  STATIONS,
  STATUE_POINTS,
  TILE_ROWS,
  WHEELS,
  artifactChance,
  chestBudget,
  countGain,
  inKotlCity,
} from '../scripts/game/features/kotl-city/_data.ts';
import { materialNamed } from '../scripts/game/crafting/_materials.ts';
import {
  inSeason,
  nextSeason,
  parseDay,
  runsBy,
  seasonOf,
} from '../scripts/game/features/seasonal-events/_data.ts';
import type { KotlCity } from '../scripts/game/features/kotl-city/index.ts';
import type { KotlAutomatons } from '../scripts/game/features/kotl-city/automatons.ts';
import type { SeasonalEvents } from '../scripts/game/features/seasonal-events/index.ts';
import type { Schedule } from '../scripts/game/schedule/_api.ts';
import { bestiary } from './support/game.ts';
import { scene, withLuck, type Scene } from './support/scene.ts';

/**
 * Time of Legends' part 8: the seasonal events listed together, and the
 * Treasures of Kotl City (Publish 94): the city's ways in, its circuit and
 * the Time Room, the Wheels of Time, the energy tiles, the docking stations
 * and the battle simulation, the regal chests, the automaton statues, the
 * Artifacts of the Kotl and Hal's rewards; and the Kotl automaton, its head
 * of recipe 458, its metals, its breaking and mending; the tools' repair
 * mode; the gargoyles' Kotl black rod.
 */

const TER_MUR = 5;
const TINKER_TOOLS = 0x1eb8;
const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const real = loadContent(
  join(import.meta.dirname, '..', 'content', 'generated'),
  createLogger('silent'),
);
const KINDS = new Set([
  'kotlautomaton',
  'blackrockautomaton',
  'spectralkotlwarrior',
  'spectralmyrmidexwarrior',
  ...[
    'dullcopper',
    'shadowiron',
    'copper',
    'bronze',
    'golden',
    'agapite',
    'verite',
    'valorite',
  ].map((metal) => `${metal}kotlautomaton`),
]);
const BEASTS = (await bestiary()).filter((kind) => KINDS.has(kind.key));

async function world(era: EraKey = 'tol', running = true, s: Scene = scene()) {
  for (const map of DEFAULT_MAPS) s.world.maps.set(map.id, { ...map, tiles: undefined });
  for (const kind of BEASTS) s.scripts.builtin(kind);
  s.world.content = { ...s.world.content, crafts: real.crafts };
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(
    s.scripts.errors.filter((one) =>
      /kotl|seasonal|automaton|hal\b|spectral/i.test(String(one.where)),
    ),
    [],
  );
  if (running && era === 'tol') s.scripts.setSetting('system:kotl-city', 'running', 'on');
  s.clock.advance(2000);
  const being = (m: Mobile): Being => s.scripts.being(m);
  const service = <T>(name: string): T => s.world.services.get(name) as unknown as T;
  const kotl = (): KotlCity => service<KotlCity>('kotl-city');
  const person = (
    serial: number,
    spot: { x: number; y: number; z?: number },
    skills: Record<number, number> = {},
  ): Mobile => {
    const m = s.person(serial, `P${serial}`, 10, 10, skills);
    s.world.relocate(m, { map: TER_MUR, z: 0, ...spot });
    return m;
  };
  const walk = (m: Mobile, spot: { x: number; y: number; z?: number }): void => {
    s.world.relocate(m, { map: TER_MUR, z: m.z, ...spot });
    s.scripts.stepped(m);
  };
  const make = (kind: string, spot: { x: number; y: number }): Creature => {
    const made = s.scripts.engine.makeCreature(
      kind.replaceAll(' ', ''),
      { map: TER_MUR, z: 0, ...spot },
      0,
    );
    assert.ok(made, kind);
    return made;
  };
  const thingsAt = (spot: { x: number; y: number }): Thing[] =>
    [...s.world.items.at(TER_MUR, spot.x, spot.y)].map((item) => s.scripts.thing(item));
  const pack = (m: Mobile): Thing[] => being(m).pack!.contents();
  const lastMenu = (m: Mobile): [number, { typeId: number }] => {
    const [serial, open] = [...m.gumps.entries()].at(-1)!;
    return [serial, open];
  };
  const press = (m: Mobile, button: number): void => {
    const [serial, open] = lastMenu(m);
    s.answer(m, serial, open.typeId, button);
  };
  return { s, being, service, kotl, person, walk, make, thingsAt, pack, press };
}

describe('the seasonal events', () => {
  test('a season runs from its day for its days, across the turn of the year too', () => {
    const autumn = { from: [10, 1] as const, days: 60 };
    assert.equal(inSeason(autumn, new Date(Date.UTC(2016, 8, 30))), false);
    assert.equal(inSeason(autumn, new Date(Date.UTC(2016, 9, 1))), true);
    assert.equal(inSeason(autumn, new Date(Date.UTC(2016, 10, 29, 23))), true);
    assert.equal(inSeason(autumn, new Date(Date.UTC(2016, 10, 30))), false);
    const winter = { from: [12, 20] as const, days: 20 };
    assert.equal(inSeason(winter, new Date(Date.UTC(2017, 0, 5))), true);
    assert.equal(inSeason(winter, new Date(Date.UTC(2017, 0, 9))), false);
    const next = nextSeason(autumn, new Date(Date.UTC(2016, 11, 1)));
    assert.equal(new Date(next.start).toISOString().slice(0, 10), '2017-10-01');
    assert.deepEqual(parseDay('10-01'), [10, 1]);
    assert.equal(parseDay('02-30'), undefined);
    assert.equal(parseDay('13-01'), undefined);
    assert.deepEqual(seasonOf({ seasonStarts: 'nonsense', seasonDays: 5 }, autumn), {
      from: [10, 1],
      days: 5,
    });
    assert.equal(runsBy('on', null, new Date()), true);
    assert.equal(runsBy('off', autumn, new Date(Date.UTC(2016, 9, 2))), false);
    assert.equal(runsBy('in season', autumn, new Date(Date.UTC(2016, 9, 2))), true);
    assert.equal(runsBy('in season', null, new Date()), false);
  });

  test('every event is listed with how it is set, whether it runs and its season', async () => {
    const w = await world('tol', false);
    const events = (): ReturnType<SeasonalEvents['list']> =>
      w.service<SeasonalEvents>('seasonal-events').list();
    const keys = events().map((one) => one.key);
    assert.deepEqual(keys, [
      'treasures-of-tokuno',
      'holiday-gifts',
      'holiday-gifts:2015',
      'holiday-gifts:2016',
      'holiday-gifts:2017',
      'treasures-of-doom',
      'kotl-city',
      'sorcerers-dungeon',
      'anniversary-gifts:9',
      'anniversary-gifts:10',
      'anniversary-gifts:12',
      'anniversary-gifts:13',
      'anniversary-gifts:14',
      'anniversary-gifts:15',
      'anniversary-gifts:16',
      'anniversary-gifts:17',
      'anniversary-gifts:18',
      'anniversary-gifts:19',
      'anniversary-gifts:20',
      // (Endless Journey's anniversaries are listed from their era on.)
      'artisan-festival',
    ]);
    const kotl = events().find((one) => one.key === 'kotl-city')!;
    assert.equal(kotl.mode, 'off');
    assert.equal(kotl.running, false);
    assert.deepEqual(kotl.season, { from: [10, 1], days: 60 });
    assert.ok(kotl.next);
    assert.deepEqual(kotl.setting, { script: 'system:kotl-city', name: 'running' });
    const doom = events().find((one) => one.key === 'treasures-of-doom')!;
    assert.equal(doom.season?.days, 47);
    assert.equal(events().find((one) => one.key === 'treasures-of-tokuno')!.season, null);
    w.s.scripts.setSetting('system:kotl-city', 'running', 'on');
    assert.equal(w.service<SeasonalEvents>('seasonal-events').running('kotl-city'), true);
    // In season, by a season that holds today.
    const today = new Date();
    w.s.scripts.setSetting('system:kotl-city', 'running', 'in season');
    w.s.scripts.setSetting(
      'system:kotl-city',
      'seasonStarts',
      `${String(today.getUTCMonth() + 1).padStart(2, '0')}-${String(today.getUTCDate()).padStart(2, '0')}`,
    );
    assert.equal(w.kotl().running(), true);
    w.s.scripts.setSetting('system:treasures-of-tokuno', 'drops', true);
    assert.equal(events().find((one) => one.key === 'treasures-of-tokuno')!.running, true);
  });
});

describe("the seasonal events' seasons, kept by the scheduler", () => {
  const DEC_1 = Date.UTC(2026, 11, 1) / 1000;
  const DAY = 86400;
  const real = Date.now;
  /** The world's clock set to a moment, and the game's moved on a second and a half, so that the schedule looks. */
  const at = (s: Scene, when: number): void => {
    Date.now = () => when * 1000;
    s.clock.advance(1500);
  };
  const turned = (s: Scene, type: 'season.started' | 'season.ended'): number =>
    s.events.filter((e) => e.type === type && e.data['season'] === 'treasures of kotl city').length;

  test("an event's season is on the schedule's list with its span, and begins and ends once each, over a restart too", async () => {
    try {
      Date.now = () => (DEC_1 + 3600) * 1000;
      const w = await world('tol', false);
      w.s.scripts.setSetting('system:kotl-city', 'running', 'in season');
      w.s.scripts.setSetting('system:kotl-city', 'seasonStarts', '12-05');
      w.s.scripts.setSetting('system:kotl-city', 'seasonDays', 3);
      at(w.s, DEC_1 + 3600);
      const listed = w
        .service<Schedule>('schedule')
        .seasons()
        .find((one) => one.name === 'treasures of kotl city');
      assert.ok(listed);
      assert.deepEqual(listed.span, { from: '12-05', days: 3 });
      assert.equal(listed.mode, 'season');
      assert.equal(listed.on, false);
      assert.equal(listed.from, DEC_1 + 4 * DAY);
      assert.equal(listed.to, DEC_1 + 7 * DAY);
      assert.equal(w.kotl().running(), false);
      // Its first day: begun, once.
      at(w.s, DEC_1 + 4 * DAY + 1);
      at(w.s, DEC_1 + 4 * DAY + 5);
      assert.equal(w.kotl().running(), true);
      assert.equal(turned(w.s, 'season.started'), 1);
      // The server down over its end: ended as it comes back, and not begun again.
      const again = await world('tol', false, w.s.restart());
      at(again.s, DEC_1 + 4 * DAY + 10);
      assert.equal(turned(again.s, 'season.started'), 0, 'not begun again by the restart');
      assert.equal(again.kotl().running(), true);
      const third = await world('tol', false, again.s.restart());
      at(third.s, DEC_1 + 9 * DAY);
      at(third.s, DEC_1 + 9 * DAY + 5);
      assert.equal(turned(third.s, 'season.ended'), 1);
      assert.equal(turned(third.s, 'season.started'), 0);
      assert.equal(third.kotl().running(), false);
      // Staff switch it on out of season: begun; off: ended.
      third.s.scripts.setSetting('system:kotl-city', 'running', 'on');
      at(third.s, DEC_1 + 9 * DAY + 10);
      assert.equal(turned(third.s, 'season.started'), 1);
      third.s.scripts.setSetting('system:kotl-city', 'running', 'off');
      at(third.s, DEC_1 + 9 * DAY + 15);
      assert.equal(turned(third.s, 'season.ended'), 2);
      assert.equal(third.kotl().running(), false);
    } finally {
      Date.now = real;
    }
  });

  test("in the shard's time zone, a season begins at its midnight, and the listing's next season; without the scheduler, in UTC", async () => {
    try {
      Date.now = () => (DEC_1 + 3600) * 1000;
      const w = await world('tol', false);
      w.s.scripts.setSetting('system:schedule', 'timeZone', 'America/New_York');
      w.s.scripts.setSetting('system:kotl-city', 'running', 'in season');
      w.s.scripts.setSetting('system:kotl-city', 'seasonStarts', '12-05');
      w.s.scripts.setSetting('system:kotl-city', 'seasonDays', 3);
      // Two in the morning of the 5th in UTC is still the 4th in New York.
      at(w.s, DEC_1 + 4 * DAY + 2 * 3600);
      assert.equal(w.kotl().running(), false);
      at(w.s, DEC_1 + 4 * DAY + 5 * 3600 + 1);
      assert.equal(w.kotl().running(), true);
      const kotl = w
        .service<SeasonalEvents>('seasonal-events')
        .list()
        .find((one) => one.key === 'kotl-city')!;
      assert.equal(kotl.next?.start, new Date((DEC_1 + 4 * DAY + 5 * 3600) * 1000).toISOString());
      // With no schedule system (switched off), the event goes by its season in UTC, as before there was one.
      w.s.world.services.delete('schedule');
      at(w.s, DEC_1 + 4 * DAY + 2 * 3600);
      assert.equal(w.kotl().running(), true);
      at(w.s, DEC_1 + 4 * DAY - 1);
      assert.equal(w.kotl().running(), false);
    } finally {
      Date.now = real;
    }
  });
});

describe('Kotl City', () => {
  test("its numbers: the count, the chance, a chest artifact's budget, the city's bounds", () => {
    assert.equal(countGain(16000, 0, false), 8000);
    assert.equal(countGain(16000, 0, true), 32000);
    assert.equal(countGain(16000, 400, false), Math.trunc(8000 * 1.2));
    assert.ok(Math.abs(artifactChance(0) - 0.000863316841) < 1e-12);
    assert.ok(artifactChance(720000) > 1);
    assert.equal(chestBudget(0.9, 0), 100);
    assert.equal(chestBudget(0.01, 0.999), 1300);
    assert.ok(inKotlCity(TER_MUR, 545, 2303));
    assert.ok(!inKotlCity(TER_MUR, HAL.x, HAL.y));
    assert.ok(!inKotlCity(0, 545, 2303));
  });

  test('it stands from Time of Legends where Ter Mur is open, with Hal at its way in; not before', async () => {
    const before = await world('hs');
    assert.equal(before.s.world.services.get('kotl-city'), undefined);
    const w = await world();
    const status = w.kotl().status();
    assert.equal(status.placed, true);
    assert.equal(status.hal, true);
    assert.equal(status.chests.length, CHESTS.length);
    assert.ok(status.chests.every((one) => one.hidden && one.locked));
    assert.equal(status.circuit.thrown, 0);
    assert.ok(status.circuit.order.length >= 5 && status.circuit.order.length <= 10);
    assert.equal(status.tiles.safe.length, TILE_ROWS.length);
    assert.ok(status.tiles.safe.every((one) => one >= 0));
    assert.equal(status.stations.powered, 0);
    assert.deepEqual(
      status.statues.map((one) => one.standing),
      STATUE_POINTS.map((one) => one.count),
    );
    const hal = w.s.world.mobilesInRange(TER_MUR, HAL.x, HAL.y, 1).find((one) => one.npc)!;
    assert.ok(hal);
    assert.equal(w.s.scripts.being(hal).data['cantWalk'], true);
    // Placed once: asked again, nothing more.
    assert.equal(w.kotl().place(), 0);
    // Taken away and laid again.
    assert.ok(w.kotl().remove() > 0);
    assert.equal(w.kotl().status().placed, false);
    assert.equal(w.thingsAt(DOOR).length, 0);
    assert.ok(w.kotl().place() > 0);
  });

  test('its ways in take a player and their pets down from the road and back', async () => {
    const w = await world();
    const p = w.person(1, { x: 480, y: 1600, z: 40 });
    w.walk(p, { x: 492, y: 1613, z: 40 });
    assert.deepEqual([p.x, p.y, p.z], [542, 2478, 0]);
    // Arrived on the pad back up, the way is not taken until one steps onto it again.
    w.walk(p, { x: 541, y: 2478, z: 0 });
    w.walk(p, { x: 542, y: 2478, z: 0 });
    assert.deepEqual([p.x, p.y], [492, 1613]);
    // The far end leads back to the gate (its mended height).
    w.walk(p, { x: 644, y: 2308, z: 0 });
    assert.deepEqual([p.x, p.y, p.z], [543, 2479, 2]);
  });

  test("the circuit's switches: a wrong one shocks, the right ones in order unseal the Time Room for five minutes", async () => {
    const w = await world();
    const p = w.person(1, { x: PUZZLE.x + 3, y: PUZZLE.y + 1 });
    p.hits = p.hitsMax = 500;
    const switches = Array.from({ length: 10 }, (_, i) =>
      w.thingsAt({ x: PUZZLE.x + i, y: PUZZLE.y }).find((one) => one.kind === 'kotl switch')!,
    );
    assert.ok(switches.every(Boolean));
    const door = w.thingsAt(DOOR).find((one) => one.kind === 'kotl door')!;
    const order = w.kotl().status().circuit.order;
    const wrong = [...Array(10).keys()].find((i) => i !== order[0])!;
    // The door is sealed.
    w.s.world.relocate(p, { map: TER_MUR, x: DOOR.x - 1, y: DOOR.y, z: 0 });
    w.kotl().useDoor(door, w.being(p));
    assert.ok(w.s.clilocs(p).includes(1157017), 'sealed');
    w.s.world.relocate(p, { map: TER_MUR, x: PUZZLE.x + 3, y: PUZZLE.y + 1, z: 0 });
    w.s.world.relocate(p, { map: TER_MUR, x: PUZZLE.x + wrong, y: PUZZLE.y + 1, z: 0 });
    const hits = p.hits;
    w.kotl().useSwitch(switches[wrong]!, w.being(p));
    assert.ok(p.hits < hits, 'shocked');
    assert.ok(w.s.clilocs(p).includes(1157029));
    for (const index of order) {
      w.s.world.relocate(p, { map: TER_MUR, x: PUZZLE.x + index, y: PUZZLE.y + 1, z: 0 });
      w.kotl().useSwitch(switches[index]!, w.being(p));
    }
    assert.ok(w.s.clilocs(p).includes(1157028), 'thrown');
    assert.ok(w.s.clilocs(p).includes(1157019), 'unsealed');
    assert.equal(door.data['locked'], false);
    assert.ok(order.every((index) => switches[index]!.graphic === 0x9d0b));
    assert.ok(w.s.events.some((e) => e.type === 'kotl-city.unsealed'));
    // Five minutes on it is sealed again, its switches lit and a new circuit laid.
    w.s.clock.advance(5 * 60_000 + 61_000);
    assert.equal(door.data['locked'], true);
    assert.ok(switches.every((one) => one.graphic === 0x9cde));
    assert.equal(w.kotl().status().circuit.thrown, 0);
  });

  test('wrong after wrong, the circuit may fault and lay itself anew', async () => {
    const w = await world();
    const p = w.person(1, { x: PUZZLE.x, y: PUZZLE.y + 1 });
    p.hits = p.hitsMax = 5000;
    const order = (): number[] => w.kotl().status().circuit.order;
    const first = order();
    const wrongIndex = [...Array(10).keys()].find((i) => i !== first[0])!;
    const wrong = w.thingsAt({ x: PUZZLE.x + wrongIndex, y: PUZZLE.y })[0]!;
    w.s.world.relocate(p, { map: TER_MUR, x: wrong.spot!.x, y: wrong.spot!.y + 1, z: 0 });
    // With dice of nothing, the sixth wrong one faults it.
    withLuck(0, () => {
      for (let i = 0; i < 6; i++) {
        p.hits = p.hitsMax;
        w.kotl().useSwitch(wrong, w.being(p));
      }
    });
    assert.ok(w.s.clilocs(p).includes(1157031), 'circuit fault');
  });

  test('the Wheels of Time sink the rock barrier for two hours, once at a time', async () => {
    const w = await world();
    const p = w.person(1, { x: WHEELS.x + 1, y: WHEELS.y });
    const wheels = w.thingsAt(WHEELS).find((one) => one.kind === 'wheels of time')!;
    const [graphic, dx, dy, dz] = BARRIER_PIECES[0]!;
    const piece = (): Thing =>
      w.thingsAt({ x: 584 + dx, y: 2399 + dy }).find((one) => one.graphic === graphic)!;
    assert.equal(piece().spot!.z, dz);
    w.kotl().useWheels(wheels, w.being(p));
    assert.ok(w.s.clilocs(p).includes(1157020));
    assert.equal(piece().spot!.z, dz - 50);
    w.kotl().useWheels(wheels, w.being(p));
    assert.ok(w.s.clilocs(p).includes(1157021), 'already in motion');
    assert.equal(w.kotl().status().wheels.turning, true);
    w.s.clock.advance(2 * 3600_000 + 61_000);
    assert.equal(piece().spot!.z, dz);
    assert.equal(w.kotl().status().wheels.turning, false);
  });

  test('an energy tile shocks a player or their pet, but for one safe tile of each row', async () => {
    const w = await world();
    const p = w.person(1, { x: TILE_ROWS[0]!.x, y: TILE_ROWS[0]!.y - 1 });
    p.hits = p.hitsMax = 1000;
    const safe = w.kotl().status().tiles.safe[0]!;
    const unsafe = safe === 0 ? 1 : 0;
    const before = p.hits;
    w.walk(p, { x: TILE_ROWS[0]!.x, y: TILE_ROWS[0]!.y + safe });
    assert.equal(p.hits, before, 'the safe tile');
    w.walk(p, { x: TILE_ROWS[0]!.x, y: TILE_ROWS[0]!.y + unsafe });
    assert.ok(p.hits <= before - 50, 'shocked');
    // A wild creature crossing is not.
    const wild = w.make('kotl automaton', { x: TILE_ROWS[1]!.x, y: TILE_ROWS[1]!.y - 1 });
    const wildHits = wild.hits;
    const mob = w.s.world.mobiles.get(wild.serial)!;
    const notSafe = w.kotl().status().tiles.safe[1] === 0 ? 1 : 0;
    w.walk(mob, { x: TILE_ROWS[1]!.x, y: TILE_ROWS[1]!.y + notSafe });
    assert.equal(wild.hits, wildHits);
  });

  test('eight power cores begin the battle simulation; its levels, its end and its spent cores', async () => {
    const w = await world();
    const p = w.person(1, { x: 545, y: 2300 });
    const docks = w.s.scripts.engine
      .thingsNear(w.being(p), 1)
      .filter((one) => one.kind === 'power core dock');
    assert.equal(docks.length, 0);
    const docksOf = (index: number): Thing[] =>
      w
        .thingsAt({ x: STATIONS[index]!.x + 1, y: STATIONS[index]!.y + 1 })
        .filter((one) => one.kind === 'power core dock');
    // Only power cores.
    const gem = w.being(p).give('ruby', 1)!;
    assert.equal(w.kotl().dock(docksOf(0)[0]!, gem, w.being(p)), false);
    assert.ok(w.s.clilocs(p).includes(1157024));
    for (let i = 0; i < STATIONS.length; i++) {
      const core = w.being(p).give('stasis chamber power core', 1)!;
      assert.ok(core, 'a core');
      assert.equal(w.kotl().dock(docksOf(i)[0]!, core, w.being(p)), true);
      if (i === 0) {
        const second = w.being(p).give('stasis chamber power core', 1)!;
        assert.equal(w.kotl().dock(docksOf(0)[0]!, second, w.being(p)), false);
        assert.ok(w.s.clilocs(p).includes(1157025), 'already active');
        second.remove();
      }
    }
    assert.ok(w.s.clilocs(p).includes(1157026), 'the simulation is told');
    const sim = () => w.kotl().status().simulation;
    assert.equal(sim().active, true);
    w.s.clock.advance(30_000);
    assert.equal(sim().out, SIMULATION.spawnAt(0));
    const warriors = (): Creature[] =>
      w.s.scripts.engine
        .creatures()
        .filter((one) => /spectral(kotl|myrmidex)warrior/.test(one.kind) && !one.dead);
    assert.equal(warriors().length, SIMULATION.spawnAt(0));
    // Twenty fall: the second level, two more at once.
    for (let i = 0; i < SIMULATION.killsAt(0); i++) {
      // Each one slain, another comes two to twenty-five seconds later.
      if (warriors().length === 0) w.s.clock.advance(26_000);
      warriors()[0]!.slay(w.being(p));
      w.s.clock.advance(100);
    }
    assert.equal(sim().level, 1);
    w.s.clock.advance(30_000);
    assert.equal(sim().out, SIMULATION.spawnAt(1));
    // Ended by staff: the warriors go and the cores are spent.
    assert.equal(w.kotl().staff('end'), 'The battle simulation has ended.');
    assert.equal(warriors().length, 0);
    assert.equal(w.kotl().status().stations.powered, 0);
    assert.equal(docksOf(0)[0]!.contents().length, 0);
    assert.ok(
      w.s.events.some((e) => e.type === 'kotl-city.simulation' && e.data['begun'] === false),
    );
  });

  test("a simulation's warrior counts four times its fame toward an artifact", async () => {
    const w = await world();
    // Far from the warriors, who would go for one near them.
    const p = w.person(1, { x: 300, y: 1700 });
    w.kotl().staff('simulate');
    w.s.clock.advance(30_000);
    const warrior = w.s.scripts.engine
      .creatures()
      .find((one) => /spectral(kotl|myrmidex)warrior/.test(one.kind) && !one.dead)!;
    assert.ok(warrior);
    withLuck(0.99, () => warrior.slay(w.being(p)));
    assert.equal(w.kotl().describe(w.being(p).saved).count, 32000);
    assert.equal(w.kotl().status().simulation.kills, 1);
  });

  test("a simulation's warriors fight each other, and on the city's floor are of the thickset build", async () => {
    const w = await world();
    w.kotl().staff('simulate');
    w.s.clock.advance(30_000);
    const all = w.s.scripts.engine.creatures().filter((one) => /spectral/.test(one.kind));
    assert.ok(all.length > 0);
    // On bare ground (this test map has no statics): 330 to 360.
    assert.ok(all.every((one) => one.hitsMax >= 330 && one.hitsMax <= 360));
    // An hour on it ends of itself.
    w.s.clock.advance(61 * 60_000);
    assert.equal(w.kotl().status().simulation.active, false);
    // Where the map has its own statics (the city's built floor), they come of the thickset build.
    const map = w.s.world.maps.get(TER_MUR)!;
    w.s.world.maps.set(TER_MUR, {
      ...map,
      tiles: { staticsAt: () => [{ id: 0x0519, z: 0, hue: 0 }] } as unknown as typeof map.tiles,
    });
    w.kotl().staff('simulate');
    w.s.clock.advance(30_000);
    const floor = w.s.scripts.engine
      .creatures()
      .filter((one) => /spectral/.test(one.kind) && !one.dead);
    assert.ok(floor.length > 0);
    assert.ok(floor.every((one) => one.hitsMax >= 1200 && one.hitsMax <= 1400));
    assert.ok(floor.every((one) => one.resists.physical <= 10 && one.resists.poison <= 10));
    w.kotl().staff('end');
    w.s.world.maps.set(TER_MUR, map);
    // Away from it, a Kotl warrior and a myrmidex warrior go for each other, with someone near enough for them to think.
    w.person(1, { x: 300, y: 1714 });
    const kotl = w.make('spectral kotl warrior', { x: 300, y: 1700 });
    const myrmidex = w.make('spectral myrmidex warrior', { x: 302, y: 1700 });
    w.s.clock.advance(3000);
    assert.ok(kotl.fighting?.is(myrmidex) || myrmidex.fighting?.is(kotl), 'they fight');
  });

  test('a creature slain in the city gives Artifacts of the Kotl while the event runs, and only then', async () => {
    const w = await world();
    const p = w.person(1, { x: 545, y: 2303 });
    const beast = w.make('kotl automaton', { x: 546, y: 2303 });
    withLuck(0, () => beast.slay(w.being(p)));
    w.s.clock.advance(100);
    const found = w.pack(p).find((one) => w.kotl().isArtifact(one));
    assert.ok(found, 'an artifact');
    assert.equal(found.hue, 2591);
    assert.equal((found.data['nameLine'] as { cliloc: number }).cliloc, 1156900);
    assert.ok(w.s.clilocs(p).includes(1062317));
    assert.equal(w.kotl().describe(w.being(p).saved).count, 0);
    // A roll that misses only counts.
    const second = w.make('kotl automaton', { x: 546, y: 2303 });
    withLuck(0.99, () => second.slay(w.being(p)));
    assert.equal(w.kotl().describe(w.being(p).saved).count, 7000);
    // Off, nothing.
    w.s.scripts.setSetting('system:kotl-city', 'running', 'off');
    const third = w.make('kotl automaton', { x: 546, y: 2303 });
    const before = w.pack(p).filter((one) => w.kotl().isArtifact(one)).length;
    withLuck(0, () => third.slay(w.being(p)));
    assert.equal(w.pack(p).filter((one) => w.kotl().isArtifact(one)).length, before);
    // Outside the city, nothing either.
    w.s.scripts.setSetting('system:kotl-city', 'running', 'on');
    const outside = w.make('kotl automaton', { x: 300, y: 1700 });
    withLuck(0, () => outside.slay(w.being(p)));
    assert.equal(w.pack(p).filter((one) => w.kotl().isArtifact(one)).length, before);
  });

  test('Hal takes the artifacts for points while the event runs, and gives his rewards for them whenever', async () => {
    const w = await world();
    const p = w.person(1, { x: HAL.x + 1, y: HAL.y, z: HAL.z });
    const halMobile = w.s.world.mobilesInRange(TER_MUR, HAL.x, HAL.y, 1).find((one) => one.npc)!;
    const hal = w.being(halMobile);
    const menu = w.kotl().menu(w.being(p), hal);
    assert.deepEqual(
      menu.map((one) => one.cliloc),
      [1155592, 1155593],
    );
    assert.equal(menu[0]!.enabled, false);
    assert.deepEqual(w.kotl().beingTooltip(hal), [{ cliloc: 1157038 }]);
    for (let i = 0; i < 2; i++) w.kotl().giveArtifact(w.being(p), 300);
    w.kotl().turnIn(hal, w.being(p));
    const first = w.pack(p).find((one) => w.kotl().isArtifact(one))!;
    const [serial, open] = [...p.gumps.entries()].at(-1)!;
    // The rows window's buttons: its first is the first artifact's.
    w.s.answer(p, serial, open.typeId, 1);
    assert.equal(first.exists, false);
    assert.equal(w.kotl().describe(w.being(p).saved).points, 1);
    assert.ok(w.s.clilocs(p).includes(1156902));
    assert.ok(w.s.events.some((e) => e.type === 'kotl-city.turned-in'));
    // Off, nothing is taken.
    w.s.scripts.setSetting('system:kotl-city', 'running', 'off');
    w.kotl().turnIn(hal, w.being(p));
    assert.ok(w.s.clilocs(p).includes(1156903));
    assert.equal(w.kotl().describe(w.being(p).saved).points, 1);
    // The rewards, whatever the event: too few points, then enough.
    assert.equal(w.kotl().claim(w.being(p), 'boots of escaping'), undefined);
    assert.ok(w.s.clilocs(p).includes(1073122));
    assert.equal(w.kotl().staff('points', { serial: p.serial, points: 500 }), 'P1 has 500 points.');
    for (const reward of REWARDS) {
      const made = w.kotl().claim(w.being(p), reward.key);
      assert.ok(made, reward.key);
      assert.equal(made.kind, reward.kind, reward.key);
    }
    assert.equal(
      w.kotl().describe(w.being(p).saved).points,
      500 - REWARDS.reduce((sum, one) => sum + one.cost, 0),
    );
    const scrolls = w.pack(p).filter((one) => one.kind === 'recipe scroll');
    assert.deepEqual(scrolls.map((one) => one.data['recipe']).sort(), [170, 457, 458]);
    const banners = w.pack(p).filter((one) => one.kind === 'tribal banner');
    assert.equal(banners.length, 6);
    assert.ok(
      banners.some((one) => one.graphic === 0x9d5d),
      'the Urali banner, facing north',
    );
    const urali = banners.find((one) => one.graphic === 0x9d5d)!;
    w.kotl().turnBanner(urali, w.being(p));
    assert.equal(urali.graphic, 0x9d5e);
    assert.ok(w.s.events.some((e) => e.type === 'kotl-city.reward'));
  });

  test("Katalkotl's Ring takes a third skill of six, and the title deeds their titles", async () => {
    const w = await world();
    const p = w.person(1, { x: 300, y: 1700 });
    const ring = w.being(p).give('katalkotls ring', 1)!;
    assert.deepEqual(ring.data['skillBonuses'], { 'Resisting Spells': 10, Meditation: 10 });
    assert.equal(ring.hue, 2591);
    const settle = (): Promise<void> => new Promise((done) => setImmediate(done));
    w.kotl().useRing(ring, w.being(p));
    await settle();
    w.press(p, 2); // Magery
    await settle();
    w.press(p, 1); // Yes
    await settle();
    assert.deepEqual(ring.data['skillBonuses'], {
      'Resisting Spells': 10,
      Meditation: 10,
      Magery: 20,
    });
    const deed = w.being(p).give('kotl reward title deed', 1)!;
    deed.set('title', 1156987);
    w.kotl().useTitleDeed(deed, w.being(p));
    assert.equal(deed.exists, false);
    assert.ok(w.s.clilocs(p).includes(1155605));
  });

  test('a regal chest: found by Detecting Hidden, picked, and laid again ten to fifteen minutes on', async () => {
    const w = await world();
    const at = CHESTS[0]!.at;
    const p = w.person(1, { x: at.x + 1, y: at.y }, { [skill('Detecting Hidden')]: 100 });
    const chest = w.thingsAt(at).find((one) => one.kind === 'kotl regal chest')!;
    assert.ok(chest.hidden);
    const contents = chest.contents();
    assert.ok(
      contents.some((one) => one.graphic === 0x0eed),
      'gold',
    );
    assert.ok(contents.filter((one) => one.graphic !== 0x0eed).length >= 6, 'gems');
    withLuck(0, () => w.kotl().reveal(w.being(p), at, 1));
    assert.equal(chest.hidden, false);
    // Unlocked, it is laid again later.
    const locks = w.service<{ unlock(chest: Thing): void; isLocked(chest: Thing): boolean }>(
      'locks',
    );
    locks.unlock(chest);
    assert.ok(w.kotl().status().chests[0]!.refillAt);
    for (const one of chest.contents()) one.remove();
    w.s.clock.advance(16 * 60_000);
    assert.ok(chest.hidden);
    assert.ok(locks.isLocked(chest));
    assert.ok(chest.contents().length > 0);
  });

  test("a chest's chances: a power core, a head, a journal and (while the event runs) an artifact", async () => {
    const w = await world();
    const chest = w.thingsAt(CHESTS[1]!.at).find((one) => one.kind === 'kotl regal chest')!;
    w.service<{ unlock(chest: Thing): void }>('locks').unlock(chest);
    w.s.clock.advance(16 * 60_000);
    // Refilled with dice that always hit.
    w.kotl().staff('reset');
    withLuck(0, () => w.kotl().staff('reset'));
    const kinds = chest.contents().map((one) => one.kind);
    assert.ok(kinds.includes('stasis chamber power core'));
    assert.ok(kinds.includes('inoperative automaton head'));
    assert.ok(
      kinds.some(
        (kind) => kind?.startsWith('journal of dr spector') || kind?.startsWith('history'),
      ),
    );
    assert.ok(chest.contents().some((one) => w.kotl().isArtifact(one)));
  });

  test('an automaton statue wakes as a player comes near; slain, its statue goes, and stands again later', async () => {
    const w = await world();
    const point = STATUE_POINTS[0]!;
    const statues = (): Thing[] =>
      w.s.scripts.engine
        .thingsNear(w.being(p), 24)
        .filter((one) => one.kind === 'automaton statue');
    const p = w.person(1, { x: point.at.x - 12, y: point.at.y });
    const before = statues().length;
    assert.ok(before >= point.count);
    withLuck(0, () => w.walk(p, { x: point.at.x, y: point.at.y }));
    const awake = w.s.scripts.engine
      .creatures()
      .filter((one) => one.kind === 'kotlautomaton' && !one.dead);
    assert.ok(awake.length > 0, 'awake');
    assert.ok(statues().some((one) => one.hidden));
    for (const one of awake) one.slay(w.being(p));
    w.s.clock.advance(100);
    assert.ok(w.kotl().status().statues[0]!.standing < point.count);
    w.s.clock.advance(3 * 60_000);
    assert.equal(w.kotl().status().statues[0]!.standing, point.count);
  });

  test("after a restart a statue's awake automaton is there still, its statue hidden until it is gone; no other creature takes its serial", async () => {
    const w = await world();
    const point = STATUE_POINTS[0]!;
    const p = w.person(1, { x: point.at.x - 12, y: point.at.y });
    withLuck(0, () => w.walk(p, { x: point.at.x, y: point.at.y }));
    const awake = w.s.scripts.engine
      .creatures()
      .filter((one) => one.kind === 'kotlautomaton' && !one.dead);
    assert.ok(awake.length > 0, 'awake');
    const standing = w.kotl().status().statues[0]!.standing;
    assert.ok(standing < point.count);
    const serials = new Set(awake.map((one) => one.serial));

    const after = await world('tol', true, w.s.restart());
    // Other creatures never take the serials the automatons have.
    const others: Creature[] = [];
    for (let i = 0; i < 50; i++)
      others.push(
        after.s.scripts.engine.makeCreature('nightmare', { map: 0, x: 30, y: 30, z: 0 }, 0)!,
      );
    assert.ok(others.every((one) => !serials.has(one.serial)));
    after.s.clock.advance(4 * 60_000);
    const back = after.s.scripts.engine
      .creatures()
      .filter((one) => serials.has(one.serial) && one.kind === 'kotlautomaton' && !one.dead);
    assert.equal(back.length, serials.size, 'each automaton is back, under its own serial');
    assert.equal(
      after.kotl().status().statues[0]!.standing,
      standing,
      'and its statue is not raised again while it is about',
    );
    assert.ok(
      others.every((one) => !one.gone),
      'the strangers are left be',
    );
    // Taken away, its statue goes, and another stands a minute or two later.
    for (const one of back) after.s.scripts.engine.remove(one);
    after.s.clock.advance(4 * 60_000);
    assert.equal(after.kotl().status().statues[0]!.standing, point.count, 'every statue stands');
  });

  test('a wild automaton slain in the city may leave an inoperative head on its body', async () => {
    const w = await world('tol', false);
    const p = w.person(1, { x: 545, y: 2303 });
    const beast = w.make('kotl automaton', { x: 546, y: 2303 });
    withLuck(0, () => beast.slay(w.being(p)));
    w.s.clock.advance(100);
    const body = [...w.s.world.items.at(TER_MUR, 546, 2303)].find((one) => one.itemId === 0x2006)!;
    assert.ok(body);
    assert.ok(
      w.s.world.items
        .childrenOf(body.serial)
        .some((one) => w.s.scripts.thing(one).kind === 'inoperative automaton head'),
    );
  });
});

describe('the Kotl automaton', () => {
  test('of each metal, its colour and twice its armour bonus; its blows of its kinds', () => {
    const valorite = materialNamed('valorite')!;
    assert.equal(automatonKindOf('valorite'), 'valorite kotl automaton');
    assert.equal(automatonKindOf(undefined), 'kotl automaton');
    assert.equal(automatonKindOf('oak'), 'kotl automaton');
    assert.deepEqual(automatonResists(valorite).physical, [55, 60]);
    assert.deepEqual(automatonResists(valorite).fire, [45, 50]);
    assert.deepEqual(automatonDamage(valorite), {
      physical: 40,
      fire: 10,
      cold: 20,
      poison: 10,
      energy: 20,
    });
    assert.ok(isAutomaton('valoritekotlautomaton') && isAutomaton('blackrockautomaton'));
    assert.ok(!isAutomaton('golem'));
  });

  test('recipe 458: a grandmaster tinker makes the head of 300 ingots, an actuator, a power core and an inoperative head', async () => {
    const w = await world();
    const tinker = w.person(1, { x: 300, y: 1700 }, { [skill('Tinkering')]: 120 });
    const crafting = w.service<{
      recipes(trade: string): readonly { label: string; recipe?: number }[];
      make(by: Being, tool: Thing, trade: string, recipe: unknown): void;
    }>('crafting');
    const recipe = crafting.recipes('Tinkering').find((one) => one.recipe === 458)!;
    assert.equal(recipe.label, 'kotl automaton head');
    w.service<{ set(who: Being, recipe: number, learned: boolean): number }>('recipes').set(
      w.being(tinker),
      458,
      true,
    );
    const tools = w.s.scripts.thing(w.s.give(tinker, TINKER_TOOLS));
    w.being(tinker).give('valorite ingots', 300);
    w.being(tinker).give('automaton actuator', 1);
    w.being(tinker).give('stasis chamber power core', 1);
    // Another head of the look will not do: the blackrock one.
    w.being(tinker).give('blackrock automaton head', 1);
    w.s.scripts.thing(w.s.give(tinker, 0x9db1)); // a plain head of the look
    withLuck(0, () => {
      w.being(tinker).data['craft metal'] = 'valorite';
      crafting.make(w.being(tinker), tools, 'Tinkering', recipe);
      w.s.clock.advance(3000);
    });
    assert.equal(
      w.pack(tinker).filter((one) => one.kind === 'kotl automaton head').length,
      0,
      'no inoperative head',
    );
    w.being(tinker).give('inoperative automaton head', 1);
    withLuck(0, () => {
      crafting.make(w.being(tinker), tools, 'Tinkering', recipe);
      w.s.clock.advance(3000);
    });
    const head = w.pack(tinker).find((one) => one.kind === 'kotl automaton head');
    assert.ok(head, 'made');
    assert.equal(head.data['material'], 'valorite');
    assert.equal(head.hue, materialNamed('valorite')!.hue);
    assert.deepEqual(w.service<KotlAutomatons>('kotl-automatons').nameOf(head), {
      cliloc: 1157022,
      args: '#1053101',
    });
    assert.equal(
      w.pack(tinker).filter((one) => one.kind === 'inoperative automaton head').length,
      0,
    );
    assert.equal(w.pack(tinker).filter((one) => one.kind === 'blackrock automaton head').length, 1);
  });

  test('a head becomes an automaton of its metal for a grandmaster tinker; it obeys only one; it cannot be given away', async () => {
    const w = await world();
    const novice = w.person(2, { x: 300, y: 1700 }, { [skill('Tinkering')]: 80 });
    const tinker = w.person(1, { x: 300, y: 1701 }, { [skill('Tinkering')]: 100 });
    const automatons = w.service<KotlAutomatons>('kotl-automatons');
    const head = w.being(tinker).give('kotl automaton head', 1)!;
    head.set('material', 'valorite');
    const noviceHead = w.being(novice).give('kotl automaton head', 1)!;
    automatons.activate(noviceHead, w.being(novice));
    assert.ok(w.s.clilocs(novice).includes(1157006));
    automatons.activate(head, w.being(tinker));
    automatons.activate(head, w.being(tinker));
    assert.ok(w.s.clilocs(tinker).includes(1157007));
    w.s.clock.advance(3100);
    assert.equal(head.exists, false);
    const pets = w.s.pets().petsOf(w.being(tinker));
    assert.equal(pets.length, 1);
    const pet = pets[0]!;
    assert.equal(pet.kind, 'valoritekotlautomaton');
    assert.equal(pet.hue, materialNamed('valorite')!.hue);
    assert.equal(w.s.pets().handsFull(w.being(tinker)), 4);
    assert.ok(pet.resists.physical >= 55 && pet.resists.physical <= 60);
    assert.ok(w.s.events.some((e) => e.type === 'kotl-automatons.activated'));
    // Its master, under grandmaster, is not obeyed.
    assert.equal(automatons.obeys(pet, w.being(tinker)), true);
    tinker.skills[skill('Tinkering')] = 990;
    assert.equal(automatons.obeys(pet, w.being(tinker)), false);
    assert.ok(w.s.clilocs(tinker).includes(1157043));
  });

  test('fallen, it leaves its broken head, keeps its hands, and is mended with 75 of its metal by its owner', async () => {
    const w = await world();
    const tinker = w.person(1, { x: 300, y: 1700 }, { [skill('Tinkering')]: 100 });
    const other = w.person(2, { x: 300, y: 1701 }, { [skill('Tinkering')]: 100 });
    const automatons = w.service<KotlAutomatons>('kotl-automatons');
    const head = w.being(tinker).give('kotl automaton head', 1)!;
    automatons.activate(head, w.being(tinker));
    w.s.clock.advance(3100);
    const pet = w.s.pets().petsOf(w.being(tinker))[0]! as Creature;
    assert.equal(pet.kind, 'kotlautomaton');
    pet.slay();
    w.s.clock.advance(100);
    assert.equal(w.s.pets().petsOf(w.being(tinker)).length, 0, 'out of the world');
    assert.equal(w.s.pets().handsFull(w.being(tinker)), 4, 'still four hands');
    const broken = w.pack(tinker).find((one) => one.kind === 'broken automaton head')!;
    assert.ok(broken, 'its head');
    assert.ok(w.s.clilocs(tinker).includes(1157048));
    assert.deepEqual(automatons.nameOf(broken), {
      cliloc: 1157046,
      args: 'kotl automaton\t#1053109',
    });
    assert.equal(automatons.status().broken.length, 1);
    // Another may not mend it; too few ingots will not.
    automatons.repair(w.being(other), broken);
    assert.ok(w.s.clilocs(other).includes(1042001) || w.s.clilocs(other).includes(1157051));
    w.s.give(tinker, 0x1bf2, 50); // iron ingots
    automatons.repair(w.being(tinker), broken);
    assert.ok(w.s.clilocs(tinker).includes(1157050));
    assert.equal(broken.exists, true);
    // Coloured ingots are not its metal.
    w.being(tinker).give('valorite ingots', 100);
    automatons.repair(w.being(tinker), broken);
    assert.equal(broken.exists, true);
    w.s.give(tinker, 0x1bf2, REPAIR_AMOUNT - 50);
    // Through the tinker's tools' Repair.
    const tools = w.s.scripts.thing(w.s.give(tinker, TINKER_TOOLS));
    w.service<{ repair(by: Being, tool: Thing, thing: Thing): void }>('crafting').repair(
      w.being(tinker),
      tools,
      broken,
    );
    assert.equal(broken.exists, false);
    const back = w.s.pets().petsOf(w.being(tinker));
    assert.equal(back.length, 1);
    assert.equal(back[0]!.hits, back[0]!.hitsMax);
    assert.equal(w.s.pets().handsFull(w.being(tinker)), 4);
    assert.equal(
      w
        .pack(tinker)
        .filter((one) => one.graphic === 0x1bf2 && one.kind !== 'valorite ingots')
        .reduce((n, one) => n + one.amount, 0),
      0,
    );
    assert.ok(w.s.events.some((e) => e.type === 'kotl-automatons.repaired'));
  });

  test("a trade's tools toggle to repair mode, which only mends", async () => {
    const w = await world();
    const tinker = w.person(1, { x: 300, y: 1700 }, { [skill('Tinkering')]: 100 });
    const crafting = w.service<{
      thingMenu(viewer: Being, thing: Thing): { cliloc: number; run(): void }[];
      open(by: Being, tool: Thing): void;
    }>('crafting');
    const tools = w.s.scripts.thing(w.s.give(tinker, TINKER_TOOLS));
    const entry = crafting.thingMenu(w.being(tinker), tools)[0]!;
    assert.equal(entry.cliloc, 1157040);
    entry.run();
    assert.ok(w.s.clilocs(tinker).includes(1157041));
    crafting.open(w.being(tinker), tools);
    assert.ok(tinker.targetRequest, 'asked what to mend');
    assert.ok(w.s.clilocs(tinker).includes(1044276));
    entry.run();
    assert.ok(w.s.clilocs(tinker).includes(1157042));
    // Before Time of Legends there is no such entry.
    const hs = await world('hs');
    const old = hs.person(1, { x: 300, y: 1700 });
    const oldTools = hs.s.scripts.thing(hs.s.give(old, TINKER_TOOLS));
    assert.deepEqual(
      hs
        .service<{ thingMenu(viewer: Being, thing: Thing): unknown[] }>('crafting')
        .thingMenu(hs.being(old), oldTools),
      [],
    );
  });

  test("recipe 170 teaches the gargoyles' Kotl black rod too", async () => {
    const w = await world();
    const crafting = w.service<{
      recipes(trade: string): readonly { label: string; recipe?: number; graphic: number }[];
    }>('crafting');
    const rods = crafting.recipes('Carpentry').filter((one) => one.recipe === 170);
    assert.deepEqual(rods.map((one) => one.label).sort(), [
      'gargish kotl black rod',
      'kotl black rod',
    ]);
    assert.equal(rods.find((one) => one.label.startsWith('gargish'))!.graphic, 0x48b8);
    const p = w.person(1, { x: 300, y: 1700 });
    const rod = w.being(p).give('gargish kotl black rod', 1)!;
    assert.equal(rod.data['cliloc'], 1156994);
  });
});
