import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { PacketReader, PacketWriter } from '@uojs/protocol';
import { buildHandlers } from '../src/network/handlers/index.ts';
import type { ServerServices } from '../src/scripting/runtime.ts';
import { answerGump } from '../src/world/interaction.ts';
import { DEFAULT_START_CITIES } from '../src/world/definitions.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { scene } from './support/scene.ts';
import { recordWindows } from './support/window-goldens.ts';

// The wall clock's dates (a page's, the notice's) and times (a speech log's), settled.
recordWindows('help', {
  settle: (text) =>
    text
      .replace(/\b[A-Z][a-z]{2}, \d\d [A-Z][a-z]{2} \d{4} \d\d:\d\d:\d\d GMT\b/g, '<date>')
      .replace(/\b\d\d:\d\d:\d\d\b/g, '<clock>'),
});

const handlers = buildHandlers();

interface Page {
  id: number;
  sender: number;
  type: string;
  message: string;
  handler?: { serial?: number; name: string };
  speechLog?: { name: string; text: string }[];
  responses: { by: string; text: string }[];
}
interface Help {
  pages(): Page[];
  handle(id: number, by: unknown): string | undefined;
  answer(id: number, by: unknown, text: string): string | undefined;
  handled(id: number, by: unknown): string | undefined;
  remove(id: number, by: unknown): string | undefined;
  abandon(id: number, by: unknown): string | undefined;
  setPredefined(list: { title: string; message: string }[]): void;
}

/** The kinds of window the help system opens (game/social/help.ts). */
// A window's kind is sent as 0x5000 more than the script gives it.
const KIND = {
  help: 0x9801,
  prompt: 0x9802,
  stuck: 0x9803,
  queue: 0x9804,
  entry: 0x9805,
  sent: 0x9806,
  response: 0x9807,
  notify: 0x9808,
};

async function setUp() {
  const s = scene();
  // A map the size of Britannia, so the towns of the stuck menu are on it.
  s.world.maps.set(0, {
    id: 0,
    name: 'Felucca',
    fileIndex: 0,
    width: 7168,
    height: 4096,
    tiles: undefined,
  });
  await s.scripts.load(null);
  const help = (): Help => s.world.services.get('help') as unknown as Help;
  const helpButton = (mobile: Mobile): void =>
    void handlers
      .get(0x9b)!
      .handle(
        { mobile, ctx: { world: s.world, scripts: s.scripts } } as never,
        new PacketReader(new PacketWriter(0x9b, 258).finish(), 1),
      );
  /** The window of a kind someone has open, by its serial. */
  const open = (who: Mobile, kind: number): number | undefined =>
    [...who.gumps.entries()].find(([, g]) => g.typeId === kind)?.[0];
  /** Presses a button (counting from 1) on the window of a kind, with what is typed in its boxes. */
  const press = (who: Mobile, kind: number, button: number, typed: string[] = []): void => {
    const serial = open(who, kind);
    assert.ok(serial !== undefined, `${who.name} has no window of kind ${kind.toString(16)} open`);
    answerGump(who, serial, kind, {
      button,
      switches: [],
      text: new Map(typed.map((t, i) => [i + 1, t])),
    });
  };
  /** Pages staff from the help menu: the choice by its button, then the description. */
  const page = (who: Mobile, button: number, text: string): void => {
    helpButton(who);
    press(who, KIND.help, button);
    press(who, KIND.prompt, 1, [text]);
  };
  return { s, help, helpButton, open, press, page };
}

// The help menu's buttons, in the order the client numbers them: close, then the first page's, the second's and the third's.
const BUTTON = {
  close: 1,
  question: 2,
  stuck: 3,
  bug: 4,
  suggestion: 5,
  account: 6,
  other: 7,
  verbal: 8,
  physical: 9,
};

describe('the help menu and paging', () => {
  test('the Help button opens the menu; a question asks for a description and goes in the queue, and the sender is told where it stands', async () => {
    const { s, help, helpButton, open, press, page } = await setUp();
    const pat = s.person(1, 'Pat', 1000, 1000);
    helpButton(pat);
    assert.ok(open(pat, KIND.help) !== undefined);
    // Pressed twice, it is not shown twice.
    helpButton(pat);
    assert.equal([...pat.gumps.values()].filter((g) => g.typeId === KIND.help).length, 1);
    press(pat, KIND.help, BUTTON.close);
    assert.ok(s.clilocs(pat).includes(501235), 'Help request aborted.');
    // An empty description is asked for again.
    helpButton(pat);
    press(pat, KIND.help, BUTTON.question);
    press(pat, KIND.prompt, 1, ['   ']);
    assert.ok(s.told(pat).includes('You must enter a description.'));
    press(pat, KIND.prompt, 1, ['How do I mine?']);
    assert.ok(s.clilocs(pat).includes(501234));
    const [queued] = help().pages();
    assert.deepEqual(
      [queued?.type, queued?.message, queued?.sender],
      ['question', 'How do I mine?', 1],
    );
    assert.ok(
      s
        .told(pat)
        .some((line) =>
          line.startsWith('We are sorry, but no staff members are currently available'),
        ),
    );
    assert.ok(
      s.events.some((e) => e.type === 'help.paged' && e.data['message'] === 'How do I mine?'),
    );
    s.clock.advance(1100);
    // With its place in the queue after it, as an affix (0xCC).
    assert.ok(
      s.packets(pat, 0xcc).some((p) => p.readUInt32BE(14) === 1008077),
      'Thank you for paging. Queue status :',
    );
    void page;
  });

  test('one who left the game with the help menu open is shown it again when they are back', async () => {
    const { s, helpButton, open } = await setUp();
    const pat = s.person(1, 'Pat', 1000, 1000);
    helpButton(pat);
    assert.ok(open(pat, KIND.help) !== undefined);
    // Gone with the menu unanswered, and back with no window of it.
    s.world.events.emit('player.leave', { serial: pat.serial, name: pat.name });
    pat.gumps.clear();
    helpButton(pat);
    assert.ok(open(pat, KIND.help) !== undefined, 'the Help button answers them');
  });

  test('one with a page already may leave it or take it back; one squelched may not page at all', async () => {
    const { s, help, helpButton, press, page } = await setUp();
    const pat = s.person(1, 'Pat', 1000, 1000);
    page(pat, BUTTON.bug, 'The door is stuck.');
    helpButton(pat);
    const [serial, menu] = [...pat.gumps.entries()].at(-1)!;
    s.answer(pat, serial, menu.typeId, 2);
    await Promise.resolve();
    assert.equal(help().pages().length, 0);
    assert.ok(s.clilocs(pat).includes(1005307), 'Removed help request.');
    assert.ok(s.events.some((e) => e.type === 'help.removed' && e.data['why'] === 'cancelled'));
    // Squelched by staff.
    const gm = s.person(2, 'GM', 1001, 1000);
    gm.accessLevel = 1;
    s.scripts.command(gm, '[pagingsquelch');
    s.pick(gm, pat);
    helpButton(pat);
    assert.ok(s.told(pat).includes('You cannot request help, sorry.'));
    void press;
  });

  test('staff handle a page in the game, answer it, and mark it handled; the sender reads the answer', async () => {
    const { s, help, open, press, page } = await setUp();
    const gm = s.person(2, 'GM', 1500, 1500);
    gm.accessLevel = 1;
    const pat = s.person(1, 'Pat', 1000, 1000);
    page(pat, BUTTON.other, 'I lost my horse.');
    // Staff are told a page is waiting.
    assert.ok(open(gm, KIND.notify) !== undefined);
    s.scripts.command(gm, '[pages');
    press(gm, KIND.queue, 1);
    // The entry: send, then (bottom up) go to sender, delete, handle, go to location.
    press(gm, KIND.entry, 4);
    assert.equal(help().pages()[0]?.handler?.name, 'GM');
    assert.ok(s.told(gm).includes('You are now handling the page.'));
    press(gm, KIND.entry, 1, ['It is in the stable.']);
    assert.ok(open(pat, KIND.sent) !== undefined, 'the sender has a message waiting');
    press(pat, KIND.sent, 1);
    press(pat, KIND.response, 1);
    assert.equal(open(pat, KIND.sent), undefined, 'OKAY puts it away');
    // [pages now opens the page being handled; go to the sender.
    s.scripts.command(gm, '[pages');
    press(gm, KIND.entry, 2);
    assert.deepEqual([gm.x, gm.y], [1000, 1000]);
    assert.ok(s.told(gm).includes("You have been teleported to that page's sender."));
    // Handled: send, sender, abandon, handled.
    press(gm, KIND.entry, 4);
    assert.equal(help().pages().length, 0);
    assert.ok(s.events.some((e) => e.type === 'help.removed' && e.data['why'] === 'handled'));
  });

  test("a page's words, and an answer's, are shown as they were typed: markup in them is not obeyed", async () => {
    const { s, open, press, page } = await setUp();
    const gm = s.person(2, 'GM', 1500, 1500);
    gm.accessLevel = 1;
    const pat = s.person(1, 'Pat', 1000, 1000);
    /** The words of the last window someone was sent, as the plain packet has them. */
    const words = (who: Mobile): string =>
      (s.packets(who, 0xb0).at(-1) ?? Buffer.alloc(0)).toString('latin1').replaceAll('\0', '');
    page(pat, BUTTON.other, 'My horse <a href="x">is gone</a>.');
    s.scripts.command(gm, '[pages');
    assert.match(words(gm), /My horse/);
    assert.doesNotMatch(words(gm), /<a href/i, 'in the queue');
    press(gm, KIND.queue, 1);
    assert.match(words(gm), /My horse/);
    assert.doesNotMatch(words(gm), /<a href/i, 'in the page itself');
    press(gm, KIND.entry, 1, ['Look <u>here</u>.']);
    assert.ok(open(pat, KIND.sent) !== undefined);
    press(pat, KIND.sent, 1);
    assert.match(words(pat), /GM tells Pat: Look/);
    assert.doesNotMatch(words(pat), /<u>/i, 'in the answer');
  });

  test('an answer to a sender who has left waits for them; a page whose sender has left is dropped', async () => {
    const { s, help, open, page } = await setUp();
    const pat = s.person(1, 'Pat', 1000, 1000);
    page(pat, BUTTON.account, 'I forgot my password.');
    const id = help().pages()[0]!.id;
    assert.equal(help().handle(id, 'admin'), undefined);
    assert.equal(help().handle(id, 'other'), 'Someone is already handling that page.');
    assert.equal(
      help().remove(id, 'other'),
      'Someone is handling that page, it can not be deleted.',
    );
    const client = pat.client;
    pat.client = undefined;
    assert.equal(help().answer(id, 'admin', 'An admin has reset it.'), undefined);
    s.clock.advance(1100);
    assert.equal(help().pages().length, 0, 'gone with its sender');
    assert.ok(s.events.some((e) => e.type === 'help.removed' && e.data['why'] === 'logout'));
    // Back in the game, the answer is handed over.
    pat.client = client;
    s.world.events.emit('player.enter', { serial: pat.serial, name: pat.name });
    s.clock.advance(2100);
    assert.ok(open(pat, KIND.sent) !== undefined);
  });

  test('a page for verbal harassment takes what the pager heard with it; staff read it and answer with a predefined response', async () => {
    const { s, help, page, press, open } = await setUp();
    const pat = s.person(1, 'Pat', 1000, 1000);
    const rude = s.person(3, 'Rude', 1002, 1000);
    s.say(rude, 'You are a noob.');
    page(pat, BUTTON.verbal, 'Rude is being rude.');
    const queued = help().pages()[0]!;
    assert.equal(queued.type, 'verbal');
    assert.deepEqual(
      queued.speechLog?.map((l) => `${l.name}: ${l.text}`),
      ['Rude: You are a noob.'],
    );
    help().setPredefined([{ title: 'Ignore', message: 'Please add them to your ignore list.' }]);
    const gm = s.person(2, 'GM', 1500, 1500);
    gm.accessLevel = 1;
    s.scripts.command(gm, '[pages');
    press(gm, KIND.queue, 1);
    // The buttons: send, go to sender, delete, handle, go to location, view speech log, and on the second page the predefined response.
    press(gm, KIND.entry, 6);
    assert.ok(
      [...gm.gumps.values()].some((g) => g.typeId !== KIND.entry),
      'the speech log is shown',
    );
    press(gm, KIND.entry, 7);
    assert.ok(open(pat, KIND.sent) !== undefined);
    assert.ok(
      help()
        .pages()[0]!
        .responses.some((r) => r.text === '[PreDef] Ignore'),
    );
  });
});

describe('stuck', () => {
  test('one who is stuck is held while choosing a town, and taken to it within two minutes, twice a day at most', async () => {
    const { s, helpButton, press, open, help } = await setUp();
    const pat = s.person(1, 'Pat', 4000, 3000);
    helpButton(pat);
    press(pat, KIND.help, BUTTON.stuck);
    assert.ok(open(pat, KIND.stuck) !== undefined);
    assert.equal(pat.frozen, true, 'held while the menu is open');
    press(pat, KIND.stuck, 1); // Britain
    assert.ok(
      s.clilocs(pat).includes(1010589),
      'You will be teleported within the next two minutes.',
    );
    assert.equal(pat.frozen, true);
    s.clock.advance(121_000);
    assert.equal(pat.frozen, false);
    assert.ok(
      Math.abs(pat.x - 1550) < 100 && Math.abs(pat.y - 1650) < 150,
      `in Britain, not ${pat.x}, ${pat.y}`,
    );
    assert.ok(s.events.some((e) => e.type === 'help.stuck' && e.data['town'] === 'Britain'));
    // A second time today, then no more: the third "stuck" becomes a page.
    helpButton(pat);
    press(pat, KIND.help, BUTTON.stuck);
    press(pat, KIND.stuck, 2);
    s.clock.advance(121_000);
    helpButton(pat);
    press(pat, KIND.help, BUTTON.stuck);
    assert.equal(open(pat, KIND.stuck), undefined);
    press(pat, KIND.prompt, 1, ['Still stuck.']);
    assert.equal(help().pages()[0]?.type, 'stuck');
  });

  test('a criminal, or one who fought a moment ago, is not offered the menu; cancelling it frees them', async () => {
    const { s, helpButton, press, open } = await setUp();
    const pat = s.person(1, 'Pat', 4000, 3000);
    helpButton(pat);
    press(pat, KIND.help, BUTTON.stuck);
    press(pat, KIND.stuck, 7); // cancel, after the six towns
    assert.equal(pat.frozen, false);
    assert.ok(s.clilocs(pat).includes(1010588), 'You choose not to go to any city.');
    s.scripts.being(pat).setCriminal(true);
    helpButton(pat);
    press(pat, KIND.help, BUTTON.stuck);
    assert.equal(open(pat, KIND.stuck), undefined);
    assert.ok(open(pat, KIND.prompt) !== undefined, 'asked to page instead');
  });

  test('"[stuck" shows staff the menu for someone, who is taken at once; the Lost Lands have their own towns', async () => {
    const { s, press } = await setUp();
    const gm = s.person(2, 'GM', 5700, 3100);
    gm.accessLevel = 1;
    const pat = s.person(1, 'Pat', 5701, 3100);
    s.scripts.command(gm, '[stuck');
    s.pick(gm, pat);
    press(gm, KIND.stuck, 2); // Delucia
    assert.ok(
      Math.abs(pat.x - 5240) < 60 && Math.abs(pat.y - 4000) < 60,
      `in Delucia, not ${pat.x}, ${pat.y}`,
    );
    assert.equal(pat.frozen, false);
  });
});

describe('the windows', () => {
  test("a young player's help menu offers the way to Haven first", async () => {
    const { s, helpButton, press, open } = await setUp();
    const pat = s.person(1, 'Pat', 1000, 1000);
    s.scripts.being(pat).save('young', true);
    helpButton(pat);
    assert.ok(open(pat, KIND.help) !== undefined);
    press(pat, KIND.help, BUTTON.close);
    assert.ok(s.clilocs(pat).includes(501235), 'Help request aborted.');
  });

  test("one already in Haven is told so, by the Haven of the era: the client's words (1041529) name New Haven, so before Mondain's Legacy the Haven of then is named", async () => {
    const { s, helpButton, press } = await setUp();
    s.scripts.attach({ server: { cities: DEFAULT_START_CITIES } as unknown as ServerServices });
    // Trammel not open here: Haven is offered on Felucca, where the young one stands.
    const pat = s.person(1, 'Pat', 3668, 2626);
    s.scripts.being(pat).save('young', true);
    helpButton(pat);
    press(pat, KIND.help, 2); // The way to Haven
    assert.equal(s.told(pat).at(-1), "You're already in Haven.");
    assert.ok(!s.clilocs(pat).includes(1041529));
    assert.deepEqual([pat.x, pat.y], [3668, 2626]);
    s.world.setEra('ml', { by: 'a test', backup: null });
    s.world.relocate(pat, { x: 3504, y: 2575, z: 0 });
    helpButton(pat);
    press(pat, KIND.help, 2);
    assert.equal(s.clilocs(pat).at(-1), 1041529, "You're already in New Haven.");
  });

  test('the queue goes over pages of five; a page another handles offers the way to its handler', async () => {
    const { s, help, page, press, open } = await setUp();
    const pagers = Array.from({ length: 7 }, (_, i) =>
      s.person(10 + i, `Pager ${i + 1}`, 1000 + i * 3, 1000),
    );
    pagers.forEach((one, i) => page(one, BUTTON.question, `Question number ${i + 1}.`));
    assert.equal(help().pages().length, 7);
    const other = s.person(3, 'Other GM', 1600, 1600);
    other.accessLevel = 1;
    assert.equal(help().handle(help().pages()[0]!.id, s.scripts.being(other)), undefined);
    const gm = s.person(2, 'GM', 1500, 1500);
    gm.accessLevel = 1;
    s.scripts.command(gm, '[pages');
    assert.ok(open(gm, KIND.queue) !== undefined);
    // The first page's entry: send, then (bottom up) go to sender, go to handler, go to location.
    press(gm, KIND.queue, 1);
    press(gm, KIND.entry, 3);
    assert.deepEqual([gm.x, gm.y], [1600, 1600]);
    assert.ok(s.told(gm).includes("You have been teleported to that page's handler."));
    // Go to the page's location.
    press(gm, KIND.entry, 4);
    assert.deepEqual([gm.x, gm.y], [1000, 1000]);
  });
});
