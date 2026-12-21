import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { clientVersion } from '@uojs/protocol';
import type { Being } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { BUFF_ICONS, type BuffKind } from '../scripts/game/combat/_buff-icons.ts';
import { scene } from './support/scene.ts';
import { testTerrain } from './support/terrain.ts';

/**
 * High Seas' Publish 80 icons of the spells (0xDF): the necromancer's forms,
 * Curse Weapon, the arcanist's Reaper Form and Immolating Weapon, the
 * mystic's Enchant and Stone Form's poison immunity, and Publish 71's
 * Consecrate Weapon. Each is shown with what fills its description, and
 * goes however the effect ends: cast again, another form taken, a dispel,
 * death, its time up. Before High Seas the same spells show none of them.
 */

const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const NECRO = skill('Necromancy'),
  SPIRIT = skill('Spirit Speak'),
  CHIVALRY = skill('Chivalry'),
  SW = skill('Spellweaving'),
  MYSTICISM = skill('Mysticism'),
  FOCUS = skill('Focus'),
  SWORDS = skill('Swordsmanship');
const KATANA = 0x13ff;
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

interface Services {
  necromancy: {
    transform(c: Being, form: string): void;
    curseWeapon(c: Being): string | undefined;
  };
  chivalry: { consecrate(c: Being): string | undefined };
  spellweaving: {
    reaperForm(c: Being, focus: number): void;
    immolatingWeapon(c: Being, focus: number): void;
  };
  mysticism: {
    stoneForm(c: Being): void;
    enchant(c: Being, choice: string | undefined): void;
  };
  transformations: { undo(who: Being): boolean; formOf(who: Being): string | undefined };
}

async function world(era: EraKey) {
  const s = scene();
  const terrain = testTerrain();
  s.world.tileData = terrain.data;
  s.world.map(0).tiles = terrain.tiles;
  s.world.content = {
    ...s.world.content,
    weapons: new Map([
      ...s.world.content.weapons,
      [
        KATANA,
        {
          skill: SWORDS,
          damage: [10, 28],
          speed: 56,
          aos: { damage: [10, 14], speed: 46, abilities: ['DoubleStrike', 'ArmorIgnore'] },
        },
      ],
    ]),
  };
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const being = (m: Mobile): Being => s.scripts.being(m);
  const service = <K extends keyof Services>(name: K): Services[K] =>
    s.world.services.get(name) as unknown as Services[K];
  /** Someone in the game on a client that draws the icons, every school at a hundred, a katana in hand. */
  const player = (serial: number, x: number, skills: Record<number, number> = {}): Mobile => {
    const m = s.person(serial, `P${serial}`, x, 30, {
      [NECRO]: 100,
      [SPIRIT]: 100,
      [CHIVALRY]: 100,
      [SW]: 120,
      [MYSTICISM]: 100,
      [FOCUS]: 100,
      [SWORDS]: 100,
      ...skills,
    });
    m.client = { version: NEW_CLIENT, send: m.client!.send };
    m.mana = m.manaMax = 200;
    m.hits = m.hitsMax = 500;
    s.world.items.create(KATANA, { kind: 'equipped', parent: m.serial, layer: 1 });
    return m;
  };
  /** What their client was last told of an icon, if anything. */
  const last = (m: Mobile, kind: BuffKind): Told | undefined =>
    s
      .packets(m, 0xdf)
      .map(read)
      .filter((t) => t.icon === BUFF_ICONS[kind].icon)
      .at(-1);
  /** Whether they are shown an icon now. */
  const shows = (m: Mobile, kind: BuffKind): boolean =>
    being(m).buffs.some((b) => b.icon === BUFF_ICONS[kind].icon);
  /** What they were last told of an icon, as shown: untimed unless `seconds` is said. */
  const expect = (
    m: Mobile,
    kind: BuffKind,
    args: string | undefined,
    options: { seconds?: number; secondary?: number } = {},
  ): void => {
    const info = BUFF_ICONS[kind];
    assert.deepEqual(
      last(m, kind),
      {
        icon: info.icon,
        added: true,
        seconds: options.seconds ?? 0,
        title: info.title,
        secondary: options.secondary ?? info.secondary,
        ...(args === undefined ? {} : { args }),
      },
      kind,
    );
    assert.ok(shows(m, kind), `${kind} shown`);
  };
  /** That an icon has been taken away. */
  const gone = (m: Mobile, kind: BuffKind): void => {
    assert.deepEqual(last(m, kind), { icon: BUFF_ICONS[kind].icon, added: false }, `${kind} gone`);
    assert.ok(!shows(m, kind), `${kind} not shown`);
  };
  return { s, being, service, player, last, shows, expect, gone };
}

describe("High Seas' spell icons", () => {
  test("the necromancer's forms: each with what it gives, gone when cast again, replaced, dispelled or ended by death", async () => {
    const { s, being, service, player, expect, gone, shows } = await world('hs');
    const necro = service('necromancy');
    const m = player(1, 30);

    necro.transform(being(m), 'horrific beast');
    expect(m, 'horrific beast', '20\t25');
    // Cast again, it is undone.
    necro.transform(being(m), 'horrific beast');
    gone(m, 'horrific beast');

    necro.transform(being(m), 'lich form');
    expect(m, 'lich form', '5\t13\t10\t10\t10');
    // Another form taken, the first one's icon goes.
    necro.transform(being(m), 'vampiric embrace');
    gone(m, 'lich form');
    expect(m, 'vampiric embrace', '20\t15\t3\t25');
    expect(m, 'poison immunity', undefined);
    // Dispelled (a mystic's Purge Magic undoes it so), both go.
    assert.equal(service('transformations').undo(being(m)), true);
    gone(m, 'vampiric embrace');
    gone(m, 'poison immunity');

    // A wraith drinks a fifth of its Spirit Speak in mana.
    necro.transform(being(m), 'wraith form');
    expect(m, 'wraith form', '15\t5\t5\t20');
    s.clock.advance(1000);
    being(m).slay();
    assert.ok(m.dead);
    gone(m, 'wraith form');
    assert.ok(!shows(m, 'poison immunity'));
  });

  test('Curse Weapon counts down the curse, and goes when it ends', async () => {
    const { s, being, service, player, expect, gone } = await world('hs');
    const m = player(1, 30);
    assert.equal(service('necromancy').curseWeapon(being(m)), undefined);
    // A hundred Spirit Speak: 100 / 3.4 + 1 seconds.
    expect(m, 'curse weapon', undefined, { seconds: 31 });
    s.clock.advance(31_000);
    gone(m, 'curse weapon');
  });

  test("Reaper Form with the focus's swing speed and spell damage, and gone with the form", async () => {
    const { being, service, player, expect, gone } = await world('hs');
    const sw = service('spellweaving');
    const m = player(1, 30);
    sw.reaperForm(being(m), 2);
    expect(m, 'reaper form', '12\t12\t7\t7\t7\t7\t25');
    sw.reaperForm(being(m), 2);
    gone(m, 'reaper form');
    // Taking a necromancer's form undoes it too.
    sw.reaperForm(being(m), 0);
    expect(m, 'reaper form', '10\t10\t5\t5\t5\t5\t25');
    service('necromancy').transform(being(m), 'horrific beast');
    gone(m, 'reaper form');
    expect(m, 'horrific beast', '20\t25');
  });

  test('Immolating Weapon says its fire, and goes when it ends or at death', async () => {
    const { s, being, service, player, expect, gone } = await world('hs');
    const sw = service('spellweaving');
    const m = player(1, 30);
    sw.immolatingWeapon(being(m), 0);
    // 5 and a step for every 24 points of Spellweaving: 120 gives ten, for 15 seconds.
    expect(m, 'immolating weapon', '10');
    s.clock.advance(15_100);
    gone(m, 'immolating weapon');
    sw.immolatingWeapon(being(m), 1);
    expect(m, 'immolating weapon', '11');
    being(m).slay();
    gone(m, 'immolating weapon');
  });

  test('Consecrate Weapon counts down with the chance and the damage more', async () => {
    const { s, being, service, player, expect, gone } = await world('hs');
    const m = player(1, 30);
    assert.equal(service('chivalry').consecrate(being(m)), undefined);
    // A hundred Chivalry: every blow, and five more (half of each point above ninety); five seconds at no karma.
    expect(m, 'consecrate weapon', '100\t5', { seconds: 5 });
    s.clock.advance(5_100);
    gone(m, 'consecrate weapon');
    // At fifty, half the blows, and none harder.
    const n = player(2, 32, { [CHIVALRY]: 50 });
    assert.equal(service('chivalry').consecrate(being(n)), undefined);
    expect(n, 'consecrate weapon', '50\t0', { seconds: 5 });
  });

  test("Enchant in the hit spell's own words, with how much, and gone when it ends", async () => {
    const { s, being, service, player, expect, gone } = await world('hs');
    const m = player(1, 30);
    service('mysticism').enchant(being(m), 'hit lightning');
    // 60 of the two skills together over 240, for half of them and thirty seconds.
    expect(m, 'enchant', '50', { seconds: 130, secondary: 1060423 });
    s.clock.advance(130_100);
    gone(m, 'enchant');
  });

  test('Stone Form shrugs off poison, and its icon goes with the form', async () => {
    const { being, service, player, expect, gone } = await world('hs');
    const myst = service('mysticism');
    const m = player(1, 30);
    myst.stoneForm(being(m));
    expect(m, 'poison immunity', undefined);
    myst.stoneForm(being(m));
    gone(m, 'poison immunity');
    // From a vampire to a statue, still immune.
    service('necromancy').transform(being(m), 'vampiric embrace');
    myst.stoneForm(being(m));
    gone(m, 'vampiric embrace');
    expect(m, 'poison immunity', undefined);
    being(m).slay();
    gone(m, 'poison immunity');
  });

  test('before High Seas the same spells show none of these icons', async () => {
    for (const era of ['ml', 'sa'] as const) {
      const { s, being, service, player } = await world(era);
      const m = player(1, 30);
      service('necromancy').transform(being(m), 'vampiric embrace');
      service('necromancy').curseWeapon(being(m));
      service('chivalry').consecrate(being(m));
      service('spellweaving').immolatingWeapon(being(m), 0);
      const n = player(2, 32);
      service('spellweaving').reaperForm(being(n), 0);
      if (era === 'sa') {
        const o = player(3, 34);
        service('mysticism').stoneForm(being(o));
        service('mysticism').enchant(being(o), 'hit lightning');
        assert.equal(service('transformations').formOf(being(o)), 'stone form');
        for (const kind of ['poison immunity', 'enchant'] as const)
          assert.ok(
            !being(o).buffs.some((b) => b.icon === BUFF_ICONS[kind].icon),
            `${era}: ${kind}`,
          );
      }
      assert.equal(service('transformations').formOf(being(m)), 'vampiric embrace');
      assert.equal(service('transformations').formOf(being(n)), 'reaper form');
      const told = [...s.packets(m, 0xdf), ...s.packets(n, 0xdf)].map(read).map((t) => t.icon);
      for (const kind of [
        'vampiric embrace',
        'poison immunity',
        'curse weapon',
        'consecrate weapon',
        'immolating weapon',
        'reaper form',
      ] as const)
        assert.ok(!told.includes(BUFF_ICONS[kind].icon), `${era}: ${kind}`);
    }
  });
});
