import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { PacketReader, PacketWriter } from '@uojs/protocol';
import { buildHandlers } from '../src/network/handlers/index.ts';
import type { Being } from '../src/scripting/index.ts';
import { scene } from './support/scene.ts';
import { testTerrain } from './support/terrain.ts';

const handlers = buildHandlers();

interface Virtues {
  points(who: Being, virtue: string): number;
  level(who: Being, virtue: string): number;
  award(who: Being, virtue: string, amount: number): boolean;
  justiceBonus(who: Being): Being[];
}

async function world() {
  const s = scene();
  s.world.maps.set(0, {
    id: 0,
    name: 'Felucca',
    fileIndex: 0,
    width: 7168,
    height: 4096,
    tiles: undefined,
  });
  s.world.content = {
    ...s.world.content,
    creatures: { ...s.world.content.creatures, lich: s.world.content.creatures['skeleton']! },
  };
  await s.scripts.load(null);
  const virtues = s.world.services.get('virtues') as unknown as Virtues;
  return { s, virtues };
}

describe('virtues', () => {
  test("the paperdoll's virtue button opens the client's virtue window, coloured by each virtue's path", async () => {
    const { s, virtues } = await world();
    const who = s.person(1, 'Who', 30, 30);
    virtues.award(s.scripts.being(who), 'valor', 12000);
    s.world.virtueRequest?.(who, who.serial, 1, [who.serial]);
    const window = s.packets(who, 0xb0).at(-1)!;
    assert.equal(window.readUInt32BE(7), 461, "the client's own virtue window");
    const layout = window.toString('ascii', 21, 21 + window.readUInt16BE(19));
    assert.ok(layout.includes('gumppic 123 46 112 hue=2117'), `Valor as a Follower: ${layout}`);
    assert.equal(virtues.level(s.scripts.being(who), 'valor'), 2);
  });

  test("a virtue pressed in the window, as the client answers it without switches or text, is taken, and the window's own replies still are", async () => {
    const { s } = await world();
    const who = s.person(1, 'Who', 30, 30);
    const conn = {
      mobile: who,
      account: 'tester',
      version: undefined,
      ctx: s,
      send: () => undefined,
    };
    const reply = (body: (w: PacketWriter) => void): void => {
      const w = new PacketWriter(0xb1);
      body(w);
      void handlers.get(0xb1)!.handle(conn as never, new PacketReader(w.finish(), 3));
    };
    // ClassicUO's reply to a virtue's picture: whose, the window's number and the picture, and nothing more.
    assert.doesNotThrow(() => reply((w) => w.u32(who.serial).u32(461).u32(105)));
    assert.ok(
      s.clilocs(who).includes(1053001),
      'Compassion: not activated through the virtue menu',
    );
    // The paperdoll's request, with its one switch and no text, opens the window.
    reply((w) => w.u32(who.serial).u32(461).u32(1).u32(1).u32(who.serial).u32(0));
    assert.equal(s.packets(who, 0xb0).at(-1)?.readUInt32BE(7), 461);
    // A reply cut short after the button, or after its switches, is refused, as is one claiming more switches than it holds.
    assert.throws(() => reply((w) => w.u32(who.serial).u32(461).u32(105).u8(0)));
    assert.throws(() => reply((w) => w.u32(who.serial).u32(461).u32(1).u32(1).u32(who.serial)));
    assert.throws(() => reply((w) => w.u32(who.serial).u32(461).u32(1).u32(5).u32(who.serial)));
  });

  test('a Justice protector is dealt a scroll beside the one they protect; killing a murderer earns Justice', async () => {
    const { s, virtues } = await world();
    const [knight, ward] = [s.person(1, 'Knight', 30, 30), s.person(2, 'Ward', 31, 30)];
    virtues.award(s.scripts.being(knight), 'justice', 21000);
    s.world.virtueRequest?.(knight, knight.serial, 109, []);
    s.pick(knight, ward);
    const [serial, open] = [...ward.gumps.entries()].at(-1)!;
    s.answer(ward, serial, open.typeId, 1); // Yes
    assert.ok(s.clilocs(ward).includes(1049451), 'You are now being protected');
    assert.deepEqual(
      virtues.justiceBonus(s.scripts.being(ward)).map((b) => b.serial),
      [knight.serial],
      'a Knight always',
    );
    // A murderer slain.
    const murderer = s.person(3, 'Red', 32, 30);
    s.scripts.being(murderer).setMurders(5, 5);
    s.scripts.being(murderer).setSkill('Wrestling', 70);
    const hunter = s.person(4, 'Hunter', 33, 30);
    s.combat.kill(murderer, hunter);
    assert.ok(
      virtues.points(s.scripts.being(hunter), 'justice') > 0,
      'Justice for slaying a murderer',
    );
  });

  test('Sacrifice: fame given up to set a lich free, and a path earned is a resurrection', async () => {
    const { s, virtues } = await world();
    const giver = s.person(1, 'Giver', 30, 30);
    const being = s.scripts.being(giver);
    const fame = s.world.services.get('fame') as unknown as {
      awardFame(who: Being, offset: number, tell?: boolean): void;
      fameOf(who: Being): number;
    };
    for (let i = 0; i < 200 && fame.fameOf(being) < 5000; i++) fame.awardFame(being, 1000, false);
    virtues.award(being, 'sacrifice', 3500);
    const lich = s.npcs.spawn('lich', { map: 0, x: 31, y: 30, z: 0 }, 0)!;
    s.world.virtueRequest?.(giver, giver.serial, 110, []);
    s.pick(giver, lich);
    assert.ok(virtues.points(being, 'sacrifice') > 3500, 'Sacrifice gained');
    assert.equal(fame.fameOf(being), 0, 'fame given up');
    assert.equal(being.saved['resurrections'], 1, 'a path earned: one resurrection');
  });
});

test("a thing on the ground is seen from the eyes to its middle (a champion's idol for Valor): not through a wall", async () => {
  const s = scene();
  const terrain = testTerrain();
  s.world.tileData = terrain.data;
  s.world.map(0).tiles = terrain.tiles;
  await s.scripts.load(null);
  const hero = s.scripts.being(s.person(1, 'Hero', 24, 34));
  // An idol on flat grass, on the far side of the wall at x 20 from (15, 34).
  const idol = s.scripts.thing(
    s.world.items.create(0x1f18, { kind: 'world', map: 0, x: 27, y: 34, z: 0 }),
  );
  assert.equal(
    hero.canSee(idol),
    true,
    'across open ground, its height the ground beneath their feet',
  );
  s.world.relocate(s.world.mobiles.get(hero.serial)!, { map: 0, x: 15, y: 34, z: 0 });
  assert.equal(hero.canSee(idol), false, 'not through the wall');
});
