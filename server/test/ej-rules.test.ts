import assert from 'node:assert/strict';
import { copyFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { creature, type Being, type Creature, type Thing } from '../src/scripting/index.ts';
import { checkClientFolder } from '../src/world/client-folder.ts';
import { DEFAULT_MAPS, type MapDefinition } from '../src/world/definitions.ts';
import { eraOf, type EraKey } from '../src/world/eras.ts';
import { drop, lift } from '../src/world/inventory.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { ANTICIPATE_HIT } from '../scripts/game/skills/_masteries.ts';
import { TRAINING } from '../scripts/game/creatures/_pet-training.ts';
import { scene, withLuck } from './support/scene.ts';
import { TEST_MAPS, writeClientData } from './support/terrain.ts';

/**
 * Endless Journey's rules (Publishes 99 to 111, 5 April 2018 to 22
 * September 2021), each against Time of Legends before it: the era in
 * development and what its client folder must hold; the trade window's
 * pause; soulstones and the masteries' passives; the invisibility potion;
 * Splintering and Discordance between players; fish pies; the Last Parry
 * Chance; Evasion's wait; gates in battle; Remove Curse and As One; and the
 * pets' rules of Publishes 100, 107, 110 and 111, with the bird slayer.
 */

const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const [SWORDS, TACTICS, PARRYING, BUSHIDO, DISCORD, MUSIC, CHIVALRY, TAMING, LORE] = [
  'Swordsmanship',
  'Tactics',
  'Parrying',
  'Bushido',
  'Discordance',
  'Musicianship',
  'Chivalry',
  'Animal Taming',
  'Animal Lore',
].map(skill) as [number, number, number, number, number, number, number, number, number];
const KATANA = 0x13ff,
  BUTCHER_KNIFE = 0x13f6, // Infectious Strike
  HEATER = 0x1b76,
  LAP_HARP = 0x0eb2,
  GOLD = 0x0eed,
  DAGGER = 0x0f52,
  MEAT = 0x09f1;
const MOVE = { Disarm: 5, InfectiousStrike: 8, ArmorIgnore: 1 } as const;
const REMOVE_CURSE = 209;

interface Specials {
  choose(who: Being, index: number): void;
  chosen(who: Being): string | undefined;
  bleeding(who: Being): boolean;
}
interface SaProperties {
  landed(a: Being, t: Being, w: Being['weapon'], dealt: number, scale: number): void;
}
interface Pets {
  adopt(pet: Creature, master: Being | number, loyalty?: number): void;
  petsOf(master: Being): Being[];
  stalled(master: Being): { id: number; name: string }[];
  loyalty(creature: Being): number | undefined;
  order(pet: Creature, what: 'follow' | 'stay', target?: Being): void;
  bringAlong(master: Being, from: { map: number; x: number; y: number; z: number }): void;
}
interface Masteries {
  learn(who: Being, skill: string, level?: number): boolean;
  current(who: Being): string | undefined;
  passive(who: Being, spell: number): number;
}

async function world(era: EraKey) {
  const s = scene();
  Object.assign(s.world.map(0), { width: 7168, height: 4096 });
  s.scripts.builtin(
    creature('test mule', {
      name: 'a mule',
      bodies: [0x123],
      hits: [100, 100],
      damage: [1, 2],
      wrestling: 20,
      packAnimal: true,
      taming: 10,
    }),
  );
  s.scripts.builtin(
    creature('test brute', {
      name: 'a brute',
      bodies: [0xcc],
      hits: [200, 300],
      damage: [1, 2],
      wrestling: 20,
      str: 120,
      dex: 80,
      int: 40,
      taming: 50,
    }),
  );
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const being = (mobile: Mobile): Being => s.scripts.being(mobile);
  const service = <T>(name: string): T => s.world.services.get(name) as unknown as T;
  const equip = (m: Mobile, graphic: number, layer: number): Thing => {
    const held = being(m).give(graphic, 1)!;
    s.world.items.move(s.world.items.get(held.serial)!, {
      kind: 'equipped',
      parent: m.serial,
      layer,
    });
    return held;
  };
  const fighter = (serial: number, x: number, graphic: number, skills = {}): Mobile => {
    const m = s.person(serial, `F${serial}`, x, 30, {
      [TACTICS]: 100,
      [SWORDS]: 100,
      ...skills,
    });
    m.mana = m.manaMax = 100;
    equip(m, graphic, 1);
    return m;
  };
  const spawn = (kind: string, x: number): Mobile =>
    s.npcs.spawn(kind, { map: 0, x, y: 30, z: 0 }, 0)!;
  return { s, being, service, equip, fighter, spawn };
}

describe('Endless Journey: the era', () => {
  test('built, Publish 99 to Publish 111 as far as the server goes; its content needs the 7.0.61.0 client; Time of Legends is built', () => {
    const ej = eraOf('ej');
    assert.equal(ej.state, 'built');
    assert.match(
      ej.about,
      /^The Endless Journey rules, Publish 99 \(5 April 2018\) to Publish 111/,
    );
    assert.match(ej.about, /the Endless Journey accounts/);
    assert.match(ej.about, /as far as this server goes/);
    assert.equal(ej.client, '7.0.61.0');
    assert.equal(ej.features, 0xff82df);
    assert.equal(eraOf('tol').state, 'built');
  });

  test("an Endless Journey world asks Trammel's map for Britain Commons and the multis for the contest castles and keeps; earlier eras do not", async () => {
    const dir = await writeClientData();
    try {
      const trammel = DEFAULT_MAPS.find((map) => map.id === 1)!;
      const maps: MapDefinition[] = [{ ...TEST_MAPS[0]! }, trammel];
      await copyFile(join(dir, 'map0.mul'), join(dir, `map${trammel.fileIndex}.mul`));
      // Trammel's statics: the 8 by 8 block at 1456,1704, with what is given lying in it.
      const lay = async (graphics: number[]): Promise<void> => {
        const block = (1456 >> 3) * (trammel.height >> 3) + (1704 >> 3);
        const index = Buffer.alloc((block + 1) * 12);
        for (let i = 0; i < block; i++) index.writeInt32LE(-1, i * 12);
        index.writeInt32LE(0, block * 12);
        index.writeInt32LE(graphics.length * 7, block * 12 + 4);
        const statics = Buffer.alloc(graphics.length * 7);
        graphics.forEach((graphic, i) => statics.writeUInt16LE(graphic, i * 7));
        await writeFile(join(dir, `staidx${trammel.fileIndex}.mul`), index);
        await writeFile(join(dir, `statics${trammel.fileIndex}.mul`), statics);
      };
      // The buildings of before: walls, as Felucca still has there.
      await lay([0x139, 0x13b]);
      const tol = checkClientFolder(dir, maps, 'tol');
      assert.deepEqual([tol.britainCommons, tol.contestHouses], [undefined, undefined]);
      assert.ok(tol.problems.every((one) => !one.includes('Endless Journey')));
      const old = checkClientFolder(dir, maps, 'ej');
      assert.equal(old.britainCommons, false);
      assert.ok(
        old.problems.includes(
          "Its Trammel map is older than Endless Journey: it lacks Britain Commons, south-east of the First Bank of Britain, which the era has. A client of the era's years (2018 to 2021) has it.",
        ),
      );
      // The test's multis are older than High Seas, and so than Endless Journey's contest houses.
      assert.equal(old.contestHouses, false);
      assert.ok(
        old.problems.some((one) => one.includes('contest castles and keeps (from 0x147E)')),
      );
      // The Commons' paving.
      await lay([0x4aa, 0x750, 0x4a9]);
      const now = checkClientFolder(dir, maps, 'ej');
      assert.equal(now.britainCommons, true);
      assert.ok(now.problems.every((one) => !one.includes('Britain Commons')));
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});

describe('Endless Journey: the trade window (Publish 100)', () => {
  test("a tick changed again within a second, or put on within a second of a change, is not taken; Time of Legends' are at once", async () => {
    for (const era of ['tol', 'ej'] as const) {
      const { s } = await world(era);
      const alys = s.person(1, 'Alys', 30, 30);
      const benet = s.person(2, 'Benet', 31, 30);
      const packOf = (who: Mobile): readonly ItemRecord[] =>
        s.world.items.childrenOf(s.world.items.equippedOn(who.serial, 21)?.serial ?? 0);
      const boxOf = (who: Mobile): ItemRecord | undefined =>
        s.world.items.childrenOf(who.serial).find((item) => item.trade !== undefined);
      const tick = (who: Mobile, on = true): void =>
        s.world.trades.accept(who, boxOf(who)!.serial, on);
      const dagger = s.give(alys, DAGGER);
      lift(s.world, alys, dagger.serial, 1);
      drop(s.world, alys, dagger.serial, 0, 0, 0, benet.serial);
      const gold = s.give(benet, GOLD, 50);
      lift(s.world, benet, gold.serial, 50);
      drop(s.world, benet, gold.serial, 50, 50, 0, boxOf(benet)!.serial);
      // At once after the gold went in: Endless Journey waits.
      tick(alys);
      tick(benet);
      const done = (): boolean => packOf(benet).some((i) => i.serial === dagger.serial);
      assert.equal(done(), era === 'tol', `${era}: done at once`);
      if (era === 'tol') continue;
      s.clock.advance(1100);
      tick(alys);
      // Ticked, and at once taken back: not taken.
      tick(alys, false);
      tick(benet);
      assert.equal(done(), true, 'both ticks held: the untick came too soon');
    }
  });
});

describe('Endless Journey: soulstones and the masteries (Publish 100)', () => {
  test("a soulstone is not used on an active mastery, nor out of one's own body; a passive holds only with its ninety points", async () => {
    for (const era of ['tol', 'ej'] as const) {
      const { s, being, service } = await world(era);
      const ej = era === 'ej';
      const samurai = s.person(1, 'Sam', 30, 30, { [BUSHIDO]: 100 });
      const masteries = service<Masteries>('masteries');
      masteries.learn(being(samurai), 'Bushido', 1);
      assert.equal(masteries.current(being(samurai)), 'Bushido');
      assert.ok(masteries.passive(being(samurai), ANTICIPATE_HIT) > 0);
      const stone = being(samurai).give('red soulstone', 1)!;
      const items = service<{ useSoulstone(stone: Thing, by: Being): void }>(
        'veteran-reward-items',
      );
      items.useSoulstone(stone, being(samurai));
      assert.equal(
        s.clilocs(samurai).includes(1158431), // You may not use a soulstone while your character has a skill mastery active.
        ej,
        era,
      );
      // With too few points learnt, the passive goes from Endless Journey.
      being(samurai).setSkill('Bushido', 80);
      assert.equal(masteries.passive(being(samurai), ANTICIPATE_HIT) > 0, !ej, `${era}: at 80`);
      // Off the mastery, but in another body.
      const other = s.person(2, 'Shifter', 31, 30);
      being(other).setBody(0xd9);
      items.useSoulstone(being(other).give('red soulstone', 1)!, being(other));
      assert.equal(
        s.clilocs(other).includes(1158464), // You may not use a soulstone in your current form.
        ej,
        era,
      );
    }
  });
});

describe('Endless Journey: invisibility (Publish 99)', () => {
  test('no special move is readied while an invisibility potion takes hold, and none is drunk while casting', async () => {
    for (const era of ['tol', 'ej'] as const) {
      const { s, being, service, fighter } = await world(era);
      const ej = era === 'ej';
      const potions = service<{ drink(by: Being, thing: Thing): void }>('potions');
      const specials = service<Specials>('weapon-abilities');
      const rogue = fighter(1, 30, KATANA);
      potions.drink(being(rogue), being(rogue).give('invisibility potion', 1)!);
      specials.choose(being(rogue), MOVE.ArmorIgnore);
      assert.equal(specials.chosen(being(rogue)), ej ? undefined : 'ArmorIgnore', era);
      assert.equal(s.clilocs(rogue).includes(1063024), ej, `${era}: told`);
      s.clock.advance(2100);
      assert.equal(rogue.hidden, true, `${era}: hidden`);
      specials.choose(being(rogue), 0);
      specials.choose(being(rogue), MOVE.ArmorIgnore);
      assert.equal(specials.chosen(being(rogue)), 'ArmorIgnore', `${era}: once it has taken hold`);

      const mage = s.person(2, 'Mage', 32, 30, { [skill('Magery')]: 100 });
      mage.mana = mage.manaMax = 100;
      s.clock.advance(2000);
      withLuck(0, () => s.magic.cast(mage, 1));
      const potion = being(mage).give('invisibility potion', 1)!;
      potions.drink(being(mage), potion);
      assert.equal(s.clilocs(mage).includes(502642), ej, `${era}: refused while casting`);
      assert.equal(potion.exists, ej, `${era}: kept`);
    }
  });
});

describe('Endless Journey: Splintering Weapon (Publishes 103 and 108)', () => {
  test('never from an Infectious Strike; a player splintered is spared another splinter fifteen seconds', async () => {
    for (const era of ['tol', 'ej'] as const) {
      const { s, being, service, fighter } = await world(era);
      const ej = era === 'ej';
      const specials = service<Specials>('weapon-abilities');
      const sa = service<SaProperties>('sa-properties');
      const poisoner = fighter(1, 30, BUTCHER_KNIFE, { [skill('Poisoning')]: 100 });
      being(poisoner).weapon.thing!.set('properties', { splintering: 100 });
      const foe = fighter(2, 31, KATANA);
      specials.choose(being(poisoner), MOVE.InfectiousStrike);
      assert.equal(specials.chosen(being(poisoner)), 'InfectiousStrike', era);
      withLuck(0, () => sa.landed(being(poisoner), being(foe), being(poisoner).weapon, 10, 1));
      assert.equal(specials.bleeding(being(foe)), !ej, `${era}: splintered by Infectious Strike`);

      // Nor while Injected Strike is readied.
      const lethal = fighter(6, 50, KATANA, { [skill('Poisoning')]: 100 });
      const blade = being(lethal).weapon.thing!;
      blade.set('properties', { splintering: 100 });
      blade.set('poison', 2);
      blade.set('poisonCharges', 10);
      service<Masteries>('masteries').learn(being(lethal), 'Poisoning', 1);
      service<{ begin(caster: Being, spell: number, aim: object): void }>(
        'mastery-abilities',
      ).begin(being(lethal), 738, {});
      const struck = fighter(7, 51, KATANA);
      withLuck(0, () => sa.landed(being(lethal), being(struck), being(lethal).weapon, 10, 1));
      assert.equal(specials.bleeding(being(struck)), !ej, `${era}: splintered by Injected Strike`);

      // Plain blows: two hands, one victim.
      const one = fighter(3, 40, KATANA);
      const two = fighter(4, 41, KATANA);
      const victim = fighter(5, 42, KATANA);
      for (const m of [one, two]) being(m).weapon.thing!.set('properties', { splintering: 100 });
      withLuck(0, () => sa.landed(being(one), being(victim), being(one).weapon, 10, 1));
      assert.equal(being(victim).speed, 'walk', `${era}: slowed`);
      s.clock.advance(5000);
      assert.equal(being(victim).speed, 'normal', `${era}: the shard is out`);
      withLuck(0, () => sa.landed(being(two), being(victim), being(two).weapon, 10, 1));
      assert.equal(
        being(victim).speed,
        ej ? 'normal' : 'walk',
        `${era}: again within fifteen seconds`,
      );
      s.clock.advance(11_000);
      withLuck(0, () => sa.landed(being(two), being(victim), being(two).weapon, 10, 1));
      assert.equal(being(victim).speed, 'walk', `${era}: after fifteen`);
    }
  });
});

describe('Endless Journey: Discordance on players (Publishes 103 and 108)', () => {
  test("a bard discords one player at a time: their things add nothing to their skills for five seconds, eight on the bard's mastery; before, players are not discorded", async () => {
    for (const era of ['tol', 'ej'] as const) {
      const { s, being, service, equip } = await world(era);
      const ej = era === 'ej';
      const barding = service<{ discordance(by: Being): void }>('barding');
      const bard = s.person(1, 'Bard', 30, 30, { [DISCORD]: 120, [MUSIC]: 120 });
      s.give(bard, LAP_HARP);
      const knight = s.person(2, 'Knight', 31, 30, { [SWORDS]: 100 });
      equip(knight, 0x1086, 9).set('skillBonuses', { Swordsmanship: 15 });
      being(knight).recomputeStats();
      service<{ refresh(who: Being): void }>('item-properties').refresh(being(knight));
      assert.equal(being(knight).skill('Swordsmanship'), 115, `${era}: the bracelet's fifteen`);
      const harp = s.world.items
        .childrenOf(s.world.items.equippedOn(1, 21)!.serial)
        .find((i) => i.itemId === LAP_HARP)!;
      // The harp is asked for first, the first time; then the one to play to (1049541).
      const play = (target: Mobile): void =>
        withLuck(0, () => {
          barding.discordance(being(bard));
          if (s.clilocs(bard).at(-1) !== 1049541) s.pick(bard, harp);
          if (bard.targetRequest) s.pick(bard, target);
        });
      play(knight);
      assert.equal(s.clilocs(bard).includes(1049535), !ej, `${era}: no effect on a player before`);
      assert.equal(being(knight).skill('Swordsmanship'), ej ? 100 : 115, `${era}: discorded`);
      if (!ej) continue;
      assert.ok(s.clilocs(knight).includes(1072061));
      s.clock.advance(4800);
      assert.equal(being(knight).skill('Swordsmanship'), 100, 'at 4.8 s');
      s.clock.advance(400);
      assert.equal(being(knight).skill('Swordsmanship'), 115, 'five seconds, and back');

      // On the Discordance mastery: eight seconds, and one player at a time.
      service<Masteries>('masteries').learn(being(bard), 'Discordance', 3);
      assert.equal(service<Masteries>('masteries').current(being(bard)), 'Discordance');
      s.clock.advance(9000);
      play(knight);
      assert.equal(being(knight).skill('Swordsmanship'), 100, 'discorded again');
      const other = s.person(3, 'Other', 32, 30);
      s.clock.advance(6500);
      const refused = s.clilocs(bard).filter((one) => one === 1049535).length;
      play(other);
      assert.equal(
        s.clilocs(bard).filter((one) => one === 1049535).length,
        refused + 1,
        'one at a time',
      );
      assert.equal(being(knight).skill('Swordsmanship'), 100, 'at 6.5 s');
      s.clock.advance(1600);
      assert.equal(being(knight).skill('Swordsmanship'), 115, 'eight seconds');
    }
  });
});

describe('Endless Journey: fish pies (Publish 103)', () => {
  test('a pie soaks nothing a player deals a player, and still what a creature deals', async () => {
    for (const era of ['tol', 'ej'] as const) {
      const { s, being, service, spawn } = await world(era);
      const fishing = service<{
        soak(target: Being, amount: number, kinds: Record<string, number>, from?: Being): number;
      }>('sea-fishing');
      const eater = s.person(1, 'Eater', 30, 30);
      being(eater).data['laid fish pie soak fire'] = { 'soak fire': 5 };
      const foe = s.person(2, 'Foe', 31, 30);
      const beast = spawn('testbrute', 32);
      const fromPlayer = fishing.soak(being(eater), 20, { fire: 100 }, being(foe));
      const fromBeast = fishing.soak(being(eater), 20, { fire: 100 }, being(beast));
      assert.deepEqual([fromPlayer, fromBeast], [era === 'ej' ? 20 : 15, 15], era);
    }
  });
});

describe('Endless Journey: the Last Parry Chance (Publish 104)', () => {
  test('a parry with a shield shows the chance it was rolled at on it, while it is worn', async () => {
    for (const era of ['tol', 'ej'] as const) {
      const { s, being, service, equip } = await world(era);
      const rules = service<{ parries(who: Being): boolean }>('combat-rules');
      const knight = s.person(1, 'Knight', 30, 30, { [PARRYING]: 100 });
      being(knight).setRawStat('dex', 100);
      const shield = equip(knight, HEATER, 2);
      assert.equal(
        withLuck(0, () => rules.parries(being(knight))),
        true,
      );
      const shown = shield.data['lastParryChance'];
      if (era === 'tol') {
        assert.equal(shown, undefined);
        continue;
      }
      assert.equal(typeof shown, 'number');
      assert.ok((shown as number) > 0 && (shown as number) <= 100);
      // Taken off, it shows nothing.
      lift(s.world, knight, shield.serial, 1);
      drop(s.world, knight, shield.serial, 0, 0, 0, s.world.items.equippedOn(1, 21)!.serial);
      assert.equal(
        s.scripts.thing(s.world.items.get(shield.serial)!).data['lastParryChance'],
        undefined,
      );
    }
  });
});

describe('Endless Journey: Evasion and gates (Publish 104)', () => {
  test("Evasion's twenty seconds are counted from its end; before, from its beginning", async () => {
    for (const era of ['tol', 'ej'] as const) {
      const { s, being, service, fighter } = await world(era);
      const moves = service<{
        evasion(who: Being): void;
        evasionProblem(who: Being): string | undefined;
      }>('moves');
      const samurai = fighter(1, 30, KATANA, { [BUSHIDO]: 100 });
      moves.evasion(being(samurai));
      // Bushido 100: three seconds and two.
      s.clock.advance(20_500);
      assert.equal(
        moves.evasionProblem(being(samurai)) === undefined,
        era === 'tol',
        `${era}: at 20.5 s`,
      );
      s.clock.advance(5000);
      assert.equal(moves.evasionProblem(being(samurai)), undefined, `${era}: at 25.5 s`);
    }
  });

  test('no moongate is entered in the heat of battle', async () => {
    for (const era of ['tol', 'ej'] as const) {
      const { s, being, service } = await world(era);
      const traveller = s.person(1, 'Traveller', 30, 30);
      const foe = s.person(2, 'Foe', 33, 30);
      s.scripts.engine.harmed(being(traveller), being(foe));
      s.scripts.engine.conjureGate(
        { map: 0, x: 31, y: 30, z: 0 },
        { map: 0, x: 60, y: 60, z: 0 },
        30,
      );
      const gate = [...s.world.items.all()].find(
        (item) => item.place.kind === 'world' && item.place.x === 31 && item.place.y === 30,
      )!;
      service<{ enterGate(who: Being, through: Thing): void }>('magic').enterGate(
        being(traveller),
        s.scripts.thing(gate),
      );
      s.clock.advance(1500);
      assert.equal(traveller.x === 60, era === 'tol', era);
      assert.equal(s.clilocs(traveller).includes(1005564), era === 'ej', era);
    }
  });
});

describe('Endless Journey: Remove Curse and As One (Publish 108)', () => {
  test('Remove Curse takes two seconds to cast, a second and a half before', async () => {
    for (const era of ['tol', 'ej'] as const) {
      const { s, being } = await world(era);
      const paladin = s.person(1, 'Paladin', 30, 30, { [CHIVALRY]: 100 });
      paladin.mana = paladin.manaMax = 100;
      being(paladin).save('tithing', 100);
      const book = s.world.items.create(0x2252, {
        kind: 'container',
        parent: s.world.items.equippedOn(paladin.serial, 21)!.serial,
        x: 1,
        y: 1,
      });
      s.world.items.setData(book, { spells: '03ff' });
      s.clock.advance(2000);
      withLuck(0, () => s.magic.cast(paladin, REMOVE_CURSE));
      s.clock.advance(1700);
      assert.equal(
        paladin.targetRequest !== undefined,
        era === 'tol',
        `${era}: aiming after 1.7 s`,
      );
      s.clock.advance(500);
      assert.ok(paladin.targetRequest, `${era}: aiming after 2.2 s`);
    }
  });
});

describe("Endless Journey: the pets' rules (Publishes 100, 107, 110, 111)", () => {
  test('the windrunner takes up to four slots, three before; the palomino and lasher are trained from Endless Journey', () => {
    assert.deepEqual(TRAINING['windrunner']?.slots, [2, 4]);
    assert.deepEqual(TRAINING['windrunner']?.slotsBefore, { until: 'ej', slots: [2, 3] });
    assert.equal(TRAINING['palomino']?.since, 'ej');
    assert.equal(TRAINING['lasher']?.since, 'ej');
  });

  test('a bonded pet, no pack animal, never goes wild: it heeds nobody until it is fed; a pack animal still goes', async () => {
    for (const era of ['tol', 'ej'] as const) {
      const { s, being, spawn } = await world(era);
      const ej = era === 'ej';
      const master = s.person(1, 'Master', 30, 30, { [TAMING]: 100, [LORE]: 100 });
      const brute = spawn('testbrute', 31);
      const mule = spawn('testmule', 32);
      const pets = s.pets() as unknown as Pets;
      for (const pet of [brute, mule]) {
        pets.adopt(being(pet) as Creature, being(master), 10);
        const service = being(pet).data['service'] as {
          bonded?: boolean;
          hungry: number;
          loyalty: number;
        };
        service.bonded = true;
        service.hungry = 60 * 60 - 1;
      }
      s.clock.advance(61_000);
      const mine = (pet: Mobile): boolean =>
        pet.npc?.master === master.serial || being(pet).masterSerial === master.serial;
      assert.equal(mine(brute), ej, `${era}: the bonded beast kept`);
      assert.equal(mine(mule), false, `${era}: the pack animal gone wild`);
      if (!ej) continue;
      assert.equal(pets.loyalty(being(brute)), 0);
      // It heeds nothing, whatever the dice.
      const orderOf = (): string | undefined =>
        (being(brute).data['service'] as { order?: string }).order;
      withLuck(0, () => s.say(master, 'all stay'));
      assert.equal(orderOf(), 'follow', 'not heeded');
      // Fed, it is itself again.
      const meat = s.give(master, MEAT, 1);
      lift(s.world, master, meat.serial, 1);
      withLuck(0, () => drop(s.world, master, meat.serial, 0, 0, 0, brute.serial));
      assert.equal(pets.loyalty(being(brute)), 100);
      withLuck(0, () => s.say(master, 'all stay'));
      assert.equal(orderOf(), 'stay', 'heeded once fed');
    }
  });

  test('a pet tamed before training, with fewer slots than its strength gives, takes them as it begins training; not if its master has no hands for them', async () => {
    for (const era of ['tol', 'ej'] as const) {
      const { s, being, service } = await world(era);
      const ej = era === 'ej';
      const master = s.person(1, 'Master', 30, 30, { [TAMING]: 120, [LORE]: 120 });
      const training = service<{
        tamed(pet: Creature, master: Being): void;
        begin(pet: Creature): boolean;
        profileOf(pet: Being): { slots: number; begun: boolean } | undefined;
      }>('pet-training');
      const tame = (pet: Mobile): void => training.tamed(being(pet) as Creature, being(master));
      const mount = s.npcs.spawn('nightmare', { map: 0, x: 31, y: 30, z: 0 }, 0)!;
      const pets = s.pets() as unknown as Pets;
      pets.adopt(being(mount) as Creature, being(master));
      tame(mount);
      // As one tamed before Publish 97 kept it: two slots, where its strength gives three.
      const profile = (): { slots: number; begun: boolean } => training.profileOf(being(mount))!;
      profile().slots = 2;
      assert.equal(training.begin(being(mount) as Creature), true, era);
      assert.deepEqual([profile().slots, profile().begun], [ej ? 3 : 2, true], era);
      if (!ej) continue;
      // Another such, whose master has but two hands free.
      const second = s.npcs.spawn('nightmare', { map: 0, x: 32, y: 30, z: 0 }, 0)!;
      pets.adopt(being(second) as Creature, being(master));
      tame(second);
      const p2 = training.profileOf(being(second))!;
      p2.slots = 2;
      assert.equal(training.begin(being(second) as Creature), false, 'no hands for a third slot');
      assert.equal(p2.slots, 2);
    }
  });

  test('As One keeps Combat Training up at its mana and six, twice it before', async () => {
    for (const era of ['tol', 'ej'] as const) {
      const { s, being, service, spawn } = await world(era);
      const tamer = s.person(1, 'Tamer', 30, 30, { [TAMING]: 100, [LORE]: 100 });
      tamer.mana = tamer.manaMax = 100;
      service<Masteries>('masteries').learn(being(tamer), 'Animal Taming', 1);
      const pets = s.pets() as unknown as Pets;
      const [one, two] = [spawn('testbrute', 31), spawn('testbrute', 32)];
      for (const pet of [one!, two!]) pets.adopt(being(pet) as Creature, being(tamer));
      service<{ begin(caster: Being, spell: number, aim: { being?: Being }): void }>(
        'mastery-abilities',
      ).begin(being(tamer), 744, { being: being(one!) });
      const [serial, open] = [...tamer.gumps.entries()].at(-1)!;
      // As One, whose button is 4 whichever trainings are offered (Empowerment 1, Berserk 2, Consume Damage 3).
      s.answer(tamer, serial, open.typeId, 4);
      const going = service<{ going(who: Being, spell: number): { upkeep: number } | undefined }>(
        'mastery-abilities',
      ).going(being(tamer), 744);
      // Taming 100 and half of Lore 100: 150, so ten a tick.
      assert.equal(going?.upkeep, era === 'ej' ? 16 : 20, era);
    }
  });

  test('a bonded ghost told to stay comes along as magic carries its master away', async () => {
    for (const era of ['tol', 'ej'] as const) {
      const { s, being, spawn } = await world(era);
      const master = s.person(1, 'Master', 30, 30);
      const brute = spawn('testbrute', 31);
      const pets = s.pets() as unknown as Pets;
      pets.adopt(being(brute) as Creature, being(master));
      (being(brute).data['service'] as { bonded?: boolean }).bonded = true;
      s.combat.kill(brute, master);
      assert.equal(brute.dead, true);
      // Its ghost told to stay.
      pets.order(being(brute) as Creature, 'stay');
      const from = { map: 0, x: 30, y: 30, z: 0 };
      s.world.relocate(master, { map: 0, x: 80, y: 80, z: 0 });
      pets.bringAlong(being(master), from);
      assert.equal(brute.x === 80, era === 'ej', era);
    }
  });

  test("a ghost is lost after a day of its master's play away from it, not a day of the clock", async () => {
    const { s, being, spawn } = await world('ej');
    const master = s.person(1, 'Master', 30, 30);
    const brute = spawn('testbrute', 31);
    const pets = s.pets() as unknown as Pets;
    pets.adopt(being(brute) as Creature, being(master));
    const service = being(brute).data['service'] as { bonded?: boolean; abandonedFor?: number };
    service.bonded = true;
    s.combat.kill(brute, master);
    s.world.relocate(master, { map: 0, x: 80, y: 80, z: 0 });
    master.client = undefined;
    s.clock.advance(61_000);
    assert.equal(service.abandonedFor ?? 0, 0, 'nothing counted while its master is away');
    master.client = { version: undefined, send: () => undefined };
    s.clock.advance(61_000);
    assert.equal(service.abandonedFor, 60_000);
    service.abandonedFor = 24 * 60 * 60 * 1000 - 1;
    s.clock.advance(61_000);
    assert.equal(s.world.mobiles.has(brute.serial), false, 'gone after the day');
  });

  test('a hireling or pack animal stabled of itself is kept a day, then gone; another pet is kept', async () => {
    for (const era of ['tol', 'ej'] as const) {
      const { s, being, spawn } = await world(era);
      const master = s.person(1, 'Master', 30, 30);
      const mule = spawn('testmule', 31);
      const brute = spawn('testbrute', 32);
      const pets = s.pets() as unknown as Pets;
      for (const pet of [mule, brute]) pets.adopt(being(pet) as Creature, being(master));
      s.world.events.emit('player.leave', { serial: 1, name: 'Master' });
      assert.equal(pets.stalled(being(master)).length, 2, era);
      // A day and more on.
      const store = s.world.scriptData.get('pets')!;
      const stalls = store.get('stalls') as Record<string, { autoAt?: number }>;
      for (const kept of Object.values(stalls))
        if (kept.autoAt !== undefined) kept.autoAt -= 25 * 60 * 60 * 1000;
      store.set('stalls', { ...stalls });
      s.world.events.emit('player.enter', { serial: 1, name: 'Master' });
      assert.deepEqual(
        pets
          .petsOf(being(master))
          .map((pet) => pet.name)
          .sort(),
        era === 'ej' ? ['a brute'] : ['a brute', 'a mule'],
        era,
      );
    }
  });

  test('a pet with impossible numbers has them drawn again from its kind', async () => {
    for (const era of ['tol', 'ej'] as const) {
      const { s, being, spawn } = await world(era);
      const master = s.person(1, 'Master', 30, 30);
      const brute = spawn('testbrute', 31);
      (s.pets() as unknown as Pets).adopt(being(brute) as Creature, being(master));
      being(brute).setRawStat('str', 900);
      being(brute).setHitsMax(1500);
      withLuck(0, () => s.clock.advance(31_000));
      assert.deepEqual(
        [being(brute).rawStats.str, being(brute).hitsMax],
        era === 'ej' ? [120, 200] : [900, 1500],
        era,
      );
    }
  });
});

describe('Endless Journey: the bird slayer (Publish 111)', () => {
  test('a bird slayer talisman slays the greater phoenix and the turkeys from Endless Journey', async () => {
    const { talismanSlays, TALISMAN_SLAYERS } = await import('../scripts/game/items/_talismans.ts');
    const bird = TALISMAN_SLAYERS.get('bird');
    const before = (era: string): boolean => era !== 'ej';
    for (const kind of ['greaterphoenix', 'turkey', 'giantturkey'])
      assert.deepEqual(
        [talismanSlays(bird, kind, (era) => before(era)), talismanSlays(bird, kind, () => true)],
        [false, true],
        kind,
      );
    assert.equal(
      talismanSlays(bird, 'phoenix', () => false),
      true,
      'the phoenix always',
    );
  });
});

describe('Endless Journey: skill items put on in a fight with players (Publish 108)', () => {
  test('a skill raised by a thing put on in a fight with another player rises fifteen seconds later; out of one, and before, at once', async () => {
    for (const era of ['tol', 'ej'] as const) {
      const { s, being } = await world(era);
      const ej = era === 'ej';
      const fighter = s.person(1, 'Fighter', 30, 30, { [SWORDS]: 80 });
      const foe = s.person(2, 'Foe', 31, 30);
      const calm = s.person(3, 'Calm', 40, 30, { [SWORDS]: 80 });
      s.scripts.engine.harmed(being(foe), being(fighter));
      const wear = (who: Mobile): void => {
        const ring = s.world.items.create(0x1086, {
          kind: 'equipped',
          parent: who.serial,
          layer: 9,
        });
        s.world.items.setData(ring, { props: { skillBonuses: { Swordsmanship: 10 } } });
        s.world.wornChanged?.(who);
      };
      wear(fighter);
      wear(calm);
      assert.equal(being(calm).skill('Swordsmanship'), 90, `${era}: out of a fight, at once`);
      assert.equal(being(fighter).skill('Swordsmanship'), ej ? 80 : 90, `${era}: in a fight`);
      s.clock.advance(14_000);
      assert.equal(being(fighter).skill('Swordsmanship'), ej ? 80 : 90, `${era}: at 14 s`);
      s.clock.advance(1500);
      assert.equal(being(fighter).skill('Swordsmanship'), 90, `${era}: at 15.5 s`);
    }
  });
});

describe('the shatter potion (High Seas; Endless Journey, Publish 108)', () => {
  test('thrown at someone carrying twenty potions or more, it breaks a fifth of them; fewer, and nothing happens; a minute before another; not before High Seas', async () => {
    const before = await world('sa');
    assert.equal(
      before.being(before.s.person(1, 'Old', 30, 30)).give('shatter potion', 1),
      undefined,
    );
    for (const era of ['hs', 'ej'] as const) {
      const { s, being, service } = await world(era);
      const shatter = service<{ throwAt(by: Being, potion: Thing): void }>('shatter-potions');
      // Potions, one by one (a bottle does not pile), and how many someone carries.
      const stock = (who: Mobile, n: number): void => {
        for (let i = 0; i < n; i++) being(who).give('refresh potion', 1);
      };
      const count = (who: Mobile): number =>
        being(who)
          .pack!.contents()
          .filter((one) => one.kind === 'refresh potion')
          .reduce((sum, one) => sum + one.amount, 0);
      const thrower = s.person(1, 'Thrower', 30, 30);
      const carrier = s.person(2, 'Carrier', 33, 30);
      const light = s.person(3, 'Light', 34, 30);
      stock(carrier, 25);
      stock(light, 10);
      const potions = {
        get amount(): number {
          return count(carrier);
        },
      };
      const toss = (by: Mobile, at: Mobile): void => {
        shatter.throwAt(being(by), being(by).give('shatter potion', 1)!);
        if (by.targetRequest) s.pick(by, at);
        s.clock.advance(1100);
      };
      toss(thrower, carrier);
      assert.equal(potions.amount, 20, `${era}: a fifth of 25 broken`);
      assert.ok(s.clilocs(carrier).includes(1115762));
      // A minute's wait for the thrower.
      toss(thrower, light);
      assert.ok(s.clilocs(thrower).includes(1072529), `${era}: the thrower waits`);
      const other = s.person(4, 'Other', 31, 30);
      toss(other, light);
      assert.ok(s.clilocs(light).includes(1115760), `${era}: too few to break`);
    }
  });

  test('from Endless Journey: eight tiles, a minute of immunity for a player hit, six seconds without hiding for the thrower; twelve tiles before', async () => {
    for (const era of ['hs', 'ej'] as const) {
      const { s, being, service } = await world(era);
      const ej = era === 'ej';
      const shatter = service<{ throwAt(by: Being, potion: Thing): void }>('shatter-potions');
      // Potions, one by one (a bottle does not pile), and how many someone carries.
      const stock = (who: Mobile, n: number): void => {
        for (let i = 0; i < n; i++) being(who).give('refresh potion', 1);
      };
      const count = (who: Mobile): number =>
        being(who)
          .pack!.contents()
          .filter((one) => one.kind === 'refresh potion')
          .reduce((sum, one) => sum + one.amount, 0);
      const carrier = s.person(1, 'Carrier', 30, 30);
      stock(carrier, 50);
      const potions = {
        get amount(): number {
          return count(carrier);
        },
      };
      const far = s.person(2, 'Far', 40, 30);
      const toss = (by: Mobile): void => {
        shatter.throwAt(being(by), being(by).give('shatter potion', 1)!);
        if (by.targetRequest) s.pick(by, carrier);
        s.clock.advance(1100);
      };
      toss(far);
      assert.equal(potions.amount, ej ? 50 : 40, `${era}: ten tiles away`);
      assert.equal(s.clilocs(far).includes(500643), ej, `${era}: too far`);
      const near = s.person(3, 'Near', 32, 30);
      toss(near);
      assert.equal(potions.amount, ej ? 40 : 32, `${era}: two tiles away`);
      assert.equal(
        s.scripts.engine.forbidden('hide', being(near), 'skill') !== undefined,
        ej,
        `${era}: no hiding`,
      );
      s.clock.advance(6000);
      assert.equal(s.scripts.engine.forbidden('hide', being(near), 'skill'), undefined);
      // Another thrower within the minute.
      const third = s.person(4, 'Third', 31, 31);
      const had = potions.amount;
      toss(third);
      assert.equal(potions.amount, ej ? had : had - Math.trunc(had * 0.2), `${era}: immune`);
    }
  });
});
