import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { PacketReader, PacketWriter } from '@uojs/protocol';
import { buildHandlers } from '../src/network/handlers/index.ts';
import { incomingPacketLength } from '../src/network/packet-lengths.ts';
import type { Creature } from '../src/scripting/index.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { scene } from './support/scene.ts';

const handlers = buildHandlers();

async function setUp() {
  const s = scene();
  await s.scripts.load(null);
  const fromClient = (mobile: Mobile, packet: Buffer): void => {
    const entry = handlers.get(packet[0]!);
    assert.ok(entry, `no handler for 0x${packet[0]!.toString(16)}`);
    const variable = incomingPacketLength(packet[0]!, undefined) === 0;
    void entry.handle(
      { mobile, ctx: { world: s.world, scripts: s.scripts } } as never,
      new PacketReader(packet, variable ? 3 : 1),
    );
  };
  /** The profile last sent to someone: whose (0 if it may not be written in), its head, foot and words. */
  const shown = (mobile: Mobile) => {
    const packet = s.packets(mobile, 0xb8).at(-1);
    if (!packet) return undefined;
    const r = new PacketReader(packet, 3);
    const serial = r.u32();
    const bytes: number[] = [];
    for (let b = r.u8(); b !== 0; b = r.u8()) bytes.push(b);
    return {
      serial,
      header: Buffer.from(bytes).toString('latin1'),
      footer: r.unicodeNull(),
      body: r.unicodeNull(),
    };
  };
  const ask = (mobile: Mobile, of: Mobile): void =>
    fromClient(mobile, new PacketWriter(0xb8).u8(0).u32(of.serial).finish());
  const write = (mobile: Mobile, of: Mobile, text: string): void => {
    const w = new PacketWriter(0xb8).u8(1).u32(of.serial).u16(1).u16(text.length);
    for (const c of text) w.u16(c.charCodeAt(0));
    fromClient(mobile, w.finish());
  };
  const rename = (mobile: Mobile, of: Mobile, name: string): void =>
    fromClient(mobile, new PacketWriter(0x75, 35).u32(of.serial).ascii(name, 30).finish());
  return { s, shown, ask, write, rename };
}

describe('paperdoll profiles', () => {
  test('a player writes their own profile, which others are shown with their title, and it is saved with them', async () => {
    const { s, shown, ask, write } = await setUp();
    const pat = s.person(1, 'Pat', 30, 30);
    const kim = s.person(2, 'Kim', 32, 30);
    write(pat, pat, 'I make swords.\nAsk me.');
    assert.equal(s.world.characters.get(1)?.props?.['profile'], 'I make swords.\nAsk me.');
    assert.ok(s.events.some((e) => e.type === 'profiles.changed' && e.data['character'] === 1));
    ask(kim, pat);
    const seen = shown(kim)!;
    assert.equal(seen.serial, 1);
    assert.equal(seen.body, 'I make swords.\nAsk me.');
    assert.match(seen.header, /Pat/);
    assert.equal(seen.footer, '', 'nothing at the foot for another');
    // Another may not write in it.
    write(kim, pat, 'Pat is a cheat.');
    assert.equal(s.world.characters.get(1)?.props?.['profile'], 'I make swords.\nAsk me.');
    assert.ok(s.told(kim).includes('You do not have permission to do that.'));
  });

  test('only one near and in sight is shown a profile, and a creature has none', async () => {
    const { s, shown, ask } = await setUp();
    const pat = s.person(1, 'Pat', 30, 30);
    const far = s.person(2, 'Far', 60, 30);
    ask(far, pat);
    assert.equal(shown(far), undefined);
    const cow = s.npcs.spawn('cow', { map: 0, x: 31, y: 30, z: 0 }, 0)!;
    ask(pat, cow);
    assert.equal(shown(pat), undefined);
  });

  test('a locked profile cannot be written by its owner, says so at its foot, and staff lock, unlock and clear it', async () => {
    const { s, shown, ask, write } = await setUp();
    const pat = s.person(1, 'Pat', 30, 30);
    const gm = s.person(2, 'GM', 31, 30);
    gm.accessLevel = 1;
    write(pat, pat, 'Hello.');
    s.scripts.command(gm, '[profile lock');
    s.pick(gm, pat);
    assert.equal(s.world.characters.get(1)?.props?.['profileLocked'], true);
    write(pat, pat, 'Changed.');
    assert.ok(s.told(pat).includes('Your profile is locked. You may not change it.'));
    assert.equal(s.world.characters.get(1)?.props?.['profile'], 'Hello.');
    ask(pat, pat);
    assert.deepEqual(
      [shown(pat)!.serial, shown(pat)!.footer],
      [0, 'Your profile has been locked.'],
      'sent with no serial, so the client offers no pen',
    );
    ask(gm, pat);
    assert.equal(shown(gm)!.footer, 'This profile has been locked.');
    // Staff of a higher rank may mend it, locked or not.
    write(gm, pat, 'Mended.');
    assert.equal(s.world.characters.get(1)?.props?.['profile'], 'Mended.');
    s.scripts.command(gm, '[profile clear');
    s.pick(gm, pat);
    assert.equal(s.world.characters.get(1)?.props?.['profile'], undefined);
    s.scripts.command(gm, '[profile unlock');
    s.pick(gm, pat);
    write(pat, pat, 'Free again.');
    assert.equal(s.world.characters.get(1)?.props?.['profile'], 'Free again.');
  });

  test("its owner is told at its foot how old their account is, in ServUO's words", async () => {
    const { s, shown, ask } = await setUp();
    let age = 3 * 86_400_000 + 5000;
    s.scripts.attach({
      server: {
        save: async () => undefined,
        saveStats: { lastMs: 0, maxMs: 0, rows: 0 },
        cities: [],
        accountOf: () => 'pat',
        accountCreated: () => Date.now() - age,
      },
    });
    const pat = s.person(1, 'Pat', 30, 30);
    const kim = s.person(2, 'Kim', 31, 30);
    const foot = (): string => (ask(pat, pat), shown(pat)!.footer);
    assert.equal(foot(), 'This account is 3 days old.');
    age = 86_400_000 + 10;
    assert.equal(foot(), 'This account is 1 day old.');
    age = 2 * 3_600_000 + 10;
    assert.equal(foot(), 'This account is 2 hours old.');
    age = 61_000;
    assert.equal(foot(), 'This account is 1 minute old.');
    ask(kim, pat);
    assert.equal(shown(kim)!.footer, '', 'only its owner is told');
  });

  test('a profile longer than the client allows is passed over', async () => {
    const { s, write } = await setUp();
    const pat = s.person(1, 'Pat', 30, 30);
    write(pat, pat, 'x'.repeat(512));
    assert.equal(s.world.characters.get(1)?.props?.['profile'], undefined);
  });
});

describe('renaming pets from the paperdoll', () => {
  test("a master renames their own pet, which keeps the name; another's they cannot", async () => {
    const { s, rename } = await setUp();
    const pat = s.person(1, 'Pat', 30, 30);
    const kim = s.person(2, 'Kim', 31, 31);
    const horse = s.npcs.spawn('horse', { map: 0, x: 31, y: 30, z: 0 })!;
    s.pets().adopt(s.scripts.being(horse) as Creature, s.scripts.being(pat));
    rename(pat, horse, 'Dobbin the Grey');
    assert.equal(horse.name, 'Dobbin the Grey');
    assert.ok(s.events.some((e) => e.type === 'pet.renamed'));
    rename(kim, horse, 'Stolen');
    assert.equal(horse.name, 'Dobbin the Grey');
    // A wild creature is nobody's to name.
    const cow = s.npcs.spawn('cow', { map: 0, x: 32, y: 30, z: 0 }, 0)!;
    const before = cow.name;
    rename(pat, cow, 'Daisy');
    assert.equal(cow.name, before);
  });

  test("a name must be letters, with a few spaces between them, and not a staff member's title", async () => {
    const { s, rename } = await setUp();
    const pat = s.person(1, 'Pat', 30, 30);
    const horse = s.npcs.spawn('horse', { map: 0, x: 31, y: 30, z: 0 })!;
    s.pets().adopt(s.scripts.being(horse) as Creature, s.scripts.being(pat));
    rename(pat, horse, 'Dobbin');
    for (const bad of ['R2D2', ' ', 'Lord Fluffy', 'GMhorse', 'Averyveryverylongname', 'Bad!']) {
      rename(pat, horse, bad);
      assert.equal(horse.name, 'Dobbin', bad);
    }
    assert.ok(s.told(pat).includes('That name is unacceptable.'));
  });

  test('staff rename any creature, and the players of a lower rank', async () => {
    const { s, rename } = await setUp();
    const gm = s.person(1, 'GM', 30, 30);
    gm.accessLevel = 1;
    const pat = s.person(2, 'Pat', 31, 30);
    const cow = s.npcs.spawn('cow', { map: 0, x: 32, y: 30, z: 0 }, 0)!;
    rename(gm, cow, 'Daisy');
    assert.equal(cow.name, 'Daisy');
    rename(gm, pat, 'Patricia');
    assert.equal(s.world.characters.get(2)?.name, 'Patricia');
    rename(pat, gm, 'Nobody');
    assert.equal(gm.name, 'GM');
  });
});
