import assert from 'node:assert/strict';
import { join } from 'node:path';
import { afterEach, describe, test } from 'node:test';
import { PacketReader } from '@uojs/protocol';
import type { Connection } from '../src/network/connection.ts';
import { magicHandlers } from '../src/network/handlers/magic.ts';
import { createLogger } from '../src/log.ts';
import type { Being } from '../src/scripting/index.ts';
import { loadContent } from '../src/world/content.ts';
import { answerGump } from '../src/world/interaction.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { BATTLE } from '../scripts/game/features/vice-vs-virtue/_data.ts';
import type { TreasuresOfKhaldun } from '../scripts/game/features/treasures-of-khaldun/index.ts';
import vvvSteeds from '../scripts/game/creatures/mounts/vvv-steeds.ts';
import { scene, withLuck } from './support/scene.ts';

/**
 * Detecting Hidden in passing (High Seas on, `skills/passive-detection.ts`)
 * asks the features for their hidden things: Khaldun's hidden chests and the
 * Vice vs Virtue sigil are sensed ("Your keen senses detect something hidden
 * in the area...") and stay hidden; an enemy's Vice vs Virtue trap within six
 * is noticed with "[trapped]" over it for the walker alone.
 */

const DETECTING = SKILL_NAMES.indexOf('Detecting Hidden');
const KEEN = 1153493;
const TRAPPED = 500813;

const realNow = Date.now;
let clock = realNow();
const setNow = (at: number): void => {
  clock = at;
  Date.now = () => clock;
};
afterEach(() => void (Date.now = realNow));

describe("Detecting Hidden in passing: Khaldun's hidden chests", () => {
  const FELUCCA = 0;
  const TRAMMEL = 1;
  const real = loadContent(join(import.meta.dirname, '..', 'content'), createLogger('silent'));

  async function world() {
    const s = scene();
    for (const map of [
      { id: FELUCCA, name: 'Felucca', width: 7168, height: 4096 },
      { id: TRAMMEL, name: 'Trammel', width: 7168, height: 4096 },
    ])
      s.world.maps.set(map.id, { ...map, fileIndex: map.id, tiles: undefined });
    s.world.content = { ...s.world.content, regions: real.regions };
    s.world.setEra('ej', { by: 'a test', backup: null });
    await s.scripts.load(null);
    s.scripts.setSetting('system:treasures-of-khaldun', 'running', 'on');
    s.clock.advance(2000);
    const tk = s.world.services.get('treasures-of-khaldun') as unknown as TreasuresOfKhaldun;
    const chest = tk.status().chests.find((one) => one.map === FELUCCA)!;
    assert.ok(chest, 'a chest is hidden');
    let serial = 0x7200;
    const walker = (skill: number, dx: number): Mobile => {
      const m = s.person(++serial, `W${serial}`, 10, 10, { [DETECTING]: skill });
      s.world.relocate(m, { map: FELUCCA, x: chest.x + dx, y: chest.y, z: 0 });
      return m;
    };
    const hidden = (): boolean =>
      tk.status().chests.find((one) => one.serial === chest.serial)!.hidden;
    return { s, tk, chest, walker, hidden };
  }

  test('one of 80 or more within four tiles senses a chest and it stays hidden', async () => {
    const w = await world();
    const near = w.walker(80, 4);
    withLuck(0, () => w.s.scripts.stepped(near));
    assert.ok(w.s.clilocs(near).includes(KEEN), 'Your keen senses detect something hidden...');
    assert.equal(w.hidden(), true, 'sensed, not found');
    // Out of three hundred against the skill: a high roll senses nothing.
    const unlucky = w.walker(100, 3);
    withLuck(0.99, () => w.s.scripts.stepped(unlucky));
    assert.ok(!w.s.clilocs(unlucky).includes(KEEN));
  });

  test('not below 80, nor further than four tiles', async () => {
    const w = await world();
    const unskilled = w.walker(79.9, 1);
    withLuck(0, () => w.s.scripts.stepped(unskilled));
    assert.ok(!w.s.clilocs(unskilled).includes(KEEN), 'below 80');
    // Further than four: other chests may lie near by chance, so ask the service of this reach.
    const far = w.walker(100, 5);
    const sensed = withLuck(
      0,
      () =>
        w.tk.sense(w.s.scripts.being(far), 4) &&
        w.tk
          .status()
          .chests.some(
            (one) =>
              one.hidden &&
              one.map === far.map &&
              Math.max(Math.abs(one.x - far.x), Math.abs(one.y - far.y)) <= 4,
          ),
    );
    assert.equal(sensed, false);
  });
});

describe('Detecting Hidden in passing: Vice vs Virtue', () => {
  const GUILD_KIND = 0x5000 + 0x6701;
  const GOLD = 0x0eed;
  const MINUTE = 60_000;

  interface VvV {
    join(who: Being): string | undefined;
    begin(city?: string): { city: string } | undefined;
    end(): boolean;
    buy(by: Being, key: string): string | undefined;
    sense(by: Being, range: number): boolean;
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
      rects: [
        [1416, 1498, 324, 279],
        [1385, 1538, 31, 239],
      ],
    });
    await s.scripts.load(null);
    const being = (m: Mobile): Being => s.scripts.being(m);
    const vvv = s.world.services.get('vvv') as unknown as VvV;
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
    /** Founds a guild: the guild window's founding button and its two lines. */
    const found = (who: Mobile, guild: string, abbr: string): void => {
      const packet = s
        .packets(who, 0xb0)
        .filter((p) => p.readUInt32BE(7) === GUILD_KIND)
        .at(-1)!;
      const length = packet.readUInt16BE(19);
      const layout = packet.subarray(21, 21 + length).toString('latin1');
      const button = [...layout.matchAll(/\{ button \d+ \d+ (\d+) \d+ 1 0 (\d+) \}/g)].find(
        (m) => Number(m[1]) === 0xf7,
      )!;
      answerGump(who, packet.readUInt32BE(3), GUILD_KIND, {
        button: Number(button[2]),
        switches: [],
        text: new Map([
          [1, guild],
          [2, abbr],
        ]),
      });
    };
    const member = (serial: number, name: string, x = 1450, y = 1690): Mobile => {
      const who = s.person(serial, name, x, y);
      being(who).bankBox.add(GOLD, 25000);
      guildButton(who);
      found(who, `${name}'s Guild`, name.slice(0, 3).toUpperCase());
      assert.equal(vvv.join(being(who)), undefined);
      return who;
    };
    const press = (m: Mobile, button: number): void => {
      const [serial, open] = [...m.gumps.entries()].at(-1)!;
      s.answer(m, serial, open.typeId, button);
    };
    const pass = (seconds: number): void => {
      for (let i = 0; i < seconds; i++) {
        setNow(Date.now() + 1000);
        s.clock.advance(1000);
      }
    };
    const begin = (): void => {
      setNow(realNow());
      vvv.end();
      setNow(Date.now() + BATTLE.cooldownMinutes * MINUTE + 1000);
      vvv.begin('britain');
    };
    return { s, being, vvv, member, press, pass, begin };
  }

  test('the hidden sigil is sensed within four tiles by a member of 80 or more, and stays hidden', async () => {
    const { s, being, member, pass, begin } = await world();
    const ann = member(1, 'Ann');
    begin();
    pass(BATTLE.sigilSeconds[1]);
    const sigil = [...s.world.items.all()].find((one) => one.data?.kind === 'vvv sigil')!;
    assert.ok(sigil, 'the sigil is out');
    const thing = s.scripts.thing(sigil);
    assert.equal(thing.hidden, true);
    const spot = sigil.place as { x: number; y: number; z: number };
    being(ann).setSkill('Detecting Hidden', 100);
    s.world.relocate(ann, { map: 0, x: spot.x + 4, y: spot.y, z: spot.z });
    pass(3);
    withLuck(0, () => s.scripts.stepped(ann));
    assert.ok(s.clilocs(ann).includes(KEEN), 'Your keen senses detect something hidden...');
    assert.equal(thing.hidden, true, 'sensed, not found');
    // Below 80, nothing.
    being(ann).setSkill('Detecting Hidden', 79);
    const before = s.clilocs(ann).filter((one) => one === KEEN).length;
    pass(3);
    withLuck(0, () => s.scripts.stepped(ann));
    assert.equal(s.clilocs(ann).filter((one) => one === KEEN).length, before);
  });

  test('an enemy\'s trap within six is noticed: "[trapped]" for the walker alone, not the keen senses\' line', async () => {
    const { s, being, vvv, member, press, pass, begin } = await world();
    const settle = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));
    const ann = member(1, 'Ann');
    const bob = member(2, 'Bob', 100, 100);
    const cid = member(3, 'Cid', 100, 102);
    begin();
    assert.equal(vvv.buy(being(ann), 'explosion trap kit'), undefined);
    const kit = being(ann)
      .pack!.contents()
      .find((one) => one.kind === 'vvv trap kit')!;
    s.scripts.use(ann, s.world.items.get(kit.serial)!);
    press(ann, 1); // Proximity
    await settle();
    s.pick(ann, { x: 1451, y: 1692 });
    const trap = [...s.world.items.all()].find((one) => one.data?.kind === 'vvv trap')!;
    assert.ok(trap);
    assert.equal(s.scripts.thing(trap).hidden, true);
    s.world.relocate(ann, { map: 0, x: 100, y: 100, z: 0 });
    // Bob, five tiles off (outside its three), of 100: noticed.
    being(bob).setSkill('Detecting Hidden', 100);
    being(cid).setSkill('Detecting Hidden', 100);
    s.world.relocate(cid, { map: 0, x: 1451, y: 1699, z: 0 });
    s.world.relocate(bob, { map: 0, x: 1456, y: 1692, z: 0 });
    pass(3);
    withLuck(0, () => s.scripts.stepped(bob));
    assert.ok(s.clilocs(bob).includes(TRAPPED), '[trapped]');
    assert.ok(!s.clilocs(bob).includes(KEEN), 'a trap is not the keen senses');
    assert.ok(!s.clilocs(cid).includes(TRAPPED), 'for the walker alone');
    assert.ok(s.world.items.get(trap.serial), 'not set off');
  });
});
