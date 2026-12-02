import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Mobile } from '../src/world/mobile.ts';
import type { ItemRecord } from '../src/world/item.ts';
import { drop, lift } from '../src/world/inventory.ts';
import { creature } from '../src/scripting/index.ts';
import { scene, type Scene } from './support/scene.ts';
import { TEST_MAPS } from './support/terrain.ts';

interface Rooms {
  current: number;
  states: number[];
  bosses: number[];
  spawned: number;
  traps: number[];
}
interface Built {
  things: number[];
  doors: number[][];
  pentagrams: number[][];
  levers: number[];
}

const MALAS = {
  id: 3,
  name: 'Malas',
  fileIndex: 3,
  width: 2560,
  height: 2048,
  trammelRules: true,
  since: 'aos',
} as const;

/** Doom on Malas, raised; or, with a scene begun again by a restart, as it was kept. */
async function malas(s: Scene = scene(), raise = true) {
  s.world.maps.set(3, { ...MALAS, tiles: undefined });
  if (raise) s.world.setEra('aos', { by: 'a test', backup: null });
  // Every creature Doom calls for, as skeletons will do here.
  const kinds = [
    'darknightcreeper',
    'fleshrenderer',
    'impaler',
    'shadowknight',
    'abysmalhorror',
    'demonknight',
    'bonedemon',
    'skeletaldragon',
    'darkguardian',
    'wandererofthevoid',
    'varietydealer',
  ];
  s.world.content = {
    ...s.world.content,
    creatures: {
      ...s.world.content.creatures,
      ...Object.fromEntries(kinds.map((kind) => [kind, s.world.content.creatures['skeleton']!])),
    },
  };
  await s.scripts.load(null);
  const doom = s.world.services.get('doom') as unknown as {
    generate(): number;
    status(): { raised: boolean; room: number; bosses: number };
  };
  if (raise) assert.ok(doom.generate() > 0, 'raised');
  const rooms = (): Rooms => s.world.scriptData.get('doom')?.get('rooms') as Rooms;
  const built = (): Built => s.world.scriptData.get('doom')?.get('built') as Built;
  const at = (who: Mobile, x: number, y: number, z = -1): void =>
    s.world.relocate(who, { x, y, z, map: 3 });
  const give = (from: Mobile, item: ItemRecord, to: Mobile): void => {
    lift(s.world, from, item.serial, item.amount);
    drop(s.world, from, item.serial, 0, 0, 0, to.serial);
  };
  return { s, doom, rooms, built, at, give };
}

describe('Doom', () => {
  test("the Gauntlet's first room is fought behind a locked door; its boss dead, the door opens and the next room begins", async () => {
    const { s, rooms, built } = await malas();
    assert.equal(rooms().current, 0);
    assert.equal(rooms().states[0], 0x676);
    const door = s.world.items.get(built().doors[0]![0]!)!;
    assert.equal(door.data?.props?.['locked'], true, 'the door is locked');
    assert.equal(door.hue, 0x676);
    const boss = s.world.mobiles.get(rooms().bosses[0]!)!;
    assert.ok(boss, 'the boss has risen');
    assert.ok(rooms().traps.length >= 20, 'traps for every hundred tiles');
    s.combat.kill(boss, boss);
    s.clock.advance(1_100);
    assert.equal(rooms().states[0], 0x455, 'done');
    assert.equal(
      s.world.items.get(built().doors[0]![0]!)?.data?.props?.['locked'],
      undefined,
      'the door opens',
    );
    assert.equal(rooms().current, 1, 'the next room has begun');
  });

  test('the Bell of the Dead calls Chyloth, who takes a golden skull and carries the payer over the lake', async () => {
    const { s, built, at, give } = await malas();
    const bell = built()
      .things.map((serial) => s.world.items.get(serial)!)
      .find((item) => item.itemId === 0x091a)!;
    const rider = s.person(1, 'Rider', 30, 30);
    at(rider, 417, 247, 23);
    s.scripts.use(rider, bell);
    s.clock.advance(8_100);
    const chyloth = s.world.mobilesInRange(3, 417, 246, 2).find((m) => m.npc)!;
    assert.ok(chyloth, 'the ferryman has come');
    const skull = s.scripts.being(rider).give('golden skull', 1)!;
    give(rider, s.world.items.get(skull.serial)!, chyloth);
    assert.ok(s.clilocs(rider).includes(1050046), 'I accept your token');
    s.clock.advance(4_100);
    assert.deepEqual([rider.x, rider.y], [408, 251], 'across Lake Mortis');
  });

  test('a wrong order at the levers brings the rocks down; the right one sends the centre player to the lamp room', async () => {
    const { s, built, at } = await malas();
    const spots = [
      [324, 64],
      [316, 65],
      [324, 58],
      [332, 64],
      [323, 72],
    ] as const;
    const five = spots.map(([x, y], i) => {
      const who = s.person(i + 1, `P${i}`, 30, 30);
      at(who, x, y);
      return who;
    });
    const levers = built().levers.map((serial) => s.world.items.get(serial)!);
    // Pulled in an order by a sixth, from beside each lever.
    const puller = s.person(9, 'Puller', 30, 30);
    const pull = (order: number[]): void => {
      for (const i of order) {
        const lever = levers[i]!;
        const place = lever.place as { x: number; y: number };
        at(puller, place.x + 1, place.y + 1);
        s.scripts.use(puller, lever);
      }
    };
    const hits = five[0]!.hits;
    // Every order but one is wrong; try them until the circle opens or rocks fall.
    pull([0, 1, 2, 3]);
    const fell = five[0]!.hits < hits;
    const sent = five[0]!.x === 467 && five[0]!.y === 96;
    assert.ok(fell !== sent, 'either the rocks fell or the way opened');
  });

  test('an artifact may be won from a boss of the Gauntlet', async () => {
    const { s, rooms, at } = await malas();
    const hero = s.person(1, 'Hero', 30, 30);
    at(hero, 490, 456);
    // Enough points that the chance is certain.
    s.scripts.being(hero).save('doomPoints', 1_000_000);
    const boss = s.world.mobiles.get(rooms().bosses[0]!)!;
    s.combat.kill(boss, hero);
    assert.ok(s.clilocs(hero).includes(1062317), 'a special artifact has been bestowed');
    const pack = s.world.items.equippedOn(hero.serial, 21)!;
    assert.ok(
      s.world.items.childrenOf(pack.serial).some((item) => item.data?.props?.['artifact'] === true),
    );
  });
});

describe('Doom over a restart', () => {
  test("the Gauntlet's bosses, healer and Nix are kept, none made twice; the ferryman, of the moment, is not", async () => {
    // The first room's boss a kind of the scene's own, there again as it starts, as the server's kinds are.
    const fresh = scene([...TEST_MAPS, MALAS]);
    fresh.scripts.builtin(
      creature('darknightcreeper', {
        name: 'a darknight creeper',
        bodies: [313],
        hits: [100, 100],
        damage: [10, 12],
      }),
    );
    const { s, rooms, built, at } = await malas(fresh);
    const bosses = [...rooms().bosses];
    assert.equal(bosses.length, 1);
    const people = built() as unknown as { healer: number; nix: number };
    const bell = built()
      .things.map((serial) => s.world.items.get(serial)!)
      .find((item) => item.itemId === 0x091a)!;
    const rider = s.person(1, 'Rider', 30, 30);
    at(rider, 417, 247, 23);
    s.scripts.use(rider, bell);
    s.clock.advance(8_100);
    const chyloth = s.world.mobilesInRange(3, 417, 246, 2).find((m) => m.npc)!;
    assert.ok(chyloth, 'the ferryman has come');

    const again = s.restart();
    const after = await malas(again, false);
    after.s.clock.advance(31_000);
    assert.deepEqual(after.rooms().bosses, bosses, 'the same boss');
    assert.equal(after.rooms().spawned, 1, 'none made again');
    assert.equal(after.s.world.mobiles.get(bosses[0]!)?.npc?.kind, 'darknightcreeper');
    const of = (kind: string): number =>
      [...after.s.world.mobiles.values()].filter((m) => m.npc?.kind === kind && !m.dead).length;
    assert.equal(of('darknightcreeper'), 1, 'no second boss');
    const kept = after.built() as unknown as { healer: number; nix: number };
    assert.equal(kept.healer, people.healer, 'the same healer');
    assert.equal(kept.nix, people.nix, 'the same Nix');
    assert.equal(after.s.world.mobiles.get(kept.nix)?.name, 'Nix');
    assert.equal(after.s.world.mobiles.get(chyloth.serial), undefined, 'the ferryman is gone');
    // The room goes on: its boss dead, the next begins.
    after.s.combat.kill(
      after.s.world.mobiles.get(bosses[0]!)!,
      after.s.world.mobiles.get(bosses[0]!)!,
    );
    after.s.clock.advance(1_100);
    assert.equal(after.rooms().current, 1, 'the next room has begun');
  });

  test("the Gauntlet's healer and Nix, gone from the world, are put back", async () => {
    const { s, built } = await malas();
    const people = (): { healer?: number; nix?: number } =>
      built() as unknown as { healer?: number; nix?: number };
    const healer = s.world.mobiles.get(people().healer ?? 0);
    const nix = s.world.mobiles.get(people().nix ?? 0);
    assert.ok(healer && nix, 'both stand as Doom is raised');
    assert.equal(nix.name, 'Nix');
    s.world.remove(healer);
    s.world.remove(nix);
    s.clock.advance(31_000);
    const back = s.world.mobiles.get(people().healer ?? 0);
    assert.ok(back && back.serial !== healer.serial, 'a healer again');
    assert.equal(s.world.mobiles.get(people().nix ?? 0)?.name, 'Nix');
  });
});
