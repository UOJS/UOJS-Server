import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { creature, system, type Being, type Picked } from '../src/scripting/index.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { scene, withLuck } from './support/scene.ts';
import { testTerrain } from './support/terrain.ts';

const MAGERY = 25;
const MAGIC_ARROW = 5;
const SULFUROUS_ASH = 0x0f8c;

/** A scene with a mage and someone to aim at, and a "spell-aim" system that gives what `aim` says. */
async function aiming(aim?: () => Picked | null | undefined) {
  const s = scene();
  const asked: { key: string; target: string }[] = [];
  if (aim)
    s.scripts.builtin(
      system('spell-aim-test', ({ provide }) => {
        provide('spell-aim', {
          aimFor(_caster: unknown, spell: { key: string; target: string }) {
            asked.push({ key: spell.key, target: spell.target });
            return aim();
          },
        });
      }),
    );
  await s.scripts.load(null);
  const mage = s.person(1, 'Mage', 10, 10, { [MAGERY]: 100 });
  const foe = s.person(2, 'Foe', 12, 10);
  return { s, mage, foe, asked };
}

describe('a spell aimed by a shard\'s own system ("spell-aim")', () => {
  test('with no such system the caster is handed the cursor as ever', async () => {
    const { s, mage } = await aiming();
    withLuck(0, () => s.cast(mage, MAGIC_ARROW));
    assert.ok(mage.targetRequest, 'the cursor');
  });

  test('aimed by it, the spell goes where it says with no cursor', async () => {
    let foeBeing: Picked['being'];
    const { s, mage, foe, asked } = await aiming(() => ({ being: foeBeing }));
    foeBeing = s.scripts.being(foe);
    const before = foe.hits;
    withLuck(0, () => s.cast(mage, MAGIC_ARROW));
    assert.equal(mage.targetRequest, undefined, 'no cursor');
    s.clock.advance(2000);
    assert.ok(foe.hits < before, 'the arrow struck');
    assert.deepEqual(asked.at(-1)?.target, 'harmful');
  });

  test('where it has nothing to give the cursor comes after all', async () => {
    const { s, mage, asked } = await aiming(() => undefined);
    withLuck(0, () => s.cast(mage, MAGIC_ARROW));
    assert.ok(mage.targetRequest, 'the cursor');
    assert.equal(asked.length, 1);
  });

  test('where it lets the spell go, nothing is spent and no cursor comes', async () => {
    const { s, mage, foe } = await aiming(() => null);
    const hits = foe.hits;
    withLuck(0, () => s.cast(mage, MAGIC_ARROW));
    const mana = mage.mana;
    s.clock.advance(2000);
    assert.equal(mage.targetRequest, undefined, 'no cursor');
    assert.equal(foe.hits, hits, 'nothing struck');
    assert.equal(mage.mana, mana, 'no mana spent');
  });

  test('one that throws is caught, and the cursor comes', async () => {
    const { s, mage } = await aiming(() => {
      throw new Error('broken');
    });
    withLuck(0, () => s.cast(mage, MAGIC_ARROW));
    assert.ok(mage.targetRequest, 'the cursor');
  });
});

describe("whether a spell's reagents could be paid (magic's `hasReagents`)", () => {
  test('carried, or spared for certain by Lower Reagent Cost of a hundred', async () => {
    const s = scene();
    s.world.setEra('ej', { by: 'a test', backup: null });
    await s.scripts.load(null);
    const magic = s.world.services.get('magic') as unknown as {
      hasReagents(caster: unknown, id: number): boolean;
    };
    const mage = s.person(1, 'Mage', 10, 10, { [MAGERY]: 100 });
    const being = s.scripts.being(mage);
    const ash = (): void => {
      for (const stack of being.pack?.contents() ?? [])
        if (stack.graphic === SULFUROUS_ASH) stack.remove();
    };
    ash();
    assert.equal(magic.hasReagents(being, MAGIC_ARROW), false, 'none carried');
    s.give(mage, SULFUROUS_ASH, 1);
    assert.equal(magic.hasReagents(being, MAGIC_ARROW), true, 'carried');
    ash();
    const ring = s.world.items.create(0x108a, { kind: 'equipped', parent: mage.serial, layer: 8 });
    s.world.items.setData(ring, { props: { properties: { lowerReagentCost: 100 } } });
    assert.equal(magic.hasReagents(being, MAGIC_ARROW), true, 'spared for certain');
    s.world.items.setData(ring, { props: { properties: { lowerReagentCost: 50 } } });
    assert.equal(magic.hasReagents(being, MAGIC_ARROW), false, 'only spared by chance');
  });

  test("a paladin's spell, by the tithing points it takes, which Lower Reagent Cost does not spare", async () => {
    const s = scene();
    s.world.setEra('ej', { by: 'a test', backup: null });
    await s.scripts.load(null);
    const magic = s.world.services.get('magic') as unknown as {
      hasReagents(caster: unknown, id: number): boolean;
    };
    const paladin = s.scripts.being(s.person(1, 'Paladin', 10, 10, { 51: 100 }));
    // Remove Curse takes ten.
    const REMOVE_CURSE = 209;
    const ring = s.world.items.create(0x108a, {
      kind: 'equipped',
      parent: paladin.serial,
      layer: 8,
    });
    s.world.items.setData(ring, { props: { properties: { lowerReagentCost: 100 } } });
    paladin.save('tithing', 9);
    assert.equal(magic.hasReagents(paladin, REMOVE_CURSE), false);
    paladin.save('tithing', 10);
    assert.equal(magic.hasReagents(paladin, REMOVE_CURSE), true);
  });
});

describe("a pet commanded by a shard's own system (pets' `command`)", () => {
  test('a pet that heeds its master is ordered; one that does not, or is not theirs, is not', async () => {
    const s = scene();
    await s.scripts.load(null);
    const master = s.person(1, 'Master', 30, 30);
    const other = s.person(2, 'Other', 31, 31);
    const foe = s.person(3, 'Foe', 33, 30);
    const horse = s.npcs.spawn('horse', { map: 0, x: 32, y: 30, z: 0 });
    assert.ok(horse);
    s.pets().adopt(s.scripts.being(horse), s.scripts.being(master));
    const pets = s.world.services.get('pets') as unknown as {
      command(pet: unknown, master: unknown, what: string, target?: unknown): boolean;
    };
    const pet = s.scripts.being(horse);
    const service = (): { order?: string; target?: number } =>
      (pet.data['service'] ?? {}) as { order?: string; target?: number };
    // Heeding (the dice low): ordered to attack the foe.
    assert.equal(
      withLuck(0, () => pets.command(pet, s.scripts.being(master), 'attack', s.scripts.being(foe))),
      true,
    );
    assert.equal(service().order, 'attack');
    assert.equal(service().target, foe.serial);
    // Not its master: nothing.
    assert.equal(
      withLuck(0, () => pets.command(pet, s.scripts.being(other), 'stop')),
      false,
    );
    assert.equal(service().order, 'attack');
    // Out of earshot, as a spoken order would be: nothing.
    s.world.relocate(horse, { x: 60, y: 30, z: 0 });
    assert.equal(
      withLuck(0, () => pets.command(pet, s.scripts.being(master), 'stop')),
      false,
    );
    assert.equal(service().order, 'attack');
  });
});

describe("a pole cast by a shard's own system (fishing's `castAt`)", () => {
  test('cast at water within reach with no cursor; too far, or on dry land, refused and told why', async () => {
    const s = scene();
    const terrain = testTerrain();
    s.world.tileData = terrain.data;
    s.world.map(0).tiles = terrain.tiles;
    await s.scripts.load(null);
    const fisher = s.person(1, 'Fisher', 18, 10, { 18: 100 });
    const pole = s.scripts.thing(s.give(fisher, 0x0dc0));
    const being = s.scripts.being(fisher);
    const fishing = s.world.services.get('fishing') as unknown as {
      castAt(by: unknown, pole: unknown, picked: { spot?: { x: number; y: number } }): boolean;
      isPole(thing: unknown): boolean;
    };
    assert.equal(fishing.isPole(pole), true);
    assert.equal(fishing.castAt(being, pole, { spot: { x: 30, y: 10 } }), false);
    assert.equal(s.clilocs(fisher).at(-1), 500976, 'You need to be closer to the water to fish!');
    assert.equal(fishing.castAt(being, pole, { spot: { x: 19, y: 10 } }), false);
    assert.equal(s.clilocs(fisher).at(-1), 500978, 'You need water to fish in!');
    assert.equal(fishing.castAt(being, pole, { spot: { x: 20, y: 10 } }), true);
    assert.equal(fisher.targetRequest, undefined);
    assert.equal(being.data['fishing'], true);
    // Already at it: refused.
    assert.equal(fishing.castAt(being, pole, { spot: { x: 20, y: 10 } }), false);
    assert.equal(s.clilocs(fisher).at(-1), 500972, 'You are already fishing.');
  });
});

describe("what a shard's own system may ask of magic, potions and bandaging", () => {
  test("magic tells the share of a spell a caster's skill gets off, by its school's roll", async () => {
    const s = scene();
    // An era with Chivalry in it.
    s.world.setEra('ej', { by: 'a test', backup: null });
    await s.scripts.load(null);
    const magic = s.world.services.get('magic') as unknown as {
      chance(caster: unknown, id: number): number;
    };
    const novice = s.person(1, 'Novice', 10, 10, { [MAGERY]: 10 });
    const adept = s.person(2, 'Adept', 12, 10, { [MAGERY]: 100 });
    // Greater Heal, of the fourth circle: centred on 42.9 points, from 0 below 22.9.
    const GREATER_HEAL = 29;
    assert.equal(magic.chance(s.scripts.being(novice), GREATER_HEAL), 0);
    assert.equal(magic.chance(s.scripts.being(adept), GREATER_HEAL), 1);
    assert.ok(magic.chance(s.scripts.being(novice), MAGIC_ARROW) > 0, 'the first circle: some');
    // The other schools by their own rolls: Close Wounds (Chivalry, from 0 to 50 points) and Divine Fury (25 to 75).
    const CLOSE_WOUNDS = 202;
    const DIVINE_FURY = 205;
    const CHIVALRY = 51;
    const paladin = s.person(3, 'Paladin', 14, 10, { [CHIVALRY]: 20 });
    assert.equal(magic.chance(s.scripts.being(paladin), DIVINE_FURY), 0);
    assert.equal(magic.chance(s.scripts.being(paladin), CLOSE_WOUNDS), 0.4);
  });

  test('potions tell whether a hand is free to drink with', async () => {
    const s = scene();
    await s.scripts.load(null);
    const potions = s.world.services.get('potions') as unknown as {
      hasFreeHand(who: unknown): boolean;
    };
    const drinker = s.person(1, 'Drinker', 10, 10);
    assert.equal(potions.hasFreeHand(s.scripts.being(drinker)), true);
    // A two-handed weapon, not balanced: no hand free.
    const halberd = s.scripts.being(drinker).give('halberd');
    assert.ok(halberd);
    assert.ok(s.scripts.being(drinker).putOn(halberd, 2));
    assert.equal(potions.hasFreeHand(s.scripts.being(drinker)), false);
  });

  test("bandaging tells the era's reach, and a bandage begun with a check is let go when it says no", async () => {
    const s = scene();
    s.world.setEra('ej', { by: 'a test', backup: null });
    await s.scripts.load(null);
    const bandaging = s.world.services.get('bandaging') as unknown as {
      begin(healer: unknown, bandage: unknown, patient: unknown, keepOn?: () => boolean): boolean;
      endsAt(healer: unknown): number | undefined;
      reach(): number;
    };
    assert.equal(bandaging.reach(), 2);
    const HEALING = 17;
    const healer = s.person(1, 'Healer', 10, 10, { [HEALING]: 100 });
    const patient = s.person(2, 'Patient', 11, 10);
    patient.hits = Math.floor(patient.hitsMax / 2);
    const bandage = s.scripts.being(healer).give(0x0e21, 5);
    assert.ok(bandage);
    let keep = true;
    const begun = withLuck(0, () =>
      bandaging.begin(s.scripts.being(healer), bandage, s.scripts.being(patient), () => keep),
    );
    assert.ok(begun);
    keep = false;
    const hurt = patient.hits;
    withLuck(0, () => {
      for (let i = 0; i < 40; i++) s.clock.advance(250);
    });
    assert.equal(bandaging.endsAt(s.scripts.being(healer)), undefined, 'done with');
    assert.equal(patient.hits, hurt, 'and nothing healed');
    s.world.setEra('t2a', { by: 'a test', backup: null });
    assert.equal(bandaging.reach(), 1, 'one tile before Age of Shadows');
  });
});

describe('a thing stowed in a container for someone ("stow")', () => {
  test('joins the pile there their drop would join, and is laid down where there is none', async () => {
    const s = scene();
    await s.scripts.load(null);
    const GOLD = 0x0eed;
    const owner = s.person(1, 'Owner', 10, 10);
    const being = s.scripts.being(owner);
    const pack = being.pack!;
    const kept = being.give(GOLD, 40)!;
    const ground = s.world.items.create(GOLD, { kind: 'world', map: 0, x: 11, y: 10, z: 0 }, 25);
    assert.ok(s.scripts.thing(ground).stow(pack, being));
    assert.equal(s.world.items.get(ground.serial), undefined, 'gone, one with the pile');
    assert.equal(kept.amount, 65);
    // Of another hue: a pile of its own.
    const red = s.world.items.create(GOLD, { kind: 'world', map: 0, x: 11, y: 10, z: 0 }, 5);
    s.world.items.setHue(red, 0x21);
    assert.ok(s.scripts.thing(red).stow(pack, being));
    assert.equal(s.world.items.get(red.serial)?.place.kind, 'container', 'laid in the pack');
    assert.equal(kept.amount, 65);
  });
});

describe("what a shard's own system may ask of the other skills", () => {
  const skillOf = (name: string): number => SKILL_NAMES.indexOf(name);
  const KATANA = 0x13ff;
  const LUTE = 0x0eb3;

  async function world() {
    const s = scene();
    s.world.setEra('ej', { by: 'a test', backup: null });
    s.scripts.builtin(
      creature('test hind', {
        name: 'a hind',
        bodies: [0xed],
        hits: [30, 30],
        damage: [1, 2],
        taming: 50,
      }),
    );
    await s.scripts.load(null);
    const being = (m: Parameters<typeof s.scripts.being>[0]): Being => s.scripts.being(m);
    const service = <T>(name: string): T => s.world.services.get(name) as unknown as T;
    return { s, being, service };
  }

  test('necromancy tells whether Curse Weapon holds, and which of its curses are on someone, Blood Oath by whose', async () => {
    const { s, being, service } = await world();
    const necro = service<{
      curseWeapon(caster: Being): string | undefined;
      corpseSkin(caster: Being, target: Being): void;
      bloodOath(caster: Being, target: Being): string | undefined;
      weaponCursed(who: Being): boolean;
      cursedWith(target: Being, curse: string, by?: Being): boolean;
    }>('necromancy');
    const caster = s.person(1, 'Necro', 10, 10, {
      [skillOf('Necromancy')]: 100,
      [skillOf('Spirit Speak')]: 100,
    });
    const other = s.person(3, 'Other', 14, 10);
    const first = s.world.items.create(KATANA, {
      kind: 'equipped',
      parent: caster.serial,
      layer: 1,
    });
    const target = s.person(2, 'Target', 12, 10);
    assert.equal(necro.weaponCursed(being(caster)), false);
    assert.equal(necro.curseWeapon(being(caster)), undefined);
    assert.equal(necro.weaponCursed(being(caster)), true);
    // Another weapon taken up: it is not the one cursed.
    s.world.items.delete(first);
    s.world.items.create(KATANA, { kind: 'equipped', parent: caster.serial, layer: 1 });
    assert.equal(necro.weaponCursed(being(caster)), false, 'a new weapon');
    assert.equal(necro.cursedWith(being(target), 'Corpse Skin'), false);
    necro.corpseSkin(being(caster), being(target));
    assert.equal(necro.cursedWith(being(target), 'Corpse Skin'), true);
    assert.equal(necro.cursedWith(being(target), 'Evil Omen'), false);
    assert.equal(necro.bloodOath(being(caster), being(target)), undefined);
    assert.equal(necro.cursedWith(being(target), 'Blood Oath', being(caster)), true);
    assert.equal(necro.cursedWith(being(target), 'Blood Oath', being(other)), false);
    // Worn off: none holds.
    s.clock.advance(5 * 60_000);
    assert.equal(necro.weaponCursed(being(caster)), false);
    assert.equal(necro.cursedWith(being(target), 'Corpse Skin'), false);
  });

  test('the moves tell the Bushido stance held, one at a time', async () => {
    const { s, being, service } = await world();
    const moves = service<{
      stance(who: Being): number | undefined;
      confidence(who: Being): void;
      counterAttack(who: Being): void;
    }>('moves');
    const samurai = s.person(1, 'Samurai', 10, 10, { [skillOf('Bushido')]: 100 });
    assert.equal(moves.stance(being(samurai)), undefined);
    moves.confidence(being(samurai));
    assert.equal(moves.stance(being(samurai)), 402);
    moves.counterAttack(being(samurai));
    assert.equal(moves.stance(being(samurai)), 404, 'the one taken last');
    s.clock.advance(31_000);
    assert.equal(moves.stance(being(samurai)), undefined, 'ended');
  });

  test('Discordance at someone with the instrument last played; with none played, nothing', async () => {
    const { s, being, service } = await world();
    const barding = service<{
      discordAt(by: Being, target: Being): boolean;
      inDiscord(target: Being): boolean;
    }>('barding');
    const bard = s.person(1, 'Bard', 10, 10, {
      [skillOf('Discordance')]: 100,
      [skillOf('Musicianship')]: 100,
    });
    const hind = s.npcs.spawn('testhind', { map: 0, x: 12, y: 10, z: 0 }, 0);
    assert.ok(hind);
    assert.equal(barding.discordAt(being(bard), being(hind)), false, 'no instrument played');
    const lute = s.give(bard, LUTE);
    being(bard).data['instrument'] = lute.serial;
    assert.equal(
      withLuck(0, () => barding.discordAt(being(bard), being(hind))),
      true,
    );
    assert.ok(barding.inDiscord(being(hind)));
  });

  test('Honor declared on someone as its cursor would: unhurt and near, and whom one honours', async () => {
    const { s, being, service } = await world();
    const honor = service<{
      declare(source: Being, target: Being): void;
      honours(source: Being): number | undefined;
    }>('honor');
    const fighter = s.person(1, 'Fighter', 10, 10);
    const near = s.npcs.spawn('testhind', { map: 0, x: 12, y: 10, z: 0 }, 0);
    const hurt = s.npcs.spawn('testhind', { map: 0, x: 13, y: 10, z: 0 }, 0);
    const far = s.npcs.spawn('testhind', { map: 0, x: 40, y: 10, z: 0 }, 0);
    assert.ok(near && hurt && far);
    hurt.hits = 5;
    honor.declare(being(fighter), being(far));
    assert.equal(honor.honours(being(fighter)), undefined, 'too far');
    honor.declare(being(fighter), being(hurt));
    assert.equal(honor.honours(being(fighter)), undefined, 'hurt');
    honor.declare(being(fighter), being(near));
    assert.equal(honor.honours(being(fighter)), near.serial);
  });

  test("pets' `tame` begins a taming of the animal given, as the skill's cursor would, or refuses it", async () => {
    const { s, being, service } = await world();
    const pets = service<{ tame(by: Being, animal: Being | undefined): boolean }>('pets');
    const tamer = s.person(1, 'Tamer', 10, 10, { [skillOf('Animal Taming')]: 100 });
    const person = s.person(2, 'Person', 11, 10);
    const hind = s.npcs.spawn('testhind', { map: 0, x: 12, y: 10, z: 0 }, 0);
    assert.ok(hind);
    assert.equal(pets.tame(being(tamer), being(person)), false, 'a person');
    assert.equal(pets.tame(being(tamer), undefined), false, 'nothing');
    assert.equal(pets.tame(being(tamer), being(hind)), true);
    assert.equal(being(tamer).data['taming'], true, 'under way');
    withLuck(0, () => s.clock.advance(20_000));
    assert.equal(being(hind).master?.is(being(tamer)), true, 'tamed');
  });
});
