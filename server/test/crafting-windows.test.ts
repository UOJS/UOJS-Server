import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { creature, type Being, type Creature, type Thing } from '../src/scripting/index.ts';
import type { CraftTrade } from '../src/world/content.ts';
import type { EraKey } from '../src/world/eras.ts';
import { readGump } from '@uojs/protocol';
import { answerGump, answerPrompt } from '../src/world/interaction.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import type { ArmourRefinement } from '../scripts/game/crafting/armour-refinement.ts';
import type { Distillery } from '../scripts/game/crafting/distillery.ts';
import type { ImbuingService } from '../scripts/game/crafting/imbuing.ts';
import { scene, withLuck } from './support/scene.ts';
import { recordWindows } from './support/window-goldens.ts';

/**
 * The windows of the trades and of the smaller creature systems, each shown
 * and each of its buttons answered, held to a golden: armour refinement,
 * runic reforging, the distillery, imbuing, the trade menus, the scroll
 * binder, a pet offered and released, the stables' claim list and the
 * veterinarian's offer.
 */

recordWindows('crafting-windows');

const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const [KATANA, PLATE_CHEST, GOLD_RING, SOUL_FORGE, TONGS, ANVIL, FORGE] = [
  0x13ff, 0x1415, 0x108a, 0x4263, 0x0fbb, 0x0faf, 0x0fb1,
];

async function world(era: EraKey, more: Record<string, unknown> = {}) {
  const s = scene();
  s.scripts.builtin(
    creature('testhorse', {
      name: 'a horse',
      bodies: [0xcc],
      hits: [10, 10],
      damage: [1, 2],
    }),
  );
  s.world.content = {
    ...s.world.content,
    crafts: {
      ...s.world.content.crafts,
      Blacksmithy: {
        skill: skill('Blacksmithy'),
        chanceAtMin: 0,
        recipes: [
          {
            label: 'katana',
            graphic: KATANA,
            group: 'Swords',
            skill: [44, 94],
            needs: [{ label: 'iron ingot', graphics: [0x1bf2], amount: 8 }],
          },
          {
            label: 'platemail tunic',
            graphic: PLATE_CHEST,
            group: 'Platemail',
            skill: [25, 75],
            needs: [{ label: 'iron ingot', graphics: [0x1bf2], amount: 25 }],
          },
        ],
      },
      Tinkering: {
        skill: skill('Tinkering'),
        chanceAtMin: 0,
        recipes: [
          {
            label: 'gold ring',
            graphic: GOLD_RING,
            group: 'Jewelry',
            skill: [65, 115],
            needs: [{ label: 'iron ingot', graphics: [0x1bf2], amount: 2 }],
          },
        ],
      },
      ...more,
    } as Record<string, CraftTrade>,
    regions: [
      ...(s.world.content.regions ?? []),
      { name: 'Britain', map: 0, kind: 'town', guarded: true, rects: [[100, 100, 50, 50]] },
    ],
  } as typeof s.world.content;
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  s.clock.advance(100);
  const being = (m: Mobile): Being => s.scripts.being(m);
  const service = <T>(name: string): T => s.world.services.get(name) as unknown as T;
  const ground = (graphic: number, x: number, y: number): ItemRecord =>
    s.world.items.create(graphic, { kind: 'world', map: 0, x, y, z: 0 });
  const made = (m: Mobile, graphic: number, data: Record<string, unknown> = {}): Thing => {
    const one = s.scripts.thing(s.give(m, graphic));
    one.set('crafted', true);
    for (const [key, value] of Object.entries(data)) one.set(key, value);
    return one;
  };
  const press = (m: Mobile, button: number, switches: readonly number[] = []): void => {
    const found = [...m.gumps.entries()].at(-1);
    assert.ok(found, `${m.name} has no window open`);
    answerGump(m, found[0], found[1].typeId, { button, switches: [...switches], text: new Map() });
  };
  const open = (m: Mobile): number => m.gumps.size;
  /** The numbers of the buttons of the window last sent to someone. */
  const buttons = (m: Mobile): number[] => {
    const sent = s.packets(m, 0xb0).at(-1);
    assert.ok(sent, `${m.name} was sent no window`);
    return [...readGump(sent).layout.matchAll(/\{ button (?:-?\d+ ){6}(\d+) \}/g)].map((one) =>
      Number(one[1]),
    );
  };
  const pick = (m: Mobile, thing: Thing): void => s.pick(m, s.world.items.get(thing.serial)!);
  /** The number of the button of the window last sent to someone whose words (its line, or the client's words by number) are these. */
  const buttonFor = (m: Mobile, words: string | number): number => {
    const sent = s.packets(m, 0xb0).at(-1);
    assert.ok(sent, `${m.name} was sent no window`);
    const { layout, lines } = readGump(sent);
    const parts = [...layout.matchAll(/\{ ([^}]*) \}/g)].map((one) => one[1]!.split(' '));
    for (const [i, part] of parts.entries()) {
      if (part[0] !== 'button') continue;
      const next = parts[i + 1] ?? [];
      const said =
        next[0] === 'text'
          ? lines[Number(next[4])]
          : next[0] === 'xmfhtmltok'
            ? Number(next[8])
            : next[0]?.startsWith('xmfhtmlgump')
              ? Number(next[5])
              : undefined;
      if (said === words) return Number(part[7]);
    }
    assert.fail(`${m.name}'s window has no button for ${words}`);
  };
  /** Types a line into the speech bar someone has been asked to type into; nothing for Escape. */
  const type = (m: Mobile, text?: string): void => {
    const asked = m.promptRequest;
    assert.ok(asked, `${m.name} has not been asked to type anything`);
    answerPrompt(m, m.serial, asked.id, text !== undefined, text ?? '');
  };
  return { s, being, service, ground, made, press, open, pick, buttons, buttonFor, type };
}

describe('the classic windows of the trades', () => {
  test('armour refinement: each change chosen, refined, closed', async () => {
    const w = await world('hs');
    const m = w.s.person(1, 'Smith', 120, 120, { [skill('Blacksmithy')]: 100 });
    const p = w.being(m);
    const refinement = w.service<ArmourRefinement>('armour-refinement');
    const component = refinement.component(p.pack!, {
      kind: 'reinforcing',
      trade: 'blacksmith',
      armour: 'platemail',
      level: 2,
    })!;
    p.give('malleable alloy', 20);
    withLuck(0.99, () => w.s.scripts.use(m, w.s.world.items.get(component.serial)!));
    const made = p.pack!.contents().find((one) => one.kind === 'armour refinement')!;
    assert.ok(w.s.npcs.spawn('blacksmith', { map: 0, x: 122, y: 120, z: 0 }, 0));
    refinement.open(made, p);
    w.press(m, 100);
    w.press(m, 101);
    w.press(m, 100);
    w.press(m, 0);
    refinement.open(made, p);
    w.press(m, 1);
    w.pick(m, w.made(m, PLATE_CHEST));
    assert.equal(made.exists, false);
  });

  test('runic reforging: options, a name chosen, the help, closed', async () => {
    const w = await world('hs');
    const m = w.s.person(1, 'Smith', 30, 30, {
      [skill('Imbuing')]: 120,
      [skill('Blacksmithy')]: 100,
    });
    w.ground(SOUL_FORGE, 31, 30);
    const p = w.being(m);
    const hammer = p.give('valorite runic hammer')!;
    hammer.set('uses', 20);
    const blade = w.made(m, KATANA);
    w.s.scripts.use(m, w.s.world.items.get(hammer.serial)!);
    w.pick(m, blade);
    w.press(m, 100); // Powerful
    w.press(m, 105); // Grand Artifice
    w.press(m, 106); // Inspired Artifice
    w.press(m, 107); // Exalted Artifice
    w.press(m, 108); // Sublime Artifice
    w.press(m, 1); // the prefix
    const name = w.buttons(m).find((id) => id > 100);
    assert.ok(name !== undefined, 'a name offered');
    w.press(m, name); // the first name offered
    w.press(m, 2); // the suffix
    w.press(
      m,
      w
        .buttons(m)
        .filter((id) => id > 100)
        .at(-1)!,
    ); // the last name offered
    w.press(m, 4); // the help
    w.press(m, 0); // back to the options
    w.press(m, 0);
    assert.equal(w.open(m), 0);
  });

  test("the distillery's menu: each group, the options, closed", async () => {
    const w = await world('hs');
    const m = w.s.person(1, 'Cook', 30, 30, { [skill('Cooking')]: 100 });
    const d = w.being(m);
    const service = w.service<Distillery>('distillery');
    const piece = w.s.scripts.thing(w.ground(15800, 31, 30));
    d.give('yeast', 3);
    service.useDistillery(piece, d);
    w.press(m, 2); // water based
    w.press(m, 3); // other
    w.press(m, 1); // wheat based
    w.press(m, 0);
    service.choose(d, { liquor: 'cassis', strong: true, mark: true, label: 'Fine' });
    service.useDistillery(piece, d);
    w.press(m, 0);
    assert.equal(w.open(m), 0);
  });

  test("imbuing's windows: the menu, the properties, the confirmation, the unravelling", async () => {
    const w = await world('sa');
    const a = w.s.person(1, 'Art', 40, 30, { [skill('Imbuing')]: 120 });
    w.ground(SOUL_FORGE, 41, 30);
    const me = w.being(a);
    const ring = w.made(a, GOLD_RING);
    const imbuing = w.service<ImbuingService>('imbuing');
    imbuing.open(me);
    w.press(a, 10005); // Imbue Item
    w.pick(a, ring);
    w.press(a, 10004); // Resists
    w.press(a, 10152); // Fire Resist
    w.press(a, 10054); // >
    w.press(a, 10056); // >>>
    w.press(a, 10053); // <<<
    w.press(a, 10099); // Back
    w.press(a, 1); // CANCEL
    imbuing.open(me);
    w.press(a, 10010); // Unravel Item
    w.pick(a, w.made(a, KATANA, { properties: { luck: 100 } }));
    w.press(a, 0);
    imbuing.open(me);
    w.press(a, 10011); // Unravel Container
    const bag = w.s.scripts.thing(w.s.give(a, 0x0e76));
    w.made(a, KATANA, { properties: { luck: 100 } }).putIn(bag);
    w.pick(a, bag);
    w.press(a, 0);
    assert.equal(w.open(a), 0);
  });

  test("the veterinarian's offer: declined, and accepted too soon", async () => {
    const w = await world('sa');
    const vet = w.s.npcs.spawn('veterinarian', { map: 0, x: 40, y: 30, z: 0 }, 0)!;
    w.s.scripts.being(vet).data['cantWalk'] = true;
    const owner = w.s.person(1, 'Owner', 30, 30);
    const pets = w.service<{
      adopt(pet: Creature, master: Being): void;
      bond(pet: Being): boolean;
    }>('pets');
    for (const at of [31, 32]) {
      const pet = w.s.scripts.engine.makeCreature('testhorse', { map: 0, x: at, y: 30, z: 0 }, 0)!;
      pets.adopt(pet, w.being(owner));
      pets.bond(pet);
      pet.slay();
    }
    const step = (x: number): void => {
      w.s.world.relocate(owner, { map: 0, x, y: 30, z: 0 });
      w.s.scripts.stepped(owner);
    };
    step(38);
    w.press(owner, 2);
    step(30);
    step(38);
    w.press(owner, 1, [2]);
    assert.equal(w.open(owner), 0);
  });
});

/** A recipe of a trade as the content gives it: its group with the client's words. */
const listed = (label: string, group: string, groupCliloc: number, graphics: number[]) => ({
  label,
  graphic: KATANA,
  group,
  groupCliloc,
  skill: [0, 50],
  alsoSkills: [],
  all: false,
  needs: [{ label: graphics[0] === 0x26b4 ? 'red scales' : 'material', graphics, amount: 2 }],
});

describe('what the trade menus offer', () => {
  const armour = {
    Blacksmithy: {
      skill: skill('Blacksmithy'),
      chanceAtMin: 0,
      recipes: [
        listed('ringmail gloves', 'Ringmail', 1111704, [0x1bf2]),
        listed('chainmail coif', 'Chainmail', 1111704, [0x1bf2]),
        listed('platemail gorget', 'Platemail', 1111704, [0x1bf2]),
        listed('dragon gloves', 'Miscellaneous', 1011173, [0x26b4]),
      ],
    },
  };
  /** The things a window lists for someone, by their buttons to make them. */
  const things = (ids: readonly number[]): number =>
    ids.filter((id) => id > 0 && (id - 1) % 7 === 1).length;

  for (const era of ['lbr', 'ml', 'sa'] as const)
    test(`a smith's armour in ${era}: ${era === 'sa' ? 'one group, Metal Armor' : 'three groups by their own names'}`, async () => {
      const w = await world(era, armour);
      w.ground(ANVIL, 31, 30);
      w.ground(FORGE, 30, 32);
      const m = w.s.person(1, 'Hob', 30, 30, { [skill('Blacksmithy')]: 100 });
      w.s.scripts.use(m, w.s.give(m, TONGS));
      const groups = w.buttons(m).filter((id) => id > 0 && (id - 1) % 7 === 0).length;
      if (era === 'sa') {
        assert.equal(groups, 2);
        w.press(m, w.buttonFor(m, 1111704));
        assert.equal(things(w.buttons(m)), 3);
        return;
      }
      // Armour of a dragon's scales is of Age of Shadows on.
      assert.equal(groups, era === 'lbr' ? 3 : 4);
      assert.equal(w.buttons(m).includes(56), era !== 'lbr', 'the list of scales');
      for (const words of [1011076, 1011077, 1011078]) {
        w.press(m, w.buttonFor(m, words));
        assert.equal(things(w.buttons(m)), 1);
      }
    });

  test("a smith's second list is of scales by colour: what is chosen is what is worked", async () => {
    const w = await world('aos', armour);
    w.ground(ANVIL, 31, 30);
    w.ground(FORGE, 30, 32);
    const m = w.s.person(1, 'Hob', 30, 30, { [skill('Blacksmithy')]: 100 });
    w.s.scripts.use(m, w.s.give(m, TONGS));
    w.press(m, w.buttonFor(m, 1060875)); // RED SCALES, until another is chosen
    w.press(m, w.buttonFor(m, 1060878)); // GREEN SCALES
    assert.equal(w.being(m).data['craft scales'], 'green');
    assert.ok(w.buttonFor(m, 1060878));
    w.press(m, w.buttonFor(m, 1011173));
    w.press(m, 2); // MAKE the gloves
    assert.equal(w.s.told(m).at(-1), 'You do not have enough green scales to make that.');
  });

  for (const era of ['lbr', 'ml'] as const)
    test(`a carpenter in ${era} works no coloured metal, nor a tinker leather`, async () => {
      const w = await world(era, {
        Carpentry: {
          skill: skill('Carpentry'),
          chanceAtMin: 0,
          recipes: [
            listed('staff', 'Weapons', 1044566, [0x1bd7]),
            listed('oven', 'Add-ons', 1044290, [0x1bf2]),
          ],
        },
        Tinkering: {
          skill: skill('Tinkering'),
          chanceAtMin: 0,
          recipes: [
            listed('gears', 'Parts', 1044047, [0x1bf2]),
            listed('bola', 'Misc', 1044050, [0x1081]),
          ],
        },
      });
      const m = w.s.person(1, 'Hob', 30, 30, {
        [skill('Carpentry')]: 100,
        [skill('Tinkering')]: 100,
      });
      const p = w.being(m);
      p.data['craft metal'] = 'valorite';
      w.s.scripts.use(m, w.s.give(m, 0x1034));
      assert.equal(w.buttons(m).includes(7), era === 'ml', 'a wood to choose, from ML');
      assert.equal(w.buttons(m).includes(56), false, 'no second list');
      // The smith's valorite is not asked of a carpenter: plain iron does.
      w.s.give(m, 0x1bf2, 2);
      w.press(m, w.buttonFor(m, 1044290));
      withLuck(0, () => {
        w.press(m, 2);
        w.s.clock.advance(2600);
      });
      assert.ok(p.pack!.contents().some((one) => one.graphic === KATANA));
      w.press(m, 0);
      w.s.scripts.use(m, w.s.give(m, 0x1eb8));
      assert.ok(w.buttons(m).includes(7));
      assert.equal(w.buttons(m).includes(56), false);
    });
});

describe('the windows of the trade menus and the creatures', () => {
  test("a smith's menu: the metal chosen, a group's list, back", async () => {
    const w = await world('aos');
    w.ground(ANVIL, 31, 30);
    w.ground(FORGE, 30, 32);
    const m = w.s.person(1, 'Hob', 30, 30, { [skill('Blacksmithy')]: 100 });
    const tongs = w.s.give(m, TONGS);
    w.s.scripts.use(m, tongs);
    // The game's numbers: 1 + sort + index * 7.
    w.press(m, 7); // the metal: its page
    w.press(m, 6); // iron
    w.press(m, 1); // the first group
    w.press(m, 3); // the first thing's details
    w.press(m, 0); // BACK
    w.press(m, 0); // EXIT
    assert.equal(w.open(m), 0);
  });

  test("make last, and the maker's mark: always, never, or asked with the game's question", async () => {
    const w = await world('aos');
    w.ground(ANVIL, 31, 30);
    w.ground(FORGE, 30, 32);
    const m = w.s.person(1, 'Hob', 30, 30, { [skill('Blacksmithy')]: 100 });
    const p = w.being(m);
    w.s.give(m, 0x1bf2, 40);
    const katanas = (): Thing[] => p.pack!.contents().filter((one) => one.graphic === KATANA);
    w.s.scripts.use(m, w.s.give(m, TONGS));
    // Nothing made yet.
    w.press(m, w.buttonFor(m, 1044013)); // MAKE LAST
    assert.equal(w.s.clilocs(m).at(-1), 1044165); // You haven't made anything yet.
    // MARK ITEM, pressed, is DO NOT MARK; then PROMPT FOR MARK: kept with the character, for this trade.
    w.press(m, w.buttonFor(m, 1044017));
    assert.deepEqual(p.saved['craftMarks'], { Blacksmithy: 'do not mark' });
    w.press(m, w.buttonFor(m, 1044018));
    assert.deepEqual(p.saved['craftMarks'], { Blacksmithy: 'ask' });
    // Asked once it is made: CONTINUE marks it.
    w.press(m, w.buttonFor(m, 'Swords'));
    withLuck(0, () => {
      w.press(m, 2); // MAKE the katana, the group's first
      w.s.clock.advance(2600);
    });
    assert.equal(katanas().length, 1);
    w.press(m, 1); // CONTINUE
    assert.equal(w.s.clilocs(m).at(-1), 501808); // You mark the item.
    assert.equal(
      w.s.told(m).at(-1),
      "You create an exceptional quality item and affix your maker's mark.",
    );
    assert.deepEqual(
      [katanas()[0]?.name, katanas()[0]?.data['maker']],
      ['exceptional katana (crafted by Hob)', 'Hob'],
    );
    // MAKE LAST, from the group's list: the katana again. CANCEL leaves it unmarked.
    withLuck(0, () => {
      w.press(m, w.buttonFor(m, 1044013));
      w.s.clock.advance(2600);
    });
    w.press(m, 2); // CANCEL
    assert.equal(w.s.clilocs(m).at(-1), 501809); // Cancelled mark.
    assert.equal(w.s.told(m).at(-1), 'You create an exceptional quality item.');
    const second = katanas().find((one) => one.data['maker'] === undefined);
    assert.equal(second?.name, 'exceptional katana');
    // DO NOT MARK: none, and nothing asked.
    p.save('craftMarks', { Blacksmithy: 'do not mark' });
    withLuck(0, () => {
      w.press(m, w.buttonFor(m, 1044013));
      w.s.clock.advance(2600);
    });
    assert.equal(w.s.told(m).at(-1), 'You create an exceptional quality item.');
    assert.equal(katanas().filter((one) => one.data['maker'] === undefined).length, 2);
    // Before Stygian Abyss no number is made, and nothing counts it.
    w.press(m, 3); // the katana by itself: its details
    assert.throws(() => w.buttonFor(m, 1112623));
    w.press(m, w.buttonFor(m, 1044150)); // BACK
    w.press(m, 0);
    assert.equal(w.open(m), 0);
  });

  test('from Stygian Abyss, MAKE NUMBER, MAKE MAX and CANCEL MAKE, counted in the window', async () => {
    const w = await world('sa');
    w.ground(ANVIL, 31, 30);
    w.ground(FORGE, 30, 32);
    const m = w.s.person(1, 'Hob', 30, 30, { [skill('Blacksmithy')]: 100 });
    const p = w.being(m);
    w.s.give(m, 0x1bf2, 40);
    const katanas = (): number => p.pack!.contents().filter((one) => one.graphic === KATANA).length;
    const run = (): { done: number; total: number } | undefined =>
      p.data['craftRun'] as { done: number; total: number } | undefined;
    w.s.scripts.use(m, w.s.give(m, TONGS));
    w.press(m, w.buttonFor(m, 'Swords'));
    // MAKE NUMBER: from one to a hundred.
    w.press(m, 3); // the katana by itself: its details
    w.press(m, w.buttonFor(m, 1112623));
    assert.equal(w.s.clilocs(m).at(-1), 1112576);
    w.type(m, '101');
    assert.equal(w.s.clilocs(m).at(-1), 1112587); // Invalid entry.
    w.press(m, 3);
    w.press(m, w.buttonFor(m, 1112623));
    w.type(m);
    assert.equal(w.s.clilocs(m).at(-1), 501806); // Request cancelled.
    w.press(m, 3);
    w.press(m, w.buttonFor(m, 1112623));
    withLuck(0.99, () => {
      w.type(m, '3');
      assert.deepEqual(run(), {
        trade: 'Blacksmithy',
        label: 'katana',
        group: 'Swords',
        done: 0,
        total: 3,
      });
      // The first is begun after as long as one takes and a second more, and the window counts it.
      w.s.clock.advance(3600);
      w.s.clock.advance(2600);
      assert.equal(katanas(), 1);
      assert.equal(run()?.done, 1);
      // While it goes on, nothing but CANCEL MAKE is answered.
      w.press(m, w.buttonFor(m, 1044013));
      assert.equal(p.data['crafting'], undefined);
      for (let i = 0; i < 4; i++) w.s.clock.advance(1000);
      for (let i = 0; i < 4; i++) w.s.clock.advance(1000);
    });
    assert.equal(katanas(), 3);
    assert.equal(run(), undefined);
    assert.equal(w.s.events.filter((e) => e.type === 'craft.made').length, 3);
    // MAKE MAX: until the ingots run out (two more of the sixteen left).
    w.press(m, 3);
    withLuck(0.99, () => {
      w.press(m, w.buttonFor(m, 1112624));
      assert.equal(run()?.total, 9999);
      for (let i = 0; i < 20; i++) w.s.clock.advance(1000);
    });
    assert.equal(katanas(), 5);
    assert.equal(run(), undefined);
    assert.equal(w.s.told(m).at(-1), 'You do not have enough iron ingot to make that.');
    // CANCEL MAKE stops it; a smith who walks from the anvil and forge stops it too.
    w.s.give(m, 0x1bf2, 40);
    w.press(m, 3);
    withLuck(0.99, () => {
      w.press(m, w.buttonFor(m, 1112624));
      w.s.clock.advance(3600);
      w.s.clock.advance(2600);
      assert.equal(katanas(), 6);
      w.press(m, w.buttonFor(m, 1112698)); // CANCEL MAKE
      assert.equal(run(), undefined);
      for (let i = 0; i < 10; i++) w.s.clock.advance(1000);
      assert.equal(katanas(), 6);
      w.press(m, 3);
      w.press(m, w.buttonFor(m, 1112624));
      w.s.clock.advance(3600);
      w.s.clock.advance(2600);
      assert.equal(katanas(), 7);
      w.s.world.relocate(m, { map: 0, x: 40, y: 40, z: 0 });
      for (let i = 0; i < 10; i++) w.s.clock.advance(1000);
    });
    assert.equal(katanas(), 7);
    assert.equal(run(), undefined);
    assert.equal(w.s.told(m).at(-1), 'You must be near an anvil and a forge to smith items.');
    w.press(m, 0);
    assert.equal(w.open(m), 0);
  });

  test('a scroll binder bound past five is asked first', async () => {
    const w = await world('sa');
    const m = w.s.person(1, 'Scribe', 30, 30);
    const p = w.being(m);
    const binder = p.give('scroll binder')!;
    binder.set('binds', 'transcendence');
    binder.set('skill', 'Magery');
    binder.set('has', 4.5);
    binder.set('needed', 5);
    const scroll = (): Thing => {
      const one = p.give('scroll of transcendence')!;
      one.set('skill', 'Magery');
      one.set('value', 1);
      return one;
    };
    const first = scroll();
    w.s.scripts.use(m, w.s.world.items.get(binder.serial)!);
    w.pick(m, first);
    w.press(m, 0);
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(first.exists, true);
    w.s.scripts.use(m, w.s.world.items.get(binder.serial)!);
    w.pick(m, first);
    w.press(m, 1);
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(first.exists, false);
  });

  test('a pet offered to another, and a bonded pet released after asking', async () => {
    const w = await world('aos');
    const owner = w.s.person(1, 'Owner', 30, 30, { [skill('Animal Taming')]: 100 });
    const other = w.s.person(2, 'Other', 31, 30, { [skill('Animal Taming')]: 100 });
    const pets = w.service<{
      adopt(pet: Creature, master: Being): void;
      bond(pet: Being): boolean;
      transfer(pet: Creature, from: Being, to: Being): void;
    }>('pets');
    const horse = (): Creature => {
      const pet = w.s.scripts.engine.makeCreature('testhorse', { map: 0, x: 30, y: 31, z: 0 }, 0)!;
      pets.adopt(pet, w.being(owner));
      return pet;
    };
    const given = horse();
    pets.transfer(given, w.being(owner), w.being(other));
    w.press(other, 2); // No
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(given.masterSerial, owner.serial);
    pets.transfer(given, w.being(owner), w.being(other));
    w.press(other, 1); // Yes
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(given.masterSerial, other.serial);
    const kept = horse();
    pets.bond(kept);
    w.s.say(owner, 'a horse release');
    w.press(owner, 2); // Keep it
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(kept.gone, false);
    w.s.say(owner, 'a horse release');
    w.press(owner, 1); // Release it
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(kept.masterSerial, undefined);
  });

  test("the stables' list of pets to claim, when the one named is not there", async () => {
    const w = await world('aos');
    assert.ok(w.s.npcs.spawn('animaltrainer', { map: 0, x: 32, y: 30, z: 0 }, 0));
    const owner = w.s.person(1, 'Owner', 30, 30, { [skill('Animal Taming')]: 100 });
    const pets = w.service<{
      adopt(pet: Creature, master: Being): void;
      board(pet: Creature, master: { readonly serial: number }): number;
    }>('pets');
    for (const y of [31, 32]) {
      const pet = w.s.scripts.engine.makeCreature('testhorse', { map: 0, x: 30, y, z: 0 }, 0)!;
      pets.adopt(pet, w.being(owner));
      pets.board(pet, owner);
    }
    w.s.say(owner, 'claim nobody');
    w.press(owner, 0);
    w.s.say(owner, 'claim nobody');
    w.press(owner, 1);
    assert.equal(w.open(owner), 0);
  });
});
