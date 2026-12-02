import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { PacketReader } from '@uojs/protocol';
import type { Connection } from '../src/network/connection.ts';
import { magicHandlers } from '../src/network/handlers/magic.ts';
import { speechHandlers } from '../src/network/handlers/speech.ts';
import type { Being } from '../src/scripting/index.ts';
import { HouseSystem } from '../src/world/houses.ts';
import { answerGump, answerPrompt } from '../src/world/interaction.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { MultiData } from '../src/world/multis.ts';
import { scene } from './support/scene.ts';
import { buildMultiFiles } from './support/terrain.ts';
import { recordWindows } from './support/window-goldens.ts';

recordWindows('se-guilds');

/** Every guild window is of one kind, so a new one takes the place of the last: 0x5000 and the script's own number. */
const KIND = 0x5000 + 0x6701;
const GOLD = 0x0eed;

interface Guilds {
  guildOf(who: Being): { id: string; name: string; abbreviation: string } | undefined;
  relation(viewer: Being, target: Being): 'ally' | 'enemy' | undefined;
  memberOf(serial: number): { id: string; name: string; rank: number; title: string } | undefined;
  list(): {
    system: string;
    guilds: {
      id: string;
      name: string;
      members: { serial: number; rank: number }[];
      wars: { opponent: string; kills: number; maxKills: number }[];
      alliance: { name: string } | null;
    }[];
  };
  manage(order: Record<string, unknown>): { done: string } | { problem: string };
}

/** The last guild window sent to someone, read back from the packet: its buttons, the client's words and the game's, its boxes. */
function lastWindow(s: ReturnType<typeof scene>, who: Mobile) {
  const packet = s
    .packets(who, 0xb0)
    .filter((p) => p.readUInt32BE(7) === KIND)
    .at(-1);
  assert.ok(packet, `${who.name} was shown no guild window`);
  const serial = packet.readUInt32BE(3);
  const length = packet.readUInt16BE(19);
  const layout = packet.subarray(21, 21 + length).toString('latin1');
  let at = 21 + length;
  const count = packet.readUInt16BE(at);
  at += 2;
  const lines: string[] = [];
  for (let i = 0; i < count; i++) {
    const size = packet.readUInt16BE(at);
    at += 2;
    let line = '';
    for (let c = 0; c < size; c++, at += 2) line += String.fromCharCode(packet.readUInt16BE(at));
    lines.push(line);
  }
  const buttons = [...layout.matchAll(/\{ button (\d+) (\d+) (\d+) (\d+) 1 0 (\d+) \}/g)].map(
    (m) => ({ x: Number(m[1]), y: Number(m[2]), art: Number(m[3]), id: Number(m[5]) }),
  );
  const clilocs = [...layout.matchAll(/\{ xmfhtmlgump(?:color)? (\d+) (\d+) \d+ \d+ (\d+)/g)].map(
    (m) => ({ x: Number(m[1]), y: Number(m[2]), cliloc: Number(m[3]) }),
  );
  const texts = [...layout.matchAll(/\{ htmlgump (\d+) (\d+) \d+ \d+ (\d+)/g)].map((m) => ({
    x: Number(m[1]),
    y: Number(m[2]),
    text: lines[Number(m[3])] ?? '',
  }));
  const checks = [...layout.matchAll(/\{ checkbox \d+ \d+ \d+ \d+ (\d) (\d+) \}/g)].map((m) => ({
    on: m[1] === '1',
    id: Number(m[2]),
  }));
  return { serial, layout, buttons, clilocs, texts, checks, open: who.gumps.has(serial) };
}

async function shard(era: 'pre-aos' | 'aos' | 'se' | 'ej' = 'se', houses = false) {
  const s = scene();
  // Every character on an account of its own name; Endless Journey accounts those named here (`endless`).
  const endless = new Set<string>();
  s.scripts.attach({
    server: {
      save: async () => undefined,
      saveStats: { lastMs: 0, maxMs: 0, rows: 0 },
      cities: [],
      accountOf: (serial) => s.world.characters.get(serial)?.name.toLowerCase(),
      accountKind: (name) => (endless.has(name) ? 'endless' : 'full'),
    },
  });
  if (houses) {
    const { index, data } = buildMultiFiles();
    s.world.multis = MultiData.parse(index, data);
    s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
  }
  if (era === 'aos') s.world.setEra('aos', { by: 'a test', backup: null });
  if (era === 'se') s.world.setEra('se', { by: 'a test', backup: null });
  if (era === 'ej') s.world.setEra('ej', { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const being = (who: Mobile): Being => s.scripts.being(who);
  const guilds = (): Guilds => s.world.services.get('guilds') as unknown as Guilds;
  const law = (): { notoriety(viewer: Being, target: Being): number } =>
    s.world.services.get('law') as unknown as { notoriety(viewer: Being, target: Being): number };

  /** The paperdoll's guild button, as ClassicUO sends it: 0xD7, whose, command 0x28, then 0x0A. */
  const guildButton = (who: Mobile): void => {
    const handle = magicHandlers.find(([id]) => id === 0xd7)?.[1].handle;
    assert.ok(handle);
    const conn = {
      mobile: who,
      ctx: { world: s.world, scripts: s.scripts },
    } as unknown as Connection;
    const body = Buffer.alloc(7);
    body.writeUInt32BE(who.serial, 0);
    body.writeUInt16BE(0x28, 4);
    body.writeUInt8(0x0a, 6);
    void handle(conn, new PacketReader(body));
  };
  /** Speech as the client sends it (0xAD, not keyword-encoded): of a type, in a hue. */
  const speak = (who: Mobile, type: number, text: string, hue = 0x44): void => {
    const handle = speechHandlers.find(([id]) => id === 0xad)?.[1].handle;
    assert.ok(handle);
    const conn = {
      mobile: who,
      account: { username: who.name },
      send: (packet: Buffer) => who.client?.send(packet),
      ctx: { world: s.world, scripts: s.scripts },
    } as unknown as Connection;
    const words = Buffer.alloc((text.length + 1) * 2);
    for (let i = 0; i < text.length; i++) words.writeUInt16BE(text.charCodeAt(i), i * 2);
    const head = Buffer.alloc(9);
    head.writeUInt8(type, 0);
    head.writeUInt16BE(hue, 1);
    head.writeUInt16BE(3, 3);
    head.write('ENU\0', 5, 'latin1');
    void handle(conn, new PacketReader(Buffer.concat([head, words])));
  };
  /** The guild and alliance speech someone has heard (0xAE): its type and words. */
  const heard = (who: Mobile): { type: number; from: number; text: string }[] =>
    s.packets(who, 0xae).map((p) => {
      let text = '';
      for (let at = 48; at + 1 < p.length; at += 2) {
        const code = p.readUInt16BE(at);
        if (code === 0) break;
        text += String.fromCharCode(code);
      }
      return { type: p.readUInt8(9), from: p.readUInt32BE(3), text };
    });

  /**
   * Presses a button of the last guild window, found by the words beside it
   * (a cliloc, or the game's own words), or by its art. Ticked boxes stay
   * ticked unless `switches` says otherwise; `text` fills the boxes, by their
   * number from 1.
   */
  const press = (
    who: Mobile,
    by: number | string | { art: number },
    options: { text?: readonly string[]; switches?: readonly number[] } = {},
  ): void => {
    const w = lastWindow(s, who);
    assert.ok(w.open, `${who.name}'s guild window is not open`);
    let button: { id: number } | undefined;
    if (typeof by === 'object') button = w.buttons.find((one) => one.art === by.art);
    else {
      const label =
        typeof by === 'number'
          ? w.clilocs.find((one) => one.cliloc === by)
          : w.texts.find((one) => one.text.includes(by));
      assert.ok(label, `no ${String(by)} in ${who.name}'s window`);
      button = w.buttons
        .filter((one) => Math.abs(one.y - label.y) <= 8 && one.x < label.x)
        .sort((a, b) => b.x - a.x)[0];
    }
    assert.ok(button, `no button for ${JSON.stringify(by)}`);
    answerGump(who, w.serial, KIND, {
      button: button.id,
      switches: [...(options.switches ?? w.checks.filter((one) => one.on).map((one) => one.id))],
      text: new Map((options.text ?? []).map((value, i) => [i + 1, value])),
    });
  };
  /** Types a line into the speech bar, where asked to. */
  const type = (who: Mobile, text: string): void => {
    const asked = who.promptRequest;
    assert.ok(asked, `${who.name} has not been asked to type anything`);
    answerPrompt(who, who.serial, asked.id, true, text);
  };
  /** Someone with the gold, who founds a guild from the guild button. */
  const founder = (
    serial: number,
    name: string,
    guildName: string,
    abbreviation: string,
    x = 30,
  ): Mobile => {
    const who = s.person(serial, name, x, 30);
    being(who).bankBox.add(GOLD, 25000);
    guildButton(who);
    press(who, { art: 0xf7 }, { text: [guildName, abbreviation] });
    assert.equal(guilds().guildOf(being(who))?.name, guildName);
    return who;
  };
  /** A player who takes invitations, invited by someone of a guild and accepting. */
  const recruit = (by: Mobile, serial: number, name: string): Mobile => {
    const who = s.person(serial, name, by.x + 1, by.y);
    being(who).save('acceptGuildInvites', true);
    guildButton(by);
    press(by, 1062974); // Guild Roster
    press(by, 1062992); // Invite Player
    s.pick(by, who);
    press(who, { art: 0xf7 }); // accept
    return who;
  };
  const rank = (who: Mobile): number | undefined => guilds().memberOf(who.serial)?.rank;
  /** One guild's page about another, from Diplomacy. */
  const diplomacy = (who: Mobile, other: string): void => {
    guildButton(who);
    press(who, 1062978); // Diplomacy
    press(who, other);
  };
  return {
    s,
    being,
    guilds,
    law,
    guildButton,
    speak,
    heard,
    press,
    type,
    founder,
    recruit,
    rank,
    diplomacy,
    endless,
  };
}

describe('Samurai Empire: the new guild system', () => {
  test('the guild button opens a window to found a guild: a unique name and abbreviation and 25,000 gold from the bank; the founder leads', async () => {
    const { s, being, guilds, guildButton, press, rank } = await shard();
    const alys = s.person(1, 'Alys', 30, 30);
    guildButton(alys);
    assert.ok(
      lastWindow(s, alys).clilocs.some((one) => one.cliloc === 1062939),
      'GUILD MENU',
    );
    // Not enough gold.
    press(alys, { art: 0xf7 }, { text: ['Silver Serpent', 'OSS'] });
    assert.equal(
      s.clilocs(alys).at(-1),
      1063001,
      'You do not possess the ~1_val~ gold piece fee required to create a guild.',
    );
    being(alys).bankBox.add(GOLD, 30000);
    for (const [name, abbreviation, refused] of [
      ['', 'OSS', 1070884], // Guild name cannot be blank.
      ['Silver Serpent', '', 1070885], // You must provide a guild abbreviation.
      ['Silver Serpent', 'ABCDE', 1063037], // An abbreviation cannot exceed ~1_val~ characters in length.
      ['x'.repeat(41), 'OSS', 1063036], // A guild name cannot be more than ~1_val~ characters in length.
      ['The Assassins', 'OSS', 1063000], // That guild name is not available: ServUO's words are never allowed in one.
      ['Silver Serpent', 'O*S', 0],
    ] as const) {
      guildButton(alys);
      press(alys, { art: 0xf7 }, { text: [name, abbreviation] });
      if (refused) assert.equal(s.clilocs(alys).at(-1), refused, `${name}/${abbreviation}`);
    }
    assert.equal(guilds().guildOf(being(alys))?.name, 'Silver Serpent');
    assert.deepEqual(
      s.clilocs(alys).slice(-2),
      [1060398, 1063238],
      'the gold is taken and the guild founded',
    );
    assert.equal(being(alys).bankBox.gold, 5000);
    assert.equal(rank(alys), 4, 'the founder is the Guild Leader');
    // Another may not take its name or its abbreviation.
    const benet = s.person(2, 'Benet', 32, 30);
    being(benet).bankBox.add(GOLD, 25000);
    guildButton(benet);
    press(benet, { art: 0xf7 }, { text: ['Silver Serpent', 'BH'] });
    assert.equal(s.clilocs(benet).at(-1), 1063000, 'That guild name is not available.');
    guildButton(benet);
    press(benet, { art: 0xf7 }, { text: ['Black Hand', 'O*S'] });
    assert.equal(s.clilocs(benet).at(-1), 501153, 'That abbreviation is not available.');
    // Ignoring invitations is the way a character starts; the window turns it.
    guildButton(benet);
    press(benet, 1062943); // Ignore Guild Invites
    assert.equal(s.clilocs(benet).at(-1), 1070699, 'You are now accepting guild invitations.');
    assert.equal(being(benet).saved['acceptGuildInvites'], true);
    // A member's button opens My Guild.
    guildButton(alys);
    assert.ok(
      lastWindow(s, alys).clilocs.some((one) => one.cliloc === 1063085),
      'Show Guild Title',
    );
    assert.ok(lastWindow(s, alys).texts.some((one) => one.text === 'Silver Serpent'));
  });

  test("what would be read as markup in a guild's name is made harmless as it is typed, and one kept from before is shown as words", async () => {
    const { s, guilds, guildButton, founder } = await shard();
    const alys = founder(1, 'Alys', 'Big (u)Bear', 'BB');
    // A guild kept from before Samurai Empire has the name it had.
    const id = guilds().guildOf(s.scripts.being(alys))!.id;
    const kept = s.world.scriptData.get('guilds')?.get(`guild:${id}`) as Record<string, unknown>;
    assert.equal(kept['name'], 'Big (u)Bear');
    s.world.setScriptData('guilds', `guild:${id}`, { ...kept, name: 'Big <u>Bear' });
    guildButton(alys);
    const mine = lastWindow(s, alys).texts.map((one) => one.text);
    assert.ok(
      mine.some((text) => /Big/.test(text) && /Bear/.test(text) && !/\(u\)/.test(text)),
      'the name is there, as it was kept',
    );
    assert.ok(!mine.some((text) => /<u>/i.test(text)), "and no markup of the player's");
  });

  test('invitations: only to one who takes them; the invited join as ronin, green to the guild; ranks are promoted and demoted by those above them', async () => {
    const { s, being, guilds, law, guildButton, press, type, founder, rank } = await shard();
    const alys = founder(1, 'Alys', 'Silver Serpent', 'OSS');
    const benet = s.person(2, 'Benet', 31, 30);
    guildButton(alys);
    press(alys, 1062974); // Guild Roster
    press(alys, 1062992); // Invite Player
    assert.equal(s.clilocs(alys).at(-1), 1063048, 'Whom do you wish to invite into your guild?');
    s.pick(alys, benet);
    assert.equal(s.clilocs(alys).at(-1), 1063049, '~1_val~ is not accepting guild invitations.');
    being(benet).save('acceptGuildInvites', true);
    guildButton(alys);
    press(alys, 1062974);
    press(alys, 1062992);
    s.pick(alys, benet);
    assert.equal(s.clilocs(alys).at(-1), 1063053, 'You invite ~1_val~ to join your guild.');
    assert.ok(
      lastWindow(s, benet).clilocs.some((one) => one.cliloc === 1062946),
      'the invitation',
    );
    press(benet, { art: 0xf7 });
    assert.equal(s.clilocs(benet).at(-1), 1063056, 'You have joined ~1_val~.');
    assert.equal(
      s.clilocs(alys).at(-1),
      1063249,
      '~1_val~ has accepted your invitation to join ~2_val~.',
    );
    assert.equal(rank(benet), 0, 'a ronin');
    assert.equal(guilds().relation(being(alys), being(benet)), 'ally');
    assert.equal(law().notoriety(being(alys), being(benet)), 2, 'green');

    // A ronin may do nothing: not invite.
    guildButton(benet);
    press(benet, 1062974);
    press(benet, 1062992);
    assert.equal(s.clilocs(benet).at(-1), 503301, "You don't have permission to do that.");

    // The leader promotes Benet from the roster: Member, then Emissary.
    const openBenet = (): void => {
      guildButton(alys);
      press(alys, 1062974);
      press(alys, 'Benet');
      assert.ok(
        lastWindow(s, alys).clilocs.some((one) => one.cliloc === 1063018),
        'his page',
      );
    };
    openBenet();
    press(alys, 1062993); // Promote
    assert.equal(
      s.clilocs(alys).at(-1),
      1063156,
      'The guild information for ~1_val~ has been updated.',
    );
    openBenet();
    press(alys, 1062993);
    assert.equal(rank(benet), 2, 'an Emissary');
    // A title, which shows over his name.
    openBenet();
    press(alys, 1062995); // Set Guild Title
    assert.equal(s.clilocs(alys).at(-1), 1011128);
    type(alys, 'Captain');
    assert.equal(said(s, benet).at(-1), 1018026, 'Your guild title has changed :');
    assert.equal(guilds().memberOf(benet.serial)?.title, 'Captain');
    assert.deepEqual(s.scripts.engine.nameParts(being(benet)), {
      before: '',
      after: '[OSS]',
      above: 'Captain, Silver Serpent',
    });
    assert.equal(s.scripts.engine.nameParts(being(benet), being(alys)).above, '[Captain, OSS]');
    // Unticking Show Guild Title hides it, though the abbreviation stays.
    guildButton(benet);
    press(benet, 1063014, { switches: [] }); // My Guild, with the box unticked
    assert.deepEqual(s.scripts.engine.nameParts(being(benet)), {
      before: '',
      after: '[OSS]',
      above: '',
    });

    // An Emissary invites, and may kick a ronin, asked twice.
    const cara = s.person(3, 'Cara', 32, 30);
    being(cara).save('acceptGuildInvites', true);
    guildButton(benet);
    press(benet, 1062974);
    press(benet, 1062992);
    s.pick(benet, cara);
    press(cara, { art: 0xf7 });
    assert.equal(rank(cara), 0);
    guildButton(benet);
    press(benet, 1062974);
    press(benet, 'Cara');
    press(benet, 1062997); // Kick
    assert.equal(
      s.clilocs(benet).at(-1),
      1063152,
      'Are you sure you wish to kick this member from the guild?',
    );
    press(benet, 1062997);
    assert.equal(s.clilocs(benet).at(-1), 1063157, 'The member has been removed from your guild.');
    assert.equal(s.clilocs(cara).at(-1), 1018028, 'You have been dismissed from your guild.');
    assert.equal(guilds().guildOf(being(cara)), undefined);
    // An Emissary may not promote one to his own rank, nor demote the leader.
    guildButton(benet);
    press(benet, 1062974);
    press(benet, 'Alys');
    press(benet, 1062994); // Demote
    assert.equal(
      s.clilocs(benet).at(-1),
      1063146,
      "You don't have permission to demote this member.",
    );

    // The leader demotes him, then makes him Warlord and the leader, asked twice; she is a Member then.
    openBenet();
    press(alys, 1062994);
    assert.equal(rank(benet), 1);
    for (let i = 0; i < 2; i++) {
      openBenet();
      press(alys, 1062993);
    }
    assert.equal(rank(benet), 3, 'a Warlord');
    openBenet();
    press(alys, 1062993);
    assert.equal(
      s.clilocs(alys).at(-1),
      1063144,
      'Are you sure you wish to make this member the new guild leader?',
    );
    press(alys, 1062993);
    assert.equal(rank(benet), 4);
    assert.equal(rank(alys), 1);
    // She resigns, asked twice.
    guildButton(alys);
    press(alys, 3006115); // Resign
    assert.equal(
      s.clilocs(alys).at(-1),
      1063332,
      'Are you sure you wish to resign from your guild?',
    );
    press(alys, 3006115);
    assert.equal(s.clilocs(alys).at(-1), 1063411, 'You resign from your guild.');
    assert.equal(guilds().guildOf(being(alys)), undefined);
    assert.equal(guilds().guildOf(being(benet))?.name, 'Silver Serpent');
  });

  test('the leader is whom two thirds of the voters vote for, counted daily; a leader leaving with only ronin left ends the guild', async () => {
    const { s, guilds, press, guildButton, founder, recruit, rank } = await shard();
    const leader = founder(1, 'Lea', 'Silver Serpent', 'OSS');
    const members = [
      recruit(leader, 2, 'Mab'),
      recruit(leader, 3, 'Ned'),
      recruit(leader, 4, 'Ola'),
    ];
    const id = guilds().guildOf(s.scripts.being(leader))!.id;
    // Ronin may not vote: each is made a Member by staff.
    for (const one of members)
      assert.ok('done' in guilds().manage({ guild: id, member: one.serial, rank: 1 }));
    const voteFor = (voter: Mobile, name: string): void => {
      guildButton(voter);
      press(voter, 1062974);
      press(voter, name);
      press(voter, 1062996); // Cast Vote For This Member
    };
    voteFor(members[0]!, 'Lea');
    assert.equal(
      s.clilocs(members[0]!).at(-1),
      1063424,
      "You can't vote for the current guild leader.",
    );
    const dayLater = (): void => {
      const g = s.world.scriptData.get('guilds')?.get(`guild:${id}`) as Record<string, unknown>;
      s.world.setScriptData('guilds', `guild:${id}`, { ...g, lastFealty: 0 });
      s.clock.advance(61_000);
    };
    // Two of four is no majority: the leader stays.
    voteFor(members[0]!, 'Mab');
    voteFor(members[1]!, 'Mab');
    assert.equal(
      s.clilocs(members[1]!).at(-1),
      1063159,
      'You cast your vote for ~1_val~ for guild leader.',
    );
    dayLater();
    assert.equal(rank(leader), 4);
    // Three of four is.
    voteFor(members[2]!, 'Mab');
    dayLater();
    assert.equal(rank(members[0]!), 4, 'Mab leads');
    assert.equal(rank(leader), 1);
    assert.ok(said(s, leader).includes(1018015), 'Guild Message: Guildmaster changed to:');
    // Clearing a vote.
    voteFor(members[1]!, 'Mab');
    assert.equal(s.clilocs(members[1]!).at(-1), 1063424, 'she leads now');

    // A guild of a leader and a ronin ends when the leader goes.
    const solo = founder(9, 'Sol', 'Black Hand', 'BH', 40);
    const ronin = recruit(solo, 10, 'Ron');
    guildButton(solo);
    press(solo, 3006115);
    press(solo, 3006115);
    assert.equal(s.clilocs(ronin).at(-1), 502131, 'Guild message: Your guild has been disbanded!');
    assert.equal(guilds().guildOf(s.scripts.being(ronin)), undefined);
    assert.equal(guilds().list().guilds.length, 1);
  });

  test('alliances: proposed by a name, accepted, allied guilds green to each other with alliance chat; leaving it with two ends it', async () => {
    const { s, being, guilds, law, speak, heard, press, type, founder, recruit, diplomacy } =
      await shard();
    const alys = founder(1, 'Alys', 'Silver Serpent', 'OSS');
    const mate = recruit(alys, 3, 'Mate');
    const benet = founder(2, 'Benet', 'Black Hand', 'BH', 40);
    assert.equal(guilds().relation(being(alys), being(benet)), undefined);
    diplomacy(alys, 'Black Hand');
    assert.ok(
      lastWindow(s, alys).clilocs.some((one) => one.cliloc === 1062973),
      'You are at peace with this guild.',
    );
    press(alys, 1062990); // Request Alliance
    assert.equal(s.clilocs(alys).at(-1), 1063439, 'Enter a name for the new alliance:');
    type(alys, 'Grand Union');
    assert.equal(
      s.clilocs(alys).at(-1),
      1070750,
      'An invitation to join your alliance has been sent to ~1_val~.',
    );
    assert.equal(s.clilocs(benet).at(-1), 1070780, '~1_val~ has proposed an alliance.');
    // Awaiting an answer, it is no alliance yet.
    assert.equal(guilds().relation(being(alys), being(benet)), undefined);
    diplomacy(benet, 'Silver Serpent');
    assert.ok(
      lastWindow(s, benet).clilocs.some((one) => one.cliloc === 1062972),
      'This guild has requested an alliance.',
    );
    press(benet, 1062987); // Accept Request
    assert.ok(
      s.clilocs(benet).includes(1070760),
      'Your Guild has joined the ~1_ALLIANCENAME~ Alliance.',
    );
    assert.equal(guilds().relation(being(alys), being(benet)), 'ally');
    assert.equal(law().notoriety(being(benet), being(mate)), 2, 'green');
    assert.equal(
      guilds()
        .list()
        .guilds.find((g) => g.name === 'Black Hand')?.alliance?.name,
      'Grand Union',
    );

    // Guild chat reaches the guild, wherever it is; alliance chat the whole alliance; neither is heard by those nearby.
    s.world.relocate(mate, { x: 90, y: 90, z: 0 });
    const outsider = s.person(7, 'Pat', 31, 31);
    speak(alys, 13, 'to the guild');
    assert.deepEqual(heard(mate).at(-1), { type: 13, from: alys.serial, text: 'to the guild' });
    assert.equal(heard(benet).length, 0);
    speak(benet, 14, 'to the alliance');
    for (const one of [alys, mate, benet])
      assert.deepEqual(heard(one).at(-1), {
        type: 14,
        from: benet.serial,
        text: 'to the alliance',
      });
    assert.equal(heard(outsider).length, 0);
    assert.equal(s.packets(outsider, 0x1c).length + s.packets(outsider, 0xae).length, 0);
    speak(outsider, 13, 'hello?');
    assert.equal(s.clilocs(outsider).at(-1), 1063142, 'You are not in a guild!');

    // An allied guild may not be proposed war to, nor joined to another alliance.
    diplomacy(benet, 'Silver Serpent');
    assert.ok(
      lastWindow(s, benet).clilocs.some((one) => one.cliloc === 1062970),
      'You are allied with this guild.',
    );
    press(benet, 1062985); // Leave Alliance
    assert.ok(s.clilocs(alys).includes(1070762), 'Your Alliance has dissolved.');
    assert.equal(guilds().relation(being(alys), being(benet)), undefined);
    speak(alys, 14, 'anyone?');
    assert.equal(s.clilocs(alys).at(-1), 1071020, 'You are not in an alliance!');
  });

  test('wars: declared with hours and kills, accepted, orange to each other, won by the kills, or ended by time or surrender', async () => {
    const { s, being, guilds, law, press, founder, recruit, diplomacy } = await shard();
    const alys = founder(1, 'Alys', 'Silver Serpent', 'OSS');
    const ronin = recruit(alys, 3, 'Ron');
    const benet = founder(2, 'Benet', 'Black Hand', 'BH', 40);
    const dara = recruit(benet, 4, 'Dara');
    // A ronin may not make war.
    diplomacy(ronin, 'Black Hand');
    press(ronin, 1062989); // Declare War!
    assert.equal(s.clilocs(ronin).at(-1), 1063440, "You don't have permission to negotiate wars.");
    // The leader declares it: two kills win it, no time limit.
    diplomacy(alys, 'Black Hand');
    press(alys, 1062989);
    assert.ok(
      lastWindow(s, alys).clilocs.some((one) => one.cliloc === 1062979),
      'Declaration of War',
    );
    press(alys, 1062989, { text: ['0', '2'] });
    assert.equal(s.clilocs(alys).at(-1), 1070751, 'War proposal has been sent to ~1_val~.');
    assert.equal(s.clilocs(benet).at(-1), 1070781, '~1_val~ has proposed a war.');
    assert.equal(guilds().relation(being(alys), being(benet)), undefined, 'not until accepted');
    diplomacy(benet, 'Silver Serpent');
    assert.ok(
      lastWindow(s, benet).clilocs.some((one) => one.cliloc === 1062969),
      'This guild has challenged you to war!',
    );
    press(benet, 1062981); // Accept Challenge
    assert.equal(
      s.clilocs(benet).at(-1),
      1070769,
      'Guild Message: Your guild is now at war with ~1_GUILDNAME~',
    );
    assert.equal(s.clilocs(alys).at(-1), 1070769);
    assert.equal(guilds().relation(being(ronin), being(dara)), 'enemy');
    assert.equal(law().notoriety(being(alys), being(dara)), 5, 'orange');
    // Two kills of theirs by her guild win it.
    s.combat.kill(benet, alys);
    assert.equal(
      guilds()
        .list()
        .guilds.find((g) => g.name === 'Silver Serpent')?.wars[0]?.kills,
      1,
    );
    s.combat.kill(dara, ronin);
    assert.equal(s.clilocs(alys).at(-1), 1070739, 'You have won the war against ~1_val~!');
    assert.equal(s.clilocs(dara).at(-1), 1070740, 'You have lost the war with ~1_val~.');
    assert.equal(guilds().relation(being(alys), being(benet)), undefined);

    // A war of an hour, the kills even when the hour is up, is a draw.
    diplomacy(alys, 'Black Hand');
    press(alys, 1062989);
    press(alys, 1062989, { text: ['1', '0'] });
    diplomacy(benet, 'Silver Serpent');
    press(benet, 1062981);
    assert.equal(guilds().relation(being(alys), being(benet)), 'enemy');
    for (const name of ['Silver Serpent', 'Black Hand']) {
      const g = guilds()
        .list()
        .guilds.find((one) => one.name === name)!;
      const kept = s.world.scriptData.get('guilds')?.get(`guild:${g.id}`) as {
        wars: { began: number }[];
      };
      s.world.setScriptData('guilds', `guild:${g.id}`, {
        ...kept,
        wars: kept.wars.map((w) => ({ ...w, began: Date.now() - 2 * 3600_000 })),
      });
    }
    s.clock.advance(61_000);
    assert.equal(
      s.clilocs(alys).at(-1),
      1070741,
      'Your war with ~1_val~ has been declared a draw!',
    );
    assert.equal(s.clilocs(benet).at(-1), 1070741);

    // Surrender.
    diplomacy(alys, 'Black Hand');
    press(alys, 1062989);
    press(alys, 1062989, { text: ['0', '0'] });
    diplomacy(benet, 'Silver Serpent');
    press(benet, 1062981);
    diplomacy(benet, 'Silver Serpent');
    assert.ok(
      lastWindow(s, benet).clilocs.some((one) => one.cliloc === 1062965),
      'You are at war with this guild!',
    );
    press(benet, 1062980); // Surrender
    assert.equal(s.clilocs(benet).at(-1), 1070740);
    assert.equal(s.clilocs(alys).at(-1), 1070739);
    assert.equal(guilds().relation(being(alys), being(benet)), undefined);
  });

  test('staff: every guild listed, a rank or title set, a member taken out, a guild disbanded', async () => {
    const { s, guilds, founder, recruit, rank } = await shard();
    const alys = founder(1, 'Alys', 'Silver Serpent', 'OSS');
    const benet = recruit(alys, 2, 'Benet');
    const listed = guilds().list();
    assert.equal(listed.system, 'new');
    const id = listed.guilds[0]!.id;
    assert.deepEqual(
      listed.guilds[0]!.members.map((m) => [m.serial, m.rank]),
      [
        [1, 4],
        [2, 0],
      ],
    );
    assert.ok('done' in guilds().manage({ guild: id, member: benet.serial, rank: 3 }));
    assert.equal(rank(benet), 3);
    assert.ok('done' in guilds().manage({ guild: id, member: benet.serial, title: 'Herald' }));
    assert.equal(guilds().memberOf(benet.serial)?.title, 'Herald');
    assert.ok(
      'problem' in guilds().manage({ guild: id, member: alys.serial, rank: 1 }),
      'the leader first hands over',
    );
    assert.ok('problem' in guilds().manage({ guild: id, abbreviation: 'TOOLONG' }));
    assert.ok('done' in guilds().manage({ guild: id, name: 'Golden Serpent' }));
    assert.equal(guilds().memberOf(alys.serial)?.name, 'Golden Serpent');
    assert.ok('done' in guilds().manage({ guild: id, member: benet.serial, remove: true }));
    assert.equal(guilds().memberOf(benet.serial), undefined);
    assert.ok('done' in guilds().manage({ guild: id, disband: true }));
    assert.equal(s.clilocs(alys).at(-1), 502131);
    assert.equal(guilds().list().guilds.length, 0);
  });

  test('before Samurai Empire the guild button does nothing and guild speech is heard as before', async () => {
    const { s, guildButton, speak } = await shard('aos');
    const alys = s.person(1, 'Alys', 30, 30);
    const near = s.person(2, 'Near', 31, 30);
    guildButton(alys);
    assert.equal(s.packets(alys, 0xb0).length, 0);
    speak(alys, 13, 'hello');
    assert.ok(s.packets(near, 0xae).length > 0, 'heard by those near, as any speech');
  });

  test("a player bulletin board's Set Access offers Guild Members to an owner of rank, and lets only the owner's guild in", async () => {
    const { s, being, founder, recruit } = await shard('se', true);
    const houses = s.world.services.get('houses') as unknown as {
      build(by: Being, multi: number, name: string): { ok: boolean } | undefined;
    };
    const owner = founder(1, 'Owner', 'Silver Serpent', 'OSS', 40);
    s.world.relocate(owner, { x: 40, y: 46, z: 0 });
    assert.equal(houses.build(being(owner), 0x64, 'a test house')?.ok, true);
    const house = [...s.world.houses.values()][0]!;
    s.world.relocate(owner, { x: house.x, y: house.y, z: 0 });
    // A public house, so that anyone may come in and only the board's level decides.
    const kept = s.world.scriptData.get('houses')?.get(`house:${house.serial}`) as object;
    s.world.setScriptData('houses', `house:${house.serial}`, { ...kept, public: true });
    const board = s.scripts.createItem('player bulletin board south', {
      kind: 'world',
      map: 0,
      x: house.x + 1,
      y: house.y,
      z: 0,
    })!;
    s.say(owner, 'I wish to lock this down');
    s.pick(owner, board);
    const mate = recruit(owner, 2, 'Mate');
    const stranger = s.person(3, 'Stranger', house.x, house.y + 1);
    s.world.relocate(mate, { x: house.x, y: house.y + 1, z: 0 });
    const trade = s.world.services.get('trade') as unknown as {
      chooseMenu(viewer: Being, serial: number, index: number): void;
    };
    trade.chooseMenu(being(owner), board.serial, 0);
    const packet = s.packets(owner, 0xb0).at(-1)!;
    const layout = packet.subarray(21, 21 + packet.readUInt16BE(19)).toString('latin1');
    assert.ok(layout.includes('1063455'), 'Guild Members');
    const guildButton = /\{ button 10 130 \d+ \d+ 1 0 (\d+) \}/.exec(layout)!;
    assert.ok(/\{ button 10 150 /.test(layout), 'Anyone, twenty lower');
    s.answer(owner, packet.readUInt32BE(3), packet.readUInt32BE(7), Number(guildButton[1]));
    assert.equal(s.clilocs(owner).at(-1), 1061280, 'New access level set.');
    const opened = (who: Mobile): boolean => {
      const before = s.packets(who, 0xb0).length;
      s.scripts.use(who, s.world.items.get(board.serial)!);
      return s.packets(who, 0xb0).length > before;
    };
    assert.equal(opened(stranger), false);
    assert.equal(s.clilocs(stranger).at(-1), 1061637, 'You are not allowed to access this.');
    assert.equal(
      opened(mate),
      true,
      `a guildmate opens it: ${s.clilocs(mate).slice(-3).join(' ')}`,
    );

    // A bulk order book locked down at Guild Members: the same rule.
    const book = s.scripts.createItem('bulk order book', {
      kind: 'world',
      map: 0,
      x: house.x + 1,
      y: house.y + 1,
      z: 0,
    })!;
    s.say(owner, 'I wish to lock this down');
    s.pick(owner, book);
    s.scripts.thing(s.world.items.get(book.serial)!).set('level', 'guild');
    const read = (who: Mobile): number | undefined => {
      s.scripts.use(who, s.world.items.get(book.serial)!);
      return s.clilocs(who).at(-1);
    };
    assert.equal(read(stranger), 1061637, 'a stranger is not allowed to access it');
    assert.equal(read(mate), 1062381, 'a guildmate may: The book is empty.');

    // One who has lately attacked another player, not of their guild nor at war with it, is kept out of both.
    s.combat.damage(stranger, 1, mate);
    assert.equal(opened(mate), false, 'not the board, fresh from a fight');
    assert.equal(read(mate), 1061637, 'nor the book');
    // Out of the fight on both sides, so that nobody strikes again meanwhile.
    s.combat.stop(mate);
    s.combat.stop(stranger);
    s.clock.advance(31_000);
    assert.equal(opened(mate), true, 'thirty seconds on, the board again');
    assert.equal(read(mate), 1062381, 'and the book');
  });
});

describe("Endless Journey's free accounts and guilds", () => {
  test('an Endless Journey account founds no guild (Publish 99), but joins one', async () => {
    const { s, being, guilds, guildButton, press, founder, recruit, endless } = await shard('ej');
    const pat = s.person(1, 'Pat', 30, 30);
    endless.add('pat');
    being(pat).bankBox.add(GOLD, 30000);
    guildButton(pat);
    press(pat, { art: 0xf7 }, { text: ['Free Folk', 'FREE'] });
    assert.equal(
      s.clilocs(pat).at(-1),
      1158189,
      'Endless Journey accounts cannot use this feature.',
    );
    assert.equal(guilds().guildOf(being(pat)), undefined);
    assert.equal(being(pat).bankBox.gold, 30000, 'and nothing is taken');
    // A full account founds one, and the Endless Journey account joins it.
    const lead = founder(2, 'Lead', 'Silver Serpent', 'OSS', 32);
    endless.add('joiner');
    const joined = recruit(lead, 3, 'Joiner');
    assert.equal(guilds().guildOf(being(joined))?.name, 'Silver Serpent');
  });
});

describe('Samurai Empire: guilds from before it', () => {
  async function hall() {
    const t = await shard('pre-aos', true);
    const settle = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));
    /** A house owner who founds an old guild with a deed and its stone. */
    const owner = async (
      serial: number,
      name: string,
      x: number,
      guildName: string,
    ): Promise<Mobile> => {
      const who = t.s.person(serial, name, x, 46);
      const deed = t.being(who).give('stone-and-plaster house deed', 1)!;
      t.s.scripts.use(who, t.s.world.items.get(deed.serial)!);
      t.s.pick(who, { x, y: 44 });
      t.s.world.relocate(who, { x, y: 40, z: 0 });
      const guildDeed = t.being(who).give('guild deed', 1)!;
      t.s.scripts.use(who, t.s.world.items.get(guildDeed.serial)!);
      await settle();
      const [serialOf, open] = [...who.gumps.entries()].at(-1)!;
      answerGump(who, serialOf, open.typeId, {
        button: 1,
        switches: [],
        text: new Map([[1, guildName]]),
      });
      await settle();
      return who;
    };
    return { ...t, settle, owner };
  }

  test('a world moving to Samurai Empire keeps its guilds: the guildmaster leads, the others are members, titles stay; the stone is a decoration, chopped for a deed', async () => {
    const { s, being, owner, settle } = await hall();
    const leader = await owner(1, 'Leader', 40, 'Stormhold');
    const stone = [...s.world.items.all()].find(
      (item) => s.scripts.thing(item).kind === 'guildstone',
    )!;
    assert.equal(stone.itemId, 0x0ed4);
    // A recruit joins at the stone, as before Samurai Empire.
    const recruitee = s.person(2, 'Recruit', 41, 40);
    s.scripts.use(leader, stone);
    const [serial, open] = [...leader.gumps.entries()].at(-1)!;
    s.answer(leader, serial, open.typeId, 4); // Recruit someone into the guild.
    s.pick(leader, recruitee);
    await settle();
    s.scripts.use(recruitee, stone);
    const oldGuilds = s.world.services.get('guilds') as unknown as {
      guildOf(who: Being): { id: string } | undefined;
    };
    const id = oldGuilds.guildOf(being(recruitee))!.id;

    s.world.setEra('se', { by: 'a test', backup: null });
    await s.scripts.load(null);
    assert.deepEqual(s.scripts.errors, []);
    s.clock.advance(100);
    const guilds = s.world.services.get('guilds') as unknown as Guilds;
    assert.deepEqual(guilds.memberOf(leader.serial), {
      id,
      name: 'Stormhold',
      rank: 4,
      title: 'Guildmaster',
    });
    assert.equal(guilds.memberOf(recruitee.serial)?.rank, 1, 'a Member');
    assert.equal(guilds.relation(being(leader), being(recruitee)), 'ally');
    assert.equal(being(leader).saved['guildTitle'], undefined, 'the title moved to the guild');
    // The stone stands as a decoration: using it opens nothing.
    assert.equal(stone.itemId, 0x0ed6);
    const before = leader.gumps.size;
    s.scripts.use(leader, stone);
    assert.equal(leader.gumps.size, before);
    // Its house's owner chops it for a deed, and places it again.
    const addons = s.world.services.get('addons') as unknown as {
      chop(by: Being, piece: unknown): boolean;
    };
    assert.equal(addons.chop(being(recruitee), s.scripts.thing(stone)), true);
    assert.ok(s.world.items.get(stone.serial), 'not the recruit: it is not his house');
    assert.equal(addons.chop(being(leader), s.scripts.thing(stone)), true);
    assert.equal(s.clilocs(leader).at(-1), 500461, 'You destroy the item.');
    assert.equal(s.world.items.get(stone.serial), undefined);
    const pack = s.world.items.equippedOn(leader.serial, 21)!;
    const deed = [...s.world.items.all()].find(
      (item) =>
        s.world.items.isWithin(item, pack) && s.scripts.thing(item).kind === 'guildstone deed',
    ) as ItemRecord;
    assert.equal(s.scripts.thing(deed).data['guildName'], 'Stormhold');
    s.scripts.use(leader, deed);
    assert.equal(
      s.clilocs(leader).at(-1),
      1062838,
      'Where would you like to place this decoration?',
    );
    s.pick(leader, { x: 41, y: 41 });
    const again = [...s.world.items.all()].find(
      (item) => s.scripts.thing(item).kind === 'guildstone',
    )!;
    assert.equal(again.itemId, 0x0ed6);
    assert.equal(s.scripts.thing(again).givenName, 'Stormhold');
    // The guild goes on, without a stone.
    assert.equal(guilds.list().guilds[0]?.name, 'Stormhold');
  });

  test('a house owner ranked above ronin may secure a container to the guild, from Samurai Empire on', async () => {
    const { s, owner, settle, recruit } = await hall();
    const leader = await owner(1, 'Leader', 40, 'Stormhold');
    s.world.setEra('se', { by: 'a test', backup: null });
    await s.scripts.load(null);
    s.clock.advance(100);
    const stranger = s.person(3, 'Stranger', 41, 41);
    const guilds = s.world.services.get('guilds') as unknown as Guilds;
    const id = guilds.memberOf(leader.serial)!.id;
    const mate = recruit(leader, 2, 'Mate');
    assert.equal(guilds.memberOf(mate.serial)?.id, id);
    // A chest on the floor, secured.
    s.world.traits = ((traits) => (graphic: number) =>
      graphic === 0x0e42 ? { layer: 0, container: true, stackable: false } : traits(graphic))(
      s.world.traits.bind(s.world),
    );
    const chest = s.world.items.create(0x0e42, { kind: 'world', map: 0, x: 40, y: 41, z: 0 });
    s.say(leader, 'I wish to secure this');
    s.pick(leader, chest);
    await settle();
    const [serial, open] = [...leader.gumps.entries()].at(-1)!;
    // Set Access in the house look: Guild Members in the client's words (1063455).
    const sent = s
      .packets(leader, 0xb0)
      .filter((p) => p.readUInt32BE(7) === open.typeId)
      .at(-1)!;
    const layout = sent.toString('latin1', 21, 21 + sent.readUInt16BE(19));
    assert.ok(layout.includes(' 1063455 '), 'offered to the owner of rank');
    // Owner Only, Co-Owners, Friends, Guild Members, Anyone.
    s.answer(leader, serial, open.typeId, 4);
    assert.equal(s.scripts.thing(chest).data['secure'], 'guild');
    // Opening it, as the client's double-click asks the systems first.
    assert.notEqual(s.world.forbidden?.('use', stranger, chest), undefined, 'a stranger may not');
    assert.equal(s.clilocs(stranger).at(-1), 501647, 'That is secure.');
    assert.equal(s.world.forbidden?.('use', mate, chest), undefined, 'a guildmate may open it');
  });

  test('a member away from the game as the world moves to Samurai Empire has their title carried into the guild then, not when they come back', async () => {
    const { s, being, owner, settle } = await hall();
    const leader = await owner(1, 'Leader', 40, 'Stormhold');
    const stone = [...s.world.items.all()].find(
      (item) => s.scripts.thing(item).kind === 'guildstone',
    )!;
    const recruit = s.person(2, 'Recruit', 41, 40);
    s.scripts.use(leader, stone);
    const [serial, open] = [...leader.gumps.entries()].at(-1)!;
    s.answer(leader, serial, open.typeId, 4); // Recruit someone into the guild.
    s.pick(leader, recruit);
    await settle();
    s.scripts.use(recruit, stone);
    being(recruit).save('guildTitle', 'Squire');
    being(recruit).save('guildFealty', 1);
    // The recruit leaves the game.
    s.world.events.emit('player.leave', { serial: 2, name: 'Recruit' });
    s.world.remove(recruit);
    const record = s.world.characters.get(2)!;
    assert.equal(record.props?.['guildTitle'], 'Squire');

    s.world.setEra('se', { by: 'a test', backup: null });
    await s.scripts.load(null);
    assert.deepEqual(s.scripts.errors, []);
    const guilds = s.world.services.get('guilds') as unknown as Guilds;
    assert.equal(guilds.memberOf(2)?.title, 'Squire', 'the guild has it at once');
    assert.equal(
      record.props?.['guildTitle'],
      undefined,
      'taken off the character, away as they are',
    );
    assert.equal(record.props?.['guildFealty'], undefined);
  });
});

/** The client's own words someone has been told with words of the game's after them (0xCC), by number. */
function said(s: ReturnType<typeof scene>, who: Mobile): number[] {
  return s.packets(who, 0xcc).map((p) => p.readUInt32BE(14));
}
