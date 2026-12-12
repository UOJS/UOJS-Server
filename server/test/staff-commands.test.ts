import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { buildApi } from '../src/admin/admin-api.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { scene } from './support/scene.ts';
import { TEST_MAPS } from './support/terrain.ts';
import { startTestServer, type TestServer } from './support/client.ts';

async function setUp() {
  const s = scene();
  await s.scripts.load(null);
  const gm = s.person(1, 'GM', 30, 30);
  gm.accessLevel = 1;
  const pat = s.person(2, 'Pat', 32, 30);
  /** Types a command, then answers each cursor it hands out in turn: what they are told after the last click (after the command, if there is none). */
  const run = (
    who: Mobile,
    text: string,
    ...picks: (Mobile | { x: number; y: number } | Parameters<typeof s.pick>[1])[]
  ): string[] => {
    const before = s.told(who).length;
    assert.equal(s.scripts.command(who, text), true, `${text} is not a command`);
    let from = before;
    for (const pick of picks) {
      from = s.told(who).length;
      s.pick(who, pick);
    }
    return s.told(who).slice(from);
  };
  return { s, gm, pat, run };
}

describe("ServUO's staff commands", () => {
  test('[where says the spot and regions; [go takes you to a player by name; [tele to where you click', async () => {
    const { s, gm, pat, run } = await setUp();
    assert.match(run(gm, '[where')[0] ?? '', /You are at 30 30 0/);
    s.world.relocate(pat, { x: 60, y: 61, z: 0 });
    run(gm, '[go pat');
    assert.deepEqual([gm.x, gm.y], [60, 61]);
    run(gm, '[tele', { x: 40, y: 41 });
    assert.deepEqual([gm.x, gm.y], [40, 41]);
  });

  test('[go takes a map: by its name at the end, in one word or two, to a spot or a town', async () => {
    const s = scene([
      { ...TEST_MAPS[0]!, name: 'Felucca' },
      { ...TEST_MAPS[0]!, id: 1, name: 'Trammel' },
      { ...TEST_MAPS[0]!, id: 5, name: 'Ter Mur' },
    ]);
    await s.scripts.load(null);
    const gm = s.person(1, 'GM', 30, 30);
    gm.accessLevel = 1;
    s.scripts.command(gm, '[go 40 41 trammel');
    assert.deepEqual([gm.map, gm.x, gm.y], [1, 40, 41]);
    s.scripts.command(gm, '[go 50 51 0 Ter Mur');
    assert.deepEqual([gm.map, gm.x, gm.y], [5, 50, 51]);
    // No map named: this one.
    s.scripts.command(gm, '[go 60 61');
    assert.deepEqual([gm.map, gm.x, gm.y], [5, 60, 61]);
    s.scripts.command(gm, '[go 20 21 felucca');
    assert.deepEqual([gm.map, gm.x, gm.y], [0, 20, 21]);
  });

  test("[go <place> by its name or a few words of it, of the world's era; [places finds them", async () => {
    const s = scene([
      { ...TEST_MAPS[0]!, name: 'Felucca' },
      { ...TEST_MAPS[0]!, id: 1, name: 'Trammel' },
    ]);
    await s.scripts.load(null);
    // The places as content/places.json gives them, once the scripts have loaded the content.
    Object.assign(s.world.content, {
      places: [
        { name: 'Despise Level 2', path: ['Dungeons', 'Despise'], map: 0, x: 40, y: 41, z: 0 },
        { name: 'Despise Level 2', path: ['Dungeons', 'Despise'], map: 1, x: 42, y: 43, z: 0 },
        { name: 'Despise Entrance', path: ['Dungeons', 'Despise'], map: 0, x: 44, y: 45, z: 0 },
        { name: 'Valor', path: ['Shrines'], map: 0, x: 50, y: 51 },
        { name: 'East Britain Bank', path: ['Towns', 'Britain'], map: 0, x: 60, y: 61, z: 0 },
        {
          name: 'The First Bank of Britain',
          path: ['Towns', 'Britain'],
          map: 0,
          x: 62,
          y: 63,
          z: 0,
        },
        { name: 'Elf Garden', path: ['Landmarks'], map: 0, x: 52, y: 53, since: 'ml' },
      ],
    });
    const gm = s.person(1, 'GM', 30, 30);
    gm.accessLevel = 1;
    const told = (text: string): string[] => {
      const before = s.told(gm).length;
      s.scripts.command(gm, text);
      return s.told(gm).slice(before);
    };
    // By its name: this map's before another's.
    assert.match(
      told('[go despise level 2')[0] ?? '',
      /You go to Despise Level 2 \(Dungeons, Despise, Felucca\)/,
    );
    assert.deepEqual([gm.map, gm.x, gm.y], [0, 40, 41]);
    told('[go despise level 2 trammel');
    assert.deepEqual([gm.map, gm.x, gm.y], [1, 42, 43]);
    // A few words, little ones not needed; a place with no height stands on the ground.
    told('[go shrine of valor');
    assert.deepEqual([gm.map, gm.x, gm.y], [0, 50, 51]);
    // More than one answers: they are listed, and nobody moves.
    const listed = told('[go despise');
    assert.match(listed[0] ?? '', /^3 places answer to that/);
    assert.equal(listed.length, 4);
    assert.deepEqual([gm.map, gm.x, gm.y], [0, 50, 51]);
    // Two names hold the words, one as said: that one ("britain bank", the help's own example).
    assert.match(told('[go britain bank')[0] ?? '', /You go to East Britain Bank/);
    assert.deepEqual([gm.map, gm.x, gm.y], [0, 60, 61]);
    // Not of the world's era.
    assert.match(told('[go elf garden')[0] ?? '', /No place, starting city or player/);
    assert.deepEqual([gm.x, gm.y], [60, 61]);
    // Said alone, the Go window (go-window.test.ts); only little words: how to use it, not every place.
    assert.deepEqual(told('[go'), []);
    assert.match(told('[go of the')[0] ?? '', /^Usage: \[go/);
    // [places: words, or the groups of this map.
    const found = told('[places despise felucca');
    assert.equal(found[0], '2 places:');
    assert.ok(
      found.some((line) => line === 'Despise Entrance (Dungeons, Despise, Felucca) at 44, 45'),
    );
    assert.match(
      told('[places')[0] ?? '',
      /^Places on Felucca: Dungeons \(2\), Shrines \(1\), Towns \(2\)\./,
    );
  });

  test('[who lists the players in the game', async () => {
    const { gm, run } = await setUp();
    run(gm, '[who');
    assert.ok([...gm.gumps.values()].length > 0, 'a window of players');
  });

  test('[kill and [res on one clicked; with a range, all around as before', async () => {
    const { s, gm, pat, run } = await setUp();
    assert.deepEqual(run(gm, '[kill', pat), ['They have been killed.']);
    assert.equal(pat.dead, true);
    assert.deepEqual(run(gm, '[kill', pat), ['They are already dead.']);
    assert.deepEqual(run(gm, '[res', pat), ['They have been resurrected.']);
    assert.equal(pat.dead, false);
    s.scripts.command(pat, '[kill');
    assert.equal(pat.targetRequest, undefined, 'not a command for a player');
  });

  test('[hide and [unhide, [freeze and [unfreeze', async () => {
    const { gm, pat, run, s } = await setUp();
    const shown = () => [...s.packets(gm, 0x70), ...s.packets(gm, 0xc0)].length;
    const before = shown();
    run(gm, '[hide', pat);
    assert.equal(pat.hidden, true);
    assert.ok(shown() > before, 'a puff of smoke where they stood');
    const heard = () => s.packets(gm, 0x54).map((p) => p.readUInt16BE(2));
    assert.deepEqual(
      heard().filter((id) => id === 0x1fe),
      [0x1fe],
      'the teleport sound going, once',
    );
    run(gm, '[unhide', pat);
    assert.equal(pat.hidden, false);
    assert.ok(heard().includes(0x1fd), 'the reveal sound coming back');
    // Staff too, themselves: what the game does to reveal someone leaves staff hidden, but [unhide does not.
    run(gm, '[hide', gm);
    assert.equal(gm.hidden, true);
    run(gm, '[unhide', gm);
    assert.equal(gm.hidden, false);
    run(gm, '[self hide');
    run(gm, '[self unhide');
    assert.equal(gm.hidden, false);
    run(gm, '[freeze', pat);
    assert.equal(pat.frozen, true);
    assert.equal(pat.paralyzed, true, 'held as by a spell: no step and no casting');
    // No cure frees them.
    s.scripts.being(pat).setParalyzed(false);
    assert.equal(pat.paralyzed, true);
    assert.ok(s.events.some((e) => e.type === 'staff.frozen'));
    run(gm, '[unfreeze', pat);
    assert.equal(pat.paralyzed, false);
  });

  test('[blessed: nothing can harm them, they harm nothing, a yellow name; saved, and set by [set', async () => {
    const { gm, pat, run, s } = await setUp();
    assert.deepEqual(run(gm, '[blessed'), [
      'You are blessed: nothing can harm you, and you can harm nothing.',
    ]);
    assert.equal(s.world.characters.get(1)?.blessed, true, 'saved with the character');
    assert.equal(s.scripts.being(gm).invulnerable, true);
    assert.equal(s.world.law.notoriety(pat, gm), 7, 'a yellow name');
    assert.ok(s.world.forbidden?.('harm', pat, gm), 'they cannot be harmed');
    assert.ok(s.world.forbidden?.('harm', gm, pat), 'nor can they harm');
    assert.ok(s.events.some((e) => e.type === 'staff.blessed'));
    run(gm, '[blessed off');
    assert.equal(s.world.characters.get(1)?.blessed, undefined);
    assert.equal(s.world.forbidden?.('harm', pat, gm), undefined);
    assert.notEqual(s.world.law.notoriety(pat, gm), 7);
    // Through [set, on a player only.
    assert.deepEqual(run(gm, '[set blessed true', pat), ['Property has been set.']);
    assert.equal(s.scripts.being(pat).blessed, true);
    assert.deepEqual(run(gm, '[get blessed', pat), ['blessed = true']);
  });

  test("a blessing is told once whichever way it comes; a blessed owner's pet keeps its own standing", async () => {
    const { gm, pat, run, s } = await setUp();
    const told = () => s.events.filter((e) => e.type === 'staff.blessed').length;
    run(gm, '[set blessed true', pat);
    assert.equal(told(), 1, '[set blessed is told');
    run(gm, '[set blessed true', pat);
    assert.equal(told(), 1, 'nothing changed, nothing told');
    run(gm, '[set blessed false', pat);
    assert.ok(s.events.some((e) => e.type === 'staff.unblessed'));
    run(gm, '[blessed on');
    const mine = s.events.filter((e) => e.type === 'staff.blessed').at(-1);
    assert.equal(mine?.data['by'], 'GM', 'who did it, where known');
    run(gm, '[blessed off');
    // Pat's pet: not yellow when Pat is blessed, and striking it is the crime it would be.
    run(gm, '[spawn horse');
    const horse = [...s.world.mobiles.values()].find((one) => one.npc?.kind === 'horse');
    assert.ok(horse?.npc);
    horse.npc.master = pat.serial;
    const other = s.person(3, 'Other', 31, 30);
    const before = s.world.law.notoriety(other, horse);
    run(gm, '[set blessed true', pat);
    assert.equal(s.world.law.notoriety(other, pat), 7, 'Pat is yellow');
    assert.equal(s.world.law.notoriety(other, horse), before, 'the pet is not');
    s.world.law.harmful(other, horse);
    assert.equal(s.scripts.being(other).criminal, true, 'harming an innocent pet is a crime');
  });

  test('runCommand says whether the command was theirs and ran', async () => {
    const { gm, s } = await setUp();
    const being = s.scripts.being(gm);
    assert.equal(being.runCommand('where'), true);
    assert.equal(being.runCommand('nosuchcommand'), false, 'no such command');
    s.world.staffMay = (_mobile, permission) => permission !== 'command:where';
    assert.equal(being.runCommand('where'), false, 'one their rank may not use');
    assert.equal(s.scripts.command(gm, '[where'), true, 'typed, it is still taken as a command');
  });

  test("[squelch stops a player's words, and is saved; staff cannot act on their equals", async () => {
    const { gm, pat, run, s } = await setUp();
    run(gm, '[squelch', pat);
    assert.equal(s.world.characters.get(2)?.props?.['squelched'], true);
    assert.equal(
      s.world.forbidden?.('speak', pat, 'hello'),
      'You can not say anything, you have been muted.',
    );
    run(gm, '[unsquelch', pat);
    assert.equal(s.world.forbidden?.('speak', pat, 'hello'), undefined);
    const other = s.person(3, 'Other GM', 31, 31);
    other.accessLevel = 1;
    assert.deepEqual(run(gm, '[freeze', other), [
      'You do not have the required access level to do this.',
    ]);
    assert.equal(other.frozen, false);
  });

  test('[get and [set a short list of properties, checked as they are set', async () => {
    const { gm, pat, run, s } = await setUp();
    assert.deepEqual(run(gm, '[get str', pat), ['str = 60']);
    assert.deepEqual(run(gm, '[set str 80', pat), ['Property has been set.']);
    assert.equal(pat.str, 80);
    assert.deepEqual(run(gm, '[set fame 40000', pat), [
      'That must be a whole number from 0 to 32000.',
    ]);
    run(gm, '[set name Patricia', pat);
    assert.equal(s.world.characters.get(2)?.name, 'Patricia');
    assert.match(run(gm, '[get wings', pat)[0] ?? '', /no property "wings"/);
    const gold = s.give(pat, 0x0eed, 10);
    run(gm, '[set amount 25', gold);
    assert.equal(gold.amount, 25);
    run(gm, '[set hue 0x21', gold);
    assert.equal(gold.hue, 0x21);
  });

  test('[dupe copies into your pack; [delete removes things and creatures, never players; [move and [wipe', async () => {
    const { gm, pat, run, s } = await setUp();
    const dagger = s.give(pat, 0x0f52);
    run(gm, '[dupe 2', dagger);
    const pack = s.world.items.equippedOn(gm.serial, 21)!;
    assert.equal(
      s.world.items.childrenOf(pack.serial).filter((i) => i.itemId === 0x0f52).length,
      2,
    );
    assert.deepEqual(run(gm, '[delete', pat), ['You can not delete players.']);
    run(gm, '[delete', dagger);
    assert.equal(s.world.items.get(dagger.serial), undefined);
    const rock = s.world.items.create(0x1363, { kind: 'world', map: 0, x: 35, y: 35, z: 0 });
    run(gm, '[move', rock, { x: 36, y: 37 });
    assert.deepEqual(
      [rock.place.kind === 'world' && rock.place.x, rock.place.kind === 'world' && rock.place.y],
      [36, 37],
    );
    const cow = s.npcs.spawn('cow', { map: 0, x: 37, y: 36, z: 0 }, 0)!;
    assert.match(
      run(gm, '[wipe', { x: 34, y: 34 }, { x: 38, y: 38 }).at(-1) ?? '',
      /Wiped 1 items and 1 creatures/,
    );
    assert.equal(s.world.mobiles.has(cow.serial), false);
    assert.equal(s.world.mobiles.has(pat.serial), true);
  });

  test('[get knows only its own properties; what one of a higher rank carries is not to be read, set or deleted', async () => {
    const { gm, pat, run, s } = await setUp();
    assert.match(run(gm, '[get constructor', pat)[0] ?? '', /no property "constructor"/);
    assert.match(run(gm, '[get __proto__', pat)[0] ?? '', /no property "__proto__"/);
    const admin = s.person(3, 'Admin', 31, 31);
    admin.accessLevel = 2;
    const refused = ['You do not have the required access level to do this.'];
    assert.deepEqual(run(gm, '[get account', admin), refused);
    const ring = s.give(admin, 0x108a);
    assert.deepEqual(run(gm, '[get hue', ring), refused);
    assert.deepEqual(run(gm, '[set hue 0x21', ring), refused);
    assert.equal(ring.hue, 0);
    assert.deepEqual(run(gm, '[delete', ring), refused);
    assert.ok(s.world.items.get(ring.serial), 'still there');
    // An administrator may.
    assert.deepEqual(run(admin, '[delete', s.give(gm, 0x108a)), ['Deleted.']);
  });

  test('[who and [go do not find one hidden who outranks the asker', async () => {
    const { gm, run, s } = await setUp();
    const admin = s.person(3, 'Admin', 50, 52);
    admin.accessLevel = 2;
    /** The words of the last window the GM was sent: its lines, as the plain packet has them. */
    const words = (): string =>
      (s.packets(gm, 0xb0).at(-1) ?? Buffer.alloc(0)).toString('latin1').replaceAll('\0', '');
    run(gm, '[who');
    assert.match(words(), /Admin/);
    s.scripts.being(admin).hide();
    run(gm, '[who');
    assert.doesNotMatch(words(), /Admin/);
    run(gm, '[go admin');
    assert.notDeepEqual([gm.x, gm.y], [50, 52]);
    // One of their own rank is found, hidden or not.
    gm.accessLevel = 2;
    run(gm, '[go admin');
    assert.deepEqual([gm.x, gm.y], [50, 52]);
  });

  test("[skill sets one's own skill and [setskill another's, each held to the most they may have", async () => {
    const { gm, pat, run, s } = await setUp();
    assert.deepEqual(run(gm, '[skill magery 80'), ['Skill 25 set to 80.']);
    assert.equal(s.scripts.being(gm).baseSkill('Magery'), 80);
    assert.deepEqual(run(gm, '[setskill magery 90', pat), ['Skill 25 set to 90.']);
    assert.equal(s.scripts.being(pat).baseSkill('Magery'), 90);
    // More than they may have: what it came to is said.
    assert.match(
      run(gm, '[setskill magery 120', pat)[0] ?? '',
      /^Skill 25 set to 100, the most they may have of it\.$/,
    );
    assert.match(run(gm, '[setskill magery 300')[0] ?? '', /^Usage: \[setskill/);
    // Any skill by its name as the client has it, in any case and with or without its spaces, or by number.
    assert.deepEqual(run(gm, '[skill camping 80'), ['Skill 10 set to 80.']);
    assert.equal(s.scripts.being(gm).baseSkill('Camping'), 80);
    assert.deepEqual(run(gm, '[setskill Animal Taming 70', pat), ['Skill 35 set to 70.']);
    assert.equal(s.scripts.being(pat).baseSkill('Animal Taming'), 70);
    assert.deepEqual(run(gm, '[skill animaltaming 60'), ['Skill 35 set to 60.']);
    assert.deepEqual(run(gm, '[skill 21 40'), ['Skill 21 set to 40.']);
    assert.deepEqual(run(gm, '[skill Bowcraft/Fletching 55'), ['Skill 8 set to 55.']);
    assert.equal(s.scripts.being(gm).baseSkill('Hiding'), 40);
    assert.deepEqual(run(gm, '[skill evaluatingintelligence 30'), ['Skill 16 set to 30.']);
    // The Second Age's client calls Discordance "Enticement" and Item Identification "Item ID".
    assert.deepEqual(run(gm, '[skill Enticement 50'), ['Skill 15 set to 50.']);
    assert.deepEqual(run(gm, '[skill Item ID 45'), ['Skill 3 set to 45.']);
    assert.deepEqual(run(gm, '[skill Item Identification 40'), ['Skill 3 set to 40.']);
    assert.deepEqual(run(gm, '[skill discordance 55'), ['Skill 15 set to 55.']);
    assert.match(run(gm, '[skill flying 50')[0] ?? '', /^Usage: \[skill .*camping/);
    assert.match(run(gm, '[skill 80')[0] ?? '', /^Usage: \[skill/);
    // A stray number is not read as part of the name: the points are never mistaken.
    assert.match(run(gm, '[setskill magery 80 0')[0] ?? '', /^Usage: \[setskill/);
    assert.equal(s.scripts.being(pat).baseSkill('Magery'), 100);
    const other = s.person(3, 'Other GM', 31, 31);
    other.accessLevel = 1;
    assert.deepEqual(run(gm, '[setskill magery 50', other), [
      'You do not have the required access level to do this.',
    ]);
  });

  // [props is its own system's now, tested in props.test.ts.

  test('[self, [multi, [area and [everyone do to many what a command does to one clicked', async () => {
    const { gm, pat, run, s } = await setUp();
    // To oneself, with no click.
    assert.deepEqual(run(gm, '[self set str 90'), ['Property has been set.']);
    assert.equal(gm.str, 90);
    assert.equal(gm.targetRequest, undefined, 'no cursor was handed out');
    // To each clicked in turn, until Escape.
    const cow = s.npcs.spawn('cow', { map: 0, x: 33, y: 30, z: 0 }, 0)!;
    const bull = s.npcs.spawn('cow', { map: 0, x: 34, y: 30, z: 0 }, 0)!;
    run(gm, '[multi kill', cow);
    assert.equal(s.world.mobiles.has(cow.serial) && !cow.dead, false);
    assert.ok(gm.targetRequest, 'asked again');
    s.pick(gm, bull);
    assert.equal(s.world.mobiles.has(bull.serial) && !bull.dead, false);
    assert.ok(gm.targetRequest, 'and again');
    (gm.targetRequest as { onCancel?: () => void } | undefined)?.onCancel?.();
    // To everyone between two corners but oneself, told once.
    const kim = s.person(4, 'Kim', 33, 31);
    assert.deepEqual(run(gm, '[area freeze', { x: 29, y: 29 }, { x: 35, y: 35 }).sort(), [
      'Kim is frozen.',
      'Pat is frozen.',
    ]);
    assert.deepEqual([pat.frozen, kim.frozen, gm.frozen], [true, true, false]);
    // One of their own rank is refused, and the rest done.
    const other = s.person(3, 'Other GM', 31, 31);
    other.accessLevel = 1;
    assert.deepEqual(run(gm, '[area unfreeze', { x: 29, y: 29 }, { x: 35, y: 35 }).sort(), [
      'Kim may move again.',
      'Pat may move again.',
      'You do not have the required access level to do this.',
    ]);
    // To every player in the game but oneself.
    assert.deepEqual(run(gm, '[everyone tell Hello all.').sort(), [
      'Told Kim.',
      'Told Pat.',
      'You do not have the required access level to do this.',
    ]);
    assert.ok(s.told(kim).includes('Hello all.') && !s.told(gm).includes('Hello all.'));
    // Only a command that is done to one clicked.
    assert.match(run(gm, '[everyone shutdown')[0] ?? '', /^Usage: \[everyone <command>, one of: /);
    assert.match(run(gm, '[self ban')[0] ?? '', /^Usage: \[self <command>/);
    // A range after [kill is not for these: only those in the area.
    const far = s.npcs.spawn('cow', { map: 0, x: 32, y: 32, z: 0 }, 0)!;
    const near = s.npcs.spawn('cow', { map: 0, x: 50, y: 50, z: 0 }, 0)!;
    run(gm, '[area kill 30', { x: 49, y: 49 }, { x: 51, y: 51 });
    assert.equal(s.world.mobiles.has(near.serial) && !near.dead, false);
    assert.equal(s.world.mobiles.has(far.serial) && !far.dead, true);
  });

  test('[area keeps the map each corner was clicked on: corners on two maps are refused', async () => {
    const s = scene([TEST_MAPS[0]!, { ...TEST_MAPS[0]!, id: 1, name: 'Trammel' }]);
    await s.scripts.load(null);
    const gm = s.person(1, 'GM', 30, 30);
    gm.accessLevel = 1;
    const cow = s.npcs.spawn('cow', { map: 0, x: 32, y: 32, z: 0 }, 0)!;
    assert.equal(s.scripts.command(gm, '[area kill'), true);
    s.pick(gm, { x: 29, y: 29 });
    s.world.relocate(gm, { map: 1, x: 30, y: 30, z: 0 });
    const from = s.told(gm).length;
    s.pick(gm, { x: 35, y: 35 });
    assert.deepEqual(s.told(gm).slice(from), ['Both corners must be on the same map.']);
    assert.equal(cow.dead, false, 'nothing was done on either map');
  });

  test('[champions status says so when no spawns are raised', async () => {
    const { gm, run } = await setUp();
    assert.deepEqual(run(gm, '[champions status'), [
      'There are no champion spawns. Say [champions to raise them.',
    ]);
  });

  test('[shavehead and [shavebeard take off hair and beard; the API does both', async () => {
    const { s, gm, pat, run } = await setUp();
    const grow = () => {
      s.world.items.create(0x203b, { kind: 'equipped', parent: pat.serial, layer: 11 }); // short hair
      s.world.items.create(0x203e, { kind: 'equipped', parent: pat.serial, layer: 16 }); // long beard
    };
    const on = (layer: number) => s.world.items.equippedOn(pat.serial, layer);
    grow();
    assert.deepEqual(run(gm, '[shavehead', pat), ["Pat's head is shaved."]);
    assert.equal(on(11), undefined);
    assert.ok(on(16), 'the beard is left');
    assert.deepEqual(run(gm, '[shavehead', pat), ['Pat has no hair to shave.']);
    assert.deepEqual(run(gm, '[shavebeard', pat), ["Pat's beard is shaved off."]);
    assert.equal(on(16), undefined);
    assert.ok(
      s.events.some((e) => e.type === 'staff.shaved' && e.data['which'] === 'beard'),
      'staff.shaved sent',
    );
    // Not one of a higher rank.
    const admin = s.person(3, 'Admin', 31, 31);
    admin.accessLevel = 3;
    assert.deepEqual(run(gm, '[shavehead', admin), [
      'You do not have the required access level to do this.',
    ]);
    // The API: both at once; what is not there, refused.
    grow();
    const may = () => true;
    const both = s.scripts.callApi(
      'action',
      'staff',
      'shave',
      { serial: pat.serial, hair: true, beard: true },
      may,
    );
    assert.ok('value' in both, JSON.stringify(both));
    assert.equal(on(11), undefined);
    assert.equal(on(16), undefined);
    const again = s.scripts.callApi(
      'action',
      'staff',
      'shave',
      { serial: pat.serial, hair: true },
      may,
    );
    assert.ok(!('value' in again), 'nothing left to shave');
    const nothing = s.scripts.callApi('action', 'staff', 'shave', { serial: pat.serial }, may);
    assert.ok(!('value' in nothing), 'nothing said to shave');
  });

  test('[bc broadcasts, [sm reaches staff alone, [tell one player', async () => {
    const { gm, pat, run, s } = await setUp();
    run(gm, '[bc The server restarts soon.');
    assert.ok(
      s.told(pat).includes('Staff message from GM:') &&
        s.told(pat).includes('The server restarts soon.'),
    );
    run(gm, '[sm Anyone free?');
    assert.ok(s.told(gm).includes('[GM] Anyone free?'));
    assert.ok(!s.told(pat).includes('[GM] Anyone free?'));
    run(gm, '[tell Please stop.', pat);
    assert.ok(s.told(pat).includes('Please stop.'));
  });
});

describe('the staff commands that reach accounts and the server', () => {
  let ts: TestServer;
  before(async () => {
    ts = await startTestServer();
  });
  after(() => ts.stop());

  test('[ban bans the account of the one clicked; the panel freezes, squelches and kills', async () => {
    const { ctx } = ts.server;
    await ctx.accounts.authenticate('victim', 'secret', true);
    assert.equal(await ctx.scripts.engine.banAccount('victim', true), true);
    assert.equal(ctx.accounts.get('victim')?.banned, true);
    assert.equal(await ctx.scripts.engine.banAccount('nobody', true), false);
    await ctx.scripts.engine.banAccount('victim', false);
    assert.equal(ctx.accounts.get('victim')?.banned, false);
    assert.equal(await ctx.scripts.engine.firewall('10.1.2.3', 'boss'), undefined);
    assert.equal(ctx.security.blockedBy('10.1.2.3')?.by, 'boss');
    const api = buildApi({
      ctx,
      store: undefined as never,
      settings: undefined as never,
      metrics: undefined as never,
      audit: undefined as never,
      access: undefined as never,
      webhooks: undefined as never,
      startedAt: Date.now(),
      endSessionsOf: () => undefined,
      shutdown: undefined,
    });
    const record = {
      serial: 77,
      name: 'Offline',
      female: false,
      body: 400,
      hue: 0,
      map: 0,
      x: 30,
      y: 30,
      z: 0,
      direction: 0,
      str: 50,
      dex: 50,
      int: 50,
    };
    ctx.world.addCharacter(record);
    await api.actions['/api/characters/squelch']!.run({ serial: 77 }, 'boss');
    assert.equal(ctx.world.characters.get(77)?.props?.['squelched'], true);
    // Blessed out of the game too: written to the saved character.
    await api.actions['/api/characters/blessed']!.run({ serial: 77 }, 'boss');
    assert.equal(ctx.world.characters.get(77)?.blessed, true);
    await api.actions['/api/characters/blessed']!.run({ serial: 77, blessed: false }, 'boss');
    assert.equal(ctx.world.characters.get(77)?.blessed, undefined);
    await assert.rejects(
      Promise.resolve().then(() =>
        api.actions['/api/characters/freeze']!.run({ serial: 77 }, 'boss'),
      ),
      /not in the game/,
    );
  });
});
