import {
  system,
  type Being,
  type CommandScript,
  type Picked,
  type Spot,
  type Thing,
} from '@uojs/server/scripting';
import type { Houses } from './housing/houses.ts';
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
import type { Props } from './props.ts';
import {
  dataTable,
  live,
  previews,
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
 * a town or a player by name), [tele, [move, [who, [get and [set (a short list
 * of properties, not every one) and [props (the same list in a window, each
 * set from it), [skill and [setskill, [self, [multi, [area and [everyone (a
 * command that is done to one clicked, done to oneself, to each clicked in
 * turn, to everyone between two corners, or to every player in the game),
 * [kill and [res (on one clicked, or
 * all around with a range), [hide and [unhide, [freeze and [unfreeze, [squelch
 * and [unsquelch, [kick, [ban, [firewall, [tell, [bc, [sm, [delete, [dupe,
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

export default system(
  'staff',
  ({ engine, shard, command, help, use, forbid }) => {
    /** Whether staff may do something to someone: themselves, or one of a lower rank. */
    const outranks = (by: Being, who: Being): boolean => who.is(by) || by.staffRank > who.staffRank;
    /** Whether a thing is staff's to act on: what one of their own rank or higher carries or wears is not. */
    const mayTouch = (by: Being, thing: Thing): boolean => {
      const holder = thing.holder;
      return !holder || outranks(by, holder);
    };
    /** Whether staff may know someone is in the game: one hidden who outranks them is not theirs to find. */
    const mayFind = (by: Being, who: Being): boolean =>
      who.is(by) || !who.hidden || by.staffRank >= who.staffRank;
    const NO_ACCESS = 'You do not have the required access level to do this.';
    /** One of what [props shows of someone or something, by its name or what it is called there, in any case. */
    const described = (of: Being | Thing | undefined, key: string): PropLine | undefined =>
      of
        ? use<Props>('props')
            ?.describe(of.serial)
            ?.groups.flatMap((group) => group.lines)
            .find((one) => one.name.toLowerCase() === key || one.label.toLowerCase() === key)
        : undefined;

    // ---- a command done to many: [self, [multi, [area, [everyone --------------------------------

    /** The commands that are done to one clicked, which may be done to many: by name. */
    const forOnes = new Map<string, CommandScript>();
    const forOne = (name: string, script: CommandScript): void => {
      forOnes.set(name, script);
      command(name, script);
    };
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
    /** The command named after [self, [multi, [area or [everyone, and what follows it. A range after [kill or [res is not for these. */
    const named = (
      by: Being,
      word: string,
      args: readonly string[],
    ): { script: CommandScript; rest: string[] } | undefined => {
      const name = (args[0] ?? '').toLowerCase();
      const script = forOnes.get(name);
      if (!script) {
        by.tell(`Usage: [${word} <command>, one of: ${[...forOnes.keys()].join(', ')}`);
        return undefined;
      }
      return { script, rest: name === 'kill' || name === 'res' ? [] : args.slice(1) };
    };
    /** Does a command to each of many, and tells what came of it once: each line, and how often where more than once. */
    function toEach(
      by: Being,
      script: CommandScript,
      rest: string[],
      whom: readonly Being[],
    ): void {
      const lines = new Map<string, number>();
      gathered.set(by.serial, lines);
      try {
        for (const being of whom) {
          said.set(by.serial, { being });
          void script.run(by, rest);
        }
      } finally {
        said.delete(by.serial);
        gathered.delete(by.serial);
      }
      if (whom.length === 0) return by.tell('There is nobody to do that to.');
      for (const [words, times] of lines) by.tell(times > 1 ? `${words} (${times} times)` : words);
    }

    command('self', {
      access: 'gm',
      usage: 'self <command>',
      help: 'does to you a command that is done to one clicked: [self res, [self set str 100',
      run(by, args) {
        const found = named(by, 'self', args);
        if (found) toEach(by, found.script, found.rest, [by]);
      },
    });

    command('multi', {
      access: 'gm',
      usage: 'multi <command>',
      help: 'asks again after each click, until you press Escape: [multi kill',
      run(by, args) {
        const found = named(by, 'multi', args);
        if (!found) return;
        const ask = (): void => {
          again.set(by.serial, ask);
          try {
            void found.script.run(by, found.rest);
          } finally {
            again.delete(by.serial);
          }
        };
        ask();
      },
    });

    command('area', {
      access: 'gm',
      usage: 'area <command>',
      help: 'does a command to everyone between two corners you click, but you: [area freeze',
      run(by, args) {
        const found = named(by, 'area', args);
        if (!found) return;
        by.pickThen(
          (first) => {
            const a = spotOf(first);
            if (!a) return;
            by.pickThen(
              (second) => {
                const b = spotOf(second);
                if (!b) return;
                const map = a.map ?? by.map;
                if ((b.map ?? by.map) !== map)
                  return by.tell('Both corners must be on the same map.');
                const [x1, x2] = [Math.min(a.x, b.x), Math.max(a.x, b.x)];
                const [y1, y2] = [Math.min(a.y, b.y), Math.max(a.y, b.y)];
                if ((x2 - x1 + 1) * (y2 - y1 + 1) > 128 * 128)
                  return by.tell('That is too large an area to do that in at once.');
                const whom: Being[] = [];
                for (let x = x1; x <= x2; x++)
                  for (let y = y1; y <= y2; y++)
                    for (const one of shard.at({ map, x, y })) if (!one.is(by)) whom.push(one);
                toEach(by, found.script, found.rest, whom);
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

    // Called "everyone" where the game's staff say "online": a shard's own system may want that word for the players' "who is on".
    command('everyone', {
      access: 'gm',
      usage: 'everyone <command>',
      help: 'does a command to every player in the game but you: [everyone tell The shard restarts soon.',
      run(by, args) {
        const found = named(by, 'everyone', args);
        if (!found) return;
        toEach(
          by,
          found.script,
          found.rest,
          shard.players().filter((one) => one.connected && !one.is(by)),
        );
      },
    });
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
    const puff = (who: Being): void =>
      engine.soundAt({ map: who.map, x: who.x, y: who.y, z: who.z }, 0x228);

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

    command('tele', {
      access: 'gm',
      help: 'takes you to where you click',
      run(by) {
        by.pickThen(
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
    });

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

    command('go', {
      access: 'gm',
      usage: 'go <x> <y> [z] [map] | go <city> [map] | go <player>',
      help: 'moves you there; name a map (felucca, trammel, ilshenar, malas, tokuno, ter mur) to go to another',
      run(by, args) {
        // The shard's maps, by name without spaces: one that is not there is read as the first, so a name met again is no map.
        const maps = new Map<string, number>();
        for (let id = 0; id < 6; id++) {
          const name = engine.mapName(id).toLowerCase().replaceAll(' ', '');
          if (!maps.has(name)) maps.set(name, id);
        }
        // A map named at the end, in one word or two ("ter mur").
        let words = args;
        let map: number | undefined;
        for (const take of [2, 1]) {
          if (words.length <= take) continue;
          const named = maps.get(words.slice(-take).join('').toLowerCase());
          if (named !== undefined) {
            map = named;
            words = words.slice(0, -take);
            break;
          }
        }
        const x = int(words[0]);
        const y = int(words[1]);
        if (x !== undefined && y !== undefined) {
          const z = int(words[2]);
          const to = { map: map ?? by.map, x, y, ...(z === undefined ? {} : { z }) };
          if (!engine.teleport(by, to)) by.tell('That is off the map.');
          return;
        }
        const wanted = words.join(' ').toLowerCase();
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
        by.tell(
          `Usage: [go <x> <y> [z] [map], a player's name, or a town and a map: ${[
            ...new Set(engine.cities().map((c) => c.name)),
          ].join(', ')}`,
        );
      },
    });

    command('add', {
      access: 'gm',
      usage: 'add <item id or name> [amount]',
      help: 'makes an item in your pack: by number, or by name ("wand of frost", "black pearl 20")',
      run(by, args) {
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
          if (short === undefined) return by.tell('Usage: [add <item id or name> [amount]');
        }
        if (number === undefined || number < 1 || number > 0xffff)
          return by.tell('Usage: [add <item id or name> [amount]');
        const amount = engine.stacks(number) ? Math.min(60000, Math.max(1, int(args[1]) ?? 1)) : 1;
        const made = make(number, amount);
        by.tell(
          made
            ? `Made item ${hex(number)}${amount > 1 ? ` x${amount}` : ''} (serial ${hex(made.serial)}).`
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
          by.tell(
            `Placed ${hex(graphic)} as scenery (serial ${hex(made.serial)}). [clear removes it.`,
          );
      },
    });

    command('spawn', {
      access: 'gm',
      usage: 'spawn <creature> [count]',
      help: 'makes creatures beside you, saved with the world as any creature is',
      run(by, args) {
        const kind = (args[0] ?? '').toLowerCase();
        if (!engine.creatureKinds().includes(kind))
          return by.tell('Unknown creature. See [help for some names.');
        const count = Math.min(50, Math.max(1, int(args[1]) ?? 1));
        for (let i = 0; i < count; i++) engine.spawnAt(kind, by);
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

    command('setspawner', {
      access: 'gm',
      usage:
        'setspawner <id> [creature=<kind>] [count=<1-50>] [range=<0-300>] [respawn=<seconds>] [here]',
      help: 'changes a spawner, keeping its number: what it keeps, how many, how far, how soon, or (here) moves it to you',
      run(by, args) {
        const id = int(args[0]);
        const was = id === undefined ? undefined : engine.spawner(id);
        if (id === undefined || !was) return by.tell('No spawner with that id. See [spawners.');
        const change: Parameters<typeof engine.changeSpawner>[1] = {};
        for (const word of args.slice(1)) {
          const [key, value] = word.toLowerCase().split('=');
          const n = int(value);
          if (key === 'here') Object.assign(change, { map: by.map, x: by.x, y: by.y, z: by.z });
          else if ((key === 'creature' || key === 'kind') && value) {
            if (!engine.creatureKinds().includes(value))
              return by.tell(`There is no creature called "${value}".`);
            change.kind = value;
          } else if (key === 'count' && n !== undefined && n >= 1 && n <= 50) change.count = n;
          else if (key === 'range' && n !== undefined && n >= 0 && n <= 300) change.range = n;
          else if (key === 'respawn' && n !== undefined && n >= 1 && n <= 86400)
            change.respawnSeconds = n;
          else
            return by.tell(
              'Usage: [setspawner <id> [creature=<kind>] [count=<1-50>] [range=<0-300>] [respawn=<seconds>] [here]',
            );
        }
        if (Object.keys(change).length === 0)
          return by.tell(
            `Spawner ${id}: ${was.count} ${was.kind} at ${was.x}, ${was.y} (range ${was.range}, respawn ${was.respawnSeconds} s). Say what to change.`,
          );
        const now = engine.changeSpawner(id, change)!;
        by.tell(
          `Spawner ${id}: ${now.count} ${now.kind} within ${now.range} tiles, respawning after ${now.respawnSeconds} s.`,
        );
      },
    });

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

    forOne('res', {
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
    });

    forOne('kill', {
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
    });

    for (const [name, hiding] of [
      ['hide', true],
      ['unhide', false],
    ] as const) {
      forOne(name, {
        access: 'gm',
        help: hiding
          ? 'makes someone you click disappear in a puff of smoke'
          : 'makes someone you click appear in a puff of smoke',
        run(by) {
          onSomeone(
            by,
            hiding ? 'Whom do you wish to hide?' : 'Whom do you wish to reveal?',
            (who) => {
              puff(who);
              if (hiding) who.hide();
              else who.reveal();
              say(by, hiding ? 'They have been hidden.' : 'They have been revealed.');
            },
          );
        },
      });
    }

    for (const [name, on] of [
      ['freeze', true],
      ['unfreeze', false],
    ] as const) {
      forOne(name, {
        access: 'gm',
        help: on
          ? 'holds someone you click where they stand: they cannot step or cast until unfrozen (not saved)'
          : 'lets someone you click move again',
        run(by) {
          onSomeone(
            by,
            on ? 'Whom do you wish to freeze?' : 'Whom do you wish to unfreeze?',
            (who) => {
              who.setFrozen(on);
              say(by, on ? `${who.name} is frozen.` : `${who.name} may move again.`);
              shard.emit(on ? 'frozen' : 'unfrozen', {
                serial: who.serial,
                name: who.name,
                by: by.name,
              });
            },
          );
        },
      });
    }

    for (const [name, on] of [
      ['squelch', true],
      ['unsquelch', false],
    ] as const) {
      forOne(name, {
        access: 'gm',
        help: on
          ? 'stops a player you click speaking aloud, until unsquelched (it is saved)'
          : 'lets a player you click speak again',
        run(by) {
          onSomeone(
            by,
            on ? 'Whom do you wish to squelch?' : 'Whom do you wish to unsquelch?',
            (who) => {
              who.save('squelched', on || undefined);
              say(by, on ? `${who.name} is squelched.` : `${who.name} may speak again.`);
              shard.emit(on ? 'squelched' : 'unsquelched', {
                serial: who.serial,
                name: who.name,
                by: by.name,
              });
            },
            true,
          );
        },
      });
    }
    // Squelched: their words go nowhere.
    forbid('speak', (by) =>
      by.isPlayer && by.saved['squelched'] === true
        ? 'You can not say anything, you have been muted.'
        : undefined,
    );

    forOne('kick', {
      access: 'gm',
      help: 'disconnects a player you click',
      run(by) {
        onSomeone(
          by,
          'Whom do you wish to kick?',
          (who) => {
            if (who.is(by)) return say(by, 'You do not have the required access level to do this.');
            if (!who.connected) return say(by, 'They are not online.');
            who.say("I've been kicked!");
            who.logOut();
            say(by, 'They have been kicked.');
          },
          true,
        );
      },
    });

    command('ban', {
      access: 'admin',
      help: 'bans the account of a player you click, and disconnects them',
      run(by) {
        onSomeone(
          by,
          'Whom do you wish to ban?',
          (who) => {
            if (who.is(by)) return by.tell('You do not have the required access level to do this.');
            if (!who.connected || !who.account) return by.tell('They are not online.');
            // Where the shard shares its accounts with others, the ban is made on the login service, for all of them.
            void engine.banAccount(who.account, true).then(
              () => {
                who.say("I've been banned!");
                who.logOut();
                by.tell(
                  `They have been banned. The ban is lifted from the admin panel's Accounts page.`,
                );
              },
              (error: unknown) =>
                by.tell(
                  `They could not be banned: ${error instanceof Error ? error.message : String(error)}`,
                ),
            );
          },
          true,
        );
      },
    });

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

    forOne('tell', {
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
    });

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
      forOne(name, {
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
      });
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

    forOne('get', {
      access: 'gm',
      usage: 'get <property>',
      help: `shows a property of someone or something you click: any [props shows ("resists.fire", "skill.magery"), as for a mobile ${Object.keys(BEING_PROPS).join(', ')}; for an item ${Object.keys(THING_PROPS).join(', ')}`,
      run(by, args) {
        const key = args.join(' ').trim().toLowerCase();
        if (!key) return say(by, 'Usage: [get <property>');
        aim(by, (picked) => {
          const who = picked?.being;
          const thing = picked?.thing;
          if ((who && !outranks(by, who)) || (thing && !mayTouch(by, thing)))
            return say(by, NO_ACCESS);
          const prop = who
            ? propOf(BEING_PROPS, key)
            : thing
              ? propOf(THING_PROPS, key)
              : undefined;
          if (!prop) {
            // Any of what [props shows, by its name or what it is called there.
            const one = described(who ?? thing, key);
            if (!one) return say(by, `That has no property "${key}" that can be read here.`);
            return say(by, `${one.name} = ${one.value || 'nothing'}`);
          }
          say(
            by,
            `${key} = ${who ? (prop as BeingProp).get(who) : (prop as ThingProp).get(thing!)}`,
          );
        });
      },
    });

    forOne('set', {
      access: 'gm',
      usage: 'set <property> <value>',
      help: 'sets a property of someone or something you click: of those [props offers to set ("skill.magery 90")',
      run(by, args) {
        const key = (args[0] ?? '').toLowerCase();
        const value = args.slice(1).join(' ').trim();
        if (!key || !value) return say(by, 'Usage: [set <property> <value>');
        aim(by, (picked) => {
          const who = picked?.being;
          const thing = picked?.thing;
          if ((who && !outranks(by, who)) || (thing && !mayTouch(by, thing)))
            return say(by, NO_ACCESS);
          const prop = who
            ? propOf(BEING_PROPS, key)
            : thing
              ? propOf(THING_PROPS, key)
              : undefined;
          if (!prop?.set) {
            const one = described(who ?? thing, key);
            const props = use<Props>('props');
            // A skill may be set whether it is shown (they have some of it) or not.
            const name = one?.set ? one.name : who && key.startsWith('skill.') ? key : undefined;
            if (!name || !props)
              return say(by, `That has no property "${key}" that can be set here.`);
            return say(
              by,
              props.set((who ?? thing)!.serial, name, value) ?? 'Property has been set.',
            );
          }
          const problem = who
            ? (prop as BeingProp).set!(who, value)
            : (prop as ThingProp).set!(thing!, value);
          say(by, problem ?? 'Property has been set.');
        });
      },
    });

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
      (own ? command : forOne)(word, {
        access: 'gm',
        usage: `${word} <number or name> <points>`,
        help: own ? 'sets one of your skills' : 'sets a skill of someone you click',
        run(by, args) {
          const names = engine.skillNames();
          const short = engine.shortSkillNames();
          const id = int(args[0]) ?? short[args[0] ?? ''];
          const points = Number(args[1]);
          const name = id === undefined ? undefined : names[id];
          if (id === undefined || name === undefined || !(points >= 0 && points <= 250))
            return say(
              by,
              `Usage: [${word} <number 0-${names.length - 1} or one of ${Object.keys(short).join(', ')}> <points>`,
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
      });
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
          by.tell(
            `"${h.name}" at ${h.x}, ${h.y} (multi ${hex(h.multi)}, owner ${h.owner ?? 'nobody'})`,
          );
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
