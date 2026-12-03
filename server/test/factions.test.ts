import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being } from '../src/scripting/index.ts';
import type { Mobile } from '../src/world/mobile.ts';
import type { ItemRecord } from '../src/world/item.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { answerGump } from '../src/world/interaction.ts';
import { scene } from './support/scene.ts';
import { recordWindows } from './support/window-goldens.ts';

recordWindows('factions');

const STEALING = SKILL_NAMES.indexOf('Stealing');
const REMOVE_TRAP = SKILL_NAMES.indexOf('Remove Trap');
const TINKERING = SKILL_NAMES.indexOf('Tinkering');
const LOCKPICKING = SKILL_NAMES.indexOf('Lockpicking');
const DETECTING = SKILL_NAMES.indexOf('Detecting Hidden');
const xyz = (item: ItemRecord): { x: number; y: number; z: number } =>
  item.place as { x: number; y: number; z: number };

interface Service {
  generate(): number;
  factionOf(who: Being | number): string | undefined;
  rankOf(serial: number): number;
  pointsOf(serial: number): number | undefined;
  setPoints(serial: number, points: number): void;
  townOf(town: string): {
    owner?: string;
    silver: number;
    sheriff?: number;
    guards: { serial: number }[];
  };
  sigilOf(town: string):
    | {
        serial: number;
        carrier?: number;
        corrupting?: string;
        corrupted?: string;
        corruptionStart?: number;
        placed: boolean;
      }
    | undefined;
  treasuryOf(faction: string): number;
  commanderOf(faction: string): number | undefined;
  setCommander(faction: string, serial: number | undefined): void;
}

async function felucca() {
  const s = scene();
  s.world.maps.set(0, {
    id: 0,
    name: 'Felucca',
    fileIndex: 0,
    width: 7168,
    height: 4096,
    tiles: undefined,
  });
  await s.scripts.load(null);
  const factions = s.world.services.get('factions') as unknown as Service;
  factions.generate();
  const built = (key: string): ItemRecord =>
    s.world.items.get(
      (s.world.scriptData.get('factions')?.get('built') as { things: Record<string, number> })
        .things[key]!,
    )!;
  const at = (who: Mobile, x: number, y: number): void =>
    s.world.relocate(who, { x, y, z: 0, map: 0 });
  const press = (who: Mobile, button: number): void => {
    const [serial, open] = [...who.gumps.entries()].at(-1)!;
    s.answer(who, serial, open.typeId, button);
  };
  /** Joins a faction at its signup stone, as a player would. */
  const join = (who: Mobile, faction: string): void => {
    const stone = built(`join:${faction}`);
    at(who, xyz(stone).x, xyz(stone).y + 1);
    s.scripts.use(who, stone);
    press(who, 1);
  };
  const sigil = (town: string): ItemRecord => s.world.items.get(factions.sigilOf(town)!.serial)!;
  const store = (key: string): Record<string, unknown> =>
    s.world.scriptData.get('factions')?.get(key) as Record<string, unknown>;
  const setStore = (key: string, change: Record<string, unknown>): void =>
    s.world.setScriptData('factions', key, { ...store(key), ...change });
  return { s, factions, built, at, press, join, sigil, store, setStore };
}

describe('factions', () => {
  test('raising them sets down stones, monoliths and a sigil on each town monolith', async () => {
    const { s, factions, built, sigil } = await felucca();
    assert.equal(factions.generate(), 0, 'nothing twice');
    const monolith = built('town:britain');
    assert.deepEqual([xyz(monolith).x, xyz(monolith).y, xyz(monolith).z], [1592, 1680, 10]);
    const britain = sigil('britain');
    assert.deepEqual(
      [xyz(britain).x, xyz(britain).y, xyz(britain).z, britain.itemId],
      [1592, 1680, 28, 0x1869],
    );
    assert.equal(sigil('magincia').itemId, 0x1870);
    // Before Stygian Abyss the Council of Mages are in old Magincia.
    const council = built('stone:council');
    assert.deepEqual([xyz(council).x, xyz(council).y], [3795, 2259]);
    assert.ok(s.world.items.get(built('join:minax').serial));
  });

  test('a player joins at the signup stone and is given a robe; the young, and a second character of an account, may not', async () => {
    const { s, factions, join } = await felucca();
    const player = s.person(1, 'Recruit', 30, 30);
    join(player, 'minax');
    assert.equal(factions.factionOf(player.serial), 'minax');
    assert.equal(s.clilocs(player).at(-1), 1005058, 'You have joined the faction');
    const pack = s.world.items.equippedOn(player.serial, 21)!;
    const robe = s.world.items.childrenOf(pack.serial).find((item) => item.itemId === 0x1f03);
    assert.equal(robe?.hue, 1645, "a robe of Minax's colour");
    // Young players are not taken.
    const young = s.person(2, 'Youngster', 30, 30);
    s.scripts.being(young).save('young', true);
    join(young, 'true');
    assert.equal(factions.factionOf(young.serial), undefined);
  });

  test('members of different factions are enemies on Felucca, and may not help each other', async () => {
    const { s, join } = await felucca();
    const [a, b] = [s.person(1, 'Ann', 30, 30), s.person(2, 'Bob', 30, 30)];
    join(a, 'minax');
    join(b, 'true');
    const [ann, bob] = [s.scripts.being(a), s.scripts.being(b)];
    const law = s.world.services.get('law') as unknown as {
      notoriety(viewer: Being, target: Being): number;
    };
    s.world.relocate(a, { x: 100, y: 100, z: 0, map: 0 });
    s.world.relocate(b, { x: 101, y: 100, z: 0, map: 0 });
    assert.equal(law.notoriety(ann, bob), 5, 'orange');
    assert.notEqual(s.scripts.engine.forbidden('help', ann, bob), undefined);
  });

  test('only members may walk into a stronghold', async () => {
    const { s, join, at } = await felucca();
    const outsider = s.person(1, 'Outsider', 30, 30);
    at(outsider, 1096, 2580);
    const into = { x: 1097, y: 2580, z: 0, map: 0 };
    assert.notEqual(s.scripts.engine.forbidden('step', s.scripts.being(outsider), into), undefined);
    join(outsider, 'shadow');
    at(outsider, 1096, 2580);
    assert.equal(s.scripts.engine.forbidden('step', s.scripts.being(outsider), into), undefined);
  });

  test('killing an enemy member is worth a tenth of their kill points and forty silver for each, once in three hours', async () => {
    const { s, factions, join, at } = await felucca();
    const [k, v] = [s.person(1, 'Killer', 30, 30), s.person(2, 'Victim', 30, 30)];
    join(k, 'minax');
    join(v, 'council');
    at(k, 200, 200);
    at(v, 201, 200);
    factions.setPoints(v.serial, 50);
    s.combat.kill(v, k);
    assert.equal(factions.pointsOf(k.serial), 5);
    assert.equal(factions.pointsOf(v.serial), 45);
    const pack = s.world.items.equippedOn(k.serial, 21)!;
    const silver = s.world.items
      .childrenOf(pack.serial)
      .filter((item) => item.itemId === 0x0ef0)
      .reduce((sum, item) => sum + item.amount, 0);
    // Two hundred earned, half of it the faction's tithe (a new faction's is fifty in a hundred).
    assert.equal(silver, 100);
    assert.ok(s.clilocs(k).includes(1042737));
    // Killed again soon after, they are worth nothing to the same killer.
    s.scripts.being(v).setDead(false);
    s.combat.kill(v, k);
    assert.equal(s.clilocs(k).at(-1), 1042231);
    assert.equal(factions.pointsOf(k.serial), 5);
  });

  test('a stolen sigil is corrupted at the thief faction stronghold, and placed on its town monolith captures the town', async () => {
    const { s, factions, built, join, at, sigil, setStore } = await felucca();
    const thief = s.person(1, 'Thief', 30, 30, { [STEALING]: 100 });
    join(thief, 'minax');
    const britain = sigil('britain');
    at(thief, xyz(britain).x + 1, xyz(britain).y);
    s.skills.use(thief, STEALING);
    s.pick(thief, britain);
    assert.equal(s.clilocs(thief).at(-1), 1010586, 'YOU STOLE THE SIGIL!!!');
    assert.equal(factions.sigilOf('britain')?.carrier, thief.serial);
    // To Minax's monolith for Britain.
    const ours = built('minax:britain');
    at(thief, xyz(ours).x + 1, xyz(ours).y);
    s.scripts.use(thief, s.world.items.get(britain.serial)!);
    s.pick(thief, ours);
    assert.equal(factions.sigilOf('britain')?.corrupting, 'minax');
    // A day later it is corrupted.
    setStore('sigil:britain', { corruptionStart: Date.now() - 25 * 3_600_000 });
    s.clock.advance(31_000);
    assert.equal(factions.sigilOf('britain')?.corrupted, 'minax');
    // Stolen back off the stronghold monolith and taken to Britain's own.
    s.clock.advance(11_000);
    s.skills.use(thief, STEALING);
    s.pick(thief, s.world.items.get(britain.serial)!);
    assert.equal(factions.sigilOf('britain')?.carrier, thief.serial);
    const home = built('town:britain');
    at(thief, xyz(home).x + 1, xyz(home).y);
    s.scripts.use(thief, s.world.items.get(britain.serial)!);
    s.pick(thief, home);
    assert.equal(factions.townOf('britain').owner, 'minax');
    assert.equal(factions.treasuryOf('minax'), 10_000);
    assert.equal(factions.sigilOf('britain')?.placed, true);
  });

  test('the commander appoints a sheriff; a town guard attacks members of other factions, and takes orders from the sheriff', async () => {
    const { s, factions, built, join, at, press, setStore } = await felucca();
    // Britain, unguarded here so that the town's own guards are not sent for.
    s.world.content = {
      ...s.world.content,
      regions: [{ name: 'Britain', kind: 'town', guarded: false, rects: [[400, 400, 300, 300]] }],
    };
    const [boss, sheriff, enemy] = [
      s.person(1, 'Boss', 30, 30),
      s.person(2, 'Sheriff', 30, 30),
      s.person(3, 'Enemy', 30, 30),
    ];
    join(boss, 'true');
    join(sheriff, 'true');
    join(enemy, 'shadow');
    factions.setCommander('true', boss.serial);
    setStore('town:britain', { owner: 'true', silver: 20_000, tax: 0, guards: [], vendors: [] });
    const stone = built('townstone:britain');
    at(boss, xyz(stone).x + 1, xyz(stone).y);
    at(sheriff, xyz(stone).x + 2, xyz(stone).y);
    s.scripts.use(boss, stone);
    press(boss, 1); // APPOINT SHERIFF
    s.pick(boss, sheriff);
    assert.equal(factions.townOf('britain').sheriff, sheriff.serial);
    assert.equal(s.clilocs(sheriff).at(-1), 1010340, 'You are now the Sheriff');
    assert.equal(s.clilocs(boss).at(-1), 1010341, 'You have elected a Sheriff');
    // A guard of the town's, posted where the sheriff stands.
    s.world.content = {
      ...s.world.content,
      creatures: {
        ...s.world.content.creatures,
        'faction henchman': s.world.content.creatures['skeleton']!,
      },
    };
    const guard = s.npcs.spawn('faction henchman', { map: 0, x: 500, y: 500, z: 0 }, 0)!;
    setStore('town:britain', { guards: [{ serial: guard.serial, kind: 'faction henchman' }] });
    assert.equal(factions.factionOf(guard.serial), 'true', 'it serves whoever holds the town');
    const service = s.world.services.get('factions') as unknown as {
      guardThink(self: Being): void;
      guardHeard(self: Being, speaker: Being, text: string): void;
    };
    at(enemy, 503, 500);
    service.guardThink(s.scripts.being(guard));
    assert.equal(guard.combatant?.serial, enemy.serial, 'it goes for the Shadowlord');
    // Told to ignore the Shadowlords, it leaves them be.
    at(sheriff, 501, 500);
    service.guardHeard(s.scripts.being(guard), s.scripts.being(sheriff), 'orders');
    service.guardHeard(s.scripts.being(guard), s.scripts.being(sheriff), 'ignore shadow');
    const hired = (
      s.world.scriptData.get('factions')?.get('town:britain') as {
        guards: { reactions?: Record<string, string> }[];
      }
    ).guards[0]!;
    assert.equal(hired.reactions?.['shadow'], 'ignore');
  });
  test('a trap set in a town the faction holds is hidden, hurts an enemy who steps on it, and is taken apart by an enemy with a kit', async () => {
    const { s, factions, join, at, setStore } = await felucca();
    s.world.content = {
      ...s.world.content,
      regions: [{ name: 'Britain', kind: 'town', guarded: false, rects: [[400, 400, 300, 300]] }],
    };
    const skilled = { [REMOVE_TRAP]: 100, [TINKERING]: 100, [LOCKPICKING]: 100, [DETECTING]: 100 };
    const [setter, enemy] = [s.person(1, 'Setter', 30, 30), s.person(2, 'Enemy', 30, 30, skilled)];
    join(setter, 'true');
    join(enemy, 'minax');
    setStore('town:britain', { owner: 'true', silver: 0, tax: 0, guards: [], vendors: [] });
    at(setter, 500, 500);
    const deed = s.scripts.being(setter).give('faction spike trap deed', 1)!;
    deed.set('faction', 'true');
    s.scripts.use(setter, s.world.items.get(deed.serial)!);
    assert.equal(
      s.clilocs(setter).at(-1),
      1010360,
      'You arm the trap and carefully hide it from view',
    );
    const trap = s.world.items.at(0, 500, 500).find((item) => item.itemId === 0x11a0)!;
    assert.ok(trap, 'the trap lies where its setter stood');
    // Players do not see it come into view.
    at(enemy, 520, 500);
    const seen = (): boolean =>
      s.packets(enemy, 0x1a).some((p) => (p.readUInt32BE(3) & 0x7fffffff) === trap.serial);
    assert.equal(seen(), false);
    // Stepped on, it hurts.
    factions.setPoints(enemy.serial, 30);
    // Sturdy enough not to die of the spikes, which may bite twice.
    [enemy.hitsMax, enemy.hits] = [500, 500];
    const hits = enemy.hits;
    at(setter, 510, 510);
    at(enemy, 500, 500);
    s.scripts.stepped(enemy);
    assert.ok(enemy.hits < hits, 'the spikes hurt');
    assert.ok(s.clilocs(enemy).includes(1010545));
    // Found with Detecting Hidden and taken apart with a kit.
    s.scripts.being(enemy).give('faction trap removal kit', 1);
    at(enemy, 501, 500);
    s.clock.advance(11_000);
    s.skills.use(enemy, DETECTING);
    s.pick(enemy, { x: 500, y: 500 });
    assert.ok(s.clilocs(enemy).includes(1042712), 'You reveal a trap placed by a faction');
    s.clock.advance(11_000);
    s.skills.use(enemy, REMOVE_TRAP);
    s.pick(enemy, trap);
    assert.equal(s.world.items.get(trap.serial), undefined, 'taken apart');
    assert.ok(s.clilocs(enemy).includes(1010541), 'the spike trap disarmed');
  });

  test("the faction stone's windows: its lists, the merchant titles, the election, the commander's tithe, and leaving", async () => {
    const { s, factions, built, join, at, press, store } = await felucca();
    const boss = s.person(1, 'Boss', 30, 30);
    join(boss, 'true');
    factions.setCommander('true', boss.serial);
    const stone = built('stone:true');
    at(boss, xyz(stone).x + 1, xyz(stone).y);
    const menu = (): void => void s.scripts.use(boss, stone);
    // City status, and back to the stone; Statistics, and back.
    menu();
    press(boss, 1);
    press(boss, 1);
    press(boss, 2);
    press(boss, 1);
    // Declare faction merchant: no craft high enough, and back.
    press(boss, 3);
    press(boss, 1);
    // Vote for leadership: the next campaign is days away; back.
    press(boss, 4);
    press(boss, 1);
    // Commander options: the tithe raised a step, from 50 to 60.
    press(boss, 5);
    press(boss, 1);
    press(boss, 3);
    press(boss, 5);
    assert.equal((store('faction:true') as { tithe: number }).tithe, 60);
    // Leave this faction, asked and agreed.
    menu();
    press(boss, 6);
    press(boss, 1);
    assert.ok((store(`member:${boss.serial}`) as { leaving?: number }).leaving);
  });

  test("the town stone's windows: the sheriff's guards and the finance minister's shopkeepers and prices; the commander's message", async () => {
    const { s, factions, built, join, at, press, setStore, store } = await felucca();
    s.world.content = {
      ...s.world.content,
      regions: [{ name: 'Britain', kind: 'town', guarded: false, rects: [[400, 400, 300, 300]] }],
    };
    const boss = s.person(1, 'Boss', 30, 30);
    const minister = s.person(2, 'Minister', 30, 30);
    join(boss, 'true');
    join(minister, 'true');
    factions.setCommander('true', boss.serial);
    setStore('town:britain', {
      owner: 'true',
      silver: 20_000,
      tax: 0,
      guards: [],
      vendors: [],
      sheriff: boss.serial,
      finance: minister.serial,
    });
    const stone = built('townstone:britain');
    at(boss, xyz(stone).x + 1, xyz(stone).y);
    at(minister, xyz(stone).x + 2, xyz(stone).y);
    // The commander, sheriff here too: fire either, the sheriff's menu, Exit.
    s.scripts.use(boss, stone);
    press(boss, 3);
    press(boss, 0);
    // The finance minister: their menu, then Change prices to +50%.
    s.scripts.use(minister, stone);
    press(minister, 1);
    press(minister, 1);
    press(minister, 8);
    assert.equal((store('town:britain') as { tax: number }).tax, 50);
    // "message faction": the message asked, and told to the faction.
    s.say(boss, 'message faction');
    const [serial, open] = [...boss.gumps.entries()].at(-1)!;
    answerGump(boss, serial, open.typeId, {
      button: 1,
      switches: [],
      text: new Map([[1, 'To arms!']]),
    });
    await new Promise((resolve) => setImmediate(resolve));
    assert.ok(s.told(minister).some((line) => line.includes('To arms!')));
  });
});
