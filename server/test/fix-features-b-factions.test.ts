import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Thing } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { scene, type Scene } from './support/scene.ts';

const STEALING = SKILL_NAMES.indexOf('Stealing');
const REMOVE_TRAP = SKILL_NAMES.indexOf('Remove Trap');
const LOCKPICKING = SKILL_NAMES.indexOf('Lockpicking');
const DETECTING = SKILL_NAMES.indexOf('Detecting Hidden');
const xyz = (item: ItemRecord): { x: number; y: number; z: number } =>
  item.place as { x: number; y: number; z: number };

interface Service {
  generate(): number;
  factionOf(who: Being | number): string | undefined;
  pointsOf(serial: number): number | undefined;
  setPoints(serial: number, points: number): void;
  sigilOf(town: string): { serial: number; carrier?: number; placed: boolean } | undefined;
  sigilTooltip(sigil: Thing): { cliloc: number }[];
  setCommander(faction: string, serial: number | undefined): void;
}

const FELUCCA = { id: 0, name: 'Felucca', fileIndex: 0, width: 7168, height: 4096 };
const TRAMMEL = { id: 1, name: 'Trammel', fileIndex: 1, width: 7168, height: 4096 };

async function factionsIn(era: EraKey, from?: Scene) {
  const s = from ?? scene();
  if (!from) {
    s.world.maps.set(0, { ...FELUCCA, tiles: undefined });
    s.world.maps.set(1, { ...TRAMMEL, tiles: undefined });
    s.world.setEra(era, { by: 'a test', backup: null });
  }
  await s.scripts.load(null);
  const factions = s.world.services.get('factions') as unknown as Service;
  factions.generate();
  const built = (key: string): ItemRecord =>
    s.world.items.get(
      (s.world.scriptData.get('factions')?.get('built') as { things: Record<string, number> })
        .things[key]!,
    )!;
  const at = (who: Mobile, x: number, y: number, map = 0): void =>
    s.world.relocate(who, { x, y, z: 0, map });
  const press = (who: Mobile, button: number): void => {
    const [serial, open] = [...who.gumps.entries()].at(-1)!;
    s.answer(who, serial, open.typeId, button);
  };
  const join = (who: Mobile, faction: string): void => {
    const stone = built(`join:${faction}`);
    at(who, xyz(stone).x, xyz(stone).y + 1);
    s.scripts.use(who, stone);
    press(who, 1);
    assert.equal(factions.factionOf(who.serial), faction, `${who.name} joined`);
  };
  const store = (key: string): Record<string, unknown> =>
    s.world.scriptData.get('factions')?.get(key) as Record<string, unknown>;
  const setStore = (key: string, change: Record<string, unknown>): void =>
    s.world.setScriptData('factions', key, { ...store(key), ...change });
  const sigil = (town: string): ItemRecord => s.world.items.get(factions.sigilOf(town)!.serial)!;
  const being = (m: Mobile): Being => s.scripts.being(m);
  return { s, factions, built, at, press, join, store, setStore, sigil, being };
}

describe('Factions: who may help a member', () => {
  test("only their own faction's members: a member's creature too; anywhere before Mondain's Legacy, on Felucca from it", async () => {
    const { s, factions, join, at, being } = await factionsIn('aos');
    const [a, b, c] = [
      s.person(1, 'Ann', 30, 30),
      s.person(2, 'Bob', 30, 30),
      s.person(3, 'Cat', 30, 30),
    ];
    join(a, 'minax');
    join(b, 'minax');
    for (const [m, x] of [
      [a, 100],
      [b, 101],
      [c, 102],
    ] as const)
      at(m, x, 100, 1);
    const forbidden = (by: Mobile, target: Being): unknown =>
      s.scripts.engine.forbidden('help', being(by), target);
    assert.notEqual(forbidden(c, being(a)), undefined, 'not a member: refused, on Trammel too');
    assert.equal(forbidden(b, being(a)), undefined, 'of the same faction');
    assert.equal(forbidden(a, being(c)), undefined, 'a member may help one of no faction');
    const pets = s.world.services.get('pets') as unknown as { adopt(pet: Being, by: Being): void };
    const pet = s.scripts.being(s.npcs.spawn('skeleton', { map: 1, x: 103, y: 100, z: 0 }, 0)!);
    pets.adopt(pet, being(a));
    assert.equal(pet.master?.serial, a.serial);
    assert.equal(factions.factionOf(pet), 'minax', "a member's creature is of their faction");
    assert.notEqual(forbidden(c, pet), undefined, 'nor their creature');
    const ml = await factionsIn('ml');
    const [x, y] = [ml.s.person(1, 'X', 30, 30), ml.s.person(2, 'Y', 30, 30)];
    ml.join(x, 'true');
    ml.at(x, 100, 100, 1);
    ml.at(y, 101, 100, 1);
    assert.equal(
      ml.s.scripts.engine.forbidden('help', ml.being(y), ml.being(x)),
      undefined,
      'Trammel, from ML',
    );
    ml.at(x, 100, 100, 0);
    ml.at(y, 101, 100, 0);
    assert.notEqual(
      ml.s.scripts.engine.forbidden('help', ml.being(y), ml.being(x)),
      undefined,
      'Felucca, from ML',
    );
  });
});

describe('Factions: leaving', () => {
  test('one who has quit keeps what they wore of the faction, in their pack; their points go to active members', async () => {
    const { s, factions, join, store, setStore, being } = await factionsIn('aos');
    const [quitter, stayer] = [s.person(1, 'Quitter', 30, 30), s.person(2, 'Stayer', 30, 30)];
    join(quitter, 'minax');
    join(stayer, 'council');
    const robe = being(quitter)
      .pack!.contents()
      .find((one) => one.kind === 'faction robe')!;
    assert.ok(robe, 'the robe given on joining');
    being(quitter).putOn(robe, 22);
    assert.equal(robe.holder?.serial, quitter.serial, 'worn');
    factions.setPoints(quitter.serial, 10);
    setStore(`member:${stayer.serial}`, { active: true, points: 1 });
    setStore(`member:${quitter.serial}`, { leaving: 1 });
    s.clock.advance(601_000);
    assert.equal(factions.factionOf(quitter.serial), undefined, 'out');
    assert.ok(robe.exists, 'not taken');
    assert.equal(robe.isWithin(being(quitter).pack!), true, 'in the pack');
    assert.equal(
      store(`removed:${quitter.serial}`) as unknown,
      true,
      'not brought back with a guild',
    );
    assert.equal(
      factions.pointsOf(stayer.serial),
      11,
      'the points to the active member of another faction',
    );
  });
});

describe('Factions: a trap taken apart by its own side', () => {
  test("its setter needs no kit, gets no silver, and from Mondain's Legacy no roll", async () => {
    const { s, join, at, setStore, being } = await factionsIn('ml');
    s.world.content = {
      ...s.world.content,
      regions: [{ name: 'Britain', kind: 'town', guarded: false, rects: [[400, 400, 300, 300]] }],
    };
    // The fifty points of Lockpicking and Detecting Hidden the skill asks of anyone, and no more.
    const setter = s.person(1, 'Setter', 30, 30, {
      [REMOVE_TRAP]: 10,
      [LOCKPICKING]: 50,
      [DETECTING]: 50,
    });
    join(setter, 'true');
    setStore('town:britain', { owner: 'true', silver: 0, tax: 0, guards: [], vendors: [] });
    at(setter, 500, 500);
    const deed = being(setter).give('faction spike trap deed', 1)!;
    deed.set('faction', 'true');
    s.scripts.use(setter, s.world.items.get(deed.serial)!);
    const trap = s.world.items.at(0, 500, 500).find((item) => item.itemId === 0x11a0)!;
    assert.ok(trap);
    at(setter, 501, 500);
    s.clock.advance(11_000);
    s.skills.use(setter, REMOVE_TRAP);
    s.pick(setter, trap);
    assert.equal(s.world.items.get(trap.serial), undefined, 'taken apart');
    assert.ok(!s.clilocs(setter).includes(1042530), 'no kit asked for');
    assert.ok(!s.clilocs(setter).includes(1008113), 'no silver');
  });
});

describe('Factions: stealing a sigil', () => {
  test('an elf steals it as a human does: their body is not a guise', async () => {
    const { s, factions, join, at, sigil, being } = await factionsIn('ml');
    const thief = s.person(1, 'Thief', 30, 30, { [STEALING]: 100 });
    being(thief).setRace('elf');
    join(thief, 'minax');
    const britain = sigil('britain');
    at(thief, xyz(britain).x + 1, xyz(britain).y);
    s.skills.use(thief, STEALING);
    s.pick(thief, britain);
    assert.equal(s.clilocs(thief).at(-1), 1010586, 'YOU STOLE THE SIGIL!!!');
    assert.equal(factions.sigilOf('britain')?.carrier, thief.serial);
  });

  test('carried when the server stopped, it is home again at the start, and gone from the pack at login', async () => {
    const { s, factions, join, at, sigil } = await factionsIn('aos');
    const thief = s.person(1, 'Thief', 30, 30, { [STEALING]: 100 });
    join(thief, 'minax');
    const britain = sigil('britain');
    at(thief, xyz(britain).x + 1, xyz(britain).y);
    s.skills.use(thief, STEALING);
    s.pick(thief, britain);
    assert.equal(factions.sigilOf('britain')?.carrier, thief.serial);
    const again = s.restart();
    const after = await factionsIn('aos', again);
    again.clock.advance(1100);
    const home = after.factions.sigilOf('britain')!;
    assert.equal(home.placed, true, 'on its monolith');
    assert.equal(home.carrier, undefined);
    const monolith = after.built('town:britain');
    const made = again.world.items.get(home.serial)!;
    assert.deepEqual([xyz(made).x, xyz(made).y], [xyz(monolith).x, xyz(monolith).y]);
    const back = again.enter(thief.serial);
    again.clock.advance(1100);
    const pack = again.world.items.equippedOn(back.serial, 21)!;
    const carried = again.world.items
      .childrenOf(pack.serial)
      .filter((item) => item.itemId === made.itemId);
    assert.equal(carried.length, 0, 'the one they carried is gone');
    assert.equal(
      again.world.items.get(home.serial)?.serial,
      home.serial,
      'one Britain sigil, at home',
    );
  });

  test('its tooltip says who corrupted it and whether it is being corrupted or purified', async () => {
    const { factions, setStore, sigil, s } = await factionsIn('aos');
    const britain = s.scripts.thing(sigil('britain'));
    assert.deepEqual(
      factions.sigilTooltip(britain).map((one) => one.cliloc),
      [1042256, 1042259],
    );
    setStore('sigil:britain', { corrupted: 'minax', corrupting: 'council' });
    assert.deepEqual(
      factions.sigilTooltip(britain).map((one) => one.cliloc),
      [1042252, 1042257],
    );
  });
});

describe('Factions: what they lose and pay', () => {
  for (const [era, seconds] of [
    ['aos', 20 * 60],
    ['sa', 5 * 60],
  ] as const)
    test(`killed by an enemy member: a third of each trained skill, for ${seconds / 60} minutes in ${era}`, async () => {
      const { s, join, at, being } = await factionsIn(era);
      const [k, v] = [
        s.person(1, 'Killer', 30, 30),
        s.person(2, 'Victim', 30, 30, { [STEALING]: 90 }),
      ];
      join(k, 'minax');
      join(v, 'council');
      at(k, 200, 200);
      at(v, 201, 200);
      being(v).setSkillMod('a ring', 'Stealing', 30);
      s.combat.kill(v, k);
      assert.equal(
        Math.round(being(v).skill('Stealing') * 10),
        900,
        'a third of the 90 trained, not of 120',
      );
      s.clock.advance((seconds - 10) * 1000);
      assert.equal(Math.round(being(v).skill('Stealing') * 10), 900, 'still lost');
      s.clock.advance(20_000);
      assert.equal(Math.round(being(v).skill('Stealing') * 10), 1200, 'back');
    });

  test('a new faction tithes half of what its members earn until its commander says otherwise', async () => {
    const { s, factions, join, at, store } = await factionsIn('aos');
    const [k, v] = [s.person(1, 'Killer', 30, 30), s.person(2, 'Victim', 30, 30)];
    join(k, 'minax');
    join(v, 'council');
    at(k, 200, 200);
    at(v, 201, 200);
    factions.setPoints(v.serial, 50);
    s.combat.kill(v, k);
    assert.equal((store('faction:minax') as { treasury: number }).treasury, 100, 'half of 200');
  });
});

describe('Factions: imbued items', () => {
  test('an imbued item is plain again after three weeks: anyone may wear it', async () => {
    const { s, being } = await factionsIn('aos');
    const outsider = s.person(1, 'Outsider', 30, 30);
    const tunic = being(outsider).pack!.add(0x13db)!;
    tunic.set('faction', 'minax');
    tunic.set('factionExpires', Date.now() + 60_000);
    assert.notEqual(
      s.scripts.engine.forbidden('equip', being(outsider), tunic),
      undefined,
      'a faction item',
    );
    tunic.set('factionExpires', Date.now() - 1);
    assert.equal(s.scripts.engine.forbidden('equip', being(outsider), tunic), undefined, 'lapsed');
    assert.equal(tunic.data['faction'], undefined);
  });
});

describe('Factions: the commander', () => {
  test('wears up to nine faction items whatever their rank', async () => {
    const { s, factions, join, being } = await factionsIn('aos');
    const boss = s.person(1, 'Boss', 30, 30);
    join(boss, 'true');
    const item = (): Thing => {
      const made = being(boss).pack!.add(0x1f03)!;
      made.set('faction', 'true');
      return made;
    };
    // The four a new member's rank allows.
    for (const layer of [5, 13, 19, 20]) being(boss).putOn(item(), layer);
    const fifth = item();
    const worn = (): number =>
      being(boss)
        .worn()
        .filter(({ thing }) => thing.data['faction']).length;
    const was = worn();
    assert.notEqual(
      s.scripts.engine.forbidden('equip', being(boss), fifth),
      undefined,
      `${was} worn: no more for their rank`,
    );
    factions.setCommander('true', boss.serial);
    assert.equal(
      s.scripts.engine.forbidden('equip', being(boss), fifth),
      undefined,
      'a commander may',
    );
  });
});
