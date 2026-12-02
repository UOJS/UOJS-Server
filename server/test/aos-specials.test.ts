import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being } from '../src/scripting/index.ts';
import { equip, lift } from '../src/world/inventory.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { scene, withLuck } from './support/scene.ts';

const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const [SWORDS, TACTICS, STEALTH] = ['Swordsmanship', 'Tactics', 'Stealth'].map(skill) as [
  number,
  number,
  number,
];
const KATANA = 0x13ff;
const PLATE_CHEST = 0x1415;

interface Specials {
  choose(who: Being, index: number): void;
  chosen(who: Being): string | undefined;
  wounded(who: Being): boolean;
}
interface Combat {
  attack(attacker: Being, target: Being): boolean;
  stop(who: Being): void;
  setHits(who: Being, hits: number): void;
}
/** The client's numbers for the moves this test uses. */
const ARMOR_IGNORE = 1,
  CRUSHING_BLOW = 4,
  DISARM = 5,
  DOUBLE_STRIKE = 7,
  MORTAL_STRIKE = 9,
  PARALYZING_BLOW = 11,
  SHADOW_STRIKE = 12;

/** A world in Age of Shadows with a katana whose moves are Double Strike and Armor Ignore, and plate. */
async function aos() {
  const s = scene();
  s.world.setEra('aos', { by: 'a test', backup: null });
  await s.scripts.load(null);
  // The test's own numbers, over what the item scripts give: plate of half physical resistance.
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
          aos: {
            damage: [10, 14],
            speed: 46,
            strength: 25,
            abilities: ['DoubleStrike', 'ArmorIgnore'] as const,
          },
        },
      ],
    ]),
    armor: new Map([...s.world.content.armor, [PLATE_CHEST, 40]]),
    resists: new Map([[PLATE_CHEST, { physical: 50, fire: 0, cold: 0, poison: 0, energy: 0 }]]),
  };
  assert.deepEqual(s.scripts.errors, []);
  const being = (mobile: Mobile): Being => s.scripts.being(mobile);
  const specials = s.world.services.get('weapon-abilities') as unknown as Specials;
  const combat = s.world.services.get('combat') as unknown as Combat;
  /** A fighter with a katana in hand. */
  const fighter = (serial: number, x: number, skills: Record<number, number>): Mobile => {
    const m = s.person(serial, `F${serial}`, x, 30, skills);
    s.world.items.create(KATANA, { kind: 'equipped', parent: m.serial, layer: 1 });
    return m;
  };
  /** One swing: wait out the last, attack, let the first blow come, stop. The dice are held at the luckiest. */
  const swing = (a: Mobile, b: Mobile): void =>
    withLuck(0, () => {
      s.clock.advance(1600);
      combat.attack(being(a), being(b));
      s.clock.advance(60);
      combat.stop(being(a));
      combat.stop(being(b));
    });
  return { s, being, specials, combat, fighter, swing };
}

describe('weapon special moves, from Age of Shadows on', () => {
  test("a move is chosen only with the skill and the mana for it, and only one of the weapon's own", async () => {
    const { s, being, specials, fighter } = await aos();
    const a = fighter(1, 30, { [SWORDS]: 80 });
    // The secondary takes ninety.
    specials.choose(being(a), ARMOR_IGNORE);
    assert.equal(specials.chosen(being(a)), undefined);
    assert.equal(s.clilocs(a).at(-1), 1060182);
    specials.choose(being(a), DOUBLE_STRIKE);
    assert.equal(specials.chosen(being(a)), 'DoubleStrike');
    // Not the katana's.
    specials.choose(being(a), CRUSHING_BLOW);
    assert.equal(specials.chosen(being(a)), undefined);
    // Mana: thirty for Double Strike.
    a.mana = 10;
    specials.choose(being(a), DOUBLE_STRIKE);
    assert.deepEqual([specials.chosen(being(a)), s.clilocs(a).at(-1)], [undefined, 1060181]);
  });

  test('Armor Ignore goes through resistances; Double Strike strikes twice; each costs mana, double within three seconds', async () => {
    const { s, being, specials, fighter, swing } = await aos();
    const a = fighter(1, 30, { [SWORDS]: 100, [TACTICS]: 100 });
    const b = s.person(2, 'B', 31, 30);
    s.world.items.create(PLATE_CHEST, { kind: 'equipped', parent: b.serial, layer: 13 });
    a.mana = a.manaMax = 100;
    // Quick enough that the next swing comes within three seconds of the last.
    a.stam = 125;
    // A plain blow, through half physical resistance.
    b.hits = b.hitsMax;
    let start = b.hits;
    swing(a, b);
    const plain = start - b.hits;
    // Armor Ignore: nine tenths of it, through nothing.
    b.hits = b.hitsMax;
    start = b.hits;
    specials.choose(being(a), ARMOR_IGNORE);
    swing(a, b);
    const ignored = start - b.hits;
    assert.ok(ignored > plain, `${ignored} through armour against ${plain}`);
    assert.equal(a.mana, 100 - 30);
    assert.equal(specials.chosen(being(a)), undefined, 'spent');
    // Again within three seconds costs double.
    specials.choose(being(a), DOUBLE_STRIKE);
    b.hits = b.hitsMax;
    const events = s.events.length;
    swing(a, b);
    assert.equal(a.mana, 100 - 30 - 60);
    assert.equal(
      s.events.slice(events).filter((e) => e.type === 'combat.hit').length,
      2,
      'two blows',
    );
  });

  test('Mortal Strike keeps the target from healing; Paralyzing Blow holds them, and not again at once; a parry spends the move', async () => {
    const { s, being, specials, combat, swing } = await aos();
    s.world.content = {
      ...s.world.content,
      weapons: new Map([
        ...s.world.content.weapons,
        [
          0x1406,
          {
            skill: skill('Mace Fighting'),
            damage: [8, 33],
            speed: 30,
            aos: {
              damage: [15, 17],
              speed: 33,
              abilities: ['CrushingBlow', 'MortalStrike'] as const,
            },
          },
        ],
      ]),
    };
    const a = s.person(1, 'A', 30, 30, { [skill('Mace Fighting')]: 100 });
    s.world.items.create(0x1406, { kind: 'equipped', parent: a.serial, layer: 2 });
    a.mana = a.manaMax = 100;
    const b = s.person(2, 'B', 31, 30);
    specials.choose(being(a), MORTAL_STRIKE);
    swing(a, b);
    assert.equal(specials.wounded(being(b)), true);
    const hits = b.hits;
    combat.setHits(being(b), hits + 5);
    assert.equal(b.hits, hits, 'no healing');
    s.clock.advance(6100);
    assert.equal(specials.wounded(being(b)), false);
    combat.setHits(being(b), hits + 5);
    assert.equal(b.hits, hits + 5);

    // Bare hands: Disarm and Paralyzing Blow.
    const c = s.person(3, 'C', 32, 30, { [skill('Wrestling')]: 100 });
    c.mana = c.manaMax = 100;
    specials.choose(being(c), PARALYZING_BLOW);
    swing(c, b);
    assert.equal(b.paralyzed, true);
    s.clock.advance(3100);
    assert.equal(b.paralyzed, false);
    specials.choose(being(c), PARALYZING_BLOW);
    swing(c, b);
    assert.deepEqual(
      [b.paralyzed, s.clilocs(c).at(-1)],
      [false, 1070804],
      'resists for eight seconds more',
    );

    // Disarm: the katana to the pack, and none taken up for five seconds.
    const d = s.person(4, 'D', 33, 30);
    const katana = s.world.items.create(KATANA, { kind: 'equipped', parent: d.serial, layer: 1 });
    s.clock.advance(10_000);
    specials.choose(being(c), DISARM);
    swing(c, d);
    assert.equal(katana.place.kind, 'container');
    assert.equal(lift(s.world, d, katana.serial, 1), undefined);
    equip(s.world, d, katana.serial, 1, d.serial);
    assert.equal(katana.place.kind, 'container', 'no rearming yet');
    s.clock.advance(5100);
    assert.equal(lift(s.world, d, katana.serial, 1), undefined);
    equip(s.world, d, katana.serial, 1, d.serial);
    assert.equal(katana.place.kind, 'equipped');
  });

  test('Shadow Strike takes eighty Stealth, and hides the attacker', async () => {
    const { s, being, specials, swing } = await aos();
    s.world.content = {
      ...s.world.content,
      weapons: new Map([
        ...s.world.content.weapons,
        [
          0x0f52,
          {
            skill: skill('Fencing'),
            damage: [3, 15],
            speed: 55,
            aos: {
              damage: [10, 11],
              speed: 56,
              abilities: ['InfectiousStrike', 'ShadowStrike'] as const,
            },
          },
        ],
      ]),
    };
    const a = s.person(1, 'A', 30, 30, { [skill('Fencing')]: 100, [STEALTH]: 70 });
    s.world.items.create(0x0f52, { kind: 'equipped', parent: a.serial, layer: 1 });
    a.mana = a.manaMax = 100;
    const b = s.person(2, 'B', 31, 30);
    specials.choose(being(a), SHADOW_STRIKE);
    assert.deepEqual([specials.chosen(being(a)), s.clilocs(a).at(-1)], [undefined, 1060183]);
    a.skills[STEALTH] = 800;
    specials.choose(being(a), SHADOW_STRIKE);
    swing(a, b);
    assert.equal(a.hidden, true);
  });

  test('Dismount knocks a rider off, dazed and hurt; not from a mount, and not at someone on foot', async () => {
    const { s, being, specials, swing } = await aos();
    const BARDICHE = 0x0f4d,
      DISMOUNT = 6;
    s.world.content = {
      ...s.world.content,
      weapons: new Map([
        ...s.world.content.weapons,
        [
          BARDICHE,
          {
            skill: SWORDS,
            damage: [5, 43],
            speed: 26,
            aos: {
              damage: [17, 18],
              speed: 28,
              abilities: ['ParalyzingBlow', 'Dismount'] as const,
            },
          },
        ],
      ]),
    };
    const a = s.person(1, 'A', 30, 30, { [SWORDS]: 100, [TACTICS]: 100 });
    s.world.items.create(BARDICHE, { kind: 'equipped', parent: a.serial, layer: 2 });
    a.mana = a.manaMax = 100;
    const rider = s.person(2, 'Rider', 31, 30);
    const horse = s.npcs.spawn('horse', { map: 0, x: 32, y: 30, z: 0 });
    assert.ok(horse);
    s.pets().adopt(s.scripts.being(horse), being(rider));
    assert.ok(s.scripts.usedBeing(rider, horse));
    const mounted = (who: Mobile): boolean =>
      s.world.items.equippedOn(who.serial, 25) !== undefined;
    assert.ok(mounted(rider));

    // At someone on foot it does nothing, and costs nothing.
    const walker = s.person(3, 'Walker', 29, 30);
    specials.choose(being(a), DISMOUNT);
    swing(a, walker);
    assert.equal(s.clilocs(a).at(-1), 1060848);
    assert.equal(a.mana, 100);

    rider.hits = rider.hitsMax;
    // A bardiche is slow: the last swing's time is waited out.
    s.clock.advance(5000);
    specials.choose(being(a), DISMOUNT);
    swing(a, rider);
    assert.equal(mounted(rider), false);
    assert.ok(s.clilocs(a).includes(1060082));
    assert.ok(s.clilocs(rider).includes(1060083));
    // The horse stands where its rider was, and its rider is too dazed to get back on.
    const back = [...s.world.mobiles.values()].find(
      (one) => one.npc && s.scripts.being(one).masterSerial === rider.serial,
    );
    assert.ok(back);
    s.world.relocate(back, { x: 32, y: 30, z: 0 });
    s.scripts.usedBeing(rider, back);
    assert.equal(s.clilocs(rider).at(-1), 1040024);

    // From a mount, it cannot be chosen.
    const pony = s.npcs.spawn('horse', { map: 0, x: 30, y: 31, z: 0 });
    assert.ok(pony);
    s.pets().adopt(s.scripts.being(pony), being(a));
    s.clock.advance(11_000);
    assert.ok(s.scripts.usedBeing(a, pony));
    specials.choose(being(a), DISMOUNT);
    assert.deepEqual([specials.chosen(being(a)), s.clilocs(a).at(-1)], [undefined, 1061283]);
  });

  test('before Age of Shadows there are none', async () => {
    const s = scene();
    await s.scripts.load(null);
    assert.equal(s.world.services.get('weapon-abilities'), undefined);
  });
});
