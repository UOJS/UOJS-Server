import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Weapon } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { scene, withLuck } from './support/scene.ts';

const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const SWORDS = skill('Swordsmanship'),
  FENCING = skill('Fencing'),
  MACING = skill('Mace Fighting'),
  ARCHERY = skill('Archery'),
  WRESTLING = skill('Wrestling'),
  PARRYING = skill('Parrying'),
  TACTICS = skill('Tactics'),
  BUSHIDO = skill('Bushido'),
  NINJITSU = skill('Ninjitsu');

const KATANA = 0x13ff,
  NO_DACHI = 0x27a2,
  LAJATANG = 0x27a7,
  BOKUTO = 0x27a8,
  TEKAGI = 0x27ab,
  KAMA = 0x27ad,
  NUNCHAKU = 0x27ae,
  SAI = 0x27af,
  YUMI = 0x27a5,
  HEATER = 0x1b76,
  ARROW = 0x0f3f,
  RING = 0x108a;

/** The client's numbers for the moves. */
const ARMOR_IGNORE = 1,
  RIDING_SWIPE = 14,
  FRENZIED_WHIRLWIND = 15,
  BLOCK = 16,
  DEFENSE_MASTERY = 17,
  NERVE_STRIKE = 18,
  TALON_STRIKE = 19,
  FEINT = 20,
  DUAL_WIELD = 21,
  DOUBLE_SHOT = 22,
  ARMOR_PIERCE = 23;

interface Rules {
  hitChance(attacker: Being, target: Being, weapon: Weapon): number;
  blow(attacker: Being, target: Being, weapon: Weapon): number;
  defend(target: Being, dealt: number, weapon: Weapon, struck: { parried?: boolean }): number;
  swingMs(who: Being, weapon: Weapon): number;
  aimMs(): number;
  canSwing(who: Being): boolean;
  status(who: Being): { damage: readonly [number, number] };
}
interface Specials {
  choose(who: Being, index: number): void;
  chosen(who: Being): string | undefined;
}
interface Combat {
  attack(attacker: Being, target: Being): boolean;
  stop(who: Being): void;
  setHits(who: Being, hits: number): void;
  counter(defender: Being, attacker: Being): void;
}

/** A weapon of the test's: its skill, its AOS numbers and its two moves, as the item catalogue has them before High Seas (those of before Publish 81). */
const weapon = (
  skillId: number,
  damage: readonly [number, number],
  speed: number,
  abilities: readonly [string, string],
  ranged?: { range: number; ammo: number; effect: number },
) => ({
  skill: skillId,
  damage: [damage[0], damage[1] * 2] as const,
  speed: speed + 10,
  ...(ranged ? { ranged } : {}),
  aos: { damage, speed, abilities },
});

/** A world in an era (Samurai Empire unless said), with Samurai Empire's weapons, a katana, a shield, and the services the fight asks. */
async function world(era: EraKey = 'se') {
  const s = scene();
  s.world.content = {
    ...s.world.content,
    weapons: new Map([
      ...s.world.content.weapons,
      [KATANA, weapon(SWORDS, [11, 13], 46, ['DoubleStrike', 'ArmorIgnore'])],
      [NO_DACHI, weapon(SWORDS, [16, 18], 35, ['CrushingBlow', 'RidingSwipe'])],
      [LAJATANG, weapon(FENCING, [16, 18], 32, ['DefenseMastery', 'FrenziedWhirlwind'])],
      [BOKUTO, weapon(SWORDS, [9, 11], 53, ['Feint', 'NerveStrike'])],
      [TEKAGI, weapon(FENCING, [10, 12], 53, ['DualWield', 'TalonStrike'])],
      [KAMA, weapon(FENCING, [9, 11], 55, ['WhirlwindAttack', 'DefenseMastery'])],
      [NUNCHAKU, weapon(MACING, [11, 13], 47, ['Block', 'Feint'])],
      [SAI, weapon(FENCING, [9, 11], 55, ['Block', 'ArmorPierce'])],
      [
        YUMI,
        weapon(ARCHERY, [18, 20], 25, ['ArmorPierce', 'DoubleShot'], {
          range: 10,
          ammo: ARROW,
          effect: 0x0f42,
        }),
      ],
    ]),
    armor: new Map([...s.world.content.armor, [HEATER, 23]]),
  };
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const being = (mobile: Mobile): Being => s.scripts.being(mobile);
  const rules = s.world.services.get('combat-rules') as unknown as Rules;
  const specials = s.world.services.get('weapon-abilities') as unknown as Specials;
  const combat = s.world.services.get('combat') as unknown as Combat;
  /** Someone with a weapon in hand (in both hands, for Samurai Empire's), plenty of mana and dexterity. */
  const fighter = (
    serial: number,
    x: number,
    graphic: number | undefined,
    skills: Record<number, number>,
  ): Mobile => {
    const m = s.person(serial, `F${serial}`, x, 30, skills);
    m.mana = m.manaMax = 100;
    m.dex = 100;
    if (graphic !== undefined)
      s.world.items.create(graphic, {
        kind: 'equipped',
        parent: m.serial,
        layer: graphic === KATANA ? 1 : 2,
      });
    return m;
  };
  /** Puts something on someone with properties of its own. */
  const wear = (m: Mobile, graphic: number, layer: number, properties: Record<string, number>) =>
    s.world.items.setData(
      s.world.items.create(graphic, { kind: 'equipped', parent: m.serial, layer }),
      { props: { properties } },
    );
  /** One swing: wait out the last, attack, let the first blow come, stop. The dice are held at `luck`. */
  const swing = (a: Mobile, b: Mobile, wait = 5000, luck = 0): void =>
    withLuck(luck, () => {
      s.clock.advance(wait);
      combat.attack(being(a), being(b));
      s.clock.advance(60);
      combat.stop(being(a));
      combat.stop(being(b));
    });
  /** The blows someone has landed since a mark in the events, by their harm. */
  const hitsBy = (a: Mobile, since: number): number[] =>
    s.events
      .slice(since)
      .filter(
        (e) =>
          e.type === 'combat.hit' && (e.data['attacker'] as { serial: number }).serial === a.serial,
      )
      .map((e) => Number(e.data['damage']));
  /** Gets someone up on a horse of their own beside them. */
  const mount = (m: Mobile): Mobile => {
    const horse = s.npcs.spawn('horse', { map: 0, x: m.x, y: m.y + 1, z: 0 });
    assert.ok(horse);
    s.pets().adopt(s.scripts.being(horse), being(m));
    assert.ok(s.scripts.usedBeing(m, horse));
    assert.ok(s.world.items.equippedOn(m.serial, 25));
    return horse;
  };
  return { s, being, rules, specials, combat, fighter, wear, swing, hitsBy, mount };
}

describe('the fight from Samurai Empire on', () => {
  test("blows come at ServUO's Samurai Empire pace, Swing Speed Increase raising the weapon's speed first", async () => {
    const { s, being, rules, fighter, wear } = await world();
    const p = fighter(1, 30, KATANA, { [SWORDS]: 100 });
    const katana = being(p).weapon;
    // floor(80000 / (200 x 46) - 2) = 6 ticks of a quarter second.
    p.stam = 100;
    assert.equal(rules.swingMs(being(p), katana), 1500);
    // Tired: floor(80000 / (150 x 46) - 2) = 9.
    p.stam = 50;
    assert.equal(rules.swingMs(being(p), katana), 2250);
    // Ten per cent: speed floor(46 x 1.1) = 50, floor(80000 / 7500 - 2) = 8.
    wear(p, RING, 8, { swingSpeed: 10 });
    assert.equal(rules.swingMs(being(p), katana), 2000);
    // Never fewer than five ticks, and Swing Speed Increase held at sixty.
    p.stam = 100;
    s.world.items.setData(s.world.items.equippedOn(p.serial, 8)!, {
      props: { properties: { swingSpeed: 200 } },
    });
    assert.equal(rules.swingMs(being(p), katana), 1250);
    assert.equal(
      rules.swingMs(being(p), { skill: 'Fencing', damage: [1, 1], speed: 10 }),
      Math.floor(80000 / (200 * 16) - 2) * 250,
    );
    // Age of Shadows keeps its own: half of floor(40000 / 9200) seconds.
    const aos = await world('aos');
    const q = aos.fighter(1, 30, KATANA, { [SWORDS]: 100 });
    q.stam = 100;
    assert.equal(aos.rules.swingMs(aos.being(q), aos.being(q).weapon), 2000);
  });

  test('Bushido counts in a parry: it takes from a shield, and with a weapon in hand it gives', async () => {
    const { s, being, rules, fighter } = await world();
    const fists = being(s.person(9, 'Q', 40, 30)).weapon;
    const shielded = fighter(1, 30, undefined, { [PARRYING]: 100 });
    s.world.items.create(HEATER, { kind: 'equipped', parent: shielded.serial, layer: 2 });
    const parries = (m: Mobile, luck: number): boolean => {
      const struck: { parried?: boolean } = {};
      withLuck(luck, () => rules.defend(being(m), 30, fists, struck));
      return struck.parried === true;
    };
    // (100 - 0) / 400 and five more for a master: 0.3.
    assert.deepEqual([parries(shielded, 0.29), parries(shielded, 0.31)], [true, false]);
    // A hundred in Bushido takes the shield's chance to the master's five.
    shielded.skills[BUSHIDO] = 1000;
    assert.deepEqual([parries(shielded, 0.04), parries(shielded, 0.06)], [true, false]);

    // A katana and both skills: 100 x 100 / 48000 (or 41140, two-handed) and five, better than Age of Shadows' 0.175.
    const armed = fighter(2, 31, KATANA, { [PARRYING]: 100, [BUSHIDO]: 100 });
    assert.equal(parries(armed, 0.2), true);
    // Without Bushido it is Age of Shadows' eighth and five, by chance alone.
    armed.skills[BUSHIDO] = 0;
    assert.deepEqual([parries(armed, 0.17), parries(armed, 0.2)], [true, false]);
    const aos = await world('aos');
    const old = aos.fighter(2, 31, KATANA, { [PARRYING]: 100, [BUSHIDO]: 100 });
    const struck: { parried?: boolean } = {};
    withLuck(0.2, () => aos.rules.defend(aos.being(old), 30, fists, struck));
    assert.equal(struck.parried, undefined, 'Age of Shadows takes no account of Bushido');

    // Evasion: half as much again (the "moves" system says how much).
    shielded.skills[BUSHIDO] = 0;
    s.world.services.set('moves', { parryScalar: () => 1.5 } as never);
    assert.deepEqual([parries(shielded, 0.44), parries(shielded, 0.46)], [true, false]);
  });

  test('a parried move costs nothing, and the readied Bushido move goes with it', async () => {
    const { s, being, specials, fighter, swing } = await world();
    const a = fighter(1, 30, KATANA, { [SWORDS]: 100, [TACTICS]: 100 });
    const b = fighter(2, 31, undefined, { [PARRYING]: 100 });
    s.world.items.create(HEATER, { kind: 'equipped', parent: b.serial, layer: 2 });
    const calls: string[] = [];
    let readied: number | undefined = 405;
    s.world.services.set('moves', {
      current: () => readied,
      clear: () => void ((readied = undefined), calls.push('clear')),
      beforeSwing: () => undefined,
      accuracy: () => 0,
      forBlow: () => undefined,
      beforeDamage: () => undefined,
      landed: () => undefined,
      missed: () => undefined,
      parriedBy: (defender: Being, attacker: Being) =>
        calls.push(`parried by ${defender.name} from ${attacker.name}`),
    } as never);
    specials.choose(being(a), ARMOR_IGNORE);
    // Choosing a weapon's move lets go of a readied Bushido move.
    assert.deepEqual([calls, readied], [['clear'], undefined]);
    readied = 405;
    swing(a, b);
    assert.equal(a.mana, 100, 'no mana spent');
    assert.equal(specials.chosen(being(a)), undefined);
    assert.equal(readied, undefined);
    assert.ok(s.clilocs(a).includes(1061140));
    assert.ok(calls.includes('parried by F2 from F1'));
  });

  test('an archer may loose a quarter second after a step, and four in ten missed arrows are found again, not left lying', async () => {
    const { s, being, rules, fighter, swing } = await world();
    assert.equal(rules.aimMs(), 250);
    const a = fighter(1, 30, YUMI, {});
    s.give(a, ARROW, 10);
    const b = fighter(2, 32, undefined, { [WRESTLING]: 100 });
    // A miss (two in a hundred against a master) that keeps its arrow (under four in ten).
    swing(a, b, 5000, 0.3);
    const ground = [...s.world.items.all()].filter(
      (item) => item.itemId === ARROW && item.place.kind === 'world',
    );
    assert.deepEqual(ground, [], 'nothing on the ground');
    s.clock.advance(10_100);
    assert.ok(s.clilocs(a).includes(1073504), 'You recover 1 arrow.');
    const pack = being(a).pack!;
    const arrows = (): number =>
      pack
        .contents()
        .filter((thing) => thing.graphic === ARROW)
        .reduce((sum, thing) => sum + thing.amount, 0);
    assert.equal(arrows(), 10);
    // In war mode they are kept until the archer leaves it, and found ten seconds after.
    a.warMode = true;
    swing(a, b, 5000, 0.3);
    s.clock.advance(10_100);
    assert.equal(arrows(), 9);
    a.warMode = false;
    s.world.events.emit('player.warmode', { serial: a.serial, name: a.name, on: false });
    s.clock.advance(10_100);
    assert.equal(arrows(), 10);
    // Kept while the archer is away, as ServUO keeps them on the character, and found after war mode as ever.
    a.warMode = true;
    swing(a, b, 5000, 0.3);
    s.world.events.emit('player.logout', { serial: a.serial, name: a.name });
    s.clock.advance(10_100);
    assert.equal(arrows(), 9);
    a.warMode = false;
    s.world.events.emit('player.warmode', { serial: a.serial, name: a.name, on: false });
    s.clock.advance(10_100);
    assert.equal(arrows(), 10, 'found after coming back');
    // An archer who falls finds them with their body, as ServUO's OnBeforeDeath gives them.
    a.warMode = true;
    swing(a, b, 5000, 0.3);
    assert.equal(arrows(), 9);
    s.combat.kill(a, b);
    const body = [...s.world.items.all()].find(
      (item) =>
        item.itemId === 0x2006 &&
        s.scripts.engine.corpseOf(s.scripts.thing(item))?.owner === a.serial,
    );
    assert.ok(body, 'a body');
    const inBody = [...s.world.items.all()]
      .filter((item) => item.itemId === ARROW && item.place.kind === 'container')
      .reduce((sum, item) => sum + item.amount, 0);
    assert.equal(inBody, 10, 'all ten with the body');
    // Age of Shadows leaves it lying about the target.
    const aos = await world('aos');
    assert.equal(aos.rules.aimMs(), 500);
    const c = aos.fighter(1, 30, YUMI, {});
    aos.s.give(c, ARROW, 10);
    const d = aos.fighter(2, 32, undefined, { [WRESTLING]: 100 });
    aos.swing(c, d, 5000, 0.3);
    assert.equal(
      [...aos.s.world.items.all()].filter(
        (item) => item.itemId === ARROW && item.place.kind === 'world',
      ).length,
      1,
    );
  });

  test('nobody swings while held where they stand', async () => {
    const { being, rules, fighter } = await world();
    const a = fighter(1, 30, KATANA, {});
    being(a).setFrozen(true);
    assert.equal(rules.canSwing(being(a)), false);
    being(a).setFrozen(false);
    assert.equal(rules.canSwing(being(a)), true);
  });
});

describe("Samurai Empire's weapon special moves", () => {
  test('each needs its second skill; Bushido and Ninjitsu count toward a cheaper move; none before the era', async () => {
    const { s, being, specials, fighter, swing } = await world();
    const a = fighter(1, 30, BOKUTO, { [SWORDS]: 100 });
    specials.choose(being(a), FEINT);
    assert.deepEqual([specials.chosen(being(a)), s.clilocs(a).at(-1)], [undefined, 1063347]);
    specials.choose(being(a), NERVE_STRIKE);
    assert.equal(s.clilocs(a).at(-1), 1070768);
    const t = fighter(2, 40, TEKAGI, { [FENCING]: 100, [BUSHIDO]: 100 });
    specials.choose(being(t), TALON_STRIKE);
    assert.equal(s.clilocs(t).at(-1), 1063352);
    // Swords, Parrying and Bushido at a hundred each: three hundred, so Feint is 30 - 10.
    a.skills[BUSHIDO] = 1000;
    a.skills[PARRYING] = 1000;
    const b = fighter(3, 31, undefined, {});
    specials.choose(being(a), FEINT);
    assert.equal(specials.chosen(being(a)), 'Feint');
    swing(a, b);
    assert.equal(a.mana, 80);

    const aos = await world('aos');
    const c = aos.fighter(1, 30, BOKUTO, { [SWORDS]: 100, [BUSHIDO]: 100 });
    aos.specials.choose(aos.being(c), FEINT);
    assert.deepEqual(
      [aos.specials.chosen(aos.being(c)), aos.s.clilocs(c).at(-1)],
      [undefined, 1063456],
    );
    // Asked for with a weapon that has no such move in this era, the answer is the same, not silence.
    const d = aos.fighter(2, 40, KATANA, { [SWORDS]: 100 });
    aos.specials.choose(aos.being(d), FEINT);
    assert.deepEqual(
      [aos.specials.chosen(aos.being(d)), aos.s.clilocs(d).at(-1)],
      [undefined, 1063456],
    );
  });

  test('none under Honorable Execution’s penalty or in an animal form, as the moves system says', async () => {
    const { s, being, specials, fighter } = await world();
    const a = fighter(1, 30, KATANA, { [SWORDS]: 100 });
    s.world.services.set('moves', { barsWeaponMoves: () => true, clear: () => undefined } as never);
    specials.choose(being(a), ARMOR_IGNORE);
    assert.deepEqual([specials.chosen(being(a)), s.clilocs(a).at(-1)], [undefined, 1063024]);
  });

  test('Riding Swipe knocks a rider off and hurts the mount, which must be healed before it is ridden again', async () => {
    const { s, being, specials, fighter, swing, mount } = await world();
    const a = fighter(1, 30, NO_DACHI, { [SWORDS]: 100, [TACTICS]: 100 });
    // Bushido first.
    specials.choose(being(a), RIDING_SWIPE);
    assert.equal(s.clilocs(a).at(-1), 1070768);
    a.skills[BUSHIDO] = 600;
    const rider = fighter(2, 31, undefined, {});
    const horse = mount(rider);
    const horseHits = horse.hits;
    specials.choose(being(a), RIDING_SWIPE);
    swing(a, rider);
    assert.equal(s.world.items.equippedOn(rider.serial, 25), undefined, 'on foot');
    assert.equal(a.mana, 100 - 30); // Thirty before High Seas (Publish 81 made it twenty-five).
    assert.ok(s.clilocs(a).includes(1060082));
    const back = [...s.world.mobiles.values()].find(
      (one) => one.npc && being(one).masterSerial === rider.serial,
    );
    assert.ok(back);
    // 10 + (10 x 10 / 70 + 5), rounded down: 16, less what a horse resists of it.
    assert.ok(back.hits < horseHits, 'the horse is hurt');
    s.world.relocate(back, { x: 31, y: 31, z: 0 });
    s.scripts.usedBeing(rider, back);
    assert.equal(s.clilocs(rider).at(-1), 1062934);
    // Not dazed: healed, it may be ridden at once.
    back.hits = back.hitsMax;
    assert.ok(s.scripts.usedBeing(rider, back));
    assert.ok(s.world.items.equippedOn(rider.serial, 25));

    // The attacker may not ride for ten seconds; from a mount, the rider is hurt and held fast.
    s.clock.advance(11_000);
    mount(a);
    const hits = rider.hits;
    specials.choose(being(a), RIDING_SWIPE);
    swing(a, rider);
    assert.ok(rider.hits < hits);
    assert.equal(being(rider).paralyzed, true);
    assert.ok(s.world.items.equippedOn(rider.serial, 25), 'still riding');
  });

  test('Frenzied Whirlwind strikes all within two tiles, again and again for two seconds', async () => {
    const { s, being, specials, fighter, swing } = await world();
    const a = fighter(1, 30, LAJATANG, { [FENCING]: 100, [NINJITSU]: 100 });
    const b = fighter(2, 31, undefined, {});
    const c = fighter(3, 32, undefined, {});
    const far = fighter(4, 35, undefined, {});
    // Criminals, whom the whirl may strike (an innocent bystander is spared).
    for (const m of [b, c, far]) {
      m.hits = m.hitsMax = 500;
      being(m).setCriminal(true);
    }
    specials.choose(being(a), FRENZIED_WHIRLWIND);
    swing(a, b);
    // Fencing and Ninjitsu make two hundred: 30 - 5.
    assert.equal(a.mana, 75);
    const once = c.hits;
    assert.ok(once < 500, 'struck at once');
    s.clock.advance(2100);
    // Four more, each 10 to 32 at a hundred in Ninjitsu.
    assert.ok(once - c.hits >= 40 && once - c.hits <= 128, `${once - c.hits}`);
    assert.equal(far.hits, 500);
  });

  test('Block from High Seas (Publish 71): harder to hit, blows and spells at the blocker weaker, and their own too, for three seconds', async () => {
    const { s, being, rules, specials, fighter, swing } = await world('hs');
    // (From Mondain's Legacy on a player's move takes Tactics too.)
    const a = fighter(1, 30, NUNCHAKU, { [MACING]: 100, [BUSHIDO]: 120, [TACTICS]: 100 });
    const b = fighter(2, 31, KATANA, { [SWORDS]: 100, [TACTICS]: 100 });
    const katana = being(b).weapon;
    const before = withLuck(0, () => rules.blow(being(b), being(a), katana));
    const chance = rules.hitChance(being(b), being(a), katana);
    const own = rules.status(being(a)).damage[1];
    // A quarter less likely to hit with it... (Block takes fifteen from the chance.)
    specials.choose(being(a), BLOCK);
    const plain = rules.hitChance(being(a), being(b), being(a).weapon);
    assert.ok(plain < 0.5 && plain > 0.4, `${plain}`);
    // (Dice of a tenth: a hit, and no parry by a human's twenty in every skill, Mondain's Legacy's Jack of All Trades.)
    swing(a, b, 5000, 0.1);
    assert.ok(s.clilocs(a).includes(1063345));
    // Defense Chance Increase 10 x ((120 - 50) / 70 + 5) = 60, held at 45.
    assert.ok(rules.hitChance(being(b), being(a), katana) < chance);
    // Parrying nothing: blows at them 80 per cent weaker, spells 70.
    const after = withLuck(0, () => rules.blow(being(b), being(a), katana));
    assert.equal(after, Math.floor((before * 20) / 100));
    assert.equal(s.scripts.engine.adjusted('spellDamage', being(b), being(a), 100), 30);
    // Their own blows thirty per cent weaker.
    assert.ok(rules.status(being(a)).damage[1] < own);
    s.clock.advance(3100);
    assert.equal(
      withLuck(0, () => rules.blow(being(b), being(a), katana)),
      before,
    );
    assert.ok(s.clilocs(a).includes(1150286));
  });

  test('Defense Mastery: much more physical resistance and much less harm dealt, for three seconds', async () => {
    const { s, being, rules, specials, fighter, swing } = await world();
    const a = fighter(1, 30, KAMA, { [FENCING]: 100, [TACTICS]: 100, [BUSHIDO]: 120 });
    const b = fighter(2, 31, undefined, {});
    const own = rules.status(being(a)).damage[1];
    specials.choose(being(a), DEFENSE_MASTERY);
    swing(a, b);
    assert.ok(s.clilocs(a).includes(1063353));
    // 50 + 30 x (120 - 50) / 70.
    assert.equal(being(a).resists.physical, 80);
    assert.ok(rules.status(being(a)).damage[1] < own);
    s.clock.advance(3100);
    assert.equal(being(a).resists.physical, 0);
    assert.equal(rules.status(being(a)).damage[1], own);
  });

  test('Nerve Strike hurts through everything and holds the target where they stand; not again for eight seconds', async () => {
    const { s, being, specials, fighter, swing, hitsBy } = await world();
    const a = fighter(1, 30, BOKUTO, { [SWORDS]: 100, [BUSHIDO]: 120 });
    const b = fighter(2, 31, undefined, {});
    b.hits = b.hitsMax = 500;
    const mark = s.events.length;
    specials.choose(being(a), NERVE_STRIKE);
    swing(a, b);
    assert.ok(s.clilocs(a).includes(1063356));
    assert.equal(being(b).frozen, true);
    // The blow and fifteen-seventieths of seventy and ten more.
    assert.equal(500 - b.hits, (hitsBy(a, mark)[0] ?? 0) + 25);
    s.clock.advance(2100);
    assert.equal(being(b).frozen, false);
    specials.choose(being(a), NERVE_STRIKE);
    swing(a, b, 1000);
    assert.equal(being(b).frozen, false);
    assert.ok(s.clilocs(a).includes(1070804), 'resists');
    // Not at one held already.
    being(b).setFrozen(true);
    s.clock.advance(10_000);
    specials.choose(being(a), NERVE_STRIKE);
    swing(a, b);
    assert.equal(s.clilocs(a).at(-1), 1061923);
  });

  test('Talon Strike: a fifth harder, and more harm over three seconds', async () => {
    const { s, being, specials, fighter, swing, hitsBy } = await world();
    const a = fighter(1, 30, TEKAGI, { [FENCING]: 100, [NINJITSU]: 120 });
    const b = fighter(2, 31, undefined, {});
    b.hits = b.hitsMax = 500;
    const mark = s.events.length;
    specials.choose(being(a), TALON_STRIKE);
    swing(a, b);
    assert.ok(s.clilocs(a).includes(1063358));
    s.clock.advance(3500);
    // 10 x (120 - 50) / 70 + 5.
    assert.equal(500 - b.hits, (hitsBy(a, mark)[0] ?? 0) + 15);
  });

  test('Feint: the target does the feinter less harm, with blows and spells, for six seconds', async () => {
    const { s, being, specials, fighter, swing } = await world();
    const a = fighter(1, 30, BOKUTO, { [SWORDS]: 100, [BUSHIDO]: 100 });
    const b = fighter(2, 31, undefined, {});
    const c = fighter(3, 40, undefined, {});
    specials.choose(being(a), FEINT);
    swing(a, b);
    assert.ok(s.clilocs(a).includes(1063360));
    // 20 + 3 x 50 / 7, rounded down: 41.
    const { engine } = s.scripts;
    assert.equal(engine.adjusted('damage', being(b), being(a), 100), 59);
    assert.equal(engine.adjusted('spellDamage', being(b), being(a), 100), 59);
    assert.equal(engine.adjusted('damage', being(c), being(a), 100), 100, 'only the one feinted');
    s.clock.advance(6100);
    assert.equal(engine.adjusted('damage', being(b), being(a), 100), 100);
  });

  test('Dual Wield from High Seas (Publishes 71 and 81): for eight seconds a blow that lands may be followed by a second at six tenths', async () => {
    const { s, being, specials, fighter, swing, hitsBy } = await world('hs');
    // The tekagi's Dual Wield (the sai's came with Publish 81, in place of Block).
    const a = fighter(1, 30, TEKAGI, { [FENCING]: 100, [NINJITSU]: 100, [TACTICS]: 100 });
    const b = fighter(2, 31, undefined, {});
    b.hits = b.hitsMax = 500;
    specials.choose(being(a), DUAL_WIELD);
    swing(a, b, 5000, 0.5);
    assert.ok(s.clilocs(a).includes(1150281));
    const mark = s.events.length;
    // At a one-in-four chance, which the dice hold at nothing.
    swing(a, b, 2000);
    const blows = hitsBy(a, mark);
    assert.equal(blows.length, 2);
    assert.ok(blows[1]! < blows[0]!);
    s.clock.advance(8000);
    assert.ok(s.clilocs(a).includes(1150285));
  });

  test('Double Shot: from a mount, two arrows at once', async () => {
    const { s, being, specials, fighter, swing, hitsBy, mount } = await world();
    const a = fighter(1, 30, YUMI, { [ARCHERY]: 100, [BUSHIDO]: 50 });
    s.give(a, ARROW, 10);
    const b = fighter(2, 32, undefined, {});
    b.hits = b.hitsMax = 500;
    specials.choose(being(a), DOUBLE_SHOT);
    assert.equal(s.clilocs(a).at(-1), 1070770);
    mount(a);
    specials.choose(being(a), DOUBLE_SHOT);
    const mark = s.events.length;
    swing(a, b);
    assert.ok(s.clilocs(a).includes(1063348));
    assert.equal(hitsBy(a, mark).length, 2);
    assert.equal(a.mana, 100 - 30); // Thirty before High Seas (Publish 81 made it thirty-five).
    const left = being(a)
      .pack!.contents()
      .filter((thing) => thing.graphic === ARROW)
      .reduce((sum, thing) => sum + thing.amount, 0);
    assert.equal(left, 8);
  });

  test('Armor Pierce: half as hard again', async () => {
    const { s, being, specials, fighter, swing, hitsBy } = await world();
    const a = fighter(1, 30, SAI, { [FENCING]: 100, [BUSHIDO]: 50 });
    const b = fighter(2, 31, undefined, {});
    b.hits = b.hitsMax = 500;
    let mark = s.events.length;
    swing(a, b);
    const plain = hitsBy(a, mark)[0]!;
    specials.choose(being(a), ARMOR_PIERCE);
    mark = s.events.length;
    swing(a, b);
    assert.equal(hitsBy(a, mark)[0], Math.floor(plain * 1.5));
    assert.ok(s.clilocs(a).includes(1063350));
    assert.ok(s.clilocs(b).includes(1063351));
  });
});

describe('Bushido, Ninjitsu and Honor in the fight', () => {
  test('the moves system is asked at each moment of a swing, and its share of a blow is added', async () => {
    const { s, being, rules, combat, fighter, swing, hitsBy } = await world();
    const a = fighter(1, 30, KATANA, { [SWORDS]: 100, [TACTICS]: 100 });
    const b = fighter(2, 31, undefined, {});
    const clone = fighter(3, 32, undefined, {});
    b.hits = b.hitsMax = clone.hits = clone.hitsMax = 500;
    const plain = withLuck(0, () => rules.blow(being(a), being(b), being(a).weapon));
    const chance = rules.hitChance(being(a), being(b), being(a).weapon);
    const calls: string[] = [];
    let deflecting = false;
    // Only A's swings are noted: B strikes back.
    const ours = (who: Being): boolean => who.serial === a.serial;
    const note = (who: Being, what: string): void => void (ours(who) && calls.push(what));
    s.world.services.set('moves', {
      current: () => undefined,
      clear: () => undefined,
      beforeSwing: (who: Being) => note(who, 'beforeSwing'),
      accuracy: (who: Being) => (ours(who) ? 10 : 0),
      forBlow: (who: Being) =>
        ours(who) ? (note(who, 'forBlow'), { scalar: 2, ignoreArmour: false }) : undefined,
      beforeDamage: (who: Being) => note(who, 'beforeDamage'),
      landed: (who: Being, _t: Being, _w: Weapon, dealt: number) => note(who, `landed ${dealt}`),
      missed: (who: Being) => note(who, 'missed'),
      propertyBonus: (who: Being) => (note(who, 'propertyBonus'), 1),
      struck: (who: Being) => note(who, 'struck'),
      deflect: (who: Being, target: Being) =>
        deflecting && ours(who) ? (note(who, 'deflect'), being(clone)) : target,
      defendMalus: () => 0,
    } as never);
    assert.ok(rules.hitChance(being(a), being(b), being(a).weapon) > chance, 'accuracy counts');
    const mark = s.events.length;
    swing(a, b);
    const harm = hitsBy(a, mark)[0];
    assert.equal(harm, plain * 2);
    assert.deepEqual(calls, [
      'beforeSwing',
      'forBlow',
      'beforeDamage',
      'propertyBonus',
      `landed ${harm}`,
      'struck',
    ]);
    // A miss, at a master of Wrestling.
    calls.length = 0;
    b.skills[WRESTLING] = 1000;
    swing(a, b, 5000, 0.99);
    b.skills[WRESTLING] = 0;
    assert.ok(calls.includes('missed'));
    // A clone takes the blow.
    deflecting = true;
    const [bHits, cloneHits] = [b.hits, clone.hits];
    swing(a, b);
    assert.equal(b.hits, bHits);
    assert.ok(clone.hits < cloneHits);
    // Counter Attack's riposte: one blow at once.
    const riposte = s.events.length;
    withLuck(0, () => combat.counter(being(b), being(a)));
    assert.equal(hitsBy(b, riposte).length, 1);
  });

  test("the Honor virtue: a player's blow is harder by its bonus, and it hears of each blow at its target", async () => {
    const { s, being, rules, fighter, swing } = await world();
    const a = fighter(1, 30, KATANA, { [SWORDS]: 100, [TACTICS]: 100 });
    const b = fighter(2, 31, undefined, {});
    b.hits = b.hitsMax = 500;
    const plain = withLuck(0, () => rules.blow(being(a), being(b), being(a).weapon));
    const heard: string[] = [];
    s.world.services.set('honor', {
      damageBonus: () => 25,
      targetHit: (target: Being, attacker: Being) =>
        void heard.push(`hit ${target.name} by ${attacker.name}`),
      targetMissed: (target: Being, attacker: Being) =>
        void heard.push(`missed ${target.name} by ${attacker.name}`),
    } as never);
    assert.equal(
      withLuck(0, () => rules.blow(being(a), being(b), being(a).weapon)),
      Math.floor((plain * 125) / 100),
    );
    swing(a, b);
    // A miss, at a master of Wrestling.
    b.skills[WRESTLING] = 1000;
    swing(a, b, 5000, 0.99);
    assert.ok(heard.includes('hit F2 by F1'));
    assert.ok(heard.includes('missed F2 by F1'));

    // Before Samurai Empire it is not asked.
    const aos = await world('aos');
    const c = aos.fighter(1, 30, KATANA, { [SWORDS]: 100, [TACTICS]: 100 });
    const d = aos.fighter(2, 31, undefined, {});
    const before = withLuck(0, () =>
      aos.rules.blow(aos.being(c), aos.being(d), aos.being(c).weapon),
    );
    aos.s.world.services.set('honor', { damageBonus: () => 25 } as never);
    assert.equal(
      withLuck(0, () => aos.rules.blow(aos.being(c), aos.being(d), aos.being(c).weapon)),
      before,
    );
  });
});
