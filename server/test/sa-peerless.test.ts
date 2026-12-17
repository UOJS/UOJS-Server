import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Creature } from '../src/scripting/index.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { answerGump } from '../src/world/interaction.ts';
import { DEFAULT_MAPS } from '../src/world/definitions.ts';
import type { EraKey } from '../src/world/eras.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import type { Instances } from '../scripts/game/instances/_api.ts';
import { bestiary } from './support/game.ts';
import { scene, withLuck } from './support/scene.ts';

/** Stygian Abyss's instanced lairs, their masters, their keys and the gorgon lens; the bosses' artifacts; creatures' own weapon moves. */

interface Status {
  key: string;
  raised: boolean;
  keysLaid: number;
  queued: number;
  copies: { index: number; state: string; fighters: number; party: number }[];
}
interface Lairs {
  generate(): number;
  remove(): number;
  status(): Status[];
  reset(lair: string, index: number): boolean;
  blockGaze(who: Being): boolean;
}
interface Bosses {
  died(boss: Being, corpse: unknown): void;
  eligible(boss: Being, kind: string): { who: Being; harm: number }[];
}

const KINDS = [
  'medusa',
  'medusa clone',
  'stygian dragon',
  'slasher of veils',
  'navrey',
  'sentinel spider',
  'giant serpent',
  'snake',
  'lava snake',
  'coral snake',
  'ophidian warrior',
  'ophidian archmage',
  'wailing banshee',
  'ogre lord',
  'dragon',
  'undead gargoyle',
  'lady sabrix',
  'miasma',
  'demon knight',
].map((key) => key.replaceAll(' ', ''));

const MEDUSA_PLATFORM = { x: 822, y: 756, z: 56 };
const MEDUSA_COPY = { x: 776, y: 928, z: -5 };

async function world(era: EraKey = 'sa') {
  const s = scene();
  for (const map of DEFAULT_MAPS) s.world.maps.set(map.id, { ...map, tiles: undefined });
  const wanted = new Set(KINDS);
  for (const kind of await bestiary()) if (wanted.has(kind.key)) s.scripts.builtin(kind);
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  s.clock.advance(100);
  const lairs = s.world.services.get('sa-peerless') as unknown as Lairs;
  const bosses = s.world.services.get('sa-bosses') as unknown as Bosses;
  const data = () => s.world.scriptData.get('sa-peerless');
  const built = () =>
    data()?.get('built') as Record<
      string,
      { braziers: number[]; lights: number[]; exits: number[] }
    >;
  const being = (m: Mobile): Being => s.scripts.being(m);
  let serial = 1;
  const player = (name: string, x: number, y: number, z = 0, map = 5): Mobile => {
    const m = s.person(serial++, name, 60, 60);
    s.world.relocate(m, { map, x, y, z });
    return m;
  };
  const give = (m: Mobile, kind: string): ItemRecord =>
    s.world.items.get(being(m).give(kind)!.serial)!;
  const press = (m: Mobile, button: number, switches: number[] = []): void => {
    const [id, open] = [...m.gumps.entries()].at(-1)!;
    answerGump(m, id, open.typeId, { button, switches, text: new Map() });
  };
  const service = () =>
    s.world.services.get('sa-peerless') as unknown as Record<string, (...args: never[]) => void>;
  /** Uses a brazier and picks a key, as the client would. */
  const lay = (m: Mobile, brazier: number, key: ItemRecord): void => {
    (service()['useBrazier'] as (b: unknown, by: Being) => void)(
      s.scripts.thing(s.world.items.get(brazier)!),
      being(m),
    );
    s.pick(m, key);
  };
  /** Lays all four keys of a lair, by a new summoner beside its platform. */
  const summon = (name: string, lair = 'medusa', kind = 'rare serpent egg'): Mobile => {
    const platform = lair === 'medusa' ? MEDUSA_PLATFORM : { x: 363, y: 157, z: 0 };
    const m = player(name, platform.x, platform.y, platform.z);
    for (const brazier of built()[lair]!.braziers) lay(m, brazier, give(m, kind));
    return m;
  };
  const step = (method: string, thing: number, m: Mobile): void =>
    (service()[method] as (t: unknown, who: Being) => void)(
      s.scripts.thing(s.world.items.get(thing)!),
      being(m),
    );
  const copy = (lair = 'medusa', index = 0) =>
    lairs.status().find((one) => one.key === lair)!.copies[index]!;
  const creature = (m: Mobile): Creature => s.scripts.being(m) as Creature;
  const spawn = (kind: string, x: number, y: number, z = 0, map = 5): Mobile => {
    const made = s.npcs.spawn(kind.replaceAll(' ', ''), { map, x, y, z }, 0);
    assert.ok(made, `no ${kind}`);
    return made;
  };
  return {
    s,
    lairs,
    bosses,
    built,
    being,
    player,
    give,
    press,
    lay,
    summon,
    step,
    copy,
    creature,
    spawn,
  };
}

describe("Stygian Abyss's instanced lairs", () => {
  test('nothing of them before Stygian Abyss', async () => {
    const { lairs } = await world('ml');
    assert.equal(lairs?.generate?.() ?? 0, 0);
  });

  test('raised: each platform has four braziers, three lights and three gates out', async () => {
    const { lairs, built } = await world();
    assert.ok(lairs.generate() > 0);
    for (const key of ['medusa', 'stygian dragon']) {
      assert.equal(built()[key]!.braziers.length, 4);
      assert.equal(built()[key]!.lights.length, 3);
      assert.equal(built()[key]!.exits.length, 3);
    }
  });

  test('the braziers take their own key, from the pack, from the summoner alone; a partial offering is lost after a minute', async () => {
    const { s, lairs, built, player, give, lay, being } = await world();
    lairs.generate();
    const [first, second] = built()['medusa']!.braziers;
    const summoner = player('Summoner', MEDUSA_PLATFORM.x, MEDUSA_PLATFORM.y, MEDUSA_PLATFORM.z);
    const other = player('Other', MEDUSA_PLATFORM.x, MEDUSA_PLATFORM.y, MEDUSA_PLATFORM.z);
    lay(summoner, first!, give(summoner, 'draconic orb'));
    assert.ok(s.told(summoner).includes('I do not want that!'));
    const egg = give(summoner, 'rare serpent egg');
    lay(summoner, first!, egg);
    assert.equal(lairs.status()[0]!.keysLaid, 1);
    (
      s.world.services.get('sa-peerless') as unknown as { useBrazier(b: unknown, by: Being): void }
    ).useBrazier(s.scripts.thing(s.world.items.get(second!)!), being(other));
    assert.ok(s.clilocs(other).includes(502221), 'someone else is already using this item');
    s.clock.advance(61_000);
    assert.equal(lairs.status()[0]!.keysLaid, 0, 'cleared after a minute');
    assert.equal(s.world.items.get(egg.serial), undefined, 'and the key is lost');
  });

  test('four keys open a gate for the party alone; in, the master wakes a minute later and its light is red', async () => {
    const { s, lairs, built, summon, player, step, press, copy } = await world();
    lairs.generate();
    const summoner = summon('Summoner');
    assert.equal(copy().state, 'reserved');
    const light = s.world.items.get(built()['medusa']!.lights[0]!)!;
    assert.equal(light.hue, 0x21);
    const gate = [...s.world.items.all()].find(
      (one) => s.scripts.thing(one)?.kind === 'instance enter gate',
    )!;
    const stranger = player('Stranger', MEDUSA_PLATFORM.x, MEDUSA_PLATFORM.y, MEDUSA_PLATFORM.z);
    step('stepEnterGate', gate.serial, stranger);
    assert.ok(s.clilocs(stranger).includes(1113573), 'reserved for another party');
    step('stepEnterGate', gate.serial, summoner);
    press(summoner, 1);
    assert.deepEqual([summoner.x, summoner.y], [MEDUSA_COPY.x, MEDUSA_COPY.y]);
    assert.equal(copy().fighters, 1);
    s.clock.advance(61_000);
    assert.equal(copy().state, 'fighting');
    const medusa = [...s.world.mobiles.values()].find((m) => m.name === 'Medusa');
    assert.ok(medusa, 'Medusa wakes in her chamber');
    assert.equal(s.world.items.get(gate.serial), undefined, 'the gate is gone after a minute');
  });

  test('with every copy taken a party is queued, one already queued is refused with the keys given back, and a freed copy is offered to the next', async () => {
    const { s, lairs, summon, press, copy } = await world();
    lairs.generate();
    summon('One');
    summon('Two');
    summon('Three');
    assert.deepEqual(
      lairs.status()[0]!.copies.map((c) => c.state),
      ['reserved', 'reserved', 'reserved'],
    );
    const fourth = summon('Four');
    assert.ok(s.clilocs(fourth).includes(1113575), 'queued');
    assert.equal(lairs.status()[0]!.queued, 1);
    // Queued, the keys are used up all the same.
    const pack = s.world.items.equippedOn(fourth.serial, 21)!;
    const eggs = s.world.items
      .childrenOf(pack.serial)
      .filter((one) => s.scripts.thing(one)?.kind === 'rare serpent egg').length;
    assert.equal(eggs, 0);
    // A copy freed takes the queued party: its summoner is asked, and goes in.
    assert.ok(lairs.reset('medusa', 1));
    assert.equal(copy('medusa', 1).state, 'reserved');
    assert.equal(lairs.status()[0]!.queued, 0);
    press(fourth, 1);
    assert.equal(copy('medusa', 1).fighters, 1);
  });

  test('one already queued may not queue again: the keys go back', async () => {
    const { s, lairs, summon, built, give, lay } = await world();
    lairs.generate();
    summon('One');
    summon('Two');
    summon('Three');
    const fourth = summon('Four');
    for (const brazier of built()['medusa']!.braziers)
      lay(fourth, brazier, give(fourth, 'rare serpent egg'));
    assert.ok(s.clilocs(fourth).includes(1113574), 'already registered');
    assert.ok(s.clilocs(fourth).includes(1113576), 'keys returned');
    const pack = s.world.items.equippedOn(fourth.serial, 21)!;
    assert.equal(
      s.world.items
        .childrenOf(pack.serial)
        .filter((one) => s.scripts.thing(one)?.kind === 'rare serpent egg').length,
      4,
    );
  });

  test('two hours to slay it; slain, fifteen minutes more; leaving by the gate out, one cannot come back; an empty copy is freed', async () => {
    const { s, lairs, summon, step, press, copy, built } = await world();
    lairs.generate();
    const a = summon('A');
    const gate = [...s.world.items.all()].find(
      (one) => s.scripts.thing(one)?.kind === 'instance enter gate',
    )!;
    step('stepEnterGate', gate.serial, a);
    press(a, 1);
    s.clock.advance(61_000);
    const medusa = [...s.world.mobiles.values()].find((m) => m.name === 'Medusa')!;
    s.combat.kill(medusa, a);
    s.clock.advance(1_100);
    assert.equal(copy().state, 'looting');
    assert.ok(s.clilocs(a).includes(1072681), 'the master of this realm has been slain');
    s.clock.advance(15 * 60_000 + 2_000);
    assert.equal(copy().state, 'available');
    assert.deepEqual([a.x, a.y], [817, 756], 'put out by the platform');
    // Again, and out by the gate.
    const b = summon('B');
    const gate2 = [...s.world.items.all()].find(
      (one) => s.scripts.thing(one)?.kind === 'instance enter gate',
    )!;
    step('stepEnterGate', gate2.serial, b);
    press(b, 1);
    const exit = built()['medusa']!.exits[0]!;
    s.world.relocate(b, { map: 5, x: 840, y: 927, z: -5 });
    step('stepExitGate', exit, b);
    press(b, 2, [1]);
    assert.deepEqual([b.x, b.y], [818, 755]);
    s.clock.advance(1_100);
    assert.equal(copy().fighters, 0);
    s.clock.advance(61_000);
    assert.equal(copy().state, 'available', 'nobody in it: freed');
  });

  test('the time up, everyone is put out and its master is gone', async () => {
    const { s, lairs, summon, step, press, copy } = await world();
    lairs.generate();
    const a = summon('A');
    const gate = [...s.world.items.all()].find(
      (one) => s.scripts.thing(one)?.kind === 'instance enter gate',
    )!;
    step('stepEnterGate', gate.serial, a);
    press(a, 1);
    s.clock.advance(61_000);
    const medusa = [...s.world.mobiles.values()].find((m) => m.name === 'Medusa')!;
    s.clock.advance(2 * 60 * 60_000 + 2_000);
    assert.equal(copy().state, 'available');
    assert.equal(s.world.mobiles.get(medusa.serial), undefined);
    assert.deepEqual([a.x, a.y], [817, 756]);
  });

  test('each copy taken is an instance: opened as it is taken, its party in the chamber its members where the lair put them, ended as it is freed', async () => {
    const { s, lairs, summon, step, press, copy, built, being } = await world();
    lairs.generate();
    const instances = s.world.services.get('instances') as unknown as Instances;
    const a = summon('A');
    const held = instances.inRoom('medusa lair', 0)!;
    assert.ok(held, 'opened as the copy is taken');
    assert.equal(held.title, "Medusa's lair");
    assert.deepEqual(held.members, [], 'nobody in it yet');
    const gate = [...s.world.items.all()].find(
      (one) => s.scripts.thing(one)?.kind === 'instance enter gate',
    )!;
    step('stepEnterGate', gate.serial, a);
    press(a, 1);
    assert.deepEqual([a.x, a.y], [MEDUSA_COPY.x, MEDUSA_COPY.y], 'the lair carried them');
    assert.deepEqual(held.members, [a.serial]);
    assert.equal(
      being(a).saved['instanceHome'],
      undefined,
      'the lair, not the instance, carries them out',
    );
    // Out by the gate: no longer of it, and the copy (and its instance) freed as it is empty.
    s.world.relocate(a, { map: 5, x: 840, y: 927, z: -5 });
    step('stepExitGate', built()['medusa']!.exits[0]!, a);
    press(a, 2, [1]);
    assert.deepEqual(held.members, []);
    assert.ok(held.open, 'open while the copy is taken');
    s.clock.advance(62_000);
    assert.equal(copy().state, 'available');
    assert.equal(held.open, false);
    assert.equal(instances.inRoom('medusa lair', 0), undefined);
    assert.ok(!s.told(a).some((line) => /time is up|ended while you were away/i.test(line)));
  });

  test('staff put one of a party out of its instance (by the platform, as the time up puts them), or end it (as a reset), and the next queued is offered it', async () => {
    const { s, lairs, summon, step, press, copy } = await world();
    lairs.generate();
    const instances = s.world.services.get('instances') as unknown as Instances;
    const a = summon('A');
    const gate = [...s.world.items.all()].find(
      (one) => s.scripts.thing(one)?.kind === 'instance enter gate',
    )!;
    step('stepEnterGate', gate.serial, a);
    press(a, 1);
    s.clock.advance(61_000);
    const medusa = [...s.world.mobiles.values()].find((m) => m.name === 'Medusa')!;
    assert.ok(instances.leave(s.scripts.being(a), 'staff'));
    assert.deepEqual([a.x, a.y], [817, 756], 'put out by the platform');
    assert.equal(copy().fighters, 0);
    // Ended by staff while it is taken: freed as "[sapeerless reset" frees it.
    summon('B');
    summon('C');
    const queued = summon('D');
    assert.equal(lairs.status()[0]!.queued, 1);
    const held = instances.inRoom('medusa lair', 0)!;
    held.end('staff');
    assert.equal(s.world.mobiles.get(medusa.serial), undefined, 'its master gone');
    assert.equal(copy().state, 'reserved', 'taken at once by the party queued');
    assert.equal(lairs.status()[0]!.queued, 0);
    const next = instances.inRoom('medusa lair', 0)!;
    assert.ok(next && next.id !== held.id, 'in an instance of its own');
    press(queued, 1);
    assert.deepEqual(next.members, [queued.serial]);
  });

  test('a copy and its instance outlast a restart: its master there still, as it stood, with the time that was left, and those away five minutes dropped', async () => {
    const { s, lairs, summon, step, press } = await world();
    lairs.generate();
    const a = summon('A');
    const gate = [...s.world.items.all()].find(
      (one) => s.scripts.thing(one)?.kind === 'instance enter gate',
    )!;
    step('stepEnterGate', gate.serial, a);
    press(a, 1);
    s.clock.advance(61_000 + 30 * 60_000);
    const medusa = [...s.world.mobiles.values()].find((m) => m.name === 'Medusa')!;
    assert.ok(medusa, 'awake');
    const id = (s.world.services.get('instances') as unknown as Instances).inRoom(
      'medusa lair',
      0,
    )!.id;
    const again = s.restart();
    for (const map of DEFAULT_MAPS) again.world.maps.set(map.id, { ...map, tiles: undefined });
    const wanted = new Set(KINDS);
    for (const kind of await bestiary()) if (wanted.has(kind.key)) again.scripts.builtin(kind);
    await again.scripts.load(null);
    again.clock.advance(1_100);
    const instances = again.world.services.get('instances') as unknown as Instances;
    const held = instances.inRoom('medusa lair', 0)!;
    assert.equal(held.id, id, 'the same instance');
    assert.deepEqual(held.members, [a.serial]);
    const status = () =>
      (again.world.services.get('sa-peerless') as unknown as Lairs).status()[0]!.copies[0]!;
    assert.equal(status().state, 'fighting');
    const medusas = () => [...again.world.mobiles.values()].filter((m) => m.name === 'Medusa');
    assert.deepEqual(
      medusas().map((m) => m.serial),
      [medusa.serial],
      'the same master, not a second',
    );
    // Not back within five minutes: dropped from the party and the instance; nobody left, the copy is freed.
    again.clock.advance(5 * 60_000 + 2_000);
    assert.equal(status().state, 'available');
    assert.equal(held.open, false);
    assert.equal(medusas().length, 0, 'and its master gone with it');
  });
});

describe("the serpents' nests, the flute and the gorgon lens", () => {
  test('a nest reached into: an egg one time in forty; or broken, or hatched with the hand stuck', async () => {
    const { s, player, being } = await world();
    const m = player('Digger', 801, 760);
    const nest = being(m).drop('serpent nest')!;
    const use = (): void =>
      (
        s.world.services.get('sa-peerless') as unknown as {
          useNest(n: unknown, by: Being): void;
        }
      ).useNest(nest, being(m));
    withLuck(0.01, use);
    assert.ok(s.clilocs(m).includes(1112581));
    withLuck(0.99, use);
    assert.ok(s.clilocs(m).includes(1112580), 'hatched');
    assert.equal(m.frozen, true, 'hand stuck');
    assert.equal(nest.exists, false, 'the nest collapses');
    s.clock.advance(5_100);
    assert.equal(m.frozen, false);
  });

  test('a snake charmed to a nest searches it, and one time in ten drags out an egg', async () => {
    const { s, player, being, spawn, give } = await world();
    const m = player('Charmer', 804, 760);
    const nest = being(m).drop('serpent nest')!;
    nest.setFixed(true);
    s.world.relocate(m, { map: 5, x: 800, y: 760, z: 0 });
    const snake = spawn('giant serpent', 801, 760);
    const flute = give(m, 'snake charmer flute');
    (
      s.world.services.get('sa-peerless') as unknown as { useFlute(f: unknown, by: Being): void }
    ).useFlute(s.scripts.thing(flute), being(m));
    s.pick(m, snake);
    s.pick(m, { x: 804, y: 760 });
    assert.ok(s.clilocs(m).includes(502479));
    // The snake's own wandering is held still (no luck in it), so only the charm moves it to the nest.
    withLuck(0, () => {
      for (let i = 0; i < 36 && !s.clilocs(m).includes(1112588); i++) s.clock.advance(500);
    });
    assert.ok(s.clilocs(m).includes(1112588), 'the snake searches');
    withLuck(0.05, () => s.clock.advance(5_100));
    assert.ok(s.clilocs(m).includes(1112586), 'an egg dragged out');
    assert.ok(
      [...s.world.items.all()].some((one) => s.scripts.thing(one)?.kind === 'rare serpent egg'),
    );
  });

  test('a gorgon lens set into a helm turns the gaze by its sort, spending a charge', async () => {
    const { s, player, give, being } = await world();
    // The test world has no client data: a plate helm is worn on the head, as the client's data says.
    const traits = s.world.traits.bind(s.world);
    s.world.traits = (id: number) =>
      id === 0x1412 ? { layer: 6, container: false, stackable: false } : traits(id);
    const m = player('Wearer', 800, 760);
    const helm = give(m, 'plate helm');
    const lens = give(m, 'gorgon lense');
    s.scripts.thing(lens)!.set('lens', 'enhanced');
    (
      s.world.services.get('sa-peerless') as unknown as { useLens(l: unknown, by: Being): void }
    ).useLens(s.scripts.thing(lens), being(m));
    s.pick(m, helm);
    assert.ok(s.clilocs(m).includes(1112595));
    const charges = Number(s.scripts.thing(helm)!.data['gorgonCharges']);
    assert.ok(charges >= 28 && charges <= 40);
    being(m).putOn(s.scripts.thing(helm)!, 6);
    const lairs = s.world.services.get('sa-peerless') as unknown as Lairs;
    assert.equal(
      withLuck(0.99, () => lairs.blockGaze(being(m))),
      true,
      'an enhanced lens turns it every time',
    );
    assert.equal(Number(s.scripts.thing(helm)!.data['gorgonCharges']), charges - 1);
    assert.ok(s.clilocs(m).includes(1112599));
  });
});

describe('a gorgon lens made', () => {
  test("of Medusa's light scales it is enhanced, of her dark ones regular", async () => {
    const s = scene();
    s.world.content = {
      ...s.world.content,
      crafts: {
        ...s.world.content.crafts,
        Tinkering: {
          skill: SKILL_NAMES.indexOf('Tinkering'),
          chanceAtMin: 0,
          recipes: [
            {
              label: 'gorgon lense',
              graphic: 0x26b1,
              group: 'Misc',
              skill: [90, 120],
              needs: [
                { label: 'medusa dark scales', graphics: [0x26b4], amount: 2 },
                { label: 'crystal dust', graphics: [0x4009], amount: 3 },
              ],
              since: 'sa',
              plain: true,
            },
          ],
        },
      },
    } as typeof s.world.content;
    s.world.setEra('sa', { by: 'a test', backup: null });
    await s.scripts.load(null);
    assert.deepEqual(s.scripts.errors, []);
    const crafting = s.world.services.get('crafting') as unknown as {
      recipes(trade: string): { label: string }[];
      make(by: Being, tool: unknown, trade: string, recipe: unknown): void;
    };
    const m = s.person(1, 'Tinker', 30, 30, { [SKILL_NAMES.indexOf('Tinkering')]: 120 });
    const me = s.scripts.being(m);
    const tools = s.scripts.thing(s.give(m, 0x1eb8));
    const recipe = crafting.recipes('Tinkering').find((one) => one.label === 'gorgon lense');
    assert.ok(recipe);
    const lensMade = (): string | undefined => {
      const before = new Set(me.pack!.contents().map((one) => one.serial));
      withLuck(0, () => {
        crafting.make(me, tools, 'Tinkering', recipe);
        s.clock.advance(2600);
      });
      const made = me
        .pack!.contents()
        .find((one) => !before.has(one.serial) && one.kind === 'gorgon lense');
      return made?.data['lens'] as string | undefined;
    };
    me.pack!.add('crystal dust', 6);
    // (The test world has no client data, so nothing piles: a scale at a time.)
    for (const hue of [2223, 2223, 1266, 1266])
      me.pack!.add(0x26b4, 1, { apart: true })?.setHue(hue);
    assert.equal(lensMade(), 'enhanced');
    assert.equal(lensMade(), 'regular');
  });
});

describe("Stygian Abyss's bosses", () => {
  test("Medusa's gaze turns one to stone, unharmed and held, and leaves a statue that wakes against them", async () => {
    const { s, player, spawn, creature, being } = await world();
    const medusa = spawn('medusa', 800, 800);
    const m = player('Victim', 803, 800);
    creature(medusa).attack(being(m));
    for (const key of Object.keys(creature(medusa).data))
      if (key.startsWith('next ')) delete creature(medusa).data[key];
    creature(medusa).engine.creatureThinks(creature(medusa));
    assert.ok(s.clilocs(m).includes(1112768), 'turned to stone');
    assert.equal(m.frozen, true);
    assert.equal(being(m).data['petrified'], true);
    const clone = [...s.world.mobiles.values()].find(
      (one) => s.scripts.being(one).kind === 'medusaclone',
    );
    assert.ok(clone, 'a statue of them');
    assert.equal(clone!.name, 'Victim');
    s.clock.advance(10_100);
    assert.equal(m.frozen, false, 'free again');
    s.clock.advance(10_100);
    assert.equal(s.scripts.being(clone!).data['petrified'], undefined, 'the twin wakes');
  });

  test('one stoned for a while whose wait was lost (a restart) is free once the while is past: harmed again, and not held', async () => {
    const { s, player, spawn, being, creature } = await world();
    const medusa = spawn('medusa', 800, 800);
    // Out of her sight, so that she stones nobody afresh while the while runs out.
    const m = player('Victim', 840, 800);
    // Stone until a moment of the game's clock, with no wait running to end it.
    being(m).data['petrified'] = true;
    being(m).data['petrified until'] = creature(medusa).engine.now() + 5;
    being(m).setFrozen(true);
    const harmed = (): boolean => {
      const before = m.hits;
      (
        s.world.services.get('combat') as unknown as {
          harm(target: Being, amount: number, kinds: Record<string, number>, from?: Being): void;
        }
      ).harm(being(m), 5, { physical: 100 }, creature(medusa));
      return m.hits < before;
    };
    assert.equal(harmed(), false, 'stone: not harmed');
    s.clock.advance(6_000);
    assert.equal(harmed(), true, 'the while past: harmed again');
    assert.equal(being(m).data['petrified'], undefined);
    assert.equal(m.frozen, false, 'and free');
  });

  test("Medusa's living scales are harvested a minute apart; her body gives dark scales", async () => {
    const { s, player, spawn, give, being } = await world();
    const medusa = spawn('medusa', 800, 800);
    const m = player('Carver', 801, 800);
    const blade = give(m, 'blade');
    const carve = (at: Mobile | ItemRecord): void => {
      s.scripts.use(m, blade);
      s.pick(m, at);
    };
    void being;
    carve(medusa);
    assert.ok(s.clilocs(m).includes(1112676));
    carve(medusa);
    assert.ok(s.clilocs(m).includes(1112677), 'still recovering');
    s.combat.kill(medusa, m);
    s.clock.advance(100);
    const corpse = [...s.world.items.all()].find((one) => one.itemId === 0x2006)!;
    carve(corpse);
    assert.ok(
      s.world.items.childrenOf(corpse.serial).some((one) => one.itemId === 0x26b4),
      'dark scales',
    );
  });

  test('the Stygian Dragon rains a crimson meteor and casts its stygian fireball', async () => {
    const { s, player, spawn, creature, being } = await world();
    const dragon = spawn('stygian dragon', 800, 800);
    const m = player('Foe', 805, 800);
    m.hits = m.hitsMax = 1000;
    creature(dragon).attack(being(m));
    for (const roll of [0.1, 0.3]) {
      delete creature(dragon).data['next power'];
      withLuck(roll, () => creature(dragon).engine.creatureThinks(creature(dragon)));
      s.clock.advance(7_000);
    }
    assert.ok(m.hits < 1000 - 120, 'hurt by both');
  });

  test("the Slasher's true fear holds one who comes near by their Resisting Spells", async () => {
    const { s, player, spawn, creature, being } = await world();
    const slasher = spawn('slasher of veils', 800, 800);
    const m = player('Near', 804, 800);
    const { trueFear } = await import('../scripts/game/creatures/named/_sa-bosses.ts');
    trueFear(creature(slasher), being(m));
    assert.equal(m.frozen, true);
    assert.ok(s.clilocs(m).includes(1080343), 'thirteen seconds without resisting');
    s.clock.advance(13_100);
    assert.equal(m.frozen, false);
  });

  test('an artifact goes only to one who harmed it, alive and near, with room in their pack, by the harm done', async () => {
    const { s, player, spawn, being, bosses } = await world();
    const dragon = spawn('stygian dragon', 800, 800);
    const near = player('Near', 802, 800);
    const far = player('Far', 900, 800);
    const dead = player('Dead', 801, 801);
    for (const who of [near, far, dead])
      s.scripts.engine
        .service<{ harm(t: Being, n: number, k: object, f: Being): void }>('combat')!
        .harm(being(dragon as never), 100, { physical: 100 }, being(who));
    s.combat.kill(dead, dead);
    const pool = bosses
      .eligible(s.scripts.being(dragon), 'burning amber')
      .map((one) => one.who.name);
    assert.deepEqual(pool, ['Near']);
    withLuck(0.01, () => bosses.died(s.scripts.being(dragon), undefined));
    const pack = s.world.items.equippedOn(near.serial, 21)!;
    assert.ok(
      s.world.items.childrenOf(pack.serial).some((one) => s.scripts.thing(one)?.data['artifact']),
      'given to the one who qualifies',
    );
    assert.ok(s.clilocs(near).includes(1062317));
  });

  test('one who kills a boss with a single blow, never having harmed it before, may be given its artifact', async () => {
    const { s, player, spawn, being } = await world();
    const dragon = spawn('stygian dragon', 800, 800);
    const slayer = player('Slayer', 802, 800);
    withLuck(0.01, () =>
      s.scripts.engine
        .service<{ harm(t: Being, n: number, k: object, f: Being): void }>('combat')!
        .harm(being(dragon), 1_000_000, { physical: 100 }, being(slayer)),
    );
    assert.equal(dragon.dead, true);
    const pack = s.world.items.equippedOn(slayer.serial, 21)!;
    assert.ok(
      s.world.items.childrenOf(pack.serial).some((one) => s.scripts.thing(one)?.data['artifact']),
      'given to the one who killed it',
    );
  });

  test("Navrey's body holds a scroll of transcendence of three points one time in ten", async () => {
    const { s, spawn, bosses, player, being } = await world();
    const navrey = spawn('navrey', 800, 800);
    const corpse = being(player('Holder', 801, 800)).give(0x0e75)!;
    withLuck(0.05, () => bosses.died(s.scripts.being(navrey), corpse));
    const scroll = corpse.contents().find((one) => one.kind === 'scroll of transcendence');
    assert.ok(scroll);
    assert.equal(scroll!.data['value'], 3);
  });
});

describe("creatures' own weapon moves", () => {
  test('a sentinel spider readies Armor Ignore from Stygian Abyss on, needing only the mana', async () => {
    const { s, player, spawn, being } = await world();
    const spider = spawn('sentinel spider', 800, 800);
    const m = player('Prey', 801, 800);
    const specials = s.world.services.get('weapon-abilities') as unknown as {
      beforeSwing(a: Being, t: Being): void;
      chosen(who: Being): string | undefined;
    };
    s.scripts.being(spider).setMana(100);
    withLuck(0.1, () => specials.beforeSwing(s.scripts.being(spider), being(m)));
    assert.equal(specials.chosen(s.scripts.being(spider)), 'ArmorIgnore');
    withLuck(0.9, () => specials.beforeSwing(s.scripts.being(spider), being(m)));
    assert.equal(specials.chosen(s.scripts.being(spider)), undefined, 'six times in ten, none');
    s.scripts.being(spider).setMana(0);
    withLuck(0.1, () => specials.beforeSwing(s.scripts.being(spider), being(m)));
    assert.equal(specials.chosen(s.scripts.being(spider)), undefined, 'not without the mana');
  });

  test("earlier eras' creatures make their own from their era: Lady Sabrix's Armor Ignore from Mondain's Legacy, Miasma three times in four", async () => {
    {
      const { s, player, spawn, being } = await world('ml');
      const specials = s.world.services.get('weapon-abilities') as unknown as {
        beforeSwing(a: Being, t: Being): void;
        chosen(who: Being): string | undefined;
      };
      const sabrix = s.scripts.being(spawn('lady sabrix', 30, 30, 0, 0));
      const prey = being(player('Prey', 31, 30, 0, 0));
      sabrix.setMana(100);
      withLuck(0.1, () => specials.beforeSwing(sabrix, prey));
      assert.equal(specials.chosen(sabrix), 'ArmorIgnore');
      const miasma = s.scripts.being(spawn('miasma', 32, 30, 0, 0));
      miasma.setMana(100);
      withLuck(0.7, () => specials.beforeSwing(miasma, prey));
      assert.equal(specials.chosen(miasma), 'MortalStrike');
      const knight = s.scripts.being(spawn('demon knight', 33, 30, 0, 0));
      knight.setMana(100);
      withLuck(0.1, () => specials.beforeSwing(knight, prey));
      assert.ok(
        ['CrushingBlow', 'DoubleStrike', 'WhirlwindAttack'].includes(specials.chosen(knight)!),
      );
    }
  });
});
