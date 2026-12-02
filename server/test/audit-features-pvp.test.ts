import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Thing } from '../src/scripting/index.ts';
import { DEFAULT_MAPS } from '../src/world/definitions.ts';
import { answerGump } from '../src/world/interaction.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { arenaNamed, lineTiles, within } from '../scripts/game/features/arenas/_data.ts';
import type { ArenaAction, ArenasStatus } from '../scripts/game/features/arenas/index.ts';
import { scene, withLuck } from './support/scene.ts';

/**
 * The factions and the arenas, where time and the world's comings and goings
 * meet them: a faction's clocks from the day it is raised; a town's guards
 * raised again when the shard starts; an office lost while its window was
 * open; a duellist who leaves the game in the middle of a duel.
 */

const DAY = 86_400_000;
const realNow = Date.now;
/** Moves the wall clock on, for what is kept by it. */
const later = (ms: number): void => {
  const now = Date.now() + ms;
  Date.now = () => now;
};

interface FactionsApi {
  generate(): number;
  factionOf(who: Being | number): string | undefined;
  setCommander(faction: string, serial: number | undefined): void;
  townOf(town: string): {
    owner?: string;
    silver: number;
    sheriff?: number;
    guards: { serial: number; kind: string }[];
  };
  status(): { factions: { key: string; election: string }[] };
}

async function felucca() {
  const s = scene();
  s.world.maps.set(0, {
    id: 0,
    name: 'Felucca',
    fileIndex: 0,
    width: 7168,
    height: 4096,
    tiles: undefined,
  });
  await s.scripts.load(null);
  const factions = (): FactionsApi => s.world.services.get('factions') as unknown as FactionsApi;
  factions().generate();
  const store = (key: string): Record<string, unknown> =>
    s.world.scriptData.get('factions')?.get(key) as Record<string, unknown>;
  const setStore = (key: string, change: Record<string, unknown>): void =>
    s.world.setScriptData('factions', key, { ...store(key), ...change });
  const thing = (key: string) =>
    s.world.items.get((store('built') as { things: Record<string, number> }).things[key]!)!;
  const at = (who: Mobile, x: number, y: number): void =>
    s.world.relocate(who, { x, y, z: 0, map: 0 });
  const press = (who: Mobile, button: number): void => {
    const [serial, open] = [...who.gumps.entries()].at(-1)!;
    s.answer(who, serial, open.typeId, button);
  };
  const join = (who: Mobile, faction: string): void => {
    const stone = thing(`join:${faction}`);
    const place = stone.place as { x: number; y: number };
    at(who, place.x, place.y + 1);
    s.scripts.use(who, stone);
    press(who, 1);
  };
  return { s, factions, store, setStore, thing, at, press, join };
}

describe('factions: what is kept by the clock', () => {
  test("a faction's election clock runs from the day the factions are raised", async () => {
    try {
      const { s, factions, store } = await felucca();
      // Nothing has happened to any faction, and each has its record all the same.
      for (const key of ['minax', 'council', 'true', 'shadow'])
        assert.equal(
          (store(`faction:${key}`) as { election: { state: string } }).election.state,
          'pending',
          `${key} has its clocks`,
        );
      later(5 * DAY + 1000);
      s.clock.advance(61_000);
      assert.deepEqual(
        factions()
          .status()
          .factions.map((one) => one.election),
        ['campaign', 'campaign', 'campaign', 'campaign'],
        'five days on, campaigning has begun in each',
      );
    } finally {
      Date.now = realNow;
    }
  });

  test("a town's guards are raised again where they stood when the shard starts, and one whose serial is another's is not taken for it", async () => {
    const { s, factions, setStore } = await felucca();
    s.world.content = {
      ...s.world.content,
      regions: [{ name: 'Britain', kind: 'town', guarded: false, rects: [[400, 400, 300, 300]] }],
    };
    // Another creature has the serial a guard had before the restart.
    const other = s.npcs.spawn('skeleton', { map: 0, x: 20, y: 20, z: 0 }, 0)!;
    setStore('town:britain', {
      owner: 'true',
      silver: 20_000,
      tax: 0,
      guards: [
        {
          serial: other.serial,
          kind: 'faction henchman',
          at: { map: 0, x: 500, y: 500, z: 0 },
          reactions: { shadow: 'ignore' },
        },
        // One hired before places were kept cannot be raised again.
        { serial: 987_654, kind: 'faction mercenary' },
      ],
      vendors: [],
    });
    assert.equal(factions().factionOf(other.serial), 'true', 'by its serial alone, as kept');
    await s.scripts.load(null);
    s.clock.advance(100);
    const guards = factions().townOf('britain').guards as {
      serial: number;
      kind: string;
      reactions?: Record<string, string>;
    }[];
    assert.equal(guards.length, 1, 'the one with a place is raised, the other let go');
    const guard = s.world.mobiles.get(guards[0]!.serial)!;
    assert.ok(guard && guard.serial !== other.serial, 'a guard of its own');
    assert.deepEqual([guard.x, guard.y], [500, 500]);
    assert.equal(guards[0]!.reactions?.['shadow'], 'ignore', 'its orders are kept');
    assert.ok(s.world.mobiles.get(other.serial), 'the other creature is left alone');
  });

  test('a sheriff fired while their window is open hires no guard', async () => {
    const { s, factions, setStore, thing, at, press, join } = await felucca();
    s.world.content = {
      ...s.world.content,
      regions: [{ name: 'Britain', kind: 'town', guarded: false, rects: [[1400, 1500, 400, 400]] }],
    };
    const sheriff = s.person(2, 'Sheriff', 30, 30);
    join(sheriff, 'true');
    setStore('town:britain', {
      owner: 'true',
      silver: 20_000,
      tax: 0,
      guards: [],
      vendors: [],
      sheriff: sheriff.serial,
    });
    const stone = thing('townstone:britain');
    const place = stone.place as { x: number; y: number };
    at(sheriff, place.x + 1, place.y);
    s.scripts.use(sheriff, stone);
    press(sheriff, 1); // Sheriff
    setStore('town:britain', { sheriff: undefined });
    press(sheriff, 1); // Hire, the first guard
    assert.equal(factions().townOf('britain').guards.length, 0);
    assert.equal(factions().townOf('britain').silver, 20_000, 'and nothing is spent');
    assert.equal(s.clilocs(sheriff).at(-1), 1010339, 'You no longer control this city');
  });
});

describe('factions: leaving, the ban, and a sigil whose carrier is gone', () => {
  test('a sigil is not lifted, in the client own words; a vote leaves with its voter; the stone is refused to one who is quitting', async () => {
    try {
      const { s, store, setStore, thing, at, join } = await felucca();
      const [ann, bob] = [s.person(2, 'Ann', 30, 30), s.person(3, 'Bob', 30, 30)];
      join(ann, 'true');
      join(bob, 'true');
      const sigil = s.world.items.get((store('sigil:britain') as { serial: number }).serial)!;
      assert.equal(
        s.scripts.engine.forbidden('lift', s.scripts.being(ann), s.scripts.thing(sigil)),
        '#1005225',
        'You must use the stealing skill to pick up the sigil',
      );
      // An election is being held, and Bob's account has voted for Ann.
      setStore(`member:${bob.serial}`, { account: 'bobs' });
      setStore('faction:true', {
        election: {
          state: 'election',
          since: Date.now(),
          candidates: [{ serial: ann.serial, votes: ['bobs', 'another'] }],
        },
      });
      // Bob has been quitting: the stone is not his to use meanwhile.
      setStore(`member:${bob.serial}`, { leaving: Date.now() });
      const stone = thing('stone:true');
      const place = stone.place as { x: number; y: number };
      at(bob, place.x, place.y + 1);
      s.scripts.use(bob, stone);
      assert.equal(s.clilocs(bob).at(-1), 1005051);
      // Three days on he comes into the game, and is out; his vote with him.
      later(3 * DAY + 1000);
      s.world.events.emit('player.enter', { serial: bob.serial, name: bob.name });
      assert.equal(store(`member:${bob.serial}`), undefined);
      assert.deepEqual(
        (store('faction:true') as { election: { candidates: { votes: string[] }[] } }).election
          .candidates[0]!.votes,
        ['another'],
      );
    } finally {
      Date.now = realNow;
    }
  });

  test('a banned account joins no faction; a carried sigil goes home as its carrier loses their connection', async () => {
    const { s, factions, store, setStore, thing, join } = await felucca();
    s.scripts.attach({
      server: {
        save: async () => undefined,
        saveStats: { lastMs: 0, maxMs: 0, rows: 0 },
        cities: [],
        name: 'Testmoor',
        accountOf: (serial) => `Account${serial}`,
      },
    });
    const [ann, bob] = [s.person(2, 'Ann', 30, 30), s.person(3, 'Bob', 30, 30)];
    s.world.setScriptData('factions', 'banned:account3', Date.now());
    join(bob, 'true');
    assert.equal(factions().factionOf(bob.serial), undefined);
    assert.equal(
      s.clilocs(bob).at(-1),
      1005052,
      'You are currently banned from the faction system',
    );
    join(ann, 'true');
    assert.equal(factions().factionOf(ann.serial), 'true');
    // Ann carries Britain's sigil, and her connection closes: she lingers, the sigil does not.
    const sigil = s.world.items.get((store('sigil:britain') as { serial: number }).serial)!;
    const pack = s.scripts.being(ann).pack!;
    s.scripts.thing(sigil).putIn(pack);
    setStore('sigil:britain', { placed: false, carrier: ann.serial, lastStolen: Date.now() });
    s.world.events.emit('player.disconnect', { serial: ann.serial, name: ann.name, seconds: 300 });
    const now = store('sigil:britain') as { placed: boolean; carrier?: number };
    assert.equal(now.carrier, undefined);
    assert.equal(now.placed, true, 'back on its monolith');
    const home = thing('town:britain').place as { x: number; y: number };
    const lies = sigil.place as { x: number; y: number };
    assert.deepEqual([lies.x, lies.y], [home.x, home.y]);
  });
});

interface ArenasApi {
  status(): ArenasStatus;
  staff(action: ArenaAction): string | { error: string };
  enterGate(gate: Thing, by: Being): void;
  statsOf(who: Being): { survival: number[]; team: number[] };
}
const MENU = 0x51a0;
const HAVEN = arenaNamed('haven')!;

describe('arenas: a duellist who leaves the game', () => {
  test("Ocllo's corners are Haven's, moved with the arena: none on a line of fire", () => {
    const ocllo = arenaNamed('ocllo')!;
    const [dx, dy] = [ocllo.floor.x - HAVEN.floor.x, ocllo.floor.y - HAVEN.floor.y];
    const lines = lineTiles(ocllo);
    ocllo.starts.forEach((corner, i) => {
      // The second corner is a tile narrower in both, as the island's two arenas are written.
      if (i !== 1) assert.equal(corner.x, HAVEN.starts[i]!.x + dx, `corner ${i + 1}`);
      assert.ok(within(ocllo.floor, corner.x, corner.y));
      for (let x = corner.x; x < corner.x + corner.width; x++)
        for (let y = corner.y; y < corner.y + corner.height; y++)
          assert.equal(lines.has(`${x},${y}`), false, `corner ${i + 1} at ${x},${y}`);
    });
    assert.equal(dy, -4);
  });

  test('the side left in the arena wins, and the one who left has the loss when they come back', async () => {
    const s = scene();
    for (const id of [0, 1]) s.world.maps.set(id, { ...DEFAULT_MAPS[id]!, tiles: undefined });
    s.world.setEra('hs', { by: 'a test', backup: null });
    await s.scripts.load(null);
    const api = () => s.world.services.get('arenas') as unknown as ArenasApi;
    const being = (m: Mobile): Being => s.scripts.being(m);
    const at = (m: Mobile, x: number, y: number): void => {
      s.world.relocate(m, { map: 1, x, y, z: 0 });
      s.world.arrived?.(m);
    };
    const press = (m: Mobile, button: number): void => {
      const open = [...m.gumps].find(([, g]) => g.typeId === MENU);
      assert.ok(open, `${m.name} has no arena window open`);
      answerGump(m, open[0], MENU, { button, switches: [], text: new Map() });
    };
    const haven = () =>
      api()
        .status()
        .arenas.find((one) => one.key === 'haven')!;
    const tick = (seconds: number): void => {
      for (let i = 0; i < seconds * 4; i++) s.clock.advance(250);
    };
    assert.equal(api().staff({ act: 'raise' }), 'Raised 4 of the arenas.');
    const [a, b] = [s.person(1, 'Ava', 10, 10), s.person(2, 'Bram', 10, 10)];
    for (const m of [a, b]) at(m, HAVEN.stone.x - 2, HAVEN.stone.y);
    const stone = s.world.items.get(haven().stone!)!;
    s.scripts.use(a, stone);
    press(a, 1); // Host a duel
    press(a, 50); // OK
    s.scripts.use(b, stone);
    press(b, 2); // Join a duel
    press(b, 1); // the first session
    press(b, 1); // ENTRY
    press(a, 1); // Start the duel
    const gate = s.scripts.thing(s.world.items.get(haven().duel!.gate!)!);
    for (const m of [a, b]) {
      at(m, HAVEN.gate.x + 1, HAVEN.gate.y);
      withLuck(0, () => api().enterGate(gate, being(m)));
    }
    tick(3 + 5 + 1);
    assert.equal(haven().duel?.stage, 'fighting');
    for (const m of [a, b]) s.scripts.moved(m);
    // Bram's time lingering in the world is up: he is out of it, and the arena's region is told.
    s.world.remove(b);
    s.world.events.emit('player.leave', { serial: b.serial, name: b.name });
    tick(1);
    assert.equal(haven().duel?.stage, 'ended', 'the duel does not wait for its time limit');
    assert.ok(s.clilocs(a).includes(1115975), 'Congratulations! You have won the duel!');
    assert.deepEqual(api().statsOf(being(a)).team, [1, 0, 0]);
    assert.deepEqual(
      haven().rankings.team.map((one) => [one.name, one.rating]),
      [
        ['Ava', 10033],
        ['Bram', 9967],
      ],
    );
    tick(40);
    assert.equal(haven().duel, null, 'the arena is free');
    // He comes back: put out of the arena, and the loss is his.
    s.world.add(b);
    s.world.events.emit('player.enter', { serial: b.serial, name: b.name });
    assert.deepEqual(api().statsOf(being(b)).team, [0, 1, 0]);
    assert.ok(within(HAVEN.eject, b.x, b.y), 'put out of the arena');
    s.world.events.emit('player.enter', { serial: b.serial, name: b.name });
    assert.deepEqual(api().statsOf(being(b)).team, [0, 1, 0], 'counted once');
  });
});
