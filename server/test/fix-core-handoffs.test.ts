import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { PacketReader, PacketWriter, clientVersion } from '@uojs/protocol';
import { creature, item } from '../src/scripting/api.ts';
import { buildHandlers } from '../src/network/handlers/index.ts';
import { equipmentInfo } from '../src/network/outgoing/items.ts';
import type { EraKey } from '../src/world/eras.ts';
import { containerGump, containerGumpFor } from '../src/world/item-traits.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SkillLock, antiMacroOn } from '../src/world/skills.ts';
import { scene, type Scene } from './support/scene.ts';
import { testRoles } from './support/roles.ts';

const handlers = buildHandlers();
const HIDING = 21;
const ANATOMY = 1;
const MAGERY = 25;

/** A fake connection for a mobile, keeping what it is sent. */
function connection(s: Scene, mobile: Mobile) {
  const sent: Buffer[] = [];
  const conn = {
    mobile,
    account: 'tester',
    version: undefined,
    ctx: {
      world: s.world,
      scripts: s.scripts,
      loop: s.loop,
      magic: s.magic,
      skills: s.skills,
      combat: s.combat,
      houses: { houseOfFitting: () => undefined },
    },
    send: (packet: Buffer) => void sent.push(packet),
  };
  const handle = (id: number, body: (w: PacketWriter) => void, length?: number): void => {
    const w = length === undefined ? new PacketWriter(id) : new PacketWriter(id, length);
    body(w);
    void handlers
      .get(id)!
      .handle(conn as never, new PacketReader(w.finish(), length === undefined ? 3 : 1));
  };
  return { sent, handle };
}

async function setUp(era: EraKey, kinds: Parameters<Scene['scripts']['builtin']>[0][] = []) {
  const s = scene();
  s.world.setEra(era, { by: 'a test', backup: null });
  for (const kind of kinds) s.scripts.builtin(kind);
  await s.scripts.load(null);
  return s;
}

/** Runs `body` with every roll coming up 0: every chance comes off, every gain roll passes. */
function rollingLow<T>(body: () => T): T {
  const random = Math.random;
  Math.random = () => 0;
  try {
    return body();
  } finally {
    Math.random = random;
  }
}

describe('fix core: single-click labels', () => {
  test('a kind may give several labels, one above the next, knowing who looked', async () => {
    const s = await setUp('uor', [
      item('two-line sign', {
        graphic: 0x3ff0,
        onLook: (_thing, viewer) => [
          `This house is like new, ${viewer?.name ?? 'nobody'}.`,
          { cliloc: 1061639, args: 'Villa' },
        ],
      }),
    ]);
    const amy = s.person(0x100, 'Amy', 30, 30);
    const sign = s.scripts.createItem('two-line sign', {
      kind: 'world',
      map: 0,
      x: 31,
      y: 30,
      z: 0,
    })!;
    const { sent, handle } = connection(s, amy);
    handle(0x09, (w) => w.u32(sign.serial), 5);
    const labels = sent.filter((p) => p[0] === 0xae || p[0] === 0xc1);
    assert.equal(labels.length, 2, 'two labels');
    assert.equal(labels[0]![0], 0xae, 'the words first');
    assert.ok(labels[0]!.includes(Buffer.from('This house is like new, Amy.', 'utf16le').swap16()));
    assert.equal(labels[1]![0], 0xc1);
    assert.equal(labels[1]!.readUInt32BE(14), 1061639);
    // Several come back as a list.
    assert.equal(Array.isArray(s.scripts.looks(sign, amy)), true);
  });

  test('before Age of Shadows an instrument may show its slayer as the game did, as equipment info', async () => {
    const s = await setUp('uor', [
      item('slayer lute', {
        graphic: 0x3ff1,
        onLook: () => ({
          equipment: { name: 1020000 + 0x0eb3, attributes: [{ cliloc: 1060479 }] },
        }),
      }),
    ]);
    const bea = s.person(0x101, 'Bea', 30, 30);
    const lute = s.scripts.createItem('slayer lute', {
      kind: 'world',
      map: 0,
      x: 30,
      y: 31,
      z: 0,
    })!;
    const { sent, handle } = connection(s, bea);
    handle(0x09, (w) => w.u32(lute.serial), 5);
    const info = sent.find((p) => p[0] === 0xbf && p.readUInt16BE(3) === 0x10);
    assert.ok(info, 'the equipment info is sent');
    assert.deepEqual(
      info,
      equipmentInfo(lute.serial, { name: 1020000 + 0x0eb3, attributes: [{ cliloc: 1060479 }] }),
    );
    // Serial, name, then the slayer with no charges (-1), and the end (-1).
    assert.equal(info.readUInt32BE(5), lute.serial);
    assert.equal(info.readUInt32BE(9), 1020000 + 0x0eb3);
    assert.equal(info.readUInt32BE(13), 1060479);
    assert.equal(info.readInt16BE(17), -1);
    assert.equal(info.readInt32BE(19), -1);
    assert.equal(info.length, 23);
  });

  test('equipment info carries the maker and "Unidentified" as the client reads them', () => {
    const packet = equipmentInfo(0x40000001, { name: 1041000, crafter: 'Pat', unidentified: true });
    assert.equal(packet.readInt32BE(13), -3);
    assert.equal(packet.readUInt16BE(17), 3);
    assert.equal(packet.toString('latin1', 19, 22), 'Pat');
    assert.equal(packet.readInt32BE(22), -4);
    assert.equal(packet.readInt32BE(26), -1);
  });
});

describe('fix core: the soulstone vessel opens as its own window', () => {
  test('for a client that has the window, and as a backpack for an older one', () => {
    assert.equal(containerGumpFor(0xa73f, clientVersion(7, 0, 98, 3)), 0x9d54);
    assert.equal(containerGumpFor(0xa73f, clientVersion(7, 0, 114, 0)), 0x9d54);
    assert.equal(containerGumpFor(0xa73f, clientVersion(7, 0, 98, 2)), 0x3c);
    assert.equal(containerGumpFor(0xa73f, undefined), 0x3c);
    assert.equal(containerGump(0xa73f), 0x3c);
    // Nothing else changes by client.
    assert.equal(containerGumpFor(0x0e75, clientVersion(7, 0, 114, 0)), containerGump(0x0e75));
  });
});

describe('fix core: the anti-macro rule', () => {
  test("before Mondain's Legacy: three gains from one spot, then none until five minutes pass or they move", async () => {
    const s = await setUp('uor');
    assert.equal(antiMacroOn(s.world), true);
    const cy = s.person(0x102, 'Cy', 30, 30, { [HIDING]: 50 });
    const hider = s.scripts.being(cy);
    const hide = (): number =>
      rollingLow(() => {
        const was = cy.skills[HIDING]!;
        hider.checkSkill('Hiding', 0.5);
        return cy.skills[HIDING]! - was;
      });
    assert.deepEqual([hide(), hide(), hide(), hide()], [1, 1, 1, 0]);
    // Another block of five tiles is another spot.
    cy.x = 35;
    assert.equal(hide(), 1);
    cy.x = 30;
    assert.equal(hide(), 0, 'still remembered');
    s.clock.advance(5 * 60 * 1000);
    assert.equal(hide(), 1, 'five minutes with no use there');
  });

  test('by target: three gains from one creature, but others still teach', async () => {
    const s = await setUp('t2a');
    const dee = s.person(0x103, 'Dee', 30, 30, { [ANATOMY]: 50 });
    const one = s.person(0x104, 'One', 31, 30);
    const two = s.person(0x105, 'Two', 31, 31);
    const doctor = s.scripts.being(dee);
    const look = (at: Mobile): number =>
      rollingLow(() => {
        const was = dee.skills[ANATOMY]!;
        doctor.checkSkill('Anatomy', 0.5, s.scripts.being(at));
        return dee.skills[ANATOMY]! - was;
      });
    assert.deepEqual([look(one), look(one), look(one), look(one)], [1, 1, 1, 0]);
    assert.deepEqual([look(two), look(two)], [1, 1]);
  });

  test("not from Mondain's Legacy, unless the shard says; never for staff, a beginner or a skill it does not watch", async () => {
    const s = await setUp('ml');
    assert.equal(antiMacroOn(s.world), false);
    const eve = s.person(0x106, 'Eve', 30, 30, { [HIDING]: 50 });
    const gains = (who: Mobile, skill: string, id: number, times: number): number =>
      rollingLow(() => {
        const was = who.skills[id]!;
        for (let i = 0; i < times; i++) s.scripts.being(who).checkSkill(skill, 0.5);
        return who.skills[id]! - was;
      });
    assert.equal(gains(eve, 'Hiding', HIDING, 5), 5);
    s.world.services.set('anti-macro', { on: () => true });
    assert.equal(antiMacroOn(s.world), true);
    const fay = s.person(0x107, 'Fay', 40, 40, { [HIDING]: 50, 40: 50 });
    assert.equal(gains(fay, 'Hiding', HIDING, 5), 3);
    assert.equal(gains(fay, 'Swordsmanship', 40, 5), 5, 'a weapon skill is not watched');
    const gil = s.person(0x108, 'Gil', 50, 50, { [HIDING]: 50 });
    gil.accessLevel = 2;
    assert.equal(gains(gil, 'Hiding', HIDING, 5), 5, 'staff');
    const hal = s.person(0x109, 'Hal', 60, 60, { [HIDING]: 5 });
    assert.ok(gains(hal, 'Hiding', HIDING, 5) >= 5, 'below 10.0 a skill rises whatever the rule');
  });
});

describe('fix core: skills set to fall', () => {
  for (const era of ['uor', 'ml'] as const) {
    test(`${era}: one set to fall gives up points only once the total is at the cap`, async () => {
      const s = await setUp(era);
      // Below the cap: nothing falls.
      const ida = s.person(0x10a, 'Ida', 30, 30, { [HIDING]: 50, [MAGERY]: 100 });
      ida.skillLocks[MAGERY] = SkillLock.down;
      rollingLow(() => s.scripts.being(ida).checkSkill('Hiding', 0.5));
      assert.deepEqual([ida.skills[HIDING], ida.skills[MAGERY]], [501, 1000]);
      // At the cap: Magery gives up the tenth Hiding gains.
      const jo = s.person(0x10b, 'Jo', 40, 40, {
        [HIDING]: 50,
        [MAGERY]: 100,
        40: 100,
        27: 100,
        [ANATOMY]: 100,
        17: 100,
        5: 100,
        43: 49.9,
      });
      jo.skillLocks[MAGERY] = SkillLock.down;
      rollingLow(() => s.scripts.being(jo).checkSkill('Hiding', 0.5));
      assert.deepEqual(
        [jo.skills[HIDING], jo.skills[MAGERY]],
        [501, 1000],
        'up to the cap, nothing falls',
      );
      rollingLow(() => s.scripts.being(jo).checkSkill('Hiding', 0.5));
      assert.deepEqual([jo.skills[HIDING], jo.skills[MAGERY]], [502, 999], 'past it, Magery falls');
    });
  }
});

describe('fix core: scripting', () => {
  test('a kind of its own with no use of its own is used as the plain thing of its graphic', async () => {
    const s = await setUp('uor', [
      item('plain gadget', {
        graphic: 0x3ff2,
        everyOne: true,
        onUse: (thing) => thing.set('used', true),
      }),
      item('named gadget', { graphic: 0x3ff2 }),
    ]);
    const kim = s.person(0x10c, 'Kim', 30, 30);
    const pack = s.world.items.equippedOn(kim.serial, 21)!;
    const gadget = s.scripts.createItem('named gadget', {
      kind: 'container',
      parent: pack.serial,
      x: 1,
      y: 1,
    })!;
    assert.equal(s.scripts.use(kim, gadget), true);
    assert.equal(s.scripts.thing(gadget).data['used'], true);
  });

  test('who may rename a creature: staff, its master out of jail, and whom its kind lets', async () => {
    const s = await setUp('ml', [
      creature('fussy parrot', {
        name: 'a parrot',
        bodies: [0x340],
        hits: [10, 10],
        damage: [1, 1],
        wrestling: 1,
        mayRename: (_self, by) => by.name === 'Lee',
      }),
    ]);
    const lee = s.person(0x10d, 'Lee', 30, 30);
    const max = s.person(0x10e, 'Max', 30, 31);
    const parrot = s.npcs.spawn('fussyparrot', { map: 0, x: 31, y: 30, z: 0 }, 0)!;
    const being = (m: Mobile) => s.scripts.being(m);
    assert.equal(being(lee).mayRename(being(parrot)), true);
    assert.equal(being(max).mayRename(being(parrot)), false);
    max.accessLevel = 2;
    assert.equal(being(max).mayRename(being(parrot)), true, 'staff');
    assert.equal(being(max).mayRename(being(max)), false, 'never oneself');
  });

  test('a creature kind tells the ranges its resistances are drawn from', async () => {
    const s = await setUp('aos', [
      creature('resisting beast', {
        name: 'a beast',
        bodies: [0xe1],
        hits: [10, 10],
        damage: [1, 1],
        wrestling: 1,
        resists: { physical: [20, 30], fire: 50 },
      }),
    ]);
    const beast = s.npcs.spawn('resistingbeast', { map: 0, x: 31, y: 30, z: 0 }, 0)!;
    const ranges = s.scripts.being(beast).natural?.resists;
    assert.deepEqual(ranges?.physical, [20, 30]);
    assert.deepEqual(ranges?.fire, [50, 50]);
    assert.equal(ranges?.cold, undefined);
  });
});

describe('fix core: the admin API', () => {
  const setUpApi = async (era: EraKey = 'aos') => {
    const s = await setUp(era);
    const { buildApi } = await import('../src/admin/admin-api.ts');
    const api = buildApi({
      ctx: {
        world: s.world,
        scripts: s.scripts,
        npcs: s.npcs,
        combat: s.combat,
        accounts: { all: () => [], get: () => undefined },
        sessions: new Map(),
        roles: testRoles({}, undefined, 'admin'),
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
    const read = async (path: string, query: Record<string, string> = {}) =>
      (await api.reads[path]!('boss' as never, new URLSearchParams(query))) as Record<
        string,
        unknown
      >;
    const act = async (path: string, body: object) => {
      const answer = (await api.actions[path]!.run(body as never, 'boss')) as
        string | { message: string; data: Record<string, unknown> };
      return typeof answer === 'string' ? answer : answer.message;
    };
    return { s, read, act };
  };

  test('a character released from jail while logged out shows the release owed, and a thief whom they may attack', async () => {
    const { s, read, act } = await setUpApi();
    // A world as big as Britannia, where the jail is.
    s.world.maps.set(0, {
      id: 0,
      name: 'Felucca',
      fileIndex: 0,
      width: 7168,
      height: 4096,
      tiles: undefined,
    } as never);
    const nan = s.person(0x110, 'Nan', 30, 30);
    const oz = s.person(0x111, 'Oz', 31, 30);
    assert.equal(await act('/api/characters/jail', { serial: nan.serial }), 'Nan is jailed.');
    s.world.remove(nan);
    assert.equal(
      await act('/api/characters/jail', { serial: nan.serial, release: true }),
      'Nan is released, and will be let out of the jail at their next login.',
    );
    const shown = await read('/api/character', { serial: String(nan.serial) });
    assert.equal(shown['jailed'], null);
    assert.equal((shown['releaseOwed'] as { by: string }).by, 'boss');
    // A thief, perma-flagged to the one robbed.
    const law = s.world.services.get('law') as unknown as {
      permaFlag(t: unknown, v: unknown): void;
    };
    law.permaFlag(s.scripts.being(oz), s.scripts.being(s.person(0x112, 'Pip', 32, 30)));
    const thief = await read('/api/character', { serial: String(oz.serial) });
    assert.deepEqual(thief['permaFlaggedBy'], [{ serial: 0x112, name: 'Pip' }]);
    assert.equal(thief['releaseOwed'], null);
  });

  test("renaming an effect onto another's name is refused; onto a free one it moves", async () => {
    const { s, act } = await setUpApi();
    const definition = { pattern: { burst: 1 }, looks: [{ graphic: 0x376a }] };
    await act('/api/effects/save', { name: 'first', definition });
    await act('/api/effects/save', { name: 'second', definition });
    await assert.rejects(
      act('/api/effects/save', { name: 'second', renamedFrom: 'first', definition }),
      {
        status: 422,
      },
    );
    const names = () =>
      (s.world.services.get('effects') as unknown as { made(): { name: string }[] })
        .made()
        .map((one) => one.name)
        .sort();
    assert.deepEqual(names(), ['first', 'second']);
    assert.match(
      await act('/api/effects/save', { name: 'third', renamedFrom: 'first', definition }),
      /Renamed first to third/,
    );
    assert.deepEqual(names(), ['second', 'third']);
  });

  test('a saved effect the effects refuse to plan (too big, or faulty) is refused with 422, not a failure', async () => {
    const { read, act } = await setUpApi();
    await act('/api/effects/save', {
      name: 'rings',
      definition: { pattern: { disc: 2 }, looks: [{ graphic: 14089 }] },
    });
    assert.ok(await read('/api/effects/plan', { effect: 'rings' }));
    // The effects library refuses a named effect too big to play (a script's huge preset) with its own errors.
    const bridge = (
      globalThis as unknown as Record<symbol, { plan: (...args: unknown[]) => unknown }>
    )[Symbol.for('uojs.effects')]!;
    const plan = bridge.plan;
    class EffectTooBigError extends Error {}
    class DefinitionError extends Error {}
    try {
      bridge.plan = () => {
        throw new EffectTooBigError('it would make about 1,000,000 effects');
      };
      await assert.rejects(read('/api/effects/plan', { effect: 'rings' }), {
        status: 422,
        message: /1,000,000/,
      });
      bridge.plan = () => {
        throw new DefinitionError('.pattern.disc: is 40, more than the most, 30');
      };
      await assert.rejects(read('/api/effects/plan', { effect: 'rings' }), { status: 422 });
      // Anything else is still a failure of the server's.
      bridge.plan = () => {
        throw new TypeError('broken');
      };
      await assert.rejects(
        read('/api/effects/plan', { effect: 'rings' }),
        (error: { status?: number }) => error.status === undefined,
      );
    } finally {
      bridge.plan = plan;
    }
  });
});

describe('fix core: scripting, more', () => {
  test("a system's onDeath is given the body left", async () => {
    const seen: (number | undefined)[] = [];
    const { system } = await import('../src/scripting/api.ts');
    const s = await setUp('aos', [
      system('watches-deaths', ({ onDeath }) => {
        onDeath((_victim, _killer, corpse) => void seen.push(corpse?.serial));
      }),
    ]);
    const hunter = s.person(0x120, 'Hunter', 30, 30);
    const wolf = s.npcs.spawn('nightmare', { map: 0, x: 31, y: 30, z: 0 }, 0)!;
    s.combat.kill(wolf, hunter);
    assert.equal(seen.length, 1);
    assert.ok(
      seen[0] !== undefined && s.world.items.get(seen[0]),
      `the corpse, as laid: ${String(seen[0])}`,
    );
  });

  test('when one may next act is told, by the game clock', async () => {
    const s = await setUp('aos');
    const uma = s.person(0x121, 'Uma', 30, 30);
    const being = s.scripts.being(uma);
    assert.equal(being.actionReadyAt, 0);
    assert.equal(being.takeAction(), true);
    assert.equal(being.actionReadyAt, being.engine.now() + 0.5);
    uma.accessLevel = 2;
    assert.equal(being.actionReadyAt, 0, 'staff are never held up');
  });
});
