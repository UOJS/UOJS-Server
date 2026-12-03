import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { drop, lift } from '../src/world/inventory.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { scene, withLuck } from './support/scene.ts';

const skillId = (name: string): number => SKILL_NAMES.indexOf(name);
const TAMING = skillId('Animal Taming');
const LORE = skillId('Animal Lore');
const MAGERY = skillId('Magery');
const CORPSE = 0x2006,
  MEAT = 0x09f1,
  DAGGER = 0x0f52;
const SPELL = {
  bladeSpirits: 33,
  summonCreature: 40,
  dispel: 41,
  massDispel: 54,
  earthElemental: 62,
  summonDaemon: 61,
};

describe('pets', () => {
  test("a system's numbers reach the others as well as its doings: a tamer with full hands tames no more", () => {
    const s = scene();
    // What a system offers that is not something to ask of it, such as how many hands anyone has, is offered too.
    const pets = s.world.services.get('pets') as { hands: number; handsFull(who: unknown): number };
    assert.equal(pets.hands, 5);
    const tamer = s.person(1, 'Tamer', 30, 30, { [TAMING]: 100 });
    const pack = s.scripts.being(tamer);
    // Five hands full of summoned daemons' worth: one daemon takes four, a horse would make six.
    (
      s.world.services.get('pets') as unknown as {
        summon(c: unknown, k: string, s: number): unknown;
      }
    ).summon(pack, 'summoned daemon', 600);
    assert.ok(pets.handsFull(pack) >= 4);
    const horse = s.npcs.spawn('horse', { map: 0, x: 31, y: 30, z: 0 }, 0);
    assert.ok(horse);
    withLuck(0, () => {
      s.skills.use(tamer, TAMING);
      s.pick(tamer, horse);
      s.clock.advance(15_000);
    });
    assert.equal(horse.npc?.master, undefined, 'not tamed');
    assert.equal(s.clilocs(tamer).at(-1), 1049611); // You have too many followers to tame that creature.
  });

  test('an animal is tamed by talking to it, by one with the skill, who must stay close', () => {
    const s = scene();
    const tamer = s.person(1, 'Tamer', 30, 30, { [TAMING]: 100 });
    const novice = s.person(2, 'Novice', 30, 31);
    const spawner = s.world.addSpawner({
      kind: 'horse',
      count: 1,
      map: 0,
      x: 31,
      y: 30,
      z: 0,
      range: 0,
      respawnSeconds: 5,
    });
    s.clock.advance(1100);
    const horse = s.creatureNear(tamer);
    assert.ok(horse?.npc && horse.npc.spawner === spawner.id);

    // A horse takes more than a novice has; a rabbit does not, but that is another animal.
    s.skills.use(novice, TAMING);
    s.pick(novice, horse);
    assert.equal(s.clilocs(novice).at(-1), 502806); // You have no chance of taming this creature.
    s.clock.advance(11_000);
    s.skills.use(novice, TAMING);
    s.pick(novice, novice);
    assert.equal(s.clilocs(novice).at(-1), 502469); // That being cannot be tamed.

    // Walking off in the middle of it ends it.
    withLuck(0, () => {
      s.skills.use(tamer, TAMING);
      s.pick(tamer, horse);
      s.clock.advance(4000);
      s.world.relocate(tamer, { x: 40, y: 30, z: 0 });
      s.clock.advance(4000);
    });
    assert.equal(s.clilocs(tamer).at(-1), 502795); // You are too far away to continue taming.
    assert.equal(horse.npc.master, undefined);

    // Staying put, with the dice kind: three sweet nothings, and it is theirs.
    s.world.relocate(tamer, { x: 30, y: 30, z: 0 });
    s.world.relocate(horse, { x: 31, y: 30, z: 0 });
    s.clock.advance(10_000);
    withLuck(0, () => {
      s.skills.use(tamer, TAMING);
      s.pick(tamer, horse);
      s.clock.advance(13_000);
    });
    assert.equal(s.clilocs(tamer).at(-1), 502799); // It seems to accept you as master.
    assert.deepEqual([horse.npc.master, horse.npc.spawner], [1, undefined]);
    assert.deepEqual(
      s.events
        .filter((e) => e.type === 'pet.tamed')
        .map((e) => (e.data['master'] as { name: string }).name),
      ['Tamer'],
    );
    // It is seen as its master is: innocent, and nobody's to strike without it being a crime.
    assert.deepEqual(
      [s.world.law.notoriety(tamer, horse), s.world.law.notoriety(novice, horse)],
      [1, 1],
    );

    // Nobody tames what has a master; and its spawner, which no longer counts it, makes another.
    s.skills.use(novice, TAMING);
    s.clock.advance(11_000);
    s.skills.use(novice, TAMING);
    s.pick(novice, horse);
    assert.equal(s.clilocs(novice).at(-1), 502804); // That animal looks tame already.
    s.clock.advance(8000);
    assert.equal([...s.npcs.npcs].filter((npc) => npc.npc?.kind === 'horse').length, 2);

    // Animal Lore tells whose it is and how it feels.
    const sage = s.person(3, 'Sage', 30, 29, { [LORE]: 100 });
    s.skills.use(sage, LORE);
    s.pick(sage, horse);
    assert.deepEqual(s.told(sage).slice(-2), [
      'a horse is in perfect health.',
      "It is tame, and Tamer's. It looks wonderfully happy.",
    ]);
  });

  test('a pet does as its master says: follow, stay, come, kill, guard, and by name release', () => {
    const s = scene();
    const master = s.person(1, 'Master', 30, 30);
    const stranger = s.person(2, 'Stranger', 30, 34);
    const horse = s.npcs.spawn('horse', { map: 0, x: 31, y: 30, z: 0 });
    assert.ok(horse?.npc);
    s.scripts.being(horse).rename('Dobbin');
    s.pets().adopt(s.scripts.being(horse), s.scripts.being(master));
    const apart = (): number =>
      Math.max(Math.abs(horse.x - master.x), Math.abs(horse.y - master.y));

    // It keeps to its master's heel.
    s.world.relocate(master, { x: 40, y: 36, z: 0 });
    s.clock.advance(6000);
    assert.ok(apart() <= 2, `left ${apart()} behind`);

    // A stranger's words are nothing to it.
    s.say(stranger, 'all stay');
    s.world.relocate(master, { x: 34, y: 30, z: 0 });
    s.clock.advance(6000);
    assert.ok(apart() <= 2);

    // Told to stay, it stays; told to come, it comes and stays there.
    s.say(master, 'all stay');
    const [x, y] = [horse.x, horse.y];
    s.world.relocate(master, { x: 44, y: 30, z: 0 });
    s.clock.advance(6000);
    assert.deepEqual([horse.x, horse.y], [x, y]);
    s.say(master, 'Dobbin come');
    s.clock.advance(8000);
    assert.equal(apart(), 1);
    s.world.relocate(master, { x: 44, y: 36, z: 0 });
    s.clock.advance(4000);
    assert.equal(apart() > 2, true, 'having come, it waits where it came to');

    // Told to kill, it asks whom, goes for them, and comes back to heel when it is done.
    s.say(master, 'all follow me');
    const cow = s.npcs.spawn('cow', { map: 0, x: 47, y: 36, z: 0 }, 0);
    assert.ok(cow);
    s.say(master, 'all kill');
    s.pick(master, cow);
    s.clock.advance(1000);
    assert.equal(horse.combatant, cow);
    s.combat.kill(cow);
    s.clock.advance(6000);
    assert.equal(horse.combatant, undefined);
    assert.ok(apart() <= 2, 'it did not come back to heel');

    // Set on someone who has done nothing, the crime is the master's.
    s.say(master, 'all kill');
    s.pick(master, stranger);
    s.world.relocate(stranger, { x: horse.x + 1, y: horse.y, z: 0 });
    s.clock.advance(3000);
    assert.equal(master.criminal, true);
    s.say(master, 'all stop');
    assert.equal(horse.combatant, undefined);
    s.combat.stop(stranger);

    // On guard, whoever goes for its master is its to deal with.
    s.say(master, 'all guard me');
    s.world.relocate(stranger, { x: master.x + 1, y: master.y, z: 0 });
    stranger.warMode = true;
    s.combat.attack(stranger, master);
    s.clock.advance(3000);
    assert.equal(horse.combatant, stranger);
    s.combat.stop(stranger);

    // Only by name is one let go, and then it is its own.
    s.say(master, 'all release');
    assert.equal(horse.npc.master, 1);
    // The game asks first (cliloc 1046257): CANCEL keeps it, CONTINUE lets it go.
    const pressRelease = (button: number): void => {
      const found = [...master.gumps.entries()].at(-1);
      assert.ok(found, 'no release window');
      s.answer(master, found[0], found[1].typeId, button);
    };
    withLuck(0, () => s.say(master, 'dobbin release'));
    pressRelease(2);
    assert.equal(horse.npc.master, 1);
    withLuck(0, () => s.say(master, 'dobbin release'));
    pressRelease(1);
    assert.equal(horse.npc.master, undefined);
    assert.equal(s.told(master).at(-1), 'Dobbin is released, and is its own again.');
    assert.deepEqual(
      s.events.filter((e) => e.type === 'pet.released').map((e) => e.data['why']),
      ['released'],
    );
    assert.equal(s.pets().petsOf(s.scripts.being(master)).length, 0);
  });

  test('a great beast may ignore its master, and one left hungry goes wild; feeding keeps it', () => {
    const s = scene();
    const master = s.person(1, 'Master', 30, 30, { [TAMING]: 90, [LORE]: 95 });
    const stranger = s.person(2, 'Stranger', 31, 31);
    const mare = s.npcs.spawn('nightmare', { map: 0, x: 31, y: 30, z: 0 });
    assert.ok(mare?.npc);
    const pet = s.scripts.being(mare);
    s.pets().adopt(pet, s.scripts.being(master));
    assert.equal(s.pets().handsFull(s.scripts.being(master)), 2);
    const service = pet.data['service'] as { order: string; loyalty: number; hungry: number };

    // A little short of the skill it takes, one time in five at best.
    withLuck(0.5, () => s.say(master, 'all stay'));
    assert.deepEqual([service.order, service.loyalty], ['follow', 97]);
    withLuck(0.1, () => s.say(master, 'all stay'));
    assert.deepEqual([service.order, service.loyalty], ['stay', 98]);

    // It eats from its master's hand and no other, and is the happier for it.
    const meat = s.give(stranger, MEAT, 2);
    lift(s.world, stranger, meat.serial, 1);
    drop(s.world, stranger, stranger.holding?.item.serial ?? 0, 0, 0, 0, mare.serial);
    assert.equal(s.told(stranger).at(-1), "It will not eat from a stranger's hand.");
    assert.equal(
      s.world.items
        .childrenOf(s.world.items.equippedOn(2, 21)?.serial ?? 0)
        .filter((i) => i.itemId === MEAT)
        .reduce((sum, i) => sum + i.amount, 0),
      2,
    );
    const mine = s.give(master, MEAT, 3);
    lift(s.world, master, mine.serial, 3);
    withLuck(0, () =>
      drop(s.world, master, master.holding?.item.serial ?? 0, 0, 0, 0, mare.serial),
    );
    // It eats all it is given, as the game has it.
    assert.deepEqual(
      [service.loyalty, s.world.items.get(mine.serial) === undefined, s.clilocs(master).at(-1)],
      [100, true, 502060],
    );
    // A dagger is not food.
    const dagger = s.give(master, DAGGER);
    lift(s.world, master, dagger.serial, 1);
    drop(s.world, master, dagger.serial, 0, 0, 0, mare.serial);
    assert.ok(s.world.items.get(dagger.serial), 'it ate a dagger');

    // An hour of its master's company with nothing to eat costs it a tenth of its goodwill; at the end of that it is gone.
    service.hungry = 3540;
    s.clock.advance(61_000);
    assert.deepEqual([service.loyalty, s.pets().mood(pet)], [90, 'extremely happy']);
    service.loyalty = 10;
    service.hungry = 3540;
    s.clock.advance(61_000);
    assert.equal(mare.npc.master, undefined);
    assert.deepEqual(
      s.events.filter((e) => e.type === 'pet.released').map((e) => e.data['why']),
      ['wild'],
    );
  });

  test('pets are kept between restarts, where they were and as they were, until they die', async () => {
    const s = scene();
    await s.scripts.load(null);
    const master = s.person(1, 'Master', 30, 30);
    const horse = s.npcs.spawn('horse', { map: 0, x: 33, y: 30, z: 0 });
    assert.ok(horse?.npc);
    s.scripts.being(horse).rename('Dobbin');
    s.pets().adopt(s.scripts.being(horse), s.scripts.being(master));
    s.say(master, 'all stay');
    s.combat.setHits(horse, 12);
    s.clock.advance(31_000);
    const hits = horse.hits;
    // It is saved with the world, as every creature is: this system keeps nothing of its own for it.
    assert.equal(s.world.scriptData.get('pets')?.get('pets'), undefined);

    // The server stops and starts: the same creature is back, under its own serial, its master's still.
    const again = s.restart();
    await again.scripts.load(null);
    const ours = (): (typeof horse)[] =>
      [...again.npcs.npcs].filter((npc) => npc.npc?.master === 1);
    assert.equal(ours().length, 1, 'one, not two');
    const back = ours()[0]!;
    assert.equal(back.serial, horse.serial);
    assert.deepEqual(
      [back.name, back.x, back.y, back.hits, back.body],
      ['Dobbin', 33, 30, hits, horse.body],
    );
    assert.equal(again.pets().mood(again.scripts.being(back)), 'wonderfully happy');
    const known = again.world.services.get('pets') as unknown as {
      orderOf(pet: unknown): string | undefined;
    };
    assert.equal(known.orderOf(again.scripts.being(back)), 'stay');
    assert.equal(again.pets().handsFull(again.scripts.being(again.enter(1))), 1);
    // Reading the scripts again with it in the world makes no second one.
    await again.scripts.load();
    assert.equal(ours().length, 1);

    // Dead, it is gone, and does not come back.
    again.combat.kill(back);
    assert.equal(again.told(again.world.mobiles.get(1)!).at(-1), 'Dobbin has died.');
    assert.deepEqual(again.events.filter((e) => e.type === 'pet.died').length, 1);
    const third = again.restart();
    await third.scripts.load(null);
    assert.equal([...third.npcs.npcs].filter((npc) => npc.npc?.master === 1).length, 0);
  });

  test('pets kept by the system from before creatures were saved are put back once, and then saved with the world', async () => {
    const s = scene();
    await s.scripts.load(null);
    s.person(1, 'Master', 30, 30);
    const kept = {
      kind: 'horse',
      name: 'Dobbin',
      body: 0xc8,
      owner: 1,
      map: 0,
      x: 33,
      y: 30,
      z: 0,
      hits: 9,
      loyalty: 100,
      order: 'stay',
    };
    s.world.setScriptData('pets', 'pets', { 7: kept });
    await s.scripts.load(null);
    const ours = (scene_: typeof s) => [...scene_.npcs.npcs].filter((npc) => npc.npc?.master === 1);
    assert.equal(ours(s).length, 1);
    const made = ours(s)[0]!;
    assert.deepEqual([made.name, made.x, made.hits], ['Dobbin', 33, 9]);
    const known = s.world.services.get('pets') as unknown as {
      idOf(pet: unknown): number | undefined;
    };
    assert.equal(known.idOf(s.scripts.being(made)), 7);
    assert.equal(
      s.world.scriptData.get('pets')?.get('pets'),
      undefined,
      'the old record is done with',
    );
    const again = s.restart();
    await again.scripts.load(null);
    assert.equal(ours(again).length, 1, 'back once, with the world');
    assert.equal(ours(again)[0]!.serial, made.serial);
  });
});

describe('summoning', () => {
  test('what is summoned serves its summoner for a while, takes up their hands, and leaves no body', () => {
    const s = scene();
    const mage = s.person(1, 'Mage', 30, 30, { [MAGERY]: 120 });
    assert.deepEqual(s.cast(mage, SPELL.earthElemental), []);
    const elemental = s.creatureNear(mage, 2);
    assert.ok(elemental?.npc);
    assert.deepEqual(
      [elemental.npc.kind, elemental.npc.master, elemental.npc.summoned, elemental.name],
      ['summonedearthelemental', 1, true, 'an earth elemental'],
    );
    assert.equal(s.pets().handsFull(s.scripts.being(mage)), 2);

    // It guards: whatever goes for its summoner is its to deal with.
    const orc = s.npcs.spawn('orc', { map: 0, x: 33, y: 30, z: 0 }, 0);
    assert.ok(orc);
    s.clock.advance(4000);
    assert.ok(orc.combatant === mage || orc.combatant === elemental);
    assert.equal(elemental.combatant, orc);

    // A daemon is four hands, and with two full there are not four left. Nothing is spent on finding that out.
    const mana = (mage.mana = mage.manaMax);
    s.clock.advance(800);
    s.magic.cast(mage, SPELL.summonDaemon);
    assert.deepEqual(
      [s.told(mage).at(-1), mage.mana],
      ['You have too many followers to summon that creature.', mana],
    );

    // Killed, it is simply gone: no body, nothing to loot.
    s.combat.kill(elemental);
    assert.equal(s.world.mobiles.has(elemental.serial), false);
    assert.equal(
      s.world.items.at(0, elemental.x, elemental.y).filter((item) => item.itemId === CORPSE).length,
      0,
    );
    assert.equal(s.pets().handsFull(s.scripts.being(mage)), 0);

    // Left alone, one lasts four seconds for each point of Magery (eight minutes, here) and then goes.
    s.combat.kill(orc);
    s.cast(mage, SPELL.summonCreature);
    const beast = [...s.npcs.npcs].find((npc) => npc.npc?.master === 1);
    assert.ok(beast?.npc?.summoned);
    s.clock.advance(470_000);
    assert.equal(s.world.mobiles.has(beast.serial), true);
    s.clock.advance(12_000);
    assert.equal(s.world.mobiles.has(beast.serial), false);
  });

  test('blade spirits serve nobody, and Dispel sends back what was summoned', () => {
    const s = scene();
    const mage = s.person(1, 'Mage', 30, 30, { [MAGERY]: 120 });
    // A horse is not something to dispel.
    const horse = s.npcs.spawn('horse', { map: 0, x: 30, y: 33, z: 0 }, 0);
    assert.ok(horse);
    assert.deepEqual(s.cast(mage, SPELL.dispel, horse), ['That cannot be dispelled.']);
    s.world.relocate(horse, { x: 30, y: 45, z: 0 });

    // Before Age of Shadows, Blade Spirits takes six seconds more than its circle's (ServUO): longer than the quick cast waits.
    s.clock.advance(800);
    s.magic.cast(mage, SPELL.bladeSpirits);
    for (let waited = 0; waited < 10_000 && !mage.targetRequest; waited += 50) s.clock.advance(50);
    assert.ok(mage.targetRequest, 'ready within ten seconds');
    s.pick(mage, { x: 33, y: 30 });
    const spirit = [...s.npcs.npcs].find((npc) => npc.npc?.kind === 'bladespirits');
    assert.ok(spirit?.npc);
    assert.deepEqual(
      [spirit.x, spirit.y, spirit.npc.master, spirit.npc.summoned],
      [33, 30, undefined, true],
    );
    // The nearest thing alive is the one who called it.
    s.clock.advance(3000);
    assert.equal(spirit.combatant, mage);

    // A ward keeps its blades from breaking the spell that sends it back.
    mage.protection = 100;
    // With such Magery against blade spirits it cannot fail; against a daemon it is no better than even, and this time it is not.
    // (A blow that lands as the cursor comes up takes the cursor away, so it may take a second try.)
    for (let tries = 0; tries < 5 && s.world.mobiles.has(spirit.serial); tries++) {
      s.combat.setHits(mage, mage.hitsMax);
      withLuck(0.99, () => s.cast(mage, SPELL.dispel, spirit));
    }
    assert.equal(s.world.mobiles.has(spirit.serial), false);

    s.combat.setHits(mage, mage.hitsMax);
    s.cast(mage, SPELL.summonDaemon);
    const daemon = [...s.npcs.npcs].find((npc) => npc.npc?.kind === 'summoneddaemon');
    assert.ok(daemon);
    assert.deepEqual(
      withLuck(0.99, () => s.cast(mage, SPELL.dispel, daemon)),
      ['The creature resisted the attempt to dispel it!'],
    );
    assert.equal(s.world.mobiles.has(daemon.serial), true);
    // Mass Dispel tries everything summoned about a spot.
    withLuck(0, () => s.cast(mage, SPELL.massDispel, { x: daemon.x, y: daemon.y }));
    assert.equal(s.world.mobiles.has(daemon.serial), false);
    assert.equal(s.world.mobiles.has(horse.serial), true);
  });
});
