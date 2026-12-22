import { item, system, type Being, type Thing } from '@uojs/server/scripting';
import { Sheet, previews, windowKind } from '../_ui/index.ts';
import { turnOf } from './_decorator-turns.ts';
import { turnedLook } from '../features/anniversary-gifts/_data-ej.ts';
import type { Addons } from './addons.ts';
import type { HeritageItems } from '../features/heritage-items/index.ts';
import type { Houses } from './houses.ts';

/**
 * The interior decorator (1041280): a house's owner and co-owners turn,
 * raise and lower what is locked down or secure in it, from pre-AOS on.
 * Architects sell it for 10,001 gold and buy it back for 5,000; it is
 * blessed and weighs a stone.
 *
 * Its date: no publish note names its coming. Its words are of the pre-AOS
 * client's: "an interior decorator" (1041280) stands among the taxidermy
 * kit and the gargoyle's pickaxe of 2001 (1041279, 1041281) and before the
 * veterans' rewards' cloaks of 2002 (1041286 on); its Turn, Up and Down
 * (1018323 to 1018325) follow the banner's and the boat's re-deeding words.
 * So it is here from Third Dawn on.
 *
 * - Used from the pack, it opens its window (Turn, Up, Down) and hands its
 *   user a cursor for what was chosen last; choosing one asks again (Select
 *   an object to turn / to increase its height / to lower its height:
 *   1073404 to 1073406), and the cursor comes back after each thing, until
 *   it is put away, which closes the window.
 * - Whoever uses it must stand in a house they own or co-own (502092);
 *   what it is used on must lie in that house, on the floor of it and in no
 *   container (1042270), and be locked down or secure there (1042271), or be
 *   an add-on of a single piece (raised or lowered, not turned), or a
 *   decoration that turns as a whole (the heritage items' decorations:
 *   game/features/heritage-items/index.ts). An add-on otherwise will not turn, rise or go lower
 *   (1042273, 1042274, 1042275). A vendor rental contract is not for it
 *   (1062491).
 * - **Turn** takes a thing to the next of the looks the game turned it
 *   through (_decorator-turns.ts: a chair's four, a crate's two), or 1042273.
 *   Some turn by a way of their own: a heritage decoration stands its next
 *   way about where it was placed, if that way fits there; Endless
 *   Journey's anniversary gifts turn through their looks (the silver plated
 *   tome "Can be turned in 4 directions using the Interior Decorator",
 *   Publish 109); the pirate chest of Publish 110 "can only be adjusted
 *   using the interior decorator while in the closed state".
 * - **Up** raises it a step, up to fifteen above the floor beneath it
 *   ("You cannot raise items more than 15 'clicks' above the level on which
 *   you are standing"), 1042274 past that; **Down** lowers it a step, to
 *   the floor and no further (1042275). A pirate chest's treasure goes with
 *   it.
 * - From Endless Journey its window has **Get Hue** too (1158863): what is
 *   aimed at, a thing or a being anywhere, is told its colour ("That object
 *   is hue ~1_HUE~", 1158862). Outside a house of theirs it offers only
 *   that; before Endless Journey there it does nothing but say 502092.
 *
 * The decorator never moved a thing across the floor: to move something it
 * is released, picked up and set down again, and locked down anew. Publish
 * 104's "no longer lets players raise 'house only' tiles past their height
 * restrictions" has nothing to keep here: this server has no house-only
 * tiles.
 *
 * Told: `house.decorated` (the character, `house`, `thing`, `how`: turn, up
 * or down, and its `graphic` and `z` after). Offered as "interior-decorator":
 * `decorate(thing, how)` for staff, who turn, raise and lower anything on the
 * ground, wherever it is.
 */

type Command = 'turn' | 'up' | 'down' | 'hue';

export interface InteriorDecorator {
  use(tool: Thing, by: Being): void;
  /** For staff: turns, raises or lowers a thing on the ground, wherever it lies. What became of it, or why not. */
  decorate(thing: Thing, how: 'turn' | 'up' | 'down'): { ok: boolean; text: string };
}

const WINDOW = windowKind(0x7e40, import.meta.url, 'the interior decorator');
/** How far above the floor beneath it a thing may be raised. */
const MOST_ABOVE_FLOOR = 15;
const PROMPT: Readonly<Record<Command, number>> = {
  turn: 1073404, // Select an object to turn.
  up: 1073405, // Select an object to increase its height.
  down: 1073406, // Select an object to lower its height.
  hue: 1158864, // Select an object to get the hue.
};
/** The pirate chest: shut, each way, and open. */
const CHEST_SHUT: Readonly<Record<number, number>> = { 0xa639: 0xa63a, 0xa63a: 0xa639 };
const CHEST_OPEN = new Set([0xa63b, 0xa63c]);

/** What the decorator's window shows: whether its user stands in a house of theirs, whether Get Hue is offered (Endless Journey), and what was chosen last. */
export interface DecoratorView {
  home: boolean;
  hues: boolean;
  command?: Command;
}

/** The decorator's window: Turn, Up and Down in a house of theirs, and Get Hue from Endless Journey (outside, that alone); the one chosen last lit. */
function decoratorSheet(view: DecoratorView): Sheet<Command> {
  const sheet = new Sheet<Command>({
    kind: WINDOW,
    at: [150, 50],
    width: 170,
    height: 260,
    frame: 2600,
  });
  const row = (y: number, which: Command, label: number, id: number): void =>
    void sheet
      .button(40, y, which, [view.command === which ? 2154 : 2152, 2154], { id })
      .cliloc(80, y + 5, 100, 20, label);
  if (!view.home)
    row(36, 'hue', 1158863, 4); // Get Hue
  else {
    row(36, 'turn', 1018323, 1); // Turn
    row(86, 'up', 1018324, 2); // Up
    row(136, 'down', 1018325, 3); // Down
    if (view.hues) row(186, 'hue', 1158863, 4); // Get Hue
  }
  return sheet;
}

/** Each button chosen: the window again with it lit. */
const inHouse = (pressed: unknown) =>
  pressed === 'turn'
    ? 'Turn chosen'
    : pressed === 'up'
      ? 'Up chosen'
      : pressed === 'down'
        ? 'Down chosen'
        : pressed === 'hue'
          ? 'Get Hue chosen'
          : undefined;

previews(
  'interior decorator',
  {
    'in a house, before Endless Journey': {
      draw: () => decoratorSheet({ home: true, hues: false }),
      leads: (pressed) => (pressed === 'hue' ? undefined : inHouse(pressed)),
    },
    'Turn chosen': {
      draw: () => decoratorSheet({ home: true, hues: true, command: 'turn' }),
      leads: inHouse,
    },
    'Up chosen': {
      draw: () => decoratorSheet({ home: true, hues: true, command: 'up' }),
      leads: inHouse,
    },
    'Down chosen': {
      draw: () => decoratorSheet({ home: true, hues: true, command: 'down' }),
      leads: inHouse,
    },
    'Get Hue chosen': {
      draw: () => decoratorSheet({ home: true, hues: true, command: 'hue' }),
      leads: inHouse,
    },
    'outside a house': {
      draw: () => decoratorSheet({ home: false, hues: true, command: 'hue' }),
      leads: { hue: 'outside a house' },
    },
  },
  {
    description:
      "The interior decorator used from the pack: Turn, Up and Down in a house of one's own, and Get Hue from Endless Journey (outside a house, Get Hue alone); the one chosen lit while its cursor is up.",
    file: import.meta.url,
  },
);

const decorator = system(
  'interior-decorator',
  ({ engine, shard, provide, use, onLogout }) => {
    const houses = (): Houses | undefined => use<Houses>('houses');
    const addons = (): Addons | undefined => use<Addons>('addons');
    const heritage = (): HeritageItems | undefined => use<HeritageItems>('heritage-items');
    const hues = (): boolean => engine.era.atLeast('ej');
    /** The window each has open, by serial, to take away when the cursor is put away. */
    const shown = new Map<number, () => void>();
    /** Each one's latest cursor, by number. */
    const aiming = new Map<number, number>();
    // Neither is kept of one who has left the game.
    onLogout(({ serial }) => {
      shown.delete(serial);
      aiming.delete(serial);
    });

    /** The house someone stands in and owns or co-owns, if any. */
    const homeOf = (by: Being): number | undefined => {
      const house = engine.houseAt({ map: by.map, x: by.x, y: by.y, z: by.z })?.serial;
      return house !== undefined && houses()?.coOwns(by, house) ? house : undefined;
    };
    const commandOf = (tool: Thing): Command | undefined => {
      const said = tool.data['command'];
      return said === 'turn' || said === 'up' || said === 'down' || said === 'hue'
        ? said
        : undefined;
    };

    function use_(tool: Thing, by: Being): void {
      if (!tool.holder?.is(by)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
      const home = homeOf(by) !== undefined;
      if (!home) {
        if (!hues()) return by.tellCliloc(502092); // You must be in your house to do this.
        tool.set('command', 'hue');
      }
      showWindow(tool, by);
      const command = commandOf(tool);
      if (command) aim(tool, by, command);
    }

    function showWindow(tool: Thing, by: Being): void {
      const command = commandOf(tool);
      const sheet = decoratorSheet({
        home: homeOf(by) !== undefined,
        hues: hues(),
        ...(command ? { command } : {}),
      });
      shown.get(by.serial)?.();
      let take: (() => void) | undefined;
      take = sheet.showThen(by, (answer) => {
        if (take !== undefined && shown.get(by.serial) === take) shown.delete(by.serial);
        if (!answer || !tool.exists || !tool.holder?.is(by)) return;
        tool.set('command', answer.pressed);
        showWindow(tool, by);
        by.tellCliloc(PROMPT[answer.pressed]);
        aim(tool, by, answer.pressed);
      });
      if (take) shown.set(by.serial, take);
    }

    /** The cursor: a thing aimed at is decorated, and the cursor comes again; put away, the window closes. */
    function aim(tool: Thing, by: Being, command: Command): void {
      const mine = (aiming.get(by.serial) ?? 0) + 1;
      aiming.set(by.serial, mine);
      by.pickThen((picked) => {
        // A cursor handed again in its place is the one that counts.
        if (aiming.get(by.serial) !== mine) return;
        if (!tool.exists || !tool.holder?.is(by)) return;
        if (!picked) return void shown.get(by.serial)?.();
        if (command === 'hue') {
          const target = picked.thing ?? picked.being;
          if (target) by.tellCliloc(1158862, undefined, { args: String(target.hue) }); // That object is hue ~1_HUE~
        } else if (picked.thing) decorateFor(by, picked.thing, command);
        if (commandOf(tool) === command) aim(tool, by, command);
      });
    }

    const isFixedInHouse = (thing: Thing): boolean =>
      typeof thing.data['lockedDown'] === 'number' || thing.data['secure'] !== undefined;

    /** What a co-owner's decorator does to a thing, or why not. */
    function decorateFor(by: Being, thing: Thing, how: 'turn' | 'up' | 'down'): void {
      const home = homeOf(by);
      if (home === undefined) return by.tellCliloc(502092); // You must be in your house to do this.
      const at =
        thing.spot && thing.map !== undefined ? { map: thing.map, ...thing.spot } : undefined;
      if (thing.container || thing.holder || !at || engine.houseAt(at)?.serial !== home)
        return by.tellCliloc(1042270); // That is not in your house.
      const pieces =
        addons()?.placedBy(thing) !== undefined ? addons()!.piecesOf(thing) : undefined;
      const turnsWhole = how === 'turn' && thing.data['heritageAddon'] !== undefined;
      const decorable =
        isFixedInHouse(thing) || turnsWhole || (pieces?.length === 1 && how !== 'turn');
      if (!decorable) {
        if (pieces)
          return by.tellCliloc(how === 'turn' ? 1042273 : how === 'up' ? 1042274 : 1042275);
        return by.tellCliloc(1042271); // That is not locked down.
      }
      if (thing.kind === 'vendor rental contract') return by.tellCliloc(1062491); // You cannot use the house decorator on that object.
      const done = how === 'turn' ? turn(thing, by) : raise(thing, how === 'up' ? 1 : -1, by);
      if (done)
        engine.announce('house.decorated', {
          ...engine.describe(by),
          house: home,
          thing: thing.serial,
          how,
          graphic: thing.graphic,
          z: thing.spot?.z ?? 0,
        });
    }

    /** Turns a thing to its next look: true if it turned (otherwise said why, to whoever turns it). */
    function turn(thing: Thing, by?: Being): boolean {
      const refuse = (): false => {
        by?.tellCliloc(1042273); // You cannot turn that.
        return false;
      };
      if (thing.data['heritageAddon'] !== undefined) {
        if (!by) return false;
        return heritage()?.turn(thing, by) ?? refuse();
      }
      if (thing.kind === 'pirate chest') {
        if (CHEST_OPEN.has(thing.graphic) || CHEST_SHUT[thing.graphic] === undefined)
          return refuse();
        engine.setGraphic(thing, CHEST_SHUT[thing.graphic]!);
        return true;
      }
      const next = turnedLook(thing.kind, thing.graphic) ?? turnOf(thing.graphic);
      if (next === undefined) return refuse();
      engine.setGraphic(thing, next);
      return true;
    }

    /** Raises or lowers a thing a step, within the floor beneath it and fifteen above it. */
    function raise(thing: Thing, step: 1 | -1, by?: Being): boolean {
      const at =
        thing.spot && thing.map !== undefined
          ? { map: thing.map, x: thing.spot.x, y: thing.spot.y, z: thing.spot.z ?? 0 }
          : undefined;
      const floor = at ? engine.floorBelow(at) : undefined;
      const fits =
        at !== undefined &&
        floor !== undefined &&
        (step > 0 ? at.z < floor + MOST_ABOVE_FLOOR : at.z > floor);
      if (!at || !fits) {
        by?.tellCliloc(step > 0 ? 1042274 : 1042275); // You cannot raise it up any higher. / You cannot lower it down any further.
        return false;
      }
      thing.place({ ...at, z: at.z + step });
      // A pirate chest's treasure, shown on it, goes with it.
      const treasure = shard.thing(Number(thing.data['treasure'] ?? 0));
      if (treasure?.exists && treasure.spot && treasure.map !== undefined)
        treasure.place({ map: treasure.map, ...treasure.spot, z: (treasure.spot.z ?? 0) + step });
      return true;
    }

    function decorate(thing: Thing, how: 'turn' | 'up' | 'down'): { ok: boolean; text: string } {
      if (!thing.exists || !thing.spot || thing.container || thing.holder)
        return { ok: false, text: 'Only a thing on the ground is turned, raised or lowered.' };
      if (how === 'turn') {
        if (thing.data['heritageAddon'] !== undefined)
          return { ok: false, text: 'A heritage decoration is turned by a co-owner of its house.' };
        return turn(thing)
          ? { ok: true, text: `Turned: it is now 0x${thing.graphic.toString(16)}.` }
          : { ok: false, text: 'That does not turn.' };
      }
      return raise(thing, how === 'up' ? 1 : -1)
        ? { ok: true, text: `It is now at height ${thing.spot.z ?? 0}.` }
        : {
            ok: false,
            text:
              how === 'up'
                ? 'It cannot go any higher: fifteen above the floor beneath it is the most.'
                : 'It cannot go any lower: it is on the floor.',
          };
    }

    provide('interior-decorator', { use: use_, decorate } satisfies InteriorDecorator);
  },
  {
    about:
      "The interior decorator, from pre-AOS on (Third Dawn): a house's owner or co-owner turns, raises and lowers what is locked down or secure in it (and one-piece add-ons and the heritage decorations); from Endless Journey it gets a thing's colour too.",
    since: 'td',
  },
);

const tool = item('interior decorator', {
  name: 'an interior decorator',
  graphic: 0x0fc1,
  since: 'td',
  onCreate(thing) {
    thing.set('cliloc', 1041280); // an interior decorator
    thing.set('blessed', true);
    thing.set('weight', 1);
  },
  onUse: (thing, by) => by.engine.service<InteriorDecorator>('interior-decorator')?.use(thing, by),
});

export default [decorator, tool];
