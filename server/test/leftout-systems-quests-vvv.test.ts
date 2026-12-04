import assert from 'node:assert/strict';
import { afterEach, describe, test } from 'node:test';
import { PacketReader } from '@uojs/protocol';
import type { Connection } from '../src/network/connection.ts';
import { magicHandlers } from '../src/network/handlers/magic.ts';
import type { Being } from '../src/scripting/index.ts';
import { answerGump } from '../src/world/interaction.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { BATTLE } from '../scripts/game/features/vice-vs-virtue/_data.ts';
import vvvSteeds from '../scripts/game/creatures/mounts/vvv-steeds.ts';
import { scene } from './support/scene.ts';

/**
 * Vice vs Virtue's points and silver by Publishes 87 and 89: a kill is 100
 * points and a second held 20; the silver of kills, altars and sigils is
 * given five times over to its taker's guild and twice over to the rest of
 * the side.
 */

const GUILD_KIND = 0x5000 + 0x6701;
const GOLD = 0x0eed;
const MINUTE = 60_000;

const realNow = Date.now;
let clock = realNow();
const setNow = (at: number): void => {
  clock = at;
  Date.now = () => clock;
};
afterEach(() => {
  Date.now = realNow;
});

interface VvV {
  join(who: Being): string | undefined;
  silverOf(serial: number): number | undefined;
  begin(city?: string): { city: string } | undefined;
  end(): boolean;
  status(): {
    battle: { city: string; sides: { name: string; score: number; silver: number }[] } | null;
  };
}
interface Saved {
  teams: {
    name: string;
    silver: number;
    earned?: number;
    earnedBy?: Record<string, number>;
    players: Record<string, Record<string, unknown>>;
  }[];
}

async function world() {
  const s = scene();
  Object.assign(s.world.map(0), { width: 7168, height: 4096 });
  s.world.setEra('hs', { by: 'a test', backup: null });
  for (const kind of vvvSteeds) s.scripts.builtin(kind);
  (s.world.content.regions as unknown[]).push({
    name: 'Britain',
    map: 0,
    kind: 'town',
    guarded: true,
    rects: [[1416, 1498, 324, 279]],
  });
  await s.scripts.load(null);
  const being = (m: Mobile): Being => s.scripts.being(m);
  const vvv = s.world.services.get('vvv') as unknown as VvV;
  const guilds = s.world.services.get('guilds') as unknown as {
    guildOf(who: Being): { id: string } | undefined;
  };
  const founder = (serial: number, name: string, x: number, y: number): Mobile => {
    const who = s.person(serial, name, x, y);
    being(who).bankBox.add(GOLD, 25000);
    const handle = magicHandlers.find(([id]) => id === 0xd7)?.[1].handle;
    assert.ok(handle);
    const body = Buffer.alloc(7);
    body.writeUInt32BE(who.serial, 0);
    body.writeUInt16BE(0x28, 4);
    body.writeUInt8(0x0a, 6);
    void handle(
      { mobile: who, ctx: { world: s.world, scripts: s.scripts } } as unknown as Connection,
      new PacketReader(body),
    );
    const packet = s
      .packets(who, 0xb0)
      .filter((p) => p.readUInt32BE(7) === GUILD_KIND)
      .at(-1)!;
    const layout = packet.subarray(21, 21 + packet.readUInt16BE(19)).toString('latin1');
    const button = /\{ button \d+ \d+ 247 \d+ 1 0 (\d+) \}/.exec(layout);
    assert.ok(button, 'the found-a-guild button');
    answerGump(who, packet.readUInt32BE(3), GUILD_KIND, {
      button: Number(button[1]),
      switches: [],
      text: new Map([
        [1, `${name}'s Guild`],
        [2, name.slice(0, 3).toUpperCase()],
      ]),
    });
    assert.equal(vvv.join(being(who)), undefined);
    return who;
  };
  return { s, being, vvv, guilds, founder };
}

describe('Vice vs Virtue: points and silver (Publishes 87 and 89)', () => {
  test("a kill is 100 points; its silver five times over to the killer's guild and twice over to an ally on the side", async () => {
    assert.equal(BATTLE.kill, 100);
    assert.equal(BATTLE.occupy, 20);
    assert.deepEqual([BATTLE.guildFactor, BATTLE.allyFactor], [5, 2]);
    const { s, being, vvv, guilds, founder } = await world();
    setNow(realNow());
    const ann = founder(1, 'Ann', 1450, 1690);
    const bob = founder(2, 'Bob', 1451, 1690);
    // Cara, of a guild of her own, far off: she is put on Ann's side, as an allied guild's member would be.
    const cara = founder(3, 'Cara', 100, 100);
    vvv.end();
    setNow(Date.now() + BATTLE.cooldownMinutes * MINUTE + 1000);
    assert.ok(vvv.begin('britain'));
    const store = (): Saved => s.world.scriptData.get('vvv')?.get('battle') as Saved;
    const side = () => vvv.status().battle!.sides.find((one) => one.name === 'ANN')!;
    const before = vvv.status().battle!.sides.find((one) => one.name === 'ANN')?.score ?? 0;
    being(bob).damage(10, being(ann));
    being(bob).slay(being(ann));
    assert.equal(side().score - before, BATTLE.kill, 'a kill is 100');
    // A kill's silver, with 50 for the side against it.
    const killSilver = BATTLE.silver.kill + BATTLE.perOpponent;
    const annTeam = store().teams.find((one) => one.name === 'ANN')!;
    assert.equal(annTeam.earned, killSilver);
    const annGuild = guilds.guildOf(being(ann))!.id;
    assert.deepEqual(annTeam.earnedBy, { [annGuild]: killSilver });
    const caraGuild = guilds.guildOf(being(cara))!.id;
    const saved = store();
    const mine = saved.teams.find((one) => one.name === 'ANN')!;
    mine.players[String(cara.serial)] = {
      ...mine.players[String(ann.serial)]!,
      name: 'Cara',
      guild: caraGuild,
      kills: 0,
    };
    s.world.setScriptData('vvv', 'battle', saved);
    const [annWas, caraWas] = [vvv.silverOf(ann.serial)!, vvv.silverOf(cara.serial)!];
    assert.equal(side().silver, killSilver, "the side's silver so far is the kill's");
    assert.ok(vvv.end());
    // The win's silver, added at the end, alike to both; the kill's five times to Ann's guild, twice to Cara's.
    const annGot = vvv.silverOf(ann.serial)! - annWas;
    const caraGot = vvv.silverOf(cara.serial)! - caraWas;
    const win = annGot - killSilver * 5;
    assert.ok(win >= BATTLE.silver.win, `the win's silver: ${win}`);
    assert.equal(caraGot, win + killSilver * 2, 'Cara');
  });
});
