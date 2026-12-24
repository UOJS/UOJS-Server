import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Thing } from '../src/scripting/index.ts';
import { answerGump } from '../src/world/interaction.ts';
import { lift } from '../src/world/inventory.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { scrollOf } from '../src/world/spellbook.ts';
import { scene, withLuck } from './support/scene.ts';

const MAGERY = SKILL_NAMES.indexOf('Magery');
const CHEST = 0x0e42,
  BAG = 0x0e76,
  GOLD = 0x0eed,
  CONTAINER_OPEN = 0x24;
const SPELL = {
  magicTrap: 13,
  removeTrap: 14,
  magicLock: 19,
  telekinesis: 21,
  unlock: 23,
  incognito: 35,
  polymorph: 56,
};

describe('chests: locks and traps', () => {
  const setup = () => {
    const s = scene();
    const mage = s.person(1, 'Mage', 30, 30, { [MAGERY]: 100 });
    const chest = s.world.items.create(CHEST, { kind: 'world', map: 0, x: 31, y: 30, z: 0 });
    const gold = s.world.items.create(
      GOLD,
      { kind: 'container', parent: chest.serial, x: 10, y: 10 },
      50,
    );
    const opened = (mobile: Mobile): number =>
      s.packets(mobile, CONTAINER_OPEN).filter((p) => p.readUInt32BE(1) === chest.serial).length;
    return {
      s,
      mage,
      chest,
      gold,
      opened,
      use: (mobile: Mobile, item: ItemRecord = chest): boolean => s.scripts.use(mobile, item),
    };
  };

  test('a chest locked by magic will not open or give anything up until it is unlocked', () => {
    const { s, mage, chest, gold, opened, use } = setup();
    use(mage);
    assert.equal(opened(mage), 1, 'an ordinary chest opens');

    // Only a chest takes a lock.
    const bag = s.world.items.create(BAG, { kind: 'world', map: 0, x: 30, y: 31, z: 0 });
    assert.deepEqual(s.cast(mage, SPELL.magicLock, bag), ['You cannot lock that.']);
    assert.deepEqual(s.cast(mage, SPELL.unlock, chest), ['That did not need to be unlocked.']);

    assert.deepEqual(s.cast(mage, SPELL.magicLock, chest), ['The chest is locked.']);
    assert.deepEqual(s.cast(mage, SPELL.magicLock, chest), ['That is locked already.']);
    use(mage);
    assert.deepEqual([opened(mage), s.told(mage).at(-1)], [1, 'It appears to be locked.']);
    lift(s.world, mage, gold.serial, 10);
    assert.deepEqual([mage.holding, s.told(mage).at(-1)], [undefined, 'It appears to be locked.']);
    // It is saved with the chest.
    assert.deepEqual(chest.data?.props, { locked: true });

    assert.deepEqual(s.cast(mage, SPELL.unlock, chest), ['The lock gives way.']);
    use(mage);
    assert.equal(opened(mage), 2);
    lift(s.world, mage, gold.serial, 10);
    assert.ok(mage.holding, 'nothing could be taken from the unlocked chest');

    // A lock that takes a key gives way only to Magery that is a match for it: four fifths, less four.
    const locks = s.world.services.get('locks') as unknown as {
      lock(chest: Thing, strength?: number): void;
      isLocked(chest: Thing): boolean;
    };
    const thing = s.scripts.thing(chest);
    locks.lock(thing, 90);
    assert.deepEqual(s.cast(mage, SPELL.unlock, chest), [
      'My spell does not seem to have an effect on that lock.',
    ]);
    assert.equal(locks.isLocked(thing), true);
    locks.lock(thing, 76);
    assert.deepEqual(s.cast(mage, SPELL.unlock, chest), ['The lock gives way.']);
  });

  test('a trapped chest goes off once, in the face of whoever opens it; from a distance it harms nobody', () => {
    const { s, mage, chest, opened, use } = setup();
    const fool = s.person(2, 'Fool', 31, 31);
    assert.deepEqual(s.cast(mage, SPELL.removeTrap, chest), ["That doesn't appear to be trapped."]);
    assert.deepEqual(
      withLuck(0, () => s.cast(mage, SPELL.magicTrap, chest)),
      [],
    );
    assert.deepEqual(s.cast(mage, SPELL.magicTrap, chest), ['That is trapped already.']);

    // Before Age of Shadows a Magic Trap stings for a single point.
    use(fool);
    assert.deepEqual(
      [fool.hits, s.told(fool).at(-1), opened(fool)],
      [fool.hitsMax - 1, 'You set off a trap!', 0],
    );
    // Once sprung it is spent.
    use(fool);
    assert.equal(opened(fool), 1);

    // Removed by magic, it never goes off.
    s.cast(mage, SPELL.magicTrap, chest);
    assert.deepEqual(s.cast(mage, SPELL.removeTrap, chest), []);
    const hits = fool.hits;
    use(fool);
    assert.deepEqual([fool.hits, opened(fool)], [hits, 2]);

    // Telekinesis opens a chest from where the caster stands: a trap goes off at the chest, and the caster is not there.
    s.cast(mage, SPELL.magicTrap, chest);
    s.world.relocate(mage, { x: 37, y: 30, z: 0 });
    s.combat.setHits(mage, mage.hitsMax);
    const before = opened(mage);
    assert.deepEqual(s.cast(mage, SPELL.telekinesis, chest), []);
    assert.deepEqual([mage.hits, opened(mage)], [mage.hitsMax, before]);
    assert.deepEqual(s.cast(mage, SPELL.telekinesis, chest), []);
    assert.equal(opened(mage), before + 1);
    // What someone else carries is out of anyone's reach, by this spell as by any.
    const pack = s.world.items.equippedOn(fool.serial, 21);
    assert.ok(pack);
    assert.deepEqual(s.cast(mage, SPELL.telekinesis, pack), ['That is too far away.']);
  });
});

describe('disguises', () => {
  test('Incognito gives another name and skin for a while, and nothing of it is kept', () => {
    const s = scene();
    const mage = s.person(1, 'Mage', 30, 30, { [MAGERY]: 100 });
    const [name, hue] = [mage.name, mage.hue];
    assert.deepEqual(s.cast(mage, SPELL.incognito), ['You are disguised.']);
    assert.notEqual(mage.name, name);
    assert.notEqual(mage.hue, hue);
    assert.deepEqual(
      [mage.record.name, mage.record.hue],
      [name, hue],
      'what is saved of them is their own',
    );
    s.clock.advance(800);
    s.magic.cast(mage, SPELL.incognito);
    assert.equal(s.told(mage).at(-1), 'You are already disguised.');
    s.magic.cast(mage, SPELL.polymorph);
    assert.equal(s.told(mage).at(-1), 'You cannot polymorph while disguised.');
    // A hundred points of Magery is two minutes and a second.
    s.clock.advance(115_000);
    assert.notEqual(mage.name, name);
    s.clock.advance(8000);
    assert.deepEqual(
      [mage.name, mage.hue, s.told(mage).at(-1)],
      [name, hue, 'Your disguise wears off.'],
    );
  });

  test('Polymorph asks what to become, then casts; death ends it', () => {
    const s = scene();
    const mage = s.person(1, 'Mage', 30, 30, { [MAGERY]: 120 });
    const choose = (button: number): void => {
      const [serial, open] = [...mage.gumps.entries()].at(-1) ?? [];
      assert.ok(serial !== undefined && open, 'no window was shown');
      answerGump(mage, serial, open.typeId, { button, switches: [], text: new Map() });
    };
    const mana = (mage.mana = mage.manaMax);
    s.clock.advance(800);
    s.magic.cast(mage, SPELL.polymorph);
    assert.deepEqual([mage.gumps.size, mage.mana, mage.castTimer], [1, mana, undefined]);
    // Closing the window is the end of it, and nothing is spent.
    choose(0);
    s.clock.advance(4000);
    assert.deepEqual([mage.body, mage.mana], [400, mana]);

    s.magic.cast(mage, SPELL.polymorph);
    choose(2);
    assert.ok(mage.castTimer, 'the spell was not begun once the shape was chosen');
    s.clock.advance(4000);
    assert.deepEqual([mage.body, mage.record.body, mage.mana], [0xd9, 400, mana - 40]);
    s.clock.advance(800);
    s.magic.cast(mage, SPELL.polymorph);
    assert.equal(s.told(mage).at(-1), 'You are already under a similar effect.');
    s.magic.cast(mage, SPELL.incognito);
    assert.equal(s.told(mage).at(-1), 'You cannot disguise yourself while polymorphed.');

    // Two minutes at most.
    s.clock.advance(125_000);
    assert.deepEqual([mage.body, s.told(mage).at(-1)], [400, 'You return to your own shape.']);

    // Dead in another shape, they are a ghost like any other, and rise as themselves.
    mage.mana = mage.manaMax;
    s.magic.cast(mage, SPELL.polymorph);
    choose(1);
    s.clock.advance(4000);
    assert.equal(mage.body, 0xd0);
    s.combat.kill(mage);
    assert.equal(mage.body, 402);
    s.combat.resurrect(mage);
    assert.equal(mage.body, 400);
    s.clock.advance(125_000);
    assert.equal(mage.body, 400);
  });

  test('a shape chosen for a Polymorph that fizzled is not kept for the next', () => {
    const s = scene();
    const mage = s.person(1, 'Mage', 30, 30, { [MAGERY]: 0 });
    const choose = (button: number): void => {
      const [serial, open] = [...mage.gumps.entries()].at(-1) ?? [];
      assert.ok(serial !== undefined && open, 'no window was shown');
      answerGump(mage, serial, open.typeId, { button, switches: [], text: new Map() });
    };
    s.clock.advance(800);
    s.magic.cast(mage, SPELL.polymorph);
    choose(2);
    s.clock.advance(4000);
    assert.equal(mage.body, 400, 'it took no skill');

    mage.skills[MAGERY] = 1200;
    mage.mana = mage.manaMax;
    s.magic.cast(mage, SPELL.polymorph);
    assert.equal(mage.castTimer, undefined, 'begun without asking');
    choose(1);
    s.clock.advance(4000);
    assert.equal(mage.body, 0xd0);
  });

  test('Polymorph read from a scroll uses the scroll, and closing its window keeps it', () => {
    const s = scene();
    const mage = s.person(1, 'Mage', 30, 30, { [MAGERY]: 120 });
    const scroll = s.give(mage, scrollOf(SPELL.polymorph), 2);
    const choose = (button: number): void => {
      const [serial, open] = [...mage.gumps.entries()].at(-1) ?? [];
      assert.ok(serial !== undefined && open, 'no window was shown');
      answerGump(mage, serial, open.typeId, { button, switches: [], text: new Map() });
    };
    s.clock.advance(800);
    s.scripts.use(mage, scroll);
    choose(0);
    s.clock.advance(4000);
    assert.deepEqual([mage.body, scroll.amount], [400, 2]);
    s.scripts.use(mage, scroll);
    choose(2);
    s.clock.advance(4000);
    assert.deepEqual([mage.body, scroll.amount], [0xd9, 1]);
  });
});
