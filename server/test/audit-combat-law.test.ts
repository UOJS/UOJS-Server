import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being } from '../src/scripting/index.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { scene, withLuck } from './support/scene.ts';

const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const [SWORDS, TACTICS, BUSHIDO, NINJITSU] = [
  'Swordsmanship',
  'Tactics',
  'Bushido',
  'Ninjitsu',
].map(skill) as [number, number, number, number];
const KATANA = 0x13ff;

interface Specials {
  choose(who: Being, index: number): void;
  chosen(who: Being): string | undefined;
}
interface Combat {
  attack(attacker: Being, target: Being): boolean;
  stop(who: Being): void;
}
/** The client's numbers for the moves this test uses. */
const DOUBLE_STRIKE = 7,
  WHIRLWIND_ATTACK = 13;

/** A world of an era with a katana of the moves said, always 10 harm before its wielder's share. */
async function world(era: 'aos' | 'se' | 'ml', abilities: readonly [string, string]) {
  const s = scene();
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  s.world.content = {
    ...s.world.content,
    weapons: new Map([
      ...s.world.content.weapons,
      [
        KATANA,
        {
          skill: SWORDS,
          damage: [5, 26],
          speed: 58,
          aos: { damage: [10, 10], speed: 46, strength: 25, abilities },
        },
      ],
    ]),
  };
  assert.deepEqual(s.scripts.errors, []);
  const being = (mobile: Mobile): Being => s.scripts.being(mobile);
  const specials = s.world.services.get('weapon-abilities') as unknown as Specials;
  const combat = s.world.services.get('combat') as unknown as Combat;
  const fighter = (serial: number, x: number, skills: Record<number, number>): Mobile => {
    const m = s.person(serial, `F${serial}`, x, 30, skills);
    s.world.items.create(KATANA, { kind: 'equipped', parent: m.serial, layer: 1 });
    return m;
  };
  /** One swing, the dice held at the luckiest; what each blow of it did, by who was struck. */
  const swing = (a: Mobile, b: Mobile): [name: string, harm: number][] => {
    const before = s.events.length;
    withLuck(0, () => {
      s.clock.advance(6000);
      combat.attack(being(a), being(b));
      s.clock.advance(60);
      combat.stop(being(a));
      for (const other of s.world.mobiles.values()) combat.stop(being(other));
    });
    return s.events
      .slice(before)
      .filter((e) => e.type === 'combat.hit')
      .map((e) => [(e.data['target'] as { name: string }).name, Number(e.data['damage'])]);
  };
  return { s, being, specials, combat, fighter, swing };
}

describe('the fight, as the audit left it', () => {
  test("a Double Strike's second blow is a tenth softer, as its first is", async () => {
    const { s, being, specials, fighter, swing } = await world('aos', [
      'DoubleStrike',
      'ArmorIgnore',
    ]);
    const a = fighter(1, 30, { [SWORDS]: 100, [TACTICS]: 100 });
    const b = s.person(2, 'B', 31, 30);
    b.hits = b.hitsMax = 200;
    a.mana = a.manaMax = 100;
    const [plain] = swing(a, b);
    assert.ok(plain);
    specials.choose(being(a), DOUBLE_STRIKE);
    assert.equal(specials.chosen(being(a)), 'DoubleStrike');
    const blows = swing(a, b);
    const tenthLess = Math.floor((plain[1] * 90) / 100);
    assert.deepEqual(
      blows.map(([, harm]) => harm),
      [tenthLess, tenthLess],
    );
    // And the blow after it is whole again.
    assert.deepEqual(swing(a, b), [plain]);
  });

  test("from Samurai Empire on a samurai's Whirlwind Attack is the harder the more it strikes", async () => {
    const struck = async (bushido: number): Promise<number> => {
      const { s, being, specials, fighter, swing } = await world('se', [
        'WhirlwindAttack',
        'ArmorIgnore',
      ]);
      const a = fighter(1, 30, { [SWORDS]: 100, [TACTICS]: 100, [BUSHIDO]: bushido });
      const b = s.person(2, 'B', 31, 30);
      const c = s.person(3, 'C', 30, 31);
      const d = s.person(4, 'D', 29, 30);
      for (const one of [b, c, d]) one.hits = one.hitsMax = 200;
      // Those near are struck in passing only when they may be: innocents are spared, criminals are not.
      for (const one of [c, d]) being(one).setCriminal(true);
      a.mana = a.manaMax = 100;
      specials.choose(being(a), WHIRLWIND_ATTACK);
      assert.equal(specials.chosen(being(a)), 'WhirlwindAttack');
      const blows = swing(a, b);
      assert.deepEqual(blows.map(([name]) => name).sort(), ['B', 'C', 'D']);
      const [first, ...others] = blows;
      assert.ok(first && others.length === 2);
      // The blow at the one fought is as any other; those in passing are alike.
      assert.equal(others[0]![1], others[1]![1]);
      return others[0]![1] / first[1];
    };
    assert.equal(await struck(0), 1);
    // Two struck in passing, at 120 Bushido: (2 x 120 / 60) squared is sixteen per cent more.
    const samurai = await struck(120);
    assert.ok(samurai > 1.1 && samurai <= 1.16, `${samurai}`);
  });

  test('an elf and a gargoyle may take an animal form: theirs is no body taken on', async () => {
    const { s, being } = await world('ml', ['DoubleStrike', 'ArmorIgnore']);
    const moves = s.world.services.get('moves') as unknown as { animalForm(who: Being): void };
    for (const [serial, body] of [
      [1, 400],
      [2, 605],
      [3, 667],
    ] as const) {
      const ninja = s.person(serial, `N${serial}`, 30 + serial, 30, { [NINJITSU]: 100 });
      ninja.body = body;
      ninja.mana = ninja.manaMax = 100;
      moves.animalForm(being(ninja));
      // "The spell fizzles." is what one in a body not their own is told.
      assert.equal(s.clilocs(ninja).includes(502632), false, `body ${body}`);
    }
  });
});
