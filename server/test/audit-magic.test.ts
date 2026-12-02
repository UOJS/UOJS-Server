import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Creature, Thing } from '../src/scripting/index.ts';
import type { MapDefinition } from '../src/world/definitions.ts';
import type { EraKey } from '../src/world/eras.ts';
import { HouseSystem } from '../src/world/houses.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { MultiData } from '../src/world/multis.ts';
import { RUNE } from '../src/world/spellbook.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { scene, withLuck } from './support/scene.ts';
import { SIZE, buildMultiFiles } from './support/terrain.ts';

/**
 * Rules of magic that hold across its schools: who a travelling spell will
 * not carry out of a fight, whom a spell that strikes all about passes over,
 * what a field does under Trammel's rules, a ghost asked before it is
 * raised, a book of runes aimed at, and a few spells' own numbers by era.
 */

const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const MAGERY = skill('Magery');
const SPELL = {
  magicArrow: 5,
  magicTrap: 13,
  curse: 27,
  archCure: 25,
  archProtection: 26,
  fireField: 28,
  recall: 32,
  earthquake: 57,
  resurrection: 59,
};
const CHEST = 0x0e42,
  BACKPACK = 0x0e75,
  SULFUROUS_ASH = 0x0f8c,
  RUNEBOOK = 0x22c5,
  RESURRECT_WINDOW = 0x1003;
const TRAMMEL: readonly MapDefinition[] = [
  { id: 0, name: 'Test', fileIndex: 0, width: SIZE, height: SIZE, trammelRules: true },
];

async function world(era?: EraKey, maps?: readonly MapDefinition[]) {
  const s = maps ? scene(maps) : scene();
  if (era) s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const being = (mobile: Mobile): Being => s.scripts.being(mobile);
  const service = <T>(name: string): T => s.world.services.get(name) as unknown as T;
  const mage = (serial: number, x: number, y = 30): Mobile =>
    s.person(serial, `Mage${serial}`, x, y, { [MAGERY]: 100 });
  /** A creature of the test's own kind, standing somewhere. */
  const beast = (x: number, y: number): Creature => {
    const made = s.scripts.engine.makeCreature('nightmare', { map: 0, x, y, z: 0 }, 0);
    assert.ok(made, 'no creature was made');
    return made;
  };
  /** A rune in someone's pack, marked for a spot. */
  const runeFor = (who: Mobile, x: number, y: number): ItemRecord => {
    const rune = s.give(who, RUNE);
    s.world.items.setData(rune, { mark: { map: 0, x, y, z: 0 }, name: 'the Field' });
    return rune;
  };
  /** Says that some people are of one party. */
  const party = (...members: Mobile[]): void => {
    const serials = members.map((one) => one.serial);
    s.world.services.set('parties', {
      membersOf: (who: Being) => (serials.includes(who.serial) ? members.map(being) : [who]),
      together: (who: Being, other: number) =>
        serials.includes(who.serial) && serials.includes(other),
      leaderOf: () => undefined,
      mayLoot: () => false,
    });
  };
  return { s, being, service, mage, beast, runeFor, party };
}

describe('magic: the heat of battle', () => {
  test('a fight with a creature keeps no one from recalling; a fight with a player does', async () => {
    const { s, being, mage, beast, runeFor } = await world();
    const caster = mage(1, 30);
    const rune = runeFor(caster, 20, 20);
    s.scripts.engine.harmed(being(caster), beast(33, 30));
    withLuck(0, () => s.cast(caster, SPELL.recall, rune));
    assert.deepEqual([caster.x, caster.y], [20, 20], 'carried off, the creature notwithstanding');

    const foe = mage(2, 22, 20);
    s.scripts.engine.harmed(being(foe), being(caster));
    const back = runeFor(caster, 30, 30);
    assert.deepEqual(s.cast(caster, SPELL.recall, back), [
      'Wouldst thou flee during the heat of battle??',
    ]);
  });

  test('from Age of Shadows on only one who struck at a player is kept', async () => {
    const { s, being, mage, runeFor } = await world('aos');
    const [victim, attacker] = [mage(1, 30), mage(2, 32)];
    s.scripts.engine.harmed(being(attacker), being(victim));
    withLuck(0, () => s.cast(victim, SPELL.recall, runeFor(victim, 20, 20)));
    assert.deepEqual([victim.x, victim.y], [20, 20], 'the one struck at may go');
    // The crime of it aside, it is the fight that keeps the one who struck.
    being(attacker).setCriminal(false);
    assert.deepEqual(s.cast(attacker, SPELL.recall, runeFor(attacker, 20, 22)), [
      'Wouldst thou flee during the heat of battle??',
    ]);
  });
});

describe('magic: what strikes all about', () => {
  test("Earthquake passes over the caster's pet and party and an innocent, and shakes a criminal", async () => {
    const { s, being, mage, beast, party } = await world();
    const caster = mage(1, 30);
    const friend = mage(2, 32);
    const stranger = mage(3, 30, 32);
    const innocent = mage(4, 32, 32);
    being(stranger).setCriminal(true);
    const pet = beast(31, 31);
    pet.setMaster(being(caster));
    party(caster, friend);
    const before = pet.hits;
    withLuck(0, () => s.cast(caster, SPELL.earthquake, undefined));
    s.clock.advance(600);
    assert.equal(friend.hits, friend.hitsMax, 'one of the party');
    assert.equal(pet.hits, before, 'the pet');
    assert.equal(innocent.hits, innocent.hitsMax, 'an innocent');
    assert.ok(stranger.hits < stranger.hitsMax, 'a criminal');
  });

  test("a field burns a criminal where Felucca's rules hold, and nobody its maker may not harm under Trammel's", async () => {
    for (const maps of [undefined, TRAMMEL]) {
      const { s, being, mage } = await world(undefined, maps);
      const caster = mage(1, 50, 50);
      const stranger = mage(2, 40, 40);
      being(stranger).setCriminal(true);
      s.cast(caster, SPELL.fireField, { x: 40, y: 40 });
      s.clock.advance(3000);
      assert.equal(
        stranger.hits < stranger.hitsMax,
        maps === undefined,
        maps ? 'Trammel' : 'Felucca',
      );
    }
  });

  test('a Blood Oath is broken by the death of the one it binds, and its caster may swear another', async () => {
    const { s, being, service, mage } = await world('aos');
    const [caster, bound, other] = [mage(1, 30), mage(2, 32), mage(3, 34)];
    const necromancy = service<{
      bloodOath(caster: Being, target: Being): string | undefined;
    }>('necromancy');
    assert.equal(necromancy.bloodOath(being(caster), being(bound)), undefined);
    assert.equal(
      necromancy.bloodOath(being(caster), being(other)),
      'You are already bonded in a Blood Oath.',
    );
    s.combat.kill(bound);
    assert.ok(s.clilocs(caster).includes(1061620), 'Your Blood Oath has been broken.');
    assert.equal(necromancy.bloodOath(being(caster), being(other)), undefined);
  });
});

describe('magic: spells', () => {
  test('reagents kept in a bag within the pack are found and used', async () => {
    const { s, mage } = await world();
    const [caster, target] = [mage(1, 30), mage(2, 32)];
    const pack = s.world.items.equippedOn(caster.serial, 21)!;
    for (const item of s.world.items.childrenOf(pack.serial))
      if (item.itemId === SULFUROUS_ASH) s.world.items.delete(item);
    assert.equal(
      withLuck(0, () => s.cast(caster, SPELL.magicArrow, target)).at(-1),
      'More reagents are needed for this spell.',
    );
    const bag = s.world.items.create(BACKPACK, {
      kind: 'container',
      parent: pack.serial,
      x: 9,
      y: 9,
    });
    assert.equal(s.scripts.thing(bag).isContainer, true);
    const ash = s.world.items.create(
      SULFUROUS_ASH,
      { kind: 'container', parent: bag.serial, x: 1, y: 1 },
      3,
    );
    withLuck(0, () => s.cast(caster, SPELL.magicArrow, target));
    s.clock.advance(1000);
    assert.equal(ash.amount, 2, 'one used from the bag');
    assert.ok(target.hits < target.hitsMax, 'and the arrow flew');
  });

  test('Resurrection asks the ghost, who rises only on saying yes', async () => {
    const { s, mage } = await world();
    const [caster, ghost] = [mage(1, 30), mage(2, 31)];
    s.combat.kill(ghost);
    assert.equal(ghost.dead, true);
    // A ghost in war mode is seen by the living.
    ghost.warMode = true;
    withLuck(0, () => assert.deepEqual(s.cast(caster, SPELL.resurrection, ghost), []));
    assert.equal(ghost.dead, true, 'not raised unasked');
    const offer = [...ghost.gumps.entries()].find(([, open]) => open.typeId === RESURRECT_WINDOW);
    assert.ok(offer, 'the ghost is asked');
    s.answer(ghost, offer[0], RESURRECT_WINDOW, 1);
    assert.equal(ghost.dead, false);
  });

  test('Recall cast on a runebook goes by its default rune, and nowhere without one', async () => {
    const { s, mage, runeFor } = await world();
    const caster = mage(1, 30);
    const book = s.give(caster, RUNEBOOK);
    const rune = runeFor(caster, 20, 20);
    s.world.items.move(rune, { kind: 'container', parent: book.serial, x: 0, y: 0 });
    assert.equal(s.cast(caster, SPELL.recall, book).at(-1), 'Target is not marked.');
    (s.scripts.thing(book) as Thing).set('default', rune.serial);
    withLuck(0, () => s.cast(caster, SPELL.recall, book));
    assert.deepEqual([caster.x, caster.y], [20, 20]);
  });

  test('a rune that leads into a house takes one to before its door from Age of Shadows on, and nowhere before', async () => {
    for (const era of [undefined, 'aos'] as const) {
      const s = scene();
      const { index, data } = buildMultiFiles();
      s.world.multis = MultiData.parse(index, data);
      if (era) s.world.setEra(era, { by: 'a test', backup: null });
      s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
      await s.scripts.load(null);
      const keeper = s.person(1, 'Keeper', 40, 46);
      const deed = s.scripts.being(keeper).give('stone-and-plaster house deed', 1);
      assert.ok(deed, 'no deed');
      s.scripts.use(keeper, s.world.items.get(deed.serial)!);
      s.pick(keeper, { x: 40, y: 44 });
      const house = [...s.world.houses.values()][0];
      assert.ok(house, `${era ?? 'pre-AOS'}: no house was placed`);
      const door = (
        s.world.services.get('houses') as unknown as {
          banSpotOf(house: number): { x: number; y: number };
        }
      ).banSpotOf(house.serial);
      const caster = s.person(2, 'Mage', 20, 20, { [MAGERY]: 100 });
      const rune = s.give(caster, RUNE);
      s.world.items.setData(rune, { mark: { map: 0, x: 40, y: 41, z: 0 }, name: 'a house' });
      const said = withLuck(0, () => s.cast(caster, SPELL.recall, rune));
      if (era) assert.deepEqual([caster.x, caster.y], [door.x, door.y], 'before the door');
      else {
        assert.equal(said.at(-1), 'That location is blocked.');
        assert.deepEqual([caster.x, caster.y], [20, 20]);
      }
    }
  });

  test('Curse, from Age of Shadows on, lowers what a player resists at the most of the four elements while it lasts', async () => {
    for (const era of [undefined, 'aos'] as const) {
      const { s, being, mage } = await world(era);
      const [caster, target] = [mage(1, 30), mage(2, 32)];
      withLuck(0, () => s.cast(caster, SPELL.curse, target));
      assert.ok(being(target).statMod('str', 'curse') !== 0, 'cursed');
      assert.deepEqual(
        being(target).data['laid curse'],
        era
          ? { fireResistCap: -10, coldResistCap: -10, poisonResistCap: -10, energyResistCap: -10 }
          : undefined,
        era ?? 'pre-AOS',
      );
      // Gone with the curse.
      s.clock.advance(200_000);
      assert.equal(being(target).statMod('str', 'curse'), 0);
      assert.equal(being(target).data['laid curse'], undefined);
    }
  });

  test('a Magic Trap does ten to fifty from Age of Shadows on', async () => {
    const { s, mage } = await world('aos');
    const caster = mage(1, 30);
    const fool = mage(2, 31, 31);
    const chest = s.world.items.create(CHEST, { kind: 'world', map: 0, x: 31, y: 30, z: 0 });
    withLuck(0, () => assert.deepEqual(s.cast(caster, SPELL.magicTrap, chest), []));
    s.scripts.use(fool, chest);
    assert.ok(fool.hitsMax - fool.hits >= 5, `it took ${fool.hitsMax - fool.hits}`);
  });

  test('Arch Cure, from Age of Shadows on, passes over the creature its caster is fighting', async () => {
    const { s, being, mage, beast } = await world('aos');
    const caster = mage(1, 30);
    const foe = beast(31, 30);
    s.scripts.engine.harmed(being(caster), foe);
    foe.poison(1, being(caster));
    being(caster).poison(1);
    assert.equal(foe.poisoned && being(caster).poisoned, true);
    withLuck(0, () => s.cast(caster, SPELL.archCure, { x: 31, y: 30 }));
    assert.equal(being(caster).poisoned, false, 'the caster is cured');
    assert.equal(foe.poisoned, true, 'the foe is not');
  });

  test("Arch Protection, from Age of Shadows on, wards the caster's party about the spot", async () => {
    const { s, being, mage, party } = await world('aos');
    const [caster, friend, stranger] = [mage(1, 30), mage(2, 31), mage(3, 30, 31)];
    party(caster, friend);
    withLuck(0, () => s.cast(caster, SPELL.archProtection, { x: 30, y: 30 }));
    const warded = (who: Mobile): boolean => being(who).resistMod('protection') !== undefined;
    assert.deepEqual([warded(caster), warded(friend), warded(stranger)], [true, true, false]);
  });

  test('an Attune Weapon cut short by leaving the game leaves its two minutes, not a wait without end', async () => {
    const { s, being, service, mage } = await world('ml');
    const caster = mage(1, 30);
    const art = service<{
      attuneWeapon(caster: Being, focus: number): void;
      attuneProblem(caster: Being): string | undefined;
    }>('spellweaving');
    art.attuneWeapon(being(caster), 0);
    assert.equal(art.attuneProblem(being(caster)), 'This spell is already in effect.');
    s.world.events.emit('player.leave', { serial: caster.serial, name: caster.name });
    assert.equal(
      art.attuneProblem(being(caster)),
      'You must wait before casting that spell again.',
    );
    s.clock.advance(121_000);
    assert.equal(art.attuneProblem(being(caster)), undefined);
  });
});
