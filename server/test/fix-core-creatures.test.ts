import assert from 'node:assert/strict';
import { inflateSync } from 'node:zlib';
import { describe, test } from 'node:test';
import { PacketReader, PacketWriter } from '@uojs/protocol';
import { fireBreath, mageChoice } from '../src/scripting/abilities.ts';
import type { Being, Creature } from '../src/scripting/index.ts';
import { buildHandlers } from '../src/network/handlers/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { scene, withLuck } from './support/scene.ts';

/** A caster with so much mana and Magery, in an era before Stygian Abyss. */
function caster(mana: number, magery = 100): Creature {
  return {
    mana,
    skill: (name: string) => (name === 'Magery' ? magery : 0),
    statMod: () => 0,
    masterSerial: undefined,
    engine: { era: { atLeast: () => false } },
  } as unknown as Creature;
}
const foe = { poisoned: false } as unknown as Being;

describe('fix core: how casting creatures choose', () => {
  test('of fifteen turns the first two poison, and harm is drawn among what it can cast', () => {
    assert.deepEqual(
      withLuck(0, () => mageChoice(caster(100), foe)),
      ['Poison', false],
    );
    // The last turn harms: with mana for the eighth circle, any of eight harmful spells.
    assert.deepEqual(
      withLuck(0.99, () => mageChoice(caster(100), foe)),
      ['Flame Strike', false],
    );
    // With mana only for the third circle, the strongest it may throw is Fireball.
    assert.deepEqual(
      withLuck(0.99, () => mageChoice(caster(10), foe)),
      ['Fireball', false],
    );
    // The same roll draws among more or fewer by what it can cast: the fifth of eight, the second of three.
    assert.equal(withLuck(0.5, () => mageChoice(caster(100), foe))[0], 'Mind Blast');
    assert.equal(withLuck(0.5, () => mageChoice(caster(10), foe))[0], 'Harm');
  });

  test('Magery bars a circle before Stygian Abyss', () => {
    // Forty Magery reaches the fourth circle (100/7*4-20 = 37) but not the fifth.
    assert.equal(withLuck(0.99, () => mageChoice(caster(100, 40), foe))[0], 'Lightning');
  });
});

describe("fix core: the game's fire breath", () => {
  function dragon(aos: boolean) {
    const later: (() => void)[] = [];
    const harmed: { amount: number; fire: number }[] = [];
    const sounds: number[] = [];
    let mana = 100;
    const self = {
      hits: 1000,
      get mana() {
        return mana;
      },
      setMana: (value: number) => void (mana = value),
      data: {} as Record<string, unknown>,
      hidden: false,
      natural: { sounds: { anger: 0x16b } },
      distanceTo: () => 5,
      canSee: () => true,
      lineTo: () => true,
      animate: () => undefined,
      sound: (id: number) => void sounds.push(id),
      shoot: () => undefined,
      engine: {
        now: () => 100,
        era: { atLeast: () => aos },
        harmed: () => undefined,
        later: (_seconds: number, run: () => void) => void later.push(run),
        service: () => ({
          harm: (_victim: unknown, amount: number, kinds: { fire: number }) =>
            void harmed.push({ amount, fire: kinds.fire }),
        }),
      },
    } as unknown as Creature;
    const victim = { gone: false, dead: false } as unknown as Being;
    return { self, victim, later, harmed, sounds, mana: () => mana };
  }

  for (const [aos, damage] of [
    [false, 50],
    [true, 160],
  ] as const) {
    test(`a breath is fire, its strength from the breather's hits (${aos ? 'AOS' : 'pre-AOS'})`, () => {
      const d = dragon(aos);
      fireBreath().think!(d.self, d.victim);
      assert.equal(d.mana(), 70, 'thirty mana');
      assert.deepEqual(d.sounds, [0x16b], 'its angry cry first');
      // It breathes after a moment, and the fire lands a moment after that.
      d.later.shift()!();
      d.later.shift()!();
      assert.deepEqual(d.harmed, [{ amount: damage, fire: 100 }]);
      // Not again until thirty to forty-five seconds have passed.
      fireBreath().think!(d.self, d.victim);
      assert.equal(d.mana(), 70);
    });
  }
});

/** The text of the gump packet a mobile was last sent, compressed or not. */
function lastGumpText(s: ReturnType<typeof scene>, who: Mobile): string {
  const compressed = s.packets(who, 0xdd).at(-1);
  if (compressed) {
    const length = compressed.readUInt32BE(19);
    return inflateSync(compressed.subarray(27, 27 + length - 4)).toString('latin1');
  }
  return (s.packets(who, 0xb0).at(-1) ?? Buffer.alloc(0)).toString('latin1');
}

describe("fix core: the client's resurrection window", () => {
  test("a healer's offer is the client's window, its message the healer's, and CONTINUE brings back", async () => {
    const s = scene();
    await s.scripts.load(null);
    const ghost = s.person(0x100, 'Ghost', 30, 30);
    const healer = s.npcs.spawn('orc', { map: 0, x: 31, y: 30, z: 0 }, 0)!;
    let raised = 0;
    s.scripts.engine.offerResurrection(s.scripts.being(healer), s.scripts.being(ghost), () => {
      raised++;
    });
    const text = lastGumpText(s, ghost);
    assert.match(text, /resizepic 0 0 2600 400 350/);
    assert.match(text, /xmfhtmlgump 0 20 400 35 1011022/);
    assert.match(text, /1011025/, "the healer's words");
    const [serial, open] = [...ghost.gumps.entries()].at(-1)!;
    s.answer(ghost, serial, open.typeId, 1);
    assert.equal(raised, 1);
  });

  test("a healer who asks a fee: the client's priced window, declining told so", async () => {
    const s = scene();
    await s.scripts.load(null);
    const ghost = s.person(0x101, 'Ghost', 30, 30);
    const healer = s.npcs.spawn('orc', { map: 0, x: 31, y: 30, z: 0 }, 0)!;
    let raised = 0;
    s.scripts.engine.offerResurrection(
      s.scripts.being(healer),
      s.scripts.being(ghost),
      () => void raised++,
      { price: 300 },
    );
    const text = lastGumpText(s, ghost);
    assert.match(text, /noclose/);
    assert.match(text, /1060017/);
    const [serial, open] = [...ghost.gumps.entries()].at(-1)!;
    s.answer(ghost, serial, open.typeId, 2);
    assert.equal(raised, 0);
    assert.ok(s.clilocs(ghost).includes(1060019));
  });
});

describe('fix core: hit points from strength', () => {
  for (const [era, expected] of [
    ['lbr', 90],
    ['aos', 85],
  ] as const) {
    test(`a strength buff of ten: ${expected} hit points (${era})`, async () => {
      const s = scene();
      s.world.setEra(era as EraKey, { by: 'a test', backup: null });
      await s.scripts.load(null);
      const amy = s.person(0x102, 'Amy', 30, 30);
      const being = s.scripts.being(amy);
      being.setStatMod('str', 'buff', 10);
      being.recomputeStats();
      assert.equal(amy.hitsMax, expected);
    });
  }
});

describe('fix core: one character of an account at a time', () => {
  test('another of the account cannot be played while one lingers in the world', async () => {
    const s = scene();
    await s.scripts.load(null);
    const lingering = s.person(0x103, 'First', 30, 30);
    const second = s.person(0x104, 'Second', 32, 30);
    s.world.remove?.(second);
    const sent: Buffer[] = [];
    const conn = {
      mobile: undefined,
      account: { username: 'shared', characters: [lingering.serial, second.serial] },
      ctx: { world: s.world, scripts: s.scripts },
      send: (packet: Buffer) => void sent.push(packet),
    };
    const play = new PacketWriter(0x5d, 73);
    play.u32(0xedededed).ascii('Second', 30).u16(0).u32(0).u32(0).u32(0);
    for (let i = 0; i < 16; i++) play.u8(0);
    play.u32(1).u32(0x7f000001);
    void buildHandlers()
      .get(0x5d)!
      .handle(conn as never, new PacketReader(play.finish(), 1));
    const popup = sent.find((p) => p[0] === 0x53);
    assert.ok(popup, 'told another character is in the world');
    assert.equal(popup[1], 5);
    assert.equal(conn.mobile, undefined, 'not let in');
  });
});
