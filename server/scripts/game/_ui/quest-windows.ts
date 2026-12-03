import type { CanvasPart } from '@uojs/server/scripting';
import type { ClassicPlace, WordsPart } from './classic.ts';
import { layOut, raw, type Child, type Node } from './layout.ts';
import { Sheet, type Answer, type Art } from './sheet.ts';
import { mlQuestFrame } from './theme.ts';

/**
 * The quest windows of the game, placed part for part as it sends them:
 *
 * - the quest engine of the eras before Mondain's Legacy: the offer of a
 *   quest, the conversation (its "Conversation Event" frame, which an NPC's
 *   own offer is drawn in too), the quest log of objectives, the "Quest Log
 *   Updated" button and the pictures of what is wanted;
 * - Mondain's Legacy's quest window: its frame with the emblem at the top
 *   right (or the staff's button to finish a quest there), and its
 *   conversation.
 *
 * Each is a Sheet whose buttons stand for values. The places in the quest
 * log where a quest line draws its own message or progress take boxes
 * (`Node`s), a slot's among them (`windowSlot`), laid out in the box the
 * game's words go in; `questCount` is the count of so many done as the game
 * draws it there. `server/test/ui-classic.test.ts` holds each to the window
 * the quest scripts built by hand.
 */

/** What a quest window says: the client's words by number, or the script's (which may hold the client's markup). */
export type QuestMessage = number | string;

/** The colours of the quest windows, as the game gives them: 15 bits for the client's words, and the same made 24 for the script's. */
export const QUEST_COLOURS = {
  black: 0x0000,
  white: 0x7fff,
  darkGreen: 10000,
  lightGreen: 90000,
  blue: 19777215,
} as const;

/**
 * A message in a box, as the quest windows put one: the client's words in a
 * colour (its 15 bits), or the script's in the same colour as markup.
 */
export function questWords(
  x: number,
  y: number,
  width: number,
  height: number,
  message: QuestMessage,
  color: number,
  scroll = false,
): WordsPart {
  if (typeof message === 'number')
    return { x, y, cliloc: message, width, height, color: color & 0x7fff, scroll };
  const c = color & 0x7fff;
  const rgb = (((c >> 10) & 0x1f) << 19) | (((c >> 5) & 0x1f) << 11) | ((c & 0x1f) << 3);
  const hex = rgb.toString(16).padStart(6, '0').toUpperCase();
  return {
    x,
    y,
    words: `<BASEFONT COLOR=#${hex}>${message}</BASEFONT>`,
    width,
    height,
    scroll,
  };
}

const {
  white: WHITE,
  black: BLACK,
  darkGreen: DARK_GREEN,
  lightGreen: LIGHT_GREEN,
} = QUEST_COLOURS;
const BLUE = QUEST_COLOURS.blue;
/** The quest engine's round button, off and on, and its OKAY. */
const ROUND: Art = [9720, 9723];
const OKAY: Art = [247, 248];

const placeOf = (o: ClassicPlace, at: readonly [number, number]): ClassicPlace => ({
  at,
  ...(o.kind !== undefined ? { kind: o.kind } : {}),
  ...(o.at !== undefined ? { at: o.at } : {}),
  ...(o.closable !== undefined ? { closable: o.closable } : {}),
  ...(o.closeAfter !== undefined ? { closeAfter: o.closeAfter } : {}),
});

// ---- the conversation ------------------------------------------------------------------------

/** The quest engine's conversation frame (470 by 400): its border, the dark see-through page, the scroll; before its OKAY. */
const CONVERSATION_FRAME: readonly CanvasPart[] = [
  { x: 349, y: 10, picture: 9392 },
  { x: 149, y: 10, tiled: 9394, width: 200, height: 260 },
  { x: 349, y: 130, tiled: 9395, width: 114, height: 120 },
  { x: 149, y: 10, tiled: 9391, width: 200, height: 140 },
  { x: 149, y: 250, tiled: 9397, width: 200, height: 140 },
  { x: 349, y: 250, picture: 9398 },
  { x: 35, y: 10, picture: 9390 },
  { x: 35, y: 130, tiled: 9393, width: 114, height: 120 },
  { x: 35, y: 250, picture: 9396 },
  { x: 110, y: 60, cliloc: 1049069, width: 200, height: 20, color: WHITE }, // <STRONG>Conversation Event</STRONG>
  { x: 65, y: 14, picture: 10102 },
  { x: 81, y: 14, tiled: 10101, width: 349, height: 17 },
  { x: 426, y: 14, picture: 10104 },
  { x: 55, y: 40, tiled: 2624, width: 388, height: 323 },
  { x: 55, y: 40, alpha: [388, 323] },
  { x: 75, y: 90, tiled: 9101, width: 200, height: 1 },
  { x: 75, y: 58, picture: 9781 },
  { x: 380, y: 45, picture: 223 },
];

/**
 * The conversation frame as an NPC's offer has it (470 by 440, the
 * impresario's sheet music): the same pictures, taller, its see-through
 * page larger and drawn under the rose.
 */
const OFFER_IN_CONVERSATION: readonly CanvasPart[] = [
  { x: 349, y: 10, picture: 9392 },
  { x: 349, y: 130, tiled: 9395, width: 100, height: 120 },
  { x: 149, y: 10, tiled: 9391, width: 200, height: 140 },
  { x: 149, y: 300, tiled: 9397, width: 200, height: 140 },
  { x: 349, y: 300, picture: 9398 },
  { x: 35, y: 10, picture: 9390 },
  { x: 35, y: 150, tiled: 9393, width: 120, height: 100 },
  { x: 35, y: 300, picture: 9396 },
  { x: 110, y: 60, cliloc: 1049069, width: 200, height: 20, color: WHITE }, // <STRONG>Conversation Event</STRONG>
  { x: 65, y: 14, picture: 10102 },
  { x: 81, y: 14, tiled: 10101, width: 349, height: 17 },
  { x: 426, y: 14, picture: 10104 },
  { x: 50, y: 37, tiled: 2624, width: 400, height: 376 },
  { x: 50, y: 37, alpha: [400, 376] },
  { x: 0, y: 0, picture: 10440 },
  { x: 75, y: 90, tiled: 9101, width: 200, height: 1 },
  { x: 75, y: 58, picture: 9781 },
  { x: 380, y: 45, picture: 223 },
];

/**
 * A quest's conversations (the "Conversation Event" window): a page each,
 * the first shown first (the newest, in the quest log), each with the page
 * before's Next and the page after's Previous, in light green with a scroll
 * bar; and OKAY, which reads them. 470 by 400 at 30, 50 unless said.
 */
export function questConversation(
  options: ClassicPlace & { pages: readonly QuestMessage[] },
): Sheet<'okay'> {
  const sheet = new Sheet<'okay'>({
    width: 470,
    height: 400,
    frame: 0,
    ...placeOf(options, [30, 50]),
  });
  sheet
    .add(...CONVERSATION_FRAME)
    .button(220, 335, 'okay', [2313, 2312])
    .picture(0, 0, 10440)
    .page(1);
  options.pages.forEach((message, i) => {
    if (i > 0)
      sheet
        .turn(65, 366, 1 + i, [9909, 9911])
        .cliloc(90, 367, 50, 20, 1043354, BLACK) // Previous
        .page(1 + i);
    sheet.add(questWords(70, 110, 365, 220, message, LIGHT_GREEN, true));
    if (i > 0) sheet.turn(420, 366, i, [9903, 9905]).cliloc(370, 367, 50, 20, 1043353, BLACK); // Next
  });
  return sheet.component('questConversation');
}

/**
 * An NPC's offer in the conversation's frame (the impresario's sheet music
 * for ten gold): what they say, in light green with a scroll bar, "I
 * accept." (1014088, on at first) unless another `accept`, "No thanks, I
 * decline." (1049012) unless another `decline`, and OKAY. 470 by 440 at 75,
 * 25 unless said, closed only by OKAY. Accepted is OKAY with `accept` on
 * (`offerAccepted`).
 */
export function conversationOffer(
  options: ClassicPlace & { text: QuestMessage; accept?: number; decline?: number },
): Sheet<'okay'> {
  return new Sheet<'okay'>({
    width: 470,
    height: 440,
    frame: 0,
    closable: false,
    ...placeOf(options, [75, 25]),
  })
    .add(...OFFER_IN_CONVERSATION, questWords(98, 140, 312, 200, options.text, LIGHT_GREEN, true))
    .radio(85, 350, 'accept', { on: true, art: [0x25f8, 0x25fb] })
    .cliloc(120, 356, 280, 20, options.accept ?? 1014088, WHITE) // I accept.
    .radio(85, 385, 'decline', { art: [0x25f8, 0x25fb] })
    .cliloc(120, 391, 280, 20, options.decline ?? 1049012, WHITE) // No thanks, I decline.
    .button(340, 390, 'okay', [0xf7, 0xf8])
    .component('conversationOffer');
}

/** Whether an offer (`questOffer`, `conversationOffer`) was accepted: OKAY, with "I accept" on. */
export const offerAccepted = (
  answer: Pick<Answer<'okay'>, 'pressed' | 'on'> | undefined,
): boolean => answer?.pressed === 'okay' && answer.on('accept');

// ---- the offer of a quest ---------------------------------------------------------------------

/**
 * The offer of a quest ("Quest Offer"): its name in dark green, what it
 * offers in light green with a scroll bar, "I accept!" (on at first) and
 * "No thanks, I decline.", OKAY, the border of the quest windows, and the
 * quest's own picture in the seal at the top right. 470 by 440 at 75, 25
 * unless said; closed only by OKAY. Accepted is `offerAccepted`.
 */
export function questOffer(
  options: ClassicPlace & { name: QuestMessage; offer: QuestMessage; picture: number },
): Sheet<'okay'> {
  return new Sheet<'okay'>({
    width: 470,
    height: 440,
    frame: 0,
    closable: false,
    ...placeOf(options, [75, 25]),
  })
    .tiled(50, 20, 400, 400, 2624)
    .alpha(50, 20, 400, 400)
    .picture(90, 33, 9005)
    .cliloc(130, 45, 270, 20, 1049010, WHITE) // Quest Offer
    .tiled(130, 65, 175, 1, 9101)
    .picture(140, 110, 1209)
    .add(
      questWords(160, 108, 250, 20, options.name, DARK_GREEN),
      questWords(98, 140, 312, 200, options.offer, LIGHT_GREEN, true),
    )
    .radio(85, 350, 'accept', { on: true, art: ROUND })
    .cliloc(120, 356, 280, 20, 1049011, WHITE) // I accept!
    .radio(85, 385, 'decline', { art: ROUND })
    .cliloc(120, 391, 280, 20, 1049012, WHITE) // No thanks, I decline.
    .button(340, 390, 'okay', OKAY)
    .tiled(50, 29, 30, 390, 10460)
    .tiled(34, 140, 17, 279, 9263)
    .picture(48, 135, 10411)
    .picture(-16, 285, 10402)
    .picture(0, 10, 10421)
    .picture(25, 0, 10420)
    .tiled(83, 15, 350, 15, 10250)
    .picture(34, 419, 10306)
    .picture(442, 419, 10304)
    .tiled(51, 419, 392, 17, 10101)
    .tiled(415, 29, 44, 390, 2605)
    .tiled(415, 29, 30, 390, 10460)
    .picture(425, 0, 10441)
    .picture(370, 50, 1417)
    .picture(379, 60, options.picture)
    .component('questOffer');
}

// ---- the quest log ----------------------------------------------------------------------------

/**
 * What a place in the quest log shows: the game's words (in the log's blue),
 * or boxes of a quest line's own, laid out in the box the words would fill
 * (a slot's: `slot.drawBy(by, view)`). Nothing shows nothing.
 */
export type QuestPlace<T> = QuestMessage | Child<T>;

/** One objective's page of the quest log: its message, and how it is coming along. */
export interface QuestLogPage<T = never> {
  /** What is to be done: in the box at 70, 130, 300 by 100. */
  message: QuestPlace<T>;
  /** How far along it is: in the box at 70, 260, 270 by 100; the game's is "This objective has been completed." (1049077) or "This objective has not yet been met." (1049078). */
  progress: QuestPlace<T>;
}

/** Where the log's two places are, and how big. */
export const QUEST_LOG_MESSAGE = { x: 70, y: 130, width: 300, height: 100 } as const;
export const QUEST_LOG_PROGRESS = { x: 70, y: 260, width: 270, height: 100 } as const;

const isMessage = (said: unknown): said is QuestMessage =>
  typeof said === 'number' || typeof said === 'string';

function putPlace<T>(
  sheet: Sheet<T>,
  at: { x: number; y: number; width: number; height: number },
  said: QuestPlace<T>,
): void {
  if (isMessage(said)) sheet.add(questWords(at.x, at.y, at.width, at.height, said, BLUE));
  else if (said !== undefined && said !== null && said !== false) layOut(sheet, at, said);
}

/**
 * The quest log (the objectives of the quest engine of the eras before
 * Mondain's Legacy): "Quest Log", "Objective:" and "Progress details:" on
 * the dark see-through page in the frame of 3600, a page for each objective,
 * the first shown first (the newest), each page with its Previous and Next,
 * and OKAY, which reads them. Each page's message and progress are the
 * game's words in blue, or a quest line's own boxes (`QuestPlace`). 400 by
 * 400 at 90, 50 unless said.
 */
export function questLog<T = never>(
  options: ClassicPlace & { pages: readonly QuestLogPage<T>[] },
): Sheet<'okay' | T> {
  const blue = BLUE & 0x7fff;
  const sheet = new Sheet<'okay' | T>({
    width: 400,
    height: 400,
    frame: 0,
    ...placeOf(options, [90, 50]),
  })
    .picture(0, 0, 3600)
    .tiled(0, 14, 15, 375, 3603)
    .tiled(380, 14, 14, 375, 3605)
    .picture(0, 376, 3606)
    .tiled(15, 376, 370, 16, 3607)
    .tiled(15, 0, 370, 16, 3601)
    .picture(380, 0, 3602)
    .picture(380, 376, 3608)
    .tiled(15, 15, 365, 365, 2624)
    .alpha(15, 15, 365, 365)
    .picture(20, 87, 1231)
    .picture(75, 62, 9307)
    .cliloc(117, 35, 230, 20, 1046026, blue) // Quest Log
    .picture(77, 33, 9781)
    .picture(65, 110, 2104)
    .cliloc(79, 106, 230, 20, 1049073, blue) // Objective:
    .tiled(68, 125, 120, 1, 9101)
    .picture(65, 240, 2104)
    .cliloc(79, 237, 230, 20, 1049076, blue) // Progress details:
    .tiled(68, 255, 120, 1, 9101)
    .button(175, 355, 'okay', [2313, 2312])
    .picture(341, 15, 10450)
    .picture(341, 330, 10450)
    .picture(15, 330, 10450)
    .picture(15, 15, 10450)
    .page(1);
  options.pages.forEach((one, i) => {
    if (i > 0)
      sheet
        .turn(55, 346, 1 + i, [9909, 9911])
        .cliloc(82, 347, 50, 20, 1043354, WHITE) // Previous
        .page(1 + i);
    putPlace(sheet, QUEST_LOG_MESSAGE, one.message);
    putPlace(sheet, QUEST_LOG_PROGRESS, one.progress);
    if (i > 0) sheet.turn(317, 346, i, [9903, 9905]).cliloc(278, 347, 50, 20, 1043353, WHITE); // Next
  });
  return sheet.component('questLog');
}

/**
 * How many of so many are done, as the quest log's progress shows it: the
 * words in blue, and below them the count (and, where it has one, "/" and
 * the most) in green (0x64), placed from the box's corner. For a quest
 * line's progress in the log's place.
 */
export function questCount(options: {
  heading: QuestMessage;
  count: number;
  of?: number;
  hue?: number;
}): Node<never> {
  const hue = options.hue ?? 0x64;
  return raw([
    questWords(0, 0, 270, 100, options.heading, BLUE),
    { x: 0, y: 20, text: String(options.count), hue },
    ...(options.of !== undefined
      ? [
          { x: 30, y: 20, text: '/', hue },
          { x: 60, y: 20, text: String(options.of), hue },
        ]
      : []),
  ]);
}

/** The "Quest Log Updated" button: the quest picture to press, over the words on a dark patch. 130 by 120 at 3, 30 unless said. */
export function questLogUpdated(options: ClassicPlace = {}): Sheet<'log'> {
  return new Sheet<'log'>({ width: 130, height: 120, frame: 0, ...placeOf(options, [3, 30]) })
    .picture(20, 5, 1417)
    .cliloc(0, 78, 120, 40, 1049079, WHITE) // Quest Log Updated
    .tiled(0, 78, 120, 40, 2624)
    .alpha(0, 78, 120, 40)
    .button(30, 15, 'log', [5575, 5576])
    .component('questLogUpdated');
}

/** One thing wanted, in the pictures beside a conversation or an objective: what it is called, and its item. */
export interface QuestItemInfo {
  name: QuestMessage;
  item: number;
}

/**
 * The pictures of what is wanted (INFO): a column on the standard frame,
 * its dark edges, and each thing's name (in 1153's colour) above its item,
 * 75 apart. 160 wide and as tall as its things, at 485, 75 unless said. Its
 * one button stands for `'info'`.
 */
export function questItemInfo(
  options: ClassicPlace & { items: readonly QuestItemInfo[] },
): Sheet<'info'> {
  const height = 100 + options.items.length * 75;
  const sheet = new Sheet<'info'>({
    width: 160,
    height: height + 20,
    frame: 0,
    ...placeOf(options, [485, 75]),
  })
    .panel(5, 10, 145, height, 5054)
    .tiled(13, 20, 125, 10, 2624)
    .alpha(13, 20, 125, 10)
    .tiled(13, height - 10, 128, 10, 2624)
    .alpha(13, height - 10, 128, 10)
    .tiled(13, 20, 10, height - 30, 2624)
    .alpha(13, 20, 10, height - 30)
    .tiled(131, 20, 10, height - 30, 2624)
    .alpha(131, 20, 10, height - 30)
    .cliloc(67, 35, 120, 20, 1011233, WHITE) // INFO
    .picture(62, 52, 9157)
    .picture(72, 52, 9157)
    .picture(82, 52, 9157)
    .button(25, 31, 'info', [1209, 1210])
    .page(1);
  options.items.forEach((one, i) =>
    sheet.add(questWords(25, 65 + i * 75, 110, 20, one.name, 1153)).item(45, 85 + i * 75, one.item),
  );
  return sheet.component('questItemInfo');
}

// ---- Mondain's Legacy's quest window ----------------------------------------------------------

/** What is in the seal at the top right of Mondain's Legacy's quest window: a picture, or a button (the staff's, to finish the quest). */
export type QuestEmblem<T> = number | { value: T; art?: Art; id?: number };

/**
 * Mondain's Legacy's quest window, its frame and nothing in it yet: the
 * frame of many pictures (`mlQuestFrame`) at 470 wide and `height` tall
 * (500, the quest window's; 440, a quest's words alone), with the `emblem`
 * in its seal (0x15A9, the empty seal, unless said; 0x1580 for a quest). 470
 * by `height` at 75, 25 unless said.
 */
export function mlQuestSheet<T>(
  options: ClassicPlace & { height: number; emblem?: QuestEmblem<T> },
): Sheet<T> {
  const sheet = new Sheet<T>({
    width: 470,
    height: options.height,
    frame: 0,
    ...placeOf(options, [75, 25]),
  });
  const frame = mlQuestFrame(470, options.height);
  // The seal's picture (or button) goes straight after the emblem, before the frame's top right.
  const seal = frame.findIndex((part) => 'picture' in part && part.picture === 0x589) + 1;
  sheet.add(...frame.slice(0, seal));
  const emblem = options.emblem ?? 0x15a9;
  if (typeof emblem === 'number') sheet.picture(379, 60, emblem);
  else
    sheet.button(379, 60, emblem.value, emblem.art ?? [0x15a9, 0x15a9], {
      ...(emblem.id !== undefined ? { id: emblem.id } : {}),
    });
  return sheet.add(...frame.slice(seal)).component('mlQuestSheet');
}

/**
 * Mondain's Legacy's conversation (a quest refused, not yet done, done,
 * failed): "Quest Conversation" across the top, the quest's title in dark
 * green, and what is said in light green with a scroll bar, `height` tall
 * (180 unless said), drawn on a sheet of `mlQuestSheet`'s. Its buttons are
 * the script's own.
 */
export function mlQuestConversation<T>(
  sheet: Sheet<T>,
  options: { title: QuestMessage; text: QuestMessage; height?: number },
): Sheet<T> {
  return sheet
    .cliloc(130, 45, 270, 16, 3006156, WHITE) // Quest Conversation
    .picture(140, 110, 0x4b9)
    .add(
      questWords(160, 70, 200, 40, options.title, DARK_GREEN),
      questWords(98, 140, 312, options.height ?? 180, options.text, LIGHT_GREEN, true),
    );
}
