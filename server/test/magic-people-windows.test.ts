import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Creature } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import { answerGump } from '../src/world/interaction.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { BOOK_OF_NINJITSU, MYSTICISM_BOOK, withSpells } from '../src/world/spellbook.ts';
import { bestiary } from './support/game.ts';
import { scene, withLuck } from './support/scene.ts';
import { testTerrain } from './support/terrain.ts';
import { recordWindows } from './support/window-goldens.ts';

recordWindows('magic-people-windows');

/**
 * The windows of magic, masteries and the world's people, as a player is
 * shown them and answers them: Animal Form's and Polymorph's selection
 * grids (and Polymorph's list before Samurai Empire), Mysticism's Select
 * Enchant and Spell Trigger, the shrine's tithing, Switch Mastery, Body
 * Guard's offer and Combat Training's Select Training, the hair stylist's
 * windows, hair dye and the restyling deed, the Loyalty Ratings, the town
 * criers' news and the Sphynx's offer. Each is held to the golden
 * `goldens/windows/magic-people-windows.txt`, so the windows the game keeps
 * as it always sent them are proved sent so still.
 */

const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const GOLD = 0x0eed;
const KATANA = 0x13ff;

async function world(era?: EraKey, kinds: readonly string[] = []) {
  const s = scene();
  const terrain = testTerrain();
  s.world.tileData = terrain.data;
  s.world.map(0).tiles = terrain.tiles;
  if (kinds.length)
    for (const kind of await bestiary()) if (kinds.includes(kind.key)) s.scripts.builtin(kind);
  if (era) s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const being = (m: Mobile): Creature => s.scripts.being(m);
  const service = <T>(name: string): T => s.world.services.get(name) as unknown as T;
  /** Answers the last window someone has open: a button counted from 1, the boxes ticked, what was typed. */
  const press = (
    m: Mobile,
    button: number,
    switches: number[] = [],
    text: Record<number, string> = {},
  ): void => {
    const [serial, open] = [...m.gumps.entries()].at(-1) ?? [];
    assert.ok(serial !== undefined && open, `${m.name} has no window open`);
    answerGump(m, serial, open.typeId, {
      button,
      switches,
      text: new Map(Object.entries(text).map(([k, v]) => [Number(k), v])),
    });
  };
  const settle = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));
  return { s, being, service, press, settle };
}

describe('the selection grids', () => {
  test("Animal Form's window: the forms a ninja's skill reaches, ten to a page; one chosen, Cancel", async () => {
    const { s, being, press } = await world('se');
    const ninja = s.person(1, 'Ninja', 30, 30, { [skill('Ninjitsu')]: 100 });
    ninja.mana = ninja.manaMax = 100;
    s.give(ninja, BOOK_OF_NINJITSU);
    const cast = (): void =>
      withLuck(0, () => {
        s.clock.advance(3000);
        s.magic.cast(ninja, 503);
        s.clock.advance(1000);
      });
    cast();
    press(ninja, 1); // Cancel
    cast();
    withLuck(0, () => press(ninja, 2)); // the kirin
    s.clock.advance(1000);
    assert.notEqual(being(ninja).body, 400, 'in the form');
    // A ninja of less skill is offered fewer.
    const pupil = s.person(2, 'Pupil', 32, 30, { [skill('Ninjitsu')]: 45 });
    pupil.mana = pupil.manaMax = 100;
    s.give(pupil, BOOK_OF_NINJITSU);
    withLuck(0, () => {
      s.clock.advance(3000);
      s.magic.cast(pupil, 503);
      s.clock.advance(1000);
    });
    assert.ok(pupil.gumps.size > 0, 'the forms');
  });

  test("Polymorph's window from Samurai Empire, and its list before", async () => {
    for (const era of ['se', 'lbr'] as const) {
      const { s, press } = await world(era);
      const mage = s.person(1, 'Mage', 30, 30, { [skill('Magery')]: 100 });
      s.clock.advance(2000);
      s.magic.cast(mage, 56);
      press(mage, 0);
      s.clock.advance(2000);
      s.magic.cast(mage, 56);
      press(mage, 2);
      withLuck(0, () => s.clock.advance(3000));
      assert.equal(mage.body, era === 'se' ? 0xd0 : 0xd9, `${era}: the shape chosen`);
    }
  });
});

describe("Mysticism's windows", () => {
  async function mysticWorld() {
    const w = await world('sa');
    const m = w.s.person(1, 'Mystic', 30, 30, {
      [skill('Mysticism')]: 120,
      [skill('Focus')]: 120,
    });
    const pack = w.s.world.items.equippedOn(m.serial, 21)!;
    const book = w.s.world.items.create(MYSTICISM_BOOK, {
      kind: 'container',
      parent: pack.serial,
      x: 1,
      y: 1,
    });
    w.s.world.items.setData(book, withSpells(0xffffn));
    for (const reagent of [0x0f7e, 0x0f81, 0x0f80, 0x4077]) w.s.give(m, reagent, 20);
    m.mana = m.manaMax;
    return { ...w, m };
  }

  test('Select Enchant: a hit spell for the weapon in hand, or none', async () => {
    const { s, m, press } = await mysticWorld();
    s.world.items.create(KATANA, { kind: 'equipped', parent: m.serial, layer: 1 });
    s.clock.advance(5000);
    s.magic.cast(m, 681);
    withLuck(0, () => {
      press(m, 1); // Hit Lightning
      s.clock.advance(2000);
    });
    assert.ok(s.scripts.being(m).data['laid enchant'], 'enchanted');
  });

  test('Select Enchant closes itself after thirty seconds unanswered', async () => {
    const { s, m } = await mysticWorld();
    s.world.items.create(KATANA, { kind: 'equipped', parent: m.serial, layer: 1 });
    s.clock.advance(5000);
    s.magic.cast(m, 681);
    assert.equal(m.gumps.size, 1);
    s.clock.advance(31_000);
    assert.equal(m.gumps.size, 0, 'taken away');
    assert.ok(s.clilocs(m).includes(1080132), 'You decide not to enchant your weapon.');
  });

  test('Spell Trigger: every spell the power reaches, over two pages; one chosen makes a stone', async () => {
    const { s, m, press } = await mysticWorld();
    s.clock.advance(5000);
    m.mana = 200;
    withLuck(0, () => {
      s.magic.cast(m, 686);
      s.clock.advance(2400);
    });
    withLuck(0, () => press(m, 100)); // Nether Bolt
    assert.ok(s.clilocs(m).includes(1080165), 'A Spell Stone appears in your backpack');
  });
});

describe("the shrine's tithing", () => {
  test('a hundred more, all, a hundred less, none, then tithed', async () => {
    const { s, service, press, settle } = await world('aos');
    const paladin = s.person(1, 'Paladin', 30, 30);
    s.give(paladin, GOLD, 250);
    const done = service<{ tithe(who: Being): Promise<void> }>('chivalry').tithe(
      s.scripts.being(paladin),
    );
    for (const button of [3, 4, 2, 1, 3, 5]) {
      await settle();
      press(paladin, button);
    }
    await settle();
    await done;
    assert.equal(s.scripts.being(paladin).saved['tithing'], 100);
  });
});

describe('the masteries', () => {
  async function masters() {
    const w = await world('tol', ['rabbit']);
    const master = (serial: number, mastery: string, skills: Record<number, number>) => {
      const m = w.s.person(serial, `M${serial}`, 30 + serial, 30, skills);
      w.being(m).give('book of masteries');
      w.being(m).setBaseStat('int', 200);
      w.being(m).recomputeStats();
      m.mana = m.manaMax;
      w.service<{ learn(who: Being, skill: string, level: number, by?: string): void }>(
        'masteries',
      ).learn(w.being(m), mastery, 3, 'a test');
      return m;
    };
    return { ...w, master };
  }

  test('Switch Mastery: those learnt, each with its level, the one in force in red', async () => {
    const { s, being, service, press, master } = await masters();
    const m = master(1, 'Fencing', { [skill('Fencing')]: 100, [skill('Archery')]: 100 });
    service<{ learn(who: Being, skill: string, level: number): void }>('masteries').learn(
      being(m),
      'Archery',
      2,
    );
    const book = being(m)
      .pack!.contents()
      .find((one) => one.kind === 'book of masteries')!;
    const menu = service<{
      thingMenu(v: Being, t: unknown): { run(): void }[];
    }>('masteries').thingMenu(being(m), book);
    menu[0]!.run();
    press(m, 1);
    s.clock.advance(601_000);
    menu[0]!.run();
    press(m, 0);
  });

  test("Body Guard's offer to a player, refused and taken; Combat Training's Select Training", async () => {
    const { s, being, service, press, master } = await masters();
    const arts = service<{ begin(who: Being, spell: number, aim: { being?: Being }): void }>(
      'mastery-abilities',
    );
    const guard = master(1, 'Parrying', {
      [skill('Parrying')]: 120,
      [skill('Swordsmanship')]: 120,
    });
    const friend = s.person(2, 'Friend', 33, 30);
    arts.begin(being(guard), 735, { being: being(friend) });
    press(friend, 1, [2]); // No thanks
    assert.ok(s.clilocs(friend).includes(1049453), 'declined');
    arts.begin(being(guard), 735, { being: being(friend) });
    press(friend, 1, [1]);
    // Combat Training, at the second level: Empowerment and Berserk.
    const tamer = master(3, 'Animal Taming', {
      [skill('Animal Taming')]: 120,
      [skill('Animal Lore')]: 120,
    });
    const pet = s.scripts.engine.makeCreature('rabbit', { map: 0, x: 34, y: 31, z: 0 }, 0)!;
    service<{ adopt(p: Creature, m: Being): void }>('pets').adopt(pet, being(tamer));
    withLuck(0, () => arts.begin(being(tamer), 744, { being: pet }));
    press(tamer, 2);
    withLuck(0, () => arts.begin(being(tamer), 744, { being: pet }));
    press(tamer, 0);
    assert.ok(s.clilocs(tamer).includes(1156110), 'Your ability was canceled.');
  });
});

describe("the hair stylist's windows, hair dye and the restyling deed", () => {
  test('the services, a new style, a new beard, the colours; the dye and the deed', async () => {
    const { s, being, press } = await world();
    const stylist = s.scripts.engine.makeCreature(
      'customhairstylist',
      { map: 0, x: 30, y: 30, z: 0 },
      0,
    )!;
    const customer = s.person(1, 'Customer', 31, 30);
    being(customer).dress(0x203b, 11, { hue: 1102 });
    being(customer).bankBox.add(GOLD, 2_000_000);
    s.say(customer, 'vendor buy');
    press(customer, 1); // New Hair
    press(customer, 1, [4]); // Long
    s.say(customer, 'vendor buy');
    press(customer, 2); // New Beard
    press(customer, 1, [2]);
    s.say(customer, 'vendor buy');
    press(customer, 4); // Bright Hair Dye
    press(customer, 1, [17]); // its third range's second shade, in the one colour window
    s.say(customer, 'vendor buy');
    press(customer, 3); // Normal Hair Dye
    press(customer, 0);
    void stylist;
    const dye = s.give(customer, 0x0eff, 1);
    s.scripts.use(customer, dye);
    press(customer, 0); // Cancel
    const deed = being(customer).give('hair restyling deed', 1)!;
    s.scripts.use(customer, s.world.items.get(deed.serial)!);
    press(customer, 6); // Mohawk
    assert.equal(deed.exists, false);
    // A woman is offered no beard.
    const lady = s.person(2, 'Lady', 31, 31);
    lady.female = true;
    being(lady).bankBox.add(GOLD, 60_000);
    s.say(lady, 'vendor buy');
    press(lady, 0);
    const another = being(lady).give('hair restyling deed', 1)!;
    s.scripts.use(lady, s.world.items.get(another.serial)!);
    press(lady, 1); // Cancel
  });
});

describe('Loyalty Ratings, the town criers, the Sphynx', () => {
  test("the Gargoyle Queen's Loyalty Ratings, its gem to City Loyalty", async () => {
    const { s, press } = await world('hs');
    const garg = s.person(1, 'Garg', 30, 30);
    assert.equal(s.scripts.command(garg, '[loyalty'), true);
    press(garg, 1);
    assert.ok(garg.gumps.size > 0, 'City Loyalty');
  });

  test('before Stygian Abyss, [loyalty says it comes with it, and opens nothing', async () => {
    const { s } = await world('ml');
    const elf = s.person(1, 'Elf', 30, 30);
    assert.equal(s.scripts.command(elf, '[loyalty'), true);
    assert.equal(s.told(elf).at(-1), "The Gargoyle Queen's loyalty comes with Stygian Abyss.");
    assert.equal(elf.gumps.size, 0);
  });

  test('[towncriers: the news, a piece written, changed, taken away', async () => {
    const { s, press } = await world();
    const gm = s.person(1, 'Staff', 30, 30);
    gm.accessLevel = 2;
    assert.equal(s.scripts.command(gm, '[towncriers'), true);
    press(gm, 1); // New message
    press(gm, 1, [], { 1: '0:30:00', 2: 'Hear the news', 3: 'from staff' }); // Set
    press(gm, 2); // Change #1
    press(gm, 1, [], { 1: 'soon' }); // Set: not a time
    press(gm, 2); // Change #1
    press(gm, 1, [], { 1: '1:00:00' }); // every line empty: taken away
    const criers = s.world.services.get('town-criers') as unknown as { news(): unknown[] };
    assert.deepEqual(criers.news(), []);
  });

  test("the Sphynx's offer: declined, then paid for", async () => {
    const { s, being, press } = await world('aos', ['sphynx']);
    const sphynx = s.scripts.engine.makeCreature('sphynx', { map: 0, x: 30, y: 30, z: 0 }, 0)!;
    const seeker = s.person(1, 'Seeker', 31, 30);
    const fortunes = s.world.services.get('sphynx') as unknown as {
      menu(viewer: Being, target: Being): { run(): void }[];
    };
    fortunes.menu(being(seeker), sphynx)[0]!.run();
    press(seeker, 2, [0]); // OKAY, No thanks
    assert.ok(s.clilocs(seeker).includes(1061007), 'You decide against having your fortune told.');
    s.give(seeker, GOLD, 5000);
    fortunes.menu(being(seeker), sphynx)[0]!.run();
    withLuck(0, () => press(seeker, 2, [1])); // OKAY, Pay
    assert.equal(being(seeker).gold, 0);
  });
});
