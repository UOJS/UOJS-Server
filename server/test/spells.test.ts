import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { ManualClock } from '@uojs/protocol';
import { UoClient } from '@uojs/client';
import { defaultConfig } from '../src/config.ts';
import { UoServer } from '../src/server.ts';
import { createLogger } from '../src/log.ts';
import { withGame } from './support/game.ts';
import { ScriptSystem } from '../src/scripting/runtime.ts';
import { AfflictionSystem } from './support/engines.ts';
import { CombatSystem } from './support/engines.ts';
import { GameLoop } from '../src/world/game-loop.ts';
import { answerTarget } from '../src/world/interaction.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Law } from '../src/world/law.ts';
import { MagicSystem, Reagent } from './support/engines.ts';
import { Mobile } from '../src/world/mobile.ts';
import { NpcSystem } from './support/engines.ts';
import {
  RUNE,
  SPELLBOOK,
  STARTING_SPELLS,
  hasSpell,
  inscribe,
  scrollOf,
  scrollSpell,
  spellList,
  withSpells,
} from '../src/world/spellbook.ts';
import { World } from '../src/world/world.ts';
import { TEST_CITIES, TEST_MAPS, testTerrain, writeClientData } from './support/terrain.ts';

const MAGERY = 25,
  RESIST = 26,
  MEDITATION = 46,
  EVAL = 16;
const PACK = 0x0e75,
  GATE = 0x0f6c;
const S = {
  clumsy: 1,
  heal: 4,
  magicArrow: 5,
  reactive: 7,
  weaken: 8,
  cure: 11,
  harm: 12,
  protection: 15,
  strength: 16,
  bless: 17,
  fireball: 18,
  poison: 20,
  teleport: 22,
  curse: 27,
  lightning: 30,
  manaDrain: 31,
  recall: 32,
  reflect: 36,
  paralyze: 38,
  energyBolt: 42,
  mark: 45,
  flamestrike: 51,
  gate: 52,
  earthquake: 57,
  wall: 24,
  fireField: 28,
  dispelField: 34,
  poisonField: 39,
  paralyzeField: 47,
  energyField: 50,
} as const;

describe('magery in simulated time', () => {
  interface Scene {
    clock: ManualClock;
    world: World;
    combat: CombatSystem;
    justice: Law;
    afflictions: AfflictionSystem;
    magic: MagicSystem;
    /** A mage with a full book, plenty of reagents and skill enough never to fizzle. */
    mage(serial: number, name: string, x?: number, y?: number, magery?: number): Mobile;
    packOf(mobile: Mobile): ItemRecord;
    told(mobile: Mobile): string[];
    packets(mobile: Mobile, id: number): Buffer[];
    /** Casts and, once the words are said, answers the target cursor. Returns what the caster was told meanwhile. */
    cast(
      caster: Mobile,
      spell: number,
      at?: Mobile | ItemRecord | { x: number; y: number },
      scroll?: ItemRecord,
    ): string[];
  }
  const scene = (withTerrain = false): Scene => {
    const clock = new ManualClock();
    const world = new World(TEST_MAPS);
    if (withTerrain) {
      const terrain = testTerrain();
      world.tileData = terrain.data;
      world.map(0).tiles = terrain.tiles;
    }
    world.content = {
      ...world.content,
      regions: [{ name: 'Lawful', guarded: true, rects: [[0, 0, 12, 12]] }],
    };
    const loop = new GameLoop(clock, 50, (error) => {
      throw error;
    });
    const npcs = new NpcSystem(world, loop);
    const combat = new CombatSystem(world, loop, npcs);
    npcs.combat = combat;
    // Whoever is struck by a spell fights back, which is right in the game and in the way here: these tests
    // measure what the spells themselves do, so nobody raises a fist.
    combat.attack = () => false;
    const afflictions = new AfflictionSystem(world, loop, combat);
    const magic = new MagicSystem(world, loop, combat, afflictions);
    // What a spellbook, a scroll, a rune and a moongate are is said by their scripts.
    const scripts = new ScriptSystem({
      world,
      loop,
      npcs,
      combat,
      afflictions,
      log: createLogger('silent'),
      teleport: (mobile, to) => world.relocate(mobile, to),
    });
    npcs.scripts = scripts;
    withGame(scripts);
    void scripts.load(null);
    world.arrived = (mobile) => scripts.stepped(mobile);
    loop.start();
    const sent = new Map<Mobile, Buffer[]>();
    const told: Scene['told'] = (mobile) =>
      (sent.get(mobile) ?? [])
        .filter((p) => p[0] === 0x1c)
        .map((p) => p.subarray(44, p.length - 1).toString('latin1'));
    const packOf: Scene['packOf'] = (mobile) => {
      const pack = world.items.equippedOn(mobile.serial, 21);
      assert.ok(pack);
      return pack;
    };
    return {
      clock,
      world,
      combat,
      afflictions,
      magic,
      told,
      packOf,
      // The law is one of the game's scripts: whatever the world has been given once those are read.
      get justice() {
        return world.law;
      },
      packets: (mobile, id) => (sent.get(mobile) ?? []).filter((p) => p[0] === id),
      mage(serial, name, x = 30, y = 30, magery = 120) {
        const record = {
          serial,
          name,
          female: false,
          body: 400,
          hue: 0,
          map: 0,
          x,
          y,
          z: 0,
          direction: 0,
          str: 50,
          dex: 50,
          int: 100,
          skills: { [MAGERY]: magery * 10 },
        };
        world.addCharacter(record);
        const mobile = new Mobile(record);
        const packets: Buffer[] = [];
        sent.set(mobile, packets);
        mobile.client = { version: undefined, send: (packet) => void packets.push(packet) };
        world.add(mobile);
        const pack = world.items.create(PACK, { kind: 'equipped', parent: serial, layer: 21 });
        const book = world.items.create(SPELLBOOK, {
          kind: 'container',
          parent: pack.serial,
          x: 1,
          y: 1,
        });
        world.items.setData(book, withSpells((1n << 64n) - 1n));
        for (const reagent of Object.values(Reagent))
          world.items.create(reagent, { kind: 'container', parent: pack.serial, x: 1, y: 1 }, 20);
        return mobile;
      },
      cast(caster, spell, at, scroll) {
        const before = told(caster).length;
        // Past the three quarters of a second a caster needs between spells.
        clock.advance(800);
        magic.cast(caster, spell, scroll);
        clock.advance(2400);
        const request = caster.targetRequest;
        if (request && at) {
          const answer =
            'serial' in at
              ? { serial: at.serial, x: 0, y: 0, z: 0 }
              : { serial: 0, x: at.x, y: at.y, z: 0 };
          answerTarget(caster, request.id, false, answer);
        }
        return told(caster).slice(before);
      },
    };
  };
  /** Runs with dice that always roll the same, for the parts of magic that are chance. */
  const withLuck = <T>(roll: number, run: () => T): T => {
    const real = Math.random;
    Math.random = () => roll;
    try {
      return run();
    } finally {
      Math.random = real;
    }
  };
  const reagents = (s: Scene, mobile: Mobile, reagent: number): number =>
    s.world.items.childrenOf(s.packOf(mobile).serial).find((i) => i.itemId === reagent)?.amount ??
    0;

  test("the table is sound: every spell has its circle's place, words, and reagents", () => {
    // The spells are scripts, one to a file; a server has them once its scripts are read.
    const SPELLS = scene().magic.spells();
    assert.equal(SPELLS.length, 64);
    for (const spell of SPELLS) {
      assert.equal(
        spell.circle,
        Math.floor((spell.id - 1) / 8) + 1,
        `${spell.name} is in the wrong circle`,
      );
      assert.ok(
        spell.words.length > 0 && spell.reagents.length > 0 && spell.action > 0,
        spell.name,
      );
    }
    assert.equal(new Set(SPELLS.map((s) => s.id)).size, SPELLS.length);
    // Scroll graphics run in order, but for the seventh spell's, which comes first of all.
    assert.deepEqual(
      [scrollOf(1), scrollOf(6), scrollOf(7), scrollOf(8), scrollOf(64)],
      [0x1f2e, 0x1f33, 0x1f2d, 0x1f34, 0x1f6c],
    );
    for (let spell = 1; spell <= 64; spell++) assert.equal(scrollSpell(scrollOf(spell)), spell);
    assert.equal(scrollSpell(0x0eed), undefined);
  });

  test('casting takes a book that holds the spell, or a scroll of it', () => {
    const s = scene();
    const mage = s.mage(1, 'Mage');
    const other = s.mage(2, 'Other', 31, 30);
    // Sturdy enough to be a target several times over.
    other.record.str = 400;
    s.afflictions.recompute(other);
    s.combat.setHits(other, other.hitsMax);
    const book = s.world.items
      .childrenOf(s.packOf(mage).serial)
      .find((i) => i.itemId === SPELLBOOK);
    assert.ok(book);
    s.world.items.setData(book, withSpells(STARTING_SPELLS));
    assert.deepEqual(spellList(book), [4, 5, 6, 11, 12, 16, 18, 20, 22, 28, 29, 30]);
    assert.deepEqual(s.cast(mage, S.energyBolt, other), ['You do not have that spell!']);

    // A scroll written into the book adds its spell, once.
    const scroll = s.world.items.create(
      scrollOf(S.energyBolt),
      { kind: 'container', parent: s.packOf(mage).serial, x: 1, y: 1 },
      2,
    );
    assert.equal(inscribe(s.world, book, scroll), 'added');
    assert.equal(inscribe(s.world, book, scroll), 'present');
    assert.equal(inscribe(s.world, book, s.packOf(mage)), 'not a scroll');
    assert.equal(hasSpell(book, S.energyBolt), true);
    const hits = other.hits;
    assert.deepEqual(s.cast(mage, S.energyBolt, other), []);
    s.clock.advance(600);
    assert.ok(other.hits < hits);

    // A scroll needs neither book nor reagents, and is used up by the casting.
    const flame = s.world.items.create(
      scrollOf(S.flamestrike),
      { kind: 'container', parent: s.packOf(mage).serial, x: 1, y: 1 },
      2,
    );
    const ash = reagents(s, mage, Reagent.sulfurousAsh);
    assert.equal(hasSpell(book, S.flamestrike), false);
    assert.deepEqual(s.cast(mage, S.flamestrike, other, flame), []);
    assert.deepEqual([flame.amount, reagents(s, mage, Reagent.sulfurousAsh)], [1, ash]);
    // A book in a bag inside the pack is out of reach; one in the hand is not.
    const bag = s.world.items.create(PACK, {
      kind: 'container',
      parent: s.packOf(mage).serial,
      x: 1,
      y: 1,
    });
    s.world.items.move(book, { kind: 'container', parent: bag.serial, x: 1, y: 1 });
    assert.deepEqual(s.cast(mage, S.magicArrow, other), ['You do not have that spell!']);
    s.world.items.move(book, { kind: 'equipped', parent: 1, layer: 1 });
    assert.deepEqual(s.cast(mage, S.magicArrow, other), []);
    assert.equal(
      s.world.items.equippedOn(1, 1),
      book,
      "the spellbook was taken out of the caster's hand",
    );
  });

  test("a spellbook of any school stays in the caster's hand, so a held book's properties still count", () => {
    const s = scene();
    const mage = s.mage(1, 'Mage');
    s.mage(2, 'Other', 31, 30);
    reagents(s, mage, Reagent.blackPearl);
    // A necromancer's book held while a Magery spell is spoken.
    const necro = s.world.items.create(0x2253, { kind: 'equipped', parent: 1, layer: 1 });
    s.clock.advance(1000);
    s.magic.cast(mage, S.fireball);
    assert.ok(mage.castTimer, 'the caster should be speaking');
    assert.equal(
      s.world.items.equippedOn(1, 1),
      necro,
      'the necromancer spellbook should stay in hand',
    );
  });

  test('the words take time, the caster cannot step meanwhile, and reagents and mana are spent only when the spell is let go', () => {
    const s = scene();
    const mage = s.mage(1, 'Mage');
    const other = s.mage(2, 'Other', 31, 30);
    const dagger = s.world.items.create(0x0f52, { kind: 'equipped', parent: 1, layer: 1 });
    const pearls = reagents(s, mage, Reagent.blackPearl);

    // Fireball is third circle: a second, less the tenth the game takes off.
    s.clock.advance(1000);
    s.magic.cast(mage, S.fireball);
    assert.ok(mage.castTimer, 'the caster should be held while speaking');
    assert.equal(dagger.place.kind, 'container', 'a weapon in hand should go to the pack');
    s.clock.advance(850);
    assert.equal(mage.targetRequest, undefined);
    s.magic.cast(mage, S.heal);
    assert.equal(s.told(mage).at(-1), 'You are already casting a spell.');
    s.clock.advance(100);
    assert.ok(mage.targetRequest);
    assert.equal(mage.castTimer, undefined);
    assert.deepEqual(
      [mage.mana, reagents(s, mage, Reagent.blackPearl)],
      [100, pearls],
      'something was spent before the target was chosen',
    );

    // Cancelled: nothing spent. Then too soon: refused.
    (mage as { targetRequest?: { onCancel?(): void } }).targetRequest?.onCancel?.();
    mage.targetRequest = undefined;
    s.magic.cast(mage, S.fireball);
    assert.equal(s.told(mage).at(-1), 'You have not yet recovered from casting a spell.');
    assert.deepEqual(s.cast(mage, S.fireball, other), []);
    assert.deepEqual([mage.mana, reagents(s, mage, Reagent.blackPearl)], [91, pearls - 1]);

    // A fizzle costs the reagents and not the mana.
    const novice = s.mage(3, 'Novice', 29, 30, 0);
    assert.deepEqual(s.cast(novice, S.energyBolt, other), ['The spell fizzles.']);
    assert.deepEqual([novice.mana, reagents(s, novice, Reagent.blackPearl)], [100, 19]);
    // Without the reagents, or the mana, there is no spell.
    for (const item of s.world.items.childrenOf(s.packOf(novice).serial))
      if (item.itemId === Reagent.sulfurousAsh) s.world.items.delete(item);
    assert.deepEqual(s.cast(novice, S.magicArrow, other), [
      'More reagents are needed for this spell.',
    ]);
    novice.mana = 3;
    assert.deepEqual(s.cast(novice, S.heal, novice), ['Insufficient mana for this spell.']);
  });

  test('a blow breaks a spell above the first circle, unless Protection holds', () => {
    const s = scene();
    const mage = s.mage(1, 'Mage');
    const start = (spell: number): void => {
      s.clock.advance(1500);
      s.magic.cast(mage, spell);
      s.clock.advance(200);
    };
    start(S.fireball);
    s.combat.damage(mage, 3);
    assert.equal(mage.castTimer, undefined);
    assert.equal(s.told(mage).at(-1), 'Your concentration is disturbed, thus ruining thy spell.');
    s.clock.advance(2000);
    assert.equal(mage.targetRequest, undefined);
    assert.equal(mage.mana, 100);

    start(S.magicArrow);
    s.combat.damage(mage, 3);
    s.clock.advance(1000);
    assert.ok(mage.targetRequest, 'a first-circle spell was broken by a blow');
    mage.targetRequest = undefined;
    mage.spellTarget = false;

    mage.protection = 100;
    start(S.fireball);
    s.combat.damage(mage, 3);
    s.clock.advance(1000);
    assert.ok(mage.targetRequest, 'Protection did not hold the spell');
  });

  test('spells of harm deal what the game says they deal, some at once and some after flying', () => {
    const s = scene();
    const mage = s.mage(1, 'Mage', 30, 30, 100);
    const target = s.mage(2, 'Target', 31, 30);
    target.record.str = 200;
    s.afflictions.recompute(target);
    // Being struck by spells teaches Resisting Spells, and the first point of it would start turning some of them aside.
    target.skillLocks[RESIST] = 2;
    const hurtBy = (spell: number, at: Mobile = target): number => {
      s.combat.setHits(at, at.hitsMax);
      mage.mana = mage.manaMax;
      // So many spells are cast here that the reagents are topped up as they go.
      for (const item of s.world.items.childrenOf(s.packOf(mage).serial))
        if (item.itemId !== SPELLBOOK) s.world.items.setAmount(item, 20);
      s.cast(mage, spell, at);
      const atOnce = at.hitsMax - at.hits;
      s.clock.advance(600);
      return atOnce * 1000 + (at.hitsMax - at.hits);
    };
    // With Magery 100 and no Evaluating Intelligence against no resistance, a spell deals just what its dice say.
    for (let i = 0; i < 10; i++) {
      const arrow = hurtBy(S.magicArrow);
      assert.ok(arrow >= 4 && arrow <= 7, `Magic Arrow dealt ${arrow}`);
      const fireball = hurtBy(S.fireball);
      assert.ok(fireball >= 10 && fireball <= 16, `Fireball dealt ${fireball}`);
      // Lightning strikes at once: the same number before and after the half second.
      const lightning = hurtBy(S.lightning);
      assert.ok(
        lightning % 1000 >= 12 &&
          lightning % 1000 <= 20 &&
          Math.floor(lightning / 1000) === lightning % 1000,
        `Lightning dealt ${lightning}`,
      );
      const bolt = hurtBy(S.energyBolt);
      assert.ok(bolt >= 24 && bolt <= 41, `Energy Bolt dealt ${bolt}`);
    }
    // Harm weakens with distance: all of it beside, half at two paces, a quarter beyond.
    const far = s.mage(3, 'Far', 35, 30);
    const most = withLuck(0.999, () => [hurtBy(S.harm) % 1000, hurtBy(S.harm, far) % 1000]);
    assert.deepEqual(most, [15, 3]);
    // Skill sharpens it: Evaluating Intelligence 100 against none adds a fifth, and beasts take double.
    mage.skills[EVAL] = 1000;
    assert.equal(withLuck(0.999, () => hurtBy(S.fireball)) % 1000, Math.floor(16 * 1.2));
    assert.equal(mage.criminal, true, 'harming an innocent with a spell should be a crime');
  });

  test('a spell may be resisted, which softens it and is said; resisting is trained by being tested', () => {
    const s = scene();
    const mage = s.mage(1, 'Mage', 30, 30, 100);
    const target = s.mage(2, 'Target', 31, 30);
    target.skills[RESIST] = 500;
    target.skillLocks[RESIST] = 0;
    // Resist 50 against Magery 100 on a third-circle spell: the better of 10 and 50-(16+15)=19, halved: 9.5%.
    const dealt = withLuck(0.05, () => {
      s.cast(mage, S.fireball, target);
      s.clock.advance(600);
      return target.hitsMax - target.hits;
    });
    assert.ok(s.told(target).includes('You feel yourself resisting magical energy.'));
    // The lowest roll, three quarters for the resisting, and 1 + (0-50)/200 for the skills.
    assert.equal(dealt, Math.floor(10 * 0.75 * 0.75));
    assert.ok((target.skills[RESIST] ?? 0) > 500, 'being tested did not train resisting');
    const before = s.told(target).length;
    withLuck(0.5, () => s.cast(mage, S.fireball, target));
    assert.equal(s.told(target).length, before, 'a spell was resisted against the odds');
  });

  test('blessings and curses change the stats for a while; the weaker never replaces the stronger', () => {
    const s = scene();
    const mage = s.mage(1, 'Mage');
    const apprentice = s.mage(2, 'Apprentice', 31, 30, 60);
    const target = s.mage(3, 'Target', 30, 31);
    // Magery 120 gives 13 for 144 seconds; hit points follow strength, before Age of Shadows the blessing's in full
    // (50 + own strength / 2 + the 13).
    assert.deepEqual(s.cast(mage, S.strength, target), []);
    assert.deepEqual([target.str, target.hitsMax, target.record.str], [63, 88, 50]);
    const mana = apprentice.mana;
    s.cast(apprentice, S.strength, target);
    assert.equal(target.str, 63, 'a weaker blessing replaced a stronger one');
    assert.equal(apprentice.mana, mana - 6, 'the wasted spell should still cost');

    // Bless is the same blessing on all three; a curse sits beside a blessing and both count.
    s.cast(mage, S.bless, target);
    assert.deepEqual([target.str, target.dex, target.int, target.manaMax], [63, 63, 113, 113]);
    s.cast(apprentice, S.weaken, target);
    assert.equal(target.str, 63 - 7);
    s.cast(mage, S.curse, target);
    assert.deepEqual([target.str, target.dex, target.int], [50, 50, 100]);
    assert.equal(target.hits <= target.hitsMax && target.mana <= target.manaMax, true);

    s.clock.advance(150_000);
    assert.deepEqual([target.str, target.dex, target.int, target.hitsMax], [50, 50, 100, 75]);
    assert.deepEqual(target.statMods, {
      str: { buff: 0, curse: 0, items: 0 },
      dex: { buff: 0, curse: 0, items: 0 },
      int: { buff: 0, curse: 0, items: 0 },
    });
  });

  test('poison bites ten times and wears off; it can be cured, and the poisoned cannot be healed', () => {
    const s = scene();
    const mage = s.mage(1, 'Mage');
    const target = s.mage(2, 'Target', 31, 30);
    s.cast(mage, S.poison, target);
    assert.equal(
      target.poison?.level,
      0,
      'Magery 120 with no Poisoning should make the weakest poison',
    );
    assert.equal(
      s.packets(mage, 0x17).at(-1)?.at(-1),
      1,
      'onlookers should see a green health bar',
    );
    assert.ok(
      s.packets(target, 0xc1).some((p) => p.readUInt32BE(14) === 1042857),
      'the victim was not told',
    );

    assert.deepEqual(s.cast(mage, S.heal, target), [
      'You cannot heal that target in their current state.',
    ]);
    assert.deepEqual(s.cast(target, S.heal, target), [
      'You cannot heal yourself in your current state.',
    ]);
    // The weakest poison takes the greater of 4 and a fortieth of what life is left, every three seconds.
    const before = target.hits;
    s.clock.advance(6000);
    assert.ok(
      before - target.hits >= 4 && before - target.hits <= 12,
      `poison took ${before - target.hits}`,
    );
    s.clock.advance(40_000);
    assert.equal(target.poison, undefined);
    // Ten bites of four, less the few points that came back by themselves meanwhile.
    assert.ok(
      target.hits <= 75 - 34 && target.hits >= 75 - 40,
      `ten bites took ${75 - target.hits}`,
    );
    assert.ok(
      s.packets(target, 0xc1).some((p) => p.readUInt32BE(14) === 502136),
      'the victim was not told it wore off',
    );
    assert.equal(s.packets(mage, 0x17).at(-1)?.at(-1), 0);

    // A stronger poison replaces a weaker, never the other way; Cure ends either.
    assert.equal(s.afflictions.poison(target, 2, mage), true);
    assert.equal(s.afflictions.poison(target, 1, mage), false);
    assert.deepEqual(s.cast(target, S.cure, target), ['You have been cured of all poisons.']);
    assert.equal(target.poison, undefined);
    assert.deepEqual(s.cast(mage, S.heal, target), []);
  });

  test('the paralysed cannot step or cast until it wears off or they are hurt', () => {
    const s = scene();
    const mage = s.mage(1, 'Mage');
    const target = s.mage(2, 'Target', 31, 30);
    s.cast(mage, S.paralyze, target);
    assert.equal(target.paralyzed, true);
    assert.equal(target.packetFlags & 0x01, 0x01, 'the frozen flag should be on the wire');
    assert.deepEqual(s.cast(target, S.heal, target), ['You can not cast a spell while frozen.']);
    // Seven seconds and a fifth of Magery: 31 at 120.
    s.clock.advance(25_000);
    assert.equal(target.paralyzed, true);
    s.clock.advance(5000);
    assert.equal(target.paralyzed, false);

    s.cast(mage, S.paralyze, target);
    s.combat.damage(target, 1);
    assert.equal(target.paralyzed, false, 'a blow did not free the paralysed');
    assert.ok(s.packets(target, 0xc1).some((p) => p.readUInt32BE(14) === 502382));
  });

  test('the three wards: one at a time, each spent in its own way, and none again for a minute after', () => {
    const s = scene();
    const mage = s.mage(1, 'Mage');
    const foe = s.mage(2, 'Foe', 31, 30, 100);
    mage.skills[MEDITATION] = 1000;

    // Magic Reflection turns spells back until it has turned its fill of circles: 8 at this skill.
    assert.deepEqual(s.cast(mage, S.reflect, undefined), []);
    assert.equal(mage.magicReflect, 8);
    assert.deepEqual(s.cast(mage, S.protection, undefined), ['This spell is already in effect.']);
    s.cast(foe, S.fireball, mage);
    s.clock.advance(600);
    assert.deepEqual([mage.hits, foe.hits < 75, mage.magicReflect], [75, true, 5]);
    s.combat.setHits(foe, 75);
    s.cast(foe, S.energyBolt, mage);
    s.clock.advance(600);
    assert.ok(mage.hits < 75, 'a spell of more circles than the ward had left was still turned');
    assert.equal(mage.magicReflect, 0);
    assert.deepEqual(s.cast(mage, S.reactive, undefined), [
      'The spell will not adhere to you at this time.',
    ]);

    // Reactive Armor soaks up what it can take whole.
    s.clock.advance(61_000);
    assert.deepEqual(s.cast(mage, S.reactive, undefined), []);
    assert.equal(mage.reactiveArmour, Math.floor((120 + 100 + 0) / 3));
    s.clock.advance(61_000);
    assert.deepEqual(s.cast(mage, S.protection, undefined), ['This spell is already in effect.']);
    mage.reactiveArmour = 0;
    mage.defensiveLockedUntil = 0;
    // Protection lasts twice Magery in seconds, and is a chance to keep a spell through a blow.
    assert.deepEqual(s.cast(mage, S.protection, undefined), []);
    assert.equal(mage.protection, 25);
    s.clock.advance(230_000);
    assert.equal(mage.protection, 25);
    s.clock.advance(12_000);
    assert.equal(mage.protection, 0);
  });

  test('a rune is marked where the caster stands, and recalled or gated to; but not to flee justice or a fight', () => {
    const s = scene();
    const mage = s.mage(1, 'Mage', 20, 20);
    const other = s.mage(2, 'Other', 21, 20);
    const rune = s.world.items.create(RUNE, {
      kind: 'container',
      parent: s.packOf(mage).serial,
      x: 1,
      y: 1,
    });
    assert.deepEqual(s.cast(mage, S.recall, rune), [
      'Select Marked item.',
      'That rune is not yet marked.',
    ]);
    assert.deepEqual(s.cast(mage, S.mark, s.packOf(mage)), [
      'Select Marked item.',
      'I cannot mark that object.',
    ]);
    assert.equal(mage.mana, 100, 'a spell refused at its target should cost nothing');
    assert.deepEqual(s.cast(mage, S.mark, rune).slice(1), ['The rune is marked for this place.']);
    assert.deepEqual(rune.data, { mark: { map: 0, x: 20, y: 20, z: 0 }, name: '20, 20' });

    s.world.relocate(mage, { x: 40, y: 40, z: 0 });
    s.cast(mage, S.recall, rune);
    assert.deepEqual([mage.x, mage.y], [20, 20]);

    // A gate stands at both ends for half a minute and takes whoever steps in, a moment later.
    s.world.relocate(mage, { x: 40, y: 40, z: 0 });
    mage.mana = 100;
    s.cast(mage, S.gate, rune);
    s.clock.advance(1100);
    const gates = [...s.world.items.all()].filter((i) => i.itemId === GATE);
    assert.deepEqual(
      gates
        .map((g) => [g.place.kind === 'world' && g.place.x, g.data?.gate?.x, g.transient])
        .sort(),
      [
        [20, 40, true],
        [40, 20, true],
      ],
    );
    s.world.relocate(other, { x: 20, y: 20, z: 0 });
    s.world.arrived?.(other);
    assert.equal(other.x, 20);
    s.clock.advance(1100);
    assert.deepEqual([other.x, other.y], [40, 40]);
    s.clock.advance(30_000);
    assert.equal(
      [...s.world.items.all()].some((i) => i.itemId === GATE),
      false,
      'the gates outstayed their half minute',
    );

    // A criminal does not recall away from what they did, nor anyone from a fight.
    s.justice.criminalAction(mage, false);
    assert.deepEqual(s.cast(mage, S.recall, rune), [
      "Thou'rt a criminal and cannot escape so easily.",
    ]);
    s.clock.advance(125_000);
    s.justice.harmful(other, mage);
    assert.deepEqual(s.cast(mage, S.gate, rune), ['Wouldst thou flee during the heat of battle??']);
  });

  test('spells that strike all around are not cast in town, spare the caster, and Mana Drain is nearly always resisted', () => {
    const s = scene();
    const mage = s.mage(1, 'Mage', 30, 30);
    const near = s.mage(2, 'Near', 32, 30);
    const far = s.mage(3, 'Far', 45, 30);
    // The innocent are spared by a player's area spells, unless the player is a murderer.
    s.cast(mage, S.earthquake, undefined);
    s.clock.advance(600);
    assert.deepEqual([near.hits, far.hits], [75, 75], 'an earthquake struck an innocent');
    mage.kills = 5;
    mage.mana = 100;
    s.clock.advance(5000);
    s.cast(mage, S.earthquake, undefined);
    s.clock.advance(600);
    // Six tenths of the life they have, within nine paces at this skill; nothing for the caster or the distant.
    assert.deepEqual([mage.hits, near.hits, far.hits], [75, 30, 75]);
    const townsman = s.mage(4, 'Townsman', 5, 5);
    assert.deepEqual(s.cast(townsman, S.earthquake, undefined), ['You cannot cast this in town!']);

    near.mana = 100;
    withLuck(0.5, () => s.cast(mage, S.manaDrain, near));
    assert.equal(near.mana, 100, 'Mana Drain got through at even odds');
    withLuck(0.995, () => s.cast(mage, S.manaDrain, near));
    assert.ok(near.mana < 100);
    // Death ends everything that was on someone.
    s.afflictions.bless(near, ['str'], 10, 60_000);
    s.afflictions.poison(near, 1, mage);
    s.combat.kill(near);
    assert.deepEqual([near.str, near.poison, near.paralyzed], [50, undefined, false]);
  });

  test("a field lies across the caster's path, spreads from the middle, and acts on whoever stands in it, its maker included", () => {
    const s = scene(true);
    const mage = s.mage(1, 'Mage', 50, 50);
    const victim = s.mage(2, 'Victim', 40, 40);
    const fieldAt = (x: number) =>
      [...s.world.items.all()]
        .filter((i) => i.data?.field && i.place.kind === 'world' && i.place.x === x)
        .map((i) => (i.place.kind === 'world' ? i.place.y : 0))
        .sort((a, b) => a - b);
    const step = (mobile: Mobile, x: number, y: number): void => {
      s.world.relocate(mobile, { x, y, z: 0 });
      s.world.arrived?.(mobile);
    };

    // Cast to the east, the row runs north to south: five tiles, the middle first.
    s.clock.advance(800);
    s.magic.cast(mage, S.fireField);
    s.clock.advance(1300);
    assert.ok(mage.targetRequest);
    answerTarget(mage, mage.targetRequest.id, false, { serial: 0, x: 53, y: 50, z: 0 });
    assert.deepEqual(fieldAt(53), [50]);
    s.clock.advance(350);
    assert.deepEqual(fieldAt(53), [49, 50, 51]);
    s.clock.advance(300);
    assert.deepEqual(fieldAt(53), [48, 49, 50, 51, 52]);
    const piece = [...s.world.items.all()].find((i) => i.data?.field);
    assert.deepEqual(
      [piece?.itemId, piece?.transient, piece?.data?.field?.kind],
      [0x3996, true, 'fire'],
    );

    // An innocent is spared by a player's area harm, unless that player is a murderer.
    step(victim, 53, 50);
    assert.equal(victim.hits, 75, 'a field burnt an innocent');
    step(victim, 40, 40);
    mage.kills = 5;

    // Two points on stepping in, and two more for each second stood there.
    step(victim, 53, 50);
    assert.equal(victim.hits, 73);
    s.clock.advance(2100);
    // Two ticks of two points, or three; and now and then a point of one is resisted, since standing in fire is how resisting is learnt.
    assert.ok(
      victim.hits <= 71 && victim.hits >= 67,
      `two seconds in the fire left ${victim.hits}`,
    );
    step(victim, 40, 40);
    const out = victim.hits;
    s.clock.advance(3000);
    assert.ok(victim.hits >= out, 'the fire followed someone who had left it');
    step(mage, 53, 51);
    assert.equal(mage.hits, 73, 'a field should not spare its maker');
    step(mage, 50, 50);

    // Four seconds and half of Magery: 64 at 120. Then it is gone.
    s.clock.advance(61_000);
    assert.equal(fieldAt(53).length, 0);
    assert.equal(victim.criminal, false);
    assert.equal(mage.criminal, true, 'burning an innocent with a field should be a crime');
  });

  test('a poison field poisons, a paralyze field holds, and another field may be laid on top of one', () => {
    const s = scene(true);
    const mage = s.mage(1, 'Mage', 50, 50);
    const victim = s.mage(2, 'Victim', 40, 40);
    // A murderer's fields catch the innocent too.
    mage.kills = 5;
    const pieces = (kind: string): number =>
      [...s.world.items.all()].filter((i) => i.data?.field?.kind === kind).length;
    s.cast(mage, S.poisonField, { x: 53, y: 50 });
    s.clock.advance(700);
    assert.equal(pieces('poison'), 5);
    // The same ground again: a field of fire is laid over it (only a wall of stone, which blocks, keeps one off).
    mage.mana = 100;
    s.cast(mage, S.fireField, { x: 53, y: 50 });
    s.clock.advance(700);
    assert.equal(pieces('fire'), 5);
    assert.equal(pieces('poison'), 5);

    s.world.relocate(victim, { x: 53, y: 49, z: 0 });
    s.world.arrived?.(victim);
    assert.equal(victim.poison?.level, 1);

    mage.mana = 100;
    s.cast(mage, S.paralyzeField, { x: 50, y: 53 });
    s.clock.advance(700);
    assert.equal(pieces('paralyze'), 5);
    const free = s.mage(3, 'Free', 40, 41);
    s.world.relocate(free, { x: 51, y: 53, z: 0 });
    s.world.arrived?.(free);
    assert.equal(free.paralyzed, true);
    s.clock.advance(32_000);
    assert.equal(free.paralyzed, false);
    // Standing in it does not hold them again: only walking into it does.
    s.clock.advance(2000);
    assert.equal(free.paralyzed, false);
  });

  test('a spell needs a clear line to its target: a wall built or conjured stops it, and costs nothing', () => {
    const s = scene(true);
    // The test map's wall runs along x = 20 from y = 30 to y = 38.
    const mage = s.mage(1, 'Mage', 17, 34);
    const victim = s.mage(2, 'Victim', 23, 34);
    const mana = mage.mana;
    assert.deepEqual(s.cast(mage, S.magicArrow, victim), ['Target can not be seen.']);
    assert.deepEqual(s.cast(mage, S.teleport, { x: 22, y: 34 }), ['Target can not be seen.']);
    s.clock.advance(3000);
    assert.deepEqual([victim.hits, mage.mana, mage.x], [victim.hitsMax, mana, 17]);

    // In the open the same spell lands; then a wall of stone between them stops the next.
    s.world.relocate(mage, { x: 40, y: 50, z: 0 });
    s.world.relocate(victim, { x: 46, y: 50, z: 0 });
    assert.deepEqual(s.cast(mage, S.magicArrow, victim), []);
    s.clock.advance(3000);
    const hurt = victim.hits;
    assert.ok(hurt < victim.hitsMax);
    assert.deepEqual(s.cast(mage, S.wall, { x: 43, y: 50 }), []);
    assert.deepEqual(s.cast(mage, S.magicArrow, victim), ['Target can not be seen.']);
    s.clock.advance(3000);
    assert.ok(victim.hits >= hurt);
  });

  test('walls of stone and energy bar the way for as long as they stand, and none of it is cast in town', () => {
    const s = scene(true);
    const mage = s.mage(1, 'Mage', 50, 50);
    const east = 2;
    assert.ok(
      s.world.tryStep({ map: 0, x: 52, y: 50, z: 0 }, east),
      'the way east should be open to begin with',
    );

    s.cast(mage, S.wall, { x: 53, y: 50 });
    const wall = [...s.world.items.all()].filter((i) => i.data?.field?.kind === 'wall');
    assert.deepEqual(wall.map((i) => [i.itemId, i.place.kind === 'world' && i.place.y]).sort(), [
      [0x80, 49],
      [0x80, 50],
      [0x80, 51],
    ]);
    for (const y of [49, 50, 51])
      assert.equal(
        s.world.tryStep({ map: 0, x: 52, y, z: 0 }, east),
        undefined,
        `the wall let someone through at y=${y}`,
      );
    assert.ok(
      s.world.tryStep({ map: 0, x: 52, y: 47, z: 0 }, east),
      'the wall blocked beyond its ends',
    );
    // Ten seconds, and the way is open again: not before, and then at once.
    s.clock.advance(8000);
    assert.equal(s.world.tryStep({ map: 0, x: 52, y: 50, z: 0 }, east), undefined);
    s.clock.advance(2500);
    assert.ok(s.world.tryStep({ map: 0, x: 52, y: 50, z: 0 }, east));

    // An energy field blocks too, though its graphic is nothing solid in the client's data.
    mage.mana = 100;
    s.cast(mage, S.energyField, { x: 53, y: 50 });
    s.clock.advance(700);
    assert.equal(s.world.tryStep({ map: 0, x: 52, y: 52, z: 0 }, east), undefined);
    // Magery 120: 35.6 seconds.
    s.clock.advance(36_000);
    assert.ok(s.world.tryStep({ map: 0, x: 52, y: 52, z: 0 }, east));

    const townsman = s.mage(2, 'Townsman', 5, 5);
    for (const spell of [S.wall, S.fireField, S.poisonField, S.paralyzeField, S.energyField]) {
      assert.deepEqual(s.cast(townsman, spell, { x: 6, y: 5 }), ['You cannot cast this in town!']);
    }
  });

  test('Dispel Field unmakes a piece of a field or a moongate, and nothing else', () => {
    const s = scene(true);
    const mage = s.mage(1, 'Mage', 50, 50);
    s.cast(mage, S.fireField, { x: 53, y: 50 });
    s.clock.advance(700);
    const pieces = (): ItemRecord[] => [...s.world.items.all()].filter((i) => i.data?.field);
    const middle = pieces().find((i) => i.place.kind === 'world' && i.place.y === 50);
    assert.ok(middle);
    mage.mana = 100;
    assert.deepEqual(s.cast(mage, S.dispelField, middle), []);
    assert.equal(pieces().length, 4);
    assert.equal(s.world.items.get(middle.serial), undefined);

    const mana = mage.mana;
    assert.deepEqual(s.cast(mage, S.dispelField, s.packOf(mage)), ['That cannot be dispelled.']);
    // (A point may have come back by itself in the meantime.)
    assert.ok(mage.mana >= mana, 'a refused dispel should cost nothing');

    const rune = s.world.items.create(RUNE, {
      kind: 'container',
      parent: s.packOf(mage).serial,
      x: 1,
      y: 1,
    });
    s.world.items.setData(rune, { mark: { map: 0, x: 40, y: 40, z: 0 } });
    mage.mana = 100;
    s.cast(mage, S.gate, rune);
    s.clock.advance(1100);
    const gate = [...s.world.items.all()].find(
      (i) => i.itemId === GATE && i.place.kind === 'world' && i.place.x === 50,
    );
    assert.ok(gate);
    mage.mana = 100;
    s.cast(mage, S.dispelField, gate);
    assert.equal(s.world.items.get(gate.serial), undefined, 'a moongate should be dispellable');
  });
});

/** What a player sees of it, through the headless client. */
describe('magery in play', () => {
  let uoDataDir: string;
  let dataDir: string;
  let server: UoServer;
  const clients: UoClient[] = [];

  before(async () => {
    uoDataDir = await writeClientData();
    dataDir = await mkdtemp(join(tmpdir(), 'uojs-spells-'));
    server = await UoServer.create({
      ...defaultConfig,
      port: 0,
      dataDir,
      logLevel: 'silent',
      uoDataDir,
      maps: TEST_MAPS,
      startCities: TEST_CITIES,
    });
    await server.listen();
  });

  after(async () => {
    for (const client of clients) client.disconnect();
    await server.stop();
    await rm(uoDataDir, { recursive: true, force: true });
    await rm(dataDir, { recursive: true, force: true });
  });

  test('a new mage has a spellbook that opens, a scroll can be bought, read, and written into the book', async () => {
    const mage = new UoClient({ port: server.ctx.listenPort, timeoutMs: 20_000 });
    clients.push(mage);
    await mage.login('mage', 'secret');
    await mage.createCharacter({
      name: 'Mage',
      cityIndex: 0,
      // All of a new character's points, as a client spends them: 120 among the skills and 90 among the stats.
      skills: [
        [MAGERY, 50],
        [46, 50],
        [16, 20],
      ],
      str: 20,
      dex: 10,
      int: 60,
    });
    const serial = mage.player?.serial ?? 0;
    const { world } = server.ctx;
    const pack = await mage.openContainer(mage.backpack?.serial ?? 0);
    // In hand, as a new mage is given it.
    const book =
      (
        mage.equipment().find((i) => i.itemId === SPELLBOOK) ??
        pack.find((i) => i.itemId === SPELLBOOK)
      )?.serial ?? 0;
    assert.notEqual(book, 0, 'a new mage should start with a spellbook');

    // Opening it lists its spells, each as an entry whose amount is the spell's number.
    const pages = await mage.openContainer(book);
    assert.deepEqual(
      pages.map((p) => p.amount).sort((a, b) => a - b),
      [4, 5, 6, 11, 12, 16, 18, 20, 22, 28, 29, 30],
    );

    // A mage of 10 strength could not carry the scrolls with the reagents they start with: those, and the scrolls they start with, are spent.
    for (const bag of world.items.childrenOf(world.items.equippedOn(serial, 21)?.serial ?? 0))
      if (bag.itemId === 0x0e76 || scrollSpell(bag.itemId) !== undefined) world.items.delete(bag);
    server.ctx.npcs.spawn('mage', { map: 0, x: 11, y: 10, z: 0 }, 0);
    const wares = await mage.browse();
    const scroll = wares.find((w) => w.itemId === scrollOf(S.bless));
    assert.deepEqual(
      [scroll?.price, wares.filter((w) => scrollSpell(w.itemId) !== undefined).length],
      [32, 24],
    );
    await mage.buy([{ serial: scroll?.serial ?? 0, amount: 2 }]);
    const bought = world.items
      .childrenOf(world.items.equippedOn(serial, 21)?.serial ?? 0)
      .find((i) => i.itemId === scrollOf(S.bless));
    assert.equal(bought?.amount, 2);

    // Read from the scroll: no book entry and no reagents needed, and the scroll is used up.
    await mage.use(bought?.serial ?? 0);
    await mage.until(() => mage.targetCursor !== undefined, 'the cursor from the scroll');
    mage.targetObject(serial);
    await mage.until(() => world.mobiles.get(serial)?.statMods.str.buff === 6, 'the blessing');
    assert.equal(world.items.get(bought?.serial ?? 0)?.amount, 1);
    assert.equal(mage.player?.mana, 60 - 9);

    // The other one is written into the book, and the book then lists it.
    assert.equal(await mage.lift(bought?.serial ?? 0, 1), true);
    assert.equal(await mage.dropOnto(book), true);
    assert.equal(world.items.get(bought?.serial ?? 0), undefined);
    const after = await mage.openContainer(book);
    assert.ok(
      after.some((p) => p.amount === S.bless),
      'the scroll was not written into the book',
    );

    // Someone who logs out drained goes on recovering when they come back.
    const mobile = world.mobiles.get(serial);
    assert.ok(mobile);
    mobile.mana = 0;
    mage.disconnect();
    await mage.untilClosed();
    for (let i = 0; i < 200 && world.mobiles.has(serial); i++)
      await new Promise((resolve) => setTimeout(resolve, 10));
    const back = new UoClient({ port: server.ctx.listenPort, timeoutMs: 20_000 });
    clients.push(back);
    await back.login('mage', 'secret');
    await back.playCharacter(0);
    // Intelligence 60 with no Meditation is a point of mana every 4.4 seconds or so.
    await back.until(
      () => (back.player?.mana ?? 0) > 0,
      'mana to start coming back after logging in',
      8000,
    );
    back.disconnect();
  });
});
