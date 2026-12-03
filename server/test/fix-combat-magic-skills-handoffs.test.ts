import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { creature, type Being, type EraKey, type Thing } from '../src/scripting/index.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { trainingSheet } from '../scripts/game/skills/mastery-abilities.ts';
import { layField } from '../scripts/game/magic/fields.ts';
import raptor from '../scripts/game/creatures/animals/reptiles/raptor.ts';
import { scene, withLuck, type Scene } from './support/scene.ts';

/**
 * The 3 December audit's second pass: the hand-offs from other parts into the
 * fight, magic and skills.
 */

const [DAGGER, BAG, RING, BANK_BOX] = [0x0f52, 0x0e75, 0x108a, 0x0e7c];

async function world(era: EraKey, s: Scene = scene()): Promise<Scene> {
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  s.clock.advance(100);
  return s;
}

const service = <T>(s: Scene, name: string): T => s.world.services.get(name) as unknown as T;
const where = (s: Scene, serial: number): number | undefined => {
  const record = s.world.items.get(serial);
  return record?.place.kind === 'container' ? record.place.parent : undefined;
};

describe('insurance at death', () => {
  test('an insured ring in a pouch in the pack stays with its owner; the pouch and the rest go to the body, and so it is after a restart', async () => {
    const s = await world('aos');
    const p = s.person(1, 'P', 30, 30);
    const being = (m: Mobile): Being => s.scripts.being(m);
    const bank = s.scripts.thing(
      s.world.items.create(BANK_BOX, { kind: 'equipped', parent: p.serial, layer: 0x1d }),
    );
    bank.add('gold', 5000);
    const pack = being(p).pack!;
    const pouch = pack.add(BAG)!;
    const deeper = pouch.add(BAG)!;
    const ring = deeper.add(RING)!;
    const dagger = pouch.add(DAGGER)!;
    const insurance = service<{
      selfMenu(who: Being): { cliloc: number; run: () => void }[];
      insured(thing: Thing): boolean;
    }>(s, 'insurance');
    insurance
      .selfMenu(being(p))
      .find((one) => one.cliloc === 3006201)!
      .run(); // Toggle Item Insurance
    s.pick(p, s.world.items.get(ring.serial)!);
    assert.equal(insurance.insured(ring), true);

    s.combat.kill(p);
    const corpse = s.world.items.at(0, 30, 30).find((item) => s.world.corpses.has(item.serial));
    assert.ok(corpse, 'a body is laid out');
    assert.equal(
      where(s, ring.serial),
      pack.serial,
      'the insured ring is in the pack, off the body',
    );
    assert.equal(where(s, pouch.serial), corpse.serial, 'the pouch goes to the body');
    assert.equal(where(s, deeper.serial), pouch.serial, 'with the bag in it');
    assert.equal(where(s, dagger.serial), pouch.serial, 'and what was not insured');

    const after = s.restart();
    after.enter(p.serial);
    assert.equal(
      where(after, ring.serial),
      pack.serial,
      'the ring is still in the pack after a restart',
    );
    assert.equal(where(after, pouch.serial), corpse.serial, 'the pouch still on the body');
    assert.equal(where(after, dagger.serial), pouch.serial);
  });
});

describe('looting rights', () => {
  test('from Stygian Abyss 6% of the most harm earns a share; before it a quarter of the most for a creature of 200 to 999 hits', async () => {
    for (const [era, shares] of [
      ['se', 1],
      ['sa', 2],
    ] as const) {
      const s = await world(era);
      const a = s.person(1, 'A', 30, 30);
      const b = s.person(2, 'B', 31, 30);
      const orc = s.npcs.spawn('orc', { map: 0, x: 32, y: 30, z: 0 }, 0)!;
      s.scripts.being(orc).setHitsMax(500);
      s.scripts.being(orc).setHits(500);
      s.combat.damage(orc, 100, a); // 125 with the first one's bonus
      s.combat.damage(orc, 10, b); // a quarter of 125 is 31; 6% of it 7
      const rights = service<{ lootingRights(victim: Being): number[] }>(
        s,
        'corpses',
      ).lootingRights(s.scripts.being(orc));
      assert.equal(rights.length, shares, era);
      assert.equal(rights[0], a.serial, era);
    }
  });
});

describe("a creature's body", () => {
  test('lies its set time on the game clock, over a restart too', async () => {
    const s = await world('aos');
    s.scripts.setSetting('system:combat', 'creatureCorpseSeconds', 60);
    const hunter = s.person(1, 'Hunter', 30, 30);
    const orc = s.npcs.spawn('orc', { map: 0, x: 31, y: 30, z: 0 }, 0)!;
    s.combat.kill(orc, hunter);
    const corpse = s.world.items.at(0, 31, 30).find((item) => item.itemId === 0x2006);
    assert.ok(corpse, 'a body is laid out');
    s.clock.advance(30_000);
    const after = s.restart();
    after.clock.advance(29_000);
    assert.ok(after.world.items.get(corpse.serial), 'still there after 59 seconds');
    after.clock.advance(2_000);
    assert.equal(after.world.items.get(corpse.serial), undefined, 'gone after its minute');
  });
});

const MAGERY = SKILL_NAMES.indexOf('Magery');
const RECALL = 32;

describe('travel by magic', () => {
  test('no recall or gate into a raised champion spawn, nor out of it, nor a rune marked in it', async () => {
    const s = await world('aos');
    const spawns = service<{ generate(): number }>(s, 'champion-spawns');
    const magic = service<{ travelForbidden(how: string, spot: object): string | undefined }>(
      s,
      'magic',
    );
    // Deceit's spawn, on Felucca.
    const inside = { map: 0, x: 5178, y: 708, z: 20 };
    assert.equal(magic.travelForbidden('recallTo', inside), undefined, 'nothing raised yet');
    assert.ok(spawns.generate() > 0);
    assert.equal(magic.travelForbidden('recallTo', inside), 'You are not allowed to travel there.');
    assert.equal(magic.travelForbidden('gateTo', inside), 'You are not allowed to travel there.');
    assert.equal(
      magic.travelForbidden('recallFrom', inside),
      'Thy spell doth not appear to work...',
    );
    assert.equal(magic.travelForbidden('mark', inside), 'Thy spell doth not appear to work...');
    assert.equal(
      magic.travelForbidden('recallTo', { map: 0, x: 5178 - 61, y: 708, z: 20 }),
      undefined,
      'outside its reach',
    );
  });

  test('a writ of lease is a recall rune to its New Magincia plot', async () => {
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
        accountOf: (serial: number) => `account${serial}`,
        accountCreated: () => Date.now() - 400 * 86_400_000,
      },
    });
    await s.scripts.load(null);
    const m = s.person(1, 'Pat', 1000, 1000, { [MAGERY]: 100 });
    const writ = s.scripts.being(m).give('writ of lease', 1)!;
    writ.set('plot', 'SW-1');
    writ.set('facet', 0);
    const mark = service<{ travelMark(thing: Thing): { x: number; y: number } | undefined }>(
      s,
      'new-magincia',
    ).travelMark(writ)!;
    assert.ok(mark);
    const said = withLuck(0, () => s.cast(m, RECALL, s.world.items.get(writ.serial)!));
    s.clock.advance(1000);
    assert.deepEqual([m.x, m.y], [mark.x, mark.y], said.join(' / '));
  });
});

describe('slayers by era', () => {
  test('before Age of Shadows an Exorcism blade slays the daemons of its day and not a succubus; from it, both', async () => {
    for (const era of ['lbr', 'aos'] as const) {
      const s = scene();
      for (const name of ['succubus', 'daemon'])
        s.scripts.builtin(
          creature(name, { name: `a ${name}`, bodies: [9], hits: [500, 500], damage: [1, 2] }),
        );
      await world(era, s);
      const a = s.person(1, 'A', 30, 30, { [SKILL_NAMES.indexOf('Swordsmanship')]: 100 });
      const blade = s.world.items.create(0x13ff, { kind: 'equipped', parent: a.serial, layer: 1 });
      const rules = service<{ blow(a: Being, b: Being, weapon: unknown): number }>(
        s,
        'combat-rules',
      );
      const hit = (kind: string, slayer: boolean): number => {
        s.scripts.thing(blade).set('slayer', slayer ? 'exorcism' : undefined);
        const foe = s.npcs.spawn(kind, { map: 0, x: 31, y: 30, z: 0 }, 0)!;
        const dealt = withLuck(0, () =>
          rules.blow(s.scripts.being(a), s.scripts.being(foe), s.scripts.being(a).weapon),
        );
        s.scripts.engine.remove(s.scripts.being(foe));
        return dealt;
      };
      assert.ok(hit('daemon', true) > hit('daemon', false), `${era}: a daemon`);
      assert.equal(
        hit('succubus', true) > hit('succubus', false),
        era === 'aos',
        `${era}: a succubus`,
      );
    }
  });
});

describe('poisoning', () => {
  test('a poison applied costs the poisoner twenty karma', async () => {
    const s = await world('lbr');
    const POISONING = SKILL_NAMES.indexOf('Poisoning');
    const m = s.person(1, 'M', 30, 30, { [POISONING]: 100 });
    const dagger = s.give(m, DAGGER);
    const dose = s.world.items.get(s.scripts.being(m).give('poison potion', 1)!.serial)!;
    const karma = (): number =>
      service<{ karmaOf(who: Being): number }>(s, 'fame').karmaOf(s.scripts.being(m));
    const before = karma();
    s.skills.use(m, POISONING);
    s.pick(m, dose);
    s.pick(m, dagger);
    withLuck(0, () => s.clock.advance(2100));
    assert.ok(s.clilocs(m).includes(1010517), 'You apply the poison');
    assert.equal(karma(), before - 20);
  });
});

describe("Combat Training's Select Training", () => {
  test('each training keeps its own button number, 1 to 4, whichever are offered', () => {
    const sheet = trainingSheet([
      { key: 'empowerment', name: 'Empowerment', level: 1, cliloc: 1156109 },
      { key: 'as one', name: 'As One', level: 1, cliloc: 1157544 },
    ]);
    const buttons = sheet
      .canvas()
      .parts.filter((part) => 'button' in part)
      .map((part) => (part as { id?: number }).id);
    assert.deepEqual(buttons, [1, 4], 'Empowerment 1 and As One 4, as the game numbers them');
  });
});

describe('bandaging in one go', () => {
  test("the client's bandage-self key shares the action clock: one too soon after another is told to wait", async () => {
    const s = await world('aos');
    const m = s.person(1, 'M', 30, 30, { [SKILL_NAMES.indexOf('Healing')]: 100 });
    m.hits = 10;
    const bandage = s.give(m, 0x0e21, 5);
    const key = (): void => {
      const packet = Buffer.alloc(13);
      packet.writeUInt8(0xbf, 0);
      packet.writeUInt16BE(13, 1);
      packet.writeUInt16BE(0x2c, 3);
      packet.writeUInt32BE(bandage.serial, 5);
      packet.writeUInt32BE(m.serial, 9);
      s.scripts.packet(m, 0xbf, packet);
    };
    key();
    assert.ok(!s.clilocs(m).includes(500119));
    key();
    assert.equal(s.clilocs(m).at(-1), 500119, 'You must wait to perform another action.');
  });
});

describe('fields', () => {
  test('two fire fields laid on the same tiles each burn whoever stands there, each on its own clock', async () => {
    const s = await world('aos');
    const mage = s.person(1, 'Mage', 30, 30, { [MAGERY]: 100 });
    const loss = (fields: number): number => {
      const victim = s.person(10 + fields, 'V', 33, 30);
      s.scripts.being(victim).setCriminal(true);
      const before = victim.hits;
      for (let i = 0; i < fields; i++)
        layField(s.scripts.being(mage), { map: 0, x: 33, y: 30, z: 0 }, 'fire');
      s.clock.advance(1600);
      const lost = before - victim.hits;
      s.world.relocate(victim, { map: 0, x: 60, y: 60, z: 0 });
      s.clock.advance(60_000); // the fields burn out
      return lost;
    };
    const one = loss(1);
    assert.ok(one > 0, 'one field burns');
    assert.equal(loss(2), one * 2, 'two burn twice as much');
  });
});

describe('fishing', () => {
  test('a leviathan drawn up by a fabled net knows its fisher', async () => {
    const s = scene();
    s.scripts.builtin(
      creature('leviathan', {
        name: 'a leviathan',
        bodies: [77],
        hits: [500, 500],
        damage: [1, 2],
      }),
    );
    await world('aos', s);
    // Open sea all about.
    const engine = s.scripts.engine as unknown as { groundAt: (at: object) => unknown };
    engine.groundAt = () => ({ land: 0xa8, z: -5 });
    const fisher = s.person(1, 'Fisher', 30, 30);
    const net = s.scripts.being(fisher).give('fabled fishing net', 1)!;
    s.scripts.use(fisher, s.world.items.get(net.serial)!);
    withLuck(0.9, () => s.pick(fisher, { x: 33, y: 30 }));
    assert.ok(s.clilocs(fisher).includes(1010487), 'You plunge the net into the sea...');
    withLuck(0.9, () => s.clock.advance(20_000));
    const leviathan = [...s.world.mobiles.values()].find((m) => m.npc?.kind === 'leviathan');
    assert.ok(leviathan, 'a leviathan comes up');
    assert.equal(s.scripts.being(leviathan).data['fisher'], fisher.serial);
  });
});

describe('animal taming', () => {
  test('a raptor may be tamed from Time of Legends, at 107.1, two hands; before it, not at all', async () => {
    for (const era of ['sa', 'tol'] as const) {
      const s = scene();
      s.scripts.builtin(raptor);
      await world(era, s);
      const tamer = s.person(1, 'Tamer', 30, 30, { [SKILL_NAMES.indexOf('Animal Taming')]: 120 });
      const beast = s.npcs.spawn('raptor', { map: 0, x: 31, y: 30, z: 0 }, 0)!;
      assert.equal(s.scripts.being(beast).natural?.taming, 107.1);
      s.skills.use(tamer, SKILL_NAMES.indexOf('Animal Taming'));
      s.pick(tamer, beast);
      assert.equal(s.clilocs(tamer).includes(502801), era === 'sa', `${era}: You can't tame that!`);
    }
  });
});

describe('mastery primers', () => {
  test('a primer of a random skill may be made in a container (a peerless body nobody earned), from Time of Legends', async () => {
    for (const era of ['sa', 'tol'] as const) {
      const s = await world(era);
      const p = s.person(1, 'P', 30, 30);
      const bag = s.scripts.being(p).pack!.add(BAG)!;
      const made = service<{ primerInto(container: Thing): Thing | undefined }>(
        s,
        'masteries',
      ).primerInto(bag);
      assert.equal(made !== undefined, era === 'tol', era);
      if (!made) continue;
      assert.equal(made.container?.serial, bag.serial);
      assert.equal(made.kind, 'mastery primer');
      assert.ok(
        typeof made.data['mastery'] === 'string' &&
          [1, 2, 3].includes(made.data['volume'] as number),
      );
      const lines = service<{ item(thing: Thing): { cliloc: number }[] }>(s, 'tooltips').item(made);
      assert.equal(lines.filter((one) => one.cliloc === 1049643).length, 1, 'cursed, once');
      assert.ok(
        lines.some((one) => one.cliloc === 1155883),
        'Volume ~1_Level~',
      );
    }
  });
});

describe('buff icons', () => {
  test("the orange petals' icon is known by name and taken away at death", async () => {
    const s = await world('sa');
    const p = s.person(1, 'P', 30, 30);
    const icons = service<{
      show(who: Being, kind: string, options?: { seconds?: number }): void;
      shown(who: Being, kind: string): boolean;
    }>(s, 'buff-icons');
    icons.show(s.scripts.being(p), 'orange petals', { seconds: 300 });
    assert.ok(icons.shown(s.scripts.being(p), 'orange petals'));
    assert.equal(s.scripts.being(p).buffs.find((one) => one.icon === 0x44a)?.title, 1153785);
    s.combat.kill(p);
    assert.equal(icons.shown(s.scripts.being(p), 'orange petals'), false);
  });
});
