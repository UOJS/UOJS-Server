import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Creature, Thing } from '../src/scripting/index.ts';
import type { MapDefinition } from '../src/world/definitions.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { Mobile } from '../src/world/mobile.ts';
import {
  ARMIES,
  CASTLE_DOOR,
  CASTLE_DOORS,
  CHAOS_SHRINES,
  CHEST_FRAGMENT_CHANCE,
  LUTES,
  NOTES,
  SANDALWOOD_BOX,
  SECRET_DOOR,
  SHRINES,
  SPECIALTIES,
  WELL_ARRIVAL,
  WELL_EXIT_TO,
  shrineOf,
} from '../scripts/game/features/jolly-roger/_data.ts';
import type { JollyRoger } from '../scripts/game/features/jolly-roger/index.ts';
import type { SeasonalEvents } from '../scripts/game/features/seasonal-events/index.ts';
import { bestiary } from './support/game.ts';
import { scene, withLuck } from './support/scene.ts';
import { recordWindows } from './support/window-goldens.ts';

recordWindows('ej-jolly-roger');

/**
 * Endless Journey's part 13: Jolly Roger (Publishes 107 and 108). The event
 * and what it raises; mysterious fragments in the chests and laid at the
 * shrines; the shrine battles, their masters and henchmen, the armies
 * bested and the Fellowship artifacts; the virtue title and its renouncing;
 * the tabard and its conversion, the cloak; and the adventure, the book,
 * the spirits, Sherry's lutes, the castle and the Well of Souls.
 */

const MAPS: readonly MapDefinition[] = [
  { id: 0, name: 'Felucca', fileIndex: 0, width: 7168, height: 4096 },
  { id: 1, name: 'Trammel', fileIndex: 1, width: 7168, height: 4096 },
  { id: 2, name: 'Ilshenar', fileIndex: 2, width: 2304, height: 1600 },
];
const HENCHMEN = new Set(ARMIES.flatMap((one) => one.henchmen));
const BEASTS = (await bestiary()).filter((kind) => HENCHMEN.has(kind.key));
const WORLD_START = Date.UTC(1997, 8, 1);
/** A moment the game's clock reads an hour at a spot (items/clocks.ts: five seconds a game minute). */
const atHour = (map: number, x: number, hour: number): number => {
  const offset = map * 320 + Math.floor(x / 16);
  const minutes = (((hour * 60 - offset) % 1440) + 1440) % 1440;
  return WORLD_START + (minutes + 1440 * 10_000) * 5000 + 1000;
};

async function world(era: EraKey = 'ej', running = true) {
  const s = scene(MAPS);
  for (const kind of BEASTS) s.scripts.builtin(kind);
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(
    s.scripts.errors.filter((one) => /jolly/i.test(String(one.where))),
    [],
  );
  if (!running && era === 'ej') s.scripts.setSetting('system:jolly-roger', 'running', 'off');
  s.clock.advance(1100);
  const engine = s.scripts.engine;
  const being = (m: Mobile): Being => s.scripts.being(m);
  const service = <T>(name: string): T => s.world.services.get(name) as unknown as T;
  const jr = (): JollyRoger => service<JollyRoger>('jolly-roger');
  const person = (serial: number, map: number, x: number, y: number, z = 0): Mobile => {
    const m = s.person(serial, `P${serial}`, 10, 10);
    s.world.relocate(m, { map, x, y, z });
    return m;
  };
  const kinds = (kind: string): Creature[] =>
    engine.creatures().filter((one) => one.kind === kind && !one.dead);
  const things = (kind: string, map?: number): Thing[] =>
    [...s.world.items.all()]
      .map((one) => s.scripts.thing(one))
      .filter((one) => one.kind === kind && one.exists && (map === undefined || one.map === map));
  const press = (m: Mobile, button: number): void => {
    const [serial, open] = [...m.gumps.entries()].at(-1) ?? [];
    assert.ok(serial !== undefined && open, 'no window is open');
    s.answer(m, serial, open.typeId, button);
  };
  const told = (m: Mobile): number[] => s.clilocs(m);
  /** Wears a Fellowship medallion. */
  const medallion = (m: Mobile, hue = 0): Thing => {
    const made = being(m).pack!.add(0xa429)!;
    if (hue) made.setHue(hue);
    being(m).putOn(made, 10);
    return made;
  };
  return { s, engine, being, service, jr, person, kinds, things, press, told, medallion };
}

type World = Awaited<ReturnType<typeof world>>;

/** A fragment of a shrine laid on its floor by someone, as the drop would. */
function lay(w: World, m: Mobile, key: string, hue = shrineOf(key)!.hue): Thing {
  const shrine = shrineOf(key)!;
  const fragment = w.being(m).pack!.add('mysterious fragment', 1, { apart: true })!;
  fragment.setHue(hue);
  fragment.place({ map: m.map, x: shrine.floor[0] + 1, y: shrine.floor[1] + 1, z: 0 });
  // Put down on the ground: the fragment's own script is told.
  w.s.world.itemDropped?.(m, w.s.world.items.get(fragment.serial)!);
  return fragment;
}

describe('Jolly Roger: the event and what it raises', () => {
  test('of Endless Journey, Publish 107; on by default, listed among the seasonal events', async () => {
    const w = await world();
    const event = w
      .service<SeasonalEvents>('seasonal-events')
      .list()
      .find((one) => one.key === 'jolly-roger')!;
    assert.ok(event);
    assert.equal(event.publish, 'Publish 107');
    assert.equal(event.mode, 'on');
    assert.equal(event.running, true);
    assert.equal(event.season, null);
    const before = await world('tol');
    assert.equal(before.service<JollyRoger | undefined>('jolly-roger'), undefined);
  });

  test('the eight shrines with their colours and titles, the ten armies with their words', () => {
    assert.equal(SHRINES.length, 8);
    assert.equal(new Set(SHRINES.map((one) => one.hue)).size, 8);
    assert.deepEqual(
      SHRINES.map((one) => one.title).sort(),
      [1159320, 1159321, 1159322, 1159323, 1159324, 1159325, 1159326, 1159327],
    );
    assert.deepEqual(
      ARMIES.map((one) => one.cliloc),
      Array.from({ length: 10 }, (_, i) => 1154196 + i),
    );
    assert.equal(CHEST_FRAGMENT_CHANCE, 0.1);
  });

  test('the wreck, Iver’s Rounding and Castle British on each facet; the castle and the Well in Ilshenar; off, all gone', async () => {
    const w = await world();
    const status = w.jr().status();
    assert.equal(status.placed, true);
    for (const map of [0, 1]) {
      assert.equal(w.things('shipwreck book', map).length, 1);
      assert.equal(w.things('admiral jacks corpse', map).length, 1);
      assert.equal(w.things('ivers rounding whirlpool', map).length, 1);
      assert.equal(w.things('sherry lute', map).length, LUTES.length);
      assert.equal(w.things('sherry strongbox', map).length, 1);
    }
    assert.equal(w.things('castle trap door', 2).length, 2);
    assert.equal(w.things('well of souls ankh', 2).length, 2);
    assert.equal(w.things('sandalwood box', 2).length, 1);
    for (const kind of ['shamino', 'sherrythemouse'])
      assert.deepEqual(
        w
          .kinds(kind)
          .map((one) => one.map)
          .sort(),
        [0, 1],
        `${kind} on each facet`,
      );
    assert.equal(w.kinds('hawkwindtimelord').length, 1);
    assert.equal(w.kinds('hawkwindspeaker').length, 1);
    for (const one of [...w.kinds('shamino'), ...w.kinds('hawkwindtimelord')])
      assert.equal(one.data['cantWalk'], true, 'never a step');
    const doors = CASTLE_DOORS.filter(([graphic, x, y]) =>
      [...w.s.world.items.all()]
        .map((one) => w.s.scripts.thing(one))
        .some(
          (one) =>
            one.graphic === graphic && one.map === 2 && one.spot?.x === x && one.spot.y === y,
        ),
    );
    assert.equal(doors.length, CASTLE_DOORS.length);
    assert.ok(status.castleDressed === 'day' || status.castleDressed === 'night');
    w.s.scripts.setSetting('system:jolly-roger', 'running', 'off');
    w.s.clock.advance(61_000);
    assert.equal(w.jr().status().placed, false);
    assert.equal(w.things('shipwreck book').length, 0);
    assert.equal(w.kinds('shamino').length, 0);
  });
});

describe('Jolly Roger: the fragments', () => {
  test('a treasure map’s chest, as Forgotten Treasures fills it, asks for one', async () => {
    const w = await world();
    const p = w.person(1, 0, 1000, 1000);
    const chest = w.being(p).pack!.add(0xe43, 1, { apart: true })!;
    const forgotten = w.service<{
      fill(
        chest: Thing,
        how: { level: number; package: string; quality: string; facet: number; eodon: boolean },
        finder: Being,
      ): void;
    }>('forgotten-treasures');
    withLuck(0.05, () =>
      forgotten.fill(
        chest,
        { level: 1, package: 'warrior', quality: 'standard', facet: 0, eodon: false },
        w.being(p),
      ),
    );
    assert.ok(chest.contents().some((one) => one.kind === 'mysterious fragment'));
  });

  test('a tenth of the chests hold one, of a shrine’s colour; and none while it does not run', async () => {
    const w = await world();
    const p = w.person(1, 0, 1000, 1000);
    const chest = w.being(p).pack!.add(0xe43, 1, { apart: true })!;
    withLuck(0.05, () => w.jr().chestFragment(chest));
    const fragment = chest.contents().find((one) => one.kind === 'mysterious fragment');
    assert.ok(fragment, 'a fragment');
    assert.ok(SHRINES.some((one) => one.hue === fragment.hue));
    withLuck(0.2, () => w.jr().chestFragment(chest));
    assert.equal(chest.contents().filter((one) => one.kind === 'mysterious fragment').length, 1);
    const off = await world('ej', false);
    const q = off.person(1, 0, 1000, 1000);
    const box = off.being(q).pack!.add(0xe43, 1, { apart: true })!;
    withLuck(0, () => off.jr().chestFragment(box));
    assert.equal(box.contents().length, 0);
  });

  test('read, it tells of itself', async () => {
    const w = await world();
    const p = w.person(1, 0, 1000, 1000);
    // Its colour is a roll: pinned, so its window is the same each run.
    const fragment = withLuck(0, () =>
      w.being(p).pack!.add('mysterious fragment', 1, { apart: true })!,
    );
    withLuck(0, () => w.jr().readFragment(fragment, w.being(p)));
    assert.ok(w.told(p).includes(1157722));
    assert.ok(p.gumps.size > 0);
  });

  test('laid on its shrine’s floor it sinks, counts to its layer, and gives the title of the shrine laid at most', async () => {
    const w = await world();
    const shrine = shrineOf('honesty')!;
    const p = w.person(1, 1, shrine.floor[0], shrine.floor[1]);
    // Of another shrine's colour, it lies where it is.
    const wrong = lay(w, p, 'honesty', shrineOf('valor')!.hue);
    w.s.clock.advance(6000);
    assert.ok(wrong.exists);
    assert.equal(
      w
        .jr()
        .status()
        .shrines.find((one) => one.map === 1 && one.shrine === 'honesty')!.fragments,
      0,
    );
    const right = lay(w, p, 'honesty');
    assert.ok(w.told(p).includes(1159028));
    assert.equal(
      w
        .jr()
        .status()
        .shrines.find((one) => one.map === 1 && one.shrine === 'honesty')!.fragments,
      1,
    );
    w.s.clock.advance(6000);
    assert.equal(right.exists, false, 'sunk');
    assert.ok(w.told(p).includes(1159029));
    assert.equal(w.jr().record(w.being(p)).fragments['honesty'], 1);
    assert.equal(w.jr().record(w.being(p)).title, 'honesty');
    assert.deepEqual(w.jr().beingTooltip(w.being(p)), [{ cliloc: shrine.title }]);
    const tooltip = w
      .service<{ being(who: Being): readonly { cliloc: number }[] }>('tooltips')
      .being(w.being(p));
    assert.ok(
      tooltip.some((line) => line.cliloc === shrine.title),
      'on the character’s tooltip',
    );
    assert.ok(w.s.events.some((one) => one.type === 'jolly-roger.laid'));
  });

  test('taken up again before it sinks, it does not count', async () => {
    const w = await world();
    const shrine = shrineOf('justice')!;
    const p = w.person(1, 0, shrine.floor[0], shrine.floor[1]);
    const fragment = lay(w, p, 'justice');
    w.s.world.itemHandled?.(
      w.s.world.mobiles.get(p.serial)!,
      w.s.world.items.get(fragment.serial)!,
      'lift',
      undefined,
    );
    fragment.putIn(w.being(p).pack!);
    w.s.clock.advance(6000);
    assert.ok(fragment.exists);
    assert.equal(w.jr().record(w.being(p)).fragments['justice'], undefined);
    assert.equal(
      w
        .jr()
        .status()
        .shrines.find((one) => one.map === 0 && one.shrine === 'justice')!.fragments,
      0,
    );
  });

  test('the title is the shrine laid at most; a tie keeps the one held', async () => {
    const w = await world();
    const p = w.person(1, 0, 1000, 1000);
    w.jr().setRecord(w.being(p), { fragments: { valor: 2, honor: 1 }, title: 'valor' });
    const honor = shrineOf('honor')!;
    w.s.world.relocate(w.s.world.mobiles.get(p.serial)!, {
      map: 0,
      x: honor.floor[0],
      y: honor.floor[1],
      z: 0,
    });
    lay(w, p, 'honor');
    w.s.clock.advance(6000);
    assert.equal(w.jr().record(w.being(p)).title, 'valor', 'two and two: the one held');
    lay(w, p, 'honor');
    w.s.clock.advance(6000);
    assert.equal(w.jr().record(w.being(p)).title, 'honor');
  });
});

describe('Jolly Roger: the shrine battles', () => {
  test('the eighth fragment lures out three masters, each with ten henchmen, and the masters cannot be harmed until their henchmen fall', async () => {
    const w = await world();
    const shrine = shrineOf('compassion')!;
    const p = w.person(1, 0, shrine.floor[0], shrine.floor[1]);
    const q = w.person(2, 0, shrine.floor[0] + 1, shrine.floor[1]);
    for (let i = 0; i < 8; i++) lay(w, i % 2 ? q : p, 'compassion');
    assert.equal(lay(w, p, 'compassion').exists, true, 'a ninth lies where it is');
    w.s.clock.advance(6000);
    assert.equal(w.kinds('shrinemaster').length, 0, 'not yet');
    w.s.clock.advance(6000);
    const masters = w.kinds('shrinemaster');
    assert.equal(masters.length, 3);
    const battle = w
      .jr()
      .status()
      .shrines.find((one) => one.map === 0 && one.shrine === 'compassion')!;
    assert.equal(battle.fragments, 0);
    assert.equal(battle.battle!.masters.length, 3);
    for (const one of battle.battle!.masters) {
      assert.equal(one.henchmen, 10);
      assert.equal(one.blessed, true);
    }
    assert.ok(w.s.events.some((one) => one.type === 'jolly-roger.battle'));
    const master = masters[0]!;
    assert.ok(master.hitsMax >= 20000 && master.hitsMax <= 25000);
    assert.ok(w.engine.forbidden('harm', w.being(p), master) !== undefined, 'blessed');
    const army = ARMIES[Number(master.data['army'])]!;
    assert.deepEqual(w.jr().beingTooltip(master), [{ cliloc: army.cliloc }]);
    // Its henchmen fall: it may be harmed.
    const henchmen = w.engine
      .creatures()
      .filter(
        (one) =>
          one.data['shrineBattle'] === 'compassion' &&
          one.kind !== 'shrinemaster' &&
          one.home.x === master.home.x &&
          one.home.y === master.home.y,
      );
    assert.ok(henchmen.length >= 10);
    for (const one of henchmen.slice(0, 10))
      w.s.combat.kill(w.s.world.mobiles.get(one.serial)!, w.s.world.mobiles.get(p.serial)!);
    w.s.clock.advance(100);
    assert.equal(master.data['blessed'], false);
    assert.equal(w.engine.forbidden('harm', w.being(p), master), undefined);
  });

  test('a master’s fall bests an army for each with a right to its loot near, with one to three Fellowship artifacts; the last ends the battle', async () => {
    const w = await world();
    const shrine = shrineOf('valor')!;
    const p = w.person(1, 0, shrine.floor[0], shrine.floor[1]);
    assert.equal(
      withLuck(0.3, () => w.jr().battle(0, 'valor')),
      true,
    );
    assert.equal(w.jr().battle(0, 'valor'), false, 'one at a time');
    const masters = w.kinds('shrinemaster');
    assert.equal(masters.length, 3);
    const combat = w.service<{ damage(target: Being, amount: number, from?: Being): void }>(
      'combat',
    );
    for (const [i, master] of masters.entries()) {
      master.data['blessed'] = false;
      w.s.world.relocate(w.s.world.mobiles.get(p.serial)!, {
        map: 0,
        x: master.x + 1,
        y: master.y,
        z: master.z,
      });
      combat.damage(master, 500, w.being(p));
      const before = w
        .being(p)
        .pack!.contents()
        .filter((one) => one.data['insignia'] === 'fellowship').length;
      withLuck(i === 0 ? 0.99 : 0, () =>
        w.s.combat.kill(w.s.world.mobiles.get(master.serial)!, w.s.world.mobiles.get(p.serial)!),
      );
      w.s.clock.advance(100);
      const artifacts = w
        .being(p)
        .pack!.contents()
        .filter((one) => one.data['insignia'] === 'fellowship');
      assert.equal(artifacts.length - before, i === 0 ? 3 : 1);
      for (const one of artifacts) {
        assert.equal(one.hue, 2751);
        assert.equal((one.data['nameLine'] as { cliloc: number }).cliloc, 1159317);
      }
    }
    assert.ok(w.told(p).includes(1159318));
    assert.equal(w.jr().record(w.being(p)).armies['valor'], 3);
    assert.equal(
      w
        .jr()
        .status()
        .shrines.find((one) => one.map === 0 && one.shrine === 'valor')!.battle,
      null,
    );
    assert.equal(
      w.engine.creatures().filter((one) => one.data['shrineBattle'] === 'valor' && !one.dead)
        .length,
      0,
      'its henchmen gone with it',
    );
    assert.ok(w.s.events.some((one) => one.type === 'jolly-roger.won'));
  });

  test('a master drawn twenty tiles from home goes back', async () => {
    const w = await world();
    const p = w.person(1, 0, 1000, 1000);
    withLuck(0.3, () => w.jr().battle(0, 'sacrifice'));
    const master = w.kinds('shrinemaster')[0]!;
    const home = { ...(master.data['home'] as { map: number; x: number; y: number; z: number }) };
    master.data['specialty'] = 'macer';
    w.s.world.relocate(w.s.world.mobiles.get(master.serial)!, {
      map: 0,
      x: home.x + 30,
      y: home.y,
      z: home.z,
    });
    w.s.world.relocate(w.s.world.mobiles.get(p.serial)!, {
      map: 0,
      x: home.x + 31,
      y: home.y,
      z: home.z,
    });
    master.attack(w.being(p));
    w.jr().masterThinks(master);
    w.s.clock.advance(6000);
    assert.equal(master.x, home.x);
    assert.equal(master.y, home.y);
  });

  test('a master of each specialty is dressed and armed for it, a murderer of its numbers', async () => {
    const w = await world();
    for (const [i, specialty] of SPECIALTIES.entries()) {
      // The dice pick the specialty by its place in the list, and a man (or the first body).
      const roll = (i + 0.5) / SPECIALTIES.length;
      const master = withLuck(roll, () =>
        w.engine.makeCreature('shrinemaster', { map: 0, x: 1000 + i * 3, y: 1000, z: 0 }, 0),
      )!;
      assert.equal(master.data['specialty'], specialty.key);
      assert.ok(master.name.endsWith(`the ${specialty.title}`), master.name);
      const worn = master
        .worn()
        .filter((one) => one.layer !== 11 && one.layer !== 16 && one.layer !== 21);
      assert.ok(worn.length >= 4, `${specialty.key} wears ${worn.length}`);
      for (const skill of specialty.skills)
        assert.ok(master.baseSkill(skill) >= 105, `${specialty.key}: ${skill}`);
      if (specialty.key === 'mystic') assert.equal(master.race, 'gargoyle');
      // Its arts: the fighters' weapon moves, and what its specialty has besides.
      const arts = master.natural?.abilities ?? [];
      const moves: Record<string, string[]> = {
        swordsman: ['FrenziedWhirlwind'],
        fencer: ['Feint', 'ArmorIgnore'],
        macer: ['CrushingBlow'],
        archer: ['PsychicAttack', 'ForceArrow', 'ParalyzingBlow'],
      };
      assert.deepEqual(master.data['weaponMoves'], moves[specialty.key], specialty.key);
      assert.equal(
        arts.includes('casts spells'),
        ['wizard', 'necromancer', 'mystic'].includes(specialty.key),
        `${specialty.key} casts or not`,
      );
      const more: Record<string, number> = {
        swordsman: 2,
        wizard: 2,
        necromancer: 3,
        assassin: 1,
        rogue: 1,
        bard: 1,
      };
      assert.ok(arts.length >= (more[specialty.key] ?? 0), `${specialty.key}: ${arts.join(', ')}`);
    }
  });

  test('a wizard master’s nuke: fire and cold at the players within eight tiles, landing after a moment', async () => {
    const w = await world();
    const index = SPECIALTIES.findIndex((one) => one.key === 'wizard');
    const master = withLuck((index + 0.5) / SPECIALTIES.length, () =>
      w.engine.makeCreature('shrinemaster', { map: 0, x: 1000, y: 1000, z: 0 }, 0),
    )!;
    const p = w.person(1, 0, 1004, 1000);
    // Sturdy enough to live through it, to be thrown.
    p.hitsMax = 1000;
    p.hits = 1000;
    const far = w.person(2, 0, 1020, 1000);
    master.attack(w.being(p));
    master.data['nextSpecial'] = 0;
    // One time in three as it thinks, and a nuke half the time.
    withLuck(0.2, () => w.jr().masterThinks(master));
    const before = p.hits;
    // What it does is rolled as it lands: held to one luck, so that it lands at all.
    withLuck(0.5, () => w.s.clock.advance(2000));
    assert.ok(p.hits < before, 'struck');
    assert.equal(far.hits, far.hitsMax, 'out of reach');
    assert.ok(!p.dead);
    assert.deepEqual(
      [p.x, p.y],
      [1016, 1000],
      'and thrown twelve tiles back along the line from the master',
    );
  });

  test('when the server starts again a battle that was being fought is fought again by as many masters as were left', async () => {
    const w = await world();
    w.jr().staff('battle', { map: 1, shrine: 'humility' });
    const masters = w.kinds('shrinemaster');
    assert.equal(masters.length, 3);
    // One falls; two are left when the server stops.
    masters[0]!.slay();
    const humility = () =>
      w
        .jr()
        .status()
        .shrines.find((one) => one.map === 1 && one.shrine === 'humility')!.battle!;
    assert.equal(humility().masters.length, 2, 'two are left');
    const people = (m: Iterable<{ serial: number; npc?: { kind: string } }>): number[] =>
      [...m]
        .filter((one) => ['shamino', 'sherrythemouse'].includes(one.npc?.kind ?? ''))
        .map((one) => one.serial)
        .sort();
    const standing = people(w.s.world.mobiles.values());
    assert.equal(standing.length, 4);
    const again = w.s.restart();
    for (const kind of BEASTS) again.scripts.builtin(kind);
    await again.scripts.load(null);
    const count = (): number =>
      [...again.world.mobiles.values()].filter((m) => m.npc?.kind === 'shrinemaster' && !m.dead)
        .length;
    assert.equal(count(), 0, "a battle's creatures are not saved");
    again.clock.advance(1100);
    assert.equal(count(), 2, 'two masters come again');
    const jr = again.world.services.get('jolly-roger') as unknown as ReturnType<typeof w.jr>;
    const battle = jr
      .status()
      .shrines.find((one) => one.map === 1 && one.shrine === 'humility')!.battle!;
    assert.equal(battle.masters.length, 2);
    assert.ok(
      battle.masters.every((one) => one.henchmen > 0 && one.blessed),
      'with their henchmen',
    );
    // Its people are saved: the same ones stand, and no second of any.
    again.clock.advance(61_000);
    assert.deepEqual(people(again.world.mobiles.values()), standing);
  });

  test('staff end a battle; its people go', async () => {
    const w = await world();
    w.jr().staff('battle', { map: 1, shrine: 'humility' });
    assert.ok(w.kinds('shrinemaster').length > 0);
    assert.equal(typeof w.jr().staff('end', { map: 1, shrine: 'humility' }), 'string');
    assert.equal(w.kinds('shrinemaster').length, 0);
    assert.deepEqual(w.jr().staff('battle', { shrine: 'greed' }), {
      error: 'There is no shrine greed.',
    });
  });
});

describe('Jolly Roger: renouncing virtue', () => {
  test('"I renounce virtue" at the Chaos Shrine, agreed, takes the title; a fragment laid gives it back', async () => {
    const w = await world();
    const chaos = CHAOS_SHRINES[0]!;
    const p = w.person(1, chaos.map, chaos.rect[0], chaos.rect[1]);
    w.jr().setRecord(w.being(p), { fragments: { spirituality: 3 }, title: 'spirituality' });
    // Elsewhere, nothing.
    const q = w.person(2, 0, 1000, 1000);
    w.jr().setRecord(w.being(q), { fragments: { spirituality: 3 }, title: 'spirituality' });
    w.s.say(q, 'I renounce virtue');
    assert.equal(q.gumps.size, 0);
    w.s.say(p, 'I RENOUNCE VIRTUE');
    assert.equal(p.gumps.size, 1);
    w.press(p, 1);
    assert.deepEqual(w.jr().beingTooltip(w.being(p)), []);
    assert.ok(w.s.events.some((one) => one.type === 'jolly-roger.renounced'));
    const humility = shrineOf('humility')!;
    w.s.world.relocate(w.s.world.mobiles.get(p.serial)!, {
      map: 0,
      x: humility.floor[0],
      y: humility.floor[1],
      z: 0,
    });
    lay(w, p, 'humility');
    w.s.clock.advance(6000);
    assert.deepEqual(w.jr().beingTooltip(w.being(p)), [
      { cliloc: shrineOf('spirituality')!.title },
    ]);
  });
});

describe('Jolly Roger: the rewards', () => {
  test('at the ankh: not virtuous, not truly fought, not for the virtue; eight armies claim the tabard once', async () => {
    const w = await world();
    const p = w.person(1, 2, 2263, 1550);
    w.jr().ankh(w.being(p));
    assert.ok(w.told(p).includes(1159361));
    w.jr().setRecord(w.being(p), { fragments: { valor: 5 }, title: 'valor', armies: { valor: 2 } });
    w.jr().ankh(w.being(p));
    assert.ok(w.told(p).includes(1159362));
    w.jr().setRecord(w.being(p), { armies: { valor: 7 } });
    w.jr().ankh(w.being(p));
    assert.ok(w.told(p).includes(1159370));
    w.jr().setRecord(w.being(p), { armies: { valor: 8 } });
    w.jr().ankh(w.being(p));
    w.press(p, 1); // Claim Reward
    w.press(p, 1); // OKAY
    const tabard = w
      .being(p)
      .pack!.contents()
      .find((one) => one.kind === 'tabard of virtue')!;
    assert.ok(tabard);
    assert.equal(tabard.hue, shrineOf('valor')!.hue);
    assert.deepEqual(tabard.data['nameLine'], { cliloc: 1159369, args: 'Valor' });
    assert.ok(w.told(p).includes(1152340));
    w.jr().ankh(w.being(p));
    w.press(p, 1);
    assert.ok(w.told(p).includes(1152687), 'already claimed');
  });

  test('the tabard takes on a Hawkwind’s Robe’s properties, the robe destroyed', async () => {
    const w = await world();
    const p = w.person(1, 2, 2263, 1550);
    w.jr().setRecord(w.being(p), { fragments: { honor: 1 }, title: 'honor', armies: { honor: 8 } });
    w.jr().ankh(w.being(p));
    w.press(p, 2); // Convert Existing Reward
    w.press(p, 1);
    assert.ok(w.told(p).includes(1159371), 'no robe');
    const robe = w.being(p).pack!.add('hawkwinds robe', 1, { apart: true })!;
    w.jr().ankh(w.being(p));
    w.press(p, 2);
    w.press(p, 1);
    assert.ok(w.told(p).includes(1159372), 'no tabard');
    const tabard = w.being(p).pack!.add('tabard of virtue', 1, { apart: true })!;
    w.jr().ankh(w.being(p));
    w.press(p, 2);
    w.press(p, 1);
    assert.equal(robe.exists, false);
    assert.deepEqual(tabard.data['properties'], {
      regenMana: 2,
      spellDamage: 5,
      lowerManaCost: 10,
      lowerReagentCost: 10,
    });
    assert.equal(tabard.data['converted'], true);
  });

  test('three armies at each shrine, and each representation approached, give the cloak once', async () => {
    const w = await world();
    const p = w.person(1, 2, 2263, 1570);
    const m = w.s.world.mobiles.get(p.serial)!;
    const approach = (key: string): void => {
      const rect = shrineOf(key)!.well;
      for (const to of [
        { x: 2263, y: 1570 },
        { x: rect[0] + 1, y: rect[1] + 1 },
      ]) {
        w.s.world.relocate(m, { map: 2, ...to, z: -28 });
        w.s.scripts.stepped(m);
      }
    };
    approach('valor');
    assert.ok(w.told(p).includes(1159328));
    assert.equal(w.jr().record(w.being(p)).approached, undefined, 'not truly valiant');
    w.jr().setRecord(w.being(p), {
      armies: Object.fromEntries(SHRINES.map((one) => [one.key, 3])),
    });
    for (const shrine of SHRINES.slice(0, 7)) approach(shrine.key);
    assert.equal(
      w
        .being(p)
        .pack!.contents()
        .filter((one) => one.kind === 'cloak of the virtuous').length,
      0,
    );
    approach(SHRINES[7]!.key);
    assert.equal(
      w
        .being(p)
        .pack!.contents()
        .filter((one) => one.kind === 'cloak of the virtuous').length,
      1,
    );
    assert.ok(w.told(p).includes(1159339));
    for (const shrine of SHRINES) approach(shrine.key);
    assert.equal(
      w
        .being(p)
        .pack!.contents()
        .filter((one) => one.kind === 'cloak of the virtuous').length,
      1,
      'once',
    );
  });
});

describe('Jolly Roger: the adventure', () => {
  test('the book, the spirits and Sherry speak only to one wearing a Fellowship medallion; Hawkwind to anyone', async () => {
    const w = await world();
    const p = w.person(1, 1, 4266, 573);
    const book = w.things('shipwreck book', 1)[0]!;
    w.jr().readWreckBook(book, w.being(p));
    assert.ok(w.told(p).includes(1159310));
    assert.equal(p.gumps.size, 0);
    const shamino = w.kinds('shamino').find((one) => one.map === 1)!;
    w.s.world.relocate(w.s.world.mobiles.get(p.serial)!, {
      map: 1,
      x: shamino.x + 1,
      y: shamino.y,
      z: shamino.z,
    });
    w.jr().talk(shamino, w.being(p));
    assert.ok(w.told(p).includes(1159380));
    w.medallion(p);
    w.jr().talk(shamino, w.being(p));
    assert.equal(p.gumps.size, 1);
    w.s.world.relocate(w.s.world.mobiles.get(p.serial)!, { map: 1, x: 4266, y: 573, z: 0 });
    w.jr().readWreckBook(book, w.being(p));
    assert.equal(p.gumps.size, 2);
    const q = w.person(2, 2, 2263, 1555);
    w.jr().talk(w.kinds('hawkwindtimelord')[0]!, w.being(q));
    assert.equal(q.gumps.size, 1);
  });

  test('the ghosts walk from midnight to four by the game’s clock', async (t) => {
    let now = atHour(0, 468, 2);
    t.mock.method(Date, 'now', () => now);
    const w = await world();
    w.s.clock.advance(11_000);
    assert.equal(
      w.kinds('jollyrogerghost').filter((one) => one.map === 0).length,
      5,
      'five on Felucca',
    );
    assert.deepEqual(new Set(w.kinds('jollyrogerghost').map((one) => one.data['words'])).size, 5);
    const ghost = w.kinds('jollyrogerghost')[0]!;
    const p = w.person(1, ghost.map, ghost.x + 1, ghost.y);
    w.medallion(p);
    w.jr().talk(ghost, w.being(p));
    assert.equal(p.gumps.size, 1);
    now = atHour(0, 468, 6);
    w.s.clock.advance(11_000);
    assert.equal(w.kinds('jollyrogerghost').length, 0);
  });

  test('Sherry’s lutes played in the scale’s order unlock her strongbox, which gives the sheet music once; a wrong note begins again', async () => {
    const w = await world();
    const p = w.person(1, 1, 1352, 1648, 80);
    const m = w.s.world.mobiles.get(p.serial)!;
    const lutes = w
      .things('sherry lute', 1)
      .sort((a, b) => Number(a.data['lute']) - Number(b.data['lute']));
    const box = w.things('sherry strongbox', 1)[0]!;
    // Strummed, each says its note.
    const tuning = (): string[] => {
      const notes: string[] = [];
      for (const lute of lutes) {
        w.s.world.relocate(m, { map: 1, x: lute.spot!.x, y: lute.spot!.y + 1, z: 80 });
        w.jr().strum(lute, w.being(p));
        // The last word the lute said to them: its note, as the tooltip's blank.
        const args = w.s
          .packets(m, 0xc1)
          .at(-1)!
          .subarray(48)
          .toString('utf16le')
          .replace(/\0/g, '');
        notes.push(args);
      }
      return notes;
    };
    // Tuned as the dice say, the first time a lute is strummed.
    const notes = withLuck(0.5, tuning);
    assert.deepEqual(
      [...notes].sort(),
      NOTES.map((one) => one.note).sort(),
      'each of the scale once',
    );
    w.s.world.relocate(m, { map: 1, x: 1347, y: 1643, z: 80 });
    w.jr().openStrongbox(box, w.being(p));
    assert.ok(w.told(p).includes(500648), 'locked');
    // A wrong note (D, twice, whatever was played before): begun again.
    const order = NOTES.map((one) => lutes[notes.indexOf(one.note)]!);
    for (const lute of [order[1]!, order[1]!, ...order]) {
      w.s.world.relocate(m, { map: 1, x: lute.spot!.x, y: lute.spot!.y + 1, z: 80 });
      w.jr().strum(lute, w.being(p));
    }
    assert.ok(w.told(p).includes(1159342), 'unlocked');
    w.s.world.relocate(m, { map: 1, x: 1347, y: 1643, z: 80 });
    w.jr().openStrongbox(box, w.being(p));
    const music = w
      .being(p)
      .pack!.contents()
      .filter((one) => one.kind === 'sheet music for stones');
    assert.equal(music.length, 1);
    assert.equal(music[0]!.data['blessed'], true);
    w.jr().openStrongbox(box, w.being(p));
    assert.equal(
      w
        .being(p)
        .pack!.contents()
        .filter((one) => one.kind === 'sheet music for stones').length,
      1,
      'once',
    );
  });

  test('the sheet music tunes a lute to Stones; played by the sandalwood box at noon it blesses the medallion and opens the way to the Well', async (t) => {
    let now = atHour(2, SANDALWOOD_BOX[0], 15);
    t.mock.method(Date, 'now', () => now);
    const w = await world();
    const p = w.person(1, 2, SECRET_DOOR[0], SECRET_DOOR[1], SECRET_DOOR[2]);
    const m = w.s.world.mobiles.get(p.serial)!;
    const door = w.things('castle trap door', 2).find((one) => one.data['exit'] !== true)!;
    w.jr().trapDoor(door, w.being(p));
    assert.ok(w.told(p).includes(1159385), 'no medallion, no way in');
    const medallion = w.medallion(p);
    w.jr().trapDoor(door, w.being(p));
    assert.deepEqual([m.x, m.y], [CASTLE_DOOR[0], CASTLE_DOOR[1]]);
    const music = w.being(p).pack!.add('sheet music for stones', 1, { apart: true })!;
    const lute = w.being(p).pack!.add('lute', 1, { apart: true })!;
    w.jr().readMusic(music, w.being(p));
    w.s.pick(m, w.s.world.items.get(lute.serial)!);
    assert.equal(lute.data['tunedToStones'], true);
    assert.deepEqual(lute.data['nameLine'], { cliloc: 1159413 });
    w.s.world.relocate(m, {
      map: 2,
      x: SANDALWOOD_BOX[0] + 1,
      y: SANDALWOOD_BOX[1],
      z: SANDALWOOD_BOX[2],
    });
    w.s.world.itemHandled?.(m, w.s.world.items.get(lute.serial)!, 'use', undefined);
    assert.ok(w.told(p).includes(1159382), 'not at noon');
    assert.notEqual(medallion.hue, 1151);
    now = atHour(2, m.x, 12);
    w.s.world.itemHandled?.(m, w.s.world.items.get(lute.serial)!, 'use', undefined);
    assert.equal(medallion.hue, 1151, 'the Forgotten King’s blessing');
    w.s.clock.advance(1500);
    assert.deepEqual([m.map, m.x, m.y], [2, WELL_ARRIVAL[0], WELL_ARRIVAL[1]]);
    // The Well's way out, and the whirlpool back in for a blessed medallion.
    w.jr().leaveWell(w.being(p));
    assert.deepEqual([m.x, m.y], [WELL_EXIT_TO[0], WELL_EXIT_TO[1]]);
    w.s.world.relocate(m, { map: 1, x: 450, y: 2084, z: 34 });
    w.jr().whirlpool(w.being(p));
    assert.deepEqual([m.map, m.x, m.y], [2, WELL_ARRIVAL[0], WELL_ARRIVAL[1]]);
    const q = w.person(2, 1, 450, 2084, 34);
    w.medallion(q);
    w.jr().whirlpool(w.being(q));
    assert.ok(w.told(q).includes(1159385), 'an unblessed medallion does not pass');
    assert.ok(w.s.events.some((one) => one.type === 'jolly-roger.blessed'));
  });

  test('in the Well no rune is marked nor gate opened', async () => {
    const w = await world();
    const p = w.person(1, 2, 2263, 1560, -28);
    assert.ok(w.engine.forbidden('cast', w.being(p), 'Mark'));
    assert.ok(w.engine.forbidden('cast', w.being(p), 'Gate Travel'));
    assert.equal(w.engine.forbidden('cast', w.being(p), 'Recall'), undefined);
  });

  test('Admiral Jack’s corpse to Forensic Evaluation', async () => {
    const w = await world();
    const p = w.person(1, 0, 4267, 575);
    const corpse = w.things('admiral jacks corpse', 0)[0]!;
    assert.equal(w.jr().forensics(w.being(p), corpse), true);
    assert.equal(p.gumps.size, 1);
    assert.equal(w.jr().forensics(w.being(p), w.things('shipwreck book', 0)[0]!), false);
  });
});

describe('Jolly Roger: what is left behind', () => {
  test('a master whose henchmen are taken away, not slain, may be harmed', async () => {
    const w = await world();
    const p = w.person(1, 1, 4270, 3694);
    w.jr().staff('battle', { map: 1, shrine: 'humility' });
    const master = w.kinds('shrinemaster')[0]!;
    assert.ok(w.engine.forbidden('harm', w.being(p), master) !== undefined, 'covered');
    for (const one of w.engine.creatures())
      if (one.data['shrineBattle'] === 'humility' && one.kind !== 'shrinemaster')
        w.engine.remove(one);
    w.s.clock.advance(11_000);
    assert.equal(master.data['blessed'], false);
    assert.equal(w.engine.forbidden('harm', w.being(p), master), undefined);
  });

  test('taken away, what was sinking counts to its shrine no more', async () => {
    const w = await world();
    const shrine = shrineOf('valor')!;
    const p = w.person(1, 0, shrine.floor[0], shrine.floor[1]);
    for (let i = 0; i < 3; i++) lay(w, p, 'valor');
    const fragments = (): number =>
      w
        .jr()
        .status()
        .shrines.find((one) => one.map === 0 && one.shrine === 'valor')!.fragments;
    assert.equal(fragments(), 3);
    w.jr().remove();
    assert.equal(fragments(), 0);
    w.s.clock.advance(6000);
    assert.equal(w.jr().record(w.being(p)).fragments['valor'] ?? 0, 0, 'none sank');
  });

  test('the tabard and the cloak weigh three stones', async () => {
    const w = await world();
    const p = w.person(1, 0, 100, 100);
    for (const kind of ['tabard of virtue', 'cloak of the virtuous'])
      assert.equal(w.being(p).pack!.add(kind, 1, { apart: true })!.data['weight'], 3);
  });
});
