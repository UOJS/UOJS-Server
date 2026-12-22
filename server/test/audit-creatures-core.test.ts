import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Creature } from '../src/scripting/api.ts';
import { creature } from '../src/scripting/index.ts';
import { hitPoisonOf } from '../scripts/game/creatures/_creature-abilities.ts';
import { CREATURE_MOVES } from '../scripts/game/creatures/_creature-moves.ts';
import { TRAINING, definitionIn } from '../scripts/game/creatures/_pet-training.ts';
import { scene, withLuck } from './support/scene.ts';

interface Pets {
  adopt(pet: Being, master: Being, loyalty?: number): void;
  bond(pet: Being): boolean;
  bondedDeath(pet: Being): boolean;
  board(pet: Being, master: { serial: number }): number;
  claim(id: number, at: { map: number; x: number; y: number; z: number }): Creature | undefined;
  release(pet: Being, why: 'released' | 'wild'): void;
  transfer(pet: Being, from: Being, to: Being): void;
  isFriend(pet: Being, who: Being): boolean;
  bringAlong(master: Being, from: { map: number; x: number; y: number }): void;
  order(pet: Being, what: string, target?: Being): void;
  readonly restoring: boolean;
}
interface Mounts {
  ride(rider: Being, creature: Being): string | undefined;
  dismount(rider: Being): Being | undefined;
}

/** A being as far as the poison of its blows asks: its Poisoning and the poison its kind's blows carry. */
const poisoner = (poisoning: number, ofKind?: number): Being =>
  ({
    skill: () => poisoning,
    natural: ofKind === undefined ? undefined : { poisonLevel: ofKind },
  }) as unknown as Being;

describe('the creature systems', () => {
  test("a pet's poison is by its Poisoning, and never less than its kind's (told from 1 to 5, given from 0 to 4)", () => {
    assert.deepEqual(
      [20, 50, 70, 90, 100].map((skill) => hitPoisonOf(poisoner(skill))),
      [1, 1, 2, 3, 4],
    );
    // A kind whose blows carry lesser poison (1) adds nothing; one of deadly (4) gives deadly (3) at the least.
    assert.equal(hitPoisonOf(poisoner(20, 1)), 1);
    assert.equal(hitPoisonOf(poisoner(20, 4)), 3);
    assert.equal(hitPoisonOf(poisoner(100, 5)), 4);
  });

  test('a ghost put in a stable comes out a ghost, and a ghost let go is gone', async () => {
    const s = scene();
    s.world.setEra('aos', { by: 'a test', backup: null });
    await s.scripts.load(null);
    const pets = s.world.services.get('pets') as unknown as Pets;
    const master = s.scripts.being(s.person(1, 'Master', 30, 30));
    const horse = s.npcs.spawn('horse', { map: 0, x: 31, y: 30, z: 0 }, 0)!;
    pets.adopt(s.scripts.being(horse), master);
    assert.ok(pets.bond(s.scripts.being(horse)));
    assert.ok(pets.bondedDeath(s.scripts.being(horse)));
    assert.equal(horse.dead, true);
    const id = pets.board(s.scripts.being(horse), master);
    const back = pets.claim(id, { map: 0, x: 31, y: 30, z: 0 });
    assert.ok(back);
    assert.equal(back.dead, true, 'still a ghost');
    assert.equal(back.hits, 0);
    pets.release(back, 'released');
    assert.equal(s.world.mobiles.get(back.serial), undefined, 'a ghost let go is gone');
  });

  test('a pet got down from where paragons are born is not born one', async () => {
    const s = scene();
    s.world.setEra('aos', { by: 'a test', backup: null });
    await s.scripts.load(null);
    s.scripts.setSetting('system:paragons', 'map', 0);
    const pets = s.world.services.get('pets') as unknown as Pets;
    const mounts = s.world.services.get('mounts') as unknown as Mounts;
    const rider = s.scripts.being(s.person(1, 'Rider', 30, 30));
    // Born by luck that makes no paragon: a horse of the wild that is not one.
    const horse = withLuck(0.99, () => s.npcs.spawn('horse', { map: 0, x: 31, y: 30, z: 0 }, 0))!;
    pets.adopt(s.scripts.being(horse), rider);
    assert.equal(pets.restoring, false);
    withLuck(0, () => {
      assert.equal(mounts.ride(rider, s.scripts.being(horse)), undefined);
      const back = mounts.dismount(rider);
      assert.ok(back);
      assert.notEqual(back.data['paragon'], true);
      assert.notEqual(back.hue, 0x501);
    });
    // One newly born there, by the same luck, is.
    const wild = withLuck(0, () => s.npcs.spawn('horse', { map: 0, x: 33, y: 30, z: 0 }, 0))!;
    assert.equal(wild.hue, 0x501);
  });

  test('a paragon tamed is a paragon still when it is made again: ridden and got down from', async () => {
    const s = scene();
    s.world.setEra('aos', { by: 'a test', backup: null });
    await s.scripts.load(null);
    s.scripts.setSetting('system:paragons', 'map', 0);
    const pets = s.world.services.get('pets') as unknown as Pets;
    const mounts = s.world.services.get('mounts') as unknown as Mounts;
    const rider = s.scripts.being(s.person(1, 'Rider', 30, 30));
    const horse = withLuck(0, () => s.npcs.spawn('horse', { map: 0, x: 31, y: 30, z: 0 }, 0))!;
    const born = s.scripts.being(horse);
    assert.equal(born.data['paragon'], true, 'born a paragon');
    const hitsMax = horse.hitsMax;
    pets.adopt(born, rider);
    withLuck(0.99, () => {
      assert.equal(mounts.ride(rider, born), undefined);
      const back = mounts.dismount(rider);
      assert.ok(back);
      assert.equal(back.data['paragon'], true, 'a paragon still');
      assert.equal(back.hue, 0x501, 'golden still');
      assert.equal(
        (back as unknown as { boost?: { damage?: number } }).boost?.damage,
        5,
        "a paragon's blows still",
      );
      assert.equal(back.hitsMax, hitsMax, 'its numbers as they were, not made a paragon twice');
    });
  });

  test("a pet's friends are kept with it while it is ridden", async () => {
    const s = scene();
    s.world.setEra('aos', { by: 'a test', backup: null });
    await s.scripts.load(null);
    const pets = s.world.services.get('pets') as unknown as Pets;
    const mounts = s.world.services.get('mounts') as unknown as Mounts;
    const master = s.scripts.being(s.person(1, 'Master', 30, 30));
    const friend = s.scripts.being(s.person(2, 'Friend', 30, 31));
    const horse = s.npcs.spawn('horse', { map: 0, x: 31, y: 30, z: 0 }, 0)!;
    const pet = s.scripts.being(horse);
    pets.adopt(pet, master);
    (pet.data['service'] as { friends?: number[] }).friends = [friend.serial];
    assert.equal(mounts.ride(master, pet), undefined);
    const back = mounts.dismount(master);
    assert.ok(back);
    assert.equal(pets.isFriend(back, friend), true);
  });

  test('magic that carries a master away takes the pets following, not one sent at a foe', () => {
    const s = scene();
    const pets = s.world.services.get('pets') as unknown as Pets;
    const master = s.person(1, 'Master', 30, 30);
    const follower = s.npcs.spawn('horse', { map: 0, x: 31, y: 30, z: 0 }, 0)!;
    const fighter = s.npcs.spawn('horse', { map: 0, x: 30, y: 31, z: 0 }, 0)!;
    const foe = s.npcs.spawn('cow', { map: 0, x: 32, y: 32, z: 0 }, 0)!;
    pets.adopt(s.scripts.being(follower), s.scripts.being(master));
    pets.adopt(s.scripts.being(fighter), s.scripts.being(master));
    pets.order(s.scripts.being(fighter), 'attack', s.scripts.being(foe));
    const from = { map: 0, x: master.x, y: master.y };
    s.world.relocate(master, { x: 60, y: 60, z: 0 });
    pets.bringAlong(s.scripts.being(master), from);
    assert.deepEqual([follower.x, follower.y], [60, 60]);
    assert.deepEqual([fighter.x, fighter.y], [30, 31]);
  });

  test('a point that colours what it spawns is an ordinary spawner, its hue on each it makes', async () => {
    const s = scene();
    Object.assign(s.world.maps.get(0)!, { width: 7168, height: 4096 });
    s.world.content = {
      ...s.world.content,
      spawns: [
        {
          id: 'hued horses',
          name: 'hued horses',
          map: 0,
          x: 50,
          y: 50,
          z: 0,
          range: 3,
          max: 2,
          minDelay: 600,
          maxDelay: 600,
          entries: [{ kind: 'horse', max: 2, hue: 33 }],
        },
      ],
    };
    await s.scripts.load(null);
    const spawns = s.world.services.get('world-spawns') as unknown as { generate(): unknown };
    const horses = () =>
      [...s.world.mobiles.values()].filter((m) => m.npc?.kind === 'horse' && !m.dead);
    spawns.generate();
    s.clock.advance(5_000);
    assert.equal(horses().length, 2);
    assert.ok(horses().every((horse) => horse.hue === 33));
    assert.equal(
      [...s.world.spawners.values()].filter((one) => one.spec?.source === 'world').length,
      1,
    );
    // One killed: another, of its hue, after its wait.
    s.combat.kill(horses()[0]!, undefined);
    s.clock.advance(5_000);
    assert.equal(horses().length, 1);
    s.clock.advance(600_000);
    assert.equal(horses().length, 2);
    assert.ok(horses().every((horse) => horse.hue === 33));
  });
});

interface PetsMore extends Pets {
  summon(caster: Being, kind: string, seconds: number, options?: { wild?: boolean }): Creature;
  handsFull(master: Being): number;
  slotsOf(creature: Being): number;
  eats(pet: Being, thing: unknown): boolean;
  all(): Creature[];
  orderOf(creature: Being): string | undefined;
}

describe('the creature systems, the second time through', () => {
  const BEAST = { bodies: [50], hits: [80, 80], damage: [1, 2], wrestling: 40 } as const;

  test('one that goes only for the evil lets the rest pass', async () => {
    const s = scene();
    s.scripts.builtin(
      creature('test pixie', { ...BEAST, name: 'a test pixie', aggroRange: 8, goesFor: 'evil' }),
    );
    await s.scripts.load(null);
    const good = s.person(1, 'Good', 30, 30);
    const pixie = s.npcs.spawn('testpixie', { map: 0, x: 33, y: 30, z: 0 }, 0)!;
    // Its idle think interval ranges from 1.5 to 5 seconds. Keep it within each observation window.
    withLuck(0, () => s.clock.advance(4_000));
    assert.equal(s.scripts.being(pixie).fighting, undefined, 'one of no ill karma is let be');
    s.scripts.being(good).save('karma', -500);
    withLuck(0, () => s.clock.advance(4_000));
    assert.equal(s.scripts.being(pixie).fighting?.serial, good.serial, 'the evil are gone for');
  });

  test("what is summoned to serve nobody takes its summoner's hands; a fire elemental takes four and a water elemental three", () => {
    const s = scene();
    const pets = s.world.services.get('pets') as unknown as PetsMore;
    const mage = s.scripts.being(s.person(1, 'Mage', 30, 30));
    assert.equal(pets.handsFull(mage), 0);
    const spirits = pets.summon(mage, 'blade spirits', 60, { wild: true });
    assert.equal(spirits.masterSerial, undefined);
    assert.ok(pets.slotsOf(spirits) >= 1);
    assert.equal(pets.handsFull(mage), pets.slotsOf(spirits));
    // Gone, its hands are free again.
    s.clock.advance(61_000);
    assert.equal(pets.handsFull(mage), 0);
    const fire = pets.summon(mage, 'summoned fire elemental', 60);
    assert.equal(pets.slotsOf(fire), 4);
    s.clock.advance(61_000);
    const water = pets.summon(mage, 'summoned water elemental', 60);
    assert.equal(pets.slotsOf(water), 3);
  });

  test('a pet takes what its kind eats, and one whose kind does not say takes any ordinary food', async () => {
    const s = scene();
    s.scripts.builtin(creature('test hound', { ...BEAST, name: 'a test hound', eats: ['meat'] }));
    s.scripts.builtin(
      creature('test wyrm', { ...BEAST, name: 'a test wyrm', eats: ['meat', 'gold'] }),
    );
    s.scripts.builtin(creature('test glutton', { ...BEAST, name: 'a test glutton' }));
    await s.scripts.load(null);
    const pets = s.world.services.get('pets') as unknown as PetsMore;
    const master = s.person(1, 'Master', 30, 30);
    const made = (kind: string, y: number) =>
      s.scripts.being(s.npcs.spawn(kind, { map: 0, x: 31, y, z: 0 }, 0)!);
    const [hound, wyrm, glutton] = [
      made('testhound', 30),
      made('testwyrm', 31),
      made('testglutton', 32),
    ];
    const thing = (graphic: number) => s.scripts.thing(s.give(master, graphic, 1));
    const [ribs, apple, gold] = [thing(0x09f1), thing(0x09d0), thing(0x0eed)];
    assert.deepEqual(
      [pets.eats(hound, ribs), pets.eats(hound, apple), pets.eats(hound, gold)],
      [true, false, false],
    );
    assert.deepEqual([pets.eats(wyrm, ribs), pets.eats(wyrm, gold)], [true, true]);
    assert.deepEqual(
      [pets.eats(glutton, ribs), pets.eats(glutton, apple), pets.eats(glutton, gold)],
      [true, true, false],
    );
  });

  test('a pet let go leaves what it carried on the ground', async () => {
    const s = scene();
    s.scripts.builtin(
      creature('test packer', { ...BEAST, name: 'a test packer', packAnimal: true }),
    );
    await s.scripts.load(null);
    const pets = s.world.services.get('pets') as unknown as PetsMore;
    const master = s.scripts.being(s.person(1, 'Master', 30, 30));
    const horse = s.scripts.being(s.npcs.spawn('testpacker', { map: 0, x: 31, y: 30, z: 0 }, 0)!);
    pets.adopt(horse, master);
    const carried = horse.pack?.add(0x09f1, 3);
    assert.ok(carried, 'a pack horse has a pack');
    pets.release(horse, 'released');
    assert.equal(horse.pack?.contents().length ?? 0, 0);
    assert.ok(
      s.world.items.at(0, 31, 30).some((item) => item.serial === carried.serial),
      'on the ground where it stood',
    );
  });

  test("a friend's words move a pet, and nothing else of theirs does", () => {
    const s = scene();
    const pets = s.world.services.get('pets') as unknown as PetsMore;
    const master = s.person(1, 'Master', 30, 30);
    const friend = s.person(2, 'Friend', 30, 31);
    const horse = s.scripts.being(s.npcs.spawn('horse', { map: 0, x: 31, y: 30, z: 0 }, 0)!);
    pets.adopt(horse, s.scripts.being(master));
    const service = horse.data['service'] as { friends?: number[]; target?: number };
    s.say(friend, 'all stay');
    assert.equal(pets.orderOf(horse), 'follow', 'a stranger is not heard');
    service.friends = [friend.serial];
    withLuck(0, () => s.say(friend, 'all stay'));
    assert.equal(pets.orderOf(horse), 'stay');
    withLuck(0, () => s.say(friend, 'all follow me'));
    assert.deepEqual([pets.orderOf(horse), service.target], ['follow', friend.serial]);
    withLuck(0, () => s.say(friend, 'all guard me'));
    assert.equal(pets.orderOf(horse), 'follow', "guarding is its master's to ask");
    withLuck(0, () => s.say(master, 'all follow me'));
    assert.deepEqual([pets.orderOf(horse), service.target], ['follow', undefined]);
  });

  test('the young and the old give each other no pets', () => {
    const s = scene();
    const pets = s.world.services.get('pets') as unknown as PetsMore;
    const young = s.person(1, 'Young', 30, 30);
    const old = s.person(2, 'Old', 30, 31);
    s.scripts.being(young).save('young', true);
    const horse = s.scripts.being(s.npcs.spawn('horse', { map: 0, x: 31, y: 30, z: 0 }, 0)!);
    pets.adopt(horse, s.scripts.being(young));
    pets.transfer(horse, s.scripts.being(young), s.scripts.being(old));
    assert.equal(s.clilocs(young).at(-1), 502051);
    assert.equal(horse.masterSerial, young.serial);
  });

  test('a pet in a fight is not given away, though its blows are counted as its master’s', () => {
    const s = scene();
    const pets = s.world.services.get('pets') as unknown as PetsMore;
    const owner = s.person(1, 'Owner', 30, 30);
    const other = s.person(2, 'Other', 30, 31);
    const horse = s.scripts.being(s.npcs.spawn('horse', { map: 0, x: 31, y: 30, z: 0 }, 0)!);
    const rat = s.scripts.being(s.npcs.spawn('rabbit', { map: 0, x: 32, y: 30, z: 0 }, 0)!);
    pets.adopt(horse, s.scripts.being(owner));
    horse.attack(rat);
    pets.transfer(horse, s.scripts.being(owner), s.scripts.being(other));
    assert.equal(
      s.told(owner).at(-1),
      'You may not transfer a pet that has recently been in combat.',
    );
    assert.equal(horse.masterSerial, owner.serial);
    // Its blows land, and it is called off: the fight is still its own for a while after.
    withLuck(0, () => s.clock.advance(5_000));
    assert.ok(horse.quarrels.aggressed.has(rat.serial), 'the horse struck the rabbit');
    horse.stopFighting();
    pets.transfer(horse, s.scripts.being(owner), s.scripts.being(other));
    assert.equal(
      s.told(owner).at(-1),
      'You may not transfer a pet that has recently been in combat.',
    );
    assert.equal(horse.masterSerial, owner.serial);
  });

  test("a creature that sends back the summoned does not once it is someone's", async () => {
    const s = scene();
    s.scripts.builtin(creature('test drake', { ...BEAST, name: 'a test drake', dispels: true }));
    await s.scripts.load(null);
    const pets = s.world.services.get('pets') as unknown as PetsMore;
    const mage = s.scripts.being(s.person(1, 'Mage', 30, 30));
    const tamer = s.scripts.being(s.person(2, 'Tamer', 36, 30));
    const drake = s.scripts.being(s.npcs.spawn('testdrake', { map: 0, x: 33, y: 30, z: 0 }, 0)!);
    pets.adopt(drake, tamer);
    const daemon = pets.summon(mage, 'summoned daemon', 600);
    s.scripts.engine.adjusted('damage', daemon, drake, 1);
    s.clock.advance(100);
    assert.equal(daemon.gone, false, 'a tamed one sends nothing back');
    pets.release(drake, 'released');
    s.scripts.engine.adjusted('damage', daemon, drake, 1);
    s.clock.advance(100);
    assert.equal(daemon.gone, true, 'its own again, it does');
  });

  test('a unicorn carries only a woman, a ki-rin only a man', async () => {
    const s = scene();
    s.scripts.builtin(
      creature('unicorn', { ...BEAST, name: 'a unicorn', bodies: [0x7a], ridable: true }),
    );
    s.scripts.builtin(
      creature('kirin', { ...BEAST, name: 'a ki-rin', bodies: [0x84], ridable: true }),
    );
    await s.scripts.load(null);
    const pets = s.world.services.get('pets') as unknown as PetsMore;
    const mounts = s.world.services.get('mounts') as unknown as Mounts;
    const man = s.person(1, 'Man', 30, 30);
    man.female = false;
    const rider = s.scripts.being(man);
    const unicorn = s.scripts.being(s.npcs.spawn('unicorn', { map: 0, x: 31, y: 30, z: 0 }, 0)!);
    const kirin = s.scripts.being(s.npcs.spawn('kirin', { map: 0, x: 30, y: 31, z: 0 }, 0)!);
    pets.adopt(unicorn, rider);
    pets.adopt(kirin, rider);
    assert.equal(mounts.ride(rider, unicorn), 'refused (1042318)');
    assert.equal(mounts.ride(rider, kirin), undefined);
  });

  test("Endless Journey's training: the ki-rin may learn Battle Defense and the vollem be trained, and not before", () => {
    const order = ['tol', 'ej'];
    const at = (era: string) => (asked: string) => order.indexOf(asked) <= order.indexOf(era);
    const kirin = TRAINING['kirin']!;
    assert.equal(definitionIn(kirin, at('tol')).magical.includes('battle defense'), false);
    assert.equal(definitionIn(kirin, at('ej')).magical.includes('battle defense'), true);
    const vollem = TRAINING['vollem']!;
    assert.deepEqual(definitionIn(vollem, at('tol')).slots, [3, 5]);
    assert.deepEqual(definitionIn(vollem, at('ej')).slots, [2, 5]);
    assert.ok(definitionIn(vollem, at('ej')).moves.length > 0);
    // The windrunner's most slots are three before Endless Journey, four from it.
    assert.deepEqual(definitionIn(TRAINING['windrunner']!, at('tol')).slots, [2, 3]);
    assert.deepEqual(definitionIn(TRAINING['windrunner']!, at('ej')).slots, [2, 4]);
    assert.deepEqual(CREATURE_MOVES['frostmite'], { moves: ['ColdWind'], since: 'tol' });
  });
});
