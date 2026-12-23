import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { PacketReader } from '@uojs/protocol';
import { magicHandlers } from '../src/network/handlers/magic.ts';
import type { Being } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { scene, withLuck } from './support/scene.ts';

/**
 * A wrestler's stun punch and disarm before Age of Shadows (game/combat/wrestling-moves.ts):
 * asked for by the client's macros, for fifteen stamina a swing, from Renaissance until Age of Shadows.
 */
const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const [WRESTLING, ANATOMY, ARMS_LORE] = ['Wrestling', 'Anatomy', 'Arms Lore'].map(skill) as [
  number,
  number,
  number,
];
const KATANA = 0x13ff;
const BUCKLER = 0x1b73;
const SPELLBOOK = 0x0efa;
const MASTER = { [WRESTLING]: 100, [ANATOMY]: 100, [ARMS_LORE]: 100 };

interface Moves {
  ready(who: Being): string | undefined;
}
interface Combat {
  attack(attacker: Being, target: Being): boolean;
  stop(who: Being): void;
}

async function ring(era: EraKey = 'uor') {
  const s = scene();
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const being = (mobile: Mobile): Being => s.scripts.being(mobile);
  const moves = s.world.services.get('wrestling-moves') as unknown as Moves | undefined;
  const combat = s.world.services.get('combat') as unknown as Combat;
  /** The client's macro, as it reaches the server: 0xBF 0x09 is Disarm, 0x0A StunPunch. */
  const macro = (who: Mobile, move: 'stun' | 'disarm'): void => {
    const packet = Buffer.from([0xbf, 0, 5, 0, move === 'disarm' ? 0x09 : 0x0a]);
    const entry = magicHandlers.find(([id]) => id === 0xbf)![1];
    const reader = new PacketReader(packet);
    reader.skip(3);
    void entry.handle(
      { mobile: who, ctx: { world: s.world, scripts: s.scripts } } as never,
      reader,
    );
  };
  const hold = (who: Mobile, graphic: number, layer: number) =>
    s.world.items.create(graphic, { kind: 'equipped', parent: who.serial, layer });
  /** One swing, six seconds on, with the dice held at `luck`: at 0 it lands and comes off, just under 1 it misses. */
  const swing = (a: Mobile, b: Mobile, luck = 0): void =>
    withLuck(luck, () => {
      combat.stop(being(a));
      s.clock.advance(6000);
      a.stam = a.stamMax;
      b.hits = b.hitsMax;
      combat.attack(being(a), being(b));
      s.clock.advance(60);
      combat.stop(being(a));
      combat.stop(being(b));
    });
  return { s, being, moves: moves!, combat, macro, hold, swing };
}

describe('stun punch and disarm, from Renaissance until Age of Shadows', () => {
  test('only those eras have them; elsewhere the macros do nothing', async () => {
    for (const [era, there] of [
      ['t2a', false],
      ['uor', true],
      ['lbr', true],
      ['aos', false],
    ] as const) {
      const { s, moves, macro } = await ring(era);
      const a = s.person(1, 'A', 30, 30, MASTER);
      assert.equal(moves !== undefined, there, era);
      macro(a, 'stun');
      assert.deepEqual(s.clilocs(a), there ? [1019011] : [], era);
    }
  });

  test('they ask eighty in both skills and free hands; asked again they are left off, and one takes the place of the other', async () => {
    const { s, being, moves, macro, hold } = await ring();
    const novice = s.person(1, 'Novice', 30, 30, { [WRESTLING]: 100, [ANATOMY]: 79 });
    macro(novice, 'stun');
    macro(novice, 'disarm');
    assert.deepEqual(s.clilocs(novice), [1004032, 1004030]);
    const enough = s.person(2, 'Enough', 30, 34, { [WRESTLING]: 80, [ANATOMY]: 80 });
    macro(enough, 'stun');
    macro(enough, 'stun');
    assert.deepEqual(s.clilocs(enough), [1019011, 1019012]);
    const armed = s.person(3, 'Armed', 30, 38, MASTER);
    hold(armed, KATANA, 1);
    macro(armed, 'stun');
    macro(armed, 'disarm');
    assert.deepEqual(s.clilocs(armed), [1004031, 1004029]);
    // A spellbook in hand is no hindrance.
    const reader = s.person(4, 'Reader', 30, 42, MASTER);
    hold(reader, SPELLBOOK, 1);
    macro(reader, 'stun');
    macro(reader, 'disarm');
    assert.equal(moves.ready(being(reader)), 'disarm');
  });

  test('taking up a weapon or a shield ends the readiness', async () => {
    for (const [graphic, layer] of [
      [KATANA, 1],
      [BUCKLER, 2],
    ] as const) {
      const { s, being, moves, macro } = await ring();
      const a = s.person(1, 'A', 30, 30, MASTER);
      macro(a, 'stun');
      const thing = s.give(a, graphic);
      assert.equal(moves.ready(being(a)), 'stun');
      s.world.items.move(thing, { kind: 'equipped', parent: a.serial, layer });
      assert.equal(moves.ready(being(a)), undefined);
      assert.equal(s.clilocs(a).at(-1), 1019012);
    }
  });

  test('a stun holds four seconds whatever harm comes, and the stunned cannot strike back', async () => {
    const { s, being, moves, combat, macro, swing } = await ring();
    const a = s.person(1, 'A', 30, 30, MASTER);
    const b = s.person(2, 'B', 31, 30, MASTER);
    macro(a, 'stun');
    swing(a, b);
    assert.equal(a.stam, a.stamMax - 15);
    assert.ok(s.clilocs(a).includes(1004013));
    assert.ok(s.clilocs(b).includes(1004014));
    assert.equal(moves.ready(being(a)), undefined, 'ready no longer');
    assert.ok(b.paralyzed);
    // Harm does not free them, nor may they swing.
    being(b).damage(1, being(a));
    const swings = (): number => s.packets(b, 0x2f).length;
    const before = swings();
    combat.attack(being(b), being(a));
    s.clock.advance(3800);
    assert.ok(b.paralyzed, 'still held after harm');
    assert.equal(swings(), before, 'no swing while stunned');
    s.clock.advance(700);
    assert.ok(!b.paralyzed);
    assert.ok(swings() > before, 'they fight on once it passes');
  });

  test('a miss, or a blow that lands without luck, costs the stamina and leaves them ready', async () => {
    const { s, being, moves, macro, swing } = await ring();
    const a = s.person(1, 'A', 30, 30, MASTER);
    const b = s.person(2, 'B', 31, 30, { [WRESTLING]: 50 });
    macro(a, 'stun');
    // The first misses. The second lands (three in four against half the skill), and yet fails (one in two).
    for (const luck of [0.999, 0.55]) {
      swing(a, b, luck);
      assert.equal(b.hits < b.hitsMax, luck === 0.55, `dice at ${luck}`);
      assert.equal(a.stam, a.stamMax - 15);
      assert.deepEqual([s.clilocs(a).at(-1), s.clilocs(b).at(-1)], [1004010, 1004011]);
      assert.ok(!b.paralyzed);
      assert.equal(moves.ready(being(a)), 'stun');
    }
  });

  test('too tired, nothing is tried or paid', async () => {
    const { s, being, moves, combat, macro } = await ring();
    const a = s.person(1, 'A', 30, 30, MASTER);
    const b = s.person(2, 'B', 31, 30);
    macro(a, 'stun');
    a.stam = 14;
    withLuck(0, () => {
      combat.attack(being(a), being(b));
      s.clock.advance(60);
    });
    assert.equal(a.stam, 14);
    assert.equal(s.clilocs(a).at(-1), 1004009);
    assert.equal(moves.ready(being(a)), 'stun');
  });

  test('for ten seconds after one comes off no other is tried, and nothing is paid', async () => {
    const { s, macro, hold, swing } = await ring();
    const a = s.person(1, 'A', 30, 30, MASTER);
    const b = s.person(2, 'B', 31, 30);
    const sword = hold(b, KATANA, 1);
    macro(a, 'stun');
    swing(a, b);
    macro(a, 'disarm');
    // Six seconds on, and then twelve.
    swing(a, b);
    assert.equal(a.stam, a.stamMax);
    assert.equal(sword.place.kind, 'equipped');
    swing(a, b);
    assert.equal(a.stam, a.stamMax - 15);
    assert.equal(sword.place.kind, 'container');
  });

  test("disarm puts a weapon or a spellbook in its owner's pack, but not a shield, and never a beast's", async () => {
    for (const [graphic, layer, taken] of [
      [KATANA, 1, true],
      [SPELLBOOK, 1, true],
      [BUCKLER, 2, false],
    ] as const) {
      const { s, macro, hold, swing } = await ring();
      const a = s.person(1, 'A', 30, 30, MASTER);
      const b = s.person(2, 'B', 31, 30);
      const thing = hold(b, graphic, layer);
      macro(a, 'disarm');
      swing(a, b);
      const pack = s.world.items.equippedOn(b.serial, 21)!;
      assert.equal(
        thing.place.kind === 'container' && thing.place.parent === pack.serial,
        taken,
        graphic.toString(16),
      );
      assert.equal(s.clilocs(a).at(-1), taken ? 1004006 : 1004001);
      assert.equal(s.clilocs(b).includes(1004007), taken);
      assert.equal(a.stam, a.stamMax - (taken ? 15 : 0));
    }
    const { s, macro, swing } = await ring();
    const a = s.person(1, 'A', 30, 30, MASTER);
    const beast = s.npcs.spawn('nightmare', { map: 0, x: 31, y: 30, z: 0 })!;
    macro(a, 'disarm');
    swing(a, beast);
    assert.equal(s.clilocs(a).at(-1), 1004001);
  });

  test('death ends a stun', async () => {
    const { s, being, macro, swing } = await ring();
    const a = s.person(1, 'A', 30, 30, MASTER);
    const b = s.person(2, 'B', 31, 30);
    macro(a, 'stun');
    swing(a, b);
    assert.ok(b.frozen);
    being(b).damage(1000, being(a));
    assert.ok(b.dead);
    assert.ok(!b.frozen);
  });
});
