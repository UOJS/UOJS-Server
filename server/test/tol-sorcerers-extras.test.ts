import assert from 'node:assert/strict';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { createLogger } from '../src/log.ts';
import { music } from '../src/network/outgoing/effects.ts';
import type { Being, Creature, Thing } from '../src/scripting/index.ts';
import { loadContent } from '../src/world/content.ts';
import { DEFAULT_MAPS } from '../src/world/definitions.ts';
import { HouseSystem } from '../src/world/houses.ts';
import { answerGump } from '../src/world/interaction.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { MultiData } from '../src/world/multis.ts';
import { CREATURE_MOVES } from '../scripts/game/creatures/_creature-moves.ts';
import { ROOMS } from '../scripts/game/features/sorcerers-dungeon/_data.ts';
import { SONGS, songName } from '../scripts/game/items/harpsichords.ts';
import type { SorcerersDungeon } from '../scripts/game/features/sorcerers-dungeon/index.ts';
import { bestiary } from './support/game.ts';
import { scene, withLuck } from './support/scene.ts';
import { buildMultiFiles, testTerrain } from './support/terrain.ts';

/**
 * The pieces built for Time of Legends' part 12 beside its event: spawners
 * held while the Treasures of the Sorcerer's Dungeon run, the music packet
 * and the harpsichord that plays its songs, and the abilities of the
 * Sorcerer's Dungeon's leaders.
 */

const ILSHENAR = 2;
const real = loadContent(
  join(import.meta.dirname, '..', 'content', 'generated'),
  createLogger('silent'),
);
const KINDS = new Set(['zombie', 'nightmarefairy', 'headlesself', 'jackinthebox']);
const BEASTS = (await bestiary()).filter((kind) => KINDS.has(kind.key));

describe("the dungeon's own spawn while the Treasures of the Sorcerer's Dungeon run", () => {
  test('its spawners in the rooms are held, their creatures taken away, and let go when it stops; others are not', async () => {
    const s = scene();
    for (const map of DEFAULT_MAPS) s.world.maps.set(map.id, { ...map, tiles: undefined });
    for (const kind of BEASTS) s.scripts.builtin(kind);
    s.world.content = { ...s.world.content, regions: real.regions };
    s.world.setEra('tol', { by: 'a test', backup: null });
    await s.scripts.load(null);
    const [x, y, width, height] = ROOMS[0]!.area;
    const inRoom = s.scripts.engine.addSpawner({
      kind: 'zombie',
      count: 2,
      map: ILSHENAR,
      x: x + Math.floor(width / 2),
      y: y + Math.floor(height / 2),
      z: 0,
      range: 0,
      respawnSeconds: 1,
    }).id;
    const outside = s.scripts.engine.addSpawner({
      kind: 'zombie',
      count: 2,
      map: ILSHENAR,
      x: 1000,
      y: 1000,
      z: 0,
      range: 0,
      respawnSeconds: 1,
    }).id;
    const of = (id: number): number =>
      s.scripts.engine.creatures().filter((one) => one.spawner === id && !one.dead).length;
    withLuck(0.99, () => s.clock.advance(10_000));
    assert.equal(of(inRoom), 2);
    assert.equal(of(outside), 2);
    s.scripts.setSetting('system:sorcerers-dungeon', 'running', 'on');
    withLuck(0.99, () => s.clock.advance(61_000));
    const sd = s.world.services.get('sorcerers-dungeon') as unknown as SorcerersDungeon;
    assert.equal(sd.status().placed, true);
    assert.equal(of(inRoom), 0, 'taken away');
    assert.equal(of(outside), 2);
    const creatures = s.world.services.get('creatures') as unknown as {
      isHeld(id: number): boolean;
    };
    assert.equal(creatures.isHeld(inRoom), true);
    assert.equal(creatures.isHeld(outside), false);
    // Held, nothing more comes, though its creatures are few.
    for (const one of s.scripts.engine
      .creatures()
      .filter((c) => c.data['sorcerersRoom'] !== undefined))
      one.remove();
    withLuck(0.99, () => s.clock.advance(20_000));
    assert.equal(of(inRoom), 0);
    // The event stopped, they are let go and fill again.
    s.scripts.setSetting('system:sorcerers-dungeon', 'running', 'off');
    withLuck(0.99, () => s.clock.advance(70_000));
    assert.equal(sd.status().placed, false);
    assert.equal(creatures.isHeld(inRoom), false);
    assert.equal(of(inRoom), 2);
  });
});

describe('the music packet', () => {
  test('0x6D plays a piece of the client’s music by number, or stops it', () => {
    assert.deepEqual([...music(88)], [0x6d, 0x00, 0x58]);
    assert.deepEqual([...music(102)], [0x6d, 0x00, 0x66]);
    assert.deepEqual([...music(undefined)], [0x6d, 0x1f, 0xff]);
  });

  test('a script plays it to someone alone', async () => {
    const s = scene();
    await s.scripts.load(null);
    const p = s.person(1, 'P', 10, 10);
    s.scripts.being(p).playMusic(90);
    assert.deepEqual([...s.packets(p, 0x6d).at(-1)!], [0x6d, 0x00, 0x5a]);
    s.scripts.being(p).playMusic(undefined);
    assert.deepEqual([...s.packets(p, 0x6d).at(-1)!], [0x6d, 0x1f, 0xff]);
  });
});

/** A High Seas world with a house on it, centred at 40, 40, owned by the first person. */
async function home() {
  const s = scene();
  const terrain = testTerrain();
  s.world.tileData = terrain.data;
  s.world.map(0).tiles = terrain.tiles;
  const { index, data } = buildMultiFiles();
  s.world.multis = MultiData.parse(index, data);
  s.world.setEra('hs', { by: 'a test', backup: null });
  s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
  await s.scripts.load(null);
  const owner = s.person(1, 'Owner', 40, 46);
  const being = (mobile: Mobile): Being => s.scripts.being(mobile);
  const deed = being(owner).give('stone-and-plaster house deed', 1)!;
  s.scripts.use(owner, s.world.items.get(deed.serial)!);
  s.pick(owner, { x: 40, y: 44 });
  assert.ok([...s.world.houses.values()][0], 'the house stands');
  owner.x = 40;
  owner.y = 41;
  const lying = (graphic: number): ItemRecord | undefined =>
    [...s.world.items.all()].find((item) => item.itemId === graphic && item.place.kind === 'world');
  const press = (mobile: Mobile, button: number): void => {
    const [serial, open] = [...mobile.gumps.entries()].at(-1)!;
    answerGump(mobile, serial, open.typeId, { button, switches: [], text: new Map() });
  };
  return { s, owner, being, lying, press };
}

describe('the harpsichord', () => {
  test('placed from its deed, fed songs from rolls, it plays them to its player, and keeps them with its deed', async () => {
    const { s, owner, being, press } = await home();
    // Its seven pieces, as its deed lays them facing south (the test house is too small to place it in), made an add-on of the house.
    const house = [...s.world.houses.values()][0]!.serial;
    const addons = s.world.services.get('addons') as unknown as {
      adopt(
        pieces: Thing[],
        deed: string,
        house: number,
        by: Being,
        options: { answers: string },
      ): void;
      takeOff(
        piece: Thing,
      ): { deed: string; hue: number; deedData?: Record<string, unknown> } | undefined;
    };
    const pieces = (
      [
        [25544, 0, 0],
        [25539, 2, 0],
        [25540, 2, 1],
        [25545, -1, 0],
        [25543, 0, 1],
        [25541, 1, 1],
        [25542, 1, 0],
      ] as const
    ).map(([graphic, dx, dy]) => {
      const made = being(owner).give(graphic, 1)!;
      made.place({ map: 0, x: 40 + dx, y: 40 + dy, z: owner.z });
      made.setFixed(true);
      made.setHue(1168);
      return made;
    });
    addons.adopt(pieces, 'harpsichord deed', house, being(owner), { answers: 'harpsichords' });
    const piece = s.world.items.get(pieces[0]!.serial)!;
    assert.equal(s.scripts.thing(piece).kind, 'harpsichord');
    // A roll fed in.
    const roll = withLuck(0, () => being(owner).give('harpsichord roll', 1)!);
    assert.equal(roll.data['song'], SONGS[0]);
    assert.equal(roll.data['cliloc'], 1098233);
    s.scripts.use(owner, s.world.items.get(roll.serial)!);
    assert.ok(s.clilocs(owner).includes(1153037));
    s.pick(owner, piece);
    assert.ok(s.clilocs(owner).includes(1153058));
    assert.equal(roll.exists, false);
    // The same song again: it has it.
    const again = withLuck(0, () => being(owner).give('harpsichord roll', 1)!);
    s.scripts.use(owner, s.world.items.get(again.serial)!);
    s.pick(owner, piece);
    assert.ok(s.clilocs(owner).includes(1153059));
    assert.equal(again.exists, true);
    // Played: the song window, its song, then Stop.
    s.scripts.use(owner, piece);
    const layout = s.packets(owner, 0xb0).at(-1)?.toString('latin1') ?? '';
    assert.ok(layout.includes(String(songName(88))) || s.packets(owner, 0xdd).length > 0);
    press(owner, 1); // its first song
    assert.deepEqual([...s.packets(owner, 0x6d).at(-1)!], [0x6d, 0x00, 88]);
    s.scripts.use(owner, piece);
    press(owner, 2); // Stop Song
    assert.deepEqual([...s.packets(owner, 0x6d).at(-1)!], [0x6d, 0x1f, 0xff]);
    // A stranger may not play it.
    const stranger = s.person(2, 'Stranger', 41, 40);
    s.scripts.use(stranger, piece);
    assert.ok(s.clilocs(stranger).includes(502092));
    // Taken off for its deed, its songs go with the deed.
    const kept = addons.takeOff(pieces[0]!)!;
    assert.equal(kept.deed, 'harpsichord deed');
    assert.deepEqual(kept.deedData, { songs: [88] });
  });

  test('a creature slain on Ter Mur leaves a roll one time in twenty', async () => {
    const s = scene();
    for (const map of DEFAULT_MAPS) s.world.maps.set(map.id, { ...map, tiles: undefined });
    for (const kind of BEASTS) s.scripts.builtin(kind);
    s.world.setEra('hs', { by: 'a test', backup: null });
    await s.scripts.load(null);
    const kill = (roll: number): Thing[] => {
      const made = withLuck(0.99, () =>
        s.scripts.engine.makeCreature('zombie', { map: 5, x: 500, y: 500, z: 0 }, 0),
      )!;
      const at = { x: made.x, y: made.y };
      withLuck(roll, () => made.slay());
      const bodies = [...s.world.items.at(5, at.x, at.y)].filter((item) => item.itemId === 0x2006);
      const contents = bodies.flatMap((item) => s.scripts.thing(item).contents());
      for (const item of bodies) s.world.items.delete(item);
      return contents;
    };
    assert.ok(kill(0.99).every((one) => one.kind !== 'harpsichord roll'));
    assert.ok(kill(0).some((one) => one.kind === 'harpsichord roll'));
  });
});

describe("the Sorcerer's Dungeon's leaders' own abilities", () => {
  async function world() {
    const s = scene();
    for (const map of DEFAULT_MAPS) s.world.maps.set(map.id, { ...map, tiles: undefined });
    for (const kind of BEASTS) s.scripts.builtin(kind);
    s.world.setEra('tol', { by: 'a test', backup: null });
    await s.scripts.load(null);
    const make = (kind: string): Creature =>
      withLuck(0.99, () =>
        s.scripts.engine.makeCreature(kind, { map: ILSHENAR, x: 300, y: 80, z: 0 }, 0),
      )!;
    return { s, make };
  }

  test('the Nightmare Fairy leeches and drains life; the Headless Elf fights with Wrestling Mastery', async () => {
    const { s, make } = await world();
    const fairy = make('nightmarefairy');
    const names = fairy.abilities.map((one) => one.name);
    assert.ok(names.includes('life leech'), names.join(', '));
    assert.ok(names.includes('life drain'), names.join(', '));
    assert.ok(!names.includes('drains mana'), names.join(', '));
    const p = s.person(1, 'P', 10, 10);
    s.world.relocate(p, { map: ILSHENAR, x: 301, y: 80, z: 0 });
    const victim = s.scripts.being(p);
    fairy.damage(1000);
    const [hits, its] = [victim.hits, fairy.hits];
    const drain = fairy.abilities.find((one) => one.name === 'life drain')!;
    fairy.data['life drain'] = 0;
    withLuck(0, () => drain.hit?.(fairy, victim, 10));
    assert.equal(victim.hits, hits - 10);
    assert.equal(fairy.hits, its + 10);
    // A second at least between.
    withLuck(0, () => drain.hurt?.(fairy, victim, 10));
    assert.equal(victim.hits, hits - 10);
    // By luck that misses, nothing.
    fairy.data['life drain'] = 0;
    const before = victim.hits;
    withLuck(0.5, () => drain.hit?.(fairy, victim, 10));
    assert.equal(victim.hits, before);
    const elf = make('headlesself');
    assert.ok(elf.abilities.some((one) => one.name === 'fights with Wrestling mastery'));
  });

  test('the Jack in the Box and the Abominable Snowman ready their weapon moves', () => {
    assert.deepEqual(CREATURE_MOVES['jackinthebox'], {
      moves: ['ArmorIgnore', 'BleedAttack'],
      since: 'tol',
    });
    assert.deepEqual(CREATURE_MOVES['abominablesnowman'], {
      moves: ['ConcussionBlow', 'CrushingBlow'],
      since: 'tol',
    });
  });
});
