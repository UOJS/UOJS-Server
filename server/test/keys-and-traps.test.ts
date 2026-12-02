import assert from 'node:assert/strict';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import type { Being, Recipe, Thing } from '../src/scripting/index.ts';
import { createLogger } from '../src/log.ts';
import { answerPrompt } from '../src/world/interaction.ts';
import { loadContent, type Content } from '../src/world/content.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { scene, withLuck } from './support/scene.ts';

/**
 * The tinker's keys, pewter mugs, goblets and container traps: what the
 * crafts data left out for want of a plain item, made as the game made them
 * in every era.
 */

const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const [TINKERING, CARPENTRY, LOCKPICKING, REMOVE_TRAP, DETECTING] = [
  skill('Tinkering'),
  skill('Carpentry'),
  skill('Lockpicking'),
  skill('Remove Trap'),
  skill('Detecting Hidden'),
];
const TINKER_TOOLS = 0x1eb8,
  SAW = 0x1034,
  INGOT = 0x1bf2,
  BOARD = 0x1bd7,
  BOLT = 0x1bfb,
  LOCKPICK = 0x14fc;

const REAL: Content = loadContent(
  join(import.meta.dirname, '..', 'content', 'generated'),
  createLogger('silent'),
);

interface Crafting {
  recipes(trade: string): readonly Recipe[];
  make(by: Being, tool: Thing, trade: string, recipe: Recipe): void;
}
interface Locks {
  isLocked(thing: Thing): boolean;
  isTrapped(thing: Thing): boolean;
  keyValueOf(thing: Thing): number | undefined;
  pick(chest: Thing, by: Being, tool: Thing): boolean;
}

async function world(era: EraKey = 'lbr') {
  const s = scene();
  s.world.content = { ...s.world.content, crafts: REAL.crafts } satisfies Content;
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const crafting = s.world.services.get('crafting') as unknown as Crafting;
  const locks = s.world.services.get('locks') as unknown as Locks;
  const being = (mobile: Mobile): Being => s.scripts.being(mobile);
  const thing = (record: ItemRecord): Thing => s.scripts.thing(record);
  const packOf = (mobile: Mobile): Thing => thing(s.world.items.equippedOn(mobile.serial, 21)!);
  const inPack = (mobile: Mobile, kind: string): Thing[] => {
    const found: Thing[] = [];
    const walk = (box: Thing): void => {
      for (const one of box.contents()) {
        if (one.kind === kind) found.push(one);
        walk(one);
      }
    };
    walk(packOf(mobile));
    return found;
  };
  const recipe = (trade: string, label: string): Recipe => {
    const found = crafting.recipes(trade).find((one) => one.label === label);
    assert.ok(found, `no recipe for ${label}`);
    return found;
  };
  /** Starts making a thing and waits out the work, with every roll held at `luck`. */
  const make = (mobile: Mobile, tool: ItemRecord, trade: string, label: string, luck = 0.5): void =>
    withLuck(luck, () => {
      crafting.make(being(mobile), thing(tool), trade, recipe(trade, label));
      s.clock.advance(2600);
    });
  const type = (mobile: Mobile, text: string): void => {
    const asked = mobile.promptRequest;
    assert.ok(asked, `${mobile.name} has not been asked to type anything`);
    answerPrompt(mobile, mobile.serial, asked.id, true, text);
  };
  const tinker = s.person(1, 'Tinker', 30, 30, {
    [TINKERING]: 100,
    [CARPENTRY]: 100,
  });
  s.give(tinker, INGOT, 100);
  s.give(tinker, BOARD, 100);
  return { s, crafting, locks, being, thing, inPack, recipe, make, type, tinker };
}

/** A chest made by the tinker, lockable, with its key: lying beside them. */
function lockableChest(w: Awaited<ReturnType<typeof world>>): { chest: Thing; key: Thing } {
  w.make(w.tinker, w.s.give(w.tinker, SAW), 'Carpentry', 'wooden box', 0.1);
  // The newest chest key there is: the one in the box just made.
  const key = w
    .inPack(w.tinker, 'key')
    .filter((one) => one.container?.graphic === 0x09aa && one.data['keyValue'] !== undefined)
    .at(-1);
  const chest = key?.container;
  assert.ok(key && chest, 'the box was made lockable, with its key inside');
  assert.ok(key.putIn(w.thing(w.s.world.items.equippedOn(w.tinker.serial, 21)!)));
  assert.ok(chest.place({ map: 0, x: 31, y: 30, z: 0 }));
  return { chest, key };
}

describe('the tinker’s keys', () => {
  test('a blank iron key is made of three ingots; a chest made by one with Tinkering enough is lockable, with a copper key of its own inside', async () => {
    const w = await world();
    w.make(w.tinker, w.s.give(w.tinker, TINKER_TOOLS), 'Tinkering', 'key');
    const [blank] = w.inPack(w.tinker, 'key');
    assert.deepEqual([blank?.graphic, blank?.data['keyValue']], [0x1010, undefined]);
    const { chest, key } = lockableChest(w);
    assert.ok(w.s.clilocs(w.tinker).includes(500636));
    assert.equal(key.graphic, 0x100e);
    assert.equal(key.data['keyValue'], w.locks.keyValueOf(chest));
    // One whose Tinkering fails to: no key, no lock.
    const clumsy = w.s.person(2, 'Clumsy', 30, 31, { [CARPENTRY]: 100 });
    w.s.give(clumsy, BOARD, 20);
    w.make(clumsy, w.s.give(clumsy, SAW), 'Carpentry', 'wooden box', 0.99);
    assert.ok(w.s.clilocs(clumsy).includes(500637));
    assert.equal(w.inPack(clumsy, 'key').length, 0);
  });

  test('its key locks and unlocks its chest; another does not; a key is given a description', async () => {
    const w = await world();
    const { chest, key } = lockableChest(w);
    const use = (k: Thing): boolean => w.s.scripts.use(w.tinker, w.s.world.items.get(k.serial)!);
    use(key);
    assert.ok(w.s.clilocs(w.tinker).includes(501662));
    w.s.pick(w.tinker, w.s.world.items.get(chest.serial)!);
    assert.equal(w.locks.isLocked(chest), true);
    assert.ok(w.s.clilocs(w.tinker).includes(1048000));
    use(key);
    w.s.pick(w.tinker, w.s.world.items.get(chest.serial)!);
    assert.equal(w.locks.isLocked(chest), false);
    assert.ok(w.s.clilocs(w.tinker).includes(1048001));
    // Another key will not turn it.
    const other = w.being(w.tinker).give('key', 1)!;
    other.set('keyValue', 12345);
    use(other);
    w.s.pick(w.tinker, w.s.world.items.get(chest.serial)!);
    assert.ok(w.s.clilocs(w.tinker).includes(501668));
    // Used on itself, it is described.
    use(key);
    w.s.pick(w.tinker, w.s.world.items.get(key.serial)!);
    w.type(w.tinker, 'the strongbox');
    assert.equal(key.data['description'], 'the strongbox');
  });

  test('a blank copies a key with Tinkering; another blank will not do; a failed copy may destroy the blank', async () => {
    const w = await world();
    const { chest, key } = lockableChest(w);
    const blank = w.being(w.tinker).give('key', 1)!;
    w.s.scripts.use(w.tinker, w.s.world.items.get(blank.serial)!);
    assert.ok(w.s.clilocs(w.tinker).includes(501663));
    withLuck(0.1, () => w.s.pick(w.tinker, w.s.world.items.get(key.serial)!));
    assert.equal(blank.data['keyValue'], w.locks.keyValueOf(chest));
    assert.ok(w.s.clilocs(w.tinker).includes(501676));
    const another = w.being(w.tinker).give('key', 1)!;
    const third = w.being(w.tinker).give('key', 1)!;
    w.s.scripts.use(w.tinker, w.s.world.items.get(another.serial)!);
    w.s.pick(w.tinker, w.s.world.items.get(third.serial)!);
    assert.ok(w.s.clilocs(w.tinker).includes(501675));
    // Failed, and one time in ten the blank is lost.
    w.tinker.skills[TINKERING] = 0;
    w.s.scripts.use(w.tinker, w.s.world.items.get(another.serial)!);
    withLuck(0.05, () => w.s.pick(w.tinker, w.s.world.items.get(key.serial)!));
    assert.equal(another.exists, false);
    assert.ok(w.s.clilocs(w.tinker).includes(501678));
  });
});

describe('the tinker’s container traps', () => {
  test('a trap is laid on a lockable chest pointed at, at a tenth of the Tinkering, and does nothing until the chest is locked and its lock picked', async () => {
    const w = await world();
    const { chest, key } = lockableChest(w);
    w.s.give(w.tinker, BOLT, 1);
    const tools = w.s.give(w.tinker, TINKER_TOOLS);
    w.make(w.tinker, tools, 'Tinkering', 'dart trap');
    assert.ok(w.s.clilocs(w.tinker).includes(502921));
    withLuck(0.5, () => w.s.pick(w.tinker, w.s.world.items.get(chest.serial)!));
    assert.ok(w.s.clilocs(w.tinker).includes(1005639));
    assert.deepEqual(
      [chest.data['trapSort'], chest.data['trapLevel'], chest.data['trap']],
      ['dart', 10, 90],
    );
    // Opening it, unlocked, does nothing.
    const picker = w.s.person(3, 'Picker', 31, 31, { [LOCKPICKING]: 100 });
    w.s.scripts.use(picker, w.s.world.items.get(chest.serial)!);
    assert.equal(chest.data['trapSort'], 'dart');
    // Its key locks it, re-enabling the trap.
    w.s.scripts.use(w.tinker, w.s.world.items.get(key.serial)!);
    w.s.pick(w.tinker, w.s.world.items.get(chest.serial)!);
    assert.ok(w.s.clilocs(w.tinker).includes(501673));
    // A second trap will not go on, nor one on a locked chest.
    const pick = w.thing(w.s.give(picker, LOCKPICK));
    const before = w.being(picker).hits;
    withLuck(0.01, () => assert.equal(w.locks.pick(chest, w.being(picker), pick), true));
    assert.ok(w.s.clilocs(picker).includes(502999));
    assert.ok(w.s.clilocs(picker).includes(502998));
    assert.ok(w.being(picker).hits < before, 'the dart struck');
    assert.equal(w.locks.isTrapped(chest), false);
  });

  test('what may not be trapped: a chest with no key of its own, a locked one, one trapped already; a poison trap poisons and an explosion burns', async () => {
    const w = await world();
    w.tinker.skills[REMOVE_TRAP] = 1000;
    w.tinker.skills[DETECTING] = 1000;
    const tools = w.s.give(w.tinker, TINKER_TOOLS);
    // A poison or explosion potion of any strength will do.
    for (let i = 0; i < 3; i++) w.being(w.tinker).give('lesser poison potion', 1);
    w.being(w.tinker).give('greater explosion potion', 1);
    // A crate no tinker made lockable.
    const plain = w.thing(
      w.s.world.items.create(0x0e3d, { kind: 'world', map: 0, x: 30, y: 31, z: 0 }),
    );
    w.make(w.tinker, tools, 'Tinkering', 'poison trap');
    w.s.pick(w.tinker, w.s.world.items.get(plain.serial)!);
    assert.ok(w.s.clilocs(w.tinker).includes(1005638));
    const { chest, key } = lockableChest(w);
    w.make(w.tinker, tools, 'Tinkering', 'poison trap');
    withLuck(0.5, () => w.s.pick(w.tinker, w.s.world.items.get(chest.serial)!));
    assert.equal(chest.data['trapSort'], 'poison');
    w.make(w.tinker, tools, 'Tinkering', 'poison trap');
    w.s.pick(w.tinker, w.s.world.items.get(chest.serial)!);
    assert.ok(w.s.clilocs(w.tinker).includes(502945));
    w.s.scripts.use(w.tinker, w.s.world.items.get(key.serial)!);
    w.s.pick(w.tinker, w.s.world.items.get(chest.serial)!);
    w.make(w.tinker, tools, 'Tinkering', 'explosion trap');
    w.s.pick(w.tinker, w.s.world.items.get(chest.serial)!);
    assert.ok(w.s.clilocs(w.tinker).includes(502943));
    // Picked, it poisons at its level less one, at most lethal.
    const picker = w.s.person(3, 'Picker', 31, 31, { [LOCKPICKING]: 100 });
    const pick = w.thing(w.s.give(picker, LOCKPICK));
    withLuck(0.01, () => w.locks.pick(chest, w.being(picker), pick));
    assert.ok(w.s.clilocs(picker).includes(503004));
    assert.equal(w.being(picker).poisoned, true);
    // The lock picked, the chest is open to another trap: an explosion, which burns whoever picks it next.
    w.make(w.tinker, tools, 'Tinkering', 'explosion trap');
    withLuck(0.5, () => w.s.pick(w.tinker, w.s.world.items.get(chest.serial)!));
    assert.equal(chest.data['trapSort'], 'explosion');
    w.s.scripts.use(w.tinker, w.s.world.items.get(key.serial)!);
    w.s.pick(w.tinker, w.s.world.items.get(chest.serial)!);
    const burnt = w.s.person(4, 'Burnt', 31, 29, { [LOCKPICKING]: 100 });
    const before = w.being(burnt).hits;
    withLuck(0.01, () => w.locks.pick(chest, w.being(burnt), w.thing(w.s.give(burnt, LOCKPICK))));
    assert.ok(w.s.clilocs(burnt).includes(503000));
    assert.ok(w.being(burnt).hits < before, 'the blast burnt them');
  });

  test('the traps are in every era, with the keys, pewter mugs and goblets', async () => {
    for (const era of ['t2a', 'lbr', 'aos', 'se', 'ml', 'sa', 'hs'] as const) {
      const w = await world(era);
      const labels = w.crafting.recipes('Tinkering').map((one) => one.label);
      for (const label of [
        'key',
        'pewter mug',
        'goblet',
        'dart trap',
        'poison trap',
        'explosion trap',
      ])
        assert.ok(labels.includes(label), `${era}: ${label}`);
    }
    const w = await world();
    w.make(w.tinker, w.s.give(w.tinker, TINKER_TOOLS), 'Tinkering', 'pewter mug');
    w.make(w.tinker, w.s.give(w.tinker, TINKER_TOOLS), 'Tinkering', 'goblet');
    assert.equal(w.inPack(w.tinker, 'pewter mug')[0]?.graphic, 0x0fff);
    assert.equal(w.inPack(w.tinker, 'goblet')[0]?.graphic, 0x099a);
  });
});
