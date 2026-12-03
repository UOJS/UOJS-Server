import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Creature, Thing } from '../src/scripting/index.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { drop, lift } from '../src/world/inventory.ts';
import { answerGump } from '../src/world/interaction.ts';
import { HouseSystem } from '../src/world/houses.ts';
import { MultiData } from '../src/world/multis.ts';
import { bestiary } from './support/game.ts';
import { scene } from './support/scene.ts';
import { buildMultiFiles } from './support/terrain.ts';
import { recordWindows } from './support/window-goldens.ts';

recordWindows('w5c-confirms');

/**
 * The small questions moved onto the window library and laid out anew, each
 * shown and answered as the client would: an egg's shell broken or not, the
 * chickens to claim from a coop, Chyloth's ferry offered to the payer's
 * party, Doom's exit gate, and Sutek's recipe begun.
 */

/** The last window someone has open. */
const open = (who: Mobile) => [...who.gumps.entries()].at(-1);
/** Presses a button of the last window open. */
const press = (who: Mobile, button: number, switches: number[] = []): void => {
  const found = open(who);
  assert.ok(found, `${who.name} has no window open`);
  answerGump(who, found[0], found[1].typeId, { button, switches, text: new Map() });
};
/** Closes the last window open, as a right-click does. */
const close = (who: Mobile): void => press(who, 0);

describe('the battle chickens', () => {
  async function farm() {
    const s = scene();
    const { index, data } = buildMultiFiles();
    s.world.multis = MultiData.parse(index, data);
    for (const kind of await bestiary())
      if (['chicken', 'chickenlizard', 'battlechickenlizard'].includes(kind.key))
        s.scripts.builtin(kind);
    s.world.setEra('sa', { by: 'a test', backup: null });
    s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
    await s.scripts.load(null);
    s.clock.advance(50);
    assert.deepEqual(s.scripts.errors, []);
    return s;
  }

  test("an egg's shell: not ready (it crumbles), CANCEL, and broken", async () => {
    const s = await farm();
    const who = s.person(1, 'Breeder', 30, 30);
    const egg = s.scripts.being(who).give('chicken lizard egg')!;
    s.scripts.use(who, s.world.items.get(egg.serial)!);
    press(who, 2); // CANCEL
    assert.ok(egg.exists, 'kept');
    s.scripts.use(who, s.world.items.get(egg.serial)!);
    press(who, 1); // Break the shell
    assert.equal(egg.exists, false, 'crumbled');
    assert.ok(s.clilocs(who).includes(1112447));
  });

  test('claim said with more words: the chickens kept, one picked and taken out', async () => {
    const s = await farm();
    const chickens = s.world.services.get('battle-chickens') as unknown as {
      cooped(coop: Thing): readonly unknown[];
      thingMenu(viewer: Being, thing: Thing): { run(): void }[];
    };
    const pets = s.world.services.get('pets') as unknown as {
      adopt(pet: Creature, master: Being): void;
    };
    const owner = s.person(1, 'Owner', 40, 46);
    const being = s.scripts.being(owner);
    const deed = being.give('stone-and-plaster house deed', 1)!;
    s.scripts.use(owner, s.world.items.get(deed.serial)!);
    s.pick(owner, { x: 40, y: 44 });
    s.world.relocate(owner, { x: 40, y: 40, z: 0 });
    const coop = being.give('chicken coop')!;
    coop.place({ map: 0, x: 41, y: 40, z: 0 });
    s.scripts.heard(owner, 'I wish to lock this down');
    s.pick(owner, s.world.items.get(coop.serial)!);
    for (const kind of ['chickenlizard', 'battlechickenlizard']) {
      const hen = s.npcs.spawn(kind, { map: 0, x: 39, y: 40, z: 0 }, 0)!;
      pets.adopt(s.scripts.being(hen) as Creature, being);
      chickens.thingMenu(being, coop)[0]!.run();
      s.pick(owner, hen);
    }
    assert.equal(chickens.cooped(coop).length, 2);
    s.say(owner, 'claim my chickens');
    close(owner);
    assert.equal(chickens.cooped(coop).length, 2, 'closed: none taken');
    s.say(owner, 'claim my chickens');
    press(owner, 2); // the second
    assert.equal(chickens.cooped(coop).length, 1);
    assert.equal(s.clilocs(owner).at(-1), 1042559, 'Here you go');
  });
});

describe('Doom', () => {
  async function malas() {
    const s = scene();
    s.world.maps.set(3, {
      id: 3,
      name: 'Malas',
      fileIndex: 3,
      width: 2560,
      height: 2048,
      trammelRules: true,
      since: 'aos',
      tiles: undefined,
    });
    s.world.setEra('aos', { by: 'a test', backup: null });
    await s.scripts.load(null);
    const doom = s.world.services.get('doom') as unknown as {
      generate(): number;
      useExitGate(gate: Thing, by: Being): void;
    };
    assert.ok(doom.generate() > 0, 'raised');
    const built = () => s.world.scriptData.get('doom')?.get('built') as { things: number[] };
    const at = (who: Mobile, x: number, y: number, z = -1): void =>
      s.world.relocate(who, { x, y, z, map: 3 });
    return { s, doom, built, at };
  }

  test("Chyloth paid: the payer's party in Doom asked to cross, one declining and one coming", async () => {
    const { s, built, at } = await malas();
    const bell = built()
      .things.map((serial) => s.world.items.get(serial)!)
      .find((item) => item.itemId === 0x091a)!;
    const rider = s.person(1, 'Rider', 30, 30);
    const stays = s.person(2, 'Stays', 30, 30);
    const comes = s.person(3, 'Comes', 30, 30);
    for (const who of [rider, stays, comes]) at(who, 417, 247, 23);
    const party = (sub: number, ...rest: number[]): Buffer => {
      const body = [0x00, 0x06, sub, ...rest];
      return Buffer.from([0xbf, (body.length + 3) >> 8, (body.length + 3) & 0xff, ...body]);
    };
    const u32 = (n: number): number[] => [
      (n >>> 24) & 0xff,
      (n >>> 16) & 0xff,
      (n >>> 8) & 0xff,
      n & 0xff,
    ];
    for (const mate of [stays, comes]) {
      s.scripts.packet(rider, 0xbf, party(0x01));
      s.pick(rider, mate);
      s.scripts.packet(mate, 0xbf, party(0x08, ...u32(rider.serial)));
    }
    s.scripts.use(rider, bell);
    s.clock.advance(8_100);
    const chyloth = s.world.mobilesInRange(3, 417, 246, 2).find((m) => m.npc)!;
    assert.ok(chyloth, 'the ferryman has come');
    const skull: ItemRecord = s.world.items.get(
      s.scripts.being(rider).give('golden skull', 1)!.serial,
    )!;
    lift(s.world, rider, skull.serial, skull.amount);
    drop(s.world, rider, skull.serial, 0, 0, 0, chyloth.serial);
    s.clock.advance(4_100);
    assert.deepEqual([rider.x, rider.y], [408, 251], 'across Lake Mortis');
    press(stays, 2, [0]); // OK, with No thanks, I would rather stay here.
    assert.ok(s.clilocs(rider).includes(1050053), 'declined');
    assert.ok(s.clilocs(stays).includes(1050052), 'You have declined their invitation.');
    press(comes, 2, [1]); // OK, with Yes, let's go!
    assert.ok(s.clilocs(rider).includes(1050054), 'accepted');
    assert.deepEqual([comes.x, comes.y], [408, 251]);
  });

  test('the exit gate: CANCEL, then OKAY and out', async () => {
    const { s, doom, at } = await malas();
    const who = s.person(1, 'Leaver', 30, 30);
    at(who, 400, 300, 0);
    const gate = s.scripts.being(who).give('golden skull', 1)!;
    gate.place({ map: 3, x: 401, y: 300, z: 0 });
    doom.useExitGate(gate, s.scripts.being(who));
    press(who, 0); // CANCEL
    assert.deepEqual([who.x, who.y], [400, 300]);
    doom.useExitGate(gate, s.scripts.being(who));
    press(who, 1); // OKAY
    assert.notDeepEqual([who.x, who.y], [400, 300], 'out of Doom');
  });
});

describe("Sutek's mechanism", () => {
  test('the recipe begun only once OK is pressed', async () => {
    const s = scene();
    s.world.setEra('sa', { by: 'a test', backup: null });
    await s.scripts.load(null);
    const who = s.person(1, 'Tinker', 30, 30);
    const mechanism = s.scripts.being(who).give('clockwork mechanism')!;
    s.scripts.use(who, s.world.items.get(mechanism.serial)!);
    await Promise.resolve();
    press(who, 2); // CANCEL
    await Promise.resolve();
    assert.ok(!s.clilocs(who).includes(1112821), 'not begun');
    s.scripts.use(who, s.world.items.get(mechanism.serial)!);
    await Promise.resolve();
    press(who, 1); // OKAY
    await Promise.resolve();
    assert.ok(s.clilocs(who).includes(1112821), 'I need to add some ...');
  });
});
