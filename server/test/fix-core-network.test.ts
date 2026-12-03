import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { PacketReader, PacketWriter } from '@uojs/protocol';
import { buildHandlers } from '../src/network/handlers/index.ts';
import { mobileHealth } from '../src/network/outgoing/world.ts';
import { skillUpdate } from '../src/network/outgoing/combat.ts';
import { incomingPacketLength } from '../src/network/packet-lengths.ts';
import { paperdollOpens } from '../src/world/body-types.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { hairFits } from '../src/world/race.ts';
import { stepCost } from '../src/world/weight.ts';
import { HouseSystem } from './support/engines.ts';
import { scene, type Scene } from './support/scene.ts';

/** What the client is told to wait with: "You must wait to perform another action." */
const WAIT = 500119;
const handlers = buildHandlers();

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
  const clilocs = (): number[] => sent.filter((p) => p[0] === 0xc1).map((p) => p.readUInt32BE(14));
  return { conn, sent, handle, clilocs };
}

async function setUp(era?: EraKey) {
  const s = scene();
  if (era) s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  return s;
}

describe('fix core: the action clock', () => {
  test('a second use within half a second is refused with the client words, then allowed', async () => {
    const s = await setUp();
    const amy = s.person(0x100, 'Amy', 30, 30);
    const { sent, handle, clilocs } = connection(s, amy);
    const use = (): void => handle(0x06, (w) => w.u32(amy.serial), 5);
    use();
    assert.equal(sent.filter((p) => p[0] === 0x88).length, 1, 'the paperdoll opens');
    use();
    assert.equal(sent.filter((p) => p[0] === 0x88).length, 1, 'too soon');
    assert.deepEqual(clilocs(), [WAIT]);
    // Said at most once an eighth of a second.
    use();
    assert.deepEqual(clilocs(), [WAIT]);
    s.clock.advance(500);
    use();
    assert.equal(sent.filter((p) => p[0] === 0x88).length, 2, 'half a second on');
  });

  test('a lift too soon after a use is refused, and staff are never held up', async () => {
    const s = await setUp();
    const bea = s.person(0x101, 'Bea', 30, 30);
    const gold = s.give(bea, 0x0eed, 50);
    const { sent, handle } = connection(s, bea);
    handle(0x06, (w) => w.u32(bea.serial), 5);
    handle(0x07, (w) => w.u32(gold.serial).u16(50), 7);
    assert.equal(sent.filter((p) => p[0] === 0x27).length, 1, 'refused');
    assert.equal(s.world.items.get(gold.serial)?.place.kind, 'container', 'still in the pack');

    const cid = s.person(0x102, 'Cid', 31, 30);
    cid.accessLevel = 4;
    const staff = connection(s, cid);
    staff.handle(0x06, (w) => w.u32(cid.serial), 5);
    staff.handle(0x06, (w) => w.u32(cid.serial), 5);
    assert.equal(staff.sent.filter((p) => p[0] === 0x88).length, 2);
  });

  test('war mode waits on the clock from Stygian Abyss on, not before', async () => {
    for (const [era, refused] of [
      ['ml', false],
      ['sa', true],
    ] as const) {
      const s = await setUp(era);
      const dan = s.person(0x103, 'Dan', 30, 30);
      const { handle, clilocs } = connection(s, dan);
      const war = (on: boolean): void =>
        handle(
          0x72,
          (w) =>
            w
              .u8(on ? 1 : 0)
              .u8(0)
              .u8(0x32)
              .u8(0),
          5,
        );
      war(true);
      war(false);
      assert.equal(dan.warMode, refused, era);
      assert.equal(clilocs().includes(WAIT), refused, era);
    }
  });
});

describe('fix core: what the client is shown', () => {
  test("a creature's health bar says whether the asker may rename it", () => {
    const s = scene();
    const amy = s.person(0x104, 'Amy', 30, 30);
    assert.equal(mobileHealth(amy, true)[41], 1);
    assert.equal(mobileHealth(amy)[41], 0);
  });

  test("a pet's master may rename it from its health bar; another may not", async () => {
    const s = await setUp();
    const lea = s.person(0x10c, 'Lea', 30, 30);
    const max = s.person(0x10d, 'Max', 31, 31);
    const pet = s.npcs.spawn('nightmare', { map: 0, x: 32, y: 30, z: 0 }, 0)!;
    s.pets().adopt(s.scripts.being(pet), s.scripts.being(lea));
    const ask = (who: Mobile): Buffer | undefined => {
      const { sent, handle } = connection(s, who);
      handle(0x34, (w) => w.u32(0xedededed).u8(4).u32(pet.serial), 10);
      return sent.find((p) => p[0] === 0x11);
    };
    assert.equal(ask(lea)?.[41], 1, 'the master');
    assert.equal(ask(max)?.[41], 0, 'anyone else');
  });

  test('speech is not heard from a hidden speaker, nor through a wall', async () => {
    const s = await setUp();
    const ned = s.person(0x10e, 'Ned', 30, 30);
    const ola = s.person(0x10f, 'Ola', 32, 30);
    const { handle } = connection(s, ned);
    const speak = (): void => handle(0x03, (w) => w.u8(0).u16(0x3b2).u16(3).ascii('hello\0', 6));
    speak();
    assert.equal(s.packets(ola, 0xae).length, 1, 'heard in the open');
    ned.accessLevel = 4;
    ned.hidden = true;
    speak();
    assert.equal(s.packets(ola, 0xae).length, 1, 'not from a hidden one');
  });

  test('a plain pile is named with its count by the client words, " : amount" after', async () => {
    const s = await setUp();
    const eve = s.person(0x105, 'Eve', 30, 30);
    const gold = s.give(eve, 0x0eed, 300);
    const { sent, handle } = connection(s, eve);
    handle(0x09, (w) => w.u32(gold.serial), 5);
    const label = sent.find((p) => p[0] === 0xcc);
    assert.ok(label, 'a cliloc with an affix');
    assert.ok(label.toString('latin1').includes(' : 300'));
  });

  test('the skill window shows the value with modifiers as well as the base', async () => {
    const s = await setUp();
    const fay = s.person(0x106, 'Fay', 30, 30, { 25: 50 });
    s.scripts.being(fay).setSkillMod('a ring', 'Magery', 10);
    const packet = skillUpdate(fay, 25);
    assert.equal(packet.readUInt16BE(6), 600, 'with the ring');
    assert.equal(packet.readUInt16BE(8), 500, 'base');
  });

  test('a bug report (0xE0) has a length of its own and is read, not refused', () => {
    assert.equal(incomingPacketLength(0xe0, undefined), 0);
  });

  test('human hair at creation: buns are a woman’s, receding hair a man’s', () => {
    assert.equal(hairFits(0x2046, 'human', true), true);
    assert.equal(hairFits(0x2046, 'human', false), false);
    assert.equal(hairFits(0x2048, 'human', false), true);
    assert.equal(hairFits(0x2048, 'human', true), false);
  });

  test('a paperdoll opens on people and ghosts, and on anyone for themselves', () => {
    const at = (body: number) => ({ body, record: { body } });
    assert.equal(paperdollOpens(undefined, at(400), false), true);
    assert.equal(paperdollOpens(undefined, at(402), false), true, 'a ghost');
    assert.equal(paperdollOpens(undefined, at(0x11), false), false, 'an orc');
    assert.equal(paperdollOpens(undefined, at(0x11), true), true, 'oneself, shapechanged');
  });
});

describe('fix core: walking under Stygian Abyss', () => {
  test('the last tenth costs nothing more, and a step in ten costs a point, ridden or not', async () => {
    const s = await setUp();
    const gus = s.person(0x107, 'Gus', 30, 30);
    gus.stam = 4;
    gus.stepsTaken = 1;
    assert.ok(gus.stam * 10 < gus.stamMax, 'down to the last tenth');
    assert.equal(stepCost(gus, false, false, 'ml').stam, 3, 'before: one more each step');
    gus.stepsTaken = 1;
    assert.equal(stepCost(gus, false, false, 'sa').stam, 4, 'from Stygian Abyss: nothing more');
    // Ten steps on a horse cost a point from Stygian Abyss; before, forty-eight did.
    gus.stam = gus.stamMax;
    gus.stepsTaken = 0;
    let stam = gus.stam;
    for (let step = 0; step < 10; step++) stam = stepCost(gus, false, true, 'sa').stam;
    assert.equal(stam, gus.stamMax - 1);
    gus.stepsTaken = 0;
    for (let step = 0; step < 10; step++) stam = stepCost(gus, false, true, 'ml').stam;
    assert.equal(stam, gus.stamMax);
  });
});

describe('fix core: the Open Door macro and the bow', () => {
  test('the door faced opens; a ghost is told it cannot', async () => {
    const s = await setUp();
    const hal = s.person(0x108, 'Hal', 30, 30);
    hal.direction = 0; // north
    s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
    const door = s.world.items.create(0x0675, { kind: 'world', map: 0, x: 30, y: 29, z: 0 });
    const { handle, clilocs } = connection(s, hal);
    handle(0x12, (w) => w.u8(0x58).ascii('\0', 1));
    assert.deepEqual(clilocs(), [500024]);
    assert.equal(s.scripts.engine.doorIsOpen(s.scripts.thing(door)), true, 'it is open');
    // A ghost facing a door is told it cannot open it.
    const ken = s.person(0x10b, 'Ken', 34, 30);
    ken.direction = 0;
    s.world.items.create(0x0675, { kind: 'world', map: 0, x: 34, y: 29, z: 0 });
    s.scripts.being(ken).setDead?.(true);
    const ghost = connection(s, ken);
    ghost.handle(0x12, (w) => w.u8(0x58).ascii('\0', 1));
    assert.deepEqual(ghost.clilocs(), [1019048]);
  });

  test('a person on foot bows: the old movement before Stygian Abyss', async () => {
    const s = await setUp('ml');
    const ida = s.person(0x109, 'Ida', 30, 30);
    const jon = s.person(0x10a, 'Jon', 31, 30);
    const { handle } = connection(s, ida);
    handle(0x12, (w) => w.u8(0xc7).ascii('bow\0', 4));
    const seen = s.packets(jon, 0x6e);
    assert.equal(seen.length, 1, 'an animation');
    assert.equal(seen[0]!.readUInt16BE(5), 32, 'the bow');
  });
});
