import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Thing } from '../src/scripting/index.ts';
import { DEFAULT_MAPS } from '../src/world/definitions.ts';
import { answerGump } from '../src/world/interaction.ts';
import type { Mobile } from '../src/world/mobile.ts';
import {
  ARENAS,
  DEFAULT_RULES,
  arenaNamed,
  lineTiles,
  nextRule,
  rulesFrom,
  titlesFor,
  within,
} from '../scripts/game/features/arenas/_data.ts';
import type { ArenaAction, ArenasStatus } from '../scripts/game/features/arenas/index.ts';
import { scene, withLuck } from './support/scene.ts';

/**
 * High Seas' duelling arenas (Publish 73, 17 November 2011, with Publish 74's
 * titles, restoring and party rule): the arenas and the host's rules; raising
 * the stones, banners and managers; hosting, joining and inviting; the gate,
 * the corners and the lines no one crosses; the fight, its notoriety and its
 * rules; the end, the stats, rankings and titles; and staff's hand on it.
 *
 * Felucca and Trammel are flat and of their full size, so that the arenas'
 * own places are on them.
 */

interface ArenasApi {
  status(): ArenasStatus;
  staff(action: ArenaAction): string | { error: string };
  enterGate(gate: Thing, by: Being): void;
  relation(viewer: Being, target: Being): 'ally' | 'enemy' | undefined;
  guards(who: Being): boolean;
  barsInvite(leader: Being, target: Being): boolean;
  statsOf(who: Being): {
    survival: number[];
    team: number[];
    kills: number;
    deaths: number;
    ignoreInvites: boolean;
    openStats: boolean;
  };
}

const MENU = 0x51a0,
  CONFIRM = 0x51a1;
const HAVEN = arenaNamed('haven')!;

async function arenas(era: 'hs' | 'sa' = 'hs') {
  const s = scene();
  for (const id of [0, 1]) s.world.maps.set(id, { ...DEFAULT_MAPS[id]!, tiles: undefined });
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  // Only this system's own: others are written in the same checkout.
  assert.deepEqual(
    s.scripts.errors.filter((one) => /arena/.test(one.where)),
    [],
  );
  const api = () => s.world.services.get('arenas') as unknown as ArenasApi;
  const being = (m: Mobile): Being => s.scripts.being(m);
  const at = (m: Mobile, x: number, y: number, map = 1, z = 0): void => {
    s.world.relocate(m, { map, x, y, z });
    s.world.arrived?.(m);
  };
  const person = (serial: number, name: string): Mobile => {
    const m = s.person(serial, name, 10, 10);
    at(m, HAVEN.stone.x - 2, HAVEN.stone.y);
    return m;
  };
  const press = (m: Mobile, button: number, kind = MENU): void => {
    const open = [...m.gumps].find(([, g]) => g.typeId === kind);
    assert.ok(open, `${m.name} has no window of kind ${kind.toString(16)} open`);
    answerGump(m, open[0], kind, { button, switches: [], text: new Map() });
  };
  const has = (m: Mobile, kind = MENU): boolean =>
    [...m.gumps.values()].some((g) => g.typeId === kind);
  const stone = (): Thing =>
    s.scripts.thing(
      s.world.items.get(
        api()
          .status()
          .arenas.find((a) => a.key === 'haven')!.stone!,
      )!,
    );
  const useStone = (m: Mobile): void => {
    s.scripts.use(m, s.world.items.get(stone().serial)!);
  };
  const haven = () =>
    api()
      .status()
      .arenas.find((a) => a.key === 'haven')!;
  const tick = (seconds: number): void => {
    for (let i = 0; i < seconds * 4; i++) s.clock.advance(250);
  };
  return { s, api, being, at, person, press, has, useStone, haven, tick };
}

/** A two-sided ranked team duel at Haven, hosted by A and joined by B, up to the gate. */
async function duelAtGate(
  rules: (press: (m: Mobile, b: number) => void, a: Mobile) => void = () => {},
) {
  const t = await arenas();
  const { s, api, person, press, useStone } = t;
  assert.equal(api().staff({ act: 'raise' }), 'Raised 4 of the arenas.');
  const a = person(1, 'Ava');
  const b = person(2, 'Bram');
  useStone(a);
  press(a, 1); // Host a duel
  rules(press, a);
  press(a, 50); // OK
  assert.equal(s.clilocs(a).at(-1), 1115800, 'You have created a new duel session.');
  useStone(b);
  press(b, 2); // Join a duel
  press(b, 1); // the first session
  press(b, 1); // ENTRY
  assert.equal(s.clilocs(b).at(-1), 1115955, 'You have joined the session.');
  assert.ok(s.clilocs(a).includes(1115956), 'A new duelist has joined your session!');
  press(a, 1); // Start the duel
  return { ...t, a, b };
}

/** Both walk into the gate and the fight begins. */
function enterBoth(t: Awaited<ReturnType<typeof duelAtGate>>): void {
  const { s, api, being, at, a, b, tick } = t;
  const found = s.world.items.get(
    api()
      .status()
      .arenas.find((one) => one.key === 'haven')!.duel!.gate!,
  )!;
  const thing = s.scripts.thing(found);
  for (const m of [a, b]) {
    at(m, HAVEN.gate.x + 1, HAVEN.gate.y);
    withLuck(0, () => api().enterGate(thing, being(m)));
  }
  tick(3 + 5 + 1);
}

describe('High Seas arenas: the arenas and their rules', () => {
  test('four arenas: the Lost Lands on both facets, Haven on Trammel and Ocllo on Felucca', () => {
    assert.deepEqual(
      ARENAS.map((one) => [one.key, one.map]),
      [
        ['lost-lands-trammel', 1],
        ['lost-lands-felucca', 0],
        ['haven', 1],
        ['ocllo', 0],
      ],
    );
    for (const arena of ARENAS) {
      assert.equal(arena.starts.length, 10);
      assert.ok(
        within(arena.guarded, arena.stone.x, arena.stone.y),
        `${arena.name}'s stone is on its guarded ground`,
      );
      assert.ok(
        !within(arena.floor, arena.stone.x, arena.stone.y),
        `${arena.name}'s stone is outside its floor`,
      );
      for (const start of arena.starts) assert.ok(within(arena.floor, start.x, start.y));
      assert.ok(!lineTiles(arena).has(`${arena.starts[0]!.x},${arena.starts[0]!.y}`));
    }
  });

  test('the host’s rules: each press turns one, within its bounds; kept rules made whole', () => {
    assert.deepEqual(DEFAULT_RULES, {
      entries: 2,
      room: 'public',
      mode: 'team',
      ranked: true,
      minutes: 10,
      petSlots: 5,
      ridingFlying: true,
      ranged: true,
      summons: true,
      fields: true,
      potions: 'all',
    });
    let rules = DEFAULT_RULES;
    for (let i = 0; i < 8; i++) rules = nextRule(rules, 'entries');
    assert.equal(rules.entries, 10);
    assert.equal(nextRule(rules, 'entries').entries, 2);
    assert.deepEqual(
      [10, 15, 20, 30, 5]
        .map((_, i) => {
          rules = nextRule(rules, 'minutes');
          return [rules.minutes, i];
        })
        .map(([m]) => m),
      [15, 20, 30, 5, 10],
    );
    assert.equal(nextRule(DEFAULT_RULES, 'petSlots').petSlots, 0);
    assert.equal(nextRule(DEFAULT_RULES, 'potions').potions, 'none');
    assert.equal(nextRule(nextRule(DEFAULT_RULES, 'potions'), 'potions').potions, 'no healing');
    assert.equal(nextRule(DEFAULT_RULES, 'ranged').ranged, false);
    assert.deepEqual(
      rulesFrom({ entries: 99, minutes: 7, potions: 'some' as never }),
      DEFAULT_RULES,
    );
  });

  test('the titles of Publish 74: the first duel, 50, 100, 250 and 500', () => {
    assert.deepEqual(titlesFor(0), []);
    assert.deepEqual(titlesFor(1), [1152068]);
    assert.deepEqual(titlesFor(100), [1152068, 1152069, 1152071]);
    assert.deepEqual(titlesFor(500), [1152068, 1152069, 1152071, 1152072, 1152073]);
  });
});

describe('High Seas arenas: in the world', () => {
  test('none before High Seas', async () => {
    const { s } = await arenas('sa');
    assert.equal(s.world.services.get('arenas'), undefined);
  });

  test('raising places each arena’s stone, two banners and its manager; lowering takes them away', async () => {
    const { s, api } = await arenas();
    assert.equal(
      api()
        .status()
        .arenas.every((one) => !one.raised && one.open),
      true,
    );
    assert.equal(api().staff({ act: 'raise' }), 'Raised 4 of the arenas.');
    const all = api().status().arenas;
    for (const one of all) {
      assert.equal(one.raised, true);
      assert.equal(one.banners, 2);
      const thing = s.scripts.thing(s.world.items.get(one.stone!)!);
      const arena = arenaNamed(one.key)!;
      assert.deepEqual(
        [thing.spot?.x, thing.spot?.y, thing.spot?.z],
        [arena.stone.x, arena.stone.y, arena.stone.z],
      );
      assert.equal(thing.kind, 'arena stone');
      assert.ok(
        s.scripts
          .being([...s.world.mobiles.values()][0]!)
          .engine.spawners(arena.map)
          .some(
            (one) =>
              one.kind === 'arenamanager' && one.x === arena.manager.x && one.y === arena.manager.y,
          ),
      );
    }
    assert.equal(
      api().staff({ act: 'raise' }),
      'The arenas stand already, or Felucca and Trammel are not open.',
    );
    assert.equal(api().staff({ act: 'lower', arena: 'ocllo' }), 'Took away 1 of the arenas.');
    assert.equal(
      api()
        .status()
        .arenas.find((one) => one.key === 'ocllo')!.raised,
      false,
    );
    assert.deepEqual(api().staff({ act: 'cancel', arena: 'nowhere' }), {
      error: 'There is no arena "nowhere": lost-lands-trammel, lost-lands-felucca, haven, ocllo.',
    });
  });

  test('the stone: too far, young, and its menu; invitations ignored until one says not', async () => {
    const { s, api, person, press, useStone, at, being, has } = await arenas();
    api().staff({ act: 'raise' });
    const a = person(1, 'Ava');
    // Used from as far as ten tiles, and no farther.
    at(a, HAVEN.stone.x - 12, HAVEN.stone.y);
    useStone(a);
    assert.equal(has(a), false);
    at(a, HAVEN.stone.x - 8, HAVEN.stone.y);
    useStone(a);
    assert.equal(has(a), true, 'the menu from eight tiles');
    at(a, HAVEN.stone.x - 2, HAVEN.stone.y);
    being(a).save('young', true);
    useStone(a);
    assert.equal(
      s.clilocs(a).at(-1),
      1116002,
      'Young players and Trial Account users may not participate in duels.',
    );
    being(a).save('young', undefined);
    useStone(a);
    assert.equal(api().statsOf(being(a)).ignoreInvites, true);
    press(a, 6);
    assert.equal(s.clilocs(a).at(-1), 1116211, 'You are now accepting invitations.');
    assert.equal(api().statsOf(being(a)).ignoreInvites, false);
    press(a, 2);
    assert.equal(s.clilocs(a).at(-1), 1115966, 'There are no duel sessions available.');
  });

  test('a ranked team duel: hosted, joined, the gate, the fight, a kill, the end, stats, rankings, titles and everyone put out whole', async () => {
    const t = await duelAtGate();
    const { s, api, being, a, b, tick, has } = t;
    assert.equal(haven().duel?.stage, 'gate');
    assert.ok(s.clilocs(a).includes(1115875), 'the gate has opened');
    assert.ok(has(a), 'the details are shown');
    const found = s.world.items.get(
      api()
        .status()
        .arenas.find((one) => one.key === 'haven')!.duel!.gate!,
    )!;
    assert.ok(found, 'the gate stands');
    assert.deepEqual(
      [s.scripts.thing(found).spot?.x, s.scripts.thing(found).spot?.y],
      [HAVEN.gate.x, HAVEN.gate.y],
    );
    function haven() {
      return api()
        .status()
        .arenas.find((one) => one.key === 'haven')!;
    }
    // In through the gate: each in a corner of their own; before the fight nobody strikes or casts.
    t.at(a, HAVEN.gate.x + 1, HAVEN.gate.y);
    withLuck(0, () => api().enterGate(s.scripts.thing(found), being(a)));
    assert.ok(within(HAVEN.starts[0]!, a.x, a.y), 'the host in the first corner');
    t.at(b, HAVEN.gate.x + 1, HAVEN.gate.y);
    withLuck(0, () => api().enterGate(s.scripts.thing(found), being(b)));
    assert.ok(within(HAVEN.starts[1]!, b.x, b.y), 'the other in the second');
    const engine = being(a).engine;
    assert.ok(engine.forbidden('harm', being(a), being(b)), 'no harm before it begins');
    assert.equal(engine.forbidden('cast', being(a), 'Magic Arrow'), '#502629');
    tick(3);
    assert.equal(haven().duel?.stage, 'starting');
    assert.ok(s.clilocs(a).includes(1115964), 'The duel will start in 5 seconds!');
    assert.equal(s.world.items.get(found.serial), undefined, 'the gate is gone');
    tick(5);
    assert.equal(haven().duel?.stage, 'fighting');
    // Enemies, orange to each other, and fair game on Trammel too.
    assert.equal(api().relation(being(a), being(b)), 'enemy');
    const law = s.world.services.get('law') as unknown as {
      notoriety(viewer: Being, target: Being): number;
    };
    assert.equal(law.notoriety(being(a), being(b)), 5);
    assert.equal(engine.forbidden('harm', being(a), being(b)), undefined);
    // Nobody outside harms anyone in it.
    const c = s.person(3, 'Cass', 10, 10);
    t.at(c, HAVEN.stone.x - 1, HAVEN.stone.y);
    assert.equal(engine.forbidden('harm', being(c), being(b)), '#1001018');
    assert.equal(engine.forbidden('help', being(c), being(b)), '#1001017');
    // Publish 74: nor asks a duellist into a party.
    assert.equal(api().barsInvite(being(c), being(b)), true);
    assert.equal(api().barsInvite(being(a), being(b)), false);
    // A kills B: five seconds later A's side has won.
    s.combat.kill(b, a);
    tick(5);
    assert.equal(haven().duel?.stage, 'ended');
    assert.ok(s.clilocs(a).includes(1115975), 'Congratulations! You have won the duel!');
    assert.ok(s.clilocs(b).includes(1116489), 'You have lost the duel...');
    assert.ok(s.clilocs(a).includes(1115965), 'put out in forty seconds');
    assert.deepEqual(api().statsOf(being(a)).team, [1, 0, 0]);
    assert.deepEqual(api().statsOf(being(b)).team, [0, 1, 0]);
    assert.equal(api().statsOf(being(a)).kills, 1);
    assert.equal(api().statsOf(being(b)).deaths, 1);
    assert.deepEqual(
      haven().rankings.team.map((one) => [one.name, one.rating]),
      [
        ['Ava', 10033],
        ['Bram', 9967],
      ],
    );
    const ended = s.events.find((e) => e.type === 'arenas.duel-ended')!;
    assert.equal(ended.data['draw'], false);
    assert.deepEqual(ended.data['winners'], [{ serial: 1, name: 'Ava' }]);
    // Forty seconds on: out, the living beside the stone and whole, the dead beside the manager; the first title.
    a.hits = 5;
    tick(40);
    assert.ok(within(HAVEN.eject, a.x, a.y), 'the winner beside the stone');
    assert.equal(a.hits, a.hitsMax, 'made whole');
    assert.ok(within(HAVEN.deadEject, b.x, b.y), 'the dead beside the manager');
    assert.ok(s.clilocs(a).includes(1115973), 'thanked');
    assert.deepEqual(being(a).saved['rewardTitles'], [1152068]);
    assert.ok(s.clilocs(a).includes(1152067), 'told of the title');
    assert.equal(haven().duel, null, 'the arena is free');
    assert.ok(s.events.some((e) => e.type === 'arenas.title' && e.data['title'] === 1152068));
    assert.ok(s.events.some((e) => e.type === 'arenas.duel-started'));
  });

  test('the gate’s ninety seconds: only one side came, so the duel is called off and nothing counted', async () => {
    const t = await duelAtGate();
    const { s, api, being, a, tick } = t;
    const found = s.world.items.get(
      api()
        .status()
        .arenas.find((one) => one.key === 'haven')!.duel!.gate!,
    )!;
    t.at(a, HAVEN.gate.x + 1, HAVEN.gate.y);
    withLuck(0, () => api().enterGate(s.scripts.thing(found), being(a)));
    // The lines part the corners until the fight begins.
    const line = HAVEN.lines[0]!;
    assert.equal(
      being(a).engine.forbidden('step', being(a), { map: 1, x: line.x + 3, y: line.y }) !==
        undefined,
      true,
    );
    tick(90);
    assert.ok(s.clilocs(a).includes(1116476), 'the other side did not come');
    tick(5);
    assert.ok(within(HAVEN.eject, a.x, a.y), 'put out');
    assert.deepEqual(api().statsOf(being(a)).team, [0, 0, 0]);
    assert.equal(
      api()
        .status()
        .arenas.find((one) => one.key === 'haven')!.duel,
      null,
    );
  });

  test('the rules in the fight: no potions, no ranged weapons, no field spells, no travel; the time limit is a draw', async () => {
    const t = await duelAtGate((press, host) => {
      press(host, 10); // ranged weapons: no
      press(host, 12); // field spells: no
      press(host, 13); // potions: none
    });
    const { s, api, being, a, b, tick } = t;
    // A bow in hand outside is fine; inside, the rules put it in the pack.
    const held = being(b).give('bow', 1)!;
    assert.ok(being(b).putOn(held, 2));
    enterBoth(t);
    assert.ok(!being(b).inHands.some((one) => one.serial === held.serial), 'the bow is put away');
    assert.ok(s.clilocs(b).includes(1115996), 'The rules prohibit the use of ranged weapons!');
    const rules = api()
      .status()
      .arenas.find((one) => one.key === 'haven')!.duel!.rules;
    assert.deepEqual([rules.ranged, rules.fields, rules.potions], [false, false, 'none']);
    const engine = being(a).engine;
    const potion = being(a).give('heal potion', 1)!;
    assert.equal(engine.forbidden('use', being(a), potion) !== undefined, true, 'no potion opens');
    assert.equal(engine.forbidden('cast', being(a), 'Fire Field'), '#1010391');
    assert.equal(engine.forbidden('cast', being(a), 'Recall'), 'You cannot travel from here.');
    assert.equal(engine.forbidden('cast', being(a), 'Magic Arrow'), undefined);
    const bow = being(a).give('bow', 1)!;
    assert.equal(engine.forbidden('equip', being(a), bow), '#1115996');
    // Ten minutes on, nobody has won: a draw, and nobody's rating moves.
    tick(10 * 60);
    assert.ok(s.clilocs(a).includes(1115965));
    assert.deepEqual(api().statsOf(being(a)).team, [0, 0, 1]);
    assert.deepEqual(api().statsOf(being(b)).team, [0, 0, 1]);
    assert.deepEqual(
      api()
        .status()
        .arenas.find((one) => one.key === 'haven')!.rankings.team,
      [],
    );
  });

  test('a private session: the invited must accept invitations, and enter by the details window', async () => {
    const { s, api, person, press, useStone, being, has } = await arenas();
    api().staff({ act: 'raise' });
    const a = person(1, 'Ava');
    const b = person(2, 'Bram');
    useStone(a);
    press(a, 1);
    press(a, 2); // room: private
    press(a, 50);
    press(a, 3); // Invite a duelist
    s.pick(a, b);
    assert.equal(s.clilocs(a).at(-1), 1116157, 'The player is not accepting invitations.');
    const stats = api().statsOf(being(b));
    being(b).save('arenaStats', { ...stats, ignoreInvites: false });
    press(a, 3);
    s.pick(a, b);
    assert.ok(s.clilocs(a).includes(1116152), 'You have sent the invitation to the player.');
    assert.equal(s.clilocs(b).at(-1), 1116212, 'You have been invited to a duel.');
    assert.ok(has(b));
    press(b, 1); // ENTRY
    assert.equal(s.clilocs(b).at(-1), 1115955);
    const session = api()
      .status()
      .arenas.find((one) => one.key === 'haven')!.pending[0]!;
    assert.deepEqual(
      session.teams.map((team) => team.map((one) => one.name)),
      [['Ava'], ['Bram']],
    );
    // The host bans Bram: Bram is out of it, and may not be invited again.
    press(a, 101); // ban the second
    press(a, 1, CONFIRM);
    assert.ok(s.clilocs(a).includes(1115951), 'You have banned the specified participant.');
    assert.deepEqual(
      api()
        .status()
        .arenas.find((one) => one.key === 'haven')!
        .pending[0]!.teams.flat()
        .map((one) => one.name),
      ['Ava'],
    );
  });

  test('the guarded ground about a raised arena; the manager keeps a stable', async () => {
    const { s, api, being, person, at } = await arenas();
    const a = person(1, 'Ava');
    const lost = arenaNamed('lost-lands-felucca')!;
    at(a, lost.stone.x, lost.stone.y + 1, 0);
    assert.equal(api().guards(being(a)), false, 'not until raised');
    api().staff({ act: 'raise' });
    assert.equal(api().guards(being(a)), true);
    at(a, lost.guarded.x - 5, lost.guarded.y, 0);
    assert.equal(api().guards(being(a)), false);
    // The manager: "stable" near her asks for the pet.
    at(a, HAVEN.manager.x + 1, HAVEN.manager.y);
    s.npcs.spawn('arenamanager', { map: 1, x: HAVEN.manager.x, y: HAVEN.manager.y, z: 0 }, 0);
    being(a).give('gold', 100);
    s.say(a, 'stable');
    assert.equal(s.clilocs(a).at(-1), 1042558, 'the trainer’s words for stabling');
  });

  test('staff call off a duel under way, and clear the rankings', async () => {
    const t = await duelAtGate();
    const { s, api, a } = t;
    const gate = api()
      .status()
      .arenas.find((one) => one.key === 'haven')!.duel!.gate!;
    assert.equal(api().staff({ act: 'cancel', arena: 'haven' }), 'Called off 1 duel at Haven.');
    assert.ok(s.clilocs(a).includes(1115947), 'The session owner has canceled the duel.');
    assert.equal(
      api()
        .status()
        .arenas.find((one) => one.key === 'haven')!.duel,
      null,
    );
    assert.equal(s.world.items.get(gate), undefined, 'the gate is gone');
    assert.equal(api().staff({ act: 'reset', arena: 'haven' }), 'Cleared the rankings of Haven.');
  });
});

test("no creature of a spawner about it is put on an arena's floor (Haven's: the land's spawn covers it)", async () => {
  for (const era of ['hs', 'tol'] as const) {
    const s = scene();
    for (const id of [0, 1]) s.world.maps.set(id, { ...DEFAULT_MAPS[id]!, tiles: undefined });
    s.world.setEra(era, { by: 'a test', backup: null });
    await s.scripts.load(null);
    const floor = HAVEN.floor;
    // A spawner over the floor and a little beyond it, at the floor's middle.
    const spawner = s.world.addSpawner({
      kind: 'chicken',
      count: 30,
      map: HAVEN.map,
      x: floor.x + Math.floor(floor.width / 2),
      y: floor.y + Math.floor(floor.height / 2),
      z: 0,
      range: 16,
      respawnSeconds: 30,
      spec: { minDelay: 1, maxDelay: 1 },
    });
    s.clock.advance(60_000);
    const out = [...s.world.mobiles.values()].filter((m) => m.npc?.spawner === spawner.id);
    assert.ok(out.length > 0, `${era}: some were put out`);
    const onFloor = out.filter((m) => within(floor, m.x, m.y));
    assert.deepEqual(
      onFloor.map((m) => `${m.x},${m.y}`),
      [],
      `${era}: none on the floor`,
    );
  }
});

test('before High Seas there is no arena, and a spawn there is as it was', async () => {
  const s = scene();
  for (const id of [0, 1]) s.world.maps.set(id, { ...DEFAULT_MAPS[id]!, tiles: undefined });
  s.world.setEra('sa', { by: 'a test', backup: null });
  await s.scripts.load(null);
  const floor = HAVEN.floor;
  const spawner = s.world.addSpawner({
    kind: 'chicken',
    count: 30,
    map: HAVEN.map,
    x: floor.x + Math.floor(floor.width / 2),
    y: floor.y + Math.floor(floor.height / 2),
    z: 0,
    range: 16,
    respawnSeconds: 30,
    spec: { minDelay: 1, maxDelay: 1 },
  });
  s.clock.advance(60_000);
  const out = [...s.world.mobiles.values()].filter((m) => m.npc?.spawner === spawner.id);
  assert.ok(
    out.some((m) => within(floor, m.x, m.y)),
    'some on what is later the floor',
  );
});
