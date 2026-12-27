import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Creature, Thing } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import { lift } from '../src/world/inventory.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES, antiMacroOn } from '../src/world/skills.ts';
import {
  INNARD,
  INNARDS_PACK,
  MUTATION_CORE,
  innardsOf,
  scissor,
} from '../scripts/game/creatures/monsters/slimes-and-worms/plague-beast-dissection.ts';
import { guardFights, waysOf } from '../scripts/game/features/factions/_guard-mind.ts';
import { bestiary } from './support/game.ts';
import { scene, withLuck, type Scene } from './support/scene.ts';

/**
 * The 3 December audit's third pass, skills and combat: the anti-macro rule's
 * targets and its setting, Paralyze on a plague beast lord, bandaging's
 * service and the lord's wounds, and Animal Lore's service.
 */

const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const BAG = 0x0e75;
const BANDAGE = 0x0e21;
const PARALYZE = 38;

async function world(era: EraKey, s: Scene = scene()): Promise<Scene> {
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  s.clock.advance(100);
  return s;
}

describe('the anti-macro setting', () => {
  test("on by default before Mondain's Legacy, off from it; staff may turn it either way", async () => {
    const before = await world('uor');
    assert.ok(before.world.services.get('anti-macro'), 'the system gives the service');
    assert.equal(antiMacroOn(before.world), true);
    await before.scripts.setSetting('system:anti-macro', 'on', false);
    assert.equal(antiMacroOn(before.world), false, "turned off before Mondain's Legacy");

    const from = await world('ml');
    assert.equal(antiMacroOn(from.world), false);
    await from.scripts.setSetting('system:anti-macro', 'on', true);
    assert.equal(antiMacroOn(from.world), true, "turned on from Mondain's Legacy");
  });
});

describe('the anti-macro rule counts by what the skill was used on', () => {
  /** Uses a skill on something from where they stand and says how many tenths it rose. */
  const useOn = (
    s: Scene,
    who: Mobile,
    id: number,
    at: Mobile | ReturnType<Scene['give']>,
  ): number =>
    withLuck(0, () => {
      s.clock.advance(11_000);
      const was = who.skills[id]!;
      s.skills.use(who, id);
      s.pick(who, at);
      return who.skills[id]! - was;
    });

  test('Anatomy: three gains from one person, then more from another though they stand still', async () => {
    const s = await world('uor');
    const ANATOMY = skill('Anatomy');
    const doctor = s.person(1, 'Doctor', 30, 30, { [ANATOMY]: 50 });
    const one = s.person(2, 'One', 31, 30);
    const two = s.person(3, 'Two', 30, 31);
    assert.deepEqual(
      [1, 2, 3, 4].map(() => useOn(s, doctor, ANATOMY, one)),
      [1, 1, 1, 0],
    );
    assert.deepEqual([useOn(s, doctor, ANATOMY, two), useOn(s, doctor, ANATOMY, two)], [1, 1]);
  });

  test('Item Identification: by the thing looked over', async () => {
    const s = await world('uor');
    const ID = skill('Item Identification');
    const appraiser = s.person(1, 'Appraiser', 30, 30, { [ID]: 50 });
    const first = s.give(appraiser, BAG);
    const second = s.give(appraiser, BAG);
    assert.deepEqual(
      [1, 2, 3, 4].map(() => useOn(s, appraiser, ID, first)),
      [1, 1, 1, 0],
    );
    assert.equal(useOn(s, appraiser, ID, second), 1);
  });

  test("from Mondain's Legacy one person teaches on and on", async () => {
    const s = await world('ml');
    const ANATOMY = skill('Anatomy');
    const doctor = s.person(1, 'Doctor', 30, 30, { [ANATOMY]: 50 });
    const one = s.person(2, 'One', 31, 30);
    assert.deepEqual(
      [1, 2, 3, 4, 5].map(() => useOn(s, doctor, ANATOMY, one)),
      [1, 1, 1, 1, 1],
    );
  });
});

const PLAGUE = new Set([
  'plaguebeastlord',
  'plaguebeast',
  INNARD,
  INNARDS_PACK,
  MUTATION_CORE,
  'plague-beast-dissection',
]);
const PLAGUE_KINDS = (await bestiary()).filter((kind) => PLAGUE.has(kind.key));

async function plagueWorld(era: EraKey): Promise<Scene> {
  const s = scene();
  for (const kind of PLAGUE_KINDS) s.scripts.builtin(kind);
  return world(era, s);
}

describe('Paralyze on a plague beast lord', () => {
  for (const era of ['lbr', 'aos'] as const) {
    test(`${era}: its flesh hardens for dissection, and it is held two minutes whatever the caster's skill`, async () => {
      const s = await plagueWorld(era);
      // Beyond its reach, where it does not set upon the mage.
      const lordMobile = s.npcs.spawn('plaguebeastlord', { map: 0, x: 41, y: 30, z: 0 }, 0)!;
      const lord = s.scripts.being(lordMobile) as Creature;
      const mage = s.person(1, 'Mage', 30, 30, { [skill('Magery')]: 100 });
      withLuck(0.99, () => s.cast(mage, PARALYZE, lordMobile));
      assert.ok(lord.frozen, 'held for its dissection');
      assert.equal(typeof lord.data['plague held at'], 'number', 'its dissection clock begun');
      assert.ok(s.clilocs(mage).includes(1071920), 'the flesh hardens, seen by the mage');
      // The worked-out time (27 seconds before Age of Shadows, at most 9 by Evaluating Intelligence after) is long past.
      for (let i = 0; i < 238; i++) s.clock.advance(500);
      assert.ok(lordMobile.paralyzed, 'still held within its two minutes');
      for (let i = 0; i < 4; i++) s.clock.advance(500);
      assert.ok(!lord.frozen, 'free after two minutes');
    });
  }

  test('anything else is held for the worked-out time', async () => {
    const s = await plagueWorld('lbr');
    const orc = s.npcs.spawn('orc', { map: 0, x: 33, y: 30, z: 0 }, 0)!;
    const mage = s.person(1, 'Mage', 30, 30, { [skill('Magery')]: 100 });
    withLuck(0.99, () => s.cast(mage, PARALYZE, orc));
    assert.ok(orc.paralyzed);
    s.clock.advance(60_000);
    assert.ok(!orc.paralyzed, 'free well before two minutes');
  });
});

describe('bandaging', () => {
  test("a bandage used on a plague beast lord's bleeding wound patches it and is used up", async () => {
    const s = await plagueWorld('lbr');
    const traits = s.world.traits.bind(s.world);
    s.world.traits = (graphic: number) =>
      graphic === BANDAGE ? { layer: 0, container: false, stackable: true } : traits(graphic);
    const lordMobile = s.npcs.spawn('plaguebeastlord', { map: 0, x: 34, y: 30, z: 0 }, 0)!;
    const lord = s.scripts.being(lordMobile) as Creature;
    const cutter = s.person(1, 'Cutter', 35, 30);
    const who = s.scripts.being(cutter);
    lord.order('paralyzed', who);
    withLuck(0, () => lord.order('carve', who));
    const pack = innardsOf(lord)!;
    assert.ok(pack, 'opened');
    const organs = pack.data['organs'] as { serial?: number }[];
    const rock = s.scripts.thing(s.world.items.get(organs[0]!.serial!)!);
    scissor(who, who.pack!, { thing: rock });
    for (let i = 0; i < 7; i++) s.clock.advance(500);
    const brain = pack.contents().find((one) => one.graphic === 0x1cf0 && one.data['organ'] === 0)!;
    assert.equal(lift(s.world, cutter, brain.serial, 1), undefined, 'the brain lifted');
    // The systems are told what it was taken from, as the client's lift does: the wound bleeds.
    s.world.itemHandled?.(
      cutter,
      s.world.items.get(brain.serial)!,
      'lift',
      s.world.items.get(pack.serial),
    );
    cutter.holding = undefined;
    const blood = pack
      .contents()
      .find((one) => one.data['part'] === 'blood' && one.graphic !== 0x1765)!;
    assert.ok(blood, 'a bleeding wound');

    const bandages = s.give(cutter, BANDAGE, 5);
    s.scripts.use(cutter, bandages);
    s.pick(cutter, s.world.items.get(blood.serial)!);
    assert.equal(s.scripts.thing(s.world.items.get(blood.serial)!).graphic, 0x1765, 'patched');
    assert.equal(s.world.items.get(bandages.serial)!.amount, 4, 'one bandage used');
  });

  test('anything else that is not someone is no patient', async () => {
    const s = await plagueWorld('lbr');
    const healer = s.person(1, 'Healer', 30, 30);
    const bandages = s.give(healer, BANDAGE, 1);
    const bag = s.give(healer, BAG);
    s.scripts.use(healer, bandages);
    s.pick(healer, bag);
    assert.equal(s.clilocs(healer).at(-1), 500970); // Bandages can not be used on that.
    assert.ok(s.world.items.get(bandages.serial), 'not used');
  });

  for (const [era, told] of [
    ['lbr', 500966], // You are unable to resurrect your patient.
    ['aos', 1049656], // You lack the skill to resurrect the dead.
  ] as const)
    test(`one too unskilled to raise the dead is told so (${era})`, async () => {
      const s = await world(era);
      const healer = s.person(1, 'Healer', 30, 30, {
        [skill('Healing')]: 79,
        [skill('Anatomy')]: 100,
      });
      const ghost = s.person(2, 'Ghost', 31, 30);
      s.combat.kill(ghost);
      ghost.warMode = true;
      withLuck(0, () => {
        s.scripts.use(healer, s.give(healer, BANDAGE, 1));
        s.pick(healer, ghost);
        s.clock.advance(11_000);
      });
      assert.equal(s.clilocs(healer).at(-1), told);
      // Skilled, but unlucky: as in every era.
      healer.skills[skill('Healing')] = 1000;
      withLuck(0.99, () => {
        s.scripts.use(healer, s.give(healer, BANDAGE, 1));
        s.pick(healer, ghost);
        s.clock.advance(11_000);
      });
      assert.equal(s.clilocs(healer).at(-1), 500966);
    });

  test('a faction guard, hurt, binds its own wounds through the bandaging service, and is healed', async () => {
    const s = await world('aos');
    const traits = s.world.traits.bind(s.world);
    s.world.traits = (graphic: number) =>
      graphic === BANDAGE ? { layer: 0, container: false, stackable: true } : traits(graphic);
    const made = s.npcs.spawn('factionhenchman', { map: 0, x: 100, y: 100, z: 0 }, 0)!;
    const guard = s.scripts.being(made) as Creature;
    const service = s.world.services.get('bandaging') as unknown as {
      endsAt(healer: Being): number | undefined;
    };
    const bandages = (): number =>
      guard
        .pack!.contents()
        .filter((one: Thing) => one.graphic === BANDAGE)
        .reduce((sum: number, one: Thing) => sum + one.amount, 0);
    const had = bandages();
    guard.setHits(guard.hitsMax - 40);
    assert.equal(service.endsAt(guard), undefined, 'no bandage at work');
    withLuck(0.99, () => guardFights(guard, waysOf(guard.kind)));
    const ends = service.endsAt(guard);
    assert.ok(ends !== undefined && ends > guard.engine.now(), 'a bandage at work, ending later');
    assert.equal(bandages(), had - 1, 'one used');
    // Bound while one is at work, it does not start another.
    withLuck(0.99, () => guardFights(guard, waysOf(guard.kind)));
    assert.equal(bandages(), had - 1);
    const hurt = guard.hits;
    withLuck(0, () => s.clock.advance(Math.ceil((ends! - guard.engine.now()) * 1000) + 100));
    assert.ok(guard.hits > hurt, 'healed when the work is done');
    assert.equal(service.endsAt(guard), undefined, 'and nothing at work after');
  });
});

describe("Animal Lore's service", () => {
  test("shows the era's lore without a roll: the lore window from Age of Shadows, words before it", async () => {
    const s = await world('aos');
    const horse = s.npcs.spawn('horse', { map: 0, x: 31, y: 30, z: 0 }, 0)!;
    const broker = s.person(1, 'Customer', 30, 30);
    const lore = s.world.services.get('animal-lore') as unknown as {
      lore(by: Being, animal: Being): void;
    };
    const before = s.packets(broker, 0xb0).length;
    lore.lore(s.scripts.being(broker), s.scripts.being(horse));
    assert.equal(s.packets(broker, 0xb0).length, before + 1, 'the lore window');

    const old = await world('uor');
    const pony = old.npcs.spawn('horse', { map: 0, x: 31, y: 30, z: 0 }, 0)!;
    const looker = old.person(1, 'Looker', 30, 30);
    (old.world.services.get('animal-lore') as unknown as typeof lore).lore(
      old.scripts.being(looker),
      old.scripts.being(pony),
    );
    assert.equal(old.packets(looker, 0xb0).length, 0, 'no window before Age of Shadows');
    assert.ok(
      old.told(looker).some((line) => /perfect health/.test(line)),
      old.told(looker).join('; '),
    );
  });
});

describe("a bard's instrument clicked", () => {
  const LAP_HARP = 0x0eb2;
  test('before Age of Shadows a slayer instrument shows its equipment info; from it, the tooltip says it', async () => {
    const s = await world('lbr');
    const bard = s.person(1, 'Bard', 30, 30);
    const harp = s.give(bard, LAP_HARP);
    s.scripts.thing(harp).set('slayer', 'silver');
    const label = s.scripts.thing(harp).label;
    assert.deepEqual(s.scripts.looks(harp), {
      equipment: { name: label, attributes: [{ cliloc: 1060479 }] }, // silver slaying
    });

    const later = await world('aos');
    const player = later.person(1, 'Bard', 30, 30);
    const another = later.give(player, LAP_HARP);
    later.scripts.thing(another).set('slayer', 'silver');
    assert.equal(later.scripts.looks(another), undefined, 'its name alone, as any thing');
  });
});
