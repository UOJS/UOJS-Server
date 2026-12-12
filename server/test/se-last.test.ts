import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Creature } from '../src/scripting/index.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { BOOK_OF_NINJITSU } from '../src/world/spellbook.ts';
import { bestiary } from './support/game.ts';
import { scene, withLuck } from './support/scene.ts';
import { testTerrain } from './support/terrain.ts';
import { beginsToRun, runsOn } from '../scripts/game/creatures/_flight.ts';

/**
 * The last of Samurai Empire: the fire beetle as a forge, creatures beaten
 * into submission before they are tamed and what taming costs them, bleeding
 * that some creatures never do, creatures rummaging through corpses, a ninja
 * hiding as it runs, and an animal form kept across leaving the game.
 */

const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const [MINING, TAMING, SWORDS, TACTICS, NINJITSU] = [
  'Mining',
  'Animal Taming',
  'Swordsmanship',
  'Tactics',
  'Ninjitsu',
].map(skill) as [number, number, number, number, number];
const ORE = 0x19b9,
  INGOT = 0x1bf2,
  CORPSE = 0x2006,
  CLEAVER = 0x0ec3,
  GOLD_BRACELET = 0x1086;
const ANIMAL_FORM = 503;
/** The kirin's button in the forms' window for a ninja of a hundred: Cancel is the first. */
const KIRIN = 2;

/** The bestiary's creatures these tests are about, by key. */
const KINDS = new Set([
  'firebeetle',
  'hiryu',
  'beetle',
  'orc',
  'skeleton',
  'lich',
  'horse',
  'eliteninja',
]);

interface Pets {
  adopt(pet: Creature, master: Being): void;
  petsOf(master: Being): Being[];
  board(pet: Creature, master: Being): number;
  claim(id: number, at: { map: number; x: number; y: number; z: number }): Creature | undefined;
}

/** The words of a speech packet (0xAE), as they are written: two bytes a letter, high first. */
const text = (packet: Buffer): string =>
  Buffer.from(packet.subarray(48)).swap16().toString('utf16le');
let heard: (m: Mobile, words: string) => boolean;

async function world(era: 'aos' | 'se' = 'se') {
  const s = scene();
  const terrain = testTerrain();
  s.world.tileData = terrain.data;
  s.world.map(0).tiles = terrain.tiles;
  for (const kind of await bestiary()) if (KINDS.has(kind.key)) s.scripts.builtin(kind);
  s.world.content = {
    ...s.world.content,
    weapons: new Map([
      ...s.world.content.weapons,
      [
        CLEAVER,
        {
          skill: SWORDS,
          damage: [2, 13],
          speed: 40,
          aos: { damage: [11, 13], speed: 46, abilities: ['BleedAttack', 'InfectiousStrike'] },
        },
      ],
    ]),
  };
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const being = (mobile: Mobile): Being => s.scripts.being(mobile);
  const spawn = (kind: string, x: number, y = 30): Mobile => {
    const made = s.npcs.spawn(kind, { map: 0, x, y, z: 0 }, 0);
    assert.ok(made, `a ${kind} is made`);
    return made;
  };
  const pets = (): Pets => s.world.services.get('pets') as unknown as Pets;
  heard = (m, words) => s.packets(m, 0xae).some((p) => text(p).includes(words));
  /** Someone the creatures leave alone, to keep them awake and watch: staff. */
  const watcher = (serial: number, x: number): Mobile => {
    const m = s.person(serial, `W${serial}`, x, 40);
    m.accessLevel = 1;
    return m;
  };
  /** Tames a creature, with the dice held at the luckiest; what the tamer was last told. */
  /** One taming, with every roll won; what the tamer is told last, by the client's number. A hiryu is angered by the attempt unless that roll is high. */
  const tame = (tamer: Mobile, animal: Mobile): number | undefined => {
    withLuck(0, () => {
      s.clock.advance(11_000);
      s.skills.use(tamer, TAMING);
    });
    withLuck(0.99, () => s.pick(tamer, animal));
    withLuck(0, () => s.clock.advance(15_000));
    return s.clilocs(tamer).at(-1);
  };
  return { s, being, spawn, pets, watcher, tame };
}

describe('Samurai Empire, the last of it', () => {
  test('ore is smelted beside a fire beetle, wild or tame, as at a forge', async () => {
    const { s, spawn } = await world();
    const miner = s.person(1, 'Miner', 30, 30);
    miner.skills[MINING] = 1000;
    const ore = s.give(miner, ORE, 5);
    const count = (graphic: number): number =>
      [...s.world.items.all()]
        .filter(
          (item) =>
            item.itemId === graphic && s.scripts.thing(item).holder?.is(s.scripts.being(miner)),
        )
        .reduce((sum, item) => sum + item.amount, 0);
    withLuck(0, () => s.scripts.use(miner, ore));
    assert.equal(s.told(miner).at(-1), 'You must be near a forge to smelt ore.');
    const beetle = spawn('firebeetle', 34);
    withLuck(0, () => s.scripts.use(miner, ore));
    assert.equal(s.told(miner).at(-1), 'You must be near a forge to smelt ore.', 'four paces off');
    s.world.relocate(beetle, { map: 0, x: 32, y: 30, z: 0 });
    withLuck(0, () => s.scripts.use(miner, ore));
    assert.equal(
      s.told(miner).at(-1),
      'You smelt the ore removing the impurities and put the metal in your backpack.',
    );
    assert.equal(count(INGOT), 10);
  });

  test('a fire beetle must be beaten to a tenth of its health to be tamed, and loses half its stats and a tenth of its skills', async () => {
    const { s, being, spawn, tame } = await world();
    const tamer = s.person(1, 'Tamer', 30, 30);
    tamer.skills[TAMING] = 1000;
    // Staff, whom the beetle leaves alone: a tamer shows themselves as they speak to it.
    tamer.accessLevel = 1;
    const beetle = spawn('firebeetle', 31);
    const b = being(beetle);
    assert.equal(b.natural?.subdueBeforeTame, true);
    tame(tamer, beetle);
    assert.ok(
      s.clilocs(tamer).includes(1054025),
      'You must subdue this creature before you can tame it!',
    );
    assert.equal(b.masterSerial, undefined, 'not tamed at full health');

    // Beaten down: a blow that takes it to a tenth says so.
    b.damage(175);
    assert.equal(beetle.hits, 25);
    b.damage(5, being(tamer));
    assert.equal(beetle.hits, 20);
    assert.ok(heard(tamer, '* The creature has been beaten into subjugation! *'));
    b.damage(14, being(tamer));
    assert.equal(
      s.packets(tamer, 0xae).filter((p) => text(p).includes('subjugation')).length,
      1,
      'said once, as it crosses',
    );
    const wrestling = b.skill('Wrestling');
    assert.equal(tame(tamer, beetle), 502799); // It seems to accept you as master.
    assert.equal(b.masterSerial, tamer.serial);
    assert.deepEqual(b.rawStats, { str: 150, dex: 50, int: 250 });
    assert.equal(b.hitsMax, 100);
    assert.ok(beetle.hits >= 5 && beetle.hits <= 20, 'what it had left is kept');
    assert.equal(b.stamMax, 50);
    assert.equal(b.skill('Wrestling'), Math.trunc(wrestling * 10 * 0.9) / 10);
  });

  test('a hiryu loses half its stats when tamed, needs no beating, and is made with what is left of it again', async () => {
    const { s, being, spawn, pets, tame } = await world();
    const tamer = s.person(1, 'Tamer', 30, 30);
    tamer.skills[TAMING] = 1200;
    tamer.accessLevel = 1;
    const hiryu = spawn('hiryu', 31);
    const h = being(hiryu) as Creature;
    const [hits, wrestling] = [h.hitsMax, h.skill('Wrestling')];
    assert.equal(tame(tamer, hiryu), 502799); // It seems to accept you as master.
    assert.deepEqual(h.rawStats, { str: 653, dex: 110, int: 156 });
    assert.equal(h.hitsMax, Math.trunc(hits / 2));
    assert.equal(h.skill('Wrestling'), 99);
    assert.equal(wrestling, 110);
    // Stabled and claimed: the same numbers, not its kind's afresh.
    const id = pets().board(h, being(tamer));
    const back = pets().claim(id, { map: 0, x: 31, y: 30, z: 0 })!;
    assert.deepEqual(back.rawStats, { str: 653, dex: 110, int: 156 });
    assert.equal(back.hitsMax, Math.trunc(hits / 2));
    assert.equal(back.skill('Wrestling'), 99);
    assert.equal(back.data['masters'], 1, 'it remembers its master');
  });

  test('held fast while being tamed, a creature keeps less of its skills; a giant beetle must be subdued in Age of Shadows too', async () => {
    const { s, being, spawn, tame } = await world('aos');
    const tamer = s.person(1, 'Tamer', 30, 30);
    tamer.skills[TAMING] = 1000;
    tamer.accessLevel = 1;
    const beetle = spawn('beetle', 31);
    const b = being(beetle);
    tame(tamer, beetle);
    assert.ok(s.clilocs(tamer).includes(1054025));
    assert.equal(b.masterSerial, undefined);
    b.damage(185);
    b.setParalyzed(true);
    const wrestling = b.skill('Wrestling');
    assert.equal(tame(tamer, beetle), 502799); // It seems to accept you as master.
    assert.equal(b.skill('Wrestling'), Math.trunc(wrestling * 10 * 0.86) / 10);
    assert.equal(b.rawStats.str, 150);
  });

  test('Bleed Attack does nothing to a creature that does not bleed, in Age of Shadows as after', async () => {
    for (const era of ['aos', 'se'] as const) {
      const { s, being, spawn } = await world(era);
      const specials = s.world.services.get('weapon-abilities') as unknown as {
        choose(who: Being, index: number): void;
      };
      const combat = s.world.services.get('combat') as unknown as {
        attack(a: Being, b: Being): boolean;
        stop(who: Being): void;
      };
      const knight = s.person(1, 'Knight', 30, 30);
      knight.skills[SWORDS] = 1000;
      knight.skills[TACTICS] = 1000;
      knight.mana = knight.manaMax = 100;
      s.world.items.create(CLEAVER, { kind: 'equipped', parent: knight.serial, layer: 1 });
      const strike = (target: Mobile): number[] => {
        // Hardy enough not to die of the blow, and no parrying it.
        being(target).setHitsMax(1000);
        being(target).setHits(1000);
        being(target).setSkill('Parrying', 0);
        const before = s.clilocs(knight).length;
        withLuck(0, () => {
          s.clock.advance(5000);
          specials.choose(being(knight), 2); // Bleed Attack
          combat.attack(being(knight), being(target));
          // Long enough for a swing after the move is chosen, whenever the last one was.
          s.clock.advance(5000);
          combat.stop(being(knight));
          combat.stop(being(target));
        });
        return s.clilocs(knight).slice(before);
      };
      const skeleton = spawn('skeleton', 31);
      assert.equal(being(skeleton).natural?.bleedImmune, true);
      const said = strike(skeleton);
      assert.ok(said.includes(1062052), `${era}: Your target is not affected by the bleed attack!`);
      assert.ok(!said.includes(1060159));
      s.world.relocate(skeleton, { map: 0, x: 60, y: 60, z: 0 });
      const horse = spawn('horse', 31);
      assert.equal(being(horse).natural?.bleedImmune, false);
      assert.ok(strike(horse).includes(1060159), `${era}: Your target is bleeding!`);
    }
  });

  test('a creature that rummages takes something from a corpse beside it now and then, and it falls with its own body', async () => {
    const { s, being, spawn, watcher } = await world('aos');
    watcher(9, 30);
    const orc = spawn('orc', 30);
    assert.equal(being(orc).natural?.rummages, true);
    const corpse = s.world.items.create(CORPSE, { kind: 'world', map: 0, x: 31, y: 31, z: 0 });
    const bracelet = s.world.items.create(GOLD_BRACELET, {
      kind: 'container',
      parent: corpse.serial,
      x: 50,
      y: 50,
    });
    const taken = (): boolean => s.scripts.thing(bracelet).holder?.is(being(orc)) === true;
    // Half the time it does not look.
    withLuck(0.6, () => s.clock.advance(3000));
    assert.equal(taken(), false);
    withLuck(0, () => s.clock.advance(60_000));
    assert.equal(taken(), true, 'taken into its pack');
    // Its own corpse has it when it dies.
    s.combat.kill(orc);
    const body = [...s.world.items.all()].find(
      (item) => item.itemId === CORPSE && item.serial !== corpse.serial,
    ) as ItemRecord;
    assert.ok(body);
    assert.equal(s.scripts.thing(bracelet).container?.serial, body.serial);
    // Not one that is someone's, nor a kind that does not rummage.
    const tame = spawn('orc', 30);
    const pets = s.world.services.get('pets') as unknown as Pets;
    pets.adopt(being(tame) as Creature, being(watcher(8, 31)));
    spawn('horse', 30, 31);
    const other = s.world.items.create(CORPSE, { kind: 'world', map: 0, x: 31, y: 30, z: 0 });
    const ring = s.world.items.create(GOLD_BRACELET, {
      kind: 'container',
      parent: other.serial,
      x: 50,
      y: 50,
    });
    withLuck(0, () => s.clock.advance(60_000));
    assert.equal(s.scripts.thing(ring).container?.serial, other.serial, 'still in the corpse');
  });

  test("under Trammel's rules a creature does not rummage what it would be a crime to loot", async () => {
    const { s, being, spawn, watcher } = await world('aos');
    s.world.map(0).trammelRules = true;
    watcher(9, 30);
    const victim = s.person(2, 'Victim', 31, 31);
    const bracelet = s.give(victim, GOLD_BRACELET);
    const orc = spawn('orc', 30);
    const corpse = being(victim).engine.layCorpse(being(victim), [s.scripts.thing(bracelet)], {
      criminal: false,
      murderer: false,
      fairGame: [],
    });
    // The dead are out of the way: the orc has nobody to go for.
    s.world.relocate(victim, { map: 0, x: 90, y: 90, z: 0 });
    withLuck(0, () => s.clock.advance(60_000));
    assert.equal(s.scripts.thing(bracelet).container?.serial, corpse.serial, 'left: an innocent');
    // One whom it fought is fair game.
    const other = s.person(3, 'Other', 31, 32);
    const second = s.give(other, GOLD_BRACELET);
    const fair = being(other).engine.layCorpse(being(other), [s.scripts.thing(second)], {
      criminal: false,
      murderer: false,
      fairGame: [orc.serial],
    });
    s.world.relocate(other, { map: 0, x: 92, y: 90, z: 0 });
    corpse.remove();
    withLuck(0, () => s.clock.advance(300_000));
    assert.notEqual(s.scripts.thing(second).container?.serial, fair.serial, 'taken');
  });

  test('an elite ninja runs from a fight below a fifth of its health, and may hide as it runs', async () => {
    const { s, being, spawn } = await world();
    const fighter = s.person(1, 'Fighter', 30, 30);
    const ninja = spawn('eliteninja', 31);
    const n = being(ninja) as Creature;
    assert.equal(n.natural?.flees, 0.2);
    n.setHits(Math.floor(n.hitsMax * 0.1));
    // No move, mirror image or throw meanwhile, whatever the dice.
    n.data['ninjaNextMove'] = n.data['ninjaNextThrow'] = Infinity;
    n.attack(being(fighter));
    // The dice at the lowest: it hides at its first run.
    withLuck(0, () => s.clock.advance(2000));
    assert.equal(n.hidden, true, 'hidden as it runs');
    assert.ok(n.distanceTo(being(fighter)) > 1, 'and away');
  });

  test('a fighter like the elite ninja runs only now and then once badly hurt, and runs on until above half its health', async () => {
    // As the elite ninja's script has it: a fifth of its health, by chance.
    const { being, spawn } = await world();
    const n = being(spawn('eliteninja', 31)) as Creature;
    assert.deepEqual([n.natural?.flees, n.natural?.fleesByChance], [0.2, true]);
    // Hurt to a tenth of 330, its foe at forty: one time in ten, and seven more for the foe's lead.
    assert.equal(beginsToRun(33, 330, 0.2, 40, 17), true, 'a roll of seventeen runs');
    assert.equal(beginsToRun(33, 330, 0.2, 40, 18), false, 'eighteen stands');
    // However far ahead it is, one time in ten at least.
    assert.equal(beginsToRun(33, 330, 0.2, 5, 10), true);
    assert.equal(beginsToRun(33, 330, 0.2, 5, 11), false);
    // Not hurt enough, never; a foe far ahead, always.
    assert.equal(beginsToRun(100, 330, 0.2, 40, 0), false);
    assert.equal(beginsToRun(33, 330, 0.2, 500, 99), true);
    // Below the fifth, not at it.
    assert.equal(beginsToRun(66, 330, 0.2, 500, 0), false);
    assert.equal(beginsToRun(65, 330, 0.2, 500, 0), true);
    // Running, it runs on until above half.
    assert.deepEqual([runsOn(165, 330), runsOn(166, 330)], [true, false]);
    // A caster needs more than twenty mana too, or all it can have.
    assert.equal(runsOn(300, 330, { now: 20, max: 100 }), true);
    assert.equal(runsOn(300, 330, { now: 21, max: 100 }), false);
    assert.equal(runsOn(300, 330, { now: 15, max: 15 }), false);
  });

  test('a harmful spell quickens a wild beetle until its fight is over; a tame one is not quickened', async () => {
    const { s, being, spawn } = await world();
    for (const kind of ['firebeetle', 'beetle']) {
      const beetle = being(spawn(kind, 34)) as Creature;
      beetle.order('damaged by spell', beetle);
      assert.equal(beetle.data['stepSeconds'], 0.1, `${kind}: quickened`);
      // Out of the fight, it goes at its own pace again.
      beetle.stopFighting();
      s.scripts.engine.creatureThinks(beetle);
      assert.equal(beetle.data['stepSeconds'], undefined, `${kind}: calm again`);
    }
    const owner = s.person(2, 'Owner', 30, 33);
    const tame = being(spawn('firebeetle', 36)) as Creature;
    tame.setMaster(being(owner));
    tame.order('damaged by spell', tame);
    assert.equal(tame.data['stepSeconds'], undefined, 'a tame one is not quickened');
  });

  test('an animal form is taken on again as its wearer comes back into the game', async () => {
    const { s, being } = await world();
    const ninja = s.person(1, 'Ninja', 30, 30);
    ninja.skills[NINJITSU] = 1000;
    ninja.mana = ninja.manaMax = 100;
    s.give(ninja, BOOK_OF_NINJITSU);
    withLuck(0, () => {
      s.clock.advance(3000);
      s.magic.cast(ninja, ANIMAL_FORM);
      s.clock.advance(1000);
    });
    const [serial, open] = [...ninja.gumps.entries()].at(-1)!;
    withLuck(0, () => s.answer(ninja, serial, open.typeId, KIRIN));
    const moves = s.world.services.get('moves') as unknown as {
      formOf(who: Being): string | undefined;
    };
    assert.equal(moves.formOf(being(ninja)), 'kirin');
    const [body, hue] = [ninja.body, ninja.hue];
    assert.equal(being(ninja).speed, 'mount');

    // Out of the game, and back as a new character handle from what was saved.
    s.world.events.emit('player.leave', { serial: 1, name: 'Ninja' });
    ninja.writeBack();
    s.world.remove(ninja);
    const record = s.world.characters.get(1)!;
    const { Mobile } = await import('../src/world/mobile.ts');
    const back = new Mobile(record);
    back.client = { version: undefined, send: () => undefined };
    s.world.add(back);
    assert.equal(back.hue, 0, 'a colour is not saved');
    s.world.events.emit('player.enter', { serial: 1, name: 'Ninja' });
    assert.equal(moves.formOf(being(back)), 'kirin');
    assert.deepEqual([back.body, back.hue], [body, hue]);
    assert.equal(being(back).speed, 'mount', "the kirin's speed again");
    // And it holds: the form's own check each second does not end it.
    s.clock.advance(3000);
    assert.equal(moves.formOf(being(back)), 'kirin');
  });
});
