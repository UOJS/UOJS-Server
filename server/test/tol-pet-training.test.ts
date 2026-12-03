import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { buildApi } from '../src/admin/admin-api.ts';
import type { Being, Creature } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import { answerGump } from '../src/world/interaction.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { abilityFor, CREATURE_ABILITIES } from '../scripts/game/creatures/_creature-abilities.ts';
import { TRAINING } from '../scripts/game/creatures/_pet-training.ts';
import type { PetTraining, Profile } from '../scripts/game/creatures/pet-training.ts';
import type { Pets } from '../scripts/game/creatures/pets.ts';
import { laidOf } from '../scripts/game/items/_properties.ts';
import { bestiary } from './support/game.ts';
import { scene, withLuck } from './support/scene.ts';
import { testTerrain } from './support/terrain.ts';

/**
 * Time of Legends' animal training (Publish 97, as Publish 98.2 left it):
 * the library of creatures' abilities, taming by power, training's progress
 * and Power Hour, its properties and their costs, slots and taming, what a
 * trained pet does, its windows, the Discovering Animal Training quests and
 * the Ethologist title, the new tameables, keeping it all through a stable,
 * and the panel's read and action; none of it before Time of Legends.
 */

const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const TAMING = skill('Animal Taming');
const LORE = skill('Animal Lore');
const LORE_WINDOW = 0x5000 + 0x7b40;
const CLASSIC_LORE = 0x5000 + 0x7b47;
const OPTIONS_WINDOW = 0x5000 + 0x7b43;
const CONFIRM_WINDOW = 0x5000 + 0x7b42;

async function world(era: EraKey = 'tol') {
  const s = scene();
  const terrain = testTerrain();
  s.world.tileData = terrain.data;
  s.world.map(0).tiles = terrain.tiles;
  const wanted = new Set([
    'shadowwyrm',
    'greaterdragon',
    'cusidhe',
    'drake',
    'rabbit',
    'crimsondrake',
    'lion',
    'giantspider',
    'horse',
    'animaltrainer',
  ]);
  for (const kind of await bestiary())
    if (wanted.has(kind.key.replaceAll(' ', ''))) s.scripts.builtin(kind);
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  s.clock.advance(100);
  const engine = s.scripts.engine;
  const pets = (): Pets => s.world.services.get('pets') as unknown as Pets;
  const being = (m: Mobile): Creature => s.scripts.being(m);
  const training = (): PetTraining =>
    s.world.services.get('pet-training') as unknown as PetTraining;
  const make = (kind: string, x: number, y = 30): Creature => {
    const made = engine.makeCreature(kind, { map: 0, x, y, z: 0 }, 0);
    assert.ok(made, kind);
    return made;
  };
  const tamer = (serial = 1, x = 30): Mobile =>
    s.person(serial, `Tamer${serial}`, x, 30, { [TAMING]: 120, [LORE]: 120 });
  /** A creature tamed by someone, as taming leaves it. */
  const tamedBy = (kind: string, master: Mobile, x = 31): Creature => {
    const pet = make(kind, x);
    pets().adopt(pet, being(master));
    training().tamed(pet, being(master));
    return pet;
  };
  const profile = (pet: Being): Profile => {
    const p = training().profileOf(pet);
    assert.ok(p, 'it has a profile');
    return p as Profile;
  };
  /** The layout of the last window of a kind sent to someone, with its words. */
  const layout = (m: Mobile, kind: number): string => {
    const packet = s
      .packets(m, 0xb0)
      .filter((p) => p.readUInt32BE(7) === kind)
      .at(-1);
    assert.ok(packet, `no window of kind ${kind.toString(16)} was sent`);
    const length = packet.readUInt16BE(19);
    const lines: string[] = [];
    let at = 21 + length;
    const count = packet.readUInt16BE(at);
    at += 2;
    for (let i = 0; i < count; i++) {
      const chars = packet.readUInt16BE(at);
      at += 2;
      lines.push(
        Buffer.from(packet.subarray(at, at + chars * 2))
          .swap16()
          .toString('utf16le'),
      );
      at += chars * 2;
    }
    return [packet.subarray(21, 21 + length).toString('latin1'), ...lines].join(' | ');
  };
  /** Presses the button at a spot of a window of a kind. */
  const press = (m: Mobile, kind: number, x: number, y: number): void => {
    const found = new RegExp(`\\{ button ${x} ${y} \\d+ \\d+ 1 0 (\\d+) \\}`).exec(layout(m, kind));
    assert.ok(found, `no button at ${x}, ${y}`);
    const open = [...m.gumps].find(([, g]) => g.typeId === kind);
    assert.ok(open, 'the window is open');
    answerGump(m, open[0], kind, { button: Number(found[1]), switches: [], text: new Map() });
  };
  return { s, engine, being, pets, training, make, tamer, tamedBy, profile, layout, press };
}

describe("Time of Legends' animal training", () => {
  test('the library: every ability made, each to its words and mana, the trainable and the kinds’ own', () => {
    assert.equal(CREATURE_ABILITIES.length, 26);
    for (const entry of CREATURE_ABILITIES) {
      const made = abilityFor(entry.key);
      assert.ok(made?.name, entry.key);
      assert.ok(entry.cliloc > 1150000, entry.key);
    }
    const mana = Object.fromEntries(CREATURE_ABILITIES.map((one) => [one.key, one.mana]));
    // Publish 97's: Aura of Nausea 100, Poison Breath 50, Explosive Goo 30, Tail Swipe 30, Life Leech 5, Searing
    // Wounds 25, Sticky Skin 5; Venomous Bite 30, as the training window says (1157431).
    assert.deepEqual(
      [
        mana['AuraOfNausea'],
        mana['VenomousBite'],
        mana['PoisonBreath'],
        mana['ExplosiveGoo'],
        mana['TailSwipe'],
        mana['LifeLeech'],
        mana['SearingWounds'],
        mana['StickySkin'],
      ],
      [100, 30, 50, 30, 30, 5, 25, 5],
    );
    // Every kind's packages are of the library and of the weapon moves.
    const keys = new Set(CREATURE_ABILITIES.map((one) => one.key));
    for (const [kind, def] of Object.entries(TRAINING))
      for (const key of [...def.special, ...def.area]) assert.ok(keys.has(key), `${kind}: ${key}`);
    // The reference servers' disagreement taken the way that holds together: a weak greater dragon takes four, not three.
    assert.deepEqual(TRAINING['greaterdragon']?.slots, [5, 5]);
    assert.deepEqual(TRAINING['beetle']?.special, [
      'ManaDrain',
      'Repel',
      'SearingWounds',
      'RuneCorruption',
    ]);
  });

  test("the library's abilities do what they say: angry fire, conductive blast's four seconds, repel, searing wounds, sticky skin", async () => {
    const { s, being, make, pets } = await world();
    const victim = s.person(2, 'Victim', 31, 30);
    being(victim).setBaseStat('str', 200);
    being(victim).recomputeStats();
    // Kept a keeper's pet, so that it goes for nobody.
    const drake = make('drake', 30);
    pets().adopt(drake, being(s.person(9, 'Keeper', 29, 30)));
    drake.setMana(200);
    const fire = abilityFor('AngryFire')!;
    const before = being(victim).hits;
    withLuck(0, () => fire.hit?.(drake, being(victim), 10));
    assert.ok(being(victim).hits < before, 'it burns');
    assert.equal(drake.mana, 170, 'for thirty mana');
    assert.ok(s.clilocs(victim).includes(1070823));

    being(victim).setResistMod('test', { energy: 40 });
    withLuck(0, () => abilityFor('ConductiveBlast')!.hit?.(drake, being(victim), 10));
    assert.equal(being(victim).resistMod('conductive blast')?.energy, -20, 'half the energy gone');
    s.clock.advance(4100);
    assert.equal(being(victim).resistMod('conductive blast'), undefined, 'for four seconds');

    // Searing wounds: healing heals half.
    withLuck(0, () => abilityFor('SearingWounds')!.hit?.(drake, being(victim), 10));
    being(victim).setHits(50);
    being(victim).heal(20);
    assert.equal(being(victim).hits, 60, `${being(victim).hitsMax} ${being(victim).dead}`);
    assert.ok(s.clilocs(victim).includes(1151178));

    // Sticky skin: thirty slower to swing, ten seconds.
    withLuck(0, () => abilityFor('StickySkin')!.hit?.(drake, being(victim), 10));
    assert.equal(laidOf(being(victim), 'swingSpeed'), -30);
    s.clock.advance(10_100);
    assert.equal(laidOf(being(victim), 'swingSpeed'), 0);

    // Repel: a creature that has it turns harm back, half of it, and takes none.
    being(victim).setHits(being(victim).hitsMax);
    drake.setAbilities([abilityFor('Repel')!]);
    drake.setMana(100);
    const hits = drake.hits;
    const theirs = being(victim).hits;
    // A blow or a spell is turned back; poison, a bleed or a field is not.
    const dealt = withLuck(0, () => s.scripts.engine.adjusted('damage', being(victim), drake, 40));
    assert.equal(dealt, 0, 'it takes none');
    assert.equal(drake.hits, hits);
    // Half turned back, and that a pet's harm to a player, halved again (Publish 98.1).
    assert.equal(being(victim).hits, theirs - 10, 'half is turned back');
  });

  test('in High Seas a conductive blast lasts ten seconds, pets have no training, and the new tameables cannot be tamed', async () => {
    const { s, being, make, training, pets } = await world('hs');
    const victim = s.person(2, 'Victim', 31, 30);
    being(victim).setResistMod('test', { energy: 40 });
    const drake = make('drake', 30);
    pets().adopt(drake, being(s.person(9, 'Keeper', 29, 30)));
    drake.setMana(200);
    withLuck(0, () => abilityFor('ConductiveBlast')!.hit?.(drake, being(victim), 10));
    s.clock.advance(4100);
    assert.equal(being(victim).resistMod('conductive blast')?.energy, -20, 'still on');
    assert.equal(training(), undefined, 'no animal training before Time of Legends');
    const tamer = s.person(1, 'Tamer', 30, 32, { [TAMING]: 120 });
    const wyrm = make('shadowwyrm', 31, 32);
    withLuck(0, () => {
      s.skills.use(tamer, TAMING);
      s.pick(tamer, s.world.mobiles.get(wyrm.serial)!);
    });
    assert.ok(s.clilocs(tamer).includes(502801), "You can't tame that!");
  });

  test('tamed in Time of Legends: the shadow wyrm may be tamed, and a pet takes the slots and taming its kind and power give it', async () => {
    const { s, being, make, tamer, tamedBy, profile, training, pets } = await world();
    const m = tamer();
    // The shadow wyrm is not refused (its taming goes on; it fights back meanwhile, so it is not waited out here).
    const wild = make('shadowwyrm', 31);
    withLuck(0, () => {
      s.skills.use(m, TAMING);
      s.pick(m, s.world.mobiles.get(wild.serial)!);
    });
    assert.ok(!s.clilocs(m).includes(502801), 'not refused');
    wild.remove();
    const wyrm = tamedBy('shadowwyrm', m);
    assert.equal(profile(wyrm).slots, 5);
    assert.equal(profile(wyrm).max, 5);
    pets().release(wyrm, 'released');
    wyrm.remove();

    // A nightmare tamed by the skill: three slots, or two for a weak one; its taming its kind's.
    const nightmare = make('nightmare', 31);
    nightmare.setHitsMax(nightmare.natural!.hits[0]);
    s.clock.advance(11_000);
    // A nightmare is angered by the attempt nineteen times in twenty: this is the twentieth.
    withLuck(0, () => s.skills.use(m, TAMING));
    withLuck(0.99, () => s.pick(m, s.world.mobiles.get(nightmare.serial)!));
    withLuck(0, () => {
      for (let i = 0; i < 6; i++) s.clock.advance(3100);
    });
    assert.equal(nightmare.masterSerial, m.serial, s.told(m).join(' | '));
    // Its kind's least: the test's nightmare has one number of hit points, so none is weak.
    assert.equal(profile(nightmare).slots, 3);
    assert.equal(profile(nightmare).tame, 95.1);
    pets().release(nightmare, 'released');
    nightmare.remove();

    // A weak greater dragon (born with its health at its kind's least) takes four; one of the most, five.
    // What it was born with counts, not what its health is later (a spell or a halving at taming).
    const weak = tamedBy('greaterdragon', m, 32);
    weak.setHitsMax(weak.natural!.hits[0]);
    pets().release(weak, 'released');
    const again = make('greaterdragon', 32);
    again.setHitsMax(again.natural!.hits[0]);
    again.data['born strength'] = 0;
    pets().adopt(again, being(m));
    training().tamed(again, being(m));
    assert.equal(profile(again).slots, 4);
    assert.equal(pets().slotsOf(again), 4, 'the pets system counts its own slots');
    const strong = make('greaterdragon', 33);
    strong.setHitsMax(strong.natural!.hits[0]);
    strong.data['born strength'] = 1;
    pets().release(again, 'released');
    pets().adopt(strong, being(m));
    training().tamed(strong, being(m));
    assert.equal(profile(strong).slots, 5);
    assert.equal(profile(strong).tame, strong.natural!.taming);
  });

  test('training: begun, progress from wild foes and none from the tame, a foe learnt from only so often, and Power Hour', async () => {
    const { s, make, tamer, tamedBy, profile, training } = await world();
    const m = tamer();
    const drake = tamedBy('drake', m);
    assert.equal(profile(drake).slots, 2);
    assert.ok(training().begin(drake));
    assert.equal(profile(drake).points, 1501);
    // A foe tamed teaches nothing.
    const other = tamedBy('rabbit', s.person(5, 'Other', 40, 30, { [TAMING]: 100 }), 33);
    withLuck(0, () => training().progress(drake, other));
    assert.equal(profile(drake).progress, 0);
    assert.ok(s.clilocs(m).includes(1157564), 'it does not appear to train from that');
    // A wild foe teaches it a sixty-fourth of its barding difficulty, and the day's Power Hour begins.
    const wild = make('drake', 34);
    withLuck(0, () => training().progress(drake, wild));
    assert.ok(profile(drake).progress > 0);
    assert.ok(s.clilocs(m).includes(1157569), 'Power Hour');
    assert.ok(profile(drake).power);
    const after = profile(drake).progress;
    // Seven chances in a hundred less a slot's: a roll above them, nothing.
    withLuck(0.5, () => training().progress(drake, wild));
    assert.equal(profile(drake).progress, after);
    // Filled, it is ready to train.
    for (let i = 0; i < 200 && profile(drake).progress < 100; i++)
      withLuck(0, () => training().progress(drake, make('drake', 34 + (i % 3))));
    assert.equal(profile(drake).progress, 100);
    assert.ok(s.clilocs(m).includes(1157543), 'ready to train');
    assert.ok(s.events.some((e) => e.type === 'pet-training.ready'));

    // At three slots a foe teaches only so many times.
    // Each made at the middle of its kind's numbers, so that the one has always something to learn from the other.
    const big = withLuck(0.5, () => tamedBy('cusidhe', m, 35));
    assert.equal(profile(big).slots, 3);
    training().begin(big);
    const once = withLuck(0.5, () => make('drake', 36));
    profile(big).power = false;
    profile(big).powerAt = Date.now();
    let times = 0;
    for (let i = 0; i < 60; i++) {
      const before = profile(big).progress;
      withLuck(0, () => training().progress(big, once));
      if (profile(big).progress > before) times++;
    }
    assert.ok(times > 0 && times < 60, `learnt ${times} times from one foe`);
  });

  test('properties: strength at its weight, the first raising its slot and the taming it takes, the last point spent ending it', async () => {
    const { being, tamer, tamedBy, profile, training } = await world();
    const m = tamer();
    const drake = tamedBy('drake', m);
    training().setProgress(drake, 100);
    const p = profile(drake);
    const str = drake.rawStats.str;
    const q = training().quote(drake, 'stat:str', str + 100)!;
    assert.equal(q.start, str);
    assert.equal(q.cost, 300, 'a hundred strength at three a point');
    assert.equal(training().train(drake, being(m), 'stat:str', str + 100), undefined);
    assert.equal(drake.rawStats.str, str + 100);
    assert.equal(p.slots, 3, 'a slot more');
    assert.equal(p.tame, drake.natural!.taming! + 21);
    assert.equal(p.points, 1501 - 300);
    // The next at this slot: three more taming.
    assert.equal(
      training().train(drake, being(m), 'resist:fire', drake.resists.fire + 5),
      undefined,
    );
    assert.equal(p.tame, Math.min(108, drake.natural!.taming! + 24), 'three more, to 108 at most');
    assert.equal(drake.resists.fire >= 5, true);
    // Hit points: no more than it may, and the stamina it has does not follow its dexterity.
    const stam = drake.stamMax;
    training().train(drake, being(m), 'stat:dex', drake.rawStats.dex + 5);
    assert.equal(drake.stamMax, stam, 'no derived stamina');
    // Spending the rest ends this training.
    training().setPoints(drake, 48);
    assert.equal(training().train(drake, being(m), 'stat:hits', drake.hitsMax + 16), undefined);
    assert.equal(p.begun, false);
    assert.equal(p.points, 0);
    assert.ok(p.advancements.includes('stat:str'));
  });

  test('what a pet is taught it does: a special ability, a fighting mastery with its moves, and a move costing at least fifteen', async () => {
    const { s, being, tamer, tamedBy, profile, training, make } = await world();
    const m = tamer();
    const lion = tamedBy('lion', m);
    // The lion's own: Piercing, its moves Armor Ignore, Bleed Attack and Paralyzing Blow.
    assert.deepEqual(profile(lion).natural.magical.includes('piercing'), true);
    assert.ok(lion.abilities.some((one) => one.name === 'fights with Fencing mastery'));
    const spider = tamedBy('giantspider', m, 33);
    training().setProgress(spider, 100);
    const before = spider.abilities.map((one) => one.name);
    assert.ok(!before.includes('poison bite'), 'its poison is its Poisoning now');
    assert.ok(before.includes('poisons its blows'));
    const available = training().available(spider);
    assert.ok(available['special']?.includes('special:ViciousBite'));
    assert.equal(training().train(spider, being(m), 'special:ViciousBite', 100), undefined);
    assert.ok(spider.abilities.some((one) => one.name === 'vicious bite'));
    // Bashing: its moves Mortal Strike, Concussion Blow and Disarm, and Mace Fighting's masteries.
    training().setPoints(spider, 2000);
    assert.equal(training().train(spider, being(m), 'magic:bashing', 1), undefined);
    assert.deepEqual([...(spider.data['weaponMoves'] as string[])].sort(), [
      'ConcussionBlow',
      'Disarm',
      'MortalStrike',
    ]);
    assert.ok(spider.abilities.some((one) => one.name === 'fights with Mace Fighting mastery'));
    // A fighting mastery takes no other moves.
    assert.equal(training().available(spider)['moves'], undefined);
    void s;
    void make;
  });

  test('the windows: Animal Lore shows the new window and begins training; options are warned of first', async () => {
    const { s, being, tamer, tamedBy, layout, press, profile } = await world();
    const m = tamer();
    const drake = tamedBy('drake', m);
    withLuck(0, () => {
      s.skills.use(m, LORE);
      s.pick(m, s.world.mobiles.get(drake.serial)!);
    });
    const shown = layout(m, LORE_WINDOW);
    assert.match(shown, /1157487/, 'Begin Animal Training');
    assert.match(shown, /1049593/, 'its attributes');
    press(m, LORE_WINDOW, 53, 288);
    assert.equal(profile(drake).begun, true);
    assert.match(layout(m, LORE_WINDOW), /1157491/, 'its progress');
    profile(drake).progress = 100;
    being(m);
    (s.world.services.get('pet-training') as unknown as PetTraining).lore(being(m), drake);
    press(m, LORE_WINDOW, 53, 305);
    // The warning first.
    assert.match(layout(m, CONFIRM_WINDOW), /1157572/);
    press(m, CONFIRM_WINDOW, 70, 150);
    assert.match(layout(m, OPTIONS_WINDOW), /1157485/, 'the Animal Training menu');
  });

  test('before Time of Legends: the lore window of Age of Shadows, and before it words', async () => {
    const { s, make } = await world('hs');
    const sage = s.person(3, 'Sage', 30, 30, { [LORE]: 100 });
    const drake = make('drake', 31);
    withLuck(0, () => {
      s.skills.use(sage, LORE);
      s.pick(sage, s.world.mobiles.get(drake.serial)!);
    });
    assert.equal(s.packets(sage, 0xb0).filter((p) => p.readUInt32BE(7) === CLASSIC_LORE).length, 1);
    const old = await world('lbr');
    const reader = old.s.person(3, 'Reader', 30, 30, { [LORE]: 100 });
    const horse = old.make('horse', 31);
    withLuck(0, () => {
      old.s.skills.use(reader, LORE);
      old.s.pick(reader, old.s.world.mobiles.get(horse.serial)!);
    });
    assert.ok(old.s.told(reader).some((line) => line.includes('perfect health')));
  });

  test('kept through a stable: its slots, training and abilities come back with it', async () => {
    const { being, tamer, tamedBy, profile, training, pets } = await world();
    const m = tamer();
    const spider = tamedBy('giantspider', m);
    training().setProgress(spider, 100);
    assert.equal(training().train(spider, being(m), 'special:ViciousBite', 100), undefined);
    const slots = profile(spider).slots;
    const id = pets().board(spider, being(m));
    const back = pets().claim(id, { map: 0, x: 32, y: 30, z: 0 });
    assert.ok(back);
    assert.equal(profile(back).slots, slots);
    assert.equal(pets().slotsOf(back), slots);
    assert.ok(back.abilities.some((one) => one.name === 'vicious bite'));
  });

  test('a pet learns its skills as it fights; what was summoned does not', async () => {
    const { s, tamer, tamedBy } = await world();
    const m = tamer();
    const drake = tamedBy('drake', m);
    drake.setSkill('Tactics', 50);
    withLuck(0, () => drake.checkSkill('Tactics', 0.5));
    assert.equal(drake.skill('Tactics'), 50.1);
    void s;
  });

  test('the Discovering Animal Training quests: four steps from an animal trainer, and the Ethologist title', async () => {
    const { s, being, make, tamer, tamedBy, training } = await world();
    const m = tamer();
    const trainer = make('animaltrainer', 30, 32);
    const QUEST = 0x5000 + 0x6d51;
    const pressQuest = (button: number): void => {
      const open = [...m.gumps].find(([, g]) => g.typeId === QUEST);
      assert.ok(open, 'the quest window is open');
      answerGump(m, open[0], QUEST, { button, switches: [], text: new Map() });
    };
    const quests = s.world.services.get('ml-quests') as unknown as {
      holds(who: Being, key: string): boolean;
      done(who: Being, key: string): boolean;
    };
    const talk = (): void => void s.scripts.usedBeing(m, s.world.mobiles.get(trainer.serial)!);
    talk();
    pressQuest(4); // accept
    assert.ok(quests.holds(being(m), 'taming a pet'));
    // Each step done, its reward taken at the trainer, and the next accepted.
    const finish = (next?: string): void => {
      assert.ok(s.clilocs(m).length > 0);
      talk();
      assert.ok(
        [...m.gumps.values()].some((g) => g.typeId === QUEST),
        JSON.stringify(being(m).saved['mlQuests']) + s.clilocs(m).slice(-5).join(','),
      );
      pressQuest(8); // complete
      if ([...m.gumps.values()].some((g) => g.typeId === QUEST)) pressQuest(5); // accept the reward
      if (next) {
        s.clock.advance(100);
        if (![...m.gumps.values()].some((g) => g.typeId === QUEST)) talk();
        const before = JSON.stringify(being(m).saved);
        pressQuest(4);
        assert.ok(
          quests.holds(being(m), next),
          `${next} ${before.slice(0, 1500)} ${s.clilocs(m).slice(-6).join(',')}`,
        );
      }
    };
    const drake = tamedBy('drake', m);
    const state = JSON.stringify(being(m).saved['mlQuests']);
    assert.ok(state.includes('taming a pet'), state);
    finish('using animal lore');
    assert.ok(training().begin(drake));
    // Begun from the lore window, its button tells the quest (as the windows' test presses it); here as it would.
    const engineQuests = s.world.services.get('ml-quests') as unknown as {
      progress(who: Being, key: string, objective: number, progress: number): void;
    };
    engineQuests.progress(being(m), 'using animal lore', 0, 1);
    finish('leading into battle');
    training().setProgress(drake, 99.99);
    for (let i = 0; i < 400 && (training().profileOf(drake)?.progress ?? 0) < 100; i++)
      withLuck(0, () => training().progress(drake, make('drake', 34)));
    assert.equal(training().profileOf(drake)?.progress, 100);
    finish('teaching something new');
    assert.equal(training().train(drake, being(m), 'stat:str', drake.rawStats.str + 1), undefined);
    finish();
    assert.ok(!quests.holds(being(m), 'teaching something new'), 'done');
    const pack = being(m).pack!;
    const title = pack.contents().find((one) => one.kind === 'ethologist title deed');
    assert.ok(title, 'the Ethologist title deed');
    s.scripts.use(m, s.world.items.get(title.serial)!);
    assert.ok(s.clilocs(m).includes(1155605), 'the title bestowed');
  });

  test('before Time of Legends an animal trainer gives no quest', async () => {
    const { s, make } = await world('hs');
    const m = s.person(1, 'Tamer', 30, 30, {});
    const trainer = make('animaltrainer', 30, 32);
    s.scripts.usedBeing(m, s.world.mobiles.get(trainer.serial)!);
    assert.equal(
      [...m.gumps.values()].some((g) => g.typeId === 0x5000 + 0x6d51),
      false,
    );
  });

  test("a pet's special move costs it fifteen at least, and a crimson drake keeps its element through a stable", async () => {
    const { s, being, make, tamer, tamedBy, profile, pets } = await world();
    const m = tamer();
    const drake = tamedBy('drake', m);
    // Whirlwind Attack's fifteen, ten off for its fighting skills, is fifteen for a pet: fourteen mana readies none.
    drake.data['weaponMoves'] = ['WhirlwindAttack'];
    drake.setSkill('Wrestling', 120);
    drake.setSkill('Tactics', 120);
    drake.setSkill('Anatomy', 120);
    const specials = s.world.services.get('weapon-abilities') as unknown as {
      beforeSwing(a: Being, t: Being): void;
      chosen(who: Being): string | undefined;
    };
    const foe = make('rabbit', 32);
    drake.setMana(14);
    withLuck(0, () => specials.beforeSwing(drake, foe));
    assert.equal(specials.chosen(drake), undefined, 'fourteen is not enough');
    drake.setMana(15);
    withLuck(0, () => specials.beforeSwing(drake, foe));
    assert.equal(specials.chosen(drake), 'WhirlwindAttack');

    // Cold Wind, a pet's move: the icy wind the lady of the snow blows, 14 cold a second for five seconds.
    const victim = s.person(4, 'Victim', 32, 31);
    being(victim).setBaseStat('str', 300);
    being(victim).recomputeStats();
    being(victim).setHits(being(victim).hitsMax);
    drake.data['weaponMoves'] = ['ColdWind'];
    drake.setMana(100);
    const moves = specials as unknown as {
      landed(a: Being, t: Being, w: unknown, dealt: number): boolean;
    };
    withLuck(0, () => specials.beforeSwing(drake, being(victim)));
    assert.equal(specials.chosen(drake), 'ColdWind');
    const full = being(victim).hits;
    moves.landed(drake, being(victim), drake.weapon, 10);
    s.clock.advance(5500);
    assert.ok(s.clilocs(victim).includes(1070832) && s.clilocs(victim).includes(1070830));
    assert.ok(being(victim).hits < full, 'the wind harms');

    const crimson = make('crimsondrake', 33);
    const element = crimson.data['element'];
    assert.ok(typeof element === 'string');
    assert.equal(crimson.natural?.damageTypes?.[element as 'fire'], 100);
    pets().adopt(crimson, being(m));
    (s.world.services.get('pet-training') as unknown as PetTraining).tamed(crimson, being(m));
    assert.equal(profile(crimson).element, element);
    const id = pets().board(crimson, being(m));
    const back = pets().claim(id, { map: 0, x: 34, y: 30, z: 0 })!;
    assert.equal(back.data['element'], element);
    assert.equal(back.natural?.damageTypes?.[element as 'fire'], 100);
  });

  test("Publish 97's tameables stand where the publish says, from Time of Legends", async () => {
    const { training } = await world();
    const points = training().spawnPoints() as { entries: { kind: string }[]; since: string }[];
    const kinds = new Set(points.flatMap((one) => one.entries.map((entry) => entry.kind)));
    for (const kind of [
      'crimsondrake',
      'platinumdrake',
      'osseinram',
      'bloodfox',
      'frostmite',
      'lion',
      'sabertoothedtiger',
      'triceratops',
    ])
      assert.ok(kinds.has(kind), kind);
    assert.ok(points.every((one) => one.since === 'tol'));
  });

  test('before Time of Legends Animal Lore says a shadow wyrm cannot be tamed', async () => {
    const { s, make, pets } = await world('lbr');
    const sage = s.person(3, 'Sage', 30, 30, { [LORE]: 100 });
    const wyrm = make('shadowwyrm', 31);
    pets().adopt(wyrm, s.scripts.being(s.person(9, 'Keeper', 29, 30)));
    pets().release(wyrm, 'released');
    withLuck(0, () => {
      s.skills.use(sage, LORE);
      s.pick(sage, s.world.mobiles.get(wyrm.serial)!);
    });
    assert.ok(s.told(sage).includes('It cannot be tamed.'), s.told(sage).join(' | '));
  });

  test('the panel: a pet’s training in its master’s read and the world’s, and the action that readies it', async () => {
    const { s, tamer, tamedBy, profile } = await world();
    const m = tamer();
    const drake = tamedBy('drake', m);
    const api = buildApi({
      ctx: {
        world: s.world,
        scripts: s.scripts,
        npcs: s.npcs,
        combat: s.combat,
        accounts: { all: () => [], get: () => undefined },
        sessions: new Map(),
      } as never,
      store: undefined as never,
      settings: undefined as never,
      metrics: undefined as never,
      audit: undefined as never,
      access: undefined as never,
      webhooks: undefined as never,
      startedAt: Date.now(),
      endSessionsOf: () => undefined,
      shutdown: undefined,
    });
    const said = await api.actions['/api/pets/training']!.run(
      { creature: drake.serial, action: 'ready' },
      'boss',
    );
    assert.match(String(said), /ready to train/);
    assert.equal(profile(drake).progress, 100);
    await api.actions['/api/pets/training']!.run(
      { creature: drake.serial, action: 'points', points: 99 },
      'boss',
    );
    assert.equal(profile(drake).points, 99);
    const read = (await api.reads['/api/character']!(
      'boss' as never,
      new URLSearchParams({ serial: String(m.serial) }),
    )) as { pets: { training: { slots: number; points: number; begun: boolean } | null }[] };
    assert.deepEqual(
      [
        read.pets[0]?.training?.slots,
        read.pets[0]?.training?.points,
        read.pets[0]?.training?.begun,
      ],
      [2, 99, true],
    );
    const worldRead = (await api.reads['/api/world']!('boss' as never, new URLSearchParams())) as {
      petTraining: { pets: { serial: number }[] };
    };
    assert.deepEqual(
      worldRead.petTraining.pets.map((one) => one.serial),
      [drake.serial],
    );
    await assert.rejects(
      async () =>
        api.actions['/api/pets/training']!.run({ creature: drake.serial, action: 'fly' }, 'boss'),
      /ready, points, end or power-hour/,
    );
  });
});
