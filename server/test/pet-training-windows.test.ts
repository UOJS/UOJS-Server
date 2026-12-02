import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, test } from 'node:test';
import type { Creature } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import { answerGump } from '../src/world/interaction.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import type { PetTraining, Profile } from '../scripts/game/creatures/pet-training.ts';
import type { Pets } from '../scripts/game/creatures/pets.ts';
import { bestiary } from './support/game.ts';
import { scene } from './support/scene.ts';
import { testTerrain } from './support/terrain.ts';
import { recordWindows } from './support/window-goldens.ts';

/**
 * The windows of animal training and Animal Lore, each shown and each of its
 * buttons answered, held to the golden `pet-training-windows`: the lore
 * window of Age of Shadows to High Seas, and from Time of Legends the new
 * Animal Lore window, the real-time progress window, the confirmations (the
 * game's words and the warning of Endless Journey's slots), the Animal
 * Training menu, the training confirmation, the planning window and the
 * information window.
 */

recordWindows('pet-training-windows');

// Every roll the same each time: creatures' stats and skills as they are made.
let real: () => number;
beforeEach(() => {
  real = Math.random;
  let seed = 0x2f6b1c3d;
  Math.random = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
});
afterEach(() => {
  Math.random = real;
});

const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const TAMING = skill('Animal Taming');
const LORE = skill('Animal Lore');
const LORE_WINDOW = 0x5000 + 0x7b40;
const PROGRESS_WINDOW = 0x5000 + 0x7b41;
const CONFIRM_WINDOW = 0x5000 + 0x7b42;
const OPTIONS_WINDOW = 0x5000 + 0x7b43;
const TRAIN_WINDOW = 0x5000 + 0x7b44;
const PLAN_WINDOW = 0x5000 + 0x7b45;
const INFO_WINDOW = 0x5000 + 0x7b46;
const CLASSIC_LORE = 0x5000 + 0x7b47;

async function world(era: EraKey = 'tol') {
  const s = scene();
  const terrain = testTerrain();
  s.world.tileData = terrain.data;
  s.world.map(0).tiles = terrain.tiles;
  const wanted = new Set(['drake', 'giantspider', 'horse']);
  for (const kind of await bestiary())
    if (wanted.has(kind.key.replaceAll(' ', ''))) s.scripts.builtin(kind);
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  s.clock.advance(100);
  const engine = s.scripts.engine;
  const pets = (): Pets => s.world.services.get('pets') as unknown as Pets;
  const training = (): PetTraining =>
    s.world.services.get('pet-training') as unknown as PetTraining;
  const make = (kind: string, x: number, y = 30): Creature => {
    const made = engine.makeCreature(kind, { map: 0, x, y, z: 0 }, 0);
    assert.ok(made, kind);
    return made;
  };
  const tamer = (): Mobile => s.person(1, 'Tamer', 30, 30, { [TAMING]: 120, [LORE]: 120 });
  const tamedBy = (kind: string, master: Mobile, x = 31): Creature => {
    const pet = make(kind, x);
    pets().adopt(pet, s.scripts.being(master));
    training().tamed(pet, s.scripts.being(master));
    return pet;
  };
  const profile = (pet: Creature): Profile => {
    const p = training().profileOf(pet);
    assert.ok(p, 'it has a profile');
    return p as Profile;
  };
  const lore = (m: Mobile, pet: Creature): void => training().lore(s.scripts.being(m), pet);
  /** The layout of the last window of a kind sent to someone. */
  const layout = (m: Mobile, kind: number): string => {
    const packet = s
      .packets(m, 0xb0)
      .filter((p) => p.readUInt32BE(7) === kind)
      .at(-1);
    assert.ok(packet, `no window of kind ${kind.toString(16)} was sent`);
    return packet.subarray(21, 21 + packet.readUInt16BE(19)).toString('latin1');
  };
  const answer = (m: Mobile, kind: number, button: number): void => {
    const open = [...m.gumps].find(([, g]) => g.typeId === kind);
    assert.ok(open, `a window of kind ${kind.toString(16)} is open`);
    answerGump(m, open[0], kind, { button, switches: [], text: new Map() });
  };
  /** Presses the button at a spot of a window of a kind. */
  const press = (m: Mobile, kind: number, x: number, y: number): void => {
    const found = new RegExp(`\\{ button ${x} ${y} \\d+ \\d+ 1 0 (\\d+) \\}`).exec(layout(m, kind));
    assert.ok(found, `no button at ${x}, ${y}`);
    answer(m, kind, Number(found[1]));
  };
  /** Presses the button drawn just before the client's words of a number (a category's, a property's). */
  const pressBy = (m: Mobile, kind: number, cliloc: number): void => {
    const found = new RegExp(
      `\\{ button \\d+ \\d+ \\d+ \\d+ 1 0 (\\d+) \\}\\{ \\w+ \\d+ \\d+ \\d+ \\d+ ${cliloc} `,
    ).exec(layout(m, kind));
    assert.ok(found, `no button beside ${cliloc}`);
    answer(m, kind, Number(found[1]));
  };
  /** Closes a window of a kind, as a right-click does. */
  const close = (m: Mobile, kind: number): void => answer(m, kind, 0);
  const open = (m: Mobile, kind: number): boolean =>
    [...m.gumps.values()].some((g) => g.typeId === kind);
  return {
    s,
    training,
    make,
    tamer,
    tamedBy,
    profile,
    lore,
    layout,
    press,
    pressBy,
    close,
    open,
  };
}

describe('the lore window of Age of Shadows to High Seas', () => {
  for (const era of ['aos', 'se', 'hs'] as const)
    test(`in ${era}: five pages of a creature, closed`, async () => {
      const { s, make, close } = await world(era);
      const sage = s.person(3, 'Sage', 30, 30, { [LORE]: 100 });
      const drake = make('drake', 31);
      s.skills.use(sage, LORE);
      s.pick(sage, s.world.mobiles.get(drake.serial)!);
      close(sage, CLASSIC_LORE);
    });
});

describe("Time of Legends' Animal Lore window", () => {
  test('a wild creature: its pages and the slots it would take', async () => {
    const { s, make, lore, close } = await world();
    const m = s.person(1, 'Tamer', 30, 30, { [TAMING]: 120, [LORE]: 120 });
    lore(m, make('drake', 31));
    close(m, LORE_WINDOW);
  });

  test('a pet: Begin, its progress, the progress window, Cancel Training refused and agreed', async () => {
    const w = await world();
    const m = w.tamer();
    const drake = w.tamedBy('drake', m);
    w.lore(m, drake);
    w.press(m, LORE_WINDOW, 53, 288); // Begin Animal Training
    assert.equal(w.profile(drake).begun, true);
    w.profile(drake).progress = 42.5;
    w.lore(m, drake);
    w.press(m, LORE_WINDOW, 215, 288); // the progress window
    assert.ok(w.open(m, PROGRESS_WINDOW));
    w.close(m, PROGRESS_WINDOW);
    w.lore(m, drake);
    w.press(m, LORE_WINDOW, 250, 280); // Cancel Training Process
    w.press(m, CONFIRM_WINDOW, 235, 150); // Cancel
    assert.equal(w.profile(drake).begun, true);
    w.lore(m, drake);
    w.press(m, LORE_WINDOW, 250, 280);
    w.press(m, CONFIRM_WINDOW, 70, 150); // Yes
    assert.equal(w.profile(drake).begun, false);
    w.press(m, LORE_WINDOW, 140, 0); // close
  });

  test('the progress window with three pets in training, the one asked for first', async () => {
    const w = await world();
    const m = w.tamer();
    const pets = [w.tamedBy('drake', m, 31), w.tamedBy('drake', m, 32), w.tamedBy('drake', m, 33)];
    pets.forEach((pet, i) => {
      assert.ok(w.training().begin(pet));
      w.profile(pet).progress = [0, 0.5, 77.25][i]!;
    });
    w.lore(m, pets[1]!);
    w.press(m, LORE_WINDOW, 215, 288);
    w.press(m, PROGRESS_WINDOW, 120, 0); // close
  });

  test('Endless Journey: a pet tamed with too few slots is warned before it begins; refused, then agreed', async () => {
    const w = await world('ej');
    const m = w.tamer();
    const drake = w.tamedBy('drake', m);
    drake.setHitsMax(drake.natural!.hits![1]);
    const p = w.profile(drake);
    Object.assign(p, { slots: 1, min: 1 });
    w.lore(m, drake);
    w.press(m, LORE_WINDOW, 53, 288);
    assert.ok(w.open(m, CONFIRM_WINDOW), 'the warning');
    w.press(m, CONFIRM_WINDOW, 235, 150); // Cancel
    assert.equal(p.begun, false);
    w.press(m, LORE_WINDOW, 53, 288);
    w.press(m, CONFIRM_WINDOW, 70, 150); // Yes
    assert.equal(p.begun, true);
    assert.equal(p.slots, 2);
  });
});

describe('the Animal Training menu and what it leads to', () => {
  test('warned first; the categories; a property confirmed at each step, back, trained refused and agreed; the advancements in the lore', async () => {
    const w = await world();
    const m = w.tamer();
    const drake = w.tamedBy('drake', m);
    w.training().setProgress(drake, 100);
    w.lore(m, drake);
    w.press(m, LORE_WINDOW, 53, 305); // Pet Training Options
    w.press(m, CONFIRM_WINDOW, 235, 150); // the warning refused
    assert.ok(!w.open(m, OPTIONS_WINDOW));
    w.lore(m, drake);
    w.press(m, LORE_WINDOW, 53, 305);
    w.press(m, CONFIRM_WINDOW, 70, 150); // agreed: the menu, at the stats
    w.pressBy(m, OPTIONS_WINDOW, 1114254); // Resistances
    w.press(m, OPTIONS_WINDOW, 275, 90); // the first of them
    for (const x of [305, 325, 345, 245, 225, 205]) w.press(m, TRAIN_WINDOW, x, 375);
    w.press(m, TRAIN_WINDOW, 40, 410); // Back
    w.pressBy(m, OPTIONS_WINDOW, 3010049); // Stats
    w.press(m, OPTIONS_WINDOW, 275, 90); // strength
    w.press(m, TRAIN_WINDOW, 305, 375);
    w.press(m, TRAIN_WINDOW, 415, 410); // Train Pet
    w.press(m, CONFIRM_WINDOW, 235, 150); // Cancel: the lore and the menu again
    w.press(m, OPTIONS_WINDOW, 275, 90);
    w.press(m, TRAIN_WINDOW, 325, 375);
    w.press(m, TRAIN_WINDOW, 415, 410);
    w.press(m, CONFIRM_WINDOW, 70, 150); // Yes
    assert.ok(w.profile(drake).advancements.length > 0);
    w.pressBy(m, OPTIONS_WINDOW, 1157496); // Combat Skills
    w.press(m, OPTIONS_WINDOW, 275, 90);
    w.press(m, TRAIN_WINDOW, 305, 375);
    w.press(m, TRAIN_WINDOW, 40, 410);
    w.press(m, OPTIONS_WINDOW, 35, 490); // CANCEL
    w.lore(m, drake);
  });

  test("a spider's magical abilities and moves, with what each asks", async () => {
    const w = await world();
    const m = w.tamer();
    const spider = w.tamedBy('giantspider', m);
    w.training().setProgress(spider, 100);
    w.profile(spider).warned = true;
    w.lore(m, spider);
    w.press(m, LORE_WINDOW, 53, 305);
    w.pressBy(m, OPTIONS_WINDOW, 1157481); // Magical Abilities
    w.press(m, OPTIONS_WINDOW, 275, 90);
    w.press(m, TRAIN_WINDOW, 40, 410);
    w.pressBy(m, OPTIONS_WINDOW, 1157479); // Special Moves
    w.press(m, OPTIONS_WINDOW, 275, 90);
    w.press(m, TRAIN_WINDOW, 40, 410);
    w.close(m, OPTIONS_WINDOW);
  });

  test('planning: enabled, a property added to the plan, removed; the information window', async () => {
    const w = await world();
    const m = w.tamer();
    const drake = w.tamedBy('drake', m);
    w.training().setProgress(drake, 100);
    w.profile(drake).warned = true;
    w.lore(m, drake);
    w.press(m, LORE_WINDOW, 53, 305);
    w.press(m, OPTIONS_WINDOW, 220, 490); // PLAN
    w.press(m, PLAN_WINDOW, 275, 35); // ENABLE
    assert.equal(w.profile(drake).planning, true);
    w.press(m, OPTIONS_WINDOW, 275, 90);
    w.press(m, TRAIN_WINDOW, 325, 375);
    w.press(m, TRAIN_WINDOW, 415, 410); // Add To Plan
    w.press(m, TRAIN_WINDOW, 40, 410);
    w.press(m, OPTIONS_WINDOW, 275, 112); // the second stat
    w.press(m, TRAIN_WINDOW, 305, 375);
    w.press(m, TRAIN_WINDOW, 415, 410);
    assert.equal(w.profile(drake).plan.length, 2);
    w.press(m, PLAN_WINDOW, 25, 95); // remove the first
    assert.equal(w.profile(drake).plan.length, 1);
    w.press(m, PLAN_WINDOW, 275, 35); // DISABLE
    w.close(m, PLAN_WINDOW);
    w.press(m, TRAIN_WINDOW, 40, 410);
    w.press(m, OPTIONS_WINDOW, 410, 490); // INFO
    assert.ok(w.open(m, INFO_WINDOW));
    w.close(m, INFO_WINDOW);
    w.close(m, OPTIONS_WINDOW);
  });
});
