import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being } from '../src/scripting/index.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { scene, withLuck } from './support/scene.ts';
import { testTerrain } from './support/terrain.ts';

const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const CORPSE = 0x2006;
const GOLD = 0x0eed;

async function world() {
  const s = scene();
  const terrain = testTerrain();
  s.world.tileData = terrain.data;
  s.world.map(0).tiles = terrain.tiles;
  await s.scripts.load(null);
  return s;
}

type Scene = Awaited<ReturnType<typeof world>>;
const being = (s: Scene, mobile: Mobile): Being => s.scripts.being(mobile);
const goldIn = (s: Scene, mobile: Mobile): number =>
  s.world.items
    .childrenOf(s.world.items.equippedOn(mobile.serial, 21)!.serial)
    .filter((item) => item.itemId === GOLD)
    .reduce((sum, item) => sum + item.amount, 0);

describe('begging', () => {
  test('a shopkeeper pities a beggar: a tenth of the purse, at most ten gold, and karma lost', async () => {
    const s = await world();
    const beggar = s.person(1, 'Beggar', 10, 10, { [skill('Begging')]: 100 });
    const shop = s.npcs.spawn('provisioner', { map: 0, x: 11, y: 10, z: 0 }, 0)!;
    assert.ok(shop);
    withLuck(0, () => {
      s.skills.use(beggar, skill('Begging'));
      assert.ok(s.clilocs(beggar).includes(500397), 'To whom do you wish to grovel?');
      s.pick(beggar, shop);
      s.clock.advance(2_100);
    });
    assert.ok(s.clilocs(beggar).includes(500405), 'I feel sorry for thee...');
    assert.equal(goldIn(s, beggar), 10);
    assert.equal(being(s, beggar).saved['karma'], -40);
    // A hundred in the purse (the luck rolled the least), ten of it given.
    assert.equal(being(s, shop).data['purse'], 90);
    // What is given is not there when the body is searched.
    s.combat.kill(shop, beggar);
    const body = [...s.world.items.inRange(0, 11, 10, 0)].find((item) => item.itemId === CORPSE);
    if (body)
      assert.equal(
        s.world.items
          .childrenOf(body.serial)
          .filter((item) => item.itemId === GOLD)
          .reduce((sum, item) => sum + item.amount, 0),
        90,
      );
  });

  test('players, beasts, the far off and the untrustworthy give nothing', async () => {
    const s = await world();
    const beggar = s.person(1, 'Beggar', 10, 10, { [skill('Begging')]: 100 });
    const other = s.person(2, 'Other', 11, 10);
    const rabbit = s.npcs.spawn('rabbit', { map: 0, x: 10, y: 11, z: 0 }, 0)!;
    const shop = s.npcs.spawn('provisioner', { map: 0, x: 15, y: 10, z: 0 }, 0)!;
    const ask = (at: Mobile): number | undefined => {
      beggar.nextSkillAt = 0;
      s.skills.use(beggar, skill('Begging'));
      s.pick(beggar, at);
      return s.clilocs(beggar).at(-1);
    };
    assert.equal(ask(other), 500398, 'Perhaps just asking would work better.');
    assert.equal(ask(rabbit), 500399, 'There is little chance of getting money from that!');
    assert.equal(ask(shop), shop.female ? 500402 : 500401, 'You are too far away to beg');
    // Nothing came of it, so the skill may be used again at once.
    assert.ok(beggar.nextSkillAt <= s.loop.now());
    being(s, beggar).save('karma', -8000);
    s.world.relocate(shop, { x: 11, y: 11, z: 0 });
    withLuck(0, () => {
      ask(shop);
      s.clock.advance(2_100);
    });
    assert.equal(
      s.clilocs(beggar).at(-1),
      500406,
      'Thou dost not look trustworthy... no gold for thee today!',
    );
    assert.equal(goldIn(s, beggar), 0);
  });
});

describe('herding', () => {
  test('a crook sends an animal walking where the shepherd clicks', async () => {
    const s = await world();
    const shepherd = s.person(1, 'Shepherd', 10, 20, { [skill('Herding')]: 100 });
    const rabbit = s.npcs.spawn('rabbit', { map: 0, x: 12, y: 20, z: 0 }, 0)!;
    const crook = s.give(shepherd, 0x0e81);
    s.scripts.use(shepherd, crook);
    assert.equal(s.clilocs(shepherd).at(-1), 502464, 'Target the animal you wish to herd.');
    s.pick(shepherd, rabbit);
    assert.equal(s.clilocs(shepherd).at(-1), 502475, 'Click where you wish the animal to go.');
    withLuck(0, () => s.pick(shepherd, { x: 18, y: 20 }));
    assert.ok(s.clilocs(shepherd).includes(502471), "That wasn't even challenging.");
    assert.equal(
      s.clilocs(shepherd).at(-1),
      502479,
      'The animal walks where it was instructed to.',
    );
    // A step every three tenths of a second until it is there; then it is its own again (and wanders back towards home).
    let furthest = rabbit.x;
    for (
      let waited = 0;
      waited < 4_000 && being(s, rabbit).data['herd'] !== undefined;
      waited += 100
    ) {
      withLuck(0.5, () => s.clock.advance(100));
      furthest = Math.max(furthest, rabbit.x);
    }
    assert.equal(furthest, 18, 'the rabbit walked to where it was sent');
    assert.equal(being(s, rabbit).data['herd'], undefined, 'and stopped there');
  });

  test('a tame animal, a person and an untamable creature are not herded', async () => {
    const s = await world();
    const shepherd = s.person(1, 'Shepherd', 10, 20, { [skill('Herding')]: 100 });
    const other = s.person(2, 'Other', 11, 20);
    const pet = s.npcs.spawn('rabbit', { map: 0, x: 12, y: 20, z: 0 }, 0)!;
    s.pets().adopt(s.scripts.being(pet) as never, being(s, shepherd));
    const skeleton = s.npcs.spawn('skeleton', { map: 0, x: 12, y: 21, z: 0 }, 0)!;
    const crook = s.give(shepherd, 0x0e81);
    const herd = (what: Mobile): number | undefined => {
      s.scripts.use(shepherd, crook);
      s.pick(shepherd, what);
      return s.clilocs(shepherd).at(-1);
    };
    assert.equal(herd(pet), 502467, 'That animal looks tame already.');
    assert.equal(herd(other), 502472, "You don't seem to be able to persuade that to move.");
    assert.equal(herd(skeleton), 502468, 'That is not a herdable animal.');
  });
});

describe('forensic evaluation', () => {
  test('a body tells who killed its owner and who disturbed it, and who read it first', async () => {
    const s = await world();
    const detective = s.person(1, 'Holmes', 10, 10, { [skill('Forensic Evaluation')]: 100 });
    const second = s.person(2, 'Watson', 10, 11, { [skill('Forensic Evaluation')]: 100 });
    const victim = s.person(3, 'Victim', 12, 10);
    const murderer = s.person(4, 'Moriarty', 13, 10);
    const looter = s.person(5, 'Looter', 12, 11);
    s.give(victim, 0x0f0c);
    s.scripts.engine.harmed(being(s, murderer), being(s, victim));
    s.combat.kill(victim, murderer);
    const corpse = [...s.world.corpses.values()][0];
    assert.ok(corpse);
    const body = s.world.items.get(corpse.serial)!;
    const inside = s.world.items.childrenOf(body.serial)[0]!;
    s.world.itemHandled?.(looter, inside, 'lift', body);
    s.world.itemHandled?.(looter, inside, 'use', body);
    withLuck(0, () => {
      s.skills.use(detective, skill('Forensic Evaluation'));
      assert.equal(s.clilocs(detective).at(-1), 501000, 'Show me the crime.');
      s.pick(detective, body);
    });
    const told = s.clilocs(detective);
    assert.ok(told.includes(1042751), 'This person was killed by ~1_KILLER_NAME~');
    assert.ok(told.includes(1042752), 'This body has been disturbed by ~1_PLAYER_NAMES~');
    assert.deepEqual(s.scripts.thing(body).data['looters'], [{ serial: 5, name: 'Looter' }]);
    assert.deepEqual(s.scripts.thing(body).data['killer'], { serial: 4, name: 'Moriarty' });
    withLuck(0, () => {
      s.skills.use(second, skill('Forensic Evaluation'));
      s.pick(second, body);
    });
    assert.ok(
      s.clilocs(second).includes(1042750),
      'The forensicist ~1_NAME~ has already discovered that:',
    );
  });

  test('a picked lock names its picker, a thief is known, and too little skill notices nothing', async () => {
    const s = await world();
    const detective = s.person(1, 'Holmes', 10, 10, { [skill('Forensic Evaluation')]: 100 });
    const picker = s.person(2, 'Picker', 11, 10, { [skill('Lockpicking')]: 100 });
    const novice = s.person(3, 'Novice', 10, 11, { [skill('Forensic Evaluation')]: 20 });
    const chest = s.world.items.create(0x0e40, { kind: 'world', map: 0, x: 11, y: 11, z: 0 });
    const locks = s.world.services.get('locks') as unknown as {
      lock(chest: unknown, strength: number): void;
      pick(chest: unknown, by: Being, tool: unknown): boolean;
    };
    locks.lock(s.scripts.thing(chest), 20);
    const tool = s.give(picker, 0x14fc);
    assert.ok(
      withLuck(0, () =>
        locks.pick(s.scripts.thing(chest), being(s, picker), s.scripts.thing(tool)),
      ),
    );
    withLuck(0, () => {
      s.skills.use(detective, skill('Forensic Evaluation'));
      s.pick(detective, chest);
    });
    assert.equal(s.clilocs(detective).at(-1), 1042749, 'This lock was opened by ~1_PICKER_NAME~');
    being(s, picker).save('npcGuild', 'thief guildmaster');
    detective.nextSkillAt = 0;
    withLuck(0, () => {
      s.skills.use(detective, skill('Forensic Evaluation'));
      s.pick(detective, picker);
    });
    assert.equal(s.clilocs(detective).at(-1), 501004, 'That individual is a thief!');
    s.skills.use(novice, skill('Forensic Evaluation'));
    s.pick(novice, chest);
    assert.equal(s.clilocs(novice).at(-1), 501003, 'You notice nothing unusual.');
  });
});

describe('taste identification', () => {
  test('poison on food is tasted, a potion is known, and people are not tasted', async () => {
    const s = await world();
    const taster = s.person(1, 'Taster', 10, 10, { [skill('Taste Identification')]: 100 });
    const apple = s.give(taster, 0x09d0);
    const poisoned = s.give(taster, 0x0976);
    s.scripts.thing(poisoned).set('poison', 2);
    const potion = s.scripts.createItem('heal potion', {
      kind: 'container',
      parent: s.world.items.equippedOn(taster.serial, 21)!.serial,
      x: 1,
      y: 1,
    })!;
    const taste = (what: Mobile | { serial: number }): number[] => {
      const before = s.clilocs(taster).length;
      taster.nextSkillAt = 0;
      withLuck(0, () => {
        s.skills.use(taster, skill('Taste Identification'));
        s.pick(taster, what as Mobile);
      });
      return s.clilocs(taster).slice(before);
    };
    assert.deepEqual(taste(apple), [502807, 1010600]);
    assert.deepEqual(taste(poisoned), [502807, 1038284]);
    assert.deepEqual(taste(potion), [502807, 502813, 1041314 + 15]);
    assert.deepEqual(taste(taster), [502807, 502816]);
  });
});

describe('spirit speak and the speech of the dead', () => {
  test('before Age of Shadows a ghost moans to the living, unless they are in contact with the netherworld', async () => {
    const s = await world();
    const ghost = s.person(1, 'Ghost', 10, 10);
    const living = s.person(2, 'Living', 11, 10);
    const medium = s.person(3, 'Medium', 12, 10, { [skill('Spirit Speak')]: 100 });
    s.combat.kill(ghost);
    const heard = s.world.garbled?.(ghost, [ghost, living, medium], 'hello there');
    assert.ok(heard);
    assert.match(heard.text, /^[oO]{5} [oO]{5}$/);
    assert.deepEqual(
      [heard.understands(ghost), heard.understands(living), heard.understands(medium)],
      [true, false, false],
    );
    assert.equal(
      s.world.garbled?.(living, [living], 'hello'),
      undefined,
      'the living speak plainly',
    );
    withLuck(0, () => s.skills.use(medium, skill('Spirit Speak')));
    assert.equal(s.clilocs(medium).at(-1), 502444, 'You contact the neitherworld.');
    assert.equal(heard.understands(medium), true);
    s.clock.advance(181_000);
    assert.equal(
      s.clilocs(medium).at(-1),
      502445,
      'You feel your contact with the neitherworld fading.',
    );
    assert.equal(heard.understands(medium), false);
    living.accessLevel = 1;
    assert.equal(heard.understands(living), true, 'staff hear the dead');
  });

  test('from Age of Shadows on a grandmaster near makes a ghost plain, and Spirit Speak heals from a body or from mana', async () => {
    const s = await world();
    s.world.setEra('aos', { by: 't', backup: null });
    await s.scripts.load(null);
    const ghost = s.person(1, 'Ghost', 10, 10);
    const medium = s.person(2, 'Medium', 12, 10, { [skill('Spirit Speak')]: 100 });
    const living = s.person(3, 'Living', 11, 10);
    s.combat.kill(ghost);
    assert.equal(s.world.garbled?.(ghost, [ghost, living, medium], 'hello'), undefined);
    assert.ok(s.world.garbled?.(ghost, [ghost, living], 'hello'));

    medium.hits = 20;
    medium.mana = 50;
    // The ghost's body lies two tiles off: the channelling draws on it, and costs no mana.
    const body = [...s.world.corpses.values()][0]!;
    withLuck(0, () => {
      s.skills.use(medium, skill('Spirit Speak'));
      s.clock.advance(1_100);
    });
    assert.ok(
      s.clilocs(medium).includes(1061287),
      'You channel energy from a nearby corpse to heal your wounds.',
    );
    assert.equal(medium.mana, 50);
    assert.ok(medium.hits > 20);
    assert.equal(s.scripts.thing(s.world.items.get(body.serial)!).data['channeled'], true);
    // That body is spent: the next draws on their own spirit, for ten mana.
    medium.nextSkillAt = 0;
    withLuck(0, () => {
      s.skills.use(medium, skill('Spirit Speak'));
      s.clock.advance(1_100);
    });
    assert.ok(
      s.clilocs(medium).includes(1061286),
      'You channel your own spiritual energy to heal your wounds.',
    );
    assert.equal(medium.mana, 40);
    // A blow while channelling breaks it.
    medium.nextSkillAt = 0;
    s.skills.use(medium, skill('Spirit Speak'));
    s.combat.damage(medium, 1);
    assert.ok(
      s.clilocs(medium).includes(500641),
      'Your concentration is disturbed, thus ruining thy spell.',
    );
  });
});

describe('camping', () => {
  test('kindling makes a campfire, a camp is secured beside it, and a bedroll leaves the game at once', async () => {
    const s = await world();
    const camper = s.person(1, 'Camper', 10, 20, { [skill('Camping')]: 100 });
    let closed = 0;
    camper.client = {
      version: undefined,
      send: camper.client!.send,
      // Ended as a normal close, so the client is not reset mid-packet.
      closeAfterSend: () => void closed++,
      close: () => assert.fail('a camper is let go of gently, not cut off'),
    };
    const kindling = s.scripts.createItem(
      'kindling',
      {
        kind: 'container',
        parent: s.world.items.equippedOn(camper.serial, 21)!.serial,
        x: 1,
        y: 1,
      },
      2,
    )!;
    withLuck(0, () => s.scripts.use(camper, kindling));
    const fire = [...s.world.items.inRange(0, 10, 20, 1)].find((item) => item.itemId === 0x0de3);
    assert.ok(fire, 'a campfire beside the camper');
    assert.equal(fire.transient, true, 'never saved');
    const pack = s.world.items.equippedOn(camper.serial, 21)!;
    assert.equal(
      s.world.items
        .childrenOf(pack.serial)
        .filter((item) => item.itemId === 0x0de1)
        .reduce((sum, item) => sum + item.amount, 0),
      1,
      'one piece of kindling used',
    );
    s.clock.advance(1_100);
    assert.ok(
      s.clilocs(camper).includes(500620),
      'You feel it would take a few moments to secure your camp.',
    );
    s.clock.advance(30_000);
    assert.ok(s.clilocs(camper).includes(500621), 'The camp is now secure.');

    const bedroll = s.scripts.createItem('bedroll', { kind: 'world', map: 0, x: 10, y: 21, z: 0 })!;
    s.scripts.use(camper, bedroll);
    assert.equal(
      s.world.items.get(bedroll.serial)?.itemId,
      0x0a55,
      'unrolled lengthways, north to south',
    );
    s.scripts.use(camper, bedroll);
    assert.equal(s.world.items.get(bedroll.serial)?.itemId, 0x0a57, 'rolled up again');
    const window = s.packets(camper, 0xb0).at(-1);
    assert.ok(window, 'asked whether to sleep');
    s.answer(camper, window.readUInt32BE(3), window.readUInt32BE(7), 1);
    assert.equal(
      s.world.items.get(bedroll.serial)?.place.kind,
      'container',
      'the bedroll is packed',
    );
    assert.equal(closed, 1, 'and they have left');
    const logout = s.world.services.get('logout') as unknown as {
      lingerSeconds(who: Being): number;
    };
    assert.equal(logout.lingerSeconds(being(s, camper)), 0, 'at once');

    s.clock.advance(70_000);
    assert.equal(
      s.world.items.get(fire.serial),
      undefined,
      'the fire is gone after a hundred seconds',
    );
  });

  test('the question goes after ten seconds, and no fire is lit with nowhere to put it', async () => {
    const s = await world();
    const camper = s.person(1, 'Camper', 10, 20, { [skill('Camping')]: 100 });
    const kindling = s.scripts.createItem('kindling', {
      kind: 'world',
      map: 0,
      x: 11,
      y: 20,
      z: 0,
    })!;
    withLuck(0, () => s.scripts.use(camper, kindling));
    assert.ok(
      [...s.world.items.inRange(0, 11, 20, 0)].some((item) => item.itemId === 0x0de3),
      'lit where the kindling lay',
    );
    s.clock.advance(31_100);
    const bedroll = s.scripts.createItem('bedroll', { kind: 'world', map: 0, x: 11, y: 21, z: 0 })!;
    s.scripts.use(camper, bedroll);
    s.scripts.use(camper, bedroll);
    const window = s.packets(camper, 0xb0).at(-1)!;
    s.clock.advance(10_100);
    assert.ok(
      s.packets(camper, 0xbf).some((p) => p.readUInt16BE(3) === 0x04),
      'the window is closed',
    );
    s.answer(camper, window.readUInt32BE(3), window.readUInt32BE(7), 1);
    assert.equal(s.world.items.get(bedroll.serial)?.place.kind, 'world', 'too late to sleep');
  });
});
