import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Thing } from '../src/scripting/index.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { DEFAULT_MAPS } from '../src/world/definitions.ts';
import type { EraKey } from '../src/world/eras.ts';
import { scene, withLuck, type Scene } from './support/scene.ts';

/**
 * The bosses and dungeons over a restart of the shard (no creature is kept, every timer is gone,
 * the game's clock begins again), and what was added to them: the Harrower's artifacts, the bones
 * the Dark Father leaves, a champion spawn's ghosts, the Void Pool's board.
 */

// What these systems keep is by the real clock: here it moves with the game's, a second at a time.
const realNow = Date.now;
let ahead = 0;
Date.now = () => realNow() + ahead;
const pass = (s: { clock: { advance(ms: number): void } }, ms: number): void => {
  for (let gone = 0; gone < ms; gone += 1000) {
    ahead += Math.min(1000, ms - gone);
    s.clock.advance(Math.min(1000, ms - gone));
  }
};

/** A scene made ready, the first time and after each restart: every map without terrain, the kinds named as skeletons will do, the era. */
async function ready(s: Scene, kinds: readonly string[], era?: EraKey): Promise<Scene> {
  for (const map of DEFAULT_MAPS) s.world.maps.set(map.id, { ...map, tiles: undefined });
  s.world.content = {
    ...s.world.content,
    creatures: {
      ...s.world.content.creatures,
      ...Object.fromEntries(
        kinds.map((kind) => [kind.replaceAll(' ', ''), s.world.content.creatures['skeleton']!]),
      ),
    },
  };
  if (era) s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  return s;
}
const kept = <T>(s: Scene, system: string, key: string): T =>
  s.world.scriptData.get(system)?.get(key) as T;
const kindOf = (s: Scene, serial: number | undefined): string | undefined => {
  const mobile = serial === undefined ? undefined : s.world.mobiles.get(serial);
  return mobile ? s.scripts.being(mobile).kind : undefined;
};
const thingsOf = (s: Scene, kind: string): Thing[] =>
  [...s.world.items.all()]
    .map((one) => s.scripts.thing(one))
    .filter((one): one is Thing => one?.kind === kind);

// ---- Doom ----------------------------------------------------------------------------------------

const DOOM_KINDS = [
  'darknight creeper',
  'flesh renderer',
  'impaler',
  'shadow knight',
  'abysmal horror',
  'demon knight',
  'bone demon',
  'skeletal dragon',
  'dark guardian',
  'wanderer of the void',
  'variety dealer',
  'gauntlet healer',
  'victoria',
  'zombie',
  'wraith',
  'spectre',
  'ghoul',
  'mummy',
  'bogle',
  'rotting corpse',
  'bone knight',
  'skeletal knight',
  'lich',
  'lich lord',
];
interface Rooms {
  current: number;
  states: number[];
  bosses: number[];
  spawned: number;
  traps: number[];
}
interface DoomService {
  generate(): number;
  status(): { room: number; bosses: number };
  carve(by: Being, thing: Thing): boolean;
}
const doomOf = (s: Scene): DoomService => s.world.services.get('doom') as unknown as DoomService;

describe('Doom over a restart', () => {
  test("a Gauntlet room's bosses, lost to a restart, come again in the same room; a boss slain then opens the next", async () => {
    const s = await ready(scene(), DOOM_KINDS, 'aos');
    assert.ok(doomOf(s).generate() > 0);
    s.clock.advance(1100);
    const before = kept<Rooms>(s, 'doom', 'rooms');
    assert.equal(before.current, 0);
    assert.equal(before.bosses.length, 1);
    const traps = before.traps.length;

    const again = await ready(s.restart(), DOOM_KINDS);
    assert.equal(again.world.mobiles.get(before.bosses[0]!), undefined, 'no creature is kept');
    again.clock.advance(1100);
    const rooms = kept<Rooms>(again, 'doom', 'rooms');
    assert.equal(rooms.current, 0, 'the same room, not the next');
    assert.equal(rooms.states[0], 0x676, 'still being fought');
    assert.equal(rooms.bosses.length, 1);
    assert.equal(kindOf(again, rooms.bosses[0]), 'darknightcreeper', 'its boss has come again');
    assert.equal(rooms.traps.length, traps, 'with the traps it had');
    assert.equal(doomOf(again).status().bosses, 1);
    // A stranger that has been handed a boss's old serial is not taken for it.
    const hero = again.person(1, 'Hero', 30, 30);
    again.combat.kill(again.world.mobiles.get(rooms.bosses[0]!)!, hero);
    again.clock.advance(1100);
    assert.equal(kept<Rooms>(again, 'doom', 'rooms').current, 1, 'slain, the next room begins');
  });

  test('the Devourer lost to a restart is no longer at the altar, and its old serial is nobody', async () => {
    const s = await ready(scene(), DOOM_KINDS, 'aos');
    doomOf(s).generate();
    const stranger = s.npcs.spawn('skeleton', { map: 3, x: 300, y: 100, z: 0 }, 0)!;
    s.world.setScriptData('doom', 'devourer', stranger.serial);
    s.world.setScriptData('doom', 'devourerRun', 1);
    // Slain in Doom, a stranger with the Devourer's kept serial ends nothing.
    const hero = s.person(1, 'Hero', 30, 30);
    s.combat.kill(stranger, hero);
    assert.equal(kept<number>(s, 'doom', 'devourer'), stranger.serial);
  });
});

describe("the Dark Father's unholy bones", () => {
  test('lie about whoever struck him, rise as the undead a few seconds on, and a blade may destroy one first', async () => {
    const s = await ready(scene(), DOOM_KINDS, 'aos');
    doomOf(s).generate();
    const hero = s.person(1, 'Hero', 30, 30);
    s.world.relocate(hero, { map: 3, x: 400, y: 400, z: -1 });
    const father = s.npcs.spawn('demonknight', { map: 3, x: 401, y: 400, z: -1 }, 0)!;
    const undead = (): number =>
      [...s.world.mobiles.values()].filter((m) => m.npc && m.map === 3 && m.y > 380 && m.y < 420)
        .length;
    const count = undead();
    // The dice that lay them are thrown as the blow lands; with even dice after it no other blow lays more, and two heaps lie.
    const strike = (): void => {
      withLuck(0, () => s.scripts.being(father).damage(5, s.scripts.being(hero)));
      withLuck(0.5, () => s.clock.advance(1100));
    };
    strike();
    const bones = thingsOf(s, 'unholy bone');
    assert.equal(bones.length, 2, 'heaps, a second after the blow');
    const record = s.world.items.get(bones[0]!.serial)!;
    assert.equal(record.transient, true, 'never saved');
    assert.ok(record.itemId >= 0x0eca && record.itemId <= 0x0ed2);
    assert.ok(
      Math.abs(bones[0]!.spot!.x - hero.x) <= 1 && Math.abs(bones[0]!.spot!.y - hero.y) <= 1,
    );
    // A blade at it: three times in ten it is destroyed, and leaves gold.
    assert.equal(
      withLuck(0.9, () => doomOf(s).carve(s.scripts.being(hero), bones[0]!)),
      true,
    );
    assert.ok(s.clilocs(hero).includes(1114323), 'You damage the bone pile.');
    assert.ok(bones[0]!.exists);
    withLuck(0.5, () => s.clock.advance(10_100));
    assert.equal(thingsOf(s, 'unholy bone').length, 0, 'the heaps are gone');
    assert.equal(undead(), count + 2, 'and one of the undead stands where each lay');

    strike();
    const next = thingsOf(s, 'unholy bone')[0]!;
    withLuck(0.1, () => doomOf(s).carve(s.scripts.being(hero), next));
    assert.ok(s.clilocs(hero).includes(1114322), 'You destroy the bone pile.');
    assert.equal(next.exists, false);
    const risen = undead();
    withLuck(0.5, () => s.clock.advance(10_100));
    assert.equal(undead(), risen + 1, 'nothing rises from the one destroyed');
  });

  test("an unholy bone as Neira leaves it, in her bone's look, rises as well", async () => {
    const s = await ready(scene(), DOOM_KINDS, 'aos');
    const hero = s.person(1, 'Hero', 30, 30);
    const bone = withLuck(0.5, () => s.scripts.being(hero).drop('unholy bone', 1))!;
    const record = s.world.items.get(bone.serial)!;
    assert.equal(record.itemId, 0x0f7e);
    assert.equal(record.hue, 0x497);
    assert.equal(record.transient, true, 'never saved');
    assert.equal(bone.name, 'unholy bone');
    const near = (): number =>
      [...s.world.mobiles.values()].filter((m) => m.npc && m.map === 0 && m.x === 30 && m.y === 30)
        .length;
    const before = near();
    s.clock.advance(10_100);
    assert.equal(bone.exists, false);
    assert.equal(near(), before + 1, 'one of the undead stands where it lay');
  });

  test('the lamp room pads hold back only one in a quarrel with a player', async () => {
    const s = await ready(scene(), DOOM_KINDS, 'aos');
    doomOf(s).generate();
    const hero = s.person(1, 'Hero', 30, 30);
    const foe = s.person(2, 'Foe', 32, 30);
    const step = (): void => {
      s.world.relocate(hero, { map: 3, x: 468, y: 92, z: -1 });
      s.scripts.stepped(hero);
    };
    const quarrel = (player: boolean) => ({
      at: s.scripts.engine.now(),
      criminal: false,
      canReport: false,
      name: 'someone',
      player,
    });
    const being = s.scripts.being(hero);
    being.quarrels.aggressed.set(900, quarrel(false));
    step();
    assert.notEqual(hero.x, 468, 'a fight with a monster holds nobody');
    being.quarrels.aggressed.set(foe.serial, quarrel(true));
    step();
    assert.equal(s.clilocs(hero).at(-1), 1005564, 'Wouldst thou flee during the heat of battle??');
    assert.equal(hero.x, 468);
  });

  test('daemon bones are of Doom itself, not of the Gauntlet', async () => {
    const s = await ready(scene(), DOOM_KINDS, 'aos');
    doomOf(s).generate();
    const hero = s.person(1, 'Hero', 30, 30);
    const bonesIn = (x: number, y: number): number => {
      const one = s.npcs.spawn('skeleton', { map: 3, x, y, z: 0 }, 0)!;
      s.combat.kill(one, hero);
      const corpse = [...s.world.items.all()].find(
        (item) =>
          item.itemId === 0x2006 &&
          (item.place as { x?: number; y?: number }).x === x &&
          (item.place as { x?: number; y?: number }).y === y,
      )!;
      return s.world.items
        .childrenOf(corpse.serial)
        .filter((item) => item.itemId === 0x0f80)
        .reduce((sum, item) => sum + item.amount, 0);
    };
    assert.ok(bonesIn(300, 100) > 0, 'in Doom');
    assert.equal(bonesIn(300, 400), 0, 'in the Gauntlet');
  });
});

// ---- the peerless and the Stygian Abyss's lairs ---------------------------------------------------

interface Altar {
  owner?: number;
  boss?: number;
  slayLeft?: number;
  fighters: number[];
  helpers: number[];
}
const PEERLESS_KINDS = ['monstrous interred grizzle', 'medusa', 'stygian dragon'];
/** A scene with the masters' kinds built in, as the server's own are, so that they are known as the shard starts again. */
async function withMasters(era: EraKey): Promise<Scene> {
  const { bestiary } = await import('./support/game.ts');
  const s = scene();
  const wanted = new Set(PEERLESS_KINDS.map((kind) => kind.replaceAll(' ', '')));
  for (const kind of await bestiary()) if (wanted.has(kind.key)) s.scripts.builtin(kind);
  return ready(s, [], era);
}

describe('a peerless fight over a restart', () => {
  test('its master, lost with the fight under way before creatures were saved, is called up again with the time that was left; saved since, it is there after a restart; taken away by staff, it is over', async () => {
    const s = await withMasters('ml');
    (s.world.services.get('peerless') as unknown as { generate(): number }).generate();
    const hero = s.person(1, 'Hero', 30, 30);
    s.world.relocate(hero, { map: 3, x: 105, y: 1616, z: 90 });
    const altar = (of: Scene): Altar =>
      kept<Record<string, Altar>>(of, 'peerless', 'altars')['bedlam:3']!;
    // A fight as a shard that has since started again left it: a master and a helper of that start, by serials that are nobody's now.
    const stranger = s.npcs.spawn('skeleton', { map: 3, x: 300, y: 300, z: 0 }, 0)!;
    s.world.setScriptData('peerless', 'altars', {
      'bedlam:3': {
        owner: 1,
        ownerName: 'Hero',
        offered: [],
        fighters: [1],
        away: {},
        keys: [],
        helpers: [stranger.serial],
        boss: stranger.serial,
        bossKind: 'monstrousinterredgrizzle',
        bossRun: 1,
        slayLeft: 3000,
        sinceCheck: 10,
      },
    });
    s.clock.advance(1100);
    assert.equal(kindOf(s, altar(s).boss), 'monstrousinterredgrizzle', 'the master stands again');
    assert.ok(
      altar(s).slayLeft! <= 3000 && altar(s).slayLeft! >= 2990,
      'with the time that was left',
    );
    assert.deepEqual(altar(s).fighters, [1]);
    assert.deepEqual(altar(s).helpers, [], 'its helpers went with the old start');
    assert.ok(
      s.world.mobiles.get(stranger.serial),
      'and a stranger with an old serial is left alone',
    );
    assert.deepEqual([hero.x, hero.y], [105, 1616], 'nobody is put out');

    // A true restart: the master is saved, the same one there still; the fighter comes back into the game in the room, and stays.
    const first = altar(s).boss!;
    const again = await ready(s.restart(), []);
    again.clock.advance(1100);
    assert.equal(altar(again).boss, first, 'the same master, not called up again');
    assert.equal(kindOf(again, first), 'monstrousinterredgrizzle');
    assert.ok(altar(again).slayLeft! <= 3000 && altar(again).slayLeft! >= 2980);
    const back = again.enter(1);
    assert.deepEqual([back.map, back.x, back.y], [3, 105, 1616]);

    // Taken away in this start of the shard (by staff), it is over: everyone out.
    again.world.remove(again.world.mobiles.get(altar(again).boss!)!);
    again.clock.advance(1100);
    assert.equal(altar(again).boss, undefined);
    assert.deepEqual([back.x, back.y], [2068, 1372], 'put out');
  });
});

interface Copy {
  state: string;
  fighters: number[];
  left: number;
  boss?: number;
  back?: number;
}
describe("a lair's fight over a restart", () => {
  test('its party has five minutes to come back, and its master is there still (called up again if lost from before creatures were saved); with nobody back, the copy is free', async () => {
    const s = await withMasters('sa');
    (s.world.services.get('sa-peerless') as unknown as { generate(): number }).generate();
    const hero = s.person(1, 'Hero', 30, 30);
    s.world.relocate(hero, { map: 5, x: 780, y: 900, z: 0 });
    const copy = (of: Scene): Copy =>
      kept<Record<string, { copies: Copy[] }>>(of, 'sa-peerless', 'lairs')['medusa']!.copies[0]!;
    const free = { state: 'available', party: [], fighters: [], left: 0, helpers: [] };
    s.world.setScriptData('sa-peerless', 'lairs', {
      medusa: {
        keys: [null, null, null, null],
        queue: [],
        copies: [
          {
            state: 'fighting',
            party: [1],
            fighters: [1],
            left: 5000,
            boss: 77777,
            bossKind: 'medusa',
            helpers: [],
            run: 1,
          },
          free,
          free,
        ],
      },
    });
    s.clock.advance(1100);
    assert.equal(copy(s).state, 'fighting');
    assert.equal(kindOf(s, copy(s).boss), 'medusa', 'its master stands again');
    assert.equal(copy(s).left, 5000, 'with the time that was left');

    const first = copy(s).boss;
    const again = await ready(s.restart(), []);
    again.clock.advance(2100);
    assert.equal(copy(again).state, 'fighting', 'not freed, though nobody is in the game');
    assert.deepEqual(copy(again).fighters, [1]);
    assert.equal(copy(again).boss, first, 'the same master, saved');
    assert.equal(kindOf(again, first), 'medusa');
    const back = again.enter(1);
    assert.deepEqual(
      [back.map, back.x, back.y],
      [5, 780, 900],
      'back in the lair, and not put out',
    );
    again.clock.advance(301_000);
    assert.deepEqual(copy(again).fighters, [1], 'still of its party once the five minutes are up');
    assert.equal(copy(again).back, undefined);

    // Nobody comes back: those away are dropped once the five minutes are up, and the copy is free.
    const third = await ready(again.restart(), []);
    third.clock.advance(200_000);
    assert.equal(copy(third).state, 'fighting');
    third.clock.advance(102_000);
    assert.equal(copy(third).state, 'available');
    assert.equal(
      [...third.world.mobiles.values()].some((m) => third.scripts.being(m).kind === 'medusa'),
      false,
      'and its master is gone',
    );
  });
});

// ---- the Harrower and the champion spawns ----------------------------------------------------------

const CHAMPION_KINDS = [
  'harrower',
  'trueharrower',
  'harrowertentacles',
  'greater mongbat',
  'imp',
  'gargoyle',
  'harpy',
  'fire gargoyle',
  'stone gargoyle',
  'daemon',
  'succubus',
  'scorpion',
  'giant spider',
  'terathan drone',
  'terathan warrior',
  'dread spider',
  'terathan matriarch',
  'poison elemental',
  'terathan avenger',
  'lizardman',
  'snake',
  'lava lizard',
  'ophidian warrior',
  'drake',
  'ophidian archmage',
  'dragon',
  'ophidian knight',
  'giant rat',
  'slime',
  'dire wolf',
  'ratman',
  'hell hound',
  'ratman mage',
  'ratman archer',
  'silver serpent',
  'ghoul',
  'shade',
  'spectre',
  'wraith',
  'bone magi',
  'mummy',
  'skeletal mage',
  'bone knight',
  'lich',
  'skeletal knight',
  'lich lord',
  'rotting corpse',
  'semidar',
  'mephitis',
  'rikktor',
  'lord oaks',
  'barracoon',
  'neira',
];
interface HarrowerState {
  braziers: { serial: number; skull: string }[];
  harrower?: number;
  lair?: number;
  tentacles: number[];
  gate?: number;
}
const harrowerState = (s: Scene): HarrowerState => kept<HarrowerState>(s, 'harrower', 'state');
/** Lays the six skulls: the Harrower rises. */
function raiseHarrower(s: Scene, hero: Mobile): Mobile {
  for (const { serial, skull } of harrowerState(s).braziers) {
    const brazier = s.world.items.get(serial)!;
    const place = brazier.place as { x: number; y: number };
    s.world.relocate(hero, { x: place.x + 1, y: place.y, z: 1, map: 0 });
    const held = s.scripts.being(hero).give('champion skull', 1)!;
    held.set('skull', skull);
    s.scripts.use(hero, brazier);
    s.pick(hero, s.world.items.get(held.serial)!);
  }
  return s.world.mobiles.get(harrowerState(s).harrower!)!;
}
const generateSpawns = (s: Scene): void =>
  void (s.world.services.get('champion-spawns') as unknown as { generate(): number }).generate();

describe('the Harrower', () => {
  test('its first death gives no awards; its true death may leave an artifact with one who fought it', async () => {
    const s = await ready(scene(), CHAMPION_KINDS, 'ml');
    generateSpawns(s);
    const hero = s.person(1, 'Hero', 30, 30);
    const first = raiseHarrower(s, hero);
    assert.equal(
      s.scripts.being(first).noKillAwards,
      true,
      'a change of form, laid out as a death',
    );
    s.scripts.being(first).damage(first.hits + 10, s.scripts.being(hero));
    const risen = s.world.mobiles.get(harrowerState(s).harrower!)!;
    assert.notEqual(risen.serial, first.serial);
    assert.equal(s.scripts.being(risen).noKillAwards, false);
    s.world.relocate(hero, { map: risen.map, x: risen.x + 1, y: risen.y, z: risen.z });
    // One time in twenty its own: the Acid-Proof Robe.
    withLuck(0.01, () => s.combat.kill(risen, hero));
    const pack = s.world.items.equippedOn(hero.serial, 21)!;
    const robe = s.world.items
      .childrenOf(pack.serial)
      .find((item) => item.data?.props?.['cliloc'] === 1095236);
    assert.ok(robe, 'the robe is in the pack');
    assert.equal(robe.itemId, 0x1f03);
    assert.equal(robe.hue, 0x455);
    assert.equal(robe.data?.props?.['blessed'], true);
    assert.ok(s.clilocs(hero).includes(1062317), 'For your valor in combating the fallen beast...');
  });

  test("before Mondain's Legacy it leaves none", async () => {
    const s = await ready(scene(), CHAMPION_KINDS, 'aos');
    generateSpawns(s);
    const hero = s.person(1, 'Hero', 30, 30);
    const first = raiseHarrower(s, hero);
    s.scripts.being(first).damage(first.hits + 10, s.scripts.being(hero));
    const risen = s.world.mobiles.get(harrowerState(s).harrower!)!;
    s.world.relocate(hero, { map: risen.map, x: risen.x + 1, y: risen.y, z: risen.z });
    withLuck(0.01, () => s.combat.kill(risen, hero));
    assert.equal(s.clilocs(hero).includes(1062317), false);
  });

  test('gone with a restart, it rises again in its lair in its first form, and its gate stands', async () => {
    const s = await ready(scene(), CHAMPION_KINDS, 'ml');
    generateSpawns(s);
    const hero = s.person(1, 'Hero', 30, 30);
    const first = raiseHarrower(s, hero);
    const where = [first.x, first.y];
    const gate = harrowerState(s).gate!;
    const again = await ready(s.restart(), CHAMPION_KINDS);
    assert.equal(again.world.mobiles.get(first.serial), undefined);
    again.clock.advance(5100);
    const back = again.world.mobiles.get(harrowerState(again).harrower!)!;
    assert.ok(back, 'risen again');
    assert.equal(again.scripts.being(back).kind, 'harrower');
    assert.equal(again.scripts.being(back).data['harrowerForm'], 'first');
    assert.equal(again.scripts.being(back).noKillAwards, true);
    assert.ok(
      Math.abs(back.x - where[0]!) <= 18 && Math.abs(back.y - where[1]!) <= 18,
      'in its lair',
    );
    assert.ok(again.world.items.get(gate), 'its gate still stands on the platform');
  });
});

interface Spawn {
  active: boolean;
  out: number[];
  champion?: number;
  fixtures: number[];
}
describe('a champion spawn', () => {
  async function running(era: EraKey) {
    const s = await ready(scene(), CHAMPION_KINDS, era);
    generateSpawns(s);
    const service = s.world.services.get('champion-spawns') as unknown as {
      status(): { id: string; active: boolean }[];
    };
    const id = service.status().find((one) => one.active)!.id;
    const state = (): Spawn => kept<Spawn>(s, 'champion-spawns', `spawn:${id}`);
    // The idol stands three tiles south of the altar's centre.
    const idol = state()
      .fixtures.map((serial) => s.world.items.get(serial)!)
      .find((item) => item.itemId === 0x1f18)!;
    const place = idol.place as { map: number; x: number; y: number; z: number };
    const site = { map: place.map ?? 0, x: place.x, y: place.y - 3, z: place.z + 15 };
    return { s, id, state, site };
  }

  test('from High Seas on, a ghost in it whose body is gone is sent to the nearest shrine; one whose body lies there stays', async () => {
    const { s, site } = await running('hs');
    const [ghost, other] = [s.person(1, 'Ghost', 30, 30), s.person(2, 'Other', 30, 30)];
    s.world.relocate(ghost, { ...site, x: site.x + 4 });
    s.world.relocate(other, { ...site, x: site.x - 4 });
    s.scripts.being(ghost).slay();
    s.scripts.being(other).slay();
    assert.ok(ghost.dead && other.dead);
    // The first one's body is gone.
    for (const item of [...s.world.items.all()])
      if (item.itemId === 0x2006 && (item.place as { x?: number }).x === ghost.x)
        s.world.items.delete(item);
    s.clock.advance(9 * 60_000);
    assert.ok(
      Math.abs(ghost.x - site.x) > 50 || Math.abs(ghost.y - site.y) > 50,
      'the ghost with no body has been sent away',
    );
    assert.equal(other.x, site.x - 4, 'the one whose body lies there has not');
  });

  test('before High Seas no ghost is sent anywhere', async () => {
    const { s, site } = await running('ml');
    const ghost = s.person(1, 'Ghost', 30, 30);
    s.world.relocate(ghost, { ...site, x: site.x + 4 });
    s.scripts.being(ghost).slay();
    for (const item of [...s.world.items.all()])
      if (item.itemId === 0x2006 && (item.place as { x?: number }).x === ghost.x)
        s.world.items.delete(item);
    s.clock.advance(9 * 60_000);
    assert.equal(ghost.x, site.x + 4);
  });

  test("a stranger handed one of its creatures' old serials is not taken for one, nor taken away with them", async () => {
    const { s, id, state, site } = await running('ml');
    const stranger = s.npcs.spawn('skeleton', { ...site, x: site.x + 300 }, 0)!;
    s.world.setScriptData('champion-spawns', `spawn:${id}`, {
      ...state(),
      out: [stranger.serial],
      champion: stranger.serial,
    });
    s.clock.advance(1100);
    assert.ok(s.world.mobiles.get(stranger.serial), 'the stranger is left alone');
    assert.notEqual(state().champion, stranger.serial, 'and its champion is called up again');
    assert.ok(state().champion !== undefined && s.world.mobiles.get(state().champion!));
  });
});

// ---- the Exodus Encounter, the Underworld and the Tomb of Kings ------------------------------------

const EXODUS_KINDS = [
  'clockwork exodus',
  'exodus drone',
  'exodus sentinel',
  'exodus juggernaut',
  'exodus minion lord',
  'exodus minion',
  'exodus zealot',
  'exodus arch zealot',
  'dupres knight',
  'dupres squire',
  'dupres champion',
];
interface ExodusState {
  serial?: number;
  slainAt?: number;
}
describe('the Exodus Encounter over a restart', () => {
  const service = (s: Scene) =>
    s.world.services.get('exodus-encounter') as unknown as {
      generate(): number;
      died(boss: Being, corpse: undefined, killer?: Being): void;
    };
  const state = (s: Scene): ExodusState => kept<ExodusState>(s, 'exodus-encounter', 'exodus');

  test("slain, his ten minutes run on by the world's clock over a restart, and then he is there again", async () => {
    const s = await ready(scene(), EXODUS_KINDS, 'hs');
    service(s).generate();
    pass(s, 5_100);
    const boss = s.world.mobiles.get(state(s).serial!)!;
    assert.equal(s.scripts.being(boss).kind, 'clockworkexodus');
    service(s).died(s.scripts.being(boss), undefined);
    s.world.remove(boss);
    assert.ok(state(s).slainAt! > 1_000_000_000, 'kept by the wall clock');
    pass(s, 4 * 60_000);

    const again = await ready(s.restart(), EXODUS_KINDS);
    pass(again, 5 * 60_000);
    assert.equal(state(again).serial, undefined, 'not yet: four minutes before and five after');
    pass(again, 66_000);
    assert.equal(
      kindOf(again, state(again).serial),
      'clockworkexodus',
      'ten minutes on, he is back',
    );
  });

  test('a time kept by the old clock is no time: his ten minutes begin again; and one lost to a restart is raised', async () => {
    const s = await ready(scene(), EXODUS_KINDS, 'hs');
    service(s).generate();
    s.world.setScriptData('exodus-encounter', 'exodus', { slainAt: 500_000 });
    const again = await ready(s.restart(), EXODUS_KINDS);
    pass(again, 1_000);
    assert.ok(state(again).slainAt! > 1_000_000_000);
    pass(again, 10 * 60_000 + 6_000);
    const first = state(again).serial!;
    assert.equal(kindOf(again, first), 'clockworkexodus');
    // Standing as the shard stops, he is gone with it and raised afresh, whoever has his serial since.
    const third = await ready(again.restart(), EXODUS_KINDS);
    third.npcs.spawn('skeleton', { map: 2, x: 100, y: 100, z: 0 }, 0);
    pass(third, 5_100);
    const now = third.world.mobiles.get(state(third).serial!)!;
    assert.equal(third.scripts.being(now).kind, 'clockworkexodus');
  });
});

describe('the Underworld and the Tomb of Kings over a restart', () => {
  test('Navrey is saved: after a restart she is in her lair still, the same, and no second is raised', async () => {
    // Her kind built in, as the server's own are, so that it is known as the restarted shard first reads its scripts.
    const { bestiary } = await import('./support/game.ts');
    const s = scene();
    for (const kind of await bestiary()) if (kind.key === 'navrey') s.scripts.builtin(kind);
    await ready(s, [], 'sa');
    (s.world.services.get('underworld') as unknown as { generate(): number }).generate();
    pass(s, 11_000);
    const lair = (of: Scene) =>
      kept<{ navrey?: number; navreyRun?: number }>(of, 'underworld', 'lair');
    const serial = lair(s).navrey;
    assert.equal(kindOf(s, serial), 'navrey');

    const again = await ready(s.restart(), []);
    pass(again, 11_000);
    assert.equal(lair(again).navrey, serial, 'the same Navrey');
    const navreys = [...again.world.mobiles.values()].filter(
      (m) => m.npc && again.scripts.being(m).kind === 'navrey',
    );
    assert.deepEqual(
      navreys.map((m) => m.serial),
      [serial],
      'and no second',
    );
    assert.equal(navreys[0]!.map, 5, 'in her lair on Ter Mur');
  });

  test("a ghost opens the Tomb's secret door as the living do", async () => {
    const s = await ready(scene(), [], 'sa');
    (s.world.services.get('tomb-of-kings') as unknown as { generate(): number }).generate();
    const door = thingsOf(s, 'tomb secret door')[0]!;
    assert.ok(door?.spot);
    const ghost = s.person(1, 'Ghost', 30, 30);
    s.world.relocate(ghost, {
      map: door.map ?? 5,
      x: door.spot.x + 1,
      y: door.spot.y,
      z: door.spot.z ?? 0,
    });
    s.scripts.being(ghost).slay();
    assert.ok(ghost.dead);
    s.scripts.use(ghost, s.world.items.get(door.serial)!);
    assert.equal(door.exists, false, 'the door is open');
  });
});

describe('small things put right', () => {
  test("attacking one of Lord Dupre's men is no crime: blue, but fought freely", async () => {
    const s = await ready(scene(), EXODUS_KINDS, 'hs');
    const hunter = s.person(1, 'Hunter', 30, 30);
    const law = s.world.services.get('law') as unknown as {
      harmful(by: Being, to: Being): void;
    };
    for (const [i, kind] of ['dupresknight', 'dupressquire', 'dupreschampion'].entries()) {
      const man = s.npcs.spawn(kind, { map: 0, x: 31 + i, y: 30, z: 0 }, 0)!;
      assert.ok(man, kind);
      law.harmful(s.scripts.being(hunter), s.scripts.being(man));
    }
    assert.equal(hunter.criminal, false);
  });

  test('the Shroud of the Condemned has its three hit points and five intelligence', async () => {
    const s = await ready(scene(), [], 'sa');
    const hero = s.person(1, 'Hero', 30, 30);
    const shroud = s.scripts.being(hero).give('shroud of the condemned', 1)!;
    assert.deepEqual(shroud.data['properties'], { hitsBonus: 3, intBonus: 5 });
  });
});
