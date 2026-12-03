import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { AccountStore } from '../src/accounts/account-store.ts';
import type { Being, Thing } from '../src/scripting/index.ts';
import { answerGump } from '../src/world/interaction.ts';
import { HouseSystem } from '../src/world/houses.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { MultiData } from '../src/world/multis.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { scene, withLuck } from './support/scene.ts';
import { buildMultiFiles, testTerrain } from './support/terrain.ts';
import { recordWindows } from './support/window-goldens.ts';

recordWindows('quick-win-windows');

/**
 * The game's own windows of the first wave of the move onto the window
 * library, each shown and answered as the client would: the harpsichord's
 * songs, a puzzle chest's lock and its status, the thief's disguise kit, a
 * monster statuette's switch, the insurance auto-renewal confirmation, the
 * Bank Actions window and its help, and a hitching post's Set Access. Their
 * golden, written before the move, proves each is sent as it was. In a
 * stone-and-plaster house at 40, 40 of Pat's, in Time of Legends, with every
 * character on an account of its own.
 */

const LOCKPICKING = SKILL_NAMES.indexOf('Lockpicking');
const KIT = 0x0e05;

async function town() {
  const s = scene();
  const terrain = testTerrain();
  s.world.tileData = terrain.data;
  s.world.map(0).tiles = terrain.tiles;
  const { index, data } = buildMultiFiles();
  s.world.multis = MultiData.parse(index, data);
  s.world.setEra('tol', { by: 'a test', backup: null });
  const store = new AccountStore([], () => undefined);
  const accountOf = new Map<number, string>();
  s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
  s.scripts.attach({
    server: {
      save: async () => undefined,
      saveStats: { lastMs: 0, maxMs: 0, rows: 0 },
      cities: [],
      accountOf: (serial) => accountOf.get(serial),
      accountGold: (name) => {
        const account = store.get(name);
        return account ? (account.gold ?? 0) : undefined;
      },
      setAccountGold: (name, gold) => {
        const account = store.get(name);
        return account !== undefined && store.setGold(account, gold);
      },
    },
  });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const person = async (
    serial: number,
    name: string,
    x: number,
    y: number,
    skills: Record<number, number> = {},
  ): Promise<Mobile> => {
    const m = s.person(serial, name, x, y, skills);
    await store.createAccount(name.toLowerCase(), 'secret');
    store.get(name.toLowerCase())!.characters[0] = serial;
    accountOf.set(serial, name.toLowerCase());
    return m;
  };
  const pat = await person(1, 'Pat', 40, 46);
  const deed = s.scripts.being(pat).give('stone-and-plaster house deed', 1)!;
  s.scripts.use(pat, s.world.items.get(deed.serial)!);
  s.pick(pat, { x: 40, y: 44 });
  assert.ok([...s.world.houses.values()][0], 'the house stands');
  const floor = (x: number, y: number): number =>
    s.scripts.engine.standableZ({ map: 0, x, y }) ?? 0;
  s.world.relocate(pat, { x: 40, y: 40, z: floor(40, 40) });
  const being = (m: Mobile): Being => s.scripts.being(m);
  const thing = (item: ItemRecord): Thing => s.scripts.thing(item);
  const service = <T>(name: string): T => s.world.services.get(name) as unknown as T;
  /** Something made in the house, on its floor. */
  const inHouse = (kind: string, x = 41, y = 40): Thing =>
    thing(s.scripts.createItem(kind, { kind: 'world', map: 0, x, y, z: floor(x, y) })!);
  /** The last window of a kind someone has open, if any. */
  const open = (m: Mobile, kind?: number) =>
    [...m.gumps.entries()]
      .filter(([, one]) => kind === undefined || one.typeId === 0x5000 + kind)
      .at(-1);
  /** Presses a button of the last window open (of a kind), with round buttons and ticks on. */
  const press = (m: Mobile, button: number, switches: number[] = [], kind?: number): void => {
    const found = open(m, kind);
    assert.ok(found, `${m.name} has no window open`);
    answerGump(m, found[0], found[1].typeId, { button, switches, text: new Map() });
  };
  return { s, pat, person, floor, being, thing, service, inHouse, open, press };
}

describe("the first wave's classic windows, as the game sends them", () => {
  test("the harpsichord's songs: each fed in with its button, Stop Song, CANCEL", async () => {
    const { s, pat, being, inHouse, press, service } = await town();
    const piece = inHouse('harpsichord');
    // Its songs are kept with its deed by the add-ons: three fed in.
    const addons = service<{ deedDataOf(piece: Thing): Record<string, unknown> | undefined }>(
      'addons',
    );
    const deedDataOf = addons.deedDataOf.bind(addons);
    addons.deedDataOf = (one) =>
      one.serial === piece.serial ? { songs: [88, 91, 99] } : deedDataOf(one);
    const harpsichords = service<{ use(piece: Thing, by: Being): void }>('harpsichords');
    // Used by a friend of its house: Pat owns it.
    harpsichords.use(piece, being(pat));
    const before = s.packets(pat, 0x6d).length;
    press(pat, 2); // the second song
    assert.equal(s.packets(pat, 0x6d).length, before + 1, 'it plays');
    harpsichords.use(piece, being(pat));
    press(pat, 4); // Stop Song
    addons.deedDataOf = deedDataOf;
    harpsichords.use(piece, being(pat));
  });

  test("a puzzle chest's lock, with its hints and the last guess; a wrong guess's status beside it", async () => {
    const { s, person, inHouse, press, service, being } = await town();
    const picker = await person(2, 'Picker', 41, 41, { [LOCKPICKING]: 100 });
    s.world.relocate(picker, { x: 41, y: 41, z: picker.z });
    const chest = withLuck(0.3, () => inHouse('puzzle chest', 41, 40));
    const chests = service<{ use(chest: Thing, by: Being): void }>('puzzle-chests');
    chests.use(chest, being(picker));
    // The third cylinder into the second pedestal (the round buttons are 1 to 5), then submitted.
    press(picker, 3, [2]);
    withLuck(0.99, () => press(picker, 9, [2]));
    // Opened again: the last guess is shown with it.
    chests.use(chest, being(picker));
    const novice = await person(3, 'Novice', 41, 41);
    chests.use(chest, being(novice));
  });

  test('the disguise kit: hair and beards for a man, hair alone for a woman', async () => {
    const { s, person, being, press } = await town();
    const thief = await person(2, 'Thief', 41, 41);
    being(thief).save('npcGuild', 'thief guildmaster');
    s.scripts.use(thief, s.give(thief, KIT));
    press(thief, 0);
    const her = await person(3, 'Her', 41, 41);
    her.female = true;
    her.body = 401;
    being(her).save('npcGuild', 'thief guildmaster');
    s.scripts.use(her, s.give(her, KIT));
  });

  test("a monster statuette's switch, turned on and then off", async () => {
    const { pat, being, inHouse, press, service } = await town();
    const statuette = inHouse('dragon statuette');
    const statuettes = service<{ use(statuette: Thing, by: Being): void }>('statuettes');
    statuettes.use(statuette, being(pat));
    press(pat, 1);
    assert.equal(statuette.data['turnedOn'], true);
    statuettes.use(statuette, being(pat));
    press(pat, 2);
    assert.equal(statuette.data['turnedOn'], true, 'cancelled');
  });

  test('the insurance auto-renewal: disabled once confirmed', async () => {
    const { s, pat, being, press, service } = await town();
    being(pat).save('autoRenewInsurance', true);
    const insurance = service<{
      selfMenu(who: Being): { cliloc: number; run(): void }[];
    }>('insurance');
    // From Stygian Abyss, one's own menu opens the insurance window, whose auto-renew button asks.
    insurance
      .selfMenu(being(pat))
      .find((one) => one.cliloc === 1114299)
      ?.run();
    press(pat, 1); // auto-renew
    press(pat, 1); // DISABLE IT
    assert.equal(being(pat).saved['autoRenewInsurance'], undefined);
    assert.ok(s.clilocs(pat).includes(1061075));
  });

  test('the Bank Actions window, and its help', async () => {
    const { pat, being, press, service } = await town();
    const gold = service<{
      deposit(who: Being, amount: number, why: string): boolean;
      setSecure(who: Being, amount: number): void;
      bankActions(who: Being): void;
    }>('account-gold');
    gold.deposit(being(pat), 1_234_567_890, 'test');
    gold.setSecure(being(pat), 5000);
    gold.bankActions(being(pat));
    press(pat, 1, [], 0x7a01); // Help
  });

  test("a hitching post's Set Access, the level in force in gold", async () => {
    const { s, pat, being, inHouse, press, service } = await town();
    const post = inHouse('hitching post');
    post.set('lockedDown', pat.serial);
    const posts = service<{
      thingMenu(viewer: Being, thing: Thing): { cliloc: number; run(): void }[];
    }>('house-hitching-posts');
    const setAccess = (): void =>
      posts
        .thingMenu(being(pat), post)
        .find((one) => one.cliloc === 3006203)
        ?.run();
    setAccess();
    press(pat, 3); // Friends
    assert.equal(post.data['level'], 'friend');
    assert.ok(s.clilocs(pat).includes(1061280));
    setAccess();
    press(pat, 3);
    assert.equal(s.clilocs(pat).at(-1), 1061281, 'Access level unchanged.');
  });
});
