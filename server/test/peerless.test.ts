import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Creature } from '../src/scripting/index.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { drop, lift } from '../src/world/inventory.ts';
import { answerGump } from '../src/world/interaction.ts';
import type { Instances } from '../scripts/game/instances/_api.ts';
import { bestiary } from './support/game.ts';
import { scene, withLuck } from './support/scene.ts';

interface AltarState {
  owner?: number;
  offered: string[];
  boss?: number;
  corpse?: number;
  slain?: boolean;
  fighters: number[];
  keys: number[];
  helpers: number[];
}
interface Built {
  altar: number;
  pad: number;
  pillars: number[];
  gate?: number;
}
interface Status {
  id: string;
  state: string;
  raised: boolean;
  fighters: number;
  masterKeys: number;
}
interface Peerless {
  generate(): number;
  remove(): number;
  status(): Status[];
  reset(id: string): boolean;
  protected(who: Being): boolean;
  ointment(who: Being): boolean;
  helper(
    boss: Being,
    kind: string,
    at: { map: number; x: number; y: number; z: number },
  ): Being | undefined;
}

const KINDS = [
  'monstrous interred grizzle',
  'lady melisande',
  'shimmering effusion',
  'dread horn',
  'travesty',
  'chief paroxysmus',
  'enslaved satyr',
  'reaper',
  'insane dryad',
  'stone harpy',
  'mantra effervescence',
  'corporeal brume',
  'fetid essence',
  'bulbous putrification',
  'dragons flame mage',
  'serpents fang assassin',
  'tigers claw thief',
  'skeleton',
].map((key) => key.replaceAll(' ', ''));

const map = (id: number, name: string, width: number, height: number, since?: string) => ({
  id,
  name,
  fileIndex: id,
  width,
  height,
  trammelRules: id !== 0,
  ...(since ? { since } : {}),
  tiles: undefined,
});

async function world(era: 'ml' | 'se' = 'ml') {
  const s = scene();
  s.world.maps.set(0, map(0, 'Felucca', 7168, 4096) as never);
  s.world.maps.set(1, map(1, 'Trammel', 7168, 4096, 'uor') as never);
  s.world.maps.set(2, map(2, 'Ilshenar', 2304, 1600, 'lbr') as never);
  s.world.maps.set(3, map(3, 'Malas', 2560, 2048, 'aos') as never);
  s.world.maps.set(4, map(4, 'Tokuno', 1448, 1448, 'se') as never);
  const wanted = new Set(KINDS);
  for (const kind of await bestiary()) if (wanted.has(kind.key)) s.scripts.builtin(kind);
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const peerless = s.world.services.get('peerless') as unknown as Peerless;
  const data = () => s.world.scriptData.get('peerless');
  const state = (id: string): AltarState =>
    ((data()?.get('altars') as Record<string, AltarState> | undefined)?.[id] ?? {
      offered: [],
      fighters: [],
      keys: [],
      helpers: [],
    }) as AltarState;
  const built = (id: string): Built => (data()?.get('built') as Record<string, Built>)[id]!;
  const at = (who: Mobile, mapId: number, x: number, y: number, z = 0): void =>
    s.world.relocate(who, { x, y, z, map: mapId });
  let serial = 1;
  const player = (name: string, mapId: number, x: number, y: number, z = 0): Mobile => {
    const who = s.person(serial++, name, 30, 30);
    at(who, mapId, x, y, z);
    return who;
  };
  const being = (who: Mobile): Being => s.scripts.being(who);
  const give = (who: Mobile, kind: string): ItemRecord =>
    s.world.items.get(being(who).give(kind)!.serial)!;
  /** Drops something from the pack onto an item, as a client would. */
  const offer = (who: Mobile, item: ItemRecord, onto: number): void => {
    lift(s.world, who, item.serial, item.amount);
    drop(s.world, who, item.serial, 0, 0, 0, onto);
  };
  const inPack = (who: Mobile, kind: string): ItemRecord[] => {
    const pack = s.world.items.equippedOn(who.serial, 21)!;
    return s.world.items
      .childrenOf(pack.serial)
      .filter((item) => s.scripts.thing(item)?.kind === kind);
  };
  const press = (who: Mobile, button: number): void => {
    const [id, open] = [...who.gumps.entries()].at(-1)!;
    s.answer(who, id, open.typeId, button);
  };
  const boss = (id: string): Mobile | undefined =>
    state(id).boss !== undefined ? s.world.mobiles.get(state(id).boss!) : undefined;
  const creature = (mobile: Mobile): Creature => s.scripts.being(mobile) as Creature;
  /** Has a creature think once, now. */
  const think = (mobile: Mobile): void => creature(mobile).engine.creatureThinks(creature(mobile));
  /** Lets whatever a creature does now and then be done at once. */
  const putOffNothing = (mobile: Mobile): void => {
    for (const key of Object.keys(creature(mobile).data))
      if (key.startsWith('next ')) delete creature(mobile).data[key];
  };
  /** Sets an altar's fighters straight into its keeping, for a boss's own tests. */
  const fightersOf = (id: string, who: Mobile[]): void => {
    const altars = data()?.get('altars') as Record<string, AltarState>;
    s.world.setScriptData('peerless', 'altars', {
      ...altars,
      [id]: { ...altars[id]!, fighters: who.map((one) => one.serial) },
    });
  };
  /** Wakes an altar's master by its whole offering, made by a new owner beside the altar. */
  const awaken = (
    id: string,
    keys: string[],
    mapId: number,
    x: number,
    y: number,
    z = 0,
  ): Mobile => {
    const owner = player('Owner', mapId, x, y, z);
    const b = built(id);
    const targets = b.pillars.length > 0 ? b.pillars : keys.map(() => b.altar);
    keys.forEach((kind, i) => {
      const onto = s.world.items.get(targets[i]!)!.place as { x: number; y: number };
      if (b.pillars.length > 0) at(owner, mapId, onto.x + 1, onto.y, z);
      offer(owner, give(owner, kind), targets[i]!);
    });
    at(owner, mapId, x, y, z);
    return owner;
  };
  return {
    s,
    peerless,
    state,
    built,
    at,
    player,
    being,
    give,
    offer,
    inPack,
    press,
    boss,
    creature,
    think,
    putOffNothing,
    fightersOf,
    awaken,
  };
}

const WEALD = [
  'blighted cotton',
  'gnaws fang',
  'irks brain',
  'lissiths silk',
  'sabrixs eye',
  'thorny briar',
];
const PRISM = [
  'jagged crystals',
  'broken crystals',
  'pieces of crystal',
  'crushed crystals',
  'scattered crystals',
  'shattered crystals',
];
const PALACE = [
  'coagulated legs',
  'partially digested torso',
  'gelatanous skull',
  'spleen of the putrefier',
];

describe("Mondain's Legacy's peerless altars", () => {
  test("nothing of them before Mondain's Legacy", async () => {
    const { peerless } = await world('se');
    assert.equal(peerless?.generate?.() ?? 0, 0);
  });

  test('the keys go in in any order, by the owner alone; a wrong key and a second of a kind are refused; unfinished in 30 s a kind, it resets', async () => {
    const { s, peerless, state, built, player, give, offer } = await world();
    assert.ok(peerless.generate() > 0);
    const altar = built('weald:2').altar;
    const owner = player('Owner', 2, 2170, 1256, -60);
    const other = player('Other', 2, 2171, 1256, -60);
    offer(owner, give(owner, 'sabrixs eye'), altar);
    assert.ok(s.clilocs(owner).includes(1074575), 'You have activated this object!');
    assert.equal(state('weald:2').owner, owner.serial);
    offer(other, give(other, 'irks brain'), altar);
    assert.ok(s.told(other).some((line) => line.includes('has already activated')));
    offer(owner, give(owner, 'librarians key'), altar);
    offer(owner, give(owner, 'sabrixs eye'), altar);
    assert.equal(s.clilocs(owner).filter((n) => n === 1072682).length, 2, 'not the proper key');
    offer(owner, give(owner, 'blighted cotton'), altar);
    assert.deepEqual(state('weald:2').offered, ['sabrixs eye', 'blighted cotton']);
    s.clock.advance(180_500);
    assert.ok(s.clilocs(owner).includes(1072679), 'Your realm offering has reset');
    assert.equal(state('weald:2').owner, undefined);
    assert.deepEqual(state('weald:2').offered, []);
  });

  test('the offering complete, the master appears and the owner has three master keys; the Palace gives sixteen ointments', async () => {
    const { s, peerless, state, inPack, boss, awaken } = await world();
    peerless.generate();
    const owner = awaken('bedlam:3', ['librarians key'], 3, 86, 1628);
    assert.ok(s.clilocs(owner).includes(1072678), 'You have awakened the master of this realm');
    assert.equal(s.clilocs(owner).filter((n) => n === 1072680).length, 3);
    assert.equal(inPack(owner, 'bedlam key').length, 3);
    assert.equal(boss('bedlam:3')?.name, 'a monstrous interred grizzle');
    assert.equal(state('bedlam:3').keys.length, 3);
    const chief = awaken('palace:1', PALACE, 1, 6511, 507, -34);
    assert.equal(inPack(chief, 'paroxysmus key').length, 16);
    assert.equal(boss('palace:1')?.name, 'a chief paroxysmus');
    s.clock.advance(1_100);
    assert.equal(state('palace:1').helpers.length, 3, 'three bulbous putrifications');
  });

  test("a master key asks the holder's party within 25 tiles, and brings in those who say yes with their pets within 5", async () => {
    const { s, peerless, state, inPack, press, awaken, player, being, at } = await world();
    peerless.generate();
    const owner = awaken('bedlam:3', ['librarians key'], 3, 86, 1628);
    const friend = player('Friend', 3, 90, 1628);
    const far = player('Far', 3, 120, 1628);
    const party = (sub: number, ...rest: number[]): Buffer => {
      const body = [0x00, 0x06, sub, ...rest];
      return Buffer.from([0xbf, (body.length + 3) >> 8, (body.length + 3) & 0xff, ...body]);
    };
    const u32 = (n: number): number[] => [
      (n >>> 24) & 0xff,
      (n >>> 16) & 0xff,
      (n >>> 8) & 0xff,
      n & 0xff,
    ];
    for (const mate of [friend, far]) {
      s.scripts.packet(owner, 0xbf, party(0x01));
      s.pick(owner, mate);
      s.scripts.packet(mate, 0xbf, party(0x08, ...u32(owner.serial)));
    }
    const pet = s.npcs.spawn('skeleton', { map: 3, x: 87, y: 1629, z: 0 }, 0)!;
    s.pets().adopt(s.scripts.being(pet) as Creature, being(owner));
    const farPet = s.npcs.spawn('skeleton', { map: 3, x: 95, y: 1629, z: 0 }, 0)!;
    s.pets().adopt(s.scripts.being(farPet) as Creature, being(owner));
    at(owner, 3, 86, 1628);
    const key = inPack(owner, 'bedlam key')[0]!;
    s.scripts.use(owner, key);
    assert.equal(friend.gumps.size, 1, 'the friend within 25 is asked');
    assert.equal(far.gumps.size, 0, 'not one farther off');
    press(friend, 1);
    assert.deepEqual([friend.x, friend.y], [101, 1623]);
    press(owner, 1);
    assert.deepEqual([owner.x, owner.y], [101, 1623]);
    assert.deepEqual([pet.x, pet.y], [101, 1623], 'a pet within five comes');
    assert.deepEqual([farPet.x, farPet.y], [95, 1629], 'one farther off stays');
    assert.deepEqual(state('bedlam:3').fighters.sort(), [owner.serial, friend.serial].sort());
    assert.equal(inPack(owner, 'bedlam key').length, 2, 'the key is used up as its holder goes in');
  });

  test('ninety minutes on, the fighters have failed and are put out', async () => {
    const { s, peerless, state, inPack, press, awaken, boss } = await world();
    peerless.generate();
    const owner = awaken('bedlam:3', ['librarians key'], 3, 86, 1628);
    s.scripts.use(owner, inPack(owner, 'bedlam key')[0]!);
    press(owner, 1);
    const grizzle = boss('bedlam:3')!;
    s.clock.advance(5_405_000);
    assert.ok(s.clilocs(owner).includes(1075611), 'told how long is left');
    assert.ok(s.clilocs(owner).includes(1072258), 'You failed to complete an objective in time!');
    assert.ok(grizzle.dead || !s.world.mobiles.has(grizzle.serial), 'the master is gone');
    assert.deepEqual([owner.map, owner.x, owner.y], [3, 2068, 1372]);
    assert.equal(state('bedlam:3').owner, undefined);
    assert.equal(inPack(owner, 'bedlam key').length, 0, 'the keys go too');
  });

  test('slain, the fighters may stay fifteen minutes; then the body goes and the altar is free', async () => {
    const { s, peerless, state, inPack, press, awaken, boss } = await world();
    peerless.generate();
    const owner = awaken('bedlam:3', ['librarians key'], 3, 86, 1628);
    s.scripts.use(owner, inPack(owner, 'bedlam key')[0]!);
    press(owner, 1);
    s.combat.kill(boss('bedlam:3')!, owner);
    assert.ok(s.clilocs(owner).includes(1072681), 'The master of this realm has been slain!');
    assert.equal(inPack(owner, 'bedlam key').length, 0, 'the master keys are gone');
    const corpse = state('bedlam:3').corpse!;
    assert.ok(s.world.items.get(corpse), 'its body lies there');
    assert.equal(peerless.status().find((one) => one.id === 'bedlam:3')?.state, 'slain');
    s.clock.advance(15 * 60_000 + 2_000);
    assert.equal(s.world.items.get(corpse), undefined, 'the body is gone');
    assert.deepEqual([owner.x, owner.y], [2068, 1372], 'put out');
    assert.equal(peerless.status().find((one) => one.id === 'bedlam:3')?.state, 'idle');
  });

  test('the pad out asks a living fighter, puts out a ghost at once; the last out with no key left ends it, leaving a fallen body', async () => {
    const { s, peerless, state, inPack, press, awaken, boss, built, at, player } = await world();
    peerless.generate();
    const owner = awaken('bedlam:3', ['librarians key'], 3, 86, 1628);
    s.scripts.use(owner, inPack(owner, 'bedlam key')[0]!);
    press(owner, 1);
    // Slain, its master keys are gone.
    s.combat.kill(boss('bedlam:3')!, owner);
    assert.equal(state('bedlam:3').keys.length, 0);
    const corpse = state('bedlam:3').corpse!;
    const pad = s.world.items.get(built('bedlam:3').pad)!;
    const ghost = player('Ghost', 3, 102, 1620, 50);
    s.world.setScriptData('peerless', 'altars', {
      ...(s.world.scriptData.get('peerless')?.get('altars') as object),
      'bedlam:3': { ...state('bedlam:3'), fighters: [owner.serial, ghost.serial] },
    });
    s.combat.kill(ghost, ghost);
    const step = (who: Mobile): void =>
      (
        s.world.services.get('peerless') as unknown as { stepPad(pad: unknown, who: Being): void }
      ).stepPad(s.scripts.thing(pad), s.scripts.being(who));
    step(ghost);
    assert.deepEqual([ghost.x, ghost.y], [2068, 1372], 'a ghost is put out at once');
    assert.equal(state('bedlam:3').owner, owner.serial, 'not yet over: one is still inside');
    at(owner, 3, 99, 1617, 50);
    step(owner);
    const [id, open] = [...owner.gumps.entries()].at(-1)!;
    // "Yes", the first of its round buttons, and the confirm button.
    answerGump(owner, id, open.typeId, { button: 2, switches: [1], text: new Map() });
    assert.deepEqual([owner.x, owner.y], [2068, 1372], 'carried out');
    assert.equal(state('bedlam:3').owner, undefined, 'the last one out ends it');
    assert.ok(s.world.items.get(corpse), 'but the body is left for its loot');
  });

  test("the Prism's pillars each take their own crystal and glow; all six in, the Effusion wakes and they are themselves again", async () => {
    const { s, peerless, state, built, player, give, offer, boss, at } = await world();
    peerless.generate();
    const owner = player('Owner', 1, 6507, 167, 0);
    const pillars = built('prism:1').pillars;
    assert.equal(pillars.length, 6);
    offer(owner, give(owner, 'broken crystals'), pillars[0]!);
    assert.ok(s.clilocs(owner).includes(1072682), 'the wrong crystal for that pillar');
    PRISM.forEach((kind, i) => {
      const spot = s.world.items.get(pillars[i]!)!.place as { x: number; y: number };
      at(owner, 1, spot.x + 1, spot.y);
      offer(owner, give(owner, kind), pillars[i]!);
      if (i < 5) assert.equal(s.world.items.get(pillars[i]!)?.hue, 36, `pillar ${i} glows`);
    });
    assert.equal(boss('prism:1')?.name, 'a shimmering effusion');
    s.clock.advance(1_100);
    assert.equal(s.world.items.get(pillars[0]!)?.hue, 0x581);
    assert.equal(s.world.items.get(pillars[5]!)?.hue, 0x481);
    assert.equal(state('prism:1').offered.length, 0);
  });

  test("the Palace's ointment is the owner's party's alone, keeps off the acid, and its gate lets only fighters through", async () => {
    const { s, peerless, state, inPack, built, awaken, player, being, at } = await world();
    peerless.generate();
    const owner = awaken('palace:1', PALACE, 1, 6511, 507, -34);
    const stranger = player('Stranger', 1, 6512, 507, -34);
    const ointment = inPack(owner, 'paroxysmus key')[0]!;
    // Handed to someone of no party, it does nothing for them.
    const theirs = s.scripts.being(stranger).give('paroxysmus key')!;
    theirs.set('altar', 'palace:1');
    s.scripts.use(stranger, s.world.items.get(theirs.serial)!);
    assert.equal(peerless.ointment(being(stranger)), false);
    s.scripts.use(owner, ointment);
    assert.ok(s.clilocs(owner).includes(1074603));
    assert.equal(peerless.protected(being(owner)), true);
    assert.ok(state('palace:1').fighters.includes(owner.serial));
    const gate = s.world.items.get(built('palace:1').gate!)!;
    at(owner, 1, 6518, 493, -50);
    at(stranger, 1, 6519, 493, -50);
    s.scripts.use(stranger, gate);
    assert.deepEqual([stranger.x, stranger.y], [6519, 493], 'no fighter, no way through');
    s.scripts.use(owner, gate);
    assert.ok(s.clilocs(owner).includes(1075070));
    assert.deepEqual([owner.x, owner.y], [6519, 381]);
    s.clock.advance(300_500);
    assert.equal(peerless.protected(being(owner)), false, 'five minutes, and it has worn off');
  });

  test('each fight is an instance: opened as its master wakes, its fighters its members where the altar put them, ended as the altar is free', async () => {
    const { s, peerless, state, inPack, press, awaken, boss, being } = await world();
    peerless.generate();
    const lairs = () => s.world.services.get('instances') as unknown as Instances;
    const owner = awaken('bedlam:3', ['librarians key'], 3, 86, 1628);
    const lair = lairs()
      .all()
      .find((one) => one.kind === 'peerless bedlam')!;
    assert.ok(lair, 'opened as the master wakes');
    assert.equal(lair.title, 'Bedlam');
    assert.deepEqual(lair.members, [], 'nobody in it yet');
    s.scripts.use(owner, inPack(owner, 'bedlam key')[0]!);
    press(owner, 1);
    assert.deepEqual([owner.x, owner.y], [101, 1623]);
    assert.deepEqual(lair.members, [owner.serial]);
    assert.equal(
      being(owner).saved['instanceHome'],
      undefined,
      'the altar, not the instance, carries them out',
    );
    // The Palace's ointment makes a member of one who is still outside, by the river.
    const chief = awaken('palace:1', PALACE, 1, 6511, 507, -34);
    s.scripts.use(chief, inPack(chief, 'paroxysmus key')[0]!);
    const palace = lairs()
      .all()
      .find((one) => one.kind === 'peerless palace')!;
    assert.deepEqual(palace.members, [chief.serial]);
    assert.deepEqual([chief.x, chief.y], [6511, 507], 'not moved');
    // Slain, and fifteen minutes on: the altar free and its instance ended.
    s.combat.kill(boss('bedlam:3')!, owner);
    assert.ok(lair.open, 'open while they may stay');
    s.clock.advance(15 * 60_000 + 2_000);
    assert.equal(lair.open, false);
    assert.equal(state('bedlam:3').owner, undefined);
    assert.ok(!s.told(owner).some((line) => /ended while you were away/.test(line)));
  });

  test('staff put a fighter out of its instance (carried out as by the pad), or end it (as a reset)', async () => {
    const { s, peerless, state, inPack, press, awaken, boss, being } = await world();
    peerless.generate();
    const owner = awaken('bedlam:3', ['librarians key'], 3, 86, 1628);
    s.scripts.use(owner, inPack(owner, 'bedlam key')[0]!);
    press(owner, 1);
    const lairs = s.world.services.get('instances') as unknown as Instances;
    assert.ok(lairs.leave(being(owner), 'staff'));
    assert.deepEqual([owner.map, owner.x, owner.y], [3, 2068, 1372]);
    assert.ok(s.clilocs(owner).includes(1072677), 'You have been transported out of this room.');
    assert.deepEqual(state('bedlam:3').fighters, []);
    assert.ok(boss('bedlam:3'), 'two master keys are still out: the fight goes on');
    const lair = lairs.all().find((one) => one.kind === 'peerless bedlam')!;
    assert.ok(lair.open);
    const grizzle = boss('bedlam:3')!;
    lair.end('staff');
    assert.equal(state('bedlam:3').owner, undefined, 'the altar is free');
    assert.ok(grizzle.dead || !s.world.mobiles.has(grizzle.serial), 'its master gone');
    assert.equal(inPack(owner, 'bedlam key').length, 0, 'and the keys');
    assert.equal(peerless.status().find((one) => one.id === 'bedlam:3')?.state, 'idle');
  });

  test('a fight and its instance outlast a restart: its master there still, as it stood, with the time that was left', async () => {
    const { s, peerless, inPack, press, awaken, boss, being } = await world();
    peerless.generate();
    const owner = awaken('bedlam:3', ['librarians key'], 3, 86, 1628);
    s.scripts.use(owner, inPack(owner, 'bedlam key')[0]!);
    press(owner, 1);
    boss('bedlam:3')!.hits = 100;
    const serial = boss('bedlam:3')!.serial;
    const helper = peerless.helper(being(boss('bedlam:3')!), 'enslaved satyr', {
      map: 3,
      x: 86,
      y: 1628,
      z: 0,
    })!;
    assert.ok(helper, 'a helper');
    s.clock.advance(60 * 60_000);
    const hits = boss('bedlam:3')!.hits;
    const lairOf = (r: typeof s) =>
      (r.world.services.get('instances') as unknown as Instances)
        .all()
        .find((one) => one.kind === 'peerless bedlam');
    const id = lairOf(s)!.id;
    const again = s.restart();
    for (const [mapId, name, width, height] of [
      [0, 'Felucca', 7168, 4096],
      [1, 'Trammel', 7168, 4096],
      [3, 'Malas', 2560, 2048],
    ] as const)
      again.world.maps.set(mapId, map(mapId, name, width, height) as never);
    for (const kind of await bestiary()) if (KINDS.includes(kind.key)) again.scripts.builtin(kind);
    await again.scripts.load(null);
    again.clock.advance(1_100);
    const after = (
      again.world.scriptData.get('peerless')?.get('altars') as Record<string, AltarState>
    )['bedlam:3']!;
    const grizzle = again.world.mobiles.get(after.boss!)!;
    assert.ok(grizzle && !grizzle.dead, 'there still');
    assert.equal(grizzle.serial, serial, 'the same master, not a second');
    assert.equal(
      [...again.world.mobiles.values()].filter((one) => one.npc?.kind === grizzle.npc?.kind).length,
      1,
    );
    assert.ok(grizzle.hits < grizzle.hitsMax && grizzle.hits >= hits, 'hurt as it was');
    assert.deepEqual(after.fighters, [owner.serial]);
    const lair = lairOf(again)!;
    assert.equal(lair.id, id, 'the same instance');
    assert.deepEqual(lair.members, [owner.serial]);
    // Thirty minutes were left: past them it has failed.
    again.clock.advance(30 * 60_000 + 5 * 60_000);
    const done = (
      again.world.scriptData.get('peerless')?.get('altars') as Record<string, AltarState>
    )['bedlam:3']!;
    assert.equal(done.owner, undefined, 'its clock ran on from where it was');
    assert.equal(lair.open, false);
    assert.ok(!again.world.mobiles.has(serial), 'its master gone with it');
    assert.ok(!again.world.mobiles.has(helper.serial), 'and its helper, saved with it');
  });

  test('an encounter outlasts the scripts being read again', async () => {
    const { s, peerless, state, awaken } = await world();
    peerless.generate();
    const owner = awaken('bedlam:3', ['librarians key'], 3, 86, 1628);
    const before = state('bedlam:3');
    await s.scripts.load(null);
    const again = s.world.services.get('peerless') as unknown as Peerless;
    assert.equal(state('bedlam:3').boss, before.boss);
    assert.equal(again.status().find((one) => one.id === 'bedlam:3')?.state, 'awake');
    assert.equal(state('bedlam:3').owner, owner.serial);
    s.clock.advance(5_405_000);
    assert.equal(state('bedlam:3').owner, undefined, 'and its clock runs on');
  });
});

describe('the peerless masters', () => {
  test('Lady Melisande comes with four satyrs, and takes life between a fortieth and a tenth of her health', async () => {
    const { s, peerless, state, boss, awaken, creature, being, player, think, putOffNothing } =
      await world();
    peerless.generate();
    awaken('grove:1', ['dryads blessing'], 1, 6502, 876);
    s.clock.advance(1_100);
    const satyrs = state('grove:1').helpers.map((serial) => s.world.mobiles.get(serial)!);
    assert.equal(satyrs.length, 4);
    assert.deepEqual(satyrs.map((one) => [one.x, one.y]).sort(), [
      [6485, 945],
      [6486, 948],
      [6487, 945],
      [6488, 947],
    ]);
    const melisande = boss('grove:1')!;
    const victim = player('Victim', 1, melisande.x + 1, melisande.y, melisande.z);
    victim.hits = 80;
    creature(melisande).attack(being(victim));
    melisande.hits = melisande.hitsMax * 0.05;
    const was = melisande.hits;
    withLuck(0.99, () => think(melisande));
    assert.ok(melisande.hits >= was + 40, 'half the victim’s 80');
    assert.ok(melisande.hits > was, 'some of the victim’s life is hers');
    assert.ok(s.clilocs(victim).includes(1075117));
    // Above a tenth, no more.
    melisande.hits = melisande.hitsMax * 0.2;
    const now = melisande.hits;
    putOffNothing(melisande);
    withLuck(0.99, () => think(melisande));
    assert.equal(melisande.hits, now);
  });

  test('the Grizzle spills infernal ooze when hurt, gone again in thirty-five seconds', async () => {
    const { s, peerless, boss, awaken, being, player } = await world();
    peerless.generate();
    awaken('bedlam:3', ['librarians key'], 3, 86, 1628);
    const grizzle = boss('bedlam:3')!;
    const hero = player('Hero', 3, grizzle.x + 1, grizzle.y, grizzle.z);
    withLuck(0.01, () => s.scripts.being(grizzle).damage(10, being(hero)));
    const oozes = () =>
      [...s.world.items.all()].filter((item) => s.scripts.thing(item)?.kind === 'infernal ooze');
    assert.equal(oozes().length, 1);
    s.clock.advance(36_000);
    assert.equal(oozes().length, 0);
  });

  test("the Shimmering Effusion's waves are as many as its fighters, five at most", async () => {
    const { peerless, state, boss, awaken, creature, being, player, fightersOf, think } =
      await world();
    peerless.generate();
    awaken('prism:1', PRISM, 1, 6509, 166);
    const effusion = boss('prism:1')!;
    const seven = Array.from({ length: 7 }, (_, i) =>
      player(`F${i}`, 1, effusion.x + 1, effusion.y + i, effusion.z),
    );
    fightersOf('prism:1', seven);
    creature(effusion).attack(being(seven[0]!));
    effusion.hits = effusion.hitsMax * 0.7;
    withLuck(0.05, () => think(effusion));
    assert.equal(state('prism:1').helpers.length, 5);
    fightersOf('prism:1', seven.slice(0, 2));
    effusion.hits = effusion.hitsMax * 0.5;
    withLuck(0.05, () => think(effusion));
    assert.equal(state('prism:1').helpers.length, 7, 'two more for two fighters');
  });

  test("the Dread Horn's stomp takes twenty less a twentieth of Resisting Spells, but never more than leaves one point", async () => {
    const { s, peerless, boss, awaken, creature, being, player, think } = await world();
    peerless.generate();
    awaken('weald:2', WEALD, 2, 2170, 1256, -60);
    const horn = boss('weald:2')!;
    const hero = player('Hero', 2, horn.x + 2, horn.y, horn.z);
    const weak = player('Weak', 2, horn.x + 3, horn.y, horn.z);
    s.scripts.being(weak).setRawStat('int', 10);
    weak.int = 10;
    creature(horn).attack(being(hero));
    const [str, dex] = [being(hero).str, being(hero).dex];
    withLuck(0.05, () => think(horn));
    assert.ok(s.clilocs(hero).includes(1075081));
    // A human's Resisting Spells is twenty at least: 20 - 1.04 is eighteen.
    assert.equal(s.scripts.being(hero).str, str - 18);
    assert.equal(s.scripts.being(hero).dex, dex - 18);
    assert.equal(s.scripts.being(weak).int, 1, 'never below one');
  });

  test('Travesty takes a player’s shape for a minute; below 2,000 the Black Order come, once', async () => {
    const { s, peerless, state, boss, awaken, creature, being, player, think } = await world();
    peerless.generate();
    awaken('citadel:3', ['tiger claw key', 'serpent fang key', 'dragon flame key'], 3, 89, 1886);
    const travesty = boss('citadel:3')!;
    const hero = player('Hero', 3, travesty.x + 1, travesty.y, travesty.z);
    withLuck(0.2, () => s.scripts.being(travesty).damage(10, being(hero)));
    assert.equal(travesty.name, 'Hero (Travesty)');
    assert.equal(travesty.body, 400);
    // Out of his way while the minute passes.
    s.world.relocate(hero, { map: 3, x: 300, y: 300, z: 0 });
    creature(travesty).stopFighting();
    s.clock.advance(61_000);
    assert.equal(travesty.name, 'Travesty');
    assert.equal(travesty.body, 264);
    const foe = player('Foe', 3, travesty.x + 1, travesty.y, travesty.z);
    creature(travesty).attack(being(foe));
    travesty.hits = 1500;
    // No disguise nor mirror image meanwhile: the dice always high.
    withLuck(0.99, () => think(travesty));
    const ninjas = state('citadel:3').helpers.map((serial) => s.world.mobiles.get(serial)!);
    assert.equal(ninjas.length, 12);
    assert.deepEqual([...new Set(ninjas.map((one) => s.scripts.being(one).kind))].sort(), [
      'dragonsflamemage',
      'serpentsfangassassin',
      'tigersclawthief',
    ]);
    travesty.hits = 3000;
    withLuck(0.99, () => think(travesty));
    travesty.hits = 1500;
    withLuck(0.99, () => think(travesty));
    assert.equal(state('citadel:3').helpers.length, 12, 'once only');
  });

  test('Chief Paroxysmus eats a pet that bites him and heals by it, and pulls in a player who strikes from afar', async () => {
    const { s, peerless, boss, awaken, being, player } = await world();
    peerless.generate();
    awaken('palace:1', PALACE, 1, 6511, 507, -34);
    const chief = boss('palace:1')!;
    const master = player('Master', 1, chief.x + 6, chief.y, chief.z);
    const pet = s.npcs.spawn('skeleton', { map: 1, x: chief.x + 1, y: chief.y, z: chief.z }, 0)!;
    s.pets().adopt(s.scripts.being(pet) as Creature, being(master));
    chief.hits = 1000;
    const petHits = pet.hits;
    s.scripts.being(chief).damage(5, s.scripts.being(pet));
    assert.equal(pet.dead || !s.world.mobiles.has(pet.serial), true, 'eaten');
    assert.ok(chief.hits >= 1000 - 5 + petHits - 1, 'healed by it');
    s.scripts.being(chief).damage(5, being(master));
    assert.ok(
      Math.max(Math.abs(master.x - chief.x), Math.abs(master.y - chief.y)) <= 1,
      'pulled in',
    );
  });
});
