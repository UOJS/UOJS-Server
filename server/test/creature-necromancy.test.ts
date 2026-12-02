import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { castsSpells, type Being, type Creature } from '../src/scripting/index.ts';
import { bestiary } from './support/game.ts';
import { withLuck } from './support/scene.ts';

/** Creatures that cast as necromancers (castsSpells' necromancer's turn), from Age of Shadows on. */

interface Fake {
  self: Creature;
  casts: { spell: string; atSelf: boolean }[];
  channelled: number;
}

function caster(
  options: {
    necromancy?: number;
    magery?: number;
    mana?: number;
    hurt?: boolean;
    damageTypes?: Record<string, number>;
    aos?: boolean;
    body?: boolean;
  } = {},
): Fake {
  const fake: Fake = { self: undefined as unknown as Creature, casts: [], channelled: 0 };
  const skills: Record<string, number> = {
    Necromancy: options.necromancy ?? 100,
    Magery: options.magery ?? 0,
  };
  const target = { serial: 2 } as unknown as Being;
  const self = {
    serial: 1,
    casting: false,
    aiming: false,
    paralyzed: false,
    poisoned: false,
    summoned: false,
    masterSerial: undefined,
    data: {} as Record<string, unknown>,
    hits: options.hurt ? 10 : 100,
    hitsMax: 100,
    mana: options.mana ?? 0,
    weapon: {},
    natural: { damageTypes: options.damageTypes },
    ready: () => true,
    skill: (name: string) => skills[name] ?? 0,
    distanceTo: () => 1,
    canSee: () => true,
    engine: {
      // The necromancer's book from Age of Shadows; no arcanist's or mystic's.
      spell: (id: number) => (id === 101 && options.aos !== false ? {} : undefined),
      service: (name: string) =>
        name === 'spirit-speak' ? { channel: () => ((fake.channelled += 1), true) } : undefined,
      thingsNear: () => (options.body ? [{ graphic: 0x2006, data: {} }] : []),
    },
    cast(spell: string, at: { at?: unknown }) {
      fake.casts.push({ spell, atSelf: at.at === self });
      return true;
    },
  };
  fake.self = self as unknown as Creature;
  void target;
  return fake;
}
const think = (fake: Fake, roll: number): void =>
  withLuck(roll, () => castsSpells().think!(fake.self, { serial: 2 } as unknown as Being));

describe('creatures that cast necromancy', () => {
  test('four times in six harm, by the mana it has', () => {
    const poor = caster({ mana: 0 });
    think(poor, 0.5);
    assert.deepEqual(poor.casts, [{ spell: 'Pain Spike', atSelf: false }]);
    const rich = caster({ mana: 40 });
    think(rich, 0.9);
    assert.deepEqual(rich.casts, [{ spell: 'Strangle', atSelf: false }]);
  });

  test('once in six a curse: Corpse Skin only where its own blows are not all physical or all cold', () => {
    const physical = caster({ mana: 20, damageTypes: { physical: 100 } });
    think(physical, 0.2);
    assert.deepEqual(physical.casts, [{ spell: 'Curse Weapon', atSelf: true }]);
    const mixed = caster({ mana: 20, damageTypes: { physical: 50, energy: 50 } });
    think(mixed, 0.2);
    assert.deepEqual(mixed.casts, [{ spell: 'Corpse Skin', atSelf: false }]);
  });

  test('once in six a ward on itself, and Spirit Speak to heal when badly hurt', () => {
    const warded = caster({ mana: 5 });
    think(warded, 0.1);
    assert.deepEqual(warded.casts, [{ spell: 'Curse Weapon', atSelf: true }]);
    const hurt = caster({ hurt: true });
    think(hurt, 0.5);
    assert.equal(hurt.channelled, 1);
    assert.deepEqual(hurt.casts, []);
  });

  test('a necromage casts as a necromancer half the time, calls up the dead on a body near, and heals by Spirit Speak only now and then', () => {
    const necromage = caster({ magery: 100, mana: 30, body: true });
    // Below a half, a necromancer's turn; then a ward, and half of those the dead called up.
    think(necromage, 0.01);
    assert.deepEqual(necromage.casts, [{ spell: 'Animate Dead', atSelf: false }]);
    const hurt = caster({ magery: 100, hurt: true });
    think(hurt, 0.3);
    assert.equal(hurt.channelled, 0, 'its Magery heals it, more often than not');
    assert.ok(hurt.casts.some((one) => one.spell === 'Greater Heal'));
  });

  test('no necromancy before Age of Shadows', () => {
    const old = caster({ aos: false, mana: 40 });
    think(old, 0.5);
    assert.ok(
      old.casts.every(
        (one) => !['Pain Spike', 'Wither', 'Strangle', 'Curse Weapon'].includes(one.spell),
      ),
    );
  });

  test("Juo'nar casts as a necromage", async () => {
    const juonar = (await bestiary()).find((kind) => kind.key === 'juonar');
    assert.ok(juonar);
    const script = (juonar as { script: { skills?: Record<string, number> } }).script;
    assert.equal(script.skills?.['Necromancy'], 120);
    assert.ok((script.skills?.['Magery'] ?? 0) >= 20);
  });
});
