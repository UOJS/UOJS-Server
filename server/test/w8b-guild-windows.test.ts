import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, test } from 'node:test';
import { PacketReader } from '@uojs/protocol';
import type { Connection } from '../src/network/connection.ts';
import { magicHandlers } from '../src/network/handlers/magic.ts';
import type { Being } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import { answerGump } from '../src/world/interaction.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { BATTLE } from '../scripts/game/features/vice-vs-virtue/_data.ts';
import vvvSteeds from '../scripts/game/creatures/mounts/vvv-steeds.ts';
import { scene } from './support/scene.ts';
import { recordWindows } from './support/window-goldens.ts';

/**
 * The guild windows from Samurai Empire on (game/social/guilds-se.ts) and
 * Vice vs Virtue's (game/features/vice-vs-virtue/index.ts) that no other
 * test's golden holds: the Diplomacy page's advanced search, a roster over
 * pages, sorted and filtered, resigning asked twice, and the warning to one
 * who is not a member in a battle's city. Held to the golden recorded before
 * the windows were moved onto the library.
 */

recordWindows('w8b-guild-windows');

// Held to a golden: what is rolled is rolled alike, and the wall clock stands still, on every run.
const realRandom = Math.random;
const realNow = Date.now;
let now = Date.UTC(2026, 10, 1);
beforeEach(() => {
  let seed = 1;
  Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  now = Date.UTC(2026, 10, 1);
  Date.now = () => now;
});
afterEach(() => {
  Math.random = realRandom;
  Date.now = realNow;
});

const KIND = 0x5000 + 0x6701;
const GOLD = 0x0eed;

async function world(era: EraKey) {
  const s = scene();
  Object.assign(s.world.map(0), { width: 7168, height: 4096 });
  s.world.setEra(era, { by: 'a test', backup: null });
  for (const kind of vvvSteeds) s.scripts.builtin(kind);
  (s.world.content.regions as unknown[]).push({
    name: 'Britain',
    map: 0,
    kind: 'town',
    guarded: true,
    rects: [
      [1416, 1498, 324, 279],
      [1385, 1538, 31, 239],
    ],
  });
  await s.scripts.load(null);
  const being = (m: Mobile): Being => s.scripts.being(m);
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
  /** The last guild window's layout. */
  const last = (who: Mobile) => {
    const packet = s
      .packets(who, 0xb0)
      .filter((p) => p.readUInt32BE(7) === KIND)
      .at(-1);
    assert.ok(packet, `${who.name} was shown no guild window`);
    const length = packet.readUInt16BE(19);
    return {
      serial: packet.readUInt32BE(3),
      layout: packet.subarray(21, 21 + length).toString('latin1'),
    };
  };
  /** Presses a button of the last guild window: by the client's words beside it, or by its art and place. */
  const press = (
    who: Mobile,
    by: number | { art: number; x?: number },
    options: { text?: readonly string[]; switches?: readonly number[] } = {},
  ): void => {
    const w = last(who);
    const buttons = [...w.layout.matchAll(/\{ button (\d+) (\d+) (\d+) (\d+) 1 0 (\d+) \}/g)].map(
      (m) => ({ x: Number(m[1]), y: Number(m[2]), art: Number(m[3]), id: Number(m[5]) }),
    );
    let button: { id: number } | undefined;
    if (typeof by === 'object')
      button = buttons.find((one) => one.art === by.art && (by.x === undefined || one.x === by.x));
    else {
      const label = [...w.layout.matchAll(/\{ xmfhtmlgump(?:color)? (\d+) (\d+) \d+ \d+ (\d+)/g)]
        .map((m) => ({ x: Number(m[1]), y: Number(m[2]), cliloc: Number(m[3]) }))
        .find((one) => one.cliloc === by);
      assert.ok(label, `no ${by} in ${who.name}'s window`);
      button = buttons
        .filter((one) => Math.abs(one.y - label.y) <= 8 && one.x < label.x)
        .sort((a, b) => b.x - a.x)[0];
    }
    assert.ok(button, `no button for ${JSON.stringify(by)}`);
    answerGump(who, w.serial, KIND, {
      button: button.id,
      switches: [...(options.switches ?? [])],
      text: new Map((options.text ?? []).map((value, i) => [i + 1, value])),
    });
  };
  const founder = (serial: number, name: string, guild: string, abbr: string): Mobile => {
    const who = s.person(serial, name, 1450, 1690);
    being(who).bankBox.add(GOLD, 25000);
    guildButton(who);
    press(who, { art: 0xf7 }, { text: [guild, abbr] });
    return who;
  };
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
  return { s, being, guildButton, press, founder, recruit };
}

describe('the guild window from Samurai Empire on', () => {
  test("the roster over pages, sorted and filtered; Diplomacy's advanced search", async () => {
    const w = await world('se');
    const alys = w.founder(1, 'Alys', 'The Silver Serpent', 'OSS');
    w.founder(20, 'Oren', 'The Black Hand', 'BH');
    const names = ['Benet', 'Cora', 'Dunn', 'Edda', 'Finn', 'Gale', 'Hob', 'Ines', 'Jory'];
    names.forEach((name, i) => w.recruit(alys, 2 + i, name));
    w.guildButton(alys);
    w.press(alys, 1062974); // Guild Roster
    w.press(alys, { art: 0x15e1 }); // the next page
    w.press(alys, { art: 0x15e3 }); // the page before
    w.press(alys, { art: 0x2716, x: 59 + 130 }); // sorted by name
    w.press(alys, { art: 0x983 }); // the other way
    w.press(alys, { art: 0x867 }, { text: ['e'] }); // filtered
    w.press(alys, 1062978); // Diplomacy
    w.press(alys, 1063083); // Advanced Search
    w.press(alys, 1006044, { switches: [2] }); // OK, awaiting action
    w.press(alys, 1063014); // My Guild
    w.press(alys, 3006115); // Resign
  });
});

describe('Vice vs Virtue', () => {
  test('one who is not a member, in a battle’s city, is warned', async () => {
    const w = await world('hs');
    const vvv = w.s.world.services.get('vvv') as unknown as {
      begin(city?: string): { city: string } | undefined;
      join(who: Being): string | undefined;
    };
    const ann = w.founder(1, 'Ann', "Ann's Guild", 'ANN');
    assert.equal(vvv.join(w.being(ann)), undefined);
    assert.ok(vvv.begin('britain'));
    const passer = w.s.person(5, 'Passer', 1452, 1692);
    for (let i = 0; i < 3; i++) {
      now += 1000;
      w.s.clock.advance(1000);
    }
    assert.ok(
      [...passer.gumps.values()].some((g) => g.typeId === 0x5000 + 0x7a70),
      'the warning',
    );
    assert.ok(BATTLE.warnSeconds > 0);
  });
});
