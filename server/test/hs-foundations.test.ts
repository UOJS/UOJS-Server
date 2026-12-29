import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { creature, type Being, type StrikeOptions } from '../src/scripting/index.ts';
import { eraOf, type EraKey } from '../src/world/eras.ts';
import { Layer } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { BOOK_OF_BUSHIDO } from '../src/world/spellbook.ts';
import { holdProblem, itemLimit } from '../src/world/weight.ts';
import {
  armourLowerManaCost,
  staminaLossReduction,
} from '../scripts/game/combat/_armour-revamp.ts';
import { pvpSpellDamageCap } from '../scripts/game/magic/_spell-focus.ts';
import { scene, withLuck } from './support/scene.ts';

/**
 * High Seas' foundations: the era in development, the storage Publish 68
 * gave, the rules of its publishes (69 to 86), each from its publish's era
 * with what came before kept for the eras before, and the end of the
 * factions.
 */

const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const [MAGERY, EVAL, POISONING, NECROMANCY, CHIVALRY, BUSHIDO, HEALING] = [
  'Magery',
  'Evaluating Intelligence',
  'Poisoning',
  'Necromancy',
  'Chivalry',
  'Bushido',
  'Healing',
].map(skill) as [number, number, number, number, number, number, number];
const [HEAL, MAGIC_ARROW] = [4, 5];
const [ENEMY_OF_ONE, LIGHTNING_STRIKE] = [206, 405];
const CHIVALRY_BOOK = 0x2252;
/** The hide set (studded leather, as the game counts it) and a plate bascinet, by graphic and layer. */
const HIDE = [
  [0x2b74, 13],
  [0x2b75, 7],
  [0x2b76, 10],
  [0x2b78, 4],
  [0x2b77, 19],
] as const;
const BASCINET = 0x140c;

interface MagicRules {
  strike(
    caster: Being,
    target: Being,
    base: number,
    options: StrikeOptions,
    resisted: () => boolean,
  ): { amount: number };
  poisonLevel(caster: Being, target: Being): number;
  manaCost(caster: Being, mana: number, scalar?: number): number;
}
interface Moves {
  current(who: Being): number | undefined;
}

async function world(era: EraKey) {
  const s = scene();
  Object.assign(s.world.map(0), { width: 7168, height: 4096 });
  s.scripts.builtin(
    creature('orc', {
      name: 'an orc',
      bodies: [17],
      hits: [100, 100],
      damage: [1, 2],
      wrestling: 20,
    }),
  );
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const being = (mobile: Mobile): Being => s.scripts.being(mobile);
  const rules = (): MagicRules => s.world.services.get('magic-rules') as unknown as MagicRules;
  const wear = (mobile: Mobile, graphic: number, layer: number): void =>
    void s.world.items.create(graphic, { kind: 'equipped', parent: mobile.serial, layer });
  return { s, being, rules, wear };
}

describe('High Seas: the era', () => {
  test('High Seas is built, says what it brings, and that the factions end with it', () => {
    const hs = eraOf('hs');
    assert.equal(hs.state, 'built');
    assert.match(hs.about, /^The High Seas rules:/);
    assert.match(hs.ends ?? '', /factions end/);
    assert.equal(eraOf('sa').ends, undefined);
  });

  test("Publish 68's storage: the bank box holds 150 things from High Seas, 125 before; a house two fifths more than its own", async () => {
    for (const [era, most] of [
      ['sa', 125],
      ['hs', 150],
    ] as const) {
      const { s, being } = await world(era);
      const who = s.person(1, 'Banker', 30, 30);
      const bank = s.world.items.get(being(who).bankBox.serial)!;
      assert.equal(itemLimit(s.world, bank), most, era);
      assert.equal(holdProblem(s.world, bank, { weight: 1, items: most }), undefined, era);
      assert.match(holdProblem(s.world, bank, { weight: 1, items: most + 1 }) ?? '', /items/);
      // A container in the bank still holds 125.
      const pack = s.world.items.equippedOn(who.serial, Layer.backpack)!;
      assert.equal(itemLimit(s.world, pack), 125);
    }
  });
});

describe("High Seas: its publishes' rules", () => {
  test('Publish 71: Spell Damage Increase to thirty between players for one who keeps to a school, fifteen for the rest and before', async () => {
    for (const [era, focused, mixed] of [
      ['sa', 15, 15],
      ['hs', 30, 15],
    ] as const) {
      const { s, being, rules } = await world(era);
      const mage = s.person(1, 'Mage', 30, 30, { [MAGERY]: 100, [EVAL]: 100 });
      const player = s.person(2, 'Player', 31, 30);
      const orc = s.npcs.spawn('orc', { map: 0, x: 32, y: 30, z: 0 }, 0)!;
      // Thirty points of another main skill is still keeping to one; more is not.
      const thirty = s.person(3, 'Thirty', 30, 31, {
        [MAGERY]: 100,
        [EVAL]: 100,
        [NECROMANCY]: 30,
      });
      const both = s.person(4, 'Both', 30, 32, { [MAGERY]: 100, [EVAL]: 100, [NECROMANCY]: 31 });
      for (const one of [mage, thirty, both]) being(one).data['laid test'] = { spellDamage: 50 };
      const strike = (target: Mobile, by = mage): number =>
        rules().strike(being(by), being(target), 20, {}, () => false).amount;
      const dealt = (sdi: number): number =>
        Math.trunc((((2000 * 120) / 100) * (110 + sdi)) / 100 / 100);
      assert.equal(pvpSpellDamageCap(s.scripts.engine.era, being(mage), 'Magery'), focused);
      assert.equal(strike(player), dealt(focused), `${era}: a mage alone`);
      assert.equal(strike(orc), dealt(50), `${era}: against a creature, all of it`);
      assert.equal(strike(player, thirty), dealt(focused), `${era}: thirty Necromancy`);
      assert.equal(strike(player, both), dealt(mixed), `${era}: a mage and a necromancer`);
      // A mystic's spell is held by Mysticism's focus, not Magery's.
      assert.equal(pvpSpellDamageCap(s.scripts.engine.era, being(mage), 'Mysticism'), 15);
    }
  });

  test('Publish 71: the Poison spell weakens with range instead of failing past two paces, and a master of both may give lethal poison', async () => {
    const { s, being, rules } = await world('hs');
    const caster = s.person(1, 'Mage', 30, 30, { [MAGERY]: 100, [POISONING]: 100 });
    const at = (x: number, y: number): number =>
      withLuck(0.5, () =>
        rules().poisonLevel(being(caster), being(s.person(x * 100 + y, 'T', x, y))),
      );
    // Deadly within two paces; then a level less for every two paces of the straight line.
    assert.deepEqual(
      [at(32, 30), at(33, 30), at(34, 30), at(36, 30), at(38, 30), at(39, 30)],
      [3, 2, 1, 0, 0, 0],
    );
    // A tenth of the time, lethal, near.
    const near = s.person(2, 'N', 31, 30);
    assert.equal(
      withLuck(0.05, () => rules().poisonLevel(being(caster), being(near))),
      4,
    );
    const lesser = s.person(5, 'L', 31, 31, { [MAGERY]: 110, [POISONING]: 99 });
    assert.equal(
      withLuck(0.05, () => rules().poisonLevel(being(lesser), being(near))),
      3,
      'only a grandmaster of both',
    );
    // Before High Seas: deadly from two paces, the weakest farther.
    const sa = await world('sa');
    const old = sa.s.person(1, 'Mage', 30, 30, { [MAGERY]: 100, [POISONING]: 100 });
    const far = sa.s.person(3, 'F', 33, 30);
    const close = sa.s.person(4, 'C', 32, 30);
    assert.deepEqual(
      [
        sa.rules().poisonLevel(sa.being(old), sa.being(close)),
        sa.rules().poisonLevel(sa.being(old), sa.being(far)),
      ],
      [3, 0],
    );
    assert.equal(
      withLuck(0.05, () => sa.rules().poisonLevel(sa.being(old), sa.being(close))),
      3,
    );
  });

  test('Publish 71: Lightning Strike takes ten mana, where it took five', async () => {
    for (const [era, readied] of [
      ['sa', true],
      ['hs', false],
    ] as const) {
      const { s, being } = await world(era);
      const samurai = s.person(1, 'S', 30, 30, { [BUSHIDO]: 100 });
      s.give(samurai, BOOK_OF_BUSHIDO);
      samurai.mana = samurai.manaMax = 100;
      s.cast(samurai, LIGHTNING_STRIKE);
      // Readied, it lets go the moment there is not the mana for it.
      samurai.mana = 9;
      s.clock.advance(300);
      const moves = s.world.services.get('moves') as unknown as Moves;
      assert.equal(moves.current(being(samurai)) === LIGHTNING_STRIKE, readied, era);
    }
  });

  test('Publish 71: Enemy of One cast again while it holds ends it, for no mana, tithing or time; before, it begins afresh', async () => {
    for (const era of ['sa', 'hs'] as const) {
      const { s, being } = await world(era);
      const paladin = s.person(1, 'P', 30, 30, { [CHIVALRY]: 100 });
      const pack = s.world.items.equippedOn(paladin.serial, Layer.backpack)!;
      const book = s.world.items.create(CHIVALRY_BOOK, {
        kind: 'container',
        parent: pack.serial,
        x: 1,
        y: 1,
      });
      s.world.items.setData(book, { spells: '03ff' });
      being(paladin).save('tithing', 100);
      paladin.mana = paladin.manaMax = 100;
      const chivalry = s.world.services.get('chivalry') as unknown as {
        blowBonus(attacker: Being, target: Being): number;
      };
      const orc = s.npcs.spawn('orc', { map: 0, x: 31, y: 31, z: 0 }, 0)!;
      withLuck(0, () => s.cast(paladin, ENEMY_OF_ONE));
      s.clock.advance(3000);
      const cost = 100 - paladin.mana;
      assert.ok(cost > 0, `${era}: paid for`);
      assert.ok(chivalry.blowBonus(being(paladin), being(orc)) > 0, `${era}: it holds`);
      const [mana, tithing] = [paladin.mana, Number(being(paladin).saved['tithing'])];
      paladin.nextSpellAt = 0;
      withLuck(0, () => s.magic.cast(paladin, ENEMY_OF_ONE));
      if (era === 'hs') {
        // Ended at once, at no cost: no casting to wait for.
        assert.equal(paladin.mana, mana);
        assert.equal(Number(being(paladin).saved['tithing']), tithing);
        assert.equal(paladin.castStarted, undefined);
        assert.equal(chivalry.blowBonus(being(paladin), being(orc)), 0, 'no enemy any more');
      } else {
        s.clock.advance(3000);
        assert.equal(paladin.mana, mana - cost, 'sa: cast afresh, and paid for');
        assert.ok(chivalry.blowBonus(being(paladin), being(orc)) > 0, 'sa: it holds still');
      }
    }
  });

  test('Publish 69: a second Magic Arrow cast while the first is in flight fizzles', async () => {
    for (const era of ['sa', 'hs'] as const) {
      const { s, being } = await world(era);
      const mage = s.person(1, 'Mage', 30, 30, { [MAGERY]: 100 });
      // Quick enough to loose the second before the first lands.
      being(mage).data['laid test'] = { castSpeed: 2, castRecovery: 6 };
      const foe = s.person(2, 'Foe', 31, 30);
      foe.hits = foe.hitsMax = 200;
      const loose = (): void => {
        s.magic.cast(mage, MAGIC_ARROW);
        for (let waited = 0; waited < 2000 && !mage.targetRequest; waited += 50)
          s.clock.advance(50);
        withLuck(0, () => s.pick(mage, foe));
      };
      mage.mana = mage.manaMax = 100;
      loose();
      const loosed = s.clock.now();
      mage.nextSpellAt = 0;
      loose();
      assert.ok(s.clock.now() - loosed < 1000, `${era}: the first is still in flight`);
      s.clock.advance(3000);
      const fizzled = s.told(mage).includes('The spell fizzles.');
      assert.equal(fizzled, era === 'hs', era);
      assert.ok(foe.hits < 200, `${era}: the first lands`);
      // Once it has landed, another flies.
      s.clock.advance(1000);
      const before = s.told(mage).filter((line) => line === 'The spell fizzles.').length;
      mage.nextSpellAt = 0;
      loose();
      s.clock.advance(2000);
      assert.equal(
        s.told(mage).filter((line) => line === 'The spell fizzles.').length,
        before,
        era,
      );
    }
  });

  test("Publish 81: armour lessens a wound's cost in stamina and lowers mana costs beyond the cap, the five best pieces", async () => {
    for (const era of ['sa', 'hs'] as const) {
      const { s, being, rules, wear } = await world(era);
      const knight = s.person(1, 'K', 30, 30);
      for (const [graphic, layer] of HIDE) wear(knight, graphic, layer);
      wear(knight, BASCINET, 6);
      const k = being(knight);
      if (era === 'sa') {
        assert.deepEqual([staminaLossReduction(k), armourLowerManaCost(k)], [0, 0]);
        assert.equal(rules().manaCost(k, 20), 20);
        continue;
      }
      // The plate bascinet a whole share and four hide pieces half each; five hide pieces at 3% each.
      assert.deepEqual([staminaLossReduction(k), armourLowerManaCost(k)], [3, 15]);
      assert.equal(rules().manaCost(k, 20), 20 - Math.trunc((20 * 15) / 100));
      // Mage Armor takes a piece out of the mana's count.
      const chest = s.world.items
        .childrenOf(knight.serial)
        .find((item) => item.itemId === HIDE[0][0])!;
      s.scripts.thing(chest).set('properties', { mageArmour: 1 });
      assert.equal(armourLowerManaCost(k), 13);
    }
  });

  test('Publish 82: healing aggresses the creatures the healed is fighting, not players; not before', async () => {
    for (const era of ['sa', 'hs'] as const) {
      const { s, being } = await world(era);
      const healer = s.person(1, 'Healer', 30, 30, { [MAGERY]: 100, [HEALING]: 100 });
      healer.mana = healer.manaMax = 100;
      const fighter = s.person(2, 'Fighter', 31, 30);
      const rival = s.person(3, 'Rival', 32, 31);
      const orc = s.npcs.spawn('orc', { map: 0, x: 32, y: 30, z: 0 }, 0)!;
      s.scripts.engine.harmed(being(orc), being(fighter));
      s.scripts.engine.harmed(being(rival), being(fighter));
      // It picks no fight of its own.
      const cow = s.npcs.spawn('cow', { map: 0, x: 31, y: 31, z: 0 }, 0)!;
      s.scripts.engine.harmed(being(cow), being(fighter));
      fighter.hits = 10;
      withLuck(0, () => s.cast(healer, HEAL, fighter));
      assert.ok(fighter.hits > 10, `${era}: healed`);
      const quarrels = being(healer).quarrels.aggressed;
      assert.equal(quarrels.has(orc.serial), era === 'hs', `${era}: the orc`);
      assert.equal(quarrels.has(rival.serial), false, `${era}: never a player`);
      // At rest, the cow goes for the healer; in a fight already, it stays with whom it fights.
      assert.equal(
        being(cow).fighting?.serial,
        era === 'hs' ? healer.serial : undefined,
        `${era}: whom the cow fights`,
      );
      being(cow).attack(being(fighter));
      fighter.hits = 10;
      withLuck(0, () => s.cast(healer, HEAL, fighter));
      assert.equal(being(cow).fighting?.serial, fighter.serial, `${era}: already in a fight`);
    }
  });

  test('Publish 82: every character may hold 720 points of skill, whatever their account', async () => {
    for (const [era, cap] of [
      ['sa', 700],
      ['hs', 720],
    ] as const) {
      const { s, being } = await world(era);
      const who = s.person(1, 'New', 30, 30);
      s.world.events.emit('player.enter', { serial: who.serial, name: who.name });
      assert.equal(being(who).totalSkillCap, cap, era);
    }
  });
});

describe('High Seas: the end of the factions', () => {
  test('a world come to High Seas has no factions: what was raised of them is taken away, and every member let go', async () => {
    const { s } = await world('sa');
    const factions = s.world.services.get('factions') as unknown as { generate(): number };
    assert.ok(factions.generate() > 0);
    const things = (): number[] =>
      Object.values(
        (s.world.scriptData.get('factions')?.get('built') as { things: Record<string, number> })
          ?.things ?? {},
      );
    const raised = things();
    assert.ok(raised.length > 0 && raised.every((serial) => s.world.items.get(serial)));
    s.world.setScriptData('factions', 'member:99', { faction: 'minax', points: 3 });
    s.world.setEra('hs', { by: 'a test', backup: null });
    await s.scripts.load(null);
    assert.deepEqual(s.scripts.errors, []);
    assert.equal(s.world.services.get('factions'), undefined, 'nothing offers factions');
    assert.ok(
      raised.every((serial) => !s.world.items.get(serial)),
      'their things are gone',
    );
    assert.deepEqual(s.world.scriptData.get('factions')?.size ?? 0, 0, 'and their records');
    assert.ok(s.events.some((one) => one.type === 'factions.ended'));
  });
});
