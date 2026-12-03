import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { PacketReader, PacketWriter } from '@uojs/protocol';
import type { Being } from '../src/scripting/index.ts';
import { buildHandlers } from '../src/network/handlers/index.ts';
import { incomingPacketLength } from '../src/network/packet-lengths.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { scene, type Scene } from './support/scene.ts';

/**
 * The social systems' fixes: Justice's protection kept and cancelled,
 * virtues' cursors held to their reach, Sacrifice's resurrection bringing
 * back a corpse's goods wherever it lies and its freed creature speaking
 * aloud, guilds counting the fealty of those away and losing the deleted,
 * and the chat's player channels.
 */

interface Virtues {
  points(who: Being, virtue: string): number;
  award(who: Being, virtue: string, amount: number): boolean;
  justiceBonus(who: Being): Being[];
  menu(viewer: Being, target: Being): { cliloc: number; range: number; run: () => void }[];
}

async function world(era: EraKey = 'se') {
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
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  const virtues = (): Virtues => s.world.services.get('virtues') as unknown as Virtues;
  const being = (m: Mobile): Being => s.scripts.being(m);
  const press = (who: Mobile, button: number): void => {
    const [serial, open] = [...who.gumps.entries()].at(-1)!;
    s.answer(who, serial, open.typeId, button);
  };
  return { s, virtues, being, press };
}

describe('Justice: protection kept, and cancelled', () => {
  test('kept through logging out and a restart; "Cancel Protection" on one’s own menu ends it and tells both', async () => {
    const { s, virtues, being, press } = await world();
    const [knight, ward] = [s.person(1, 'Knight', 30, 30), s.person(2, 'Ward', 31, 30)];
    virtues().award(being(knight), 'justice', 21000);
    assert.deepEqual(virtues().menu(being(ward), being(ward)), [], 'nothing to cancel yet');
    s.world.virtueRequest?.(knight, knight.serial, 109, []);
    s.pick(knight, ward);
    press(ward, 1); // Yes
    assert.ok(s.clilocs(ward).includes(1049451), 'You are now being protected');
    // A restart: both come back, still bound.
    const after = s.restart();
    await after.scripts.load(null);
    const [k, w] = [after.enter(knight.serial), after.enter(ward.serial)];
    const again = after.world.services.get('virtues') as unknown as Virtues;
    assert.deepEqual(
      again.justiceBonus(after.scripts.being(w)).map((one) => one.serial),
      [knight.serial],
      'a Knight’s protection, kept',
    );
    // The protector's own menu offers nothing; the ward's offers Cancel Protection.
    assert.deepEqual(again.menu(after.scripts.being(k), after.scripts.being(k)), []);
    assert.deepEqual(
      again.menu(after.scripts.being(k), after.scripts.being(w)),
      [],
      'not on another',
    );
    const [entry] = again.menu(after.scripts.being(w), after.scripts.being(w));
    assert.equal(entry?.cliloc, 3006157);
    entry!.run();
    assert.ok(after.clilocs(w).includes(1049371), 'the protective relationship has ended');
    assert.ok(after.clilocs(k).includes(1049371), 'and the protector is told');
    assert.deepEqual(again.justiceBonus(after.scripts.being(w)), []);
  });
});

describe('the virtues’ cursors', () => {
  test('Sacrifice reaches eight tiles and what is in sight; further is too far away', async () => {
    const { s, virtues, being } = await world();
    const giver = s.person(1, 'Giver', 30, 30);
    const fame = s.world.services.get('fame') as unknown as {
      awardFame(who: Being, offset: number, tell?: boolean): void;
      fameOf(who: Being): number;
    };
    for (let i = 0; i < 200 && fame.fameOf(being(giver)) < 5000; i++)
      fame.awardFame(being(giver), 1000, false);
    virtues().award(being(giver), 'sacrifice', 3500);
    const far = s.npcs.spawn('lich', { map: 0, x: 39, y: 30, z: 0 }, 0)!;
    s.world.virtueRequest?.(giver, giver.serial, 110, []);
    s.pick(giver, far);
    assert.equal(s.clilocs(giver).at(-1), 500446, 'That is too far away.');
    assert.equal(virtues().points(being(giver), 'sacrifice'), 3500, 'nothing given up');
    // Near, and the creature says it aloud, for any to hear.
    const near = s.npcs.spawn('lich', { map: 0, x: 37, y: 30, z: 0 }, 0)!;
    const onlooker = s.person(3, 'Onlooker', 36, 31);
    s.world.virtueRequest?.(giver, giver.serial, 110, []);
    s.pick(giver, near);
    assert.ok(virtues().points(being(giver), 'sacrifice') > 3500, 'Sacrifice gained');
    assert.ok(s.clilocs(onlooker).includes(1052009), 'I have seen the error of my ways!');
  });
});

describe('Sacrifice’s resurrection', () => {
  test('what lies on one’s corpse comes back to the pack wherever the corpse lies; the hair stays', async () => {
    const { s, virtues, being, press } = await world();
    const ghost = s.person(1, 'Ghost', 30, 30);
    being(ghost).dress(0x203b, 11, { hue: 1102 });
    virtues().award(being(ghost), 'sacrifice', 5000);
    const dagger = s.give(ghost, 0x0f52);
    s.combat.kill(ghost);
    being(ghost).save('resurrections', 1);
    s.clock.advance(100);
    // The ghost walks away from its body.
    s.world.relocate(ghost, { map: 0, x: 45, y: 40, z: 0 });
    s.world.virtueRequest?.(ghost, ghost.serial, 110, []);
    press(ghost, 1); // YES
    assert.equal(being(ghost).dead, false, 'raised');
    const pack = s.world.items.equippedOn(ghost.serial, 21)!;
    assert.ok(
      s.world.items.isWithin(s.world.items.get(dagger.serial)!, pack),
      'the dagger is back in the pack',
    );
    const inPack = (graphic: number): boolean =>
      [...s.world.items.all()].some(
        (one) => one.itemId === graphic && s.world.items.isWithin(one, pack),
      );
    assert.ok(
      [...s.world.items.all()].some((one) => one.itemId === 0x203b),
      'the hair is there',
    );
    assert.equal(inPack(0x203b), false, 'not the hair');
  });
});

describe('guilds before Samurai Empire', () => {
  const guildOf = (s: Scene, id: string) =>
    s.world.scriptData.get('guilds')?.get(`guild:${id}`) as
      { leader: number; members: number[]; fealty?: Record<string, number> } | undefined;

  test('the count of a guildmaster hears the fealty of members not in the game', async () => {
    const { s, being } = await world('aos');
    const [leader, a, b] = [
      s.person(1, 'Leader', 30, 30),
      s.person(2, 'Alys', 31, 30),
      s.person(3, 'Benet', 32, 30),
    ];
    s.world.setScriptData('guilds', 'guild:g1', {
      name: 'Stormhold',
      abbreviation: 'STM',
      charter: '',
      website: '',
      type: 'standard',
      leader: leader.serial,
      members: [leader.serial, a.serial, b.serial],
      candidates: [],
      accepted: [],
      allies: [],
      enemies: [],
      declarations: [],
      invitations: [],
      stone: 0,
      lastFealty: Date.now(),
      fealty: { [leader.serial]: leader.serial, [a.serial]: a.serial, [b.serial]: a.serial },
    });
    for (const m of [leader, a, b]) being(m).save('guild', 'g1');
    // Alys and Benet leave the game; their votes for Alys stand.
    for (const m of [a, b]) {
      s.world.remove(m);
      s.world.events.emit('player.leave', { serial: m.serial, name: m.name });
    }
    // A day on, the count: the stone is kept so the guild stands.
    const stone = s.world.items.create(0x0ed4, { kind: 'world', map: 0, x: 40, y: 40, z: 0 });
    s.world.setScriptData('guilds', 'guild:g1', {
      ...guildOf(s, 'g1')!,
      stone: stone.serial,
      lastFealty: Date.now() - 2 * 86_400_000,
    });
    s.clock.advance(3_601_000);
    assert.equal(guildOf(s, 'g1')?.leader, a.serial, 'Alys leads, by votes cast by those away');
  });

  test('a character deleted leaves its guild; a deleted guildmaster is replaced', async () => {
    const { s, being } = await world('aos');
    const [leader, a] = [s.person(1, 'Leader', 30, 30), s.person(2, 'Alys', 31, 30)];
    const stone = s.world.items.create(0x0ed4, { kind: 'world', map: 0, x: 40, y: 40, z: 0 });
    s.world.setScriptData('guilds', 'guild:g1', {
      name: 'Stormhold',
      abbreviation: 'STM',
      charter: '',
      website: '',
      type: 'standard',
      leader: leader.serial,
      members: [leader.serial, a.serial],
      candidates: [],
      accepted: [],
      allies: [],
      enemies: [],
      declarations: [],
      invitations: [],
      stone: stone.serial,
      lastFealty: Date.now(),
    });
    for (const m of [leader, a]) being(m).save('guild', 'g1');
    s.world.remove(leader);
    s.world.events.emit('player.leave', { serial: leader.serial, name: leader.name });
    s.world.deleteCharacter(leader.serial);
    assert.deepEqual(guildOf(s, 'g1')?.members, [a.serial], 'gone from the roster');
    assert.equal(guildOf(s, 'g1')?.leader, a.serial, 'the one left leads');
  });
});

describe('guilds from Samurai Empire', () => {
  test('a character deleted leaves its guild, and a deleted leader is replaced', async () => {
    const { s, being } = await world('se');
    const [leader, a] = [s.person(1, 'Leader', 30, 30), s.person(2, 'Alys', 31, 30)];
    const guilds = s.world.services.get('guilds') as unknown as {
      found?(by: Being, name: string, abbreviation: string): unknown;
    };
    void guilds;
    s.world.setScriptData('guilds', 'guild:g1', {
      name: 'Stormhold',
      abbreviation: 'STM',
      leader: leader.serial,
      members: [leader.serial, a.serial],
      ranks: { [leader.serial]: 5, [a.serial]: 3 },
      lastFealty: Date.now(),
    });
    for (const m of [leader, a]) being(m).save('guild', 'g1');
    s.world.remove(leader);
    s.world.events.emit('player.leave', { serial: leader.serial, name: leader.name });
    s.world.deleteCharacter(leader.serial);
    const kept = s.world.scriptData.get('guilds')?.get('guild:g1') as
      { leader: number; members: number[] } | undefined;
    assert.deepEqual(kept?.members, [a.serial], 'gone from the roster');
    assert.equal(kept?.leader, a.serial, 'the one left leads');
  });
});

describe('the chat’s player channels', () => {
  const handlers = buildHandlers();
  async function chat() {
    const s = scene();
    await s.scripts.load(null);
    const fromClient = (s: Scene, mobile: Mobile, packet: Buffer): void => {
      const entry = handlers.get(packet[0]!)!;
      const variable = incomingPacketLength(packet[0]!, undefined) === 0;
      void entry.handle(
        { mobile, ctx: { world: s.world, scripts: s.scripts } } as never,
        new PacketReader(packet, variable ? 3 : 1),
      );
    };
    const open = (s: Scene, mobile: Mobile): void => {
      const w = new PacketWriter(0xb5, 64).u8(0);
      for (const c of mobile.name) w.u16(c.charCodeAt(0));
      fromClient(s, mobile, w.finish());
    };
    const act = (s: Scene, mobile: Mobile, action: number, param = ''): void => {
      const w = new PacketWriter(0xb3).bytes(Buffer.from('ENU\0', 'latin1')).u16(action);
      for (const c of param) w.u16(c.charCodeAt(0));
      fromClient(s, mobile, w.u16(0).finish());
    };
    const channels = (s: Scene): string[] =>
      (s.world.services.get('chat') as unknown as { channels(): { name: string }[] })
        .channels()
        .map((c) => c.name);
    return { s, open, act, channels };
  }

  test('a player’s channel name loses the braces and quotes that frame names in the chat', async () => {
    const { s, open, act, channels } = await chat();
    const pat = s.person(1, 'Pat', 30, 30);
    open(s, pat);
    act(s, pat, 0x63, 'Sm{it}"hs');
    assert.ok(channels(s).includes('Smiths'), channels(s).join(', '));
    assert.ok(!channels(s).some((name) => /[{}"]/.test(name)));
  });

  test('an empty player channel does not outlast a restart', async () => {
    const { s, open, act, channels } = await chat();
    const pat = s.person(1, 'Pat', 30, 30);
    open(s, pat);
    act(s, pat, 0x63, 'Smiths');
    assert.ok(channels(s).includes('Smiths'));
    const after = s.restart();
    await after.scripts.load(null);
    assert.ok(!channels(after).includes('Smiths'), 'gone with its users');
    assert.ok(channels(after).includes('General'), 'the four stay');
  });
});
