import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Thing } from '../src/scripting/index.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { drop, lift } from '../src/world/inventory.ts';
import { answerGump } from '../src/world/interaction.ts';
import { DEFAULT_MAPS } from '../src/world/definitions.ts';
import { bestiary } from './support/game.ts';
import { scene } from './support/scene.ts';
import { recordWindows } from './support/window-goldens.ts';

recordWindows('w5c-peerless');

/**
 * The peerless windows, as the game sends them, each shown and answered as
 * the client would: Mondain's Legacy's master key (the party's question,
 * the entrance offer), the pad's warning on the way out, a creature's
 * crystal and Melisande's hair dye; Stygian Abyss's lair joined, the offer
 * to a queued party (which lapses after a minute), the Instance Exit and the
 * Gorgon Lens's warning. Their golden, written before the windows moved onto
 * the window library, proves each is sent as it was.
 */

const ML_KINDS = ['monstrous interred grizzle', 'skeleton', 'travesty dog'].map((key) =>
  key.replaceAll(' ', ''),
);
const SA_KINDS = ['medusa', 'medusa clone', 'giant serpent', 'snake'].map((key) =>
  key.replaceAll(' ', ''),
);

/** The last window someone has open. */
const open = (who: Mobile) => [...who.gumps.entries()].at(-1);
/** Presses a button of the last window open, with its round buttons on. */
const press = (who: Mobile, button: number, switches: number[] = []): void => {
  const found = open(who);
  assert.ok(found, `${who.name} has no window open`);
  answerGump(who, found[0], found[1].typeId, { button, switches, text: new Map() });
};

async function mondain() {
  const s = scene();
  const map = (id: number, name: string, width: number, height: number) => ({
    id,
    name,
    fileIndex: id,
    width,
    height,
    trammelRules: id !== 0,
    tiles: undefined,
  });
  s.world.maps.set(0, map(0, 'Felucca', 7168, 4096) as never);
  s.world.maps.set(1, map(1, 'Trammel', 7168, 4096) as never);
  s.world.maps.set(3, map(3, 'Malas', 2560, 2048) as never);
  const wanted = new Set(ML_KINDS);
  for (const kind of await bestiary()) if (wanted.has(kind.key)) s.scripts.builtin(kind);
  s.world.setEra('ml', { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const peerless = s.world.services.get('peerless') as unknown as {
    generate(): number;
    stepPad(pad: Thing, who: Being): void;
  };
  peerless.generate();
  const data = () => s.world.scriptData.get('peerless');
  const altars = () => data()?.get('altars') as Record<string, { boss?: number }>;
  const built = (id: string) =>
    (data()?.get('built') as Record<string, { altar: number; pad: number }>)[id]!;
  const being = (who: Mobile): Being => s.scripts.being(who);
  const give = (who: Mobile, kind: string): ItemRecord =>
    s.world.items.get(being(who).give(kind)!.serial)!;
  const owner = s.person(1, 'Owner', 30, 30);
  s.world.relocate(owner, { map: 3, x: 86, y: 1628, z: 0 });
  // The Monstrous Interred Grizzle woken by the librarian's key: its owner holds three master keys.
  const key = give(owner, 'librarians key');
  lift(s.world, owner, key.serial, key.amount);
  drop(s.world, owner, key.serial, 0, 0, 0, built('bedlam:3').altar);
  s.world.relocate(owner, { map: 3, x: 86, y: 1628, z: 0 });
  const keys = () => {
    const pack = s.world.items.equippedOn(owner.serial, 21)!;
    return s.world.items
      .childrenOf(pack.serial)
      .filter((one) => s.scripts.thing(one)?.kind === 'bedlam key');
  };
  assert.equal(keys().length, 3);
  return { s, peerless, altars, built, being, give, owner, keys };
}

async function abyss() {
  const s = scene();
  for (const map of DEFAULT_MAPS) s.world.maps.set(map.id, { ...map, tiles: undefined });
  const wanted = new Set(SA_KINDS);
  for (const kind of await bestiary()) if (wanted.has(kind.key)) s.scripts.builtin(kind);
  s.world.setEra('sa', { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  s.clock.advance(100);
  const lairs = s.world.services.get('sa-peerless') as unknown as Record<
    string,
    (...args: never[]) => unknown
  > & { generate(): number; reset(lair: string, index: number): boolean };
  lairs.generate();
  const built = () =>
    s.world.scriptData.get('sa-peerless')?.get('built') as Record<
      string,
      { braziers: number[]; exits: number[] }
    >;
  const being = (who: Mobile): Being => s.scripts.being(who);
  let serial = 1;
  const player = (name: string, x: number, y: number, z = 0): Mobile => {
    const who = s.person(serial++, name, 60, 60);
    s.world.relocate(who, { map: 5, x, y, z });
    return who;
  };
  const give = (who: Mobile, kind: string): ItemRecord =>
    s.world.items.get(being(who).give(kind)!.serial)!;
  const step = (method: string, thing: number, who: Mobile): void =>
    (lairs[method] as (t: Thing, by: Being) => void)(
      s.scripts.thing(s.world.items.get(thing)!),
      being(who),
    );
  /** Lays Medusa's four keys, by a new summoner beside her platform. */
  const summon = (name: string): Mobile => {
    const who = player(name, 822, 756, 56);
    for (const brazier of built()['medusa']!.braziers) {
      (lairs['useBrazier'] as (b: Thing, by: Being) => void)(
        s.scripts.thing(s.world.items.get(brazier)!),
        being(who),
      );
      s.pick(who, give(who, 'rare serpent egg'));
    }
    return who;
  };
  const gate = () =>
    [...s.world.items.all()].find((one) => s.scripts.thing(one)?.kind === 'instance enter gate')!;
  return { s, lairs, built, being, player, give, step, summon, gate };
}

describe("Mondain's Legacy's peerless windows", () => {
  test("a master key: the holder's party asked to go in, each answered OK", async () => {
    const { s, owner, keys } = await mondain();
    s.scripts.use(owner, keys()[0]!);
    press(owner, 2); // CANCEL: stays out
    assert.equal(owner.map, 3);
    s.scripts.use(owner, keys()[0]!);
    press(owner, 1); // OK: goes in
    assert.deepEqual([owner.x, owner.y], [101, 1623]);
    assert.equal(keys().length, 2, 'the key is used up as its holder goes in');
  });

  test('a master key with its master gone: the party question, and then the entrance offer', async () => {
    const { s, owner, keys, altars } = await mondain();
    const all = altars();
    s.world.setScriptData('peerless', 'altars', {
      ...all,
      'bedlam:3': { ...all['bedlam:3']!, boss: undefined },
    });
    s.scripts.use(owner, keys()[0]!);
    press(owner, 1); // OK: the key is used up, the master woken, the party asked
    assert.equal(keys().length, 2);
    press(owner, 1);
    assert.deepEqual([owner.x, owner.y], [101, 1623]);
  });

  test('the pad out: break the crystal (go) or close, and the confirm button', async () => {
    const { s, peerless, owner, keys, built } = await mondain();
    s.scripts.use(owner, keys()[0]!);
    press(owner, 1);
    const pad = s.scripts.thing(s.world.items.get(built('bedlam:3').pad)!);
    peerless.stepPad(pad, s.scripts.being(owner));
    press(owner, 2, [2]); // Close: stays
    assert.deepEqual([owner.x, owner.y], [101, 1623]);
    peerless.stepPad(pad, s.scripts.being(owner));
    press(owner, 2, [1]); // go
    assert.deepEqual([owner.x, owner.y], [2068, 1372]);
  });

  test("a creature's crystal warns before it breaks; Melisande's hair dye shows its colour", async () => {
    const { s, being, owner } = await mondain();
    const crystal = being(owner).give('imprisoned dog')!;
    s.scripts.use(owner, s.world.items.get(crystal.serial)!);
    press(owner, 2, [2]); // left as it is
    assert.ok(crystal.exists);
    s.scripts.use(owner, s.world.items.get(crystal.serial)!);
    press(owner, 2, [1]); // broken
    assert.equal(crystal.exists, false);
    being(owner).dress(0x203b, 11, { hue: 1102 });
    const dye = being(owner).give('melisandes hair dye')!;
    dye.setHue(0x480);
    s.scripts.use(owner, s.world.items.get(dye.serial)!);
    press(owner, 1);
    assert.equal(dye.exists, false);
  });
});

describe("Stygian Abyss's lair windows", () => {
  test('the lair joined from its gate: CANCEL, then OK', async () => {
    const { summon, step, gate } = await abyss();
    const summoner = summon('Summoner');
    step('stepEnterGate', gate().serial, summoner);
    press(summoner, 2);
    assert.deepEqual([summoner.x, summoner.y], [822, 756]);
    step('stepEnterGate', gate().serial, summoner);
    press(summoner, 1);
    assert.deepEqual([summoner.x, summoner.y], [776, 928]);
  });

  test('a queued party offered a freed copy: taken away unanswered after a minute', async () => {
    const { s, lairs, summon } = await abyss();
    summon('One');
    summon('Two');
    summon('Three');
    const fourth = summon('Four');
    const before = fourth.gumps.size;
    assert.ok(lairs.reset('medusa', 1));
    assert.equal(fourth.gumps.size, before + 1, 'the offer');
    s.clock.advance(61_000);
    assert.equal(fourth.gumps.size, before, 'taken away after a minute');
    assert.ok(lairs.reset('medusa', 2));
  });

  test('the Instance Exit: stay, then go', async () => {
    const { s, summon, step, gate, built } = await abyss();
    const who = summon('Leaver');
    step('stepEnterGate', gate().serial, who);
    press(who, 1);
    const exit = built()['medusa']!.exits[0]!;
    s.world.relocate(who, { map: 5, x: 840, y: 927, z: -5 });
    step('stepExitGate', exit, who);
    press(who, 2, [2]); // No, I am not done yet...
    assert.deepEqual([who.x, who.y], [840, 927]);
    step('stepExitGate', exit, who);
    press(who, 2, [1]); // Yes! I must go!
    assert.deepEqual([who.x, who.y], [818, 755]);
  });

  test("the Gorgon Lens's warning, where the lenses in place are of another sort", async () => {
    const { s, lairs, player, give, being } = await abyss();
    const traits = s.world.traits.bind(s.world);
    s.world.traits = (id: number) =>
      id === 0x1412 ? { layer: 6, container: false, stackable: false } : traits(id);
    const who = player('Wearer', 800, 760);
    const helm = give(who, 'plate helm');
    s.scripts.thing(helm)!.set('gorgonCharges', 30);
    s.scripts.thing(helm)!.set('gorgonLens', 'regular');
    const lens = give(who, 'gorgon lense');
    s.scripts.thing(lens)!.set('lens', 'enhanced');
    const useLens = lairs['useLens'] as (l: Thing, by: Being) => void;
    useLens(s.scripts.thing(lens), being(who));
    s.pick(who, helm);
    press(who, 2); // CANCEL
    assert.equal(s.scripts.thing(helm)!.data['gorgonLens'], 'regular');
    useLens(s.scripts.thing(lens), being(who));
    s.pick(who, helm);
    press(who, 1); // OK
    assert.equal(s.scripts.thing(helm)!.data['gorgonLens'], 'enhanced');
  });
});
