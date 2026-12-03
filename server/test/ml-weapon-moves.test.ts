import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { buildApi } from '../src/admin/admin-api.ts';
import { scene, withLuck } from './support/scene.ts';

/**
 * Mondain's Legacy's six weapon special moves (game/combat/weapon-abilities.ts):
 * Bladeweave, Force Arrow, Lightning Arrow, Psychic Attack, Serpent Arrow
 * and Force of Nature. None of them is had before that era.
 */

const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const [SWORDS, ARCHERY, MACING, TACTICS, POISONING] = [
  'Swordsmanship',
  'Archery',
  'Mace Fighting',
  'Tactics',
  'Poisoning',
].map(skill) as [number, number, number, number, number];
const MACHETE = 0x2d35,
  LONGBOW = 0x2d1e,
  SHORTBOW = 0x2d2b,
  WILD_STAFF = 0x2d25,
  ARROW = 0x0f3f;
/** The client's numbers for the moves. */
const BLADEWEAVE = 24,
  FORCE_ARROW = 25,
  LIGHTNING_ARROW = 26,
  PSYCHIC_ATTACK = 27,
  SERPENT_ARROW = 28,
  FORCE_OF_NATURE = 29;

interface Specials {
  choose(who: Being, index: number): void;
  chosen(who: Being): string | undefined;
  accuracy(who: Being): number;
  beforeSwing(attacker: Being, target: Being): void;
  forBlow(attacker: Being, target?: Being): { scalar: number; ignoreArmour: boolean } | undefined;
  landed(attacker: Being, target: Being, weapon: Being['weapon'], dealt: number): boolean;
  missed(attacker: Being, target: Being): boolean;
  spendsNoAmmo(who: Being): boolean;
  defendMalus(defender: Being, attacker: Being): number;
}

/** A world in an era with the four weapons, each with its two moves. */
async function world(era: EraKey) {
  const s = scene();
  const bow = { range: 10, effect: 0xf42, ammo: ARROW };
  s.world.content = {
    ...s.world.content,
    weapons: new Map([
      ...s.world.content.weapons,
      [
        MACHETE,
        {
          skill: SWORDS,
          damage: [13, 15],
          speed: 41,
          aos: { damage: [11, 15], speed: 41, abilities: ['DefenseMastery', 'Bladeweave'] },
        },
      ],
      [
        LONGBOW,
        {
          skill: ARCHERY,
          damage: [12, 16],
          speed: 27,
          ranged: bow,
          aos: { damage: [15, 19], speed: 27, abilities: ['ForceArrow', 'SerpentArrow'] },
        },
      ],
      [
        SHORTBOW,
        {
          skill: ARCHERY,
          damage: [9, 11],
          speed: 60,
          ranged: bow,
          aos: { damage: [9, 11], speed: 60, abilities: ['LightningArrow', 'PsychicAttack'] },
        },
      ],
      [
        WILD_STAFF,
        {
          skill: MACING,
          damage: [10, 13],
          speed: 48,
          aos: { damage: [10, 13], speed: 48, abilities: ['Block', 'ForceOfNature'] },
        },
      ],
    ]),
  };
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const being = (mobile: Mobile): Being => s.scripts.being(mobile);
  const specials = s.world.services.get('weapon-abilities') as unknown as Specials;
  /** A fighter at a spot with a weapon in hand, a hundred in its skill and in Tactics, and mana to spare. */
  const fighter = (serial: number, x: number, graphic: number, skills: Record<number, number>) => {
    const m = s.person(serial, `F${serial}`, x, 30, { [TACTICS]: 100, ...skills });
    m.mana = m.manaMax = 100;
    s.world.items.create(graphic, { kind: 'equipped', parent: m.serial, layer: 2 });
    return m;
  };
  /** A blow with the chosen move that lands. */
  const land = (a: Mobile, b: Mobile, luck = 0.99): boolean =>
    withLuck(luck, () => {
      specials.beforeSwing(being(a), being(b));
      return specials.landed(being(a), being(b), being(a).weapon, 5);
    });
  const pack = (m: Mobile): ItemRecord => s.world.items.equippedOn(m.serial, 21)!;
  return { s, being, specials, fighter, land, pack };
}

describe("Mondain's Legacy's weapon special moves", () => {
  test('none is had before the era; in it each takes the weapon skill and Tactics', async () => {
    for (const era of ['se', 'ml'] as const) {
      const { s, being, specials, fighter } = await world(era);
      const archer = fighter(1, 30, LONGBOW, { [ARCHERY]: 100 });
      specials.choose(being(archer), FORCE_ARROW);
      assert.equal(specials.chosen(being(archer)), era === 'ml' ? 'ForceArrow' : undefined, era);
      if (era === 'se') assert.equal(s.clilocs(archer).at(-1), 1063024, 'not right now');
    }
    const { s, being, specials, fighter } = await world('ml');
    // The secondary wants ninety in both.
    const novice = fighter(1, 30, LONGBOW, { [ARCHERY]: 100, [TACTICS]: 80 });
    specials.choose(being(novice), SERPENT_ARROW);
    assert.equal(specials.chosen(being(novice)), undefined);
    assert.equal(s.clilocs(novice).at(-1), 1079308, 'weapon and tactics skill');
    specials.choose(being(novice), FORCE_ARROW);
    assert.equal(specials.chosen(being(novice)), 'ForceArrow', 'the primary wants seventy');
  });

  test('Bladeweave weaves into another move for the blow, at its own thirty mana', async () => {
    const { s, being, specials, fighter } = await world('ml');
    // Bushido enough for Block and Feint, which are woven only for one who could use them.
    const a = fighter(1, 30, MACHETE, { [SWORDS]: 100, [skill('Bushido')]: 90 });
    const b = s.person(2, 'B', 31, 30);
    specials.choose(being(a), BLADEWEAVE);
    assert.equal(specials.chosen(being(a)), 'Bladeweave');
    // The fourth of the nine: Crushing Blow, half as hard again.
    withLuck(3.5 / 9, () => specials.beforeSwing(being(a), being(b)));
    assert.equal(specials.forBlow(being(a), being(b))?.scalar, 1.5);
    assert.equal(specials.chosen(being(a)), 'Bladeweave', 'still Bladeweave, as chosen');
    withLuck(0.99, () => specials.landed(being(a), being(b), being(a).weapon, 5));
    assert.ok(s.clilocs(a).includes(1072841), 'You weave your blade to the ~1_type~ position');
    assert.equal(s.clilocs(a).at(-1), 1060090, 'You have delivered a crushing blow!');
    // Thirty, Bladeweave's, where a Crushing Blow alone costs twenty; ten off, for the Bushido with a human's twenty in every
    // other skill (Jack of All Trades) comes to three hundred in the fighting skills.
    assert.equal(a.mana, 80);
    assert.equal(specials.chosen(being(a)), undefined, 'spent');

    // Woven into Block, its accuracy is the blow's.
    a.mana = 100;
    s.clock.advance(4000);
    specials.choose(being(a), BLADEWEAVE);
    withLuck(7.5 / 9, () => specials.beforeSwing(being(a), being(b)));
    // (Before High Seas a Block takes nothing off the blow's chance: Publish 71's rework did.)
    assert.equal(specials.accuracy(being(a)), 0);
    // A miss: what was woven goes with the swing, and Bladeweave stays chosen for the next.
    specials.missed(being(a), being(b));
    assert.equal(specials.accuracy(being(a)), 0);
    assert.equal(specials.chosen(being(a)), 'Bladeweave');
  });

  test('Force Arrow: the target dodges the archer less for ten seconds, and may lose its foe', async () => {
    const { s, being, specials, fighter, land } = await world('ml');
    const a = fighter(1, 30, LONGBOW, { [ARCHERY]: 100 });
    const b = s.person(2, 'B', 35, 30);
    const c = s.person(3, 'C', 36, 30);
    being(b).setWarMode(true);
    specials.choose(being(a), FORCE_ARROW);
    land(a, b, 0);
    assert.ok(s.clilocs(a).includes(1074381), 'You fire an arrow of pure force.');
    assert.ok(s.clilocs(b).includes(1074382), 'You are struck by a force arrow!');
    assert.equal(a.mana, 90); // Fifteen before High Seas (Publish 81 made it twenty), less five.
    assert.equal(being(b).warMode, false, 'four times in ten, out of war mode');
    assert.equal(specials.defendMalus(being(b), being(a)), 10);
    assert.equal(specials.defendMalus(being(b), being(c)), 0, 'against the archer alone');
    s.clock.advance(10_100);
    assert.equal(specials.defendMalus(being(b), being(a)), 0, 'ten seconds');
  });

  test('Lightning Arrow arcs to two others at most, and spends no arrow', async () => {
    const { s, being, specials, fighter, land, pack } = await world('ml');
    const a = fighter(1, 30, SHORTBOW, { [ARCHERY]: 100 });
    s.world.items.create(ARROW, { kind: 'container', parent: pack(a).serial, x: 1, y: 1 }, 10);
    const b = s.person(2, 'B', 34, 30);
    const others = [3, 4, 5].map((serial) => s.person(serial, `O${serial}`, 34, 30 + serial - 2));
    for (const m of [b, ...others]) m.hits = m.hitsMax;
    // Criminals: the lightning spares the innocent.
    for (const m of others) being(m).setCriminal(true);
    specials.choose(being(a), LIGHTNING_ARROW);
    assert.equal(specials.spendsNoAmmo(being(a)), true);
    land(a, b);
    assert.equal(specials.spendsNoAmmo(being(a)), false, 'spent');
    const hurt = others.filter((m) => m.hits < m.hitsMax);
    assert.equal(hurt.length, 2);
    for (const m of hurt) assert.ok(m.hitsMax - m.hits >= 29 * 0.5, `${m.hitsMax - m.hits} harm`);
    assert.equal(
      b.hits,
      b.hitsMax,
      'the blow is the target’s harm; the lightning is for the others',
    );
    assert.equal(a.mana, 85);
  });

  test('Psychic Attack: spells weaker and dearer for ten seconds', async () => {
    const { s, being, specials, fighter, land } = await world('ml');
    const a = fighter(1, 30, SHORTBOW, { [ARCHERY]: 100 });
    const b = s.person(2, 'B', 34, 30);
    specials.choose(being(a), PSYCHIC_ATTACK);
    land(a, b);
    assert.ok(s.clilocs(b).includes(1074384), 'Your mind is attacked by psychic force!');
    assert.deepEqual(being(b).data['laid psychic attack'], {
      spellDamage: -15,
      lowerManaCost: -15,
    });
    assert.equal(a.mana, 75);
    s.clock.advance(10_100);
    assert.equal(being(b).data['laid psychic attack'], undefined);
  });

  test('Serpent Arrow poisons by Poisoning', async () => {
    for (const [poisoning, level] of [
      [0, 0],
      [70, 1],
      [90, 2],
      [100, 3],
    ] as const) {
      const { s, being, specials, fighter, land } = await world('ml');
      const a = fighter(1, 30, LONGBOW, { [ARCHERY]: 100, [POISONING]: poisoning });
      const b = s.person(2, 'B', 34, 30);
      specials.choose(being(a), SERPENT_ARROW);
      land(a, b);
      assert.equal(being(b).poisonLevel, level, `at ${poisoning} Poisoning`);
    }
  });

  test('Force of Nature: harm a second later, and harder blows until twenty seconds pass without one', async () => {
    const { s, being, specials, fighter, land } = await world('ml');
    const a = fighter(1, 30, WILD_STAFF, { [MACING]: 100 });
    const b = s.person(2, 'B', 31, 30);
    const c = s.person(3, 'C', 32, 30);
    b.hits = b.hitsMax;
    specials.choose(being(a), FORCE_OF_NATURE);
    land(a, b);
    assert.ok(s.clilocs(a).includes(1074374), 'You attack your enemy with the force of nature!');
    assert.equal(a.mana, 65); // Forty before High Seas (Publish 81 made it thirty-five), less five.
    assert.equal(b.hits, b.hitsMax);
    withLuck(0, () => s.clock.advance(1100));
    assert.equal(b.hitsMax - b.hits, 15, 'fifteen to thirty-five, through resistances');
    // Strength 60: the least, half as hard again; at no one else.
    assert.equal(specials.forBlow(being(a), being(b))?.scalar, 1.5);
    assert.equal(specials.forBlow(being(a), being(c)), undefined);
    // A blow landing keeps it going past twenty seconds.
    s.clock.advance(15_000);
    specials.landed(being(a), being(b), being(a).weapon, 5);
    s.clock.advance(15_000);
    assert.equal(specials.forBlow(being(a), being(b))?.scalar, 1.5);
    s.clock.advance(21_000);
    assert.equal(specials.forBlow(being(a), being(b)), undefined, 'twenty seconds without a blow');
  });
});

describe("the gnarled staff's moves", () => {
  test('Paralyzing Blow before High Seas, Force of Nature from it, as Publish 81 gave it', async () => {
    const GNARLED_STAFF = 0x13f8;
    const PARALYZING_BLOW = 11;
    for (const era of ['aos', 'se', 'ml', 'sa', 'hs'] as const) {
      // The item catalogue's gnarled staff, as the era has it.
      const { s, being, specials } = await world(era);
      const m = s.person(1, 'Mage', 30, 30, { [MACING]: 100, [TACTICS]: 100 });
      m.mana = m.manaMax = 100;
      s.world.items.create(GNARLED_STAFF, { kind: 'equipped', parent: m.serial, layer: 2 });
      const hs = era === 'hs';
      specials.choose(being(m), PARALYZING_BLOW);
      assert.equal(specials.chosen(being(m)), hs ? undefined : 'ParalyzingBlow', era);
      specials.choose(being(m), FORCE_OF_NATURE);
      assert.equal(specials.chosen(being(m)), hs ? 'ForceOfNature' : undefined, era);
    }
  });
});

describe('the weapon view of the panel and the API', () => {
  test("a weapon's moves are the era's: the gnarled staff's Paralyzing Blow before High Seas", async () => {
    for (const [era, moves] of [
      ['lbr', null],
      ['se', ['ConcussionBlow', 'ParalyzingBlow']],
      ['sa', ['ConcussionBlow', 'ParalyzingBlow']],
      ['hs', ['ConcussionBlow', 'ForceOfNature']],
    ] as const) {
      // The item catalogue's, as the era has it.
      const { s } = await world(era);
      const api = buildApi({
        ctx: { world: s.world, scripts: s.scripts, npcs: s.npcs, combat: s.combat } as never,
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
      const answer = (await api.reads['/api/weapons']!(
        'boss' as never,
        new URLSearchParams({ q: '0x13f8' }),
      )) as { weapons: { itemId: number; moves: string[] | null }[] };
      const staff = answer.weapons.find((w) => w.itemId === 0x13f8);
      assert.deepEqual(staff?.moves, moves, era);
    }
  });
});

describe("a weapon's move in a mana phasing orb's phase (Stygian Abyss)", () => {
  test("costs no mana, and spends one of the phase's uses", async () => {
    const { s, being, specials, fighter, land } = await world('sa');
    const archer = fighter(1, 30, LONGBOW, { [ARCHERY]: 100 });
    const foe = fighter(2, 31, LONGBOW, { [ARCHERY]: 100 });
    const phases = s.world.services.get('treasure-artifacts') as unknown as {
      beginPhase(who: Being): boolean;
      phased(who: Being): boolean;
    };
    assert.ok(phases.beginPhase(being(archer)));
    specials.choose(being(archer), FORCE_ARROW);
    assert.equal(specials.chosen(being(archer)), 'ForceArrow');
    land(archer, foe);
    assert.equal(archer.mana, 100, 'nothing paid');
    // Out of the phase, it is paid for.
    s.clock.advance(5000);
    while (phases.phased(being(archer)))
      (
        s.world.services.get('treasure-artifacts') as unknown as {
          spendPhase(who: Being): void;
        }
      ).spendPhase(being(archer));
    specials.choose(being(archer), FORCE_ARROW);
    land(archer, foe);
    assert.ok(archer.mana < 100, 'paid');
  });
});
