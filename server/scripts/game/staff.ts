import {
  client,
  system,
  type Being,
  type CommandScript,
  type Picked,
  type Spot,
  type Thing,
} from '@uojs/server/scripting';
import type { Houses } from './housing/houses.ts';
import { SQUELCHED, SQUELCHED_WORDS, isSquelched } from './law/_squelch.ts';
import {
  BEING_PROPS,
  THING_PROPS,
  hex,
  int,
  propOf,
  type BeingProp,
  type ThingProp,
} from './_props.ts';
import type { PropLine } from './_props-view.ts';
import { passes, splitCondition, type Condition, type Tested } from './_conditions.ts';
import type { Props } from './props.ts';
import type { HairStylists } from './people/hair-stylists.ts';
import type { AddWindow } from './add-window.ts';
import type { GoWindow } from './go-window.ts';
import { placeInWords as placeWords, spotAtPlace, type NamedPlace } from './_places.ts';
import { playHideEffect } from './_hide-effects.ts';
import {
  button,
  dataTable,
  live,
  previews,
  row,
  sample,
  text,
  window,
  windowKind,
  type Laid,
} from './_ui/index.ts';

/**
 * The staff's commands, typed as speech starting with "[".
 *
 * Who is staff is the server's configuration to say, and which rank may use
 * which command is said here with each: "gm" for a game master, "admin" for
 * an administrator. What staff do with these is logged and announced as a
 * "staff.command" event, which is the server's doing for every command that
 * is not a player's.
 *
 * Beside UOJS's own (spawners, houses, [clear, [stats), these are the usual
 * commands for what staff do to players and things in these eras: [where, [go (to a spot,
 * a town or a player by name), [tele, [move, [who, [get, [set and [inc (a
 * short list of properties, then any [props shows) and [props (the same in a
 * window, each set from it), [kind, [addtopack and [bringtopack, [skill and
 * [setskill. A command done to one clicked may be done to many: to oneself
 * ([self), to each clicked in turn ([multi or [m), by serial ([serial), to
 * everyone and everything between two corners ([area), near ([range, [screen),
 * in one's region ([region), inside a container ([contained), to every player
 * in the game ([everyone), on the map ([facet), in the world ([world or
 * [global) or one of each address ([ipaddress); those that gather many take a
 * condition (_conditions.ts), and [count and [list are for them alone. Each is
 * asked of the staff member's access level as well as the word before it.
 * [kill and [res (on one clicked, or
 * all around with a range), [hide and [unhide, [freeze and [unfreeze, [squelch
 * and [unsquelch, [kick, [firewall, [tell, [bc, [sm, [delete, [dupe,
 * [wipe (with [wipeitems and [wipenpcs) and [shutdown. Someone of the same rank
 * or higher is not theirs to do these to. Who is frozen is not saved; who is
 * squelched is. [clear leaves a house be: what stands or lies in one, its
 * doors and sign, and whoever works in it.
 *
 * To add a command of your own, write a system of your own beside this one.
 * To do one of these differently, give yours a name of its own there (a
 * command's name belongs to one system). Copying this file out to change it
 * does not work as it stands: it imports the game's own helpers beside it
 * (./_props.ts, ./housing/houses.ts and others) by their paths, which have no
 * @uojs/server/... name, and a system of the same name replaces all of these
 * commands at once.
 */

const within = (text: string | undefined, usual: number, most: number): number =>
  Math.min(most, Math.max(0, int(text) ?? usual));

/** The colour for a broadcast: [bc's "Staff message from". */
const BROADCAST_HUE = 0x482;

/** The players in the game: a window of its own. */
const WHO_WINDOW = windowKind(0x5309, import.meta.url, 'who');

/** A player in the game as [who lists them: name, staff or not, account, where, facet, hidden or not. */

/** Skills as clients of The Second Age name them, where that differs from the name used since. */
const OLDER_SKILL_NAMES: Record<string, string> = {
  enticement: 'Discordance',
  itemid: 'Item Identification',
};
export interface WhoRow {
  name: string;
  staff: boolean;
  account?: string;
  where: string;
  facet: string;
  hidden: boolean;
}

/** The players in the game, with where they are, over pages. */
export function whoSheet(players: readonly WhoRow[], page: number): Laid<{ page: number }> {
  return window<{ page: number }>(
    {
      title: `${players.length} ${players.length === 1 ? 'player' : 'players'} in the game`,
      width: 560,
      height: 420,
      kind: WHO_WINDOW,
    },
    dataTable<WhoRow, { page: number }>({
      columns: [
        { title: 'Name' },
        { title: 'Account', width: 'fit' },
        { title: 'Where', width: 'fit' },
        { title: 'Facet', width: 'fit' },
      ],
      rows: players,
      page,
      stripes: true,
      pager: { turn: (to) => ({ page: to }) },
      cells: (one) => [
        text(`${one.name}${one.staff ? ' (staff)' : ''}${one.hidden ? ', hidden' : ''}`, {
          crop: true,
          width: 'grow',
        }),
        text(one.account ?? ''),
        text(one.where),
        text(one.facet),
      ],
      empty: text('Nobody is in the game.'),
    }),
  );
}

const sampleWho = (count: number): WhoRow[] =>
  sample.names(count).map((name, i) => ({
    name,
    staff: i % 7 === 0,
    ...(i % 3 === 0 ? {} : { account: `account${i}` }),
    where: `${1400 + i * 13}, ${1600 + i * 7}, ${i % 20}`,
    facet: ['Felucca', 'Trammel', 'Ilshenar', 'Malas', 'Tokuno', 'TerMur'][i % 6]!,
    hidden: i % 5 === 4,
  }));

previews(
  'who',
  {
    'a few in the game': () => whoSheet(sampleWho(5), 0),
    'a full shard, the last page': () => whoSheet(sampleWho(60), 3),
  },
  {
    description: '[who: the players in the game, with where they are, for staff.',
    file: import.meta.url,
  },
);

/** Who a command done to one clicked may be done to: anyone with a body, players alone, or anyone and anything. */
const BEINGS = ['players', 'creatures'] as const;
const PLAYERS = ['players'] as const;
const ANYONE = ['players', 'creatures', 'things'] as const;
/** The farthest [range reaches; [screen's reach, as far as a client sees. */
const MOST_RANGE = 128;
const SCREEN_RANGE = 18;
/** The most [list shows in its window. */
const MOST_LISTED = 1000;

/** Many found by [area list, [world list and the rest: a window of its own. */
const LIST_WINDOW = windowKind(0x530b, import.meta.url, 'found');

/** One found, as [list shows it. */
export interface ListRow {
  serial: number;
  name: string;
  where: string;
}
export type ListPress = { page: number } | { go: number } | { props: number };

/** Many found, over pages: each with where it is, to go to or open in [props. */
export function listSheet(
  title: string,
  rows: readonly ListRow[],
  page: number,
  note?: string,
): Laid<ListPress> {
  return window<ListPress>(
    {
      title,
      width: 640,
      height: 440,
      kind: LIST_WINDOW,
      gap: 'm',
      name: 'found',
      well: true,
      ...(note ? { footer: text(note, { tone: 'label', crop: true, width: 'grow' }) } : {}),
    },
    dataTable<ListRow, ListPress>({
      columns: [
        { title: 'Name' },
        { title: 'Serial', width: 'fit' },
        { title: 'Where', width: 'fit' },
        { width: 'fit' },
      ],
      rows,
      page,
      stripes: true,
      rowHeight: 22,
      pager: { turn: (to) => ({ page: to }) },
      cells: (one) => [
        text(one.name, { crop: true, width: 'grow' }),
        text(hex(one.serial), { tone: 'label' }),
        text(one.where, { tone: 'label' }),
        row<ListPress>(
          { gap: 'm', align: 'center' },
          button<ListPress>({ go: one.serial }, { look: 'small', label: 'Go' }),
          button<ListPress>({ props: one.serial }, { look: 'small', label: 'Props' }),
        ),
      ],
      empty: text('Nothing was found.', { tone: 'label' }),
    }),
  );
}

const sampleFound = (count: number): ListRow[] =>
  sample.names(count).map((name, i) => ({
    serial: 0x4000_1000 + i * 17,
    name:
      i % 3 === 0
        ? `${name} (player)`
        : i % 3 === 1
          ? 'an orc (orc)'
          : `gold coin (0xeed x${i * 10})`,
    where: `Felucca ${1400 + i * 13}, ${1600 + i * 7}, 0`,
  }));

previews(
  'found',
  {
    'a few found': () => listSheet('6 found', sampleFound(6), 0),
    'more than are shown, the last page': () =>
      listSheet(
        '1200 found',
        sampleFound(40),
        3,
        'The first 1000 are shown: a condition or a limit lists fewer.',
      ),
  },
  {
    description:
      '[area list, [world list and the rest: what a command done to many found, to go to or open in [props, for staff.',
    file: import.meta.url,
  },
);

export default system(
  'staff',
  ({ engine, shard, command, help, use, forbid, api }) => {
    /** Whether staff may do something to someone: themselves, or one of a lower rank. */
    const outranks = (by: Being, who: Being): boolean => who.is(by) || by.staffRank > who.staffRank;
    /** Whether a thing is staff's to act on: what one of their own rank or higher carries or wears is not. */
    const mayTouch = (by: Being, thing: Thing): boolean => {
      const holder = thing.holder;
      return !holder || outranks(by, holder);
    };
    /** Whether staff may know someone is in the game: as they would see them, hidden or not. */
    const mayFind = (by: Being, who: Being): boolean => by.seesHidden(who);
    const NO_ACCESS = 'You do not have the required access level to do this.';
    /** One of what [props shows of someone or something, by its name or what it is called there, in any case. */
    const described = (of: Being | Thing | undefined, key: string): PropLine | undefined =>
      of
        ? use<Props>('props')
            ?.describe(of.serial)
            ?.groups.flatMap((group) => group.lines)
            .find((one) => one.name.toLowerCase() === key || one.label.toLowerCase() === key)
        : undefined;

    // ---- a command done to many: [self, [multi, [serial, [area, [range, [screen, [region, [contained,
    // [everyone, [facet, [world and [ipaddress, each with a condition where it gathers many ------------------

    /** What a command done to one clicked may be done to, of players, creatures and items. */
    type Takes = readonly ('players' | 'creatures' | 'things')[];
    /** A command done to one clicked, which may be done to many. */
    interface OneCommand {
      script: CommandScript;
      takes: Takes;
      /** It takes words of its own (what to tell, a reason): words after "where" that are no condition are its. */
      words?: boolean;
      /** Done to one clicked at a time only, by [multi: where to go ([tele). */
      clicked?: boolean;
      /** Done to many only: what it does with them all at once ([count, [list). */
      many?: (by: Being, all: readonly Picked[]) => void;
    }
    /** How a command is done to more than one clicked: to oneself, to each clicked in turn, by serial, or to many gathered. */
    type Way = 'self' | 'multi' | 'serial' | 'many';
    /** The commands that are done to one clicked, which may be done to many: by name. */
    const forOnes = new Map<string, OneCommand>();
    const forOne = (
      name: string,
      script: CommandScript,
      takes: Takes,
      more: Omit<OneCommand, 'script' | 'takes'> = {},
    ): void => {
      forOnes.set(name, { script, takes, ...more });
      command(name, script);
    };
    /** Whether a command may be done in a way: [tele by [multi alone; [count and [list to many alone. */
    const doneThus = (one: OneCommand, way: Way): boolean =>
      one.clicked ? way === 'multi' : one.many ? way === 'many' : true;
    /** Whom a command is for, where one before it has said so in place of a click: by the staff member's serial. */
    const said = new Map<number, Picked>();
    /** What a command done to many has to say, gathered to be told once: each line and how often. */
    const gathered = new Map<number, Map<string, number>>();
    /** The command to ask again once a click is answered: [multi's. */
    const again = new Map<number, () => void>();
    /** Tells staff what was done: at once, or with the rest once a command has been done to all it was for. */
    const say = (by: Being, words: string): void => {
      const lines = gathered.get(by.serial);
      if (lines) lines.set(words, (lines.get(words) ?? 0) + 1);
      else by.tell(words);
    };
    /** Asks staff to click what a command is for, unless it has been said already. */
    const aim = (
      by: Being,
      then: (picked: Picked | undefined) => void,
      prompt?: string,
      options?: { ground?: boolean },
    ): void => {
      const whom = said.get(by.serial);
      if (whom) {
        said.delete(by.serial);
        return then(whom);
      }
      const more = again.get(by.serial);
      by.pickThen(
        (picked) => {
          then(picked);
          if (more && picked && !by.gone) more();
        },
        prompt,
        options,
      );
    };
    /**
     * The command named after [self, [multi and the rest, and what follows it: its own words, and where it is
     * done to many, the condition off their end. Nothing, and staff told why, where it is no such command, not
     * theirs to use (their access level is asked of it as well as of the word before it), or not one to be
     * done this way. A range after [kill or [res is not for these.
     */
    const named = (
      by: Being,
      word: string,
      way: Way,
      args: readonly string[],
    ): { one: OneCommand; rest: string[]; condition?: Condition } | undefined => {
      const name = (args[0] ?? '').toLowerCase();
      const one = forOnes.get(name);
      if (!one || !doneThus(one, way)) {
        const fit = [...forOnes]
          .filter(([key, it]) => doneThus(it, way) && by.may(`command:${key}`))
          .map(([key]) => key);
        by.tell(`Usage: [${word} <command>, one of: ${fit.join(', ')}`);
        return undefined;
      }
      if (!by.may(`command:${name}`)) {
        by.tell(NO_ACCESS);
        return undefined;
      }
      const ranged = name === 'kill' || name === 'res';
      if (way !== 'many') return { one, rest: ranged ? [] : args.slice(1) };
      const split = splitCondition(args.slice(1), one.words === true);
      if (split.problem) {
        by.tell(split.problem);
        return undefined;
      }
      return {
        one,
        rest: ranged ? [] : split.rest,
        ...(split.condition ? { condition: split.condition } : {}),
      };
    };
    /** Does a command to each of many, and tells what came of it once: each line, and how often where more than once. */
    function toEach(by: Being, one: OneCommand, rest: string[], all: readonly Picked[]): void {
      if (all.length === 0)
        return by.tell(
          one.takes.includes('things')
            ? 'There is nothing to do that to.'
            : 'There is nobody to do that to.',
        );
      if (one.many) return one.many(by, all);
      const lines = new Map<string, number>();
      gathered.set(by.serial, lines);
      try {
        for (const picked of all) {
          said.set(by.serial, picked);
          void one.script.run(by, rest);
        }
      } finally {
        said.delete(by.serial);
        gathered.delete(by.serial);
      }
      for (const [words, times] of lines) by.tell(times > 1 ? `${words} (${times} times)` : words);
    }
    /** One as a condition sees it: its sort, and its properties read as [get reads them. */
    const tested = (picked: Picked): Tested => {
      const being = picked.being;
      return {
        sorts: being ? ['mobile', being.isPlayer ? 'player' : 'creature'] : ['item'],
        read: (key) => readProp((being ?? picked.thing)!, key),
      };
    };
    /**
     * Does a command to many gathered: those it may be done to (a command for mobiles is not done to items,
     * nor [delete to players), who are staff's to find, who pass the condition, to its limit.
     */
    function toMany(
      by: Being,
      found: { one: OneCommand; rest: string[]; condition?: Condition },
      beings: readonly Being[],
      things: readonly Thing[],
    ): void {
      const { one, condition } = found;
      const all: Picked[] = [];
      for (const being of beings)
        if (one.takes.includes(being.isPlayer ? 'players' : 'creatures') && mayFind(by, being))
          all.push({ being });
      if (wantsThings(one)) for (const thing of things) if (thing.exists) all.push({ thing });
      const kept = condition ? all.filter((picked) => passes(condition, tested(picked))) : all;
      toEach(by, one, found.rest, condition?.limit ? kept.slice(0, condition.limit) : kept);
    }
    /** Whether a command done to many is for items too, so that they are worth gathering. */
    const wantsThings = (one: OneCommand): boolean => one.takes.includes('things');

    command('self', {
      access: 'gm',
      usage: 'self <command>',
      help: 'does to you a command that is done to one clicked: [self res, [self set str 100',
      run(by, args) {
        const found = named(by, 'self', 'self', args);
        if (found) toEach(by, found.one, found.rest, [{ being: by }]);
      },
    });

    for (const word of ['multi', 'm']) {
      command(word, {
        access: 'gm',
        usage: `${word} <command>`,
        help: 'asks again after each click, until you press Escape: [m kill, [m tele',
        run(by, args) {
          const found = named(by, word, 'multi', args);
          if (!found) return;
          const ask = (): void => {
            again.set(by.serial, ask);
            try {
              void found.one.script.run(by, found.rest);
            } finally {
              again.delete(by.serial);
            }
          };
          ask();
        },
      });
    }

    command('serial', {
      access: 'gm',
      usage: 'serial <serial> <command>',
      help: 'does a command to someone or something by its serial, with no click: [serial 0x4001 props',
      run(by, args) {
        const serial = int(args[0]);
        if (serial === undefined) return by.tell('Usage: [serial <serial> <command>');
        const found = named(by, 'serial', 'serial', args.slice(1));
        if (!found) return;
        const being = shard.being(serial);
        const thing = being ? undefined : shard.thing(serial);
        if (being && !being.gone) return toEach(by, found.one, found.rest, [{ being }]);
        if (thing?.exists) return toEach(by, found.one, found.rest, [{ thing }]);
        by.tell('Nobody and nothing has that serial now.');
      },
    });

    /** Two corners clicked, on one map, then `then` with the bounds between them. */
    const corners = (
      by: Being,
      then: (map: number, x1: number, y1: number, x2: number, y2: number) => void,
    ): void =>
      by.pickThen(
        (first) => {
          const a = spotOf(first);
          if (!a) return;
          by.pickThen(
            (second) => {
              const b = spotOf(second);
              if (!b) return;
              // The corners are of one map: the first's, wherever they have gone since.
              const map = a.map ?? by.map;
              if ((b.map ?? by.map) !== map)
                return by.tell('Both corners must be on the same map.');
              then(
                map,
                Math.min(a.x, b.x),
                Math.min(a.y, b.y),
                Math.max(a.x, b.x),
                Math.max(a.y, b.y),
              );
            },
            'Target the second corner.',
            { ground: true },
          );
        },
        'Target the first corner.',
        { ground: true },
      );
    /** Everyone in the world on a map but staff themselves, within bounds where some are said. */
    const beingsOn = (
      by: Being,
      map: number,
      bounds?: readonly [number, number, number, number],
    ): Being[] =>
      shard
        .everyone()
        .filter(
          (one) =>
            one.map === map &&
            !one.is(by) &&
            (!bounds ||
              (one.x >= bounds[0] &&
                one.x <= bounds[2] &&
                one.y >= bounds[1] &&
                one.y <= bounds[3])),
        );

    command('area', {
      access: 'gm',
      usage: 'area [x1 y1 x2 y2] <command> [where ...] [limit n]',
      help: 'does a command to everyone and everything between two corners you click, or name, on your map, but you: [area freeze, [area delete where item hue == 0x21',
      run(by, args) {
        // Corners may be named (the panel clicks them first): four numbers before the command.
        const named4 = args.slice(0, 4).map((one) => int(one));
        const given = named4.length === 4 && named4.every((one) => one !== undefined && one >= 0);
        const found = named(by, 'area', 'many', given ? args.slice(4) : args);
        if (!found) return;
        const within = (map: number, x1: number, y1: number, x2: number, y2: number): void =>
          toMany(
            by,
            found,
            beingsOn(by, map, [x1, y1, x2, y2]),
            wantsThings(found.one) ? engine.thingsWithin(map, x1, y1, x2, y2) : [],
          );
        if (!given) return corners(by, within);
        const [ax, ay, bx, by2] = named4 as number[];
        within(
          by.map,
          Math.min(ax!, bx!),
          Math.min(ay!, by2!),
          Math.max(ax!, bx!),
          Math.max(ay!, by2!),
        );
      },
    });

    /** [range and [screen: everyone and everything lying within so many tiles of staff, but themselves. */
    const near = (by: Being, found: Parameters<typeof toMany>[1], range: number): void =>
      toMany(
        by,
        found,
        engine
          .beingsNear({ map: by.map, x: by.x, y: by.y, z: by.z }, range)
          .filter((one) => !one.is(by)),
        wantsThings(found.one) ? engine.thingsNear(by, range) : [],
      );

    command('range', {
      access: 'gm',
      usage: 'range <tiles> <command> [where ...] [limit n]',
      help: 'does a command to everyone and everything within so many tiles of you, but you: [range 5 kill where creature kind is orc',
      run(by, args) {
        const range = int(args[0]);
        if (range === undefined || range < 0 || range > MOST_RANGE)
          return by.tell(`Usage: [range <0-${MOST_RANGE}> <command>`);
        const found = named(by, 'range', 'many', args.slice(1));
        if (found) near(by, found, range);
      },
    });

    command('screen', {
      access: 'gm',
      usage: 'screen <command> [where ...] [limit n]',
      help: `does a command to everyone and everything on your screen (within ${SCREEN_RANGE} tiles), but you: [screen hide`,
      run(by, args) {
        const found = named(by, 'screen', 'many', args);
        if (found) near(by, found, SCREEN_RANGE);
      },
    });

    command('region', {
      access: 'gm',
      usage: 'region <command> [where ...] [limit n]',
      help: 'does a command to everyone in the region you stand in, but you (mobiles only): [region tell The fair opens soon.',
      run(by, args) {
        // A region a script made, else the town or dungeon you stand in.
        const region = by.regions[0];
        const place = region ? undefined : engine.placeAt(by)?.name;
        if (!region && !place)
          return by.tell('You are not in a region. [where says which you are in.');
        const found = named(by, 'region', 'many', args);
        if (!found) return;
        const inside = (one: Being): boolean =>
          region ? one.in(region) : engine.placeAt(one)?.name === place;
        toMany(by, found, beingsOn(by, by.map).filter(inside), []);
      },
    });

    command('contained', {
      access: 'gm',
      usage: 'contained [serial] <command> [where ...] [limit n]',
      help: 'does a command to everything inside a container you click, or name by serial, however deep: [contained set hue 0x21',
      run(by, args) {
        // A container may be named by its serial (the panel clicks it first).
        const serial = int(args[0]);
        const found = named(by, 'contained', 'many', serial === undefined ? args : args.slice(1));
        if (!found) return;
        if (!wantsThings(found.one)) return by.tell('That command is not done to items.');
        const inside = (box: Thing | undefined): void => {
          if (!box?.exists || !box.isContainer) return by.tell('That is not a container.');
          if (!mayTouch(by, box)) return by.tell(NO_ACCESS);
          const all: Thing[] = [];
          const gather = (from: Thing): void => {
            for (const one of from.contents()) {
              all.push(one);
              gather(one);
            }
          };
          gather(box);
          toMany(by, found, [], all);
        };
        if (serial !== undefined) return inside(shard.thing(serial));
        by.pickThen((picked) => inside(picked?.thing), 'Which container?');
      },
    });

    // Called "everyone" where the game's staff say "online": a shard's own system may want that word for the players' "who is on".
    command('everyone', {
      access: 'gm',
      usage: 'everyone <command> [where ...] [limit n]',
      help: 'does a command to every player in the game but you: [everyone tell The shard restarts soon.',
      run(by, args) {
        const found = named(by, 'everyone', 'many', args);
        if (!found) return;
        toMany(
          by,
          found,
          shard.players().filter((one) => one.connected && !one.is(by)),
          [],
        );
      },
    });

    command('ipaddress', {
      access: 'admin',
      usage: 'ipaddress <command> [where ...] [limit n]',
      help: 'does a command to one player of each address in the game, but you: [ipaddress tell ...',
      run(by, args) {
        const found = named(by, 'ipaddress', 'many', args);
        if (!found) return;
        const seen = new Set<string>();
        const one = shard.players().filter((who) => {
          if (!who.connected || who.is(by) || !who.address || seen.has(who.address)) return false;
          seen.add(who.address);
          return true;
        });
        toMany(by, found, one, []);
      },
    });

    command('facet', {
      access: 'gm',
      usage: 'facet <command> [where ...] [limit n]',
      help: 'does a command to everyone and everything lying on the map you are on, but you: [facet count where creature kind is orc',
      run(by, args) {
        const found = named(by, 'facet', 'many', args);
        if (!found) return;
        const { width, height } = engine.mapSize(by.map);
        toMany(
          by,
          found,
          beingsOn(by, by.map),
          wantsThings(found.one) ? engine.thingsWithin(by.map, 0, 0, width - 1, height - 1) : [],
        );
      },
    });

    // ServUO's [global, by the name UOJS gives it; [global is kept for staff who type that.
    for (const word of ['world', 'global']) {
      command(word, {
        access: 'admin',
        usage: `${word} <command> [where ...] [limit n]`,
        help: 'does a command to everyone and everything in the world, carried and contained too, but you: [world count where item kind is "moonstone"',
        run(by, args) {
          const found = named(by, word, 'many', args);
          if (!found) return;
          toMany(
            by,
            found,
            shard.everyone().filter((one) => !one.is(by)),
            wantsThings(found.one) ? engine.everyThing() : [],
          );
        },
      });
    }

    // ---- what is done to many alone: [count and [list ----------------------------------------------

    forOne(
      'count',
      {
        access: 'gm',
        usage: 'count',
        help: 'with [area, [range, [world and the rest: says how many there are: [world count where item kind is "moonstone"',
        run: (by) => by.tell('Usage: [area count, [range 10 count, [world count where ...'),
      },
      ANYONE,
      {
        many: (by, all) => {
          const beings = all.filter((one) => one.being).length;
          const things = all.length - beings;
          by.tell(
            `There ${all.length === 1 ? 'is 1' : `are ${all.length}`}: ${beings} ${beings === 1 ? 'mobile' : 'mobiles'} and ${things} ${things === 1 ? 'item' : 'items'}.`,
          );
        },
      },
    );

    forOne(
      'list',
      {
        access: 'gm',
        usage: 'list',
        help: 'with [area, [range, [world and the rest: lists them in a window, each to go to or open in [props: [range 20 list where creature kind is orc',
        run: (by) => by.tell('Usage: [area list, [range 10 list, [world list where ...'),
      },
      ANYONE,
      { many: (by, all) => showList(by, all) },
    );

    /** Where one is in the world: its own spot, or the spot of whoever carries it or what it lies in. */
    const placeOf = (picked: Picked): Spot | undefined => {
      if (picked.being)
        return { map: picked.being.map, x: picked.being.x, y: picked.being.y, z: picked.being.z };
      let thing = picked.thing;
      for (let depth = 0; thing && depth < 64; depth++, thing = thing.container) {
        if (thing.holder)
          return { map: thing.holder.map, x: thing.holder.x, y: thing.holder.y, z: thing.holder.z };
        if (thing.spot) return { ...thing.spot, map: thing.map ?? 0 };
      }
      return undefined;
    };
    /** Many found, in a window: each to go to, or open in [props. */
    function showList(by: Being, all: readonly Picked[]): void {
      const rows: ListRow[] = all.slice(0, MOST_LISTED).map((picked) => {
        const one = (picked.being ?? picked.thing)!;
        const at = placeOf(picked);
        return {
          serial: one.serial,
          name: picked.being
            ? `${one.name}${picked.being.isPlayer ? ' (player)' : picked.being.kind ? ` (${picked.being.kind})` : ''}`
            : `${one.name || picked.thing!.clientName} (${picked.thing!.graphic}${picked.thing!.amount > 1 && picked.thing!.graphic !== client.corpse ? ` x${picked.thing!.amount}` : ''})`,
          where: at ? `${engine.mapName(at.map ?? 0)} ${at.x}, ${at.y}, ${at.z ?? 0}` : 'nowhere',
        };
      });
      const title = `${all.length} found`;
      const note =
        all.length > MOST_LISTED
          ? `The first ${MOST_LISTED} are shown: a condition or a limit lists fewer.`
          : undefined;
      let page = 0;
      const draw = (): void =>
        void listSheet(title, rows, page, note).showThen(by, (answer) => {
          if (!answer) return;
          const pressed = answer.pressed;
          if ('page' in pressed) {
            page = pressed.page;
            return draw();
          }
          const serial = 'go' in pressed ? pressed.go : pressed.props;
          const being = shard.being(serial);
          const thing = being ? undefined : shard.thing(serial);
          const picked: Picked | undefined =
            being && !being.gone ? { being } : thing?.exists ? { thing } : undefined;
          if (!picked) {
            by.tell('That is no longer there.');
            return draw();
          }
          if ('props' in pressed) return use<Props>('props')?.open(by, serial);
          const to = placeOf(picked);
          if (!to || !engine.teleport(by, to)) by.tell('That cannot be gone to.');
          draw();
        });
      draw();
    }
    /** Asks staff to click someone, and runs `then` on them if they are theirs to act on. */
    const onSomeone = (
      by: Being,
      prompt: string,
      then: (who: Being) => void,
      players = false,
    ): void =>
      aim(
        by,
        (picked) => {
          const who = picked?.being;
          if (!who) return say(by, players ? 'That is not a player.' : 'That is not a mobile.');
          if (players && !who.isPlayer) return say(by, 'That is not a player.');
          if (!outranks(by, who)) return say(by, NO_ACCESS);
          then(who);
        },
        prompt,
      );
    const spotOf = (
      picked: { being?: Being; thing?: Thing; spot?: Spot } | undefined,
    ): Spot | undefined =>
      picked?.spot ??
      (picked?.being
        ? { map: picked.being.map, x: picked.being.x, y: picked.being.y, z: picked.being.z }
        : undefined);
    /** [hide and [unhide: a puff of smoke, and the sound with it. */
    help((by) => {
      if (!by.isStaff) return undefined;
      const creatures = engine.creatureKinds();
      // With extracted content loaded there are hundreds; show a sample and say how many.
      return [
        `creatures (${creatures.length}): ${creatures.slice(0, 20).join(', ')}${creatures.length > 20 ? ', ...' : ''}`,
        `items by name: ${Object.keys(engine.shortItemNames()).join(', ')}`,
      ];
    });

    command('where', {
      access: 'gm',
      help: 'shows your position, and the regions you are in',
      run(by) {
        by.tell(`You are at ${by.x} ${by.y} ${by.z} in ${engine.mapName(by.map)}.`);
        if (by.regions.length > 0) by.tell(`Your region is ${by.regions.join(' <- ')}.`);
      },
    });

    command('who', {
      access: 'gm',
      help: 'lists the players in the game, with where they are',
      run(by) {
        live<number, { page: number }>(by, {
          state: 0,
          draw: (page) =>
            whoSheet(
              shard
                .players()
                .filter((one) => one.connected && mayFind(by, one))
                .sort((a, b) => a.name.localeCompare(b.name))
                .map((one) => ({
                  name: one.name,
                  staff: one.isStaff,
                  ...(one.account ? { account: one.account } : {}),
                  where: `${one.x}, ${one.y}, ${one.z}`,
                  facet: engine.mapName(one.map),
                  hidden: one.hidden,
                })),
              page,
            ),
          answer: ({ pressed }) => pressed.page,
        });
      },
    });

    forOne(
      'tele',
      {
        access: 'gm',
        help: 'takes you to where you click; [m tele again after each, until you press Escape',
        run(by) {
          aim(
            by,
            (picked) => {
              const to = spotOf(picked);
              if (!to) return;
              const from = { map: by.map, x: by.x, y: by.y, z: by.z };
              if (!engine.teleport(by, to)) return by.tell('That is off the map.');
              // Sparkles and a sound, unless they go hidden.
              if (!by.hidden) {
                engine.soundAt(from, 0x1fe);
                engine.soundAt(to, 0x1fe);
              }
            },
            'Where do you wish to teleport to?',
            { ground: true },
          );
        },
      },
      ANYONE,
      { clicked: true },
    );

    command('move', {
      access: 'gm',
      help: 'moves someone, or something lying on the ground, to where you click next',
      run(by) {
        by.pickThen((picked) => {
          const who = picked?.being;
          const thing = picked?.thing;
          if (who && !outranks(by, who))
            return by.tell('You do not have the required access level to do this.');
          if (!who && (!thing || thing.holder || !thing.spot))
            return by.tell('Click someone, or something lying on the ground.');
          by.pickThen(
            (there) => {
              const to = spotOf(there);
              if (!to) return;
              const moved = who ? engine.teleport(who, to) : thing!.place(to);
              by.tell(moved ? 'Moved.' : 'That cannot go there.');
            },
            'Where shall it go?',
            { ground: true },
          );
        }, 'What do you wish to move?');
      },
    });

    /** The shard's maps, by name without spaces: one that is not there is read as the first, so a name met again is no map. */
    const mapsByName = (): Map<string, number> => {
      const maps = new Map<string, number>();
      for (let id = 0; id < 6; id++) {
        const name = engine.mapName(id).toLowerCase().replaceAll(' ', '');
        if (!maps.has(name)) maps.set(name, id);
      }
      return maps;
    };
    /** The words with a map named at their end taken off, in one word or two ("ter mur"), and that map. */
    const mapAtEnd = (args: readonly string[]): { words: readonly string[]; map?: number } => {
      const maps = mapsByName();
      for (const take of [2, 1]) {
        if (args.length <= take) continue;
        const named = maps.get(args.slice(-take).join('').toLowerCase());
        if (named !== undefined) return { words: args.slice(0, -take), map: named };
      }
      return { words: args };
    };
    /** The words to look for a place by: little words ("shrine of valor") need not be in its name. */
    const searchWords = (words: readonly string[]): string[] =>
      words
        .map((word) => word.toLowerCase())
        .filter((word) => !['of', 'the', 'a', 'an'].includes(word));
    /** The named places whose name and groups hold every word asked for, on the map named if one is. */
    const placesMatching = (words: readonly string[], map: number | undefined): NamedPlace[] => {
      const wanted = searchWords(words);
      if (wanted.length === 0) return [];
      return engine
        .places()
        .filter(
          (place) =>
            (map === undefined || place.map === map) &&
            wanted.every((word) =>
              `${place.name} ${place.path.join(' ')}`.toLowerCase().includes(word),
            ),
        );
    };
    const placeInWords = (place: NamedPlace): string => placeWords(engine, place);

    command('go', {
      access: 'gm',
      usage: 'go <x> <y> [z] [map] | go <place> [map] | go <player>',
      help: 'moves you there: a place by name or a few words of it (despise level 2, britain bank, shrine of valor), a starting city, or a player; name a map (felucca, trammel, ilshenar, malas, tokuno, ter mur) to go to another. [places lists the places',
      run(by, args) {
        const { words, map } = mapAtEnd(args);
        const x = int(words[0]);
        const y = int(words[1]);
        if (x !== undefined && y !== undefined) {
          const z = int(words[2]);
          const to = { map: map ?? by.map, x, y, ...(z === undefined ? {} : { z }) };
          if (!engine.teleport(by, to)) by.tell('That is off the map.');
          return;
        }
        const wanted = words.join(' ').toLowerCase();
        // Said alone (or with only a map): the Go window, every place by its groups.
        // A map named alone opens the window there, unless a player in the game is called that.
        const onlyMap =
          args.length > 0 &&
          !shard.players().some((one) => one.name.toLowerCase() === wanted && mayFind(by, one))
            ? mapsByName().get(args.join('').toLowerCase())
            : undefined;
        if (!wanted || onlyMap !== undefined) {
          const window = use<GoWindow>('go-window');
          if (window) return window.open(by, onlyMap ?? map);
          return by.tell(
            'Usage: [go <x> <y> [z] [map], [go <place> [map] or [go <player>. [places lists the places.',
          );
        }
        // A town: on the map named, else on this one, else on any.
        const towns = engine.cities().filter((c) => c.name.toLowerCase() === wanted);
        const city =
          map !== undefined
            ? towns.find((c) => c.map === map)
            : (towns.find((c) => c.map === by.map) ?? towns[0]);
        if (city) return void (engine.teleport(by, city) || by.tell('That is off the map.'));
        // A player in the game, by name.
        const player =
          wanted && map === undefined
            ? shard.players().find((one) => one.name.toLowerCase() === wanted && mayFind(by, one))
            : undefined;
        if (player) {
          const there = { map: player.map, x: player.x, y: player.y, z: player.z };
          return void (engine.teleport(by, there) || by.tell('That is off the map.'));
        }
        // No name left to look for a place by (none, or only little words): how to use it.
        if (searchWords(words).length === 0)
          return by.tell(
            'Usage: [go <x> <y> [z] [map], [go <place> [map] or [go <player>. [places lists the places.',
          );
        // A named place: one called just that (on this map before another), else the one place
        // whose name and groups hold every word.
        const found = placesMatching(words, map);
        // Called just that, or all of one name (Felucca's and Trammel's alike).
        const exact = found.filter((place) => place.name.toLowerCase() === wanted);
        // Else the places whose name holds the words as said ("britain bank" is East Britain
        // Bank, not The First Bank of Britain), else every match: either way, all of one name.
        const asSaid = found.filter((place) => place.name.toLowerCase().includes(wanted));
        const oneName = (places: NamedPlace[]): boolean =>
          new Set(places.map((p) => p.name.toLowerCase())).size === 1;
        const one =
          exact.length > 0 ? exact : oneName(asSaid) ? asSaid : oneName(found) ? found : [];
        const place = one.find((p) => p.map === by.map) ?? one[0];
        if (place) {
          const to = spotAtPlace(engine, place);
          if (!to) return by.tell(`There is nowhere to stand at ${placeInWords(place)}.`);
          if (!engine.teleport(by, to)) return by.tell('That is off the map.');
          return by.tell(`You go to ${placeInWords(place)}.`);
        }
        if (found.length > 1) {
          by.tell(`${found.length} places answer to that. Say more of the name, or one of these:`);
          for (const one of found.slice(0, 10)) by.tell(placeInWords(one));
          if (found.length > 10) by.tell(`[places ${words.join(' ')} lists them all.`);
          return;
        }
        by.tell(
          `No place, starting city or player here is called that. [places ${words.join(' ')} looks for places.`,
        );
      },
    });

    command('places', {
      access: 'gm',
      usage: 'places [words] [map]',
      help: 'lists the places [go knows: with words, those whose name or group holds them all (britain, despise level, shrine); with none, the groups on this map',
      run(by, args) {
        const { words, map } = mapAtEnd(args);
        if (searchWords(words).length === 0) {
          // The groups of the map, each with how many places it has.
          const here = map ?? by.map;
          const counts = new Map<string, number>();
          for (const place of engine.places())
            if (place.map === here) {
              const group = place.path[0] ?? 'Other';
              counts.set(group, (counts.get(group) ?? 0) + 1);
            }
          if (counts.size === 0) return by.tell(`${engine.mapName(here)} has no named places.`);
          by.tell(
            `Places on ${engine.mapName(here)}: ${[...counts]
              .sort((a, b) => a[0].localeCompare(b[0]))
              .map(([group, n]) => `${group} (${n})`)
              .join(', ')}. [places <words> finds some, [go <name> goes there.`,
          );
          return;
        }
        const found = placesMatching(words, map);
        if (found.length === 0) return by.tell('No place answers to that.');
        // This map's first.
        const sorted = [...found].sort(
          (a, b) => Number(b.map === by.map) - Number(a.map === by.map),
        );
        const MOST = 30;
        by.tell(
          `${found.length} ${found.length === 1 ? 'place' : 'places'}${found.length > MOST ? `, the first ${MOST}` : ''}:`,
        );
        for (const one of sorted.slice(0, MOST))
          by.tell(`${placeInWords(one)} at ${one.x}, ${one.y}`);
      },
    });

    /**
     * What [addtopack makes, read as [add reads its words: a number (and how many, where it piles), or a
     * name of a scripted kind or a plain thing the server knows (and how many after it). Nothing where the
     * words name nothing.
     */
    const whatOf = (
      args: readonly string[],
    ): { what: string | number; amount: number; label: string } | undefined => {
      const last = int(args.at(-1));
      const counted = args.length > 1 && last !== undefined;
      const words = (counted ? args.slice(0, -1) : args).join(' ');
      const short = engine.shortItemNames()[args[0] ?? ''];
      const kinds = engine.itemKindNames();
      if (
        int(args[0]) === undefined &&
        words !== '' &&
        (short === undefined || kinds.includes(words.toLowerCase()))
      ) {
        if (kinds.includes(words.toLowerCase()) || engine.named(words))
          return {
            what: words,
            amount: counted ? Math.min(60000, Math.max(1, last ?? 1)) : 1,
            label: words,
          };
        if (short === undefined) return undefined;
      }
      const number = int(args[0]) ?? short;
      if (number === undefined || number < 1 || number > 0xffff) return undefined;
      const amount = engine.stacks(number) ? Math.min(60000, Math.max(1, int(args[1]) ?? 1)) : 1;
      return {
        what: number,
        amount,
        label: `item ${number}${amount > 1 ? ` x${amount}` : ''}`,
      };
    };

    command('add', {
      access: 'gm',
      usage: 'add [item id or name, or creature] [amount]',
      help: 'alone, opens the Add window to browse items and creatures and add them to the world; with a name or number, makes that item in your pack ("wand of frost", "black pearl 20"), or spawns that creature beside you ("bakekitsune", "orc 5")',
      run(by, args) {
        const browser = use<AddWindow>('add-window');
        if (args.length === 0) {
          if (browser) return browser.open(by);
          return by.tell('Usage: [add <item id or name> [amount]');
        }
        /** In their pack, or at their feet if they have none. */
        const make = (what: string | number, amount: number) =>
          by.give(what, amount) ?? shard.create(what, by, amount);
        // A name may be several words, with how many after it: a scripted kind, or a plain thing the server knows by name.
        const last = int(args.at(-1));
        const counted = args.length > 1 && last !== undefined;
        const words = (counted ? args.slice(0, -1) : args).join(' ');
        const short = engine.shortItemNames()[args[0] ?? ''];
        const number = int(args[0]) ?? short;
        // By name: a scripted kind of that name comes first; a plain name only where the server's short list has none.
        if (
          int(args[0]) === undefined &&
          words !== '' &&
          (short === undefined || engine.itemKindNames().includes(words.toLowerCase()))
        ) {
          const made = make(words, counted ? Math.min(60000, Math.max(1, last ?? 1)) : 1);
          if (made) return by.tell(`Made ${words} (serial ${hex(made.serial)}).`);
          // No item of that name: a creature of it is spawned beside them, as [spawn does ("orc 5").
          const kind = words.toLowerCase().replace(/\s+/g, '');
          if (short === undefined && engine.creatureKinds().includes(kind)) {
            if (!by.may('command:spawn'))
              return by.tell('Your rank cannot spawn creatures ([spawn).');
            const count = counted ? Math.min(50, Math.max(1, last ?? 1)) : 1;
            let spawned = 0;
            // Placed by hand, it has no home to keep to and wanders where it will.
            for (let i = 0; i < count; i++)
              if (engine.spawnAt(kind, by, undefined, { roams: true })) spawned++;
            return by.tell(
              spawned > 0 ? `Spawned ${spawned} ${kind}.` : `${kind} could not be spawned here.`,
            );
          }
          // A name nothing is called: the window, searched for it, shows what is.
          if (short === undefined) {
            if (browser) {
              by.tell(`Nothing is called "${words}": the Add window shows what is near it.`);
              return browser.open(by, { search: words });
            }
            return by.tell('Usage: [add <item id or name> [amount]');
          }
        }
        if (number === undefined || number < 1 || number > 0xffff)
          return by.tell('Usage: [add <item id or name> [amount]');
        const amount = engine.stacks(number) ? Math.min(60000, Math.max(1, int(args[1]) ?? 1)) : 1;
        const made = make(number, amount);
        by.tell(
          made
            ? `Made item ${number}${amount > 1 ? ` x${amount}` : ''} (serial ${hex(made.serial)}).`
            : 'That could not be made.',
        );
      },
    });

    command('static', {
      access: 'gm',
      usage: 'static <item id>',
      help: 'places an item here as scenery: players cannot take it and it never decays',
      run(by, args) {
        const graphic = int(args[0]);
        if (graphic === undefined || graphic < 1 || graphic > 0xffff)
          return by.tell('Usage: [static <item id>');
        const made = engine.placeScenery(graphic, by);
        if (made)
          by.tell(`Placed ${graphic} as scenery (serial ${hex(made.serial)}). [clear removes it.`);
      },
    });

    command('spawn', {
      access: 'gm',
      usage: 'spawn [creature] [count]',
      help: 'makes creatures beside you, saved with the world as any creature is; alone, opens the Add window on creatures',
      run(by, args) {
        const kind = (args[0] ?? '').toLowerCase();
        const browser = use<AddWindow>('add-window');
        if (!engine.creatureKinds().includes(kind)) {
          if (browser) {
            if (kind)
              by.tell(`There is no creature "${kind}": the Add window shows those like it.`);
            return browser.open(by, { tab: 'creatures', ...(kind ? { search: kind } : {}) });
          }
          return by.tell('Unknown creature. See [help for some names.');
        }
        const count = Math.min(50, Math.max(1, int(args[1]) ?? 1));
        // Placed by hand, they have no home to keep to and wander where they will.
        for (let i = 0; i < count; i++) engine.spawnAt(kind, by, undefined, { roams: true });
        by.tell(`Spawned ${count} ${kind}.`);
      },
    });

    command('spawner', {
      access: 'gm',
      usage: 'spawner <creature> <count> [range] [respawn seconds]',
      help: 'places a spawner here that keeps that many alive, and is saved',
      run(by, args) {
        const kind = (args[0] ?? '').toLowerCase();
        const count = int(args[1]);
        if (
          !engine.creatureKinds().includes(kind) ||
          count === undefined ||
          count < 1 ||
          count > 50
        )
          return by.tell('Usage: [spawner <creature> <count 1-50> [range] [respawn seconds]');
        const made = engine.addSpawner({
          kind,
          count,
          map: by.map,
          x: by.x,
          y: by.y,
          z: by.z,
          range: within(args[2], 6, 300),
          respawnSeconds: Math.min(86400, Math.max(1, int(args[3]) ?? 60)),
        });
        by.tell(
          `Spawner ${made.id}: ${count} ${kind} within ${made.range} tiles, respawning after ${made.respawnSeconds} s.`,
        );
      },
    });

    command('spawners', {
      access: 'gm',
      help: 'lists spawners on this map',
      run(by) {
        const list = engine.spawners(by.map);
        if (list.length === 0) return by.tell('There are no spawners on this map.');
        for (const s of list)
          by.tell(
            `${s.id}: ${s.count} ${s.kind} at ${s.x}, ${s.y} (range ${s.range}, respawn ${s.respawnSeconds} s)`,
          );
      },
    });

    // [setspawner is with the other spawner tools (spawner-tools.ts): it sets a spawner's spec too.

    command('delspawner', {
      access: 'gm',
      usage: 'delspawner <id>',
      help: 'removes a spawner and its creatures',
      run(by, args) {
        const id = int(args[0]);
        if (id === undefined || !engine.removeSpawner(id))
          return by.tell('No spawner with that id. See [spawners.');
        by.tell(`Spawner ${id} removed.`);
      },
    });

    command('clear', {
      access: 'gm',
      usage: 'clear [range]',
      help: "removes creatures and ground items around you, but nothing of a house or a player's",
      run(by, args) {
        const range = within(args[0], 5, 30);
        // A house is left as it is: its doors and sign, what is locked down or lies in it, its add-ons,
        // strongboxes and moving crate, and its vendors and barkeepers. So is a creature serving a
        // player, as the panel's Clear area leaves it: a pet, a hireling, whether or not they are on.
        const housing = use<Houses>('houses');
        const housed = (one: Being): boolean =>
          engine.houseAt({ map: one.map, x: one.x, y: one.y, z: one.z }) !== undefined;
        const players = (one: Being): boolean =>
          one.masterSerial !== undefined && (one.master === undefined || one.master.isPlayer);
        const ofHouse = (thing: Thing): boolean =>
          engine.inHouse(thing) ||
          engine.houseOf(thing) !== undefined ||
          housing?.ofHouse(thing) !== undefined;
        const all = by.nearby(range).filter((one) => !one.isPlayer);
        const creatures = all.filter((one) => !housed(one) && !players(one));
        for (const creature of creatures) engine.remove(creature);
        const lying = engine.thingsNear(by, range);
        const things = lying.filter((thing) => !ofHouse(thing));
        for (const thing of things) thing.remove();
        by.tell(
          `Removed ${creatures.length} creatures and ${things.length} items within ${range} tiles.`,
        );
        const kept = all.length - creatures.length + (lying.length - things.length);
        if (kept > 0)
          by.tell(
            `Left ${kept} of a house or a player's as they were: [delete removes one you click.`,
          );
      },
    });

    forOne(
      'res',
      {
        access: 'gm',
        usage: 'res [range]',
        help: 'brings someone you click back to life; with a range, you and the dead players around you',
        run(by, args) {
          if (args[0] === undefined) {
            return onSomeone(by, 'Whom do you wish to resurrect?', (who) => {
              if (!who.dead) return say(by, 'They are not dead.');
              engine.soundAt({ map: who.map, x: who.x, y: who.y, z: who.z }, 0x214);
              say(
                by,
                engine.resurrect(who)
                  ? 'They have been resurrected.'
                  : 'They cannot be brought back.',
              );
            });
          }
          const raised = [by, ...by.nearby(within(args[0], 5, 30))].filter((one: Being) =>
            engine.resurrect(one),
          );
          say(
            by,
            raised.length === 0
              ? 'Nobody here is dead.'
              : `Resurrected ${raised.map((one) => one.name).join(', ')}.`,
          );
        },
      },
      BEINGS,
    );

    forOne(
      'kill',
      {
        access: 'gm',
        usage: 'kill [range]',
        help: 'kills someone you click; with a range, the creatures around you, except those that cannot be hurt',
        run(by, args) {
          if (args[0] === undefined) {
            return onSomeone(by, 'Whom do you wish to kill?', (who) => {
              if (who.dead) return say(by, 'They are already dead.');
              if (who.invulnerable) return say(by, 'They cannot be harmed.');
              who.slay();
              say(by, 'They have been killed.');
            });
          }
          const creatures = by
            .nearby(within(args[0], 3, 30))
            .filter((one) => !one.isPlayer && !one.invulnerable);
          for (const creature of creatures) creature.slay();
          say(by, `Killed ${creatures.length} creatures.`);
        },
      },
      BEINGS,
    );

    for (const [name, hiding] of [
      ['hide', true],
      ['unhide', false],
    ] as const) {
      forOne(
        name,
        {
          access: 'gm',
          help: hiding
            ? 'makes someone you click disappear in a puff of smoke'
            : 'makes someone you click appear in a puff of smoke',
          run(by) {
            onSomeone(
              by,
              hiding ? 'Whom do you wish to hide?' : 'Whom do you wish to reveal?',
              (who) => {
                playHideEffect(engine, by, who, hiding);
                if (hiding) who.hide();
                else who.unhide();
                say(by, hiding ? 'They have been hidden.' : 'They have been revealed.');
              },
            );
          },
        },
        BEINGS,
      );
    }

    for (const [name, on] of [
      ['freeze', true],
      ['unfreeze', false],
    ] as const) {
      forOne(
        name,
        {
          access: 'gm',
          usage: `${name} [reason]`,
          help: on
            ? 'holds someone you click where they stand: they cannot step or cast until unfrozen (not saved)'
            : 'lets someone you click move again',
          run(by, args) {
            const reason = args.join(' ').trim();
            onSomeone(
              by,
              on ? 'Whom do you wish to freeze?' : 'Whom do you wish to unfreeze?',
              (who) => {
                who.setFrozen(on, 'staff');
                say(by, on ? `${who.name} is frozen.` : `${who.name} may move again.`);
                shard.emit(on ? 'frozen' : 'unfrozen', {
                  serial: who.serial,
                  name: who.name,
                  by: by.name,
                  ...(reason ? { reason } : {}),
                });
              },
            );
          },
        },
        BEINGS,
        { words: true },
      );
    }

    for (const [name, on] of [
      ['squelch', true],
      ['unsquelch', false],
    ] as const) {
      forOne(
        name,
        {
          access: 'gm',
          usage: `${name} [reason]`,
          help: on
            ? 'stops a player you click talking to anyone (aloud, guild, party, chat, bulletin boards) until unsquelched; it is saved'
            : 'lets a player you click talk again',
          run(by, args) {
            const reason = args.join(' ').trim();
            onSomeone(
              by,
              on ? 'Whom do you wish to squelch?' : 'Whom do you wish to unsquelch?',
              (who) => {
                who.save(SQUELCHED, on || undefined);
                say(by, on ? `${who.name} is squelched.` : `${who.name} may speak again.`);
                shard.emit(on ? 'squelched' : 'unsquelched', {
                  serial: who.serial,
                  name: who.name,
                  by: by.name,
                  ...(reason ? { reason } : {}),
                });
              },
              true,
            );
          },
        },
        PLAYERS,
        { words: true },
      );
    }
    // Squelched: their words go nowhere. Guild and alliance talk is speech too; the party, the chat and the boards ask law/_squelch.ts.
    forbid('speak', (by) => (isSquelched(by) ? SQUELCHED_WORDS : undefined));

    command('blessed', {
      access: 'gm',
      usage: 'blessed [on|off]',
      help: 'blesses you, or takes it away: nothing can harm you and you can harm nothing, your name shows yellow, and it is saved. [set blessed does it to another',
      run(by, args) {
        const word = (args[0] ?? '').toLowerCase();
        if (word && !['on', 'off', 'true', 'false'].includes(word))
          return by.tell('Usage: [blessed [on|off]');
        const on = word ? word === 'on' || word === 'true' : !by.blessed;
        by.setBlessed(on, by.name);
        by.tell(
          on
            ? 'You are blessed: nothing can harm you, and you can harm nothing.'
            : 'You are no longer blessed.',
        );
      },
    });

    forOne(
      'kick',
      {
        access: 'gm',
        usage: 'kick [reason]',
        help: 'disconnects a player you click',
        run(by, args) {
          const reason = args.join(' ').trim();
          onSomeone(
            by,
            'Whom do you wish to kick?',
            (who) => {
              if (who.is(by))
                return say(by, 'You do not have the required access level to do this.');
              if (!who.connected) return say(by, 'They are not online.');
              who.say("I've been kicked!");
              who.logOut();
              say(by, 'They have been kicked.');
              shard.emit('kicked', {
                serial: who.serial,
                name: who.name,
                by: by.name,
                ...(reason ? { reason } : {}),
              });
            },
            true,
          );
        },
      },
      PLAYERS,
      { words: true },
    );

    /**
     * [shavehead and [shavebeard: the hair or beard taken off, as a hair
     * stylist leaves one bald or clean-shaven. What was taken off is told, and
     * nothing where there was none.
     */
    const SHAVEN = { hair: 'head', beard: 'beard' } as const;
    function shave(
      who: Being,
      which: 'hair' | 'beard',
      by: string,
    ): { done: boolean; words: string } {
      const stylists = use<HairStylists>('hair-stylists');
      if (!stylists) return { done: false, words: 'There is no barber on this shard to do that.' };
      if (!stylists.hairOf(who)[which])
        return { done: false, words: `${who.name} has no ${which} to shave.` };
      stylists.setStyle(who, which, 0);
      shard.emit('shaved', { serial: who.serial, name: who.name, which, by });
      return {
        done: true,
        words:
          which === 'hair' ? `${who.name}'s head is shaved.` : `${who.name}'s beard is shaved off.`,
      };
    }
    for (const which of ['hair', 'beard'] as const)
      forOne(
        `shave${SHAVEN[which]}`,
        {
          access: 'gm',
          help:
            which === 'hair'
              ? 'shaves the head of someone you click, yourself among them: their hair is taken off'
              : 'shaves the beard off someone you click, yourself among them',
          run(by) {
            onSomeone(
              by,
              which === 'hair'
                ? 'Whose head do you wish to shave?'
                : 'Whose beard do you wish to shave?',
              (who) => say(by, shave(who, which, by.name).words),
            );
          },
        },
        BEINGS,
      );

    api({
      actions: {
        shave: {
          summary:
            'Shaves a character in the game, as [shavehead and [shavebeard do: their hair (`hair`), their beard (`beard`), or both. What they have none of is left. Sends `staff.shaved` for each.',
          label: 'Shave',
          params: {
            serial: { label: 'Character serial', type: 'serial' },
            hair: { label: 'Shave the head', type: 'boolean', optional: true },
            beard: { label: 'Shave the beard', type: 'boolean', optional: true },
          },
          character: true,
          run: ({ serial, hair, beard }) => {
            const who = typeof serial === 'number' ? shard.being(serial) : undefined;
            if (!who || who.gone || !who.connected)
              return { error: 'They are not in the game.', status: 404 };
            if (hair !== true && beard !== true)
              return { error: 'Say what to shave: hair, beard, or both.', status: 400 };
            const said = (['hair', 'beard'] as const)
              .filter((which) => (which === 'hair' ? hair : beard) === true)
              .map((which) => shave(who, which, 'the panel'));
            if (!said.some((one) => one.done))
              return { error: said.map((one) => one.words).join(' '), status: 409 };
            return said.map((one) => one.words).join(' ');
          },
        },
      },
      events: {
        shaved:
          'Staff shaved someone ([shavehead, [shavebeard, or the panel): who (`serial`, `name`), what (`which`: `hair` or `beard`) and by whom (`by`).',
      },
    });

    // [ban, [unban, [warn, [history and [note are the moderation script's (law/moderation.ts).

    command('firewall', {
      access: 'admin',
      help: 'puts the address of a player you click in the firewall (it neither kicks nor bans them)',
      run(by) {
        onSomeone(
          by,
          'Whose address do you wish to firewall?',
          (who) => {
            if (!who.connected || !who.address) return by.tell('They are not online.');
            void engine.firewall(who.address, by.name, `${who.name}, by [firewall`).then(
              (problem) => by.tell(problem ?? 'They have been firewalled.'),
              (error: unknown) =>
                by.tell(
                  `They could not be firewalled: ${error instanceof Error ? error.message : String(error)}`,
                ),
            );
          },
          true,
        );
      },
    });

    forOne(
      'tell',
      {
        access: 'gm',
        usage: 'tell <text>',
        help: 'sends a player you click a line only they see',
        run(by, args) {
          const text = args.join(' ').trim();
          if (!text) return say(by, 'Usage: [tell <text>');
          onSomeone(
            by,
            'Whom do you wish to tell?',
            (who) => {
              who.tell(text);
              say(by, `Told ${who.name}.`);
            },
            true,
          );
        },
      },
      PLAYERS,
      { words: true },
    );

    command('bc', {
      access: 'gm',
      usage: 'bc <text>',
      help: 'broadcasts a message to everyone in the game',
      run(by, args) {
        const text = args.join(' ').trim();
        if (!text) return by.tell('Usage: [bc <text>');
        shard.broadcast(`Staff message from ${by.name}:`, BROADCAST_HUE);
        shard.broadcast(text, BROADCAST_HUE);
      },
    });

    command('sm', {
      access: 'gm',
      usage: 'sm <text>',
      help: 'sends a message to the staff in the game',
      run(by, args) {
        const text = args.join(' ').trim();
        if (!text) return by.tell('Usage: [sm <text>');
        for (const one of shard.players()) if (one.isStaff) one.tell(`[${by.name}] ${text}`);
      },
    });

    for (const name of ['delete', 'remove']) {
      forOne(
        name,
        {
          access: 'gm',
          help: 'deletes something or a creature you click; never a player',
          run(by) {
            aim(
              by,
              (picked) => {
                if (picked?.being) {
                  if (picked.being.isPlayer) return say(by, 'You can not delete players.');
                  engine.remove(picked.being);
                  return say(by, 'Deleted.');
                }
                if (!picked?.thing) return say(by, 'Click something to delete.');
                if (!mayTouch(by, picked.thing)) return say(by, NO_ACCESS);
                picked.thing.remove();
                say(by, 'Deleted.');
              },
              'What do you wish to delete?',
            );
          },
        },
        ['creatures', 'things'],
      );
    }

    command('dupe', {
      access: 'gm',
      usage: 'dupe [amount]',
      help: 'copies something you click into your pack, as many times as you say',
      run(by, args) {
        const amount = Math.min(100, Math.max(1, int(args[0]) ?? 1));
        by.tell('What do you wish to dupe?');
        by.pickThen((picked) => {
          const thing = picked?.thing;
          if (!thing) return by.tell('You can only dupe items.');
          const pack = by.pack;
          by.tell(`Duping ${amount}...`);
          let made = 0;
          for (let i = 0; i < amount; i++)
            if (engine.duplicate(thing, pack ?? { map: by.map, x: by.x, y: by.y, z: by.z })) made++;
          by.tell(made === amount ? 'Done.' : `Only ${made} could be made.`);
        });
      },
    });

    // [wipe: two corners clicked, and everything in between gone but players; [wipeitems and [wipenpcs for one or the other.
    for (const [name, what] of [
      ['wipe', 'both'],
      ['wipeitems', 'items'],
      ['wipenpcs', 'creatures'],
    ] as const) {
      command(name, {
        access: 'gm',
        help:
          what === 'both'
            ? 'deletes the items and creatures between two corners you click'
            : `deletes the ${what} between two corners you click`,
        run(by) {
          by.pickThen(
            (first) => {
              const a = spotOf(first);
              if (!a) return;
              by.pickThen(
                (second) => {
                  const b = spotOf(second);
                  if (!b) return;
                  // The corners are of one map: the first's, wherever they have gone since.
                  const map = a.map ?? by.map;
                  if ((b.map ?? by.map) !== map)
                    return by.tell('Both corners must be on the same map.');
                  const [x1, x2] = [Math.min(a.x, b.x), Math.max(a.x, b.x)];
                  const [y1, y2] = [Math.min(a.y, b.y), Math.max(a.y, b.y)];
                  if ((x2 - x1 + 1) * (y2 - y1 + 1) > 128 * 128)
                    return by.tell('That is too large an area to wipe at once.');
                  let items = 0;
                  let creatures = 0;
                  for (let x = x1; x <= x2; x++) {
                    for (let y = y1; y <= y2; y++) {
                      const spot = { map, x, y };
                      if (what !== 'creatures')
                        for (const thing of shard.thingsAt(spot))
                          if (!thing.fixed) (thing.remove(), items++);
                      if (what !== 'items')
                        for (const one of shard.at(spot))
                          if (!one.isPlayer) (engine.remove(one), creatures++);
                    }
                  }
                  by.tell(`Wiped ${items} items and ${creatures} creatures.`);
                },
                'Target the second corner.',
                { ground: true },
              );
            },
            'Target the first corner.',
            { ground: true },
          );
        },
      });
    }

    /** A property of someone or something, as [get reads it: its own short list, then any [props shows, by name or label. */
    const readProp = (one: Being | Thing, key: string): string | number | boolean | undefined => {
      if ('isPlayer' in one) {
        const prop = propOf(BEING_PROPS, key);
        if (prop) return prop.get(one);
        if (key === 'kind') return one.kind;
      } else {
        const prop = propOf(THING_PROPS, key);
        if (prop) return prop.get(one);
        if (key === 'kind') return one.kind ?? '';
      }
      return described(one, key)?.value;
    };
    /** Sets a property of someone or something, as [set does: why not, or nothing when it was set. */
    const setProp = (one: Being | Thing, key: string, value: string): string | undefined => {
      const being = 'isPlayer' in one ? one : undefined;
      const prop = being ? propOf(BEING_PROPS, key) : propOf(THING_PROPS, key);
      if (prop?.set)
        return being
          ? (prop as BeingProp).set!(being, value)
          : (prop as ThingProp).set!(one as Thing, value);
      const line = described(one, key);
      const props = use<Props>('props');
      // A skill may be set whether it is shown (they have some of it) or not.
      const name = line?.set ? line.name : being && key.startsWith('skill.') ? key : undefined;
      if (!name || !props) return `That has no property "${key}" that can be set here.`;
      return props.set(one.serial, name, value);
    };
    /** Asks staff to click someone or something theirs to act on, and runs `then` on it. */
    const onAnything = (
      by: Being,
      prompt: string | undefined,
      then: (one: Being | Thing) => void,
    ): void =>
      aim(
        by,
        (picked) => {
          const who = picked?.being;
          const thing = picked?.thing;
          if (!who && !thing) return say(by, 'Click someone or something.');
          if ((who && !outranks(by, who)) || (thing && !mayTouch(by, thing)))
            return say(by, NO_ACCESS);
          then((who ?? thing)!);
        },
        prompt,
      );

    forOne(
      'get',
      {
        access: 'gm',
        usage: 'get <property>',
        help: `shows a property of someone or something you click: any [props shows ("resists.fire", "skill.magery"), as for a mobile ${Object.keys(BEING_PROPS).join(', ')}; for an item ${Object.keys(THING_PROPS).join(', ')}`,
        run(by, args) {
          const key = args.join(' ').trim().toLowerCase();
          if (!key) return say(by, 'Usage: [get <property>');
          onAnything(by, undefined, (one) => {
            const value = readProp(one, key);
            if (value === undefined)
              return say(by, `That has no property "${key}" that can be read here.`);
            const own = 'isPlayer' in one ? propOf(BEING_PROPS, key) : propOf(THING_PROPS, key);
            const line = own ? undefined : described(one, key);
            say(by, `${line?.name ?? key} = ${line ? value || 'nothing' : value}`);
          });
        },
      },
      ANYONE,
    );

    forOne(
      'set',
      {
        access: 'gm',
        usage: 'set <property> <value>',
        help: 'sets a property of someone or something you click: of those [props offers to set ("skill.magery 90")',
        run(by, args) {
          const key = (args[0] ?? '').toLowerCase();
          const value = args.slice(1).join(' ').trim();
          if (!key || !value) return say(by, 'Usage: [set <property> <value>');
          onAnything(by, undefined, (one) =>
            say(by, setProp(one, key, value) ?? 'Property has been set.'),
          );
        },
      },
      ANYONE,
    );

    for (const word of ['increase', 'inc']) {
      forOne(
        word,
        {
          access: 'gm',
          usage: `${word} <property> <by> [<property> <by> ...]`,
          help: 'raises (or with a minus, lowers) number properties of someone or something you click: [area inc z 5',
          run(by, args) {
            const pairs: [string, number][] = [];
            for (let i = 0; i < args.length; i += 2) {
              const step = int(args[i + 1]);
              if (step === undefined) {
                pairs.length = 0;
                break;
              }
              pairs.push([args[i]!.toLowerCase(), step]);
            }
            if (pairs.length === 0)
              return say(by, `Usage: [${word} <property> <by> [<property> <by> ...]`);
            onAnything(by, 'Whose properties do you wish to raise?', (one) => {
              for (const [key, step] of pairs) {
                const had = readProp(one, key);
                const now = typeof had === 'number' ? had : int(String(had ?? ''));
                if (now === undefined) return say(by, `"${key}" is not a number property here.`);
                const problem = setProp(one, key, String(now + step));
                if (problem) return say(by, problem);
              }
              say(by, 'Properties have been raised.');
            });
          },
        },
        ANYONE,
      );
    }

    for (const word of ['kind', 'gettype']) {
      forOne(
        word,
        {
          access: 'gm',
          help: 'says what someone or something you click is: its kind, or the plain item it is',
          run(by) {
            onAnything(by, 'What do you wish to know the kind of?', (one) => {
              if ('isPlayer' in one)
                return say(
                  by,
                  one.isPlayer ? `${one.name} is a player.` : `That is a ${one.kind}.`,
                );
              const plain = `item ${one.graphic}, ${one.clientName}`;
              say(by, one.kind ? `That is ${one.kind} (${plain}).` : `That is a plain ${plain}.`);
            });
          },
        },
        ANYONE,
      );
    }

    for (const word of ['addtopack', 'addtocont']) {
      forOne(
        word,
        {
          access: 'gm',
          usage: `${word} <item id or name> [amount]`,
          help: 'makes an item in the pack of someone you click, or in a container: [everyone addtopack gift box, [contained addtopack ...',
          run(by, args) {
            const making = whatOf(args);
            if (!making) return say(by, `Usage: [${word} <item id or name> [amount]`);
            onAnything(by, 'Where shall it go? Click someone, or a container.', (one) => {
              if ('isPlayer' in one) {
                if (!one.pack) return say(by, 'They have no pack.');
                return say(
                  by,
                  one.give(making.what, making.amount)
                    ? `Added ${making.label} to ${one.isPlayer ? `${one.name}'s` : 'its'} pack.`
                    : 'That could not be put there.',
                );
              }
              if (!one.isContainer) return say(by, 'That is not a container.');
              say(
                by,
                one.add(making.what, making.amount)
                  ? `Added ${making.label}.`
                  : 'That could not be put there.',
              );
            });
          },
        },
        ['players', 'creatures', 'things'],
      );
    }

    forOne(
      'bringtopack',
      {
        access: 'gm',
        help: 'puts something you click in your pack: [area bringtopack where item kind is "moonstone"',
        run(by) {
          onAnything(by, 'What do you wish to bring to your pack?', (one) => {
            if ('isPlayer' in one) return say(by, 'That is not an item.');
            const pack = by.pack;
            if (!pack) return say(by, 'You have no pack.');
            if (one.serial === pack.serial || pack.isWithin(one))
              return say(by, 'That cannot go in your pack.');
            say(by, one.putIn(pack) ? 'Brought to your pack.' : 'That cannot go in your pack.');
          });
        },
      },
      ['things'],
    );

    command('shutdown', {
      access: 'admin',
      help: 'saves the world and stops the server',
      async run(by) {
        await engine.save();
        shard.broadcast(`The server is shutting down, by ${by.name}.`, BROADCAST_HUE);
        if (!engine.shutdown())
          by.tell('This server was not started in a way that lets it be stopped from the game.');
      },
    });

    // [skill sets one of one's own skills; [setskill one of someone clicked. Either is held to the most that one may
    // have of the skill: 100, what a scroll of power has raised it to, or a creature's 250.
    for (const [word, own] of [
      ['skill', true],
      ['setskill', false],
    ] as const) {
      const script: CommandScript = {
        access: 'gm',
        usage: `${word} <number or name> <points>`,
        help: own ? 'sets one of your skills' : 'sets a skill of someone you click',
        run(by, args) {
          const names = engine.skillNames();
          // The skill is every word before the points: its number, or its name as the client
          // has it in any case and with or without its spaces ("camping", "animal taming",
          // "animaltaming"), or one of the server's short names ("evaluatingintelligence").
          const asked = args.slice(0, -1).join(' ');
          const plain = (text: string): string => text.toLowerCase().replace(/\s+/g, '');
          const byName = (): number | undefined => {
            if (plain(asked) === '') return undefined;
            // The client's skill list writes "Bowcraft/Fletching" where the server has "Bowcraft and Fletching".
            const full = names.findIndex(
              (one) =>
                plain(one) === plain(asked) || plain(one.replace(' and ', '/')) === plain(asked),
            );
            if (full >= 0) return full;
            // Clients of The Second Age name two skills by their older names.
            const older = OLDER_SKILL_NAMES[plain(asked)];
            if (older !== undefined) return names.indexOf(older);
            return Object.entries(engine.shortSkillNames()).find(
              ([key]) => plain(key) === plain(asked),
            )?.[1];
          };
          const id = int(asked) ?? byName();
          const points = Number(args.at(-1));
          const name = id === undefined ? undefined : names[id];
          if (id === undefined || name === undefined || !(points >= 0 && points <= 250))
            return say(
              by,
              `Usage: [${word} <skill's number 0-${names.length - 1} or name, such as camping or animal taming> <points>`,
            );
          const set = (who: Being): void => {
            who.setSkill(name, points);
            const now = who.baseSkill(name);
            say(
              by,
              now === points
                ? `Skill ${id} set to ${points}.`
                : `Skill ${id} set to ${now}, the most they may have of it.`,
            );
          };
          if (own) set(by);
          else onSomeone(by, 'Whose skill do you wish to set?', set);
        },
      };
      if (own) command(word, script);
      else forOne(word, script, BEINGS);
    }

    command('house', {
      access: 'admin',
      usage: 'house <multi number> [name]',
      help: 'builds a house just north of you, owned by you',
      run(by, args) {
        const multi = int(args[0]);
        const built =
          multi === undefined
            ? undefined
            : use<Houses>('houses')?.build(
                by,
                multi,
                args.slice(1).join(' ') || `${by.name}'s house`,
              );
        by.tell(
          built
            ? built.text
            : 'Usage: [house <multi number> [name]. Small houses are 0x64 to 0x73.',
        );
      },
    });

    command('demolish', {
      access: 'admin',
      help: 'removes the house you are standing in or next to',
      run(by) {
        const gone = use<Houses>('houses')?.demolishNear(by);
        by.tell(gone === undefined ? 'There is no house here.' : `Demolished "${gone}".`);
      },
    });

    command('houses', {
      access: 'gm',
      help: 'lists houses on this map',
      run(by) {
        const list = engine.houses(by.map);
        if (list.length === 0) return by.tell('There are no houses on this map.');
        for (const h of list)
          by.tell(`"${h.name}" at ${h.x}, ${h.y} (multi ${h.multi}, owner ${h.owner ?? 'nobody'})`);
      },
    });

    command('save', {
      access: 'admin',
      help: 'writes changes to the world database now',
      async run(by) {
        by.tell(`Saved (${(await engine.save()).toFixed(1)} ms).`);
      },
    });

    command('stats', {
      access: 'gm',
      help: 'shows server load',
      run(by) {
        const now = engine.load();
        by.tell(
          `${now.players} players, ${now.creatures} creatures, ${now.items} items, ${now.spawners} spawners.`,
        );
        by.tell(
          `Tick ${now.tickMs.toFixed(2)} ms (worst ${now.worstTickMs.toFixed(2)}), ${now.missedTicks} missed.`,
        );
        by.tell(
          `Save ${now.saveMs.toFixed(1)} ms (worst ${now.worstSaveMs.toFixed(1)}), ${now.rowsSaved} rows written.`,
        );
      },
    });
  },
  'The commands staff type in the game.',
);
