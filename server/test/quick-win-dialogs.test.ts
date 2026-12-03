import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Thing } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import { answerGump } from '../src/world/interaction.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { sanctifySheet } from '../scripts/game/skills/bandaging.ts';
import { scene } from './support/scene.ts';
import { recordWindows } from './support/window-goldens.ts';

recordWindows('quick-win-dialogs');

/**
 * The first wave's windows laid out anew on the window library, each shown
 * and answered as the client would: a shrine's offer of life and its menu, a
 * dye tub's own colours, an SOS read, and a pet's resurrection to sanctify.
 * What each does is as it was; how each looks is the library's.
 */

const DYES = 0x0fa9;
const TUB = 0x0fab;

async function world(era: EraKey = 'aos') {
  const s = scene();
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const being = (m: Mobile): Being => s.scripts.being(m);
  const thing = (serial: number): Thing => s.scripts.thing(s.world.items.get(serial)!);
  /** Presses a button of the last window open, by the number the client is told it. */
  const press = (m: Mobile, button: number): void => {
    const [serial, open] = [...m.gumps.entries()].at(-1) ?? [];
    assert.ok(serial !== undefined && open, `${m.name} has no window open`);
    answerGump(m, serial, open.typeId, { button, switches: [], text: new Map() });
  };
  /** The words of the last window someone was sent. */
  const lines = (m: Mobile): string =>
    [...s.packets(m, 0xb0), ...s.packets(m, 0xdd)]
      .at(-1)
      ?.toString('latin1')
      .replaceAll(String.fromCharCode(0), '') ?? '';
  return { s, being, thing, press, lines };
}

describe("the first wave's windows laid out anew", () => {
  test("a ghost at a shrine's ankh is offered life, and takes it", async () => {
    const { s, being, press } = await world();
    const ankh = s.scripts.createItem('ankh', { kind: 'world', map: 0, x: 31, y: 30, z: 0 })!;
    const ghost = s.person(1, 'Ghost', 30, 30);
    s.combat.kill(ghost);
    assert.equal(being(ghost).dead, true);
    s.scripts.use(ghost, ankh);
    // CANCEL first (the client's resurrection window numbers it 0): still a ghost.
    press(ghost, 0);
    assert.equal(being(ghost).dead, true);
    s.scripts.use(ghost, ankh);
    press(ghost, 1); // Continue
    assert.equal(being(ghost).dead, false, 'alive again');
  });

  test('from Age of Shadows, a living player at an ankh locks their karma there, from its menu', async () => {
    const { s, being } = await world();
    const ankh = s.scripts.createItem('ankh', { kind: 'world', map: 0, x: 31, y: 30, z: 0 })!;
    const pilgrim = s.person(1, 'Pilgrim', 30, 30);
    const fame = s.world.services.get('fame') as unknown as {
      karmaLocked(who: Being): boolean;
    };
    const shrines = s.world.services.get('shrines') as unknown as {
      thingMenu(viewer: Being, thing: unknown): { cliloc: number; run(): void }[];
    };
    const menu = () => shrines.thingMenu(being(pilgrim), s.scripts.thing(ankh));
    // Used, it shows the living no window: what it offers them is on its menu, as in the game.
    s.scripts.use(pilgrim, ankh);
    assert.equal(pilgrim.gumps.size, 0);
    menu()
      .find((entry) => entry.cliloc === 3006196)!
      .run(); // Lock Karma
    assert.equal(fame.karmaLocked(being(pilgrim)), true);
    menu()
      .find((entry) => entry.cliloc === 3006197)!
      .run(); // Unlock Karma
    assert.equal(fame.karmaLocked(being(pilgrim)), false);
  });

  test('dyes used on a leather dye tub: its own colours, over pages, the one chosen taken', async () => {
    const { s, thing, press } = await world();
    const dyer = s.person(1, 'Dyer', 30, 30);
    const tub = s.scripts.createItem('leather dye tub', {
      kind: 'container',
      parent: s.world.items.equippedOn(1, 21)!.serial,
      x: 1,
      y: 1,
    })!;
    s.scripts.use(dyer, s.give(dyer, DYES));
    s.pick(dyer, tub);
    // The first colour, Dull Copper's first.
    press(dyer, 1);
    assert.equal(thing(tub.serial).hue, 2419);
    assert.equal(s.world.items.get(tub.serial)?.itemId, TUB);
  });

  test("an SOS read: the passenger's words and the ship's last place", async () => {
    const { s, being, lines } = await world('aos');
    const sailor = s.person(1, 'Sailor', 30, 30);
    const sos = being(sailor).give('sos', 1)!;
    sos.set('target', { map: 0, x: 1500, y: 1700 });
    s.scripts.use(sailor, s.world.items.get(sos.serial)!);
    assert.match(lines(sailor), /sinking ship/);
  });

  test("a pet's resurrection to sanctify: OKAY agrees, CANCEL does not", async () => {
    const { s, being, press } = await world('aos');
    const master = s.person(1, 'Master', 30, 30);
    const answers: boolean[] = [];
    for (const button of [1, 2]) {
      sanctifySheet('Rex the hound').showThen(being(master), (answer) =>
        answers.push(answer?.pressed === true),
      );
      press(master, button);
    }
    assert.deepEqual(answers, [true, false]);
  });
});
