import { item, type Being, type Thing } from '@uojs/server/scripting';
import { Sheet, live, pageButtons, pageGrid, paged, previews, sample } from '../_ui/index.ts';
import {
  GATE,
  MAP_NAMES,
  RECALL,
  SACRED_JOURNEY,
  charges,
  lockedDown,
  maxCharges,
  mayUse,
  reading,
  askTitle,
  receive,
  recharging,
  runesIn,
  travelled,
} from './runebook.ts';

/**
 * Time of Legends' runic atlas (Publish 91, 17 November 2015): "a large
 * runebook capable of holding 48 runes and up to 100 charges", made by a
 * scribe from recipe 800 (a reward of the scribes' bulk orders, Publish 96;
 * the recipe's numbers are in the content folder) and its runes dropped in
 * as a runebook's are.
 *
 * Opened from the pack or within two paces (staff from anywhere), it shows
 * its runes sixteen to a page over three pages, each in its facet's colour
 * (the chosen one in its own), and the chosen rune's place, by latitude and
 * longitude, and name. Chosen, a rune may be the default, be dropped back
 * into the pack, or be travelled to: by Recall from one's spellbook, by
 * Recall on one of the atlas's charges (no reagents, as from a scroll), by
 * Gate Travel (offered from 66 Magery) or by Sacred Journey from a paladin's
 * book; the place is said as one goes. The atlas may be renamed. Its tooltip
 * says its charges.
 *
 * Locked down in a house it is a runebook (runebook.ts): used only by those
 * the house lets in at its access level (502436 to others), not renamed nor
 * its runes dropped out or in while locked down (502413). It is of Stygian
 * Abyss's years and after, so it never rests between journeys.
 */

const ATLAS = 0x9c16;
const MAX_RUNES = 48;
const PER_PAGE = 16;
const MAX_CHARGES = 100;
const KIND = 0x7a20;
/** A rune's colour in the atlas, by its facet; the chosen one's. */
const HUES = [0x51, 0x0a, 0, 0x44e, 0x482, 0x66d];
const CHOSEN = 0x14b;

const selected = (atlas: Thing): number => Number(atlas.data['selected'] ?? -1);

function within(atlas: Thing, by: Being): boolean {
  if (by.isStaff || atlas.holder?.is(by)) return true;
  const spot = atlas.spot;
  return spot !== undefined && atlas.map === by.map && by.distanceTo({ map: by.map, ...spot }) <= 2;
}

/** Where a rune leads, as a sextant reads it: "Nowhere" for one that leads nowhere. */
function placeOf(by: Being, rune: Thing | undefined): string {
  const mark = rune ? by.engine.runeMark(rune) : undefined;
  if (!mark) return 'Nowhere';
  return (
    by.engine
      .service<{
        coordinates(at: { map: number; x: number; y: number }): string | undefined;
      }>('fishing')
      ?.coordinates(mark) ?? `${MAP_NAMES[mark.map] ?? 'Unknown'} ${mark.x}, ${mark.y}`
  );
}

/** What the atlas's buttons stand for. */
type Press =
  | 'rename'
  | 'default'
  | 'drop'
  | 'recall'
  | 'charge'
  | 'gate'
  | 'journey'
  | { select: number }
  | { page: number };

/** Where each rune's place on a page is: eight down, then the second column. */
const place = pageGrid({ down: 8, dx: 205, dy: 20 });

/** The atlas open at a page, while they may still read it; drawn again as they choose and turn. */
function open(atlas: Thing, by: Being, page = 0): void {
  const closed = reading(atlas, by);
  live<number, Press>(by, {
    state: page,
    draw: (page) => draw(atlas, by, page),
    answer: (answer, page) => answered(atlas, by, page, answer.pressed),
  }).whenClosed(closed);
}

/** What the atlas's window shows: its charges, its runes (each its words and its facet), the one chosen, and what may be done. */
interface AtlasView {
  charges: number;
  maxCharges: number;
  /** Each rune in the atlas, in order: its words as listed (the default marked "* "), and the facet it leads to. */
  runes: readonly { label: string; facet: number | undefined }[];
  /** The index of the rune chosen; -1 for none. */
  chosen: number;
  /** Where the chosen rune leads, as a sextant reads it, and its words. */
  place: string;
  chosenName: string;
  /** Whether Gate Travel is offered (66 Magery). */
  gate: boolean;
}

function draw(atlas: Thing, by: Being, page: number): Sheet<Press> | undefined {
  if (!within(atlas, by)) return void by.tellCliloc(500446); // That is too far away.
  if (!mayUse(atlas, by)) return void by.tellCliloc(502436); // That is not accessible.
  if (recharging(atlas)) return void by.tellCliloc(502406); // This book needs time to recharge.
  const runes = runesIn(atlas);
  const chosen = selected(atlas);
  const fallback = Number(atlas.data['default'] ?? 0);
  const entry = runes[chosen];
  return atlasSheet(
    {
      charges: charges(atlas),
      maxCharges: maxCharges(atlas),
      runes: runes.map((rune) => ({
        label: `${rune.serial === fallback ? '* ' : ''}${by.engine.markOf(rune) ?? 'a rune'}`.slice(
          0,
          24,
        ),
        facet: by.engine.runeMark(rune)?.map,
      })),
      chosen,
      place: placeOf(by, entry),
      chosenName: entry ? (by.engine.markOf(entry) ?? 'a rune') : 'Empty',
      gate: by.skill('Magery') >= 66,
    },
    page,
  );
}

/** The atlas's window, open at a page, for what it shows. */
function atlasSheet(atlas: AtlasView, page: number): Sheet<Press> {
  const sheet = new Sheet<Press>({ width: 452, height: 400, frame: 0, kind: KIND, at: [100, 100] })
    .picture(0, 0, 39923)
    .cliloc(60, 9, 147, 22, 1011296) // Charges:
    .text(110, 9, `${atlas.charges} / ${atlas.maxCharges}`)
    .cliloc(264, 9, 144, 18, 1011299) // rename book
    .button(248, 14, 'rename', [2103, 2103]);
  const view = paged(atlas.runes, PER_PAGE, page, { capacity: MAX_RUNES });
  for (const { item: rune, index: i, slot } of view.slots) {
    const [x, y] = place(slot);
    sheet
      .button(46 + x, 55 + y, { select: i }, [2103, 2104])
      .text(
        62 + x,
        50 + y,
        rune ? rune.label : 'Empty',
        rune ? (atlas.chosen === i ? CHOSEN : (HUES[rune.facet ?? 0] ?? 0)) : 0,
      );
  }
  sheet
    .text(25, 254, atlas.place)
    .cliloc(62, 290, 144, 18, 1011300) // Set default
    .button(46, 295, 'default', [2103, 2103])
    .cliloc(62, 310, 144, 18, 1011298) // Drop rune
    .button(46, 315, 'drop', [2103, 2103])
    .text(25, 348, atlas.chosenName);
  let y = 284;
  const travel = (cliloc: number, button: Press): void => {
    sheet.cliloc(280, y, 128, 18, cliloc).button(264, y + 5, button, [2103, 2103]);
    y += 18;
  };
  travel(1077595, 'recall'); // Recall (Spell)
  if (atlas.charges > 0) travel(1077594, 'charge'); // Recall (Charge)
  if (atlas.gate) travel(1015214, 'gate'); // Gate Travel
  travel(1060502, 'journey'); // Sacred Journey
  return pageButtons(
    sheet,
    view,
    {
      next: { x: 374, y: 3, art: [2206, 2206] },
      previous: { x: 23, y: 5, art: [2205, 2205] },
      nextFirst: true,
    },
    (page) => ({ page }),
  );
}

/** A button pressed: the page to show the atlas at again, or nothing to leave it closed. */
function answered(atlas: Thing, by: Being, page: number, pressed: Press): number | undefined {
  if (!atlas.exists || !within(atlas, by) || !mayUse(atlas, by)) return undefined;
  const locked = lockedDown(atlas) && !by.isStaff;
  if (typeof pressed === 'object') {
    if ('page' in pressed) return pressed.page;
    atlas.set('selected', pressed.select);
    return page;
  }
  if (pressed === 'rename') {
    if (locked) return void by.tellCliloc(502413); // That cannot be done while the book is locked down.
    askTitle(by, (title) => {
      if (title === undefined) return by.tellCliloc(502415); // Request cancelled.
      if (!atlas.exists) return;
      atlas.rename(title.trim().slice(0, 40));
      by.tellCliloc(1041531); // You have changed the title of the rune book.
    });
    return undefined;
  }
  const rune = runesIn(atlas)[selected(atlas)];
  if (pressed === 'default') {
    if (!rune) return undefined;
    atlas.set('default', rune.serial);
    by.tellCliloc(502417, undefined, { hue: 0x35 }); // New default location set.
    return page;
  }
  if (pressed === 'drop') {
    if (!rune) return void by.tellCliloc(502422); // There is no rune to be dropped.
    if (locked) return void by.tellCliloc(502413); // That cannot be done while the book is locked down.
    const pack = by.pack;
    if (!pack || !rune.putIn(pack)) return undefined;
    if (Number(atlas.data['default'] ?? 0) === rune.serial) atlas.set('default', undefined);
    atlas.set('selected', -1);
    by.tellCliloc(502421); // You have removed the rune.
    return page;
  }
  if (!rune) return void by.tellCliloc(502423); // This place in the book is empty.
  const say = (): void => {
    const where = placeOf(by, rune);
    if (where !== 'Nowhere') by.tell(where);
  };
  if (pressed === 'charge') {
    if (charges(atlas) <= 0) {
      by.tellCliloc(502412); // There are no charges left on that item.
      return page;
    }
    say();
    travelled(atlas);
    by.cast('Recall', { at: rune, charged: atlas });
    return undefined;
  }
  const [id, spell] =
    pressed === 'recall'
      ? [RECALL, 'Recall']
      : pressed === 'gate'
        ? [GATE, 'Gate Travel']
        : [SACRED_JOURNEY, 'Sacred Journey'];
  if (!by.isStaff && !by.engine.inSpellbook(by, id)) return void by.tellCliloc(500015); // You do not have that spell!
  say();
  travelled(atlas);
  by.cast(spell, { at: rune });
  return undefined;
}

/** A sample atlas for its previews: so many runes, on facets in turn, the third the default. */
const sampleAtlas = (count: number, chosen: number): AtlasView => {
  const runes = sample.names(count).map((name, i) => ({
    label: `${i === 2 ? '* ' : ''}${name}'s house`.slice(0, 24),
    facet: i % 6,
  }));
  return {
    charges: 37,
    maxCharges: MAX_CHARGES,
    runes,
    chosen,
    place: chosen >= 0 ? "12o 30'N 45o 10'W" : 'Nowhere',
    chosenName: runes[chosen]?.label.replace(/^\* /, '') ?? 'Empty',
    gate: true,
  };
};

previews(
  'runic atlas',
  {
    empty: () => atlasSheet({ ...sampleAtlas(0, -1), charges: 0, gate: false }, 0),
    'a page of runes, one chosen': () => atlasSheet(sampleAtlas(10, 4), 0),
    'full, the third page': () => atlasSheet(sampleAtlas(48, 40), 2),
  },
  {
    description: "Time of Legends' runic atlas: 48 runes over three pages.",
    file: import.meta.url,
  },
);

export default item('runic atlas', {
  graphic: ATLAS,
  alsoGraphics: [0x9c17],
  since: 'tol',
  everyOne: true,
  onCreate(atlas) {
    atlas.set('cliloc', 1156443); // a runic atlas
    // Blessed, as every runebook is: its owner keeps it through death.
    atlas.set('blessed', true);
    atlas.set('maxCharges', MAX_CHARGES);
    atlas.set('selected', -1);
  },
  onUse: (atlas, by) => open(atlas, by),
  onReceive: (atlas, given, by) => {
    // The Runic Hunter's Atlas of the Deluxe Starter Pack (game/features/store-items/starter-pack.ts) takes no runes.
    if (atlas.data['takesNoRunes'] === true) {
      by.tellCliloc(1158336); // You may not add runes to this item.
      return false;
    }
    return receive(atlas, given, by, MAX_RUNES);
  },
  tooltip: (atlas) => [{ cliloc: 1060741, args: String(charges(atlas)) }], // charges: ~1_val~
});
