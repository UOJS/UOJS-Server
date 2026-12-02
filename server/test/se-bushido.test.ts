import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { creature, type Being, type Creature } from '../src/scripting/index.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { BOOK_OF_BUSHIDO } from '../src/world/spellbook.ts';
import { samuraiFighting } from '../scripts/game/creatures/_eastern-fighters.ts';
import { scene, withLuck } from './support/scene.ts';

const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const SWORDS = skill('Swordsmanship'),
  TACTICS = skill('Tactics'),
  PARRYING = skill('Parrying'),
  BUSHIDO = skill('Bushido'),
  RESIST = skill('Resisting Spells'),
  MAGERY = skill('Magery');

const KATANA = 0x13ff,
  HEATER = 0x1b76;
const [
  HONORABLE_EXECUTION,
  CONFIDENCE,
  EVASION,
  COUNTER_ATTACK,
  LIGHTNING_STRIKE,
  MOMENTUM_STRIKE,
] = [401, 402, 403, 404, 405, 406];
const ARMOR_IGNORE = 1;

interface Moves {
  request(who: Being, id: number): void;
  current(who: Being): number | undefined;
  clear(who: Being): void;
  accuracy(who: Being): number;
  forBlow(a: Being, t: Being): { scalar: number; ignoreArmour: boolean } | undefined;
  parryScalar(who: Being): number;
  barsWeaponMoves(who: Being): boolean;
  underPenalty(who: Being): boolean;
  stances(who: Being): { confident: boolean; evading: boolean; countering: boolean };
}
interface Specials {
  choose(who: Being, index: number): void;
  chosen(who: Being): string | undefined;
}
interface Combat {
  attack(attacker: Being, target: Being): boolean;
  stop(who: Being): void;
}
interface Fame {
  title(who: Being): string;
}

async function world() {
  const s = scene();
  s.scripts.builtin(
    creature('test samurai', {
      name: 'a ronin',
      bodies: [400],
      hits: [100, 100],
      damage: [5, 5],
      int: 100,
      wrestling: 100,
      skills: { Bushido: 100 },
      abilities: [samuraiFighting()],
    }),
  );
  s.world.content = {
    ...s.world.content,
    weapons: new Map([
      ...s.world.content.weapons,
      [
        KATANA,
        {
          skill: SWORDS,
          damage: [10, 28],
          speed: 56,
          aos: { damage: [10, 14], speed: 46, abilities: ['DoubleStrike', 'ArmorIgnore'] },
        },
      ],
    ]),
    armor: new Map([...s.world.content.armor, [HEATER, 23]]),
  };
  s.world.setEra('se', { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const being = (mobile: Mobile): Being => s.scripts.being(mobile);
  const moves = s.world.services.get('moves') as unknown as Moves;
  const specials = s.world.services.get('weapon-abilities') as unknown as Specials;
  const combat = s.world.services.get('combat') as unknown as Combat;
  /** A samurai: a katana, the Book of Bushido, plenty of mana, and the skills said. */
  const samurai = (
    serial: number,
    x: number,
    skills: Record<number, number>,
    armed = true,
  ): Mobile => {
    const m = s.person(serial, `S${serial}`, x, 30, skills);
    m.mana = m.manaMax = 100;
    m.dex = 100;
    s.give(m, BOOK_OF_BUSHIDO);
    if (armed) s.world.items.create(KATANA, { kind: 'equipped', parent: m.serial, layer: 1 });
    return m;
  };
  /** The 0xBF 0x25 icons sent: [spell, lit]. */
  const icons = (m: Mobile): [number, boolean][] =>
    s
      .packets(m, 0xbf)
      .filter((p) => p.readUInt16BE(3) === 0x25)
      .map((p) => [p.readUInt16BE(5), p[7] === 1]);
  /** One swing: wait out the last, attack, let the first blow come, stop. The dice are held at `luck`. */
  const swing = (a: Mobile, b: Mobile, luck = 0): void =>
    withLuck(luck, () => {
      s.clock.advance(5000);
      combat.attack(being(a), being(b));
      s.clock.advance(60);
      combat.stop(being(a));
      combat.stop(being(b));
    });
  return { s, being, moves, specials, combat, samurai, icons, swing };
}

describe('Bushido, from Samurai Empire on', () => {
  test('a move is readied from the book: its icon lit and its words said; readied again it is let go; it needs the skill and the book', async () => {
    const { s, being, moves, samurai, icons } = await world();
    const a = samurai(1, 30, { [BUSHIDO]: 100 });
    s.cast(a, LIGHTNING_STRIKE);
    assert.equal(moves.current(being(a)), LIGHTNING_STRIKE);
    assert.deepEqual(icons(a).at(-1), [LIGHTNING_STRIKE, true]);
    assert.ok(s.clilocs(a).includes(1063167)); // You prepare to strike quickly.
    // Another lets the first go.
    s.cast(a, MOMENTUM_STRIKE);
    assert.equal(moves.current(being(a)), MOMENTUM_STRIKE);
    assert.ok(icons(a).some(([id, lit]) => id === LIGHTNING_STRIKE && !lit));
    // The same again lets it go.
    s.cast(a, MOMENTUM_STRIKE);
    assert.equal(moves.current(being(a)), undefined);
    assert.deepEqual(icons(a).at(-1), [MOMENTUM_STRIKE, false]);

    // Too little skill: "You need at least 70.0 Bushido skill to use that ability."
    const low = samurai(2, 32, { [BUSHIDO]: 60 });
    s.cast(low, MOMENTUM_STRIKE);
    assert.equal(moves.current(being(low)), undefined);
    assert.ok(s.clilocs(low).includes(1063013));
    // Too little mana: 1060181.
    low.mana = 0;
    s.magic.cast(low, LIGHTNING_STRIKE);
    assert.equal(moves.current(being(low)), undefined);
    assert.ok(s.clilocs(low).includes(1060181));
    // No book: "You do not have that spell!"
    const bookless = s.person(3, 'B', 34, 30, { [BUSHIDO]: 100 });
    s.magic.cast(bookless, LIGHTNING_STRIKE);
    assert.equal(moves.current(being(bookless)), undefined);
    assert.ok(s.clilocs(bookless).includes(500015));
  });

  test("a readied move and a weapon's special move exclude each other", async () => {
    const { s, being, moves, specials, samurai } = await world();
    const a = samurai(1, 30, { [BUSHIDO]: 100, [SWORDS]: 100 });
    specials.choose(being(a), ARMOR_IGNORE);
    assert.equal(specials.chosen(being(a)), 'ArmorIgnore');
    s.cast(a, LIGHTNING_STRIKE);
    assert.equal(specials.chosen(being(a)), undefined, 'readying a move lets the weapon move go');
    specials.choose(being(a), ARMOR_IGNORE);
    assert.equal(moves.current(being(a)), undefined, "choosing the weapon's lets the move go");
    assert.equal(specials.chosen(being(a)), 'ArmorIgnore');
  });

  test('Lightning Strike: fifty to the chance to hit, paid for only as it lands, and now and then through all armour', async () => {
    const { s, being, moves, samurai, swing } = await world();
    const a = samurai(1, 30, { [BUSHIDO]: 100, [SWORDS]: 100, [TACTICS]: 100 });
    const b = s.person(2, 'T', 31, 30);
    b.hits = b.hitsMax = 500;
    s.cast(a, LIGHTNING_STRIKE);
    assert.equal(moves.accuracy(being(a)), 50);
    // A hundred Bushido: 10000 / 72000 that the blow goes through all armour.
    assert.equal(withLuck(0.1, () => moves.forBlow(being(a), being(b)))?.ignoreArmour, true);
    assert.equal(withLuck(0.2, () => moves.forBlow(being(a), being(b)))?.ignoreArmour, false);
    a.mana = 100;
    swing(a, b);
    assert.equal(a.mana, 95);
    assert.ok(s.clilocs(a).includes(1063168)); // You attack with lightning precision!
    assert.ok(s.clilocs(b).includes(1063169));
    assert.equal(moves.current(being(a)), undefined);
    // Readied and missing costs nothing, and it stays readied.
    s.cast(a, LIGHTNING_STRIKE);
    a.mana = 100;
    a.skills[SWORDS] = 0;
    b.skills[PARRYING] = 0;
    swing(a, b, 0.999);
    assert.equal(a.mana, 100);
    assert.equal(moves.current(being(a)), LIGHTNING_STRIKE);
    // Lets go the moment there is no longer the mana for it.
    a.mana = 2;
    s.clock.advance(300);
    assert.equal(moves.current(being(a)), undefined);
  });

  test('Honorable Execution: a kill mends and quickens; no kill leaves the samurai open, until a parry', async () => {
    const { s, being, moves, specials, samurai, swing } = await world();
    const a = samurai(1, 30, { [BUSHIDO]: 100, [SWORDS]: 100, [TACTICS]: 100 });
    // A blow a fifth harder at a hundred Bushido.
    s.cast(a, HONORABLE_EXECUTION);
    assert.ok(s.clilocs(a).includes(1063122));
    const weak = s.person(2, 'W', 31, 30);
    assert.equal(moves.forBlow(being(a), being(weak))?.scalar, 1.2);
    weak.hits = 1;
    a.hits = 10;
    swing(a, weak);
    assert.ok(weak.dead);
    // 20 + 10000 / 480 = 40 hit points; 10000 / 720 = 13 per cent faster.
    assert.equal(a.hits, 50);
    assert.deepEqual(being(a).data['laid honorable execution'], { swingSpeed: 13 });
    s.clock.advance(20_100);
    assert.equal(being(a).data['laid honorable execution'], undefined);

    // No kill: forty of every resistance and all Resisting Spells, for seven seconds.
    const b = s.person(3, 'T', 31, 31);
    b.hits = b.hitsMax = 500;
    a.skills[RESIST] = 800;
    s.cast(a, HONORABLE_EXECUTION);
    swing(a, b);
    assert.equal(moves.underPenalty(being(a)), true);
    assert.equal(being(a).skill('Resisting Spells'), 0);
    assert.equal(being(a).resistMod('honorable execution')?.fire, -40);
    // No weapon move nor another Bushido move meanwhile.
    assert.equal(moves.barsWeaponMoves(being(a)), true);
    specials.choose(being(a), ARMOR_IGNORE);
    assert.equal(specials.chosen(being(a)), undefined);
    s.cast(a, LIGHTNING_STRIKE);
    assert.equal(moves.current(being(a)), undefined);
    assert.ok(s.clilocs(a).includes(1063024));
    s.clock.advance(7100);
    assert.equal(moves.underPenalty(being(a)), false);
    assert.equal(being(a).skill('Resisting Spells'), 80);

    // A blow parried lifts it at once.
    s.cast(a, HONORABLE_EXECUTION);
    swing(a, b);
    assert.equal(moves.underPenalty(being(a)), true);
    a.skills[PARRYING] = 1000;
    s.world.items.create(HEATER, { kind: 'equipped', parent: a.serial, layer: 2 });
    a.skills[BUSHIDO] = 0;
    swing(b, a, 0);
    assert.equal(moves.underPenalty(being(a)), false);
  });

  test('Momentum Strike carries into another foe at Bushido / 100, and costs nothing with nobody there', async () => {
    const { s, being, moves, samurai, swing } = await world();
    const a = samurai(1, 30, { [BUSHIDO]: 100, [SWORDS]: 100, [TACTICS]: 100 });
    const b = s.person(2, 'T', 31, 30);
    b.hits = b.hitsMax = 500;
    s.cast(a, MOMENTUM_STRIKE);
    swing(a, b);
    assert.ok(s.clilocs(a).includes(1063123)); // There are no valid targets to attack!
    assert.equal(a.mana, 100);
    const c = s.person(3, 'U', 31, 31);
    c.hits = c.hitsMax = 500;
    s.cast(a, MOMENTUM_STRIKE);
    const before = c.hits;
    swing(a, b);
    assert.equal(a.mana, 90);
    assert.ok(s.clilocs(a).includes(1063171));
    assert.ok(s.clilocs(c).includes(1063172));
    assert.ok(c.hits < before, 'the second foe is struck');
    assert.equal(moves.current(being(a)), undefined);
  });

  test("Confidence: mending over five seconds until a hurt, a parry's mending, its icon lit while it holds", async () => {
    const { s, being, moves, samurai, icons, swing } = await world();
    const a = samurai(1, 30, { [BUSHIDO]: 100, [PARRYING]: 100 });
    s.world.items.create(HEATER, { kind: 'equipped', parent: a.serial, layer: 2 });
    a.hits = 10;
    a.hitsMax = 200;
    /** Casts something of the samurai's and lets its quarter second pass. */
    const take = (id: number): void =>
      withLuck(0, () => {
        s.clock.advance(2000);
        s.magic.cast(a, id);
        s.clock.advance(200);
      });
    take(CONFIDENCE);
    assert.ok(s.clilocs(a).includes(1063115)); // You exude confidence.
    // Ten spent (and a point back, perhaps, while the clock ran).
    assert.ok(a.mana >= 90 && a.mana <= 91, String(a.mana));
    assert.equal(moves.stances(being(a)).confident, true);
    assert.deepEqual(icons(a).at(-1), [CONFIDENCE, true]);
    // 15 + 1000000 / 57600 = 32: a fifth (six) a second for four seconds, and at the fifth what a fifth leaves of it (32 - 25 = 7), as ServUO reckons it.
    // (A point may come back of itself meanwhile.)
    const start = a.hits;
    s.clock.advance(1000);
    assert.ok([6, 7].includes(a.hits - start), String(a.hits - start));
    s.clock.advance(4000);
    assert.ok([31, 32].includes(a.hits - start), String(a.hits - start));
    // A parried blow: 1063117, and mending.
    const b = s.person(2, 'T', 31, 30);
    a.skills[BUSHIDO] = 1000;
    const hits = a.hits;
    swing(b, a, 0);
    assert.ok(s.clilocs(a).includes(1063117));
    assert.ok(a.hits > hits);
    s.clock.advance(15_000);
    assert.ok(s.clilocs(a).includes(1063116)); // Your confidence wanes.
    assert.equal(moves.stances(being(a)).confident, false);
    assert.deepEqual(icons(a).at(-1), [CONFIDENCE, false]);

    // A hurt stops the mending.
    a.hits = 10;
    take(CONFIDENCE);
    s.clock.advance(1000);
    const mid = a.hits;
    being(a).damage(1);
    s.clock.advance(4000);
    assert.ok(a.hits <= mid, 'no more mending');
  });

  test('Evasion: half as much again to parry, a weapon or a shield in hand, not again for twenty seconds, and spells evaded', async () => {
    const { s, being, moves, samurai } = await world();
    const bare = samurai(1, 30, { [BUSHIDO]: 100 }, false);
    s.cast(bare, EVASION);
    assert.ok(
      s.told(bare).includes('You must have a weapon or a shield equipped to use this ability!'),
    );
    assert.equal(moves.parryScalar(being(bare)), 1);

    const a = samurai(2, 32, { [BUSHIDO]: 100, [PARRYING]: 100 });
    withLuck(0, () => s.cast(a, EVASION));
    assert.ok(s.clilocs(a).includes(1063120));
    assert.equal(moves.parryScalar(being(a)), 1.5);
    // Too soon to take it up again, even once it ends after eight seconds.
    s.clock.advance(8100);
    assert.ok(s.clilocs(a).includes(1063121));
    assert.equal(moves.parryScalar(being(a)), 1);
    withLuck(0, () => s.cast(a, EVASION));
    assert.ok(s.told(a).includes('You must wait before trying again.'));
    s.clock.advance(12_000);
    withLuck(0, () => s.cast(a, EVASION));
    assert.equal(moves.stances(being(a)).evading, true);

    // A mage's Magic Arrow is turned aside when the parry comes off.
    const mage = s.person(3, 'M', 33, 30, { [MAGERY]: 100 });
    const hits = a.hits;
    // (The dice held while the arrow flies, for it lands, and is evaded, a moment later.)
    withLuck(0, () => {
      s.cast(mage, 5, a);
      s.clock.advance(2000);
    });
    assert.equal(a.hits, hits);
    const evades = Buffer.from('*evades*', 'utf16le').swap16();
    assert.ok(
      s.packets(a, 0xae).some((p) => p.includes(evades)),
      'seen to evade',
    );
    // Without Evasion it lands.
    s.clock.advance(8000);
    withLuck(0, () => s.cast(mage, 5, a));
    s.clock.advance(2000);
    assert.ok(a.hits < hits);
  });

  test('Counter Attack: the next blow parried from beside is answered at once; casting a stance ends the others', async () => {
    const { s, being, moves, samurai, swing } = await world();
    const a = samurai(1, 30, { [BUSHIDO]: 100, [PARRYING]: 100, [SWORDS]: 100 });
    withLuck(0, () => s.cast(a, CONFIDENCE));
    withLuck(0, () => s.cast(a, COUNTER_ATTACK));
    assert.ok(s.clilocs(a).includes(1063118));
    assert.deepEqual(moves.stances(being(a)), {
      confident: false,
      evading: false,
      countering: true,
    });
    const b = s.person(2, 'T', 31, 30);
    b.hits = b.hitsMax = 500;
    const hits = b.hits;
    // The katana parries (100 x 100 / 41140 or 48000, and five): it holds at luck 0.
    swing(b, a, 0);
    assert.ok(b.hits < hits, 'answered with a blow');
    assert.equal(moves.stances(being(a)).countering, false);
  });

  test('the abilities that are cast need their skill and mana, and the Book of Bushido', async () => {
    const { s, being, moves, samurai } = await world();
    const a = samurai(1, 30, { [BUSHIDO]: 30 });
    s.cast(a, EVASION);
    assert.ok(s.clilocs(a).includes(1063013));
    assert.equal(moves.stances(being(a)).evading, false);
    a.mana = 0;
    s.magic.cast(a, CONFIDENCE);
    assert.ok(s.clilocs(a).includes(1060174));
  });

  test("a samurai's skill title: Tatsujin and Kengo above Grandmaster", async () => {
    const { s, being } = await world();
    const fame = s.world.services.get('fame') as unknown as Fame;
    const a = s.person(1, 'Kenji', 30, 30, { [BUSHIDO]: 110 });
    assert.match(fame.title(being(a)), /Tatsujin Samurai$/);
    a.skills[BUSHIDO] = 1200;
    assert.match(fame.title(being(a)), /Kengo Samurai$/);
    a.skills[BUSHIDO] = 1000;
    assert.match(fame.title(being(a)), /Grandmaster Samurai$/);
  });

  test('a creature that fights as a samurai readies Lightning Strike, and takes up a stance', async () => {
    const { s, being, moves } = await world();
    const p = s.person(1, 'P', 30, 30);
    p.hits = p.hitsMax = 500;
    const ronin = s.npcs.spawn('testsamurai', { map: 0, x: 31, y: 30, z: 0 });
    assert.ok(ronin);
    ronin.mana = ronin.manaMax = 100;
    withLuck(0, () => {
      being(ronin).attack(being(p));
      s.clock.advance(1500);
    });
    assert.equal(moves.current(being(ronin)), LIGHTNING_STRIKE);
    // With a move readied, one time in twenty it takes up a stance: at a hundred, any of the three (the dice say Confidence).
    withLuck(0, () => samuraiFighting().think?.(being(ronin) as Creature, being(p)));
    withLuck(0, () => s.clock.advance(500));
    assert.equal(moves.stances(being(ronin)).confident, true);
    // A foe of ten hit points or fewer: Honorable Execution, once the wait is up.
    moves.clear(being(ronin));
    p.hits = 10;
    withLuck(0, () => samuraiFighting().think?.(being(ronin) as Creature, being(p)));
    assert.equal(moves.current(being(ronin)), undefined, 'not within fifteen seconds of the last');
    // (Its own thinking meanwhile held to dice that do nothing.)
    withLuck(0.99, () => s.clock.advance(15_100));
    withLuck(0, () => samuraiFighting().think?.(being(ronin) as Creature, being(p)));
    assert.equal(moves.current(being(ronin)), HONORABLE_EXECUTION);
  });
});
