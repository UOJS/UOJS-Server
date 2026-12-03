import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { creature, type Being } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { bodyOfRace } from '../src/world/race.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { BOOK_OF_NINJITSU } from '../src/world/spellbook.ts';
import { unitWeight } from '../src/world/weight.ts';
import { HouseSystem } from '../src/world/houses.ts';
import { MultiData } from '../src/world/multis.ts';
import { scene, withLuck } from './support/scene.ts';
import { buildMultiFiles, testTerrain } from './support/terrain.ts';

/**
 * High Seas' rules of its publishes beyond its foundations (hs-foundations):
 * Publish 69's Death Strike, Detecting Hidden, potion weights; Publish 71's
 * weapon move reworks (with Samurai Empire's own forms kept before),
 * Healing, poison resistance, Consecrate Weapon and Divine Fury; Publish
 * 75's cure table; Publish 80's locked containers; Publish 81's move costs
 * and changes and the gargoyles' cap; Publish 86's Dismount and insurance.
 * Each against the era before it.
 */

const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const SWORDS = skill('Swordsmanship'),
  FENCING = skill('Fencing'),
  MACING = skill('Mace Fighting'),
  ARCHERY = skill('Archery'),
  WRESTLING = skill('Wrestling'),
  TACTICS = skill('Tactics'),
  NINJITSU = skill('Ninjitsu'),
  BUSHIDO = skill('Bushido'),
  HEALING = skill('Healing'),
  ANATOMY = skill('Anatomy'),
  POISONING = skill('Poisoning'),
  DETECT = skill('Detecting Hidden'),
  CHIVALRY = skill('Chivalry');
/** The catalogue's weapons whose moves are wanted, the same in both eras. */
const TEKAGI = 0x27ab, // Dual Wield
  NUNCHAKU = 0x27ae, // Block
  MACHETE = 0x2d35, // Defense Mastery
  SCEPTER = 0x26bc, // Crushing Blow and Mortal Strike, 3.5 seconds
  LONGBOW = 0x2d1e, // Force Arrow
  SHORTBOW = 0x2d2b, // Psychic Attack
  ORNATE_AXE = 0x2d28, // Disarm
  HEAVY_CROSSBOW = 0x13fd, // Dismount
  SAI = 0x27af, // Armor Pierce, its second
  KATANA = 0x13ff,
  BANDAGE = 0x0e21;
/** The client's numbers for the moves: their places in the list, from one. */
const MOVE = {
  ArmorIgnore: 1,
  CrushingBlow: 4,
  Disarm: 5,
  Dismount: 6,
  MortalStrike: 9,
  Block: 16,
  DefenseMastery: 17,
  DualWield: 21,
  ArmorPierce: 23,
  ForceArrow: 25,
  PsychicAttack: 27,
} as const;
const DEATH_STRIKE = 502;

interface Specials {
  choose(who: Being, index: number): void;
  chosen(who: Being): string | undefined;
  accuracy(who: Being): number;
  beforeSwing(attacker: Being, target: Being): void;
  forBlow(attacker: Being, target?: Being): { scalar: number; ignoreArmour: boolean } | undefined;
  landed(attacker: Being, target: Being, weapon: Being['weapon'], dealt: number): boolean;
  defendMalus(defender: Being, attacker: Being): number;
  blocking(who: Being, kind: 'melee' | 'spell'): number;
  secondBlow(attacker: Being): boolean;
  wounded(who: Being): boolean;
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
  const specials = s.world.services.get('weapon-abilities') as unknown as Specials;
  /** A master of every fighting skill and Tactics, with mana to spare and one of the catalogue's weapons in hand. */
  const fighter = (
    serial: number,
    x: number,
    graphic: number,
    skills: Record<number, number> = {},
  ): Mobile => {
    const m = s.person(serial, `F${serial}`, x, 30, {
      [TACTICS]: 100,
      [SWORDS]: 100,
      [FENCING]: 100,
      [MACING]: 100,
      [ARCHERY]: 100,
      [WRESTLING]: 100,
      ...skills,
    });
    m.mana = m.manaMax = 100;
    const held = being(m).give(graphic, 1)!;
    s.world.items.move(s.world.items.get(held.serial)!, {
      kind: 'equipped',
      parent: m.serial,
      layer: 2,
    });
    return m;
  };
  /** A blow with the chosen move that lands. */
  const land = (a: Mobile, b: Mobile, luck = 0.99): boolean =>
    withLuck(luck, () => {
      specials.beforeSwing(being(a), being(b));
      return specials.landed(being(a), being(b), being(a).weapon, 5);
    });
  /** Chooses a move and lands it: the mana it cost. */
  const spend = (a: Mobile, b: Mobile, move: number): number => {
    a.mana = 100;
    specials.choose(being(a), move);
    land(a, b);
    return 100 - a.mana;
  };
  return { s, being, specials, fighter, land, spend };
}

describe("High Seas: Publish 81's and 86's move costs, and the moves' own changes", () => {
  test('Block costs ten more before High Seas, and Dismount five less', async () => {
    const cost: Record<string, { block: number; dismount: number }> = {};
    for (const era of ['sa', 'hs'] as const) {
      const { s, specials, being, fighter, spend } = await world(era);
      const monk = fighter(1, 30, NUNCHAKU);
      const foe = s.person(2, 'Foe', 31, 30);
      const block = spend(monk, foe, MOVE.Block);
      const archer = fighter(3, 30, HEAVY_CROSSBOW);
      let dismount = 0;
      for (let mana = 0; mana <= 40 && !specials.chosen(being(archer)); mana++) {
        archer.mana = mana;
        specials.choose(being(archer), MOVE.Dismount);
        dismount = mana;
      }
      cost[era] = { block, dismount };
    }
    assert.equal(cost['sa']!.block - cost['hs']!.block, 10, JSON.stringify(cost));
    assert.equal(cost['hs']!.dismount - cost['sa']!.dismount, 5, JSON.stringify(cost));
  });

  test("Block: Samurai Empire's six seconds of Defense Chance alone before High Seas; Publish 71's three with the blows weaker", async () => {
    for (const era of ['sa', 'hs'] as const) {
      const { s, being, specials, fighter } = await world(era);
      const monk = fighter(1, 30, NUNCHAKU, { [BUSHIDO]: 120 });
      const foe = s.person(2, 'Foe', 31, 30);
      specials.choose(being(monk), MOVE.Block);
      assert.equal(specials.accuracy(being(monk)), era === 'hs' ? -15 : 0, `${era}: its blow`);
      specials.beforeSwing(being(monk), being(foe));
      specials.landed(being(monk), being(foe), being(monk).weapon, 5);
      const laid = being(monk).data['laid block'] as Record<string, number>;
      assert.equal(laid['defendChance'], 60);
      assert.equal(laid['damageIncrease'], era === 'hs' ? -30 : undefined, era);
      assert.equal(specials.blocking(being(monk), 'melee') > 0, era === 'hs', era);
      s.clock.advance(4000);
      assert.equal(
        being(monk).data['laid block'] !== undefined,
        era === 'sa',
        `${era}: after four seconds`,
      );
      s.clock.advance(3000);
      assert.equal(being(monk).data['laid block'], undefined, era);
    }
  });

  test("Dual Wield: faster blows by Ninjitsu before High Seas, a second blow's chance from it", async () => {
    for (const era of ['sa', 'hs'] as const) {
      const { s, being, specials, fighter, land } = await world(era);
      const ninja = fighter(1, 30, TEKAGI, { [NINJITSU]: 100 });
      const foe = s.person(2, 'Foe', 31, 30);
      specials.choose(being(ninja), MOVE.DualWield);
      land(ninja, foe);
      const laid = being(ninja).data['laid dual wield'] as Record<string, number> | undefined;
      assert.equal(laid?.['swingSpeed'], era === 'sa' ? 41 : undefined, era);
      assert.equal(
        withLuck(0.01, () => specials.secondBlow(being(ninja))),
        era === 'hs',
        era,
      );
    }
  });

  test('Defense Mastery from Publish 71: five seconds, physical past the cap, and the harm lost 60 to 10 by skill', async () => {
    for (const era of ['sa', 'hs'] as const) {
      const { s, being, specials, fighter, land } = await world(era);
      const monk = fighter(1, 30, MACHETE, { [BUSHIDO]: 120 });
      const foe = s.person(2, 'Foe', 31, 30);
      specials.choose(being(monk), MOVE.DefenseMastery);
      land(monk, foe);
      const laid = being(monk).data['laid defense mastery'] as Record<string, number>;
      assert.equal(laid['damageIncrease'], era === 'hs' ? -10 : -50, era);
      assert.equal(laid['physicalResistCap'], era === 'hs' ? 30 : undefined, era);
      s.clock.advance(4000);
      assert.equal(being(monk).data['laid defense mastery'] !== undefined, era === 'hs', era);
    }
  });

  test('Psychic Attack doubles once and Force Arrow stacks from Publish 71; Force Arrow a fifth harder', async () => {
    for (const era of ['sa', 'hs'] as const) {
      const { s, being, specials, fighter, land } = await world(era);
      const archer = fighter(1, 30, SHORTBOW);
      const foe = s.person(2, 'Foe', 31, 30);
      for (let i = 0; i < 2; i++) {
        archer.mana = 100;
        specials.choose(being(archer), MOVE.PsychicAttack);
        land(archer, foe);
      }
      const laid = being(foe).data['laid psychic attack'] as Record<string, number>;
      assert.equal(laid['spellDamage'], era === 'hs' ? -30 : -15, era);
      const ranger = fighter(3, 30, LONGBOW);
      specials.choose(being(ranger), MOVE.ForceArrow);
      assert.equal(
        specials.forBlow(being(ranger), being(foe))?.scalar,
        era === 'hs' ? 1.2 : 1,
        era,
      );
      land(ranger, foe);
      ranger.mana = 100;
      specials.choose(being(ranger), MOVE.ForceArrow);
      land(ranger, foe);
      assert.equal(specials.defendMalus(being(foe), being(ranger)), era === 'hs' ? 15 : 10, era);
    }
  });

  test('Publish 81: Armor Pierce amplifies typed damage for three seconds and exempts Armor Ignore', async () => {
    for (const era of ['sa', 'hs'] as const) {
      const { s, being, specials, fighter, land } = await world(era);
      const ninja = fighter(1, 30, SAI, { [NINJITSU]: 100 });
      const foe = s.person(2, 'Foe', 31, 30);
      specials.choose(being(ninja), MOVE.ArmorPierce);
      assert.equal(specials.forBlow(being(ninja), being(foe))?.scalar, era === 'hs' ? 1 : 1.5, era);
      land(ninja, foe);
      const combat = s.world.services.get('combat') as unknown as {
        harm(target: Being, amount: number, kinds: { poison: number }): void;
        swingAt(from: Being, target: Being, share: number): void;
      };
      const loss = (hit: () => void): number => {
        foe.hits = foe.hitsMax;
        hit();
        return foe.hitsMax - foe.hits;
      };
      const poison = () => combat.harm(being(foe), 20, { poison: 100 });
      const sword = fighter(7, 30, KATANA);
      const ignore = (): number => {
        sword.mana = 100;
        specials.choose(being(sword), MOVE.ArmorIgnore);
        assert.equal(specials.forBlow(being(sword), being(foe))?.ignoreArmour, true);
        return loss(() => withLuck(0, () => combat.swingAt(being(sword), being(foe), 1)));
      };
      assert.equal(loss(poison), era === 'hs' ? 22 : 20, `${era}: pierced`);
      const ignored = ignore();
      assert.ok(ignored > 0);
      s.clock.advance(3500);
      assert.equal(loss(poison), 20);
      assert.equal(ignore(), ignored, `${era}: Armor Ignore is exempt`);
    }
  });

  test('Publish 81: a slow Crushing Blow takes stamina; Mortal Strike always anew; one disarmed spared ten seconds', async () => {
    for (const era of ['sa', 'hs'] as const) {
      const { s, being, specials, fighter, land } = await world(era);
      const foe = s.person(2, 'Foe', 31, 30);
      const smasher = fighter(3, 30, SCEPTER);
      foe.stam = foe.stamMax = 100;
      specials.choose(being(smasher), MOVE.CrushingBlow);
      land(smasher, foe);
      assert.equal(foe.stam, era === 'hs' ? 90 : 100, `${era}: crushed`);

      // Mortal Strike: from High Seas a second takes the place of the first, and holds on.
      smasher.mana = 100;
      specials.choose(being(smasher), MOVE.MortalStrike);
      land(smasher, foe);
      s.clock.advance(4000);
      smasher.mana = 100;
      specials.choose(being(smasher), MOVE.MortalStrike);
      land(smasher, foe);
      s.clock.advance(3000);
      assert.equal(specials.wounded(being(foe)), era === 'hs', `${era}: wounded anew`);

      const thief = fighter(5, 30, ORNATE_AXE);
      const armed = fighter(6, 31, SAI);
      for (let i = 0; i < 2; i++) {
        thief.mana = 100;
        specials.choose(being(thief), MOVE.Disarm);
        land(thief, armed);
        if (i === 0) {
          assert.equal(being(armed).weapon.thing, undefined, `${era}: disarmed`);
          const sai = s.world.items
            .childrenOf(s.world.items.equippedOn(armed.serial, 21)!.serial)
            .find((one) => one.itemId === SAI) as ItemRecord;
          s.clock.advance(6000);
          s.world.items.move(sai, { kind: 'equipped', parent: armed.serial, layer: 2 });
        }
      }
      assert.equal(
        being(armed).weapon.thing !== undefined,
        era === 'hs',
        `${era}: spared another disarm`,
      );
    }
  });
});

describe("High Seas: its publishes' other rules", () => {
  test('Publish 69: a full potion weighs two stones, an empty bottle less', async () => {
    for (const era of ['sa', 'hs'] as const) {
      const { s } = await world(era);
      assert.equal(unitWeight(s.world, 0x0f0c) === 2, era === 'hs', era);
      assert.notEqual(unitWeight(s.world, 0x0f0e), 2, `${era}: the empty bottle`);
    }
  });

  test("Publish 75's cure table: a cure potion cures greater poison 45% of the time, where it was 75%", async () => {
    for (const era of ['sa', 'hs'] as const) {
      const { s, being } = await world(era);
      const sick = s.person(1, 'Sick', 30, 30);
      // A human's twenty Poisoning (Jack of All Trades) is a 4% chance to shrug the poison off from High Seas: the dice say no.
      assert.equal(
        withLuck(0.99, () => being(sick).poison(2)),
        true,
        `${era}: poisoned`,
      );
      const potion = being(sick).give('cure potion', 1)!;
      withLuck(0.6, () => s.scripts.use(sick, s.world.items.get(potion.serial)!));
      assert.equal(being(sick).poisonLevel === undefined, era === 'sa', era);
    }
  });

  test('Publish 69: a Death Strike lands in three seconds, not five', async () => {
    for (const era of ['sa', 'hs'] as const) {
      const { s, being } = await world(era);
      const moves = s.world.services.get('moves') as unknown as { marked(who: Being): boolean };
      const combat = s.world.services.get('combat') as unknown as {
        attack(a: Being, t: Being): boolean;
        stop(who: Being): void;
      };
      const ninja = s.person(1, 'N', 30, 30, {
        [NINJITSU]: 100,
        [SWORDS]: 100,
        [TACTICS]: 100,
      });
      ninja.mana = ninja.manaMax = 100;
      ninja.dex = 100;
      s.give(ninja, BOOK_OF_NINJITSU);
      s.world.items.create(KATANA, { kind: 'equipped', parent: ninja.serial, layer: 1 });
      const foe = s.person(2, 'F', 31, 30);
      foe.hits = foe.hitsMax = 500;
      // Readying it is a roll of Ninjitsu (85 to 122.5): the dice say it comes off.
      withLuck(0, () => s.cast(ninja, DEATH_STRIKE));
      withLuck(0, () => {
        s.clock.advance(5000);
        combat.attack(being(ninja), being(foe));
        s.clock.advance(60);
        combat.stop(being(ninja));
        combat.stop(being(foe));
      });
      assert.equal(moves.marked(being(foe)), true, era);
      s.clock.advance(3200);
      assert.equal(moves.marked(being(foe)), era === 'sa', `${era}: landed by three seconds`);
      s.clock.advance(2500);
      assert.equal(moves.marked(being(foe)), false);
    }
  });

  test("Publish 69: on Trammel's rules, Detecting Hidden finds a hidden player only if fair game", async () => {
    for (const era of ['sa', 'hs'] as const) {
      const { s, being } = await world(era);
      // A second map, of Trammel's rules.
      s.world.maps.set(1, {
        id: 1,
        name: 'Trammel',
        fileIndex: 1,
        width: 7168,
        height: 4096,
        trammelRules: true,
        tiles: undefined,
      } as never);
      const seeker = s.person(1, 'Seeker', 30, 30, { [DETECT]: 100 });
      const hider = s.person(2, 'Hider', 31, 30);
      s.world.relocate(seeker, { map: 1, x: 30, y: 30, z: 0 });
      s.world.relocate(hider, { map: 1, x: 31, y: 30, z: 0 });
      being(hider).hide();
      withLuck(0, () => {
        s.skills.use(seeker, DETECT);
        s.pick(seeker, { x: 31, y: 30 });
      });
      assert.equal(being(hider).hidden, era === 'hs', `${era}: an innocent stays hidden`);
      // A criminal is fair game.
      being(hider).setCriminal(true);
      s.clock.advance(11_000);
      withLuck(0, () => {
        s.skills.use(seeker, DETECT);
        s.pick(seeker, { x: 31, y: 30 });
      });
      assert.equal(being(hider).hidden, false, `${era}: a criminal is found`);
    }
  });

  test('Publish 71: a healer of 80 and 80 cures their own poison halfway; the work on oneself takes eight seconds at most', async () => {
    for (const era of ['sa', 'hs'] as const) {
      const { s, being } = await world(era);
      const healer = s.person(1, 'H', 30, 30, { [HEALING]: 100, [ANATOMY]: 100 });
      healer.dex = 10;
      healer.hits = 20;
      // (Pinned: from High Seas the healer's own twenty Poisoning might shrug it off.)
      assert.equal(
        withLuck(0.99, () => being(healer).poison(0)),
        true,
      );
      const bandages = s.give(healer, BANDAGE, 5);
      s.scripts.use(healer, bandages);
      s.pick(healer, healer);
      s.clock.advance(5000);
      assert.equal(being(healer).poisonLevel === undefined, era === 'hs', `${era}: cured halfway`);
      s.clock.advance(3100);
      const done = s.clilocs(healer).some((one) => one === 500969 || one === 500968);
      assert.equal(done, era === 'hs', `${era}: done in eight seconds`);
    }
  });

  test('Publishes 71 and 75: Poisoning is a resistance, a fifth of it', async () => {
    for (const era of ['sa', 'hs'] as const) {
      const { s, being } = await world(era);
      const poisoner = s.person(1, 'P', 30, 30, { [POISONING]: 100 });
      const took = withLuck(0.1, () => being(poisoner).poison(1));
      assert.equal(took, era === 'sa', era);
    }
  });

  test("Publish 81: a gargoyle's Hit Chance Increase is held at 45, as anyone's, not 50", async () => {
    for (const era of ['sa', 'hs'] as const) {
      const { s, being } = await world(era);
      const rules = s.world.services.get('combat-rules') as unknown as {
        hitChance(a: Being, t: Being, w: Being['weapon']): number;
      };
      const human = s.person(1, 'A', 30, 30, { [WRESTLING]: 80 });
      const gargoyle = s.person(2, 'G', 30, 31, { [WRESTLING]: 80 });
      gargoyle.record.race = gargoyle.race = 'gargoyle';
      gargoyle.record.body = gargoyle.body = bodyOfRace('gargoyle', false);
      const t = s.person(3, 'T', 31, 30, { [WRESTLING]: 80 });
      for (const one of [human, gargoyle]) being(one).data['laid test'] = { hitChance: 60 };
      const chance = (who: Mobile): number =>
        rules.hitChance(being(who), being(t), being(who).weapon);
      assert.equal(chance(gargoyle) > chance(human), era === 'sa', era);
    }
  });

  test('Publish 86: insurance costs by what a thing holds; Publish 80: nothing in a locked container', async () => {
    for (const era of ['sa', 'hs'] as const) {
      const { s, being } = await world(era);
      const who = s.person(1, 'Who', 30, 30);
      const bank = being(who).bankBox;
      bank.add('gold', 5000);
      const sword = being(who).give(KATANA, 1)!;
      sword.set('properties', { hitChance: 15 });
      const insurance = s.world.services.get('insurance') as unknown as {
        selfMenu(who: Being): { cliloc: number; run(): void }[];
      };
      // Toggle Item Insurance (from Stygian Abyss, Open Item Insurance Menu leads the menu).
      insurance
        .selfMenu(being(who))
        .find((entry) => entry.cliloc === 3006201)!
        .run();
      s.pick(who, s.world.items.get(sword.serial)!);
      const paid = 5000 - bank.gold;
      if (era === 'sa') assert.equal(paid, 600, era);
      else assert.ok(paid >= 10 && paid < 600, `hs: paid ${paid}`);
    }
  });

  test('Publish 71: Consecrate Weapon by a chance of Chivalry; Divine Fury gives back stamina by its seconds', async () => {
    for (const era of ['sa', 'hs'] as const) {
      const { s, being } = await world(era);
      const chivalry = s.world.services.get('chivalry') as unknown as {
        blowKinds(a: Being, t: Being): unknown;
        consecrate(caster: Being): string | undefined;
        divineFury(caster: Being): void;
      };
      const paladin = s.person(1, 'P', 30, 30, { [CHIVALRY]: 50, [SWORDS]: 100 });
      s.world.items.create(KATANA, { kind: 'equipped', parent: paladin.serial, layer: 1 });
      const foe = s.person(2, 'F', 31, 30);
      assert.equal(chivalry.consecrate(being(paladin)), undefined);
      const kinds = withLuck(0.7, () => chivalry.blowKinds(being(paladin), being(foe)));
      assert.equal(kinds === undefined, era === 'hs', `${era}: half the time at fifty`);
      paladin.stamMax = 200;
      paladin.stam = 0;
      chivalry.divineFury(being(paladin));
      assert.equal(paladin.stam === 200, era === 'sa', `${era}: all of it before`);
    }
  });
});

describe("High Seas: Publish 69's house lists", () => {
  test('a ban list holds 250 from High Seas, 140 before', async () => {
    for (const [era, most] of [
      ['sa', 140],
      ['hs', 250],
    ] as const) {
      const s = scene();
      const terrain = testTerrain();
      s.world.tileData = terrain.data;
      s.world.map(0).tiles = terrain.tiles;
      const { index, data } = buildMultiFiles();
      s.world.multis = MultiData.parse(index, data);
      s.world.setEra(era, { by: 'a test', backup: null });
      s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
      await s.scripts.load(null);
      const pat = s.person(1, 'Pat', 40, 46);
      const deed = s.scripts.being(pat).give('stone-and-plaster house deed', 1)!;
      s.scripts.use(pat, s.world.items.get(deed.serial)!);
      s.pick(pat, { x: 40, y: 44 });
      const house = [...s.world.houses.values()][0]!;
      assert.ok(house, `${era}: the house stands`);
      const houses = s.world.services.get('houses') as unknown as {
        banish(house: number, serial: number): number | undefined;
      };
      for (let i = 0; i < most; i++)
        assert.equal(houses.banish(house.serial, 1000 + i), undefined, `${era}: ban ${i}`);
      assert.equal(houses.banish(house.serial, 5000), 501355, `${era}: the list is full`);
    }
  });
});
