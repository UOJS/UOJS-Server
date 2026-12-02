import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { UoClient } from '@uojs/client';
import { defaultConfig } from '../src/config.ts';
import { UoServer } from '../src/server.ts';
import { TEST_CITIES, TEST_MAPS, writeClientData } from './support/terrain.ts';
import { PacketReader } from '@uojs/protocol';
import { gameHandlers } from '../src/network/handlers/game.ts';
import type { Connection } from '../src/network/connection.ts';
import { creature, type Being, type Creature } from '../src/scripting/index.ts';
import { drop, lift } from '../src/world/inventory.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { scene, withLuck } from './support/scene.ts';
import { baneOfPets, petBaneScalar } from '../scripts/game/creatures/monsters/dragons/_pet-bane.ts';

/** Skills, creatures, pets, corpses and the rest of what changed with Samurai Empire, beside Age of Shadows where they differ. */

const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const [TRACKING, DETECT, HIDING, STEALTH, LORE, DISCORD, MUSIC] = [
  'Tracking',
  'Detecting Hidden',
  'Hiding',
  'Stealth',
  'Animal Lore',
  'Discordance',
  'Musicianship',
].map(skill) as [number, number, number, number, number, number, number];
const LAP_HARP = 0x0eb2,
  MEAT = 0x09f1;

interface Barding {
  difficulty(target: Being): number;
  discordance(by: Being): void;
}
interface Pets {
  adopt(pet: Creature, master: Being | number, loyalty?: number): void;
  petsOf(master: Being): Being[];
  stalled(master: Being): { id: number; name: string }[];
  loyalty(creature: Being): number | undefined;
}

async function world(era: EraKey) {
  const s = scene();
  Object.assign(s.world.map(0), { width: 7168, height: 4096 });
  for (const kind of [
    creature('orc', {
      name: 'an orc',
      bodies: [17],
      hits: [100, 100],
      damage: [1, 2],
      wrestling: 20,
      gold: [100, 100],
    }),
    creature('test titan', {
      name: 'a titan',
      bodies: [9],
      hits: [3000, 3000],
      damage: [1, 2],
      wrestling: 20,
    }),
    creature('demon knight', {
      name: 'a demon knight',
      bodies: [318],
      hits: [100, 100],
      damage: [1, 2],
      wrestling: 20,
    }),
    creature('test wyrm', {
      name: 'a wyrm',
      bodies: [104],
      hits: [100, 100],
      damage: [1, 2],
      wrestling: 20,
      abilities: [baneOfPets()],
    }),
    creature('horse', {
      name: 'a horse',
      bodies: [0xc8],
      hits: [50, 50],
      damage: [1, 2],
      wrestling: 20,
      taming: 29.1,
      ridable: true,
    }),
  ])
    s.scripts.builtin(kind);
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const being = (mobile: Mobile): Being => s.scripts.being(mobile);
  const spawn = (kind: string, x: number, y = 30): Mobile => {
    const made = s.npcs.spawn(kind, { map: 0, x, y, z: 0 }, 0);
    assert.ok(made, kind);
    return made;
  };
  return { s, being, spawn };
}

describe('skills and the rest, from Samurai Empire on', () => {
  test('Stealth wants 50 Hiding, not 80', async () => {
    for (const [era, told] of [
      ['aos', 502726], // You are not hidden well enough.  Become better at hiding.
      ['se', 502730], // You begin to move quietly.
    ] as const) {
      const { s, being } = await world(era);
      const sneak = s.person(1, 'Sneak', 30, 30, { [HIDING]: 60, [STEALTH]: 100 });
      being(sneak).hide();
      withLuck(0, () => s.skills.use(sneak, STEALTH));
      assert.ok(s.clilocs(sneak).includes(told), `${era}: ${s.clilocs(sneak).join(' | ')}`);
    }
  });

  test('Tracking finds a player by twice the Tracking and the Detecting Hidden, with no luck in it, and remembers where they stood', async () => {
    for (const [era, found] of [
      ['aos', false],
      ['se', true],
    ] as const) {
      const { s, being } = await world(era);
      const tracker = s.person(1, 'Tracker', 30, 30, { [TRACKING]: 100, [DETECT]: 100 });
      s.person(2, 'Quarry', 34, 30, { [HIDING]: 100, [STEALTH]: 100 });
      withLuck(0.6, () => {
        s.skills.use(tracker, TRACKING);
        const [serial, open] = [...tracker.gumps.entries()].at(-1)!;
        s.answer(tracker, serial, open.typeId, 4); // Players
      });
      // Seventy-five in a hundred from Samurai Empire on; about fifty-three in Age of Shadows, by the roll.
      assert.equal(!s.clilocs(tracker).includes(502995), found, era);
      if (!found) continue;
      const [serial, open] = [...tracker.gumps.entries()].at(-1)!;
      s.answer(tracker, serial, open.typeId, 1);
      assert.deepEqual(being(tracker).data['trackInfo'], { target: 2, map: 0, x: 34, y: 30 });
    }
  });

  test('barding: never harder than 160, Discordance half as strong on one that hard, the demon knight no longer deaf, and Animal Lore says how hard', async () => {
    const aos = await world('aos');
    const bardingAos = aos.s.world.services.get('barding') as unknown as Barding;
    assert.ok(bardingAos.difficulty(aos.being(aos.spawn('testtitan', 40))) > 160);

    const { s, being, spawn } = await world('se');
    const barding = s.world.services.get('barding') as unknown as Barding;
    const colossus = spawn('testtitan', 32);
    assert.equal(barding.difficulty(being(colossus)), 160);

    // A wild creature that cannot be tamed is looked over from 110 Animal Lore.
    const bard = s.person(1, 'Bard', 30, 30, { [DISCORD]: 120, [MUSIC]: 120, [LORE]: 120 });
    s.give(bard, LAP_HARP);
    const knight = spawn('demonknight', 31);
    withLuck(0, () => {
      barding.discordance(being(bard));
      s.pick(
        bard,
        s.world.items
          .childrenOf(s.world.items.equippedOn(1, 21)!.serial)
          .find((i) => i.itemId === LAP_HARP)!,
      );
      s.pick(bard, knight);
    });
    assert.ok(s.clilocs(bard).includes(1049539), 'the demon knight is played to');
    s.clock.advance(10_000);
    withLuck(0, () => {
      barding.discordance(being(bard));
      s.pick(bard, colossus);
    });
    // A quarter of 120 is thirty, held to 28; half of it on the hardest.
    assert.equal(being(colossus).resistMod('discordance')?.physical, -14);

    s.clock.advance(10_000);
    withLuck(0, () => {
      s.skills.use(bard, LORE);
      s.pick(bard, colossus);
    });
    // The lore window (from Age of Shadows) says it on its first page.
    const lore = s
      .packets(bard, 0xb0)
      .filter((p) => p.readUInt32BE(7) === 0x5000 + 0x7b47)
      .at(-1);
    assert.ok(lore, 'the lore window');
    assert.ok(lore.includes(Buffer.from('160.0', 'utf16le').swap16()), 'Barding Difficulty 160.0');
  });

  test('a dragon that bears pets ill will is three times as hard on a tamed pet, by blow, breath or spell', async () => {
    const { s, being, spawn } = await world('se');
    const wyrm = spawn('testwyrm', 31);
    const master = s.person(1, 'Master', 30, 30);
    const horse = spawn('horse', 32);
    (s.world.services.get('pets') as unknown as Pets).adopt(
      being(horse) as Creature,
      being(master),
    );
    assert.ok(being(wyrm).natural?.abilities.includes('bane of pets'));
    assert.equal(petBaneScalar(being(wyrm), being(horse)), 3);
    assert.equal(petBaneScalar(being(wyrm), being(master)), 1);
    assert.equal(baneOfPets().hit?.(being(wyrm) as Creature, being(horse), 10), 30);

    const aos = await world('aos');
    const old = aos.spawn('testwyrm', 31);
    const pet = aos.spawn('horse', 32);
    (aos.s.world.services.get('pets') as unknown as Pets).adopt(aos.being(pet) as Creature, 1);
    assert.equal(petBaneScalar(aos.being(old), aos.being(pet)), 1);
  });

  test("a creature's corpse is shared out for three minutes among those who earned it", async () => {
    const { s, being, spawn } = await world('se');
    const [a, b, c] = [
      s.person(1, 'A', 30, 30),
      s.person(2, 'B', 30, 31),
      s.person(3, 'C', 30, 32),
    ];
    const orc = spawn('orc', 31);
    being(orc).damage(60, being(a));
    being(orc).damage(100, being(b));
    s.clock.advance(100);
    const corpse = s.scripts.engine
      .thingsNear(being(a), 3)
      .find((thing) => thing.graphic === 0x2006);
    assert.ok(corpse, 'a corpse');
    const gold = corpse.contents().filter((thing) => thing.graphic === 0x0eed);
    assert.deepEqual(gold.map((pile) => [pile.amount, pile.seenBy]).sort(), [
      [50, [1]],
      [50, [2]],
    ]);
    // Neither may take the other's, and a third nobody's.
    const [mine, theirs] = [
      gold.find((pile) => pile.seenBy?.[0] === 1)!,
      gold.find((pile) => pile.seenBy?.[0] === 2)!,
    ];
    assert.ok(s.scripts.engine.forbidden('lift', being(a), theirs));
    assert.equal(s.scripts.engine.forbidden('lift', being(a), mine), undefined);
    assert.ok(s.scripts.engine.forbidden('lift', being(c), mine));
    // Three minutes on, everyone sees everything.
    s.clock.advance(1000);
    const later = Date.now;
    Date.now = () => later() + 3 * 60_000;
    try {
      assert.equal(s.scripts.engine.forbidden('lift', being(c), mine), undefined);
    } finally {
      Date.now = later;
    }
  });

  test('the murderer taking stock is told in one line', async () => {
    const { s } = await world('se');
    const red = s.person(1, 'Red', 30, 30);
    s.say(red, 'I must consider my sins');
    assert.ok(s.told(red).includes('Short Term Murders: 0 Long Term Murders: 0'));
  });

  test('pets: fed, always happier; stabled of themselves as their master leaves, and given back as they return', async () => {
    const { s, being, spawn } = await world('se');
    const master = s.person(1, 'Master', 30, 30);
    const horse = spawn('horse', 31);
    const pets = s.world.services.get('pets') as unknown as Pets;
    pets.adopt(being(horse) as Creature, being(master), 50);
    const meat = s.give(master, MEAT, 3);
    lift(s.world, master, meat.serial, 1);
    withLuck(0.99, () =>
      drop(s.world, master, master.holding?.item.serial ?? 0, 0, 0, 0, horse.serial),
    );
    assert.equal(pets.loyalty(being(horse)), 100, 'whatever the dice');

    s.world.events.emit('player.leave', { serial: 1, name: 'Master' });
    assert.equal(pets.petsOf(being(master)).length, 0, 'stabled');
    assert.equal(pets.stalled(being(master)).length, 1);
    s.world.events.emit('player.enter', { serial: 1, name: 'Master' });
    assert.equal(pets.petsOf(being(master)).length, 1, 'given back');
    assert.equal(pets.stalled(being(master)).length, 0);
  });

  test('war mode: four changes within a second, and a fifth waits four seconds; before SE half a second and two', async () => {
    for (const [era, catchMs, delayMs] of [
      ['se', 1000, 4000],
      ['aos', 500, 2000],
    ] as const) {
      const { s } = await world(era);
      const fighter = s.person(1, 'Fighter', 30, 30);
      const handle = gameHandlers.find(([id]) => id === 0x72)?.[1].handle;
      assert.ok(handle);
      const conn = {
        mobile: fighter,
        ctx: { world: s.world, combat: s.combat, loop: s.loop },
        send: () => undefined,
      } as unknown as Connection;
      const toggle = (on: boolean): void =>
        void handle(conn, new PacketReader(Buffer.from([on ? 1 : 0, 0, 0x32, 0])));
      for (const on of [true, false, true, false]) toggle(on);
      assert.equal(fighter.warMode, false);
      toggle(true);
      assert.equal(fighter.warMode, false, `${era}: held`);
      s.clock.advance(delayMs - 100);
      assert.equal(fighter.warMode, false, `${era}: still held`);
      s.clock.advance(200);
      assert.equal(fighter.warMode, true, `${era}: after the wait`);
      // Once the window has passed, changes are let through again.
      s.clock.advance(catchMs + 1);
      toggle(false);
      assert.equal(fighter.warMode, false, `${era}: let through after the window`);
    }
  });

  test('a creature that sends back the summoned does so one time in ten', async () => {
    const { s, being } = await world('se');
    s.scripts.builtin(
      creature('dispeller', {
        name: 'a dispeller',
        bodies: [9],
        hits: [500, 500],
        damage: [1, 2],
        dispels: true,
      }),
    );
    await s.scripts.load(null);
    const mage = s.person(1, 'Mage', 30, 30);
    const pets = s.world.services.get('pets') as unknown as {
      summon(caster: Being, kind: string, seconds: number): Being;
    };
    const dispeller = s.npcs.spawn('dispeller', { map: 0, x: 33, y: 30, z: 0 }, 0)!;
    const daemon = pets.summon(being(mage), 'summoned daemon', 60);
    // As a blow lands between the two; no other harm does it.
    const blow = (): void => {
      s.scripts.engine.adjusted('damage', daemon, being(dispeller), 1);
      s.clock.advance(100);
    };
    withLuck(0.05, () => being(dispeller).damage(1, daemon));
    s.clock.advance(100);
    assert.equal(daemon.gone, false, 'not by harm that is no blow');
    withLuck(0.5, blow);
    assert.equal(daemon.gone, false, 'not this time');
    withLuck(0.05, blow);
    assert.equal(daemon.gone, true);
  });
});

/** Stealth's steps from Samurai Empire on, as players take them through the headless client. */
describe('stealthy steps in play, from Samurai Empire on', () => {
  let uoDataDir: string;
  let dataDir: string;
  let server: UoServer;
  const clients: UoClient[] = [];

  before(async () => {
    uoDataDir = await writeClientData();
    dataDir = await mkdtemp(join(tmpdir(), 'uojs-se-stealth-'));
    server = await UoServer.create({
      ...defaultConfig,
      port: 0,
      dataDir,
      logLevel: 'silent',
      uoDataDir,
      maps: TEST_MAPS,
      startCities: TEST_CITIES,
    });
    await server.listen();
    server.ctx.world.setEra('se', { by: 'a test', backup: null });
    await server.ctx.scripts.load();
  });
  after(async () => {
    for (const client of clients) client.disconnect();
    await server.stop();
    await rm(uoDataDir, { recursive: true, force: true });
    await rm(dataDir, { recursive: true, force: true });
  });

  test('a hider with 25 Stealth may run at two steps a step, and with the steps spent tries Stealth again at a walk', async () => {
    const hider = new UoClient({ port: server.ctx.listenPort, timeoutMs: 20_000 });
    clients.push(hider);
    await hider.login('sneak', 'secret');
    await hider.createCharacter({ name: 'Sneak', cityIndex: 0 });
    const mobile = server.ctx.world.mobiles.get(hider.player?.serial ?? 0);
    assert.ok(mobile);
    mobile.skills[HIDING] = 1000;
    mobile.skills[STEALTH] = 1000;
    hider.useSkill(HIDING);
    await hider.until(() => hider.hidden, 'hidden');
    mobile.stealthSteps = 10;
    // Running: two steps each.
    assert.ok((await hider.walk([4, 4], true)) >= 1);
    await hider.ping();
    assert.equal(mobile.hidden, true, 'a run does not give them away');
    assert.ok(mobile.stealthSteps <= 8, `steps left: ${mobile.stealthSteps}`);
    // Spent: a walking step tries Stealth again, which a grandmaster does not fail.
    mobile.stealthSteps = 0;
    await hider.walk([6]);
    await hider.ping();
    assert.equal(mobile.hidden, true);
    assert.equal(mobile.stealthSteps, 20, 'twenty more steps for a hundred Stealth');
    hider.disconnect();
  });
});
