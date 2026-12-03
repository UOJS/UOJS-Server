import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, EraKey, Thing } from '../src/scripting/index.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { instrumentLook } from '../scripts/game/items/_instrument-look.ts';
import { innardsOf } from '../scripts/game/creatures/monsters/slimes-and-worms/plague-beast-dissection.ts';
import { bestiary } from './support/game.ts';
import { scene, withLuck } from './support/scene.ts';

/**
 * The 3 December audit's third pass, items and economy: a pre-AOS instrument's click, Herding's
 * anti-macro target, a blade on a plague beast lord, the plague beast gland's era, Lower Ammo Cost
 * from a quiver's own properties, and a bazaar stall sign's context menu.
 */

const LAP_HARP = 0x0eb2;
const DAGGER = 0x0f52;
const CROOK = 0x0e81;
const ARROW = 0x0f3f;
const HERDING = SKILL_NAMES.indexOf('Herding');

const ANIMALS = new Set(['panther', 'plaguebeastlord', 'plaguebeast', 'plague-beast-dissection']);
const KINDS = (await bestiary()).filter(
  (kind) => ANIMALS.has(kind.key) || kind.key.startsWith('plague'),
);

async function world(era: EraKey) {
  const s = scene();
  for (const kind of KINDS) s.scripts.builtin(kind);
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  const being = (m: Mobile): Being => s.scripts.being(m);
  const service = <T>(name: string): T => s.world.services.get(name) as unknown as T;
  return { s, being, service };
}

describe("a bard's instrument clicked before Age of Shadows", () => {
  test('its name by number and what it is, as equipment info; its own name first; nothing from AOS', async () => {
    const { s, being } = await world('lbr');
    const pat = s.person(1, 'Pat', 30, 30);
    const harp = (): Thing => being(pat).give(LAP_HARP)!;

    const plain = harp();
    assert.deepEqual(instrumentLook(plain), { equipment: { name: plain.label, attributes: [] } });

    const slayer = harp();
    slayer.set('slayer', 'silver');
    slayer.set('blessed', true);
    slayer.set('quality', 'exceptional');
    slayer.set('maker', 'Lee');
    assert.deepEqual(instrumentLook(slayer), {
      equipment: {
        name: slayer.label,
        crafter: 'Lee',
        attributes: [{ cliloc: 1038021 }, { cliloc: 1018303 }, { cliloc: 1060479 }],
      },
    });

    const named = harp();
    named.rename('Song of Pat');
    assert.equal(
      instrumentLook(named),
      'Song of Pat',
      'a name of its own and nothing more: the name alone',
    );
    named.set('slayer', 'silver');
    named.set('cursed', true);
    assert.deepEqual(instrumentLook(named), [
      'Song of Pat',
      { equipment: { name: 1041000, attributes: [{ cliloc: 1049643 }, { cliloc: 1060479 }] } },
    ]);

    const aos = await world('aos');
    const lee = aos.s.person(2, 'Lee', 30, 30);
    const later = aos.being(lee).give(LAP_HARP)!;
    later.set('slayer', 'silver');
    assert.equal(instrumentLook(later), undefined, 'from AOS its tooltip says it');
  });
});

describe('the anti-macro rule counts Herding by the creature herded', () => {
  test('before ML, three gains from one animal, then one from another where the same spot would teach no more', async () => {
    const { s } = await world('lbr');
    const pat = s.person(1, 'Pat', 30, 30, { [HERDING]: 53.1 });
    const crook = s.give(pat, CROOK);
    const spawn = (x: number): Mobile => s.npcs.spawn('panther', { map: 0, x, y: 32, z: 0 }, 0)!;
    const first = spawn(31);
    const second = spawn(29);
    const herd = (animal: Mobile): void =>
      withLuck(0, () => {
        s.scripts.use(pat, crook);
        s.pick(pat, animal);
        s.pick(pat, { x: 30, y: 34 });
      });
    const skill = (): number => pat.skills[HERDING] ?? 0;
    const start = skill();
    for (let i = 0; i < 3; i++) herd(first);
    assert.equal(skill(), start + 3, 'three gains from the first panther');
    herd(first);
    assert.equal(skill(), start + 3, 'the fourth from it teaches nothing');
    herd(second);
    assert.equal(skill(), start + 4, 'another panther, from the very same spot, teaches');
  });
});

describe('a blade on a plague beast lord', () => {
  test('one held by Paralyze is cut open by a blade used on it', async () => {
    const { s, being } = await world('lbr');
    const made = s.npcs.spawn('plaguebeastlord', { map: 0, x: 31, y: 30, z: 0 }, 0)!;
    assert.ok(made);
    const lord = being(made);
    const pat = s.person(1, 'Pat', 30, 30);
    (lord as unknown as { order(what: string, about: Being): void }).order('paralyzed', being(pat));
    assert.equal(innardsOf(lord as never), undefined, 'not open yet');
    const dagger = s.give(pat, DAGGER);
    withLuck(0, () => {
      s.scripts.use(pat, dagger);
      s.pick(pat, made);
    });
    assert.ok(innardsOf(lord as never), 'cut open: its innards are laid out');
  });
});

describe("the plague beast's healthy gland", () => {
  test("is made from Lord Blackthorn's Revenge, not before", async () => {
    for (const [era, made] of [
      ['td', false],
      ['lbr', true],
      ['aos', true],
    ] as const) {
      const { s, being } = await world(era);
      const pat = s.person(1, 'Pat', 30, 30);
      const gland = being(pat).pack!.add('plague beast gland');
      assert.equal(gland !== undefined && gland.kind === 'plague beast gland', made, era);
    }
  });
});

describe("a quiver's own Lower Ammo Cost", () => {
  test("the Despicable Quiver's 30 spares a shot, rolled under it; not over it", async () => {
    const { s, being, service } = await world('hs');
    const pat = s.person(1, 'Pat', 30, 30);
    const quiver = being(pat).give('elven quiver')!;
    assert.ok(quiver, 'an elven quiver');
    assert.ok(being(pat).putOn(quiver, 20), 'worn on the cloak');
    quiver.set('properties', { lowerAmmoCost: 30 });
    s.world.items.create(ARROW, { kind: 'container', parent: quiver.serial, x: 1, y: 1 }, 10);
    const quivers = service<{ takeAmmo(archer: Being, ammo: number): boolean }>('quivers');
    const held = (): number => quiver.contents().reduce((sum, pile) => sum + pile.amount, 0);
    assert.equal(
      withLuck(0.29, () => quivers.takeAmmo(being(pat), ARROW)),
      true,
    );
    assert.equal(held(), 10, 'spared, by its own 30');
    assert.equal(
      withLuck(0.3, () => quivers.takeAmmo(being(pat), ARROW)),
      true,
    );
    assert.equal(held(), 9, 'taken, rolled over it');
  });
});

describe("a bazaar stall sign's context menu", () => {
  test('offers its Shop Recall Rune through the context menu', async () => {
    const s = scene();
    const map = s.world.map(0);
    map.width = 6144;
    map.height = 4096;
    s.world.setEra('hs', { by: 'a test', backup: null });
    s.scripts.attach({
      server: {
        save: async () => undefined,
        saveStats: { lastMs: 0, maxMs: 0, rows: 0 },
        cities: [],
        accountOf: (serial) => `account${serial}`,
        accountCreated: () => Date.now() - 400 * 86_400_000,
      },
    });
    await s.scripts.load(null);
    const signSerial = s.world.scriptData.get('magincia-bazaar')!.get('sign:0:D-1') as number;
    const sign = s.world.items.get(signSerial)!;
    const pat = s.person(1, 'Pat', 3700, 2200);
    const at = s.scripts.thing(sign).spot!;
    s.world.relocate(pat, { map: 0, x: at.x, y: at.y + 1, z: 0 });
    const trade = s.world.services.get('trade') as unknown as {
      chooseMenu(viewer: Being, serial: number, index: number): void;
    };
    trade.chooseMenu(s.scripts.being(pat), signSerial, 0);
    const layout =
      s.packets(pat, 0xb0).at(-1)?.toString('latin1').replaceAll(String.fromCharCode(0), '') ?? '';
    assert.match(layout, /\b1151508\b/, 'the Shop Recall Rune window');
  });
});

describe("the King's Collection's instruments", () => {
  test('a cello plays from High Seas (Publish 82), not in Stygian Abyss', async () => {
    for (const [era, plays] of [
      ['sa', false],
      ['hs', true],
    ] as const) {
      const { s } = await world(era);
      const pat = s.person(1, 'Pat', 30, 30);
      const cello = s.world.items.create(0x4c3e, { kind: 'world', map: 0, x: 31, y: 30, z: 0 });
      s.scripts.use(pat, cello);
      const sounds = s.packets(pat, 0x54).map((packet) => packet.readUInt16BE(2));
      assert.equal(sounds.includes(0x66d), plays, `${era}: ${JSON.stringify(sounds)}`);
    }
  });
});
