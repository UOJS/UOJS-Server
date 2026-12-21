import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { clientVersion } from '@uojs/protocol';
import type { Being, Creature } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { BUFF_ICONS } from '../scripts/game/combat/_buff-icons.ts';
import { abilityFor } from '../scripts/game/creatures/_creature-abilities.ts';
import { webbing } from '../scripts/game/creatures/_stygian-creatures.ts';
import { trueFear } from '../scripts/game/creatures/named/_sa-bosses.ts';
import { howlOfCacophony } from '../scripts/game/creatures/named/_peerless.ts';
import { scene, withLuck } from './support/scene.ts';
import { testTerrain } from './support/terrain.ts';

/**
 * High Seas' Publish 80 icons of the creatures' doing and of the law: the
 * criminal's, the heat of battle's (shown afresh as a fight goes on, but not
 * at every blow), Navrey's webbing, True Fear and the rune beetle's
 * corruption, each with its words and what fills them, and taken away as the
 * effect ends; and none of them before High Seas.
 */

const NEW_CLIENT = clientVersion(7, 0, 50, 0);

/** One 0xDF as the client reads it. */
interface Told {
  icon: number;
  added: boolean;
  seconds?: number;
  title?: number;
  secondary?: number;
  args?: string;
}
const read = (p: Buffer): Told => {
  const icon = p.readUInt16BE(7);
  if (p.readUInt16BE(9) === 0) return { icon, added: false };
  return {
    icon,
    added: true,
    seconds: p.readUInt16BE(23),
    title: p.readUInt32BE(28),
    secondary: p.readUInt32BE(32),
    ...(p.length > 46 ? { args: p.subarray(46, p.length - 6).toString('utf16le') } : {}),
  };
};

interface Law {
  harmful(by: Being, to: Being): void;
  criminalAction(who: Being, announce: boolean): void;
}

async function world(era: EraKey = 'hs') {
  const s = scene();
  const terrain = testTerrain();
  s.world.tileData = terrain.data;
  s.world.map(0).tiles = terrain.tiles;
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const being = (m: Mobile): Being => s.scripts.being(m);
  const law = (): Law => s.world.services.get('law') as unknown as Law;
  /** Someone in the game on a client that draws the icons. */
  const player = (serial: number, x: number): Mobile => {
    const m = s.person(serial, `P${serial}`, x, 30);
    m.client = { version: NEW_CLIENT, send: m.client!.send };
    m.hits = m.hitsMax = 500;
    return m;
  };
  const monster = (x: number): Creature => {
    const made = s.scripts.engine.makeCreature('orc', { map: 0, x, y: 30, z: 0 }, 0);
    assert.ok(made, 'an orc is made');
    made.setMana(200);
    return made;
  };
  /** Every 0xDF their client has been sent of an icon, as read. */
  const toldOf = (m: Mobile, icon: number): Told[] =>
    s
      .packets(m, 0xdf)
      .map(read)
      .filter((t) => t.icon === icon);
  const last = (m: Mobile, icon: number): Told | undefined => toldOf(m, icon).at(-1);
  const shown = (m: Mobile, icon: number): boolean => being(m).buffs.some((b) => b.icon === icon);
  return { s, being, law, player, monster, toldOf, last, shown };
}

const icon = (kind: keyof typeof BUFF_ICONS): number => BUFF_ICONS[kind].icon;

describe('High Seas: the law', () => {
  test('staff setting the criminal flag shows and hides the icon too', async () => {
    const { s, player, last } = await world();
    const m = player(1, 30);
    const props = s.world.services.get('props') as unknown as {
      set(serial: number, name: string, value: string): string | undefined;
    };
    assert.equal(props.set(m.serial, 'criminal', 'true'), undefined);
    assert.equal(last(m, icon('criminal'))?.added, true);
    assert.equal(props.set(m.serial, 'criminal', 'false'), undefined);
    assert.deepEqual(last(m, icon('criminal')), { icon: icon('criminal'), added: false });
  });

  test('a criminal is shown the Criminal icon, with no count, until it ends', async () => {
    const { s, being, law, player, last, shown } = await world();
    const m = player(1, 30);
    law().criminalAction(being(m), false);
    assert.deepEqual(last(m, icon('criminal')), {
      icon: icon('criminal'),
      added: true,
      seconds: 0,
      title: 1153802,
      secondary: 1153828,
    });
    // Another crime meanwhile keeps the one icon.
    s.clock.advance(60_000);
    law().criminalAction(being(m), false);
    assert.ok(shown(m, icon('criminal')));
    s.clock.advance(121_000);
    assert.equal(being(m).criminal, false);
    assert.deepEqual(last(m, icon('criminal')), { icon: icon('criminal'), added: false });
    assert.ok(!shown(m, icon('criminal')));
  });

  test('a fight between players shows both the Heat of Battle icon; shown afresh only now and then as it goes on, and gone as it lapses', async () => {
    const { s, being, law, player, toldOf, last, shown } = await world();
    const a = player(1, 30);
    const b = player(2, 31);
    const HEAT = icon('heat of battle');
    law().harmful(being(a), being(b));
    for (const m of [a, b])
      assert.deepEqual(last(m, HEAT), {
        icon: HEAT,
        added: true,
        seconds: 120,
        title: 1153801,
        secondary: 1153827,
      });
    // A blow each second for a while: not a packet for each.
    for (let second = 1; second <= 20; second++) {
      s.clock.advance(1000);
      law().harmful(being(a), being(b));
      law().harmful(being(b), being(a));
    }
    const sent = toldOf(a, HEAT).length;
    assert.ok(sent >= 2 && sent <= 6, `${sent} shown in twenty seconds of blows`);
    assert.ok((last(a, HEAT)?.seconds ?? 0) >= 115);
    // The fight stops: the count runs on to two minutes after the last blow, shown afresh near its end if it had been shown short.
    s.clock.advance(118_000);
    assert.ok(shown(a, HEAT) && shown(b, HEAT), 'still in the heat of battle');
    s.clock.advance(4000);
    assert.ok(!shown(a, HEAT) && !shown(b, HEAT), 'gone as it lapses');
    assert.deepEqual(last(a, HEAT), { icon: HEAT, added: false });
    // Never taken away and shown again on its way out.
    const after = toldOf(a, HEAT).slice(sent);
    assert.ok(after.filter((t) => !t.added).length === 1, JSON.stringify(after));
  });

  test('the one killed loses it, and so does their foe whose only quarrel it was; a fight with a monster shows none', async () => {
    const { being, law, player, monster, last, shown } = await world();
    const a = player(1, 30);
    const b = player(2, 31);
    const HEAT = icon('heat of battle');
    law().harmful(being(a), being(b));
    assert.ok(shown(a, HEAT) && shown(b, HEAT));
    being(b).slay();
    assert.deepEqual(last(b, HEAT), { icon: HEAT, added: false });
    assert.deepEqual(last(a, HEAT), { icon: HEAT, added: false });
    const c = player(3, 40);
    law().harmful(being(c), monster(41));
    assert.equal(last(c, HEAT), undefined);
  });
});

describe("High Seas: the creatures' debuffs", () => {
  test('webbing: shown while the web holds them, gone as it lets go', async () => {
    const { s, player, monster, last, shown } = await world();
    const navrey = monster(30);
    const m = player(1, 32);
    withLuck(0, () => webbing().hit?.(navrey, s.scripts.being(m), 5));
    assert.ok(m.frozen, 'held fast');
    assert.deepEqual(last(m, icon('webbing')), {
      icon: icon('webbing'),
      added: true,
      seconds: 0,
      title: 1153789,
      secondary: 1153825,
    });
    s.clock.advance(5000);
    assert.ok(shown(m, icon('webbing')));
    s.clock.advance(6500);
    assert.ok(!m.frozen, 'free');
    assert.deepEqual(last(m, icon('webbing')), { icon: icon('webbing'), added: false });
  });

  test('True Fear: counting down the seconds it holds them, the less the better their Resisting Spells', async () => {
    const { s, being, player, monster, last, shown } = await world();
    const slasher = monster(30);
    const m = player(1, 33);
    // Thirteen seconds, less one for every ten points of Resisting Spells.
    const seconds = Math.trunc(13 - being(m).skill('Resisting Spells') / 10);
    trueFear(slasher, being(m));
    assert.ok(m.frozen);
    assert.deepEqual(last(m, icon('true fear')), {
      icon: icon('true fear'),
      added: true,
      seconds,
      title: 1153791,
      secondary: 1153827,
    });
    s.clock.advance(seconds * 1000 - 500);
    assert.ok(shown(m, icon('true fear')));
    s.clock.advance(700);
    assert.ok(!m.frozen);
    assert.ok(!shown(m, icon('true fear')));
    assert.deepEqual(last(m, icon('true fear')), { icon: icon('true fear'), added: false });
  });

  test("the rune beetle's corruption (a pet's to learn): five seconds, the resistances lost in the client's order", async () => {
    const { s, being, player, monster, last, shown } = await world();
    const beetle = monster(30);
    const m = player(1, 31);
    being(m).setResistMod('a test', { physical: 40, fire: 30, cold: 20, poison: 10, energy: 50 });
    const before = being(m).resists;
    const half = (n: number): number => Math.trunc(n / 2);
    withLuck(0, () => abilityFor('RuneCorruption')?.hit?.(beetle, being(m), 5));
    assert.deepEqual(last(m, icon('rune beetle corruption')), {
      icon: icon('rune beetle corruption'),
      added: true,
      seconds: 5,
      title: 1153796,
      secondary: 1153823,
      args: [before.physical, before.cold, before.poison, before.energy, before.fire]
        .map(half)
        .join('\t'),
    });
    s.clock.advance(5200);
    assert.ok(!shown(m, icon('rune beetle corruption')));
  });
});

describe('High Seas: the peerless', () => {
  test('the Howl of Cacophony: half a minute, swings 60 slower and casting and recovery 5', async () => {
    const { s, being, player, monster, last, shown } = await world();
    const m = player(1, 31);
    withLuck(0, () => howlOfCacophony(monster(30), being(m)));
    assert.deepEqual(last(m, icon('howl of cacophony')), {
      icon: icon('howl of cacophony'),
      added: true,
      seconds: 30,
      title: 1153793,
      secondary: 1153820,
      args: '60\t5\t5',
    });
    s.clock.advance(30_200);
    assert.ok(!shown(m, icon('howl of cacophony')));
  });
});

describe('before High Seas', () => {
  test("Mondain's Legacy shows none of them, though each effect is there", async () => {
    const { s, being, law, player, monster, toldOf } = await world('ml');
    const a = player(1, 30);
    const b = player(2, 31);
    law().criminalAction(being(a), false);
    law().harmful(being(a), being(b));
    const creature = monster(34);
    const c = player(3, 36);
    withLuck(0, () => webbing().hit?.(creature, being(c), 5));
    trueFear(creature, being(c));
    withLuck(0, () => abilityFor('RuneCorruption')?.hit?.(monster(37), being(c), 5));
    assert.ok(being(a).criminal && c.frozen);
    s.clock.advance(1000);
    for (const m of [a, b, c])
      for (const kind of [
        'criminal',
        'heat of battle',
        'webbing',
        'true fear',
        'rune beetle corruption',
      ] as const)
        assert.deepEqual(toldOf(m, icon(kind)), [], `${m.name}: ${kind}`);
  });
});
