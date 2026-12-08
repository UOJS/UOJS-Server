import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { readGump } from '@uojs/protocol';
import type { Mobile } from '../src/world/mobile.ts';
import { answerGump } from '../src/world/interaction.ts';
import { canSee, rankChanged } from '../src/world/hiding.ts';
import { scene, type Scene } from './support/scene.ts';

/** The last window a mobile was sent: its words, its buttons by the words beside them, its boxes to type in. */
function windowOf(s: Scene, who: Mobile) {
  const packet = [...s.packets(who, 0xdd), ...s.packets(who, 0xb0)].at(-1);
  assert.ok(packet, `${who.name} was sent no window`);
  const g = readGump(packet);
  const parts = [...g.layout.matchAll(/\{ (\w+) ([^}]*) \}/g)].map((m) => ({
    kind: m[1]!,
    args: m[2]!.trim().split(/\s+/).map(Number),
  }));
  const words = (one: { kind: string; args: number[] } | undefined): string | undefined =>
    one?.kind === 'text'
      ? g.lines[one.args[3]!]
      : one?.kind === 'croppedtext'
        ? g.lines[one.args[5]!]
        : one?.kind === 'htmlgump'
          ? g.lines[one.args[4]!]?.replace(/<[^>]*>/g, '')
          : undefined;
  const buttons = parts.flatMap((one, i) =>
    one.kind === 'button'
      ? [{ id: one.args[6]!, label: words(parts[i + 1]) ?? '', before: words(parts[i - 1]) ?? '' }]
      : [],
  );
  const entries = parts
    .filter((one) => one.kind === 'textentrylimited' || one.kind === 'textentry')
    .map((one) => one.args[5]!);
  return { serial: g.serial, typeId: g.typeId, buttons, entries, text: g.lines.join('\n') };
}

/** Presses the nth button with these words, with words typed in its boxes in order. */
function press(s: Scene, who: Mobile, label: string, typed: readonly string[] = [], nth = 0): void {
  const w = windowOf(s, who);
  const found = w.buttons.filter((one) => one.label === label)[nth];
  assert.ok(found, `no "${label}" among ${w.buttons.map((b) => b.label).join(', ')}`);
  const text = new Map<number, string>();
  typed.forEach((words, i) => {
    if (w.entries[i] !== undefined) text.set(w.entries[i], words);
  });
  answerGump(who, w.serial, w.typeId, { button: found.id, switches: [], text });
}

async function setUp() {
  const s = scene();
  await s.scripts.load(null);
  const gm = s.person(1, 'GM', 30, 30);
  gm.accessLevel = 1;
  const pat = s.person(2, 'Pat', 32, 30);
  assert.equal(s.scripts.command(gm, '[staff'), true);
  return { s, gm, pat };
}

describe('the Staff window: [staff', () => {
  test('lists the players in the game; one chosen is acted on as the commands would', async () => {
    const { s, gm, pat } = await setUp();
    const w = windowOf(s, gm);
    assert.match(w.text, /1 player and 1 staff in the game/);
    // GM first, Pat second.
    press(s, gm, 'Choose', [], 1);
    assert.match(windowOf(s, gm).text, /<BIG>Pat<\/BIG>/);
    assert.match(windowOf(s, gm).text, /Str 60/);
    press(s, gm, 'Freeze');
    assert.equal(pat.frozen, true);
    assert.ok(
      s.events.some((e) => e.type === 'staff.command'),
      'logged as the command is',
    );
    press(s, gm, 'Unfreeze');
    assert.equal(pat.frozen, false);
    press(s, gm, 'Hide');
    assert.equal(pat.hidden, true);
    press(s, gm, 'Reveal');
    assert.equal(pat.hidden, false);
    press(s, gm, 'Bless');
    assert.equal(s.world.characters.get(2)?.blessed, true);
    press(s, gm, 'Unbless');
    assert.equal(s.world.characters.get(2)?.blessed, undefined);
    // A line only they see, typed in the box.
    const before = s.told(pat).length;
    press(s, gm, 'Send', ['', 'Hello there']);
    assert.deepEqual(s.told(pat).slice(before), ['Hello there']);
    // Healed, rested and cured.
    s.scripts.being(pat).damage(20);
    press(s, gm, 'Heal');
    assert.equal(pat.hits, s.scripts.being(pat).hitsMax);
    press(s, gm, 'Bring here');
    assert.deepEqual([pat.x, pat.y], [gm.x, gm.y]);
    // What they wear, in [props at its Worn group.
    press(s, gm, 'Worn');
    const props = [...s.packets(gm, 0xdd), ...s.packets(gm, 0xb0)]
      .map((p) => readGump(p).lines.join(' '))
      .find((text) => text.includes('<BIG>Pat</BIG>') && text.includes('Backpack'));
    assert.ok(props, 'their properties, at what they wear');
    assert.doesNotMatch(props, /Hit points/);
  });

  test('shadow: out of sight, then beside them', async () => {
    const { s, gm, pat } = await setUp();
    s.scripts.being(pat).moveTo({ x: 60, y: 60, z: 0 });
    press(s, gm, 'Choose', [], 1);
    press(s, gm, 'Shadow');
    assert.equal(gm.hidden, true);
    assert.deepEqual([gm.x, gm.y], [60, 60]);
  });

  test('filters with counts, and stepping from one to the next', async () => {
    const { s, gm, pat } = await setUp();
    s.person(3, 'Quinn', 31, 31);
    press(s, gm, 'Refresh');
    assert.match(windowOf(s, gm).text, /Everyone 3/);
    s.scripts.command(gm, '[serial 0x2 freeze');
    press(s, gm, 'Refresh');
    press(s, gm, 'In trouble 1');
    const trouble = windowOf(s, gm).text;
    assert.match(trouble, /Pat/);
    assert.doesNotMatch(trouble, /Quinn/);
    assert.ok(pat.frozen);
    press(s, gm, 'Everyone 3');
    press(s, gm, 'Choose', [], 0);
    assert.match(windowOf(s, gm).text, /1 of 3/);
    // The next button stands just after where they are in the list.
    const w = windowOf(s, gm);
    const next = w.buttons.find((one) => one.before === '1 of 3');
    assert.ok(next, 'the next button, beside where they are in the list');
    answerGump(gm, w.serial, w.typeId, { button: next.id, switches: [], text: new Map() });
    assert.match(windowOf(s, gm).text, /<BIG>Pat<\/BIG>/);
  });

  test('one of a higher rank is shown but not acted on', async () => {
    const { s, gm } = await setUp();
    const boss = s.person(3, 'Boss', 34, 30);
    boss.accessLevel = 2;
    press(s, gm, 'Refresh');
    press(s, gm, 'Choose', [], 0);
    assert.match(windowOf(s, gm).text, /Boss/);
    assert.equal(
      windowOf(s, gm).buttons.some((one) => one.label === 'Freeze'),
      false,
      'their buttons are not pressable',
    );
  });

  test('settings: an effect for hiding, another for revealing, each kept and played; blessed; logging in hidden', async () => {
    const { s, gm, pat } = await setUp();
    press(s, gm, 'Settings');
    // Rows in order: smoke, flash, flames, lightning, sparkles, nothing; each Hiding then Revealing.
    press(s, gm, 'Choose', [], 2);
    assert.equal(s.world.characters.get(1)?.props?.['staff.hideEffect'], 'flames');
    // Revealing with nothing: the last row's second.
    const chooses = windowOf(s, gm).buttons.filter((one) => one.label === 'Choose').length;
    press(s, gm, 'Choose', [], chooses - 1);
    assert.equal(s.world.characters.get(1)?.props?.['staff.revealEffect'], 'none');
    const heard = () => s.packets(gm, 0x54).map((p) => p.readUInt16BE(2));
    s.scripts.command(gm, '[hide');
    s.pick(gm, pat);
    assert.ok(heard().includes(0x208), 'the flames sound');
    assert.ok(!heard().includes(0x1fe), 'not the smoke');
    const shown = s.packets(gm, 0x70).length + s.packets(gm, 0xc0).length;
    const sounds = heard().length;
    s.scripts.command(gm, '[unhide');
    s.pick(gm, pat);
    assert.equal(pat.hidden, false);
    assert.equal(s.packets(gm, 0x70).length + s.packets(gm, 0xc0).length, shown, 'nothing seen');
    assert.equal(heard().length, sounds, 'nothing heard');
    press(s, gm, 'Not blessed');
    assert.equal(s.world.characters.get(1)?.blessed, true);
    press(s, gm, 'Log in seen');
    assert.equal(s.world.characters.get(1)?.props?.['staff.loginHidden'], true);
    assert.equal(gm.hidden, false);
    s.world.events.emit('player.enter', { serial: 1, name: 'GM' });
    assert.equal(gm.hidden, true, 'hidden as they come into the game');
    // A player who chose it is not hidden: it is staff's alone.
    s.scripts.being(pat).save('staff.loginHidden', true);
    s.world.events.emit('player.enter', { serial: 2, name: 'Pat' });
    assert.equal(pat.hidden, false);
  });

  test('tools run their commands, with the words typed; a town is a button away', async () => {
    const { s, gm } = await setUp();
    press(s, gm, 'Tools');
    press(s, gm, 'Staff message', ['Meeting at the bank']);
    assert.match(windowOf(s, gm).text, /Done: \[sm Meeting at the bank/);
    press(s, gm, 'Add');
    assert.match(windowOf(s, gm).text, /Opened the Add window/);
    assert.ok(
      [...s.packets(gm, 0xdd), ...s.packets(gm, 0xb0)].some((p) =>
        readGump(p).lines.join(' ').includes('Add to the world'),
      ),
      'the Add window opened beside it',
    );
    const town = windowOf(s, gm).buttons.find((one) => /Britain/.test(one.label));
    if (town) {
      const w = windowOf(s, gm);
      answerGump(gm, w.serial, w.typeId, { button: town.id, switches: [], text: new Map() });
      assert.match(windowOf(s, gm).text, /You went to Britain/);
    }
  });

  test('the API: the effects there are, a character’s choices, and setting them', async () => {
    const { s, gm } = await setUp();
    const may = () => true;
    const read = s.scripts.callApi('read', 'staff-window', 'hide-effects', { serial: 1 }, may);
    assert.ok('value' in read);
    assert.deepEqual(
      (read.value as { chosen: string; reveal: string; loginHidden: boolean }).chosen,
      'smoke',
    );
    const set = s.scripts.callApi(
      'action',
      'staff-window',
      'hide-effect',
      { serial: 1, effect: 'lightning', reveal: 'sparkles', loginHidden: true },
      may,
    );
    assert.ok('value' in set, JSON.stringify(set));
    const props = s.world.characters.get(gm.serial)?.props;
    assert.equal(props?.['staff.hideEffect'], 'lightning');
    assert.equal(props?.['staff.revealEffect'], 'sparkles');
    assert.equal(props?.['staff.loginHidden'], true);
    const bad = s.scripts.callApi(
      'action',
      'staff-window',
      'hide-effect',
      { serial: 1, effect: 'glitter' },
      may,
    );
    assert.ok(!('value' in bad), 'an effect there is not');
    const none = s.scripts.callApi('action', 'staff-window', 'hide-effect', { serial: 1 }, may);
    assert.ok(!('value' in none), 'nothing said to set');
  });
});

describe('who sees hidden staff', () => {
  test('staff see the hidden of their own rank and below; a lower rank only if let', async () => {
    const { s, gm, pat } = await setUp();
    const admin = s.person(3, 'Admin', 31, 30);
    admin.accessLevel = 2;
    const other = s.person(4, 'Other GM', 33, 30);
    other.accessLevel = 1;
    s.scripts.being(admin).hide();
    s.scripts.being(gm).hide();
    assert.equal(canSee(gm, admin, s.world), false, 'a GM does not see a hidden admin');
    assert.equal(canSee(admin, gm, s.world), true, 'an admin sees a hidden GM');
    assert.equal(canSee(other, gm, s.world), true, 'one GM sees another');
    assert.equal(canSee(pat, gm, s.world), false, 'a player sees no hidden staff');
    // Nor is the admin found by [who or [go.
    s.scripts.command(gm, '[go Admin');
    assert.notDeepEqual([gm.x, gm.y], [admin.x, admin.y]);
    // Let see: in sight at once, saved, and found.
    s.scripts.being(admin).setSeenBy([gm.serial]);
    assert.deepEqual(s.world.characters.get(3)?.seenBy, [1]);
    assert.equal(canSee(gm, admin, s.world), true);
    assert.equal(canSee(other, admin, s.world), false, 'only the one let');
    s.scripts.being(admin).setSeenBy([]);
    assert.equal(s.world.characters.get(3)?.seenBy, undefined);
    assert.equal(canSee(gm, admin, s.world), false);
  });

  test('a rank changed in the game is followed at once: the hidden near them come and go from their sight', async () => {
    const { s, gm } = await setUp();
    const other = s.person(4, 'Other GM', 33, 30);
    other.accessLevel = 1;
    s.scripts.being(gm).hide();
    const removed = (to: Mobile, serial: number): number =>
      s.packets(to, 0x1d).filter((one) => one.readUInt32BE(1) === serial).length;
    const before = removed(other, gm.serial);
    // Demoted below the hidden GM: they lose sight of them at once.
    other.accessLevel = 0;
    rankChanged(s.world, other);
    assert.equal(removed(other, gm.serial), before + 1);
    // And the hidden GM promoted above an equal: that one loses sight of them too.
    other.accessLevel = 1;
    rankChanged(s.world, other);
    gm.accessLevel = 2;
    const again = removed(other, gm.serial);
    rankChanged(s.world, gm);
    assert.equal(removed(other, gm.serial), again + 1);
  });

  test('the Visibility tab lets staff of a lower rank see you, and takes them off; the API too', async () => {
    const s = scene();
    await s.scripts.load(null);
    const admin = s.person(3, 'Admin', 31, 30);
    admin.accessLevel = 2;
    const gm = s.person(1, 'GM', 30, 30);
    gm.accessLevel = 1;
    s.person(2, 'Pat', 32, 30);
    s.scripts.command(admin, '[staff');
    press(s, admin, 'Visibility');
    const w = windowOf(s, admin);
    assert.match(w.text, /GM/);
    assert.doesNotMatch(
      w.text.split('Staff of a lower rank in the game')[1] ?? '',
      /Pat/,
      'players are not offered',
    );
    press(s, admin, 'Let see me');
    assert.deepEqual(s.world.characters.get(3)?.seenBy, [1]);
    assert.ok(s.events.some((e) => e.type === 'staff-window.seen'));
    press(s, admin, 'Take off');
    assert.equal(s.world.characters.get(3)?.seenBy, undefined);
    // From the Players tab, on the one chosen.
    press(s, admin, 'Players');
    press(s, admin, 'Choose', [], 1);
    press(s, admin, 'Let see me');
    assert.deepEqual(s.world.characters.get(3)?.seenBy, [1]);
    press(s, admin, 'Stop seeing me');
    assert.equal(s.world.characters.get(3)?.seenBy, undefined);
    // The API, for a character in the game or not.
    const may = () => true;
    const added = s.scripts.callApi(
      'action',
      'staff-window',
      'seen-by',
      { serial: 3, add: 1 },
      may,
    );
    assert.ok('value' in added, JSON.stringify(added));
    const read = s.scripts.callApi('read', 'staff-window', 'seen-by', { serial: 3 }, may);
    assert.deepEqual('value' in read && read.value, [{ serial: 1, name: 'GM' }]);
    s.scripts.callApi('action', 'staff-window', 'seen-by', { serial: 3, remove: 1 }, may);
    assert.equal(s.world.characters.get(3)?.seenBy, undefined);
    // As in the game, only staff of a lower rank: not a player, nor one who sees them by rank already.
    const refused = s.scripts.callApi(
      'action',
      'staff-window',
      'seen-by',
      { serial: 3, add: 2 },
      may,
    );
    assert.ok('error' in refused && /not staff/.test(refused.error), JSON.stringify(refused));
    const equal = s.scripts.callApi(
      'action',
      'staff-window',
      'seen-by',
      { serial: 1, add: 3 },
      may,
    );
    assert.ok('error' in equal && /already/.test(equal.error), JSON.stringify(equal));
    assert.equal(s.world.characters.get(3)?.seenBy, undefined);
  });
});
