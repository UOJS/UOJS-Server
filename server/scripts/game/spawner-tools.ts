import {
  SPAWNER_LIMITS,
  checkSpawnerSpec,
  spawnersNear,
  system,
  type Being,
  type SpawnEntry,
  type SpawnerSpec,
  type Spot,
} from '@uojs/server/scripting';
import type { SpawnerStatus } from './creatures/_spawning.ts';
import { hex, int } from './_props.ts';
import {
  askThen,
  button,
  column,
  confirmThen,
  dataTable,
  divider,
  live,
  lookImage,
  pickFromThen,
  previews,
  row,
  text,
  window,
  windowKind,
  type Child,
  type Laid,
  type Node,
} from './_ui/index.ts';

/**
 * The staff's tools for spawners in the game, beside [spawner, [spawners
 * and [delspawner (staff.ts):
 *
 * - [spawneredit [id]: a spawner in a window of its own. Its name, where it
 *   is and what it is doing now across the top; down the side its pages:
 *   what it makes (its entries, each opened to be changed, or its spawn
 *   group), how it refills, where it places, when it spawns, and its tools
 *   (respawn, go there, bring it here, show its area, on and off, delete).
 *   Every change is checked as the panel's and the API's are, and refused
 *   with the reason where it will not do. Watch draws it again every few
 *   seconds. With no number, the nearest spawner within 12 tiles, or a
 *   cursor to click where one places or near it. Save as a group makes a
 *   spawn group of what it makes, and can have it use the group.
 * - [spawngroup [name]: the spawn groups in a window, each opened to change
 *   its entries as a spawner's are, its notes, or to delete it while unused.
 * - [setspawner <id> key=value...: a spawner changed by words, its record and
 *   the spec's plainer keys, each checked as the window's lines are.
 * - [spawnerfind <words>: the spawners whose name, notes, tags, kinds, group
 *   or source has the words, in a list to open or go to.
 * - [spawnergo <id>, [respawn <id | here>, [spawneron <id>, [spawneroff <id>.
 * - [spawnershow [range]: the spawners near, with how far each is, and their
 *   areas marked for a while by sparkles only the one who asked sees.
 *
 * Game masters and administrators may look and change, as on the panel and
 * in the staff tool, and as [setspawner may.
 */

/** A spawner in a window of its own, and lists of spawners: windows of their own. */
const SPAWNER_WINDOW = windowKind(0x5320, import.meta.url, 'spawner');
const SPAWNER_LIST_WINDOW = windowKind(0x5321, import.meta.url, 'spawner list');
const SPAWN_GROUP_WINDOW = windowKind(0x5322, import.meta.url, 'spawn group');

/** How near a spawner must be to be the one [spawneredit and [respawn here mean. */
const NEAR = 12;
/** How often Watch draws the window again, in seconds. */
const WATCH_SECONDS = 3;
/** How long [spawnershow marks the areas, and how often it marks them again. */
const SHOW_SECONDS = 30;
const SHOW_EVERY = 3;
/** The most spawners [spawnershow marks at once, nearest first, and the marks round each area. */
const SHOW_MOST = 10;
const MARKS_ROUND = 28;
/** The most spawners a list shows. */
const LIST_MOST = 500;

/** The art of the marks: a column of fire where the spawner stands, sparkles round its area. */
const MARK_SPAWNER = 0x3709;
const MARK_AREA = 0x376a;

// ---- what is shown --------------------------------------------------------------------------

/** A spawner as the engine lists it. */
export interface SpawnerRow {
  id: number;
  kind: string;
  count: number;
  map: number;
  x: number;
  y: number;
  z: number;
  range: number;
  respawnSeconds: number;
  spec?: SpawnerSpec;
}

/** Everything the window shows of a spawner. */
export interface SpawnerView {
  spawner: SpawnerRow;
  /** Where it is, in words: "Felucca 1496, 1628, 0". */
  where: string;
  status?: SpawnerStatus;
  /** Its spawn group's entries, where it has a group (nothing if there is no such group now). */
  groupEntries?: readonly SpawnEntry[];
  /** Whether the one looking may change it. */
  mayChange: boolean;
}

/** The window's pages, down its side. */
export type SpawnerPage = 'make' | 'refill' | 'where' | 'when' | 'tools';
export const SPAWNER_PAGES: readonly { key: SpawnerPage; title: string }[] = [
  { key: 'make', title: 'What it makes' },
  { key: 'refill', title: 'Refill' },
  { key: 'where', title: 'Where' },
  { key: 'when', title: 'When' },
  { key: 'tools', title: 'Tools' },
];

/** What the window shows: which spawner, which page, which entry opened, the table's page, and whether it is watched. */
export interface SpawnerEditState {
  id: number;
  page: SpawnerPage;
  /** An entry of what it makes, opened to be changed, by its place. */
  entry?: number;
  table: number;
  watch: boolean;
}

export type SpawnerTool = 'respawn' | 'go' | 'bring' | 'show' | 'toggle' | 'delete';

export type SpawnerPress =
  | { page: SpawnerPage }
  | { table: number }
  | { set: string }
  | { entry: number }
  | { up: true }
  | { add: true }
  | { remove: number }
  | { group: true }
  | { saveGroup: true }
  | { corners: true }
  | { refresh: true }
  | { watch: true }
  | { tool: SpawnerTool };

/** One line of a page: what it is, what it is now, and how it is changed (typed, or chosen from a few). */
export interface SpawnerField {
  key: string;
  label: string;
  value: string;
  /** What to type, where it is typed: "a number from 1 to 200". */
  ask?: string;
  /** What the box is filled in with: what it is now, as it would be typed. */
  typed?: string;
  /** Chosen from these, in place of typed. */
  choose?: readonly string[];
}

const L = SPAWNER_LIMITS;

/** A number of seconds in words: "45 s", "2 min 30 s", "3 h 10 min". */
export function inWords(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  if (s < 60) return `${s} s`;
  if (s < 3600) return `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60} s` : ''}`;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h < 48) return `${h} h${m ? ` ${m} min` : ''}`;
  return `${Math.floor(h / 24)} d${h % 24 ? ` ${h % 24} h` : ''}`;
}

/** Minutes of the day as a clock says them: "20:00". */
const clock = (minutes: number): string =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

/** What a spawner makes as it acts: its group's, its own entries, or its one kind. */
export function entriesOf(view: Pick<SpawnerView, 'spawner' | 'groupEntries'>): SpawnEntry[] {
  const spec = view.spawner.spec;
  if (spec?.group) return [...(view.groupEntries ?? [])];
  if (spec?.entries && spec.entries.length > 0) return spec.entries;
  return [{ kind: view.spawner.kind }];
}

/** Its own entries to change: those it says, or its one kind as one. */
const ownEntries = (spawner: SpawnerRow): SpawnEntry[] =>
  spawner.spec?.entries && spawner.spec.entries.length > 0
    ? spawner.spec.entries.map((one) => ({ ...one }))
    : [{ kind: spawner.kind }];

/** An entry's share of the picks, among those not off: "75%". */
function shareOf(entries: readonly SpawnEntry[], one: SpawnEntry): string {
  if (one.off) return 'off';
  const all = entries.filter((e) => !e.off).reduce((n, e) => n + (e.weight ?? 1), 0);
  return all > 0 ? `${Math.round(((one.weight ?? 1) / all) * 100)}%` : '0%';
}

/** What an entry is called in a line: "orc", "item 0x0eed". */
const entryName = (one: SpawnEntry): string => `${one.item ? 'item ' : ''}${one.kind}`;

/** How an entry looks, beside its kind: its hue, name and title. */
function looksOf(one: SpawnEntry): string {
  const parts = [
    one.name && `"${one.name}"`,
    one.title && `${one.title}`,
    one.hue !== undefined && `hue ${one.hue}`,
    one.pack && `pack ${one.pack}`,
    one.stage !== undefined && `stage ${one.stage + 1}`,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(', ') : '—';
}

/** What a spawner makes, in a few words: its group, or its kinds. */
export function makesOf(spawner: SpawnerRow): string {
  const spec = spawner.spec;
  if (spec?.group) return `group "${spec.group}"`;
  const entries =
    spec?.entries && spec.entries.length > 0 ? spec.entries : [{ kind: spawner.kind }];
  return `${spawner.count} of ${entries.map(entryName).join(', ')}`;
}

/** What it is doing now, in a line: its state, what it has out, its kills, its stage, how long it waits. */
export function statusLine(view: Pick<SpawnerView, 'status' | 'spawner'>): string {
  const status = view.status;
  if (!status) return 'Not known: the creatures system is not running.';
  return [
    status.state,
    `${status.alive} of ${view.spawner.count} out${status.items ? ` (${status.items} items)` : ''}`,
    `${status.kills} killed`,
    status.stage !== undefined &&
      `stage ${status.stage + 1} (${status.stageKills ?? 0} ${status.stageKills === 1 ? 'kill' : 'kills'})`,
    status.nextIn !== undefined && `next in ${inWords(status.nextIn)}`,
    status.coolsIn !== undefined && `cools in ${inWords(status.coolsIn)}`,
    status.endsIn !== undefined && `ends in ${inWords(status.endsIn)}`,
  ]
    .filter(Boolean)
    .join(' · ');
}

/** A spawner of stages' stages as they are typed: "10, 20 30 1" (kills, then minutes and the stage it falls back to). */
const stagesTyped = (spec: SpawnerSpec): string =>
  (spec.stages ?? [])
    .map((one) =>
      [
        one.kills,
        ...(one.resetMinutes ? [one.resetMinutes] : []),
        ...(one.resetMinutes && one.resetTo ? [one.resetTo + 1] : []),
      ].join(' '),
    )
    .join(', ');

const stagesInWords = (spec: SpawnerSpec): string =>
  (spec.stages ?? [])
    .map(
      (one, i) =>
        `${i + 1}: ${one.kills} ${one.kills === 1 ? 'kill' : 'kills'}${
          one.resetMinutes
            ? ` (back to ${(one.resetTo ?? 0) + 1} after ${one.resetMinutes} min)`
            : ''
        }`,
    )
    .join(', ') || 'none';

const rectsTyped = (spec: SpawnerSpec): string =>
  (spec.rects ?? []).map((r) => `${r.x1} ${r.y1} ${r.x2} ${r.y2}`).join('; ');

const hueWords = (hue: number | undefined, none: string): string =>
  hue === undefined ? none : `${hue} (${hex(hue)})`;

/** The lines of a page, or of an entry opened. */
export function fieldsOf(view: SpawnerView, page: SpawnerPage, entry?: number): SpawnerField[] {
  const s = view.spawner;
  const spec = s.spec ?? {};
  const seconds = (what: string, none?: string): string =>
    `${what} in seconds${none ? `; blank for ${none}` : ''}`;
  if (page === 'make' && entry !== undefined) {
    const entries = ownEntries(s);
    const one = entries[entry];
    if (!one) return [];
    const at = `entry.${entry}.`;
    return [
      {
        key: `${at}kind`,
        label: 'Kind',
        value: one.kind,
        typed: one.kind,
        ask: one.item
          ? "an item's kind or graphic, as 0x0eed"
          : "a creature's kind, as orc or skeleton",
      },
      {
        key: `${at}item`,
        label: 'An item',
        value: one.item ? 'yes' : 'no, a creature',
        choose: ['no', 'yes'],
      },
      {
        key: `${at}weight`,
        label: 'Weight',
        value: `${one.weight ?? 1} (${shareOf(entries, one)} of the picks)`,
        typed: String(one.weight ?? 1),
        ask: 'a number from 0 to 1000: its share of the picks; blank for 1',
      },
      {
        key: `${at}max`,
        label: 'Most at once',
        value: one.max === undefined ? `the spawner's ${s.count}` : String(one.max),
        typed: one.max === undefined ? '' : String(one.max),
        ask: `a number from 0 to ${L.count}; blank for the spawner's count`,
      },
      {
        key: `${at}hue`,
        label: 'Hue',
        value: hueWords(one.hue, "its kind's"),
        typed: one.hue === undefined ? '' : String(one.hue),
        ask: "a hue, as 1153 or 0x481; blank for its kind's",
      },
      {
        key: `${at}name`,
        label: 'Name',
        value: one.name ?? "its kind's",
        typed: one.name ?? '',
        ask: "a name; blank for its kind's",
      },
      !one.item && {
        key: `${at}title`,
        label: 'Title',
        value: one.title ?? 'none',
        typed: one.title ?? '',
        ask: 'a title, said after its name; blank for none',
      },
      {
        key: `${at}pack`,
        label: 'Pack',
        value: one.pack ? `pack ${one.pack}: comes with the others of it` : 'none: comes alone',
        typed: one.pack ? String(one.pack) : '',
        ask: 'a number from 1 to 100: entries of one pack come all together; blank for none',
      },
      spec.mode === 'stages' && {
        key: `${at}stage`,
        label: 'Stage',
        value: String((one.stage ?? 0) + 1),
        typed: String((one.stage ?? 0) + 1),
        ask: `the stage it comes in, from 1 to ${L.stages}`,
      },
      !one.item && {
        key: `${at}args`,
        label: 'Words for its script',
        value: one.args && one.args.length > 0 ? one.args.join(', ') : 'none',
        typed: (one.args ?? []).join(', '),
        ask: "words handed to the creature's script as it is made, a comma between them (an Eodon tribesman's tribe); blank for none",
      },
      {
        key: `${at}off`,
        label: 'Off',
        value: one.off ? 'yes: kept, but not made' : 'no',
        choose: ['no', 'yes'],
      },
    ].filter(Boolean) as SpawnerField[];
  }
  if (page === 'make')
    return [
      {
        key: 'group',
        label: 'Spawn group',
        value: spec.group ? `"${spec.group}"` : 'none: its own entries',
      },
    ];
  if (page === 'refill')
    return [
      {
        key: 'count',
        label: 'How many',
        value: `${s.count} at most, of everything it makes`,
        typed: String(s.count),
        ask: `a number from 1 to ${L.count}`,
      },
      {
        key: 'respawnSeconds',
        label: 'Respawn time',
        value: `${inWords(s.respawnSeconds)}${spec.minDelay !== undefined || spec.maxDelay !== undefined ? ' (its waits are said)' : ''}`,
        typed: String(s.respawnSeconds),
        ask: seconds('how long it waits when no least and most wait are said: from 1 to 86400'),
      },
      {
        key: 'minDelay',
        label: 'Least wait',
        value: spec.minDelay === undefined ? 'its respawn time' : inWords(spec.minDelay),
        typed: spec.minDelay === undefined ? '' : String(spec.minDelay),
        ask: seconds('the least it waits before making another', 'its respawn time'),
      },
      {
        key: 'maxDelay',
        label: 'Most wait',
        value: spec.maxDelay === undefined ? 'its respawn time' : inWords(spec.maxDelay),
        typed: spec.maxDelay === undefined ? '' : String(spec.maxDelay),
        ask: seconds('the most it waits before making another', 'its respawn time'),
      },
      {
        key: 'perSpawn',
        label: 'At once',
        value: `${spec.perSpawn ?? 1} each time it is due`,
        typed: String(spec.perSpawn ?? 1),
        ask: `how many it makes each time it is due, from 1 to ${L.perSpawn}`,
      },
      {
        key: 'mode',
        label: 'Mode',
        value:
          spec.mode === 'wave'
            ? 'wave: all at once, again when all are gone'
            : spec.mode === 'stages'
              ? 'stages: stage after stage, on kills'
              : 'steady: tops up as they fall',
        choose: ['steady', 'wave', 'stages'],
      },
      {
        key: 'stages',
        label: 'Stages',
        value: stagesInWords(spec),
        typed: stagesTyped(spec),
        ask: 'the kills each stage needs, a comma between stages; after the kills, the minutes unkilled before it falls back and the stage it falls back to (10, 20 30 1)',
      },
    ];
  if (page === 'where')
    return [
      { key: 'place', label: 'Place', value: view.where },
      {
        key: 'range',
        label: 'Range',
        value: `${s.range} tiles round it`,
        typed: String(s.range),
        ask: `a number from 0 to ${L.range}`,
      },
      {
        key: 'rects',
        label: 'Areas',
        value:
          spec.rects && spec.rects.length > 0
            ? spec.rects.map((r) => `${r.x1}, ${r.y1} to ${r.x2}, ${r.y2}`).join('; ')
            : 'the square of its range',
        typed: rectsTyped(spec),
        ask: "each rectangle's corners as x1 y1 x2 y2, a ; between them; blank for the square of its range",
      },
      {
        key: 'zMin',
        label: 'Lowest height',
        value: spec.zMin === undefined ? 'any' : String(spec.zMin),
        typed: spec.zMin === undefined ? '' : String(spec.zMin),
        ask: 'a height from -128 to 127; blank for any',
      },
      {
        key: 'zMax',
        label: 'Highest height',
        value: spec.zMax === undefined ? 'any' : String(spec.zMax),
        typed: spec.zMax === undefined ? '' : String(spec.zMax),
        ask: 'a height from -128 to 127; blank for any',
      },
      {
        key: 'surface',
        label: 'Surface',
        value: spec.surface ?? 'land',
        choose: ['land', 'water', 'both'],
      },
      {
        key: 'wander',
        label: 'Wander',
        value:
          spec.wander === undefined
            ? 'its range, from where each appeared'
            : `${spec.wander} tiles from the spawner`,
        typed: spec.wander === undefined ? '' : String(spec.wander),
        ask: `how far its creatures may go from the spawner, from 0 to ${L.range}; blank for its range from where each appeared`,
      },
      {
        key: 'packRange',
        label: 'Pack spread',
        value: `${spec.packRange ?? 2} tiles`,
        typed: String(spec.packRange ?? 2),
        ask: 'how near to one another a pack appears, from 0 to 20',
      },
    ];
  if (page === 'when') {
    const t = spec.trigger;
    return [
      {
        key: 'hours',
        label: 'Hours',
        value: spec.hours
          ? `${clock(spec.hours.from)} to ${clock(spec.hours.to)}, by the ${spec.hours.clock === 'game' ? "game's" : "shard's"} clock`
          : 'all day',
        typed: spec.hours
          ? `${clock(spec.hours.from)}-${clock(spec.hours.to)}${spec.hours.clock === 'game' ? ' game' : ''}`
          : '',
        ask: "from and to, as 20:00-04:00, and game after it for the game's clock; blank for all day",
      },
      {
        key: 'season',
        label: 'Season',
        value: spec.season ?? 'any',
        typed: spec.season ?? '',
        ask: "a season of the shard's calendar, by name; blank for any",
      },
      {
        key: 'trigger.range',
        label: 'Set off within',
        value: t ? `${t.range} tiles` : 'no: it spawns on its own',
        typed: t ? String(t.range) : '',
        ask: `how near a player must come to set it off, from 1 to ${L.triggerRange}; blank for none`,
      },
      t && {
        key: 'trigger.cooldown',
        label: 'Cooldown',
        value: inWords(t.cooldown ?? 0),
        typed: String(t.cooldown ?? 0),
        ask: seconds('how long after all are gone before it may be set off again'),
      },
      t && {
        key: 'trigger.anyone',
        label: 'Set off by anyone',
        value: t.anyone ? 'yes: staff and creatures too' : 'no: players only',
        choose: ['no', 'yes'],
      },
      t && {
        key: 'trigger.message',
        label: 'Tells who sets it off',
        value: t.message ?? 'nothing',
        typed: t.message ?? '',
        ask: 'words over the one who set it off; blank for none',
      },
      t && {
        key: 'trigger.sound',
        label: 'Sound when set off',
        value: hueWords(t.sound, 'none'),
        typed: t.sound === undefined ? '' : String(t.sound),
        ask: 'a sound, as 0x1e3; blank for none',
      },
      {
        key: 'duration',
        label: 'Lasts',
        value:
          spec.duration === undefined ? 'until killed' : `${inWords(spec.duration)}, then taken`,
        typed: spec.duration === undefined ? '' : String(spec.duration),
        ask: seconds('how long what it makes stays before it is taken away', 'until killed'),
      },
      {
        key: 'sleep',
        label: 'Sleeps',
        value:
          spec.sleep === undefined || spec.sleep === false
            ? 'no'
            : `while no player is within ${spec.sleep === true ? 32 : spec.sleep} tiles`,
        typed: spec.sleep === undefined || spec.sleep === false ? 'no' : String(spec.sleep),
        ask: `no; yes (32 tiles); or how near a player keeps it awake, from 1 to ${L.sleepRange}`,
      },
      {
        key: 'onSpawn.message',
        label: 'Says as it spawns',
        value: spec.onSpawn?.message ?? 'nothing',
        typed: spec.onSpawn?.message ?? '',
        ask: 'words over its spot as it spawns; blank for none',
      },
      {
        key: 'onSpawn.sound',
        label: 'Sound as it spawns',
        value: hueWords(spec.onSpawn?.sound, 'none'),
        typed: spec.onSpawn?.sound === undefined ? '' : String(spec.onSpawn.sound),
        ask: 'a sound, as 0x1e3; blank for none',
      },
      {
        key: 'onSpawn.effect',
        label: 'Effect as it spawns',
        value: hueWords(spec.onSpawn?.effect, 'none'),
        typed: spec.onSpawn?.effect === undefined ? '' : String(spec.onSpawn.effect),
        ask: "an effect's graphic, as 0x3728; blank for none",
      },
    ].filter(Boolean) as SpawnerField[];
  }
  return [
    {
      key: 'name',
      label: 'Name',
      value: spec.name ?? 'none',
      typed: spec.name ?? '',
      ask: 'its name, for staff; blank for none',
    },
    {
      key: 'notes',
      label: 'Notes',
      value: spec.notes ?? 'none',
      typed: spec.notes ?? '',
      ask: 'notes for staff; blank for none',
    },
    {
      key: 'tags',
      label: 'Tags',
      value: spec.tags && spec.tags.length > 0 ? spec.tags.join(', ') : 'none',
      typed: (spec.tags ?? []).join(', '),
      ask: `words to find it by, a comma between them, at most ${L.tags}; blank for none`,
    },
    { key: 'source', label: 'Came from', value: spec.source ?? 'staff' },
    { key: 'uid', label: 'File name', value: spec.uid ?? 'none yet' },
  ];
}

// ---- what is changed ------------------------------------------------------------------------

/** What a change to a spawner is: its spec as it is to be, and what of its record changes. */
export type SpawnerChange =
  | {
      spec: SpawnerSpec;
      record: Partial<Pick<SpawnerRow, 'kind' | 'count' | 'range' | 'respawnSeconds'>>;
    }
  | { problem: string };

/** A number typed, or nothing for a blank; `bad` where it is not a number. */
function numberOf(typed: string, decimal = false): number | undefined | 'bad' {
  const said = typed.trim();
  if (said === '') return undefined;
  const n = int(said) ?? (decimal && /^-?\d+(\.\d+)?$/.test(said) ? Number(said) : undefined);
  return n === undefined ? 'bad' : n;
}

const yes = (typed: string): boolean | undefined => {
  const said = typed.trim().toLowerCase();
  if (['yes', 'y', 'true', 'on'].includes(said)) return true;
  if (['no', 'n', 'false', 'off', ''].includes(said)) return false;
  return undefined;
};

/** Sets a key of a record, or takes it away for nothing. */
function put<O extends object>(into: O, key: keyof O, value: unknown): void {
  if (value === undefined || value === '') delete into[key];
  else (into as Record<keyof O, unknown>)[key] = value;
}

/** A clock's time typed, as minutes of the day: "20:00", "8", "8:30". */
function minutesOf(said: string): number | undefined {
  const m = said.match(/^(\d{1,2})(?::(\d{2}))?$/);
  if (!m) return undefined;
  const h = Number(m[1]);
  const min = Number(m[2] ?? 0);
  if (h > 24 || min > 59 || (h === 24 && min > 0)) return undefined;
  return h * 60 + min;
}

/**
 * A line of a page changed to what was typed (or chosen): the spawner's spec
 * and record as they would be, not yet checked. Its spec is checked whole
 * (`checkSpawnerSpec`) before it is kept.
 */
export function changeField(spawner: SpawnerRow, key: string, typed: string): SpawnerChange {
  const spec: SpawnerSpec = structuredClone(spawner.spec ?? {});
  const record: Partial<Pick<SpawnerRow, 'kind' | 'count' | 'range' | 'respawnSeconds'>> = {};
  const said = typed.trim();
  const problem = (why: string): SpawnerChange => ({ problem: why });
  const NOT_A_NUMBER = 'Type a number, or leave it blank.';
  const n = numberOf(said, key.endsWith('.weight'));
  const spec_ = spec as Record<string, unknown>;

  const entry = key.match(/^entry\.(\d+)\.(\w+)$/);
  if (entry) {
    const entries = ownEntries(spawner);
    const one = entries[Number(entry[1])];
    if (!one) return problem('That entry is no longer there.');
    const field = entry[2]!;
    if (field === 'kind') {
      if (!said) return problem('An entry needs a kind.');
      one.kind = said.toLowerCase();
    } else if (field === 'item' || field === 'off') {
      const on = yes(said);
      if (on === undefined) return problem('Choose yes or no.');
      put(one, field, on || undefined);
      if (field === 'item' && on) {
        delete one.title;
        delete one.args;
      }
    } else if (field === 'name' || field === 'title') put(one, field, said || undefined);
    else if (field === 'args') {
      const words = said
        .split(',')
        .map((w) => w.trim())
        .filter(Boolean);
      put(one, 'args', words.length > 0 ? words : undefined);
    } else if (['weight', 'max', 'hue', 'pack', 'stage'].includes(field)) {
      if (n === 'bad') return problem(NOT_A_NUMBER);
      const value = field === 'stage' && n !== undefined ? n - 1 : n;
      put(one, field as keyof SpawnEntry, field === 'pack' && value === 0 ? undefined : value);
    } else return problem('That cannot be changed.');
    spec.entries = entries;
    return { spec, record };
  }

  switch (key) {
    case 'count':
    case 'range':
    case 'respawnSeconds': {
      const [least, most] =
        key === 'count' ? [1, L.count] : key === 'range' ? [0, L.range] : [1, 86400];
      if (n === undefined || n === 'bad' || n < least || n > most)
        return problem(`Type a whole number from ${least} to ${most}.`);
      record[key] = n;
      return { spec, record };
    }
    case 'minDelay':
    case 'maxDelay':
    case 'perSpawn':
    case 'zMin':
    case 'zMax':
    case 'wander':
    case 'packRange':
    case 'duration':
      if (n === 'bad') return problem(NOT_A_NUMBER);
      put(spec_, key, n);
      return { spec, record };
    case 'mode':
    case 'surface':
    case 'season':
    case 'name':
    case 'notes':
      put(spec_, key, said || undefined);
      return { spec, record };
    case 'group':
      put(spec_, 'group', said || undefined);
      return { spec, record };
    case 'tags': {
      const tags = said
        .split(',')
        .map((w) => w.trim())
        .filter(Boolean);
      put(spec_, 'tags', tags.length > 0 ? tags : undefined);
      return { spec, record };
    }
    case 'stages': {
      if (!said) {
        delete spec.stages;
        return { spec, record };
      }
      const stages = [];
      for (const [i, part] of said.split(',').entries()) {
        const numbers = part.trim().split(/\s+/).map(Number);
        if (numbers.some((one) => !Number.isInteger(one)) || numbers.length > 3)
          return problem(
            `Stage ${i + 1}: type its kills, then if it falls back the minutes and the stage, as 20 30 1.`,
          );
        const [kills, minutes, to] = numbers as [number, number?, number?];
        stages.push({
          kills,
          ...(minutes ? { resetMinutes: minutes } : {}),
          ...(to !== undefined && to > 1 ? { resetTo: to - 1 } : {}),
        });
      }
      spec.stages = stages;
      return { spec, record };
    }
    case 'rects': {
      if (!said) {
        delete spec.rects;
        return { spec, record };
      }
      const rects = [];
      for (const [i, part] of said.split(';').entries()) {
        const numbers = part
          .trim()
          .split(/[\s,]+/)
          .map(Number);
        if (numbers.length !== 4 || numbers.some((one) => !Number.isInteger(one)))
          return problem(`Area ${i + 1}: type its four corners, as 1400 1600 1420 1630.`);
        const [x1, y1, x2, y2] = numbers as [number, number, number, number];
        rects.push({ x1, y1, x2, y2 });
      }
      spec.rects = rects;
      return { spec, record };
    }
    case 'hours': {
      if (!said) {
        delete spec.hours;
        return { spec, record };
      }
      const m = said
        .toLowerCase()
        .match(/^(\d{1,2}(?::\d{2})?)\s*(?:-|to)\s*(\d{1,2}(?::\d{2})?)(?:\s+(game|shard))?$/);
      const from = m ? minutesOf(m[1]!) : undefined;
      const to = m ? minutesOf(m[2]!) : undefined;
      if (from === undefined || to === undefined || from >= 24 * 60)
        return problem('Type its hours as 20:00-04:00, with game after them for the game clock.');
      spec.hours = { from, to, ...(m![3] === 'game' ? { clock: 'game' as const } : {}) };
      return { spec, record };
    }
    case 'sleep': {
      const on = yes(said);
      if (on !== undefined) put(spec_, 'sleep', on || undefined);
      else if (n === 'bad' || n === undefined)
        return problem('Type no, yes, or how many tiles away a player keeps it awake.');
      else spec.sleep = n;
      return { spec, record };
    }
    case 'trigger.range':
      if (n === 'bad') return problem(NOT_A_NUMBER);
      if (n === undefined) delete spec.trigger;
      else spec.trigger = { ...spec.trigger, range: n };
      return { spec, record };
    case 'trigger.cooldown':
    case 'trigger.sound':
    case 'trigger.anyone':
    case 'trigger.message': {
      if (!spec.trigger) return problem('Say how near sets it off first.');
      const field = key.slice('trigger.'.length) as 'cooldown' | 'sound' | 'anyone' | 'message';
      if (field === 'message') put(spec.trigger, 'message', said || undefined);
      else if (field === 'anyone') {
        const on = yes(said);
        if (on === undefined) return problem('Choose yes or no.');
        put(spec.trigger, 'anyone', on || undefined);
      } else {
        if (n === 'bad') return problem(NOT_A_NUMBER);
        put(spec.trigger, field, n);
      }
      return { spec, record };
    }
    case 'onSpawn.message':
    case 'onSpawn.sound':
    case 'onSpawn.effect': {
      const cue = { ...spec.onSpawn };
      const field = key.slice('onSpawn.'.length) as 'message' | 'sound' | 'effect';
      if (field === 'message') put(cue, 'message', said || undefined);
      else {
        if (n === 'bad') return problem(NOT_A_NUMBER);
        put(cue, field, n);
      }
      put(spec_, 'onSpawn', Object.keys(cue).length > 0 ? cue : undefined);
      return { spec, record };
    }
  }
  return problem('That cannot be changed.');
}

/** A spawner's entries with one added, or taken out: its spec as it would be. */
export function addEntry(spawner: SpawnerRow, typed: string): SpawnerChange {
  const said = typed.trim().toLowerCase();
  const item = /^item\s+/.test(said);
  const kind = said.replace(/^item\s+/, '').trim();
  if (!kind) return { problem: 'Type a kind.' };
  const spec: SpawnerSpec = structuredClone(spawner.spec ?? {});
  spec.entries = [...ownEntries(spawner), { kind, ...(item ? { item: true } : {}) }];
  return { spec, record: {} };
}
export function removeEntry(spawner: SpawnerRow, index: number): SpawnerChange {
  const entries = ownEntries(spawner);
  if (!entries[index]) return { problem: 'That entry is no longer there.' };
  if (entries.length === 1)
    return { problem: 'It must make something: add another entry before taking this one out.' };
  const spec: SpawnerSpec = structuredClone(spawner.spec ?? {});
  spec.entries = entries.filter((_, i) => i !== index);
  return { spec, record: {} };
}

// ---- the window -----------------------------------------------------------------------------

/** A spawner in a window, as a state shows it. */
/** Lines of settings in a table: what each is, what it is now, and Set where it may be changed. */
function settingsTable<P>(
  fields: readonly SpawnerField[],
  page: number,
  may: boolean,
  set: (key: string) => P,
  turn: (page: number) => P,
): Node<P> {
  return dataTable<SpawnerField, P>({
    columns: [{ title: 'Setting', width: 150 }, { title: 'Now' }, { width: 'fit' }],
    rows: fields,
    page,
    stripes: true,
    rowHeight: 22,
    pager: { turn },
    cells: (one) => [
      text(one.label, { tone: 'label', crop: true, width: 'grow' }),
      text(one.value, { crop: true, width: 'grow' }),
      may &&
        (one.ask !== undefined || one.choose !== undefined) &&
        button<P>(set(one.key), { look: 'small', label: 'Set' }),
    ],
    empty: text('Nothing to show.', { tone: 'label' }),
  });
}

export function spawnerSheet(view: SpawnerView, state: SpawnerEditState): Laid<SpawnerPress> {
  const s = view.spawner;
  const spec = s.spec ?? {};
  const may = view.mayChange;
  const entries = entriesOf(view);
  const opened =
    state.page === 'make' && state.entry !== undefined && !spec.group
      ? ownEntries(s)[state.entry]
      : undefined;

  // Across the top: its name, where it is and where it came from, and what it is doing now.
  const header = column<SpawnerPress>(
    { gap: 'xs', width: 'grow', name: 'header' },
    text(spec.name ?? `Spawner ${s.id}`, {
      size: 'big',
      tone: 'title',
      crop: true,
      width: 'grow',
    }),
    text(
      `Spawner ${s.id} · ${view.where} · ${makesOf(s)}${spec.source && spec.source !== 'staff' ? ` · from ${spec.source}` : ''}`,
      { tone: 'label', crop: true, width: 'grow' },
    ),
    text(statusLine(view), {
      tone: 'body',
      crop: true,
      width: 'grow',
    }),
    Boolean(view.status?.problem) &&
      text(`Why: ${view.status!.problem}`, { tone: 'label', crop: true, width: 'grow' }),
  );
  const tools = row<SpawnerPress>(
    { gap: 'l', align: 'center', width: 'grow', name: 'tools' },
    button<SpawnerPress>({ refresh: true }, { look: 'pick', label: 'Refresh' }),
    button<SpawnerPress>(
      { watch: true },
      { look: state.watch ? 'lit' : 'pick', label: state.watch ? 'Watching' : 'Watch' },
    ),
    button<SpawnerPress>({ tool: 'respawn' }, { look: 'pick', label: 'Respawn' }),
    button<SpawnerPress>({ tool: 'go' }, { look: 'pick', label: 'Go there' }),
  );

  // Down the side: the pages, the one open lit.
  const rail = column<SpawnerPress>(
    { gap: 's', width: 124, name: 'pages' },
    ...SPAWNER_PAGES.map(({ key, title }) =>
      state.page === key
        ? row<SpawnerPress>(
            { gap: 5, align: 'center', name: 'page' },
            lookImage('lit'),
            text(title, { tone: 'lit' }),
          )
        : button<SpawnerPress>({ page: key }, { look: 'pick', label: title, name: 'page' }),
    ),
  );

  const fieldTable = (fields: readonly SpawnerField[]): Node<SpawnerPress> =>
    settingsTable<SpawnerPress>(
      fields,
      state.table,
      may,
      (key) => ({ set: key }),
      (table) => ({
        table,
      }),
    );

  const content: Child<SpawnerPress>[] = [];
  if (state.page === 'make' && opened) {
    content.push(
      row<SpawnerPress>(
        { gap: 'l', align: 'center', width: 'grow', name: 'entry' },
        button<SpawnerPress>({ up: true }, { look: 'back', label: 'Up' }),
        text(`Entry ${state.entry! + 1} of ${ownEntries(s).length}: ${entryName(opened)}`, {
          tone: 'heading',
          crop: true,
          width: 'grow',
        }),
        may &&
          button<SpawnerPress>(
            { remove: state.entry! },
            { look: 'small', label: 'Remove', name: 'remove' },
          ),
      ),
      fieldTable(fieldsOf(view, 'make', state.entry)),
    );
  } else if (state.page === 'make') {
    content.push(
      row<SpawnerPress>(
        { gap: 'l', align: 'center', width: 'grow', name: 'group' },
        text(
          spec.group
            ? view.groupEntries
              ? `From the spawn group "${spec.group}": its own entries are kept but not made.`
              : `The spawn group "${spec.group}" is not there now, so it makes nothing.`
            : 'Its own entries, picked by weight among those not yet at their most.',
          { tone: 'label', crop: true, width: 'grow' },
        ),
        may &&
          button<SpawnerPress>(
            { group: true },
            { look: 'small', label: spec.group ? 'Group' : 'Use a group' },
          ),
        may &&
          !spec.group &&
          button<SpawnerPress>({ saveGroup: true }, { look: 'small', label: 'Save as a group' }),
        may &&
          !spec.group &&
          button<SpawnerPress>({ add: true }, { look: 'small', label: 'Add an entry' }),
      ),
      dataTable<SpawnEntry, SpawnerPress>({
        columns: [
          { title: 'Kind' },
          { title: 'Share', width: 'fit' },
          { title: 'Most', width: 'fit' },
          { title: 'Looks', width: 140 },
          { width: 'fit' },
        ],
        rows: entries,
        page: state.table,
        stripes: true,
        rowHeight: 22,
        pager: { turn: (table) => ({ table }) },
        cells: (one, i) => [
          text(entryName(one), { tone: one.off ? 'label' : 'body', crop: true, width: 'grow' }),
          text(shareOf(entries, one), { tone: 'label' }),
          text(String(one.max ?? s.count), { tone: 'label' }),
          text(looksOf(one), { tone: 'label', crop: true, width: 'grow' }),
          !spec.group &&
            row<SpawnerPress>(
              { gap: 'm', align: 'center' },
              button<SpawnerPress>({ entry: i }, { look: 'small', label: may ? 'Change' : 'Open' }),
              may &&
                entries.length > 1 &&
                button<SpawnerPress>({ remove: i }, { look: 'small', label: 'Remove' }),
            ),
        ],
        empty: text('It makes nothing.', { tone: 'label' }),
      }),
    );
  } else if (state.page === 'tools') {
    const off = spec.off === true;
    content.push(
      row<SpawnerPress>(
        { gap: 'l', align: 'center', width: 'grow', name: 'actions' },
        button<SpawnerPress>({ tool: 'show' }, { look: 'pick', label: 'Show its area' }),
        may && button<SpawnerPress>({ tool: 'bring' }, { look: 'pick', label: 'Bring it here' }),
        may &&
          button<SpawnerPress>(
            { tool: 'toggle' },
            { look: off ? 'okay' : 'cancel', label: off ? 'Turn on' : 'Turn off' },
          ),
        may && button<SpawnerPress>({ tool: 'delete' }, { look: 'danger', label: 'Delete' }),
      ),
      divider(),
      fieldTable(fieldsOf(view, 'tools')),
    );
  } else {
    content.push(
      state.page === 'where' &&
        may &&
        row<SpawnerPress>(
          { gap: 'l', align: 'center', width: 'grow', name: 'corners' },
          text('Add a rectangle by clicking two of its corners.', {
            tone: 'label',
            crop: true,
            width: 'grow',
          }),
          button<SpawnerPress>({ corners: true }, { look: 'small', label: 'Pick corners' }),
        ),
      fieldTable(fieldsOf(view, state.page)),
    );
  }

  const foot = text(
    may
      ? 'Set changes it: every change is checked before it is kept; what it makes, where and when remake what it has out, a name or tag does not.'
      : 'Your access level may not change spawners.',
    { tone: 'label', crop: true, width: 'grow' },
  );

  return window<SpawnerPress>(
    {
      title: 'Spawner',
      width: 720,
      height: 560,
      kind: SPAWNER_WINDOW,
      gap: 'm',
      name: 'spawner',
      // In layers: who it is and what it is doing on the band, the pages on the rail, the page in the well.
      header: [header, tools],
      rail,
      footer: foot,
    },
    ...content,
  );
}

/** A spawner as a list shows it. */
export interface SpawnerListRow {
  id: number;
  name: string;
  makes: string;
  where: string;
  /** Tiles away, where the list is of those near. */
  distance?: number;
  state?: string;
}

export type SpawnerListPress = { page: number } | { open: number } | { go: number };

/** Spawners in a list, to open or go to. */
export function spawnerListSheet(
  title: string,
  rows: readonly SpawnerListRow[],
  page: number,
  note?: string,
): Laid<SpawnerListPress> {
  const near = rows.some((one) => one.distance !== undefined);
  return window<SpawnerListPress>(
    {
      title,
      width: 680,
      height: 460,
      kind: SPAWNER_LIST_WINDOW,
      gap: 'm',
      name: 'spawner list',
      well: true,
      ...(note ? { footer: text(note, { tone: 'label', crop: true, width: 'grow' }) } : {}),
    },
    dataTable<SpawnerListRow, SpawnerListPress>({
      columns: [
        { title: 'Spawner' },
        { title: 'Where', width: 'fit' },
        ...(near ? [{ title: 'Away', width: 'fit' as const }] : []),
        { title: 'Now', width: 'fit' },
        { width: 'fit' },
      ],
      rows,
      page,
      stripes: true,
      rowHeight: 22,
      pager: { turn: (to) => ({ page: to }) },
      cells: (one) => [
        text(`${one.id}: ${one.name} · ${one.makes}`, { crop: true, width: 'grow' }),
        text(one.where, { tone: 'label' }),
        near && text(one.distance === undefined ? '' : `${one.distance}`, { tone: 'label' }),
        text(one.state ?? '', { tone: 'label' }),
        row<SpawnerListPress>(
          { gap: 'm', align: 'center' },
          button<SpawnerListPress>({ open: one.id }, { look: 'small', label: 'Open' }),
          button<SpawnerListPress>({ go: one.id }, { look: 'small', label: 'Go' }),
        ),
      ],
      empty: text('No spawner is like that.', { tone: 'label' }),
    }),
  );
}

// ---- spawn groups ---------------------------------------------------------------------------

/** A spawn group as its window shows it. */
export interface SpawnGroupRow {
  name: string;
  notes?: string;
  entries: readonly SpawnEntry[];
  usedBy: number;
}

/** What [spawngroup shows: the list of groups, or one group opened (an entry of it opened). */
export interface SpawnGroupState {
  group?: string;
  entry?: number;
  table: number;
}

export type SpawnGroupPress =
  | { open: string }
  | { back: true }
  | { make: true }
  | { table: number }
  | { entry: number }
  | { up: true }
  | { add: true }
  | { remove: number }
  | { set: string }
  | { notes: true }
  | { delete: true };

/** A group's entries as a spawner's would be, so a group's lines are worked out and changed as a spawner's entries are. */
export const groupAsSpawner = (group: Pick<SpawnGroupRow, 'entries'>): SpawnerRow => ({
  id: 0,
  kind: group.entries[0]?.kind ?? '',
  count: 1,
  map: 0,
  x: 0,
  y: 0,
  z: 0,
  range: 0,
  respawnSeconds: 1,
  spec: { entries: group.entries.map((one) => ({ ...one })) },
});

/** A group's lines for an entry opened: a spawner's entry's, its most said of each spawner using it. */
export function groupEntryFields(group: SpawnGroupRow, entry: number): SpawnerField[] {
  return fieldsOf(
    { spawner: groupAsSpawner(group), where: '', mayChange: true },
    'make',
    entry,
  ).map((one) =>
    one.key.endsWith('.max')
      ? {
          ...one,
          value: group.entries[entry]?.max === undefined ? "each spawner's count" : one.value,
          ask: `a number from 0 to ${L.count}; blank for each spawner's count`,
        }
      : one,
  );
}

/** Words for how many use a group. */
const usedWords = (n: number): string =>
  n === 0 ? 'No spawner uses it' : `${n} ${n === 1 ? 'spawner uses' : 'spawners use'} it`;

/** The spawn groups, in a list to open, with a button to make one. */
export function spawnGroupListSheet(
  groups: readonly SpawnGroupRow[],
  page: number,
  may: boolean,
): Laid<SpawnGroupPress> {
  return window<SpawnGroupPress>(
    {
      title: 'Spawn groups',
      width: 680,
      height: 460,
      kind: SPAWN_GROUP_WINDOW,
      gap: 'm',
      name: 'spawn groups',
      header: row<SpawnGroupPress>(
        { gap: 'l', align: 'center', width: 'grow', name: 'tools' },
        text(
          'A named list of what to make, by weight, that any number of spawners use: change the group, and each of them follows.',
          { tone: 'label', crop: true, width: 'grow' },
        ),
        may && button<SpawnGroupPress>({ make: true }, { look: 'pick', label: 'New group' }),
      ),
      well: true,
    },
    dataTable<SpawnGroupRow, SpawnGroupPress>({
      columns: [
        { title: 'Group' },
        { title: 'Makes' },
        { title: 'Used by', width: 'fit' },
        { width: 'fit' },
      ],
      rows: groups,
      page,
      stripes: true,
      rowHeight: 22,
      pager: { turn: (table) => ({ table }) },
      cells: (one) => [
        text(one.name, { crop: true, width: 'grow' }),
        text(one.entries.map(entryName).join(', ') || 'nothing', {
          tone: 'label',
          crop: true,
          width: 'grow',
        }),
        text(String(one.usedBy), { tone: 'label' }),
        button<SpawnGroupPress>(
          { open: one.name },
          { look: 'small', label: may ? 'Change' : 'Open' },
        ),
      ],
      empty: text('No spawn group yet.', { tone: 'label' }),
    }),
  );
}

/** One spawn group: its entries, each opened to be changed, its notes, and deleting it. */
export function spawnGroupSheet(
  group: SpawnGroupRow,
  state: SpawnGroupState,
  may: boolean,
): Laid<SpawnGroupPress> {
  const entries = group.entries;
  const opened = state.entry === undefined ? undefined : entries[state.entry];
  const content: Child<SpawnGroupPress>[] = [];
  if (opened) {
    content.push(
      row<SpawnGroupPress>(
        { gap: 'l', align: 'center', width: 'grow', name: 'entry' },
        button<SpawnGroupPress>({ up: true }, { look: 'back', label: 'Up' }),
        text(`Entry ${state.entry! + 1} of ${entries.length}: ${entryName(opened)}`, {
          tone: 'heading',
          crop: true,
          width: 'grow',
        }),
        may &&
          entries.length > 1 &&
          button<SpawnGroupPress>({ remove: state.entry! }, { look: 'small', label: 'Remove' }),
      ),
      settingsTable<SpawnGroupPress>(
        groupEntryFields(group as SpawnGroupRow, state.entry!),
        state.table,
        may,
        (key) => ({ set: key }),
        (table) => ({ table }),
      ),
    );
  } else
    content.push(
      row<SpawnGroupPress>(
        { gap: 'l', align: 'center', width: 'grow', name: 'entries' },
        text('Picked by weight among those not yet at their most.', {
          tone: 'label',
          crop: true,
          width: 'grow',
        }),
        may && button<SpawnGroupPress>({ add: true }, { look: 'small', label: 'Add an entry' }),
      ),
      dataTable<SpawnEntry, SpawnGroupPress>({
        columns: [
          { title: 'Kind' },
          { title: 'Share', width: 'fit' },
          { title: 'Most', width: 'fit' },
          { title: 'Looks', width: 140 },
          { width: 'fit' },
        ],
        rows: entries,
        page: state.table,
        stripes: true,
        rowHeight: 22,
        pager: { turn: (table) => ({ table }) },
        cells: (one, i) => [
          text(entryName(one), { tone: one.off ? 'label' : 'body', crop: true, width: 'grow' }),
          text(shareOf(entries, one), { tone: 'label' }),
          text(one.max === undefined ? 'its count' : String(one.max), { tone: 'label' }),
          text(looksOf(one), { tone: 'label', crop: true, width: 'grow' }),
          row<SpawnGroupPress>(
            { gap: 'm', align: 'center' },
            button<SpawnGroupPress>(
              { entry: i },
              { look: 'small', label: may ? 'Change' : 'Open' },
            ),
            may &&
              entries.length > 1 &&
              button<SpawnGroupPress>({ remove: i }, { look: 'small', label: 'Remove' }),
          ),
        ],
        empty: text('It makes nothing.', { tone: 'label' }),
      }),
    );
  return window<SpawnGroupPress>(
    {
      title: 'Spawn group',
      width: 680,
      height: 460,
      kind: SPAWN_GROUP_WINDOW,
      gap: 'm',
      name: 'spawn group',
      header: [
        column<SpawnGroupPress>(
          { gap: 'xs', width: 'grow', name: 'header' },
          text(group.name, { size: 'big', tone: 'title', crop: true, width: 'grow' }),
          text(`${usedWords(group.usedBy)} · ${group.notes ?? 'no notes'}`, {
            tone: 'label',
            crop: true,
            width: 'grow',
          }),
        ),
        row<SpawnGroupPress>(
          { gap: 'l', align: 'center', width: 'grow', name: 'tools' },
          button<SpawnGroupPress>({ back: true }, { look: 'back', label: 'All groups' }),
          may && button<SpawnGroupPress>({ notes: true }, { look: 'pick', label: 'Notes' }),
          may &&
            button<SpawnGroupPress>({ delete: true }, { look: 'danger', label: 'Delete group' }),
        ),
      ],
      footer: text(
        may
          ? 'Every change is checked before it is kept, and the spawners using it make their creatures again from it.'
          : 'Only a game master may change a spawn group.',
        { tone: 'label', crop: true, width: 'grow' },
      ),
    },
    ...content,
  );
}

// ---- the system -----------------------------------------------------------------------------

interface Spawning {
  spawnerStatus(id: number): SpawnerStatus | undefined;
  respawn(id: number): boolean;
}
interface Groups {
  entriesOf(name: string): readonly SpawnEntry[] | undefined;
  list(): readonly SpawnGroupRow[];
  save(name: string, notes: string | undefined, entries: unknown): string | undefined;
  remove(name: string): string | undefined;
}

/** How far apart two spots are, as the game counts tiles: the greater of the two ways. */
const away = (a: { x: number; y: number }, b: { x: number; y: number }): number =>
  Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

/** The spots round a spawner's area to mark: its rectangles, or the square of its range. */
export function areaMarks(spawner: SpawnerRow, most = MARKS_ROUND): Spot[] {
  const rects =
    spawner.spec?.rects && spawner.spec.rects.length > 0
      ? spawner.spec.rects
      : [
          {
            x1: spawner.x - spawner.range,
            y1: spawner.y - spawner.range,
            x2: spawner.x + spawner.range,
            y2: spawner.y + spawner.range,
          },
        ];
  const marks: Spot[] = [];
  const each = Math.max(4, Math.floor(most / rects.length));
  for (const r of rects) {
    const w = r.x2 - r.x1;
    const h = r.y2 - r.y1;
    const round = 2 * (w + h);
    if (round === 0) {
      marks.push({ x: r.x1, y: r.y1, z: spawner.z, map: spawner.map });
      continue;
    }
    const step = Math.max(1, Math.ceil(round / each));
    for (let along = 0; along < round; along += step) {
      const [x, y] =
        along < w
          ? [r.x1 + along, r.y1]
          : along < w + h
            ? [r.x2, r.y1 + (along - w)]
            : along < 2 * w + h
              ? [r.x2 - (along - w - h), r.y2]
              : [r.x1, r.y2 - (along - 2 * w - h)];
      marks.push({ x, y, z: spawner.z, map: spawner.map });
    }
  }
  return marks;
}

export default system(
  'spawner-tools',
  ({ engine, command, use }) => {
    const spawning = (): Spawning | undefined => use<Spawning>('creatures');
    const groups = (): Groups | undefined => use<Groups>('spawn-groups');
    // As on the panel: staff whose access level may change the world.
    const mayChange = (by: Being): boolean => by.isStaff && by.may('change:world');
    const NO_ACCESS = 'Your access level may not change spawners.';

    const whereOf = (s: SpawnerRow): string => `${engine.mapName(s.map)} ${s.x}, ${s.y}, ${s.z}`;
    const nameOf = (s: SpawnerRow): string => s.spec?.name ?? `spawner ${s.id}`;

    function viewOf(by: Being, id: number): SpawnerView | undefined {
      const spawner = engine.spawner(id);
      if (!spawner) return undefined;
      const group = spawner.spec?.group;
      const groupEntries = group ? groups()?.entriesOf(group) : undefined;
      const status = spawning()?.spawnerStatus(id);
      return {
        spawner,
        where: whereOf(spawner),
        ...(status ? { status } : {}),
        ...(groupEntries ? { groupEntries } : {}),
        mayChange: mayChange(by),
      };
    }

    /** Whether a creature or an item of that kind may be made, as the spawners make them. */
    const known = (kind: string, item: boolean): boolean => {
      if (!item) return engine.creatureKinds().includes(kind);
      if (/^0x[0-9a-f]{1,4}$/i.test(kind)) return Number(kind) > 0;
      return engine.itemKindNames().includes(kind);
    };

    /** Keeps a change, checked whole: true where it was kept, and the reason told where it was not. */
    function keep(by: Being, id: number, change: SpawnerChange): boolean {
      if (!mayChange(by)) {
        by.tell(NO_ACCESS);
        return false;
      }
      if ('problem' in change) {
        by.tell(`Not changed: ${change.problem}`);
        return false;
      }
      const checked = checkSpawnerSpec(change.spec, known, (name) =>
        Boolean(groups()?.entriesOf(name)),
      );
      if ('problem' in checked) {
        by.tell(`Not changed: ${checked.problem}`);
        return false;
      }
      const spec = Object.keys(checked.spec).length > 0 ? checked.spec : undefined;
      // Its kind, kept as a summary of what it makes: its first creature.
      const first = spec?.entries?.find((one) => !one.item)?.kind;
      const record = { ...change.record, ...(first ? { kind: first } : {}) };
      const was = engine.spawner(id);
      if (!was) {
        by.tell('That spawner is no longer there.');
        return false;
      }
      engine.changeSpawner(id, { ...record, spec });
      return true;
    }

    /** The spawner nearest a spot on a map, within so many tiles. */
    function nearest(at: { map: number; x: number; y: number }, within: number) {
      let best: { spawner: SpawnerRow; distance: number } | undefined;
      for (const spawner of engine.spawners(at.map)) {
        const distance = away(spawner, at);
        if (distance <= within && (!best || distance < best.distance)) best = { spawner, distance };
      }
      return best?.spawner;
    }

    /** Marks the areas of spawners for a while, seen by the one who asked alone. */
    function showAreas(by: Being, spawners: readonly SpawnerRow[]): void {
      const shown = spawners.slice(0, SHOW_MOST);
      const marks = shown.flatMap((spawner) => [
        {
          graphic: MARK_SPAWNER,
          at: { map: spawner.map, x: spawner.x, y: spawner.y, z: spawner.z },
          duration: 30,
          seenBy: [by],
        },
        ...areaMarks(spawner).map((at) => ({
          graphic: MARK_AREA,
          at,
          duration: 30,
          seenBy: [by],
        })),
      ]);
      let left = Math.ceil(SHOW_SECONDS / SHOW_EVERY);
      const mark = (): void => {
        if (by.gone || left-- <= 0) return;
        engine.effect(marks);
        engine.later(SHOW_EVERY, mark);
      };
      mark();
    }

    /** Empties a spawner and fills it again, said to whoever asked and announced with who it was. */
    function respawn(by: Being, id: number): void {
      if (!spawning()?.respawn(id)) return by.tell('It could not be respawned.');
      engine.announce('spawner.respawned', { id, by: by.name });
      by.tell(`Spawner ${id} is being filled again.`);
    }

    const go = (by: Being, s: SpawnerRow): void => {
      if (!engine.teleport(by, { map: s.map, x: s.x, y: s.y, z: s.z }))
        by.tell('That spot is off the map.');
    };

    const listRow = (s: SpawnerRow, from?: { x: number; y: number }): SpawnerListRow => {
      const state = spawning()?.spawnerStatus(s.id)?.state;
      return {
        id: s.id,
        name: nameOf(s),
        makes: makesOf(s),
        where: whereOf(s),
        ...(from ? { distance: away(s, from) } : {}),
        ...(state ? { state } : {}),
      };
    };

    /** Spawners in a list, each to open or go to. */
    function showList(by: Being, title: string, rows: SpawnerListRow[], note?: string): void {
      let page = 0;
      const draw = (): void =>
        void spawnerListSheet(title, rows, page, note).showThen(by, (answer) => {
          if (!answer) return;
          const pressed = answer.pressed;
          if ('page' in pressed) {
            page = pressed.page;
            return draw();
          }
          const spawner = engine.spawner('open' in pressed ? pressed.open : pressed.go);
          if (!spawner) {
            by.tell('That spawner is no longer there.');
            return draw();
          }
          if ('open' in pressed) return edit(by, spawner.id);
          go(by, spawner);
          draw();
        });
      draw();
    }

    /** A spawner in its window. */
    function edit(by: Being, id: number): void {
      if (!engine.spawner(id)) return by.tell('No spawner with that id. See [spawnerfind.');
      let watching = 0;
      let closedByThem = false;
      live<SpawnerEditState, SpawnerPress>(by, {
        state: { id, page: 'make', table: 0, watch: false },
        draw: (state) => {
          const view = viewOf(by, state.id);
          if (!view) {
            by.tell('That spawner is no longer there.');
            return undefined;
          }
          if (!by.isStaff) return undefined;
          // An entry opened that is no longer there, or a spawner that took a group: back to the list.
          const entry =
            state.entry !== undefined &&
            !view.spawner.spec?.group &&
            ownEntries(view.spawner)[state.entry]
              ? state.entry
              : undefined;
          return spawnerSheet(view, {
            ...state,
            ...(entry === undefined ? { entry: undefined } : {}),
          } as SpawnerEditState);
        },
        closed: () => {
          closedByThem = true;
        },
        answer: (answer, state, window) => {
          const pressed = answer.pressed;
          const spawner = engine.spawner(state.id);
          if (!spawner) return void by.tell('That spawner is no longer there.');
          /** Asked again before it is kept: they may have been demoted meanwhile. */
          const change = (made: SpawnerChange): boolean =>
            by.isStaff ? keep(by, state.id, made) : false;
          if ('page' in pressed)
            return { ...state, page: pressed.page, table: 0, entry: undefined };
          if ('table' in pressed) return { ...state, table: pressed.table };
          if ('entry' in pressed) return { ...state, entry: pressed.entry, table: 0 };
          if ('up' in pressed) return { ...state, entry: undefined, table: 0 };
          if ('refresh' in pressed) return state;
          if ('watch' in pressed) {
            const watch = !state.watch;
            if (watch) {
              const mine = ++watching;
              const tick = (): void =>
                void engine.later(WATCH_SECONDS, () => {
                  if (mine !== watching || closedByThem || !window.state.watch) return;
                  if (window.open) window.show();
                  tick();
                });
              tick();
            }
            return { ...state, watch };
          }
          if ('add' in pressed) {
            askThen(
              by,
              {
                title: 'Add an entry',
                text: "Type a creature's kind (orc), or item and an item's kind or graphic (item 0x0eed).",
                value: '',
                width: 360,
              },
              (typed) => {
                if (typed?.trim() && change(addEntry(engine.spawner(state.id) ?? spawner, typed))) {
                  by.tell('The entry has been added.');
                  const at = ownEntries(engine.spawner(state.id)!).length - 1;
                  return window.show({ ...window.state, entry: at, table: 0 });
                }
                window.show();
              },
            );
            return undefined;
          }
          if ('remove' in pressed) {
            const one = ownEntries(spawner)[pressed.remove];
            if (!one) return state;
            confirmThen(
              by,
              { title: 'Remove', text: `Take ${entryName(one)} out of what it makes?` },
              (agreed) => {
                if (
                  agreed &&
                  change(removeEntry(engine.spawner(state.id) ?? spawner, pressed.remove))
                )
                  by.tell(`${entryName(one)} has been taken out.`);
                window.show({ ...window.state, entry: undefined, table: 0 });
              },
            );
            return undefined;
          }
          if ('group' in pressed) {
            const all = groups()?.list() ?? [];
            if (all.length === 0 && !spawner.spec?.group) {
              by.tell('There are no spawn groups yet: Save as a group makes one, or [spawngroup.');
              return state;
            }
            const none = { name: '', entries: [] as readonly SpawnEntry[] };
            pickFromThen(
              by,
              {
                title: 'Its spawn group',
                items: [none, ...all],
                label: (one) =>
                  one.name
                    ? `${one.name}: ${one.entries.map(entryName).join(', ') || 'nothing'}`
                    : 'None: its own entries',
                now: all.find((one) => one.name === spawner.spec?.group) ?? none,
                width: 420,
              },
              (picked) => {
                if (
                  picked &&
                  change(changeField(engine.spawner(state.id) ?? spawner, 'group', picked.name))
                )
                  by.tell(
                    picked.name
                      ? `It makes the group "${picked.name}".`
                      : 'It makes its own entries.',
                  );
                window.show();
              },
            );
            return undefined;
          }
          if ('saveGroup' in pressed) {
            if (!mayChange(by)) {
              by.tell(NO_ACCESS);
              return state;
            }
            askThen(
              by,
              {
                title: 'Save as a group',
                text: 'Name the new spawn group made of what it makes now, as graveyard undead.',
                value: spawner.spec?.name ?? '',
                width: 380,
              },
              (typed) => {
                const now = engine.spawner(state.id);
                const name = typed?.trim();
                if (!now || !name) return window.show();
                const made = makeGroup(by, name, undefined, ownEntries(now));
                if (!made) return window.show();
                confirmThen(
                  by,
                  {
                    title: 'Use the group',
                    text: `Have this spawner use it? Change "${made}", and it follows.`,
                  },
                  (agreed) => {
                    const at = engine.spawner(state.id);
                    if (agreed && at && change(changeField(at, 'group', made)))
                      by.tell(`It makes the group "${made}".`);
                    window.show({ ...window.state, entry: undefined, table: 0 });
                  },
                );
              },
            );
            return undefined;
          }
          if ('corners' in pressed) {
            if (!mayChange(by)) {
              by.tell(NO_ACCESS);
              return state;
            }
            by.pickThen(
              (first) => {
                if (!first?.spot) return window.show();
                by.pickThen(
                  (second) => {
                    if (second?.spot) {
                      const now = engine.spawner(state.id);
                      if (now) {
                        const rects = [
                          ...(now.spec?.rects ?? []),
                          {
                            x1: first.spot!.x,
                            y1: first.spot!.y,
                            x2: second.spot.x,
                            y2: second.spot.y,
                          },
                        ];
                        if (
                          change({
                            spec: { ...structuredClone(now.spec ?? {}), rects },
                            record: {},
                          })
                        )
                          by.tell(
                            `The area has ${rects.length} ${rects.length === 1 ? 'rectangle' : 'rectangles'}.`,
                          );
                      }
                    }
                    window.show();
                  },
                  'Click the other corner.',
                  { ground: true },
                );
              },
              'Click one corner of the rectangle where it may place.',
              { ground: true },
            );
            return undefined;
          }
          if ('tool' in pressed) {
            const tool = pressed.tool;
            if (tool === 'respawn') {
              respawn(by, state.id);
              return state;
            }
            if (tool === 'go') {
              go(by, spawner);
              return state;
            }
            if (tool === 'show') {
              showAreas(by, [spawner]);
              by.tell(`Its area is marked for ${SHOW_SECONDS} seconds.`);
              return state;
            }
            if (!mayChange(by)) {
              by.tell(NO_ACCESS);
              return state;
            }
            if (tool === 'bring') {
              engine.changeSpawner(state.id, { map: by.map, x: by.x, y: by.y, z: by.z });
              by.tell(
                `Spawner ${state.id} has been brought here.${spawner.spec?.rects ? ' Its areas stay where they were.' : ''}`,
              );
              return state;
            }
            if (tool === 'toggle') {
              const off = !spawner.spec?.off;
              if (change({ spec: { ...structuredClone(spawner.spec ?? {}), off }, record: {} }))
                by.tell(`Spawner ${state.id} is ${off ? 'off' : 'on'}.`);
              return state;
            }
            confirmThen(
              by,
              {
                title: 'Delete',
                text: `Delete ${nameOf(spawner)} and everything it has out? It cannot be undone.`,
              },
              (agreed) => {
                if (agreed && mayChange(by) && engine.removeSpawner(state.id))
                  return by.tell(`Spawner ${state.id} removed.`);
                window.show();
              },
            );
            return undefined;
          }
          if ('set' in pressed) {
            const view = viewOf(by, state.id);
            const field = view
              ? fieldsOf(view, state.page, state.page === 'make' ? state.entry : undefined).find(
                  (one) => one.key === pressed.set,
                )
              : undefined;
            if (!field) return state;
            const done = (typed: string | undefined): void => {
              const now = engine.spawner(state.id);
              if (typed !== undefined && now && change(changeField(now, field.key, typed)))
                by.tell(`${field.label} has been set.`);
              window.show();
            };
            if (field.choose)
              pickFromThen(
                by,
                {
                  title: field.label,
                  items: field.choose,
                  label: (one) => one,
                  now: field.choose.find((one) => field.value.startsWith(one)) ?? '',
                },
                done,
              );
            else
              askThen(
                by,
                {
                  title: `Set ${field.label}`,
                  text: `Type ${field.ask}. It is ${field.value} now.`,
                  value: field.typed ?? '',
                  width: 380,
                },
                done,
              );
            return undefined;
          }
          return state;
        },
      });
    }

    /** A spawner by the number said, or the one nearest them; told why not where there is none. */
    function spawnerSaid(by: Being, said: string | undefined): SpawnerRow | undefined {
      if (said === undefined || said.toLowerCase() === 'here') {
        const near = nearest(by, NEAR);
        if (!near) by.tell(`There is no spawner within ${NEAR} tiles.`);
        return near;
      }
      const id = int(said);
      const spawner = id === undefined ? undefined : engine.spawner(id);
      if (!spawner) by.tell('No spawner with that id. See [spawnerfind.');
      return spawner;
    }

    // ---- spawn groups in the game ----

    /** A group by name, without regard to case. */
    const groupNamed = (name: string): SpawnGroupRow | undefined => {
      const lower = name.trim().toLowerCase();
      return groups()
        ?.list()
        .find((one) => one.name.toLowerCase() === lower);
    };

    /** Makes a new group: its name as kept, or nothing (told why) where it will not do. */
    function makeGroup(
      by: Being,
      name: string,
      notes: string | undefined,
      entries: readonly SpawnEntry[],
    ): string | undefined {
      const service = groups();
      if (!service) return void by.tell('No script on this shard keeps spawn groups.');
      if (!mayChange(by)) return void by.tell(NO_GROUP_ACCESS);
      const taken = groupNamed(name);
      if (taken)
        return void by.tell(`There is a spawn group "${taken.name}" already: choose another name.`);
      const problem = service.save(name.trim(), notes, entries);
      if (problem) return void by.tell(`Not made: ${problem}`);
      by.tell(`The spawn group "${name.trim()}" was made.`);
      return name.trim();
    }

    const NO_GROUP_ACCESS = 'Only a game master may change a spawn group.';

    /** The spawn groups in a window: the list, or one opened to change. */
    function editGroups(by: Being, open?: string): void {
      live<SpawnGroupState, SpawnGroupPress>(by, {
        state: { ...(open ? { group: open } : {}), table: 0 },
        draw: (state) => {
          if (!by.isStaff) return undefined;
          const may = mayChange(by);
          const group = state.group ? groupNamed(state.group) : undefined;
          if (!group) return spawnGroupListSheet(groups()?.list() ?? [], state.table, may);
          const entry =
            state.entry !== undefined && group.entries[state.entry] ? state.entry : undefined;
          return spawnGroupSheet(group, { ...state, entry }, may);
        },
        answer: (answer, state, window) => {
          const pressed = answer.pressed;
          const group = state.group ? groupNamed(state.group) : undefined;
          /** Keeps a group's entries (or notes) as changed: true where it was kept, the reason told where not. */
          const save = (
            entries: readonly SpawnEntry[] | { problem: string },
            notes = group?.notes,
          ) => {
            if (!group) return false;
            if (!by.isStaff || !mayChange(by)) return (by.tell(NO_GROUP_ACCESS), false);
            if ('problem' in entries) return (by.tell(`Not saved: ${entries.problem}`), false);
            const problem = groups()?.save(group.name, notes, entries);
            if (problem) return (by.tell(`Not saved: ${problem}`), false);
            return true;
          };
          const entriesFrom = (made: SpawnerChange) =>
            'problem' in made ? made : (made.spec.entries ?? []);
          if ('table' in pressed) return { ...state, table: pressed.table };
          if ('open' in pressed) return { group: pressed.open, table: 0 };
          if ('back' in pressed) return { table: 0 };
          if ('up' in pressed) return { ...state, entry: undefined, table: 0 };
          if ('entry' in pressed) return { ...state, entry: pressed.entry, table: 0 };
          if ('make' in pressed) {
            if (!mayChange(by)) return (by.tell(NO_GROUP_ACCESS), state);
            askThen(
              by,
              { title: 'New group', text: 'Name it, as graveyard undead.', value: '', width: 360 },
              (name) => {
                if (!name?.trim()) return window.show();
                if (groupNamed(name)) {
                  by.tell(
                    `There is a spawn group "${groupNamed(name)!.name}" already: choose another name.`,
                  );
                  return window.show();
                }
                askThen(
                  by,
                  {
                    title: 'Its first entry',
                    text: "Type a creature's kind (zombie), or item and an item's kind or graphic (item 0x0eed).",
                    value: '',
                    width: 380,
                  },
                  (typed) => {
                    const said = typed?.trim().toLowerCase();
                    if (!said) return window.show();
                    const item = /^item\s+/.test(said);
                    const kind = said.replace(/^item\s+/, '').trim();
                    const made = makeGroup(by, name, undefined, [
                      { kind, ...(item ? { item: true } : {}) },
                    ]);
                    window.show(made ? { group: made, table: 0 } : window.state);
                  },
                );
              },
            );
            return undefined;
          }
          if (!group) {
            by.tell('That spawn group is no longer there.');
            return { table: 0 };
          }
          if ('add' in pressed) {
            askThen(
              by,
              {
                title: 'Add an entry',
                text: "Type a creature's kind (orc), or item and an item's kind or graphic (item 0x0eed).",
                value: '',
                width: 360,
              },
              (typed) => {
                const now = groupNamed(group.name);
                if (
                  typed?.trim() &&
                  now &&
                  save(entriesFrom(addEntry(groupAsSpawner(now), typed)))
                ) {
                  by.tell('The entry has been added.');
                  return window.show({ ...window.state, entry: now.entries.length, table: 0 });
                }
                window.show();
              },
            );
            return undefined;
          }
          if ('remove' in pressed) {
            const one = group.entries[pressed.remove];
            if (!one) return state;
            confirmThen(
              by,
              { title: 'Remove', text: `Take ${entryName(one)} out of the group?` },
              (agreed) => {
                const now = groupNamed(group.name);
                if (
                  agreed &&
                  now &&
                  save(entriesFrom(removeEntry(groupAsSpawner(now), pressed.remove)))
                )
                  by.tell(`${entryName(one)} has been taken out.`);
                window.show({ ...window.state, entry: undefined, table: 0 });
              },
            );
            return undefined;
          }
          if ('notes' in pressed) {
            askThen(
              by,
              {
                title: 'Its notes',
                text: 'Words for staff about it; blank for none.',
                value: group.notes ?? '',
                width: 420,
              },
              (typed) => {
                const now = groupNamed(group.name);
                if (typed !== undefined && now && save(now.entries, typed.trim() || undefined))
                  by.tell('Its notes have been set.');
                window.show();
              },
            );
            return undefined;
          }
          if ('delete' in pressed) {
            if (!mayChange(by)) return (by.tell(NO_GROUP_ACCESS), state);
            if (group.usedBy > 0) {
              by.tell(
                `${group.usedBy} spawner${group.usedBy === 1 ? ' uses' : 's use'} the spawn group "${group.name}": give ${group.usedBy === 1 ? 'it' : 'them'} other entries first.`,
              );
              return state;
            }
            confirmThen(
              by,
              {
                title: 'Delete group',
                text: `Delete the spawn group "${group.name}"? It cannot be undone.`,
              },
              (agreed) => {
                if (!agreed || !mayChange(by)) return window.show();
                const problem = groups()?.remove(group.name);
                if (problem) by.tell(problem);
                else by.tell(`The spawn group "${group.name}" was deleted.`);
                window.show({ table: 0 });
              },
            );
            return undefined;
          }
          if ('set' in pressed) {
            const field =
              state.entry === undefined
                ? undefined
                : groupEntryFields(group, state.entry).find((one) => one.key === pressed.set);
            if (!field) return state;
            const done = (typed: string | undefined): void => {
              const now = groupNamed(group.name);
              if (
                typed !== undefined &&
                now &&
                save(entriesFrom(changeField(groupAsSpawner(now), field.key, typed)))
              )
                by.tell(`${field.label} has been set.`);
              window.show();
            };
            if (field.choose)
              pickFromThen(
                by,
                {
                  title: field.label,
                  items: field.choose,
                  label: (one) => one,
                  now: field.choose.find((one) => field.value.startsWith(one)) ?? '',
                },
                done,
              );
            else
              askThen(
                by,
                {
                  title: `Set ${field.label}`,
                  text: `Type ${field.ask}. It is ${field.value} now.`,
                  value: field.typed ?? '',
                  width: 380,
                },
                done,
              );
            return undefined;
          }
          return state;
        },
      });
    }

    command('spawngroup', {
      access: 'gm',
      usage: 'spawngroup [name]',
      help: 'shows the spawn groups in a window, to make, change and delete them: all of them, or one by name',
      run(by, args) {
        if (!groups()) return by.tell('No script on this shard keeps spawn groups.');
        const name = args.join(' ').trim();
        if (!name) return editGroups(by);
        const group = groupNamed(name);
        if (!group) return by.tell(`There is no spawn group "${name}". See [spawngroup.`);
        editGroups(by, group.name);
      },
    });

    // ---- [setspawner: a spawner changed by words ----

    /** What [setspawner takes, beside the spec's keys it sets as the window does. */
    const SETSPAWNER_USAGE =
      'Usage: [setspawner <id> [creature=<kind>] [count=<1-200>] [range=<0-300>] [respawn=<seconds>] [here] [name="<words>"] [tags=<a,b>] [group=<name | none>] [off=<yes | no>] [min=<seconds>] [max=<seconds>] [mode=<steady | wave | stages>] [perspawn=<n>] [wander=<tiles>] [sleep=<yes | no | tiles>] [season=<name>]. For anything else a spawner can be told, [spawneredit <id>.';
    /** Its words for the spec's keys, as the window's lines name them. */
    const SETSPAWNER_KEYS: Readonly<Record<string, string>> = {
      name: 'name',
      tags: 'tags',
      group: 'group',
      min: 'minDelay',
      max: 'maxDelay',
      mode: 'mode',
      perspawn: 'perSpawn',
      wander: 'wander',
      sleep: 'sleep',
      season: 'season',
      count: 'count',
      range: 'range',
      respawn: 'respawnSeconds',
    };

    command('setspawner', {
      access: 'gm',
      usage:
        'setspawner <id> [creature=<kind>] [count=<1-200>] [range=<0-300>] [respawn=<seconds>] [here] [name="<words>"] [tags=<a,b>] [group=<name | none>] [off=<yes | no>] [min=<s>] [max=<s>] [mode=<...>] ...',
      help: 'changes a spawner by words, keeping its number: what it keeps, how many, how far, how soon, its name, tags, group, waits and more, or (here) moves it to you; the rest in [spawneredit',
      run(by, args) {
        const id = int(args[0]);
        const was = id === undefined ? undefined : engine.spawner(id);
        if (id === undefined || !was) return by.tell('No spawner with that id. See [spawnerfind.');
        const said = [
          ...args
            .slice(1)
            .join(' ')
            .matchAll(/(\w+)(?:=("[^"]*"|\S*))?/g),
        ].map((m) => [m[1]!.toLowerCase(), (m[2] ?? '').replace(/^"|"$/g, '')] as const);
        if (said.length === 0)
          return by.tell(
            `Spawner ${id}: ${makesOf(was)} at ${was.x}, ${was.y} (range ${was.range}, respawn ${was.respawnSeconds} s). Say what to change, or [spawneredit ${id}.`,
          );
        let now: SpawnerRow = { ...was, spec: structuredClone(was.spec ?? {}) };
        let move = false;
        for (const [key, value] of said) {
          if (key === 'here' && !value) {
            move = true;
            continue;
          }
          if (key === 'creature' || key === 'kind') {
            if (was.spec?.group || (was.spec?.entries?.length ?? 0) > 1)
              return by.tell(
                `Spawner ${id} makes several kinds, or a group: change what it makes with [spawneredit ${id}.`,
              );
            const kind = value.toLowerCase();
            if (!engine.creatureKinds().includes(kind))
              return by.tell(`There is no creature called "${value}".`);
            const entries = now.spec?.entries;
            now = {
              ...now,
              kind,
              spec:
                entries?.length === 1
                  ? { ...now.spec, entries: [{ ...entries[0]!, kind }] }
                  : now.spec,
            };
            continue;
          }
          if (key === 'off') {
            const on = ['yes', 'y', 'on', 'true'].includes(value.toLowerCase())
              ? true
              : ['no', 'n', 'false'].includes(value.toLowerCase())
                ? false
                : undefined;
            if (on === undefined) return by.tell('Say off=yes or off=no.');
            const { off: _off, ...rest } = now.spec ?? {};
            void _off;
            now = { ...now, spec: on ? { ...rest, off: true } : rest };
            continue;
          }
          const field = SETSPAWNER_KEYS[key];
          if (!field) return by.tell(`"${key}" cannot be set here. ${SETSPAWNER_USAGE}`);
          const typed = key === 'group' && value.toLowerCase() === 'none' ? '' : value;
          const named = key === 'group' && typed ? (groupNamed(typed)?.name ?? typed) : typed;
          const made = changeField(now, field, named);
          if ('problem' in made) return by.tell(`Not changed: ${made.problem}`);
          now = { ...now, ...made.record, spec: made.spec };
        }
        const record = {
          ...(now.kind !== was.kind ? { kind: now.kind } : {}),
          ...(now.count !== was.count ? { count: now.count } : {}),
          ...(now.range !== was.range ? { range: now.range } : {}),
          ...(now.respawnSeconds !== was.respawnSeconds
            ? { respawnSeconds: now.respawnSeconds }
            : {}),
        };
        if (!keep(by, id, { spec: now.spec ?? {}, record })) return;
        if (move) engine.changeSpawner(id, { map: by.map, x: by.x, y: by.y, z: by.z });
        const after = engine.spawner(id)!;
        const kinds = after.spec?.group
          ? `of the group "${after.spec.group}"`
          : (after.spec?.entries?.length ? after.spec.entries : [{ kind: after.kind }])
              .map(entryName)
              .join(', ');
        by.tell(
          `Spawner ${id}: ${after.count} ${kinds} within ${after.range} tiles, respawning after ${after.respawnSeconds} s${after.spec?.off ? ', off' : ''}${move ? ', moved to you' : ''}.`,
        );
      },
    });

    command('spawneredit', {
      access: 'gm',
      usage: 'spawneredit [id | pick]',
      help: 'shows a spawner in a window, to see what it is doing and change what it makes, how and when: the nearest, or by id',
      run(by, args) {
        const said = args[0]?.toLowerCase();
        if (said && said !== 'pick') {
          const spawner = spawnerSaid(by, said);
          return spawner && edit(by, spawner.id);
        }
        const near = said === 'pick' ? undefined : nearest(by, NEAR);
        if (near) return edit(by, near.id);
        by.pickThen(
          (picked) => {
            const at = picked?.spot ?? picked?.being ?? picked?.thing?.spot;
            if (!at) return;
            // The one whose area covers the spot first, then the nearest.
            const found = spawnersNear(
              engine.spawners(by.map),
              { map: by.map, x: at.x, y: at.y },
              NEAR,
            )[0];
            if (!found)
              return by.tell(
                `No spawner places there, and none stands within ${NEAR} tiles of there.`,
              );
            edit(by, found.spawner.id);
          },
          'Click where the spawner places, or near it.',
          { ground: true },
        );
      },
    });

    command('spawnerfind', {
      access: 'gm',
      usage: 'spawnerfind <words>',
      help: 'lists the spawners whose name, notes, tags, kinds, group or source has the words, to open or go to',
      run(by, args) {
        const words = args.join(' ').trim().toLowerCase();
        if (!words) return by.tell('Usage: [spawnerfind <words>');
        const found = engine.spawners().filter((s) => {
          const spec = s.spec ?? {};
          return [
            spec.name,
            spec.notes,
            spec.group,
            spec.source,
            s.kind,
            String(s.id),
            ...(spec.tags ?? []),
            ...(spec.entries ?? []).map((one) => one.kind),
          ].some((one) => one?.toLowerCase().includes(words));
        });
        if (found.length === 0) return by.tell(`No spawner has "${words}".`);
        // Those on their own map first, nearest first; then the rest by number.
        found.sort((a, b) =>
          a.map === by.map && b.map === by.map
            ? away(a, by) - away(b, by)
            : a.map === by.map
              ? -1
              : b.map === by.map
                ? 1
                : a.id - b.id,
        );
        showList(
          by,
          `${found.length} ${found.length === 1 ? 'spawner has' : 'spawners have'} "${words}"`,
          found.slice(0, LIST_MOST).map((s) => listRow(s, s.map === by.map ? by : undefined)),
          found.length > LIST_MOST
            ? `The first ${LIST_MOST} of ${found.length}: say more words to find fewer.`
            : undefined,
        );
      },
    });

    command('spawnergo', {
      access: 'gm',
      usage: 'spawnergo <id>',
      help: 'takes you to a spawner',
      run(by, args) {
        if (args[0] === undefined) return by.tell('Usage: [spawnergo <id>');
        const spawner = spawnerSaid(by, args[0]);
        if (spawner) go(by, spawner);
      },
    });

    command('respawn', {
      access: 'gm',
      usage: 'respawn <id | here>',
      help: 'empties a spawner and fills it again at once, its stages begun afresh: by id, or the nearest',
      run(by, args) {
        if (args[0] === undefined) return by.tell('Usage: [respawn <id | here>');
        const spawner = spawnerSaid(by, args[0]);
        if (spawner) respawn(by, spawner.id);
      },
    });

    for (const [name, off] of [
      ['spawneroff', true],
      ['spawneron', false],
    ] as const)
      command(name, {
        access: 'gm',
        usage: `${name} <id | here>`,
        help: off
          ? 'turns a spawner off: kept, but making nothing, and what it has out taken away'
          : 'turns a spawner back on',
        run(by, args) {
          if (args[0] === undefined) return by.tell(`Usage: [${name} <id | here>`);
          const spawner = spawnerSaid(by, args[0]);
          if (!spawner) return;
          if (Boolean(spawner.spec?.off) === off)
            return by.tell(`Spawner ${spawner.id} is ${off ? 'off' : 'on'} already.`);
          if (
            keep(by, spawner.id, {
              spec: { ...structuredClone(spawner.spec ?? {}), off },
              record: {},
            })
          )
            by.tell(`Spawner ${spawner.id} is ${off ? 'off' : 'on'}.`);
        },
      });

    command('spawnershow', {
      access: 'gm',
      usage: 'spawnershow [range]',
      help: `lists the spawners near you with how far each is, and marks their areas for ${SHOW_SECONDS} seconds for you alone`,
      run(by, args) {
        const range = Math.min(64, Math.max(1, int(args[0]) ?? 24));
        const near = engine
          .spawners(by.map)
          .filter((s) => away(s, by) <= range)
          .sort((a, b) => away(a, by) - away(b, by));
        if (near.length === 0) return by.tell(`There is no spawner within ${range} tiles.`);
        showAreas(by, near);
        const marked = Math.min(near.length, SHOW_MOST);
        showList(
          by,
          `${near.length} ${near.length === 1 ? 'spawner' : 'spawners'} within ${range} tiles`,
          near.slice(0, LIST_MOST).map((s) => listRow(s, by)),
          `The nearest ${marked === near.length ? '' : `${marked} `}${marked === 1 ? 'has its area' : 'have their areas'} marked for ${SHOW_SECONDS} seconds: fire where each stands, sparkles round where it places.`,
        );
      },
    });
  },
  'Staff: spawners in the game, [spawneredit (a spawner in a window, to see what it is doing and change it), [spawngroup (the spawn groups in a window), [setspawner, [spawnerfind, [spawnergo, [respawn, [spawneron, [spawneroff and [spawnershow.',
);

// ---- previews -------------------------------------------------------------------------------

const sampleSpawner = (spec: SpawnerSpec, more: Partial<SpawnerRow> = {}): SpawnerRow => ({
  id: 1207,
  kind: 'orc',
  count: 8,
  map: 0,
  x: 1496,
  y: 1628,
  z: 0,
  range: 10,
  respawnSeconds: 120,
  spec,
  ...more,
});

const sampleStatus = (more: Partial<SpawnerStatus> = {}): SpawnerStatus => ({
  id: 1207,
  state: 'waiting',
  alive: 5,
  creatures: 5,
  items: 0,
  kills: 23,
  left: 1,
  nextIn: 42,
  ...more,
});

/** An orc camp as the window shows it, for the previews. */
export function sampleView(more: Partial<SpawnerView> = {}): SpawnerView {
  return {
    spawner: sampleSpawner({
      uid: 'orc-camp-yew',
      name: 'Orc camp by Yew',
      notes: 'Rebuilt after the fire.',
      tags: ['orcs', 'yew'],
      source: 'staff',
      entries: [
        { kind: 'orc', weight: 3, max: 6 },
        { kind: 'orc captain', max: 1, name: 'Gorbash', title: 'the Bloody', hue: 0x485 },
        { kind: 'orcish mage', weight: 2 },
        { kind: '0x0e75', item: true, max: 1, name: 'an orcish chest' },
      ],
      minDelay: 60,
      maxDelay: 300,
      perSpawn: 2,
      sleep: true,
      hours: { from: 20 * 60, to: 4 * 60 },
      trigger: { range: 8, cooldown: 600, message: 'You hear war drums.' },
    }),
    where: 'Felucca 1496, 1628, 0',
    status: sampleStatus(),
    mayChange: true,
    ...more,
  };
}

const editState = (more: Partial<SpawnerEditState> = {}): SpawnerEditState => ({
  id: 1207,
  page: 'make',
  table: 0,
  watch: false,
  ...more,
});

previews(
  'spawner',
  {
    'what it makes': () => spawnerSheet(sampleView(), editState()),
    'an entry opened, watching': () =>
      spawnerSheet(sampleView(), editState({ entry: 1, watch: true })),
    'refill, in stages': () =>
      spawnerSheet(
        sampleView({
          spawner: sampleSpawner({
            name: 'The crypt below',
            mode: 'stages',
            entries: [
              { kind: 'skeleton', stage: 0 },
              { kind: 'zombie', stage: 1 },
              { kind: 'lich', stage: 2, max: 1 },
            ],
            stages: [{ kills: 10 }, { kills: 20, resetMinutes: 30 }, { kills: 1, resetTo: 1 }],
          }),
          status: sampleStatus({ state: 'filling', stage: 1, stageKills: 7 }),
        }),
        editState({ page: 'refill' }),
      ),
    'where, in rectangles': () =>
      spawnerSheet(
        sampleView({
          spawner: sampleSpawner({
            rects: [
              { x1: 1480, y1: 1610, x2: 1510, y2: 1640 },
              { x1: 1520, y1: 1600, x2: 1530, y2: 1650 },
            ],
            zMin: -20,
            zMax: 10,
            wander: 20,
          }),
        }),
        editState({ page: 'where' }),
      ),
    'when, set off by players': () => spawnerSheet(sampleView(), editState({ page: 'when' })),
    'tools, looked at by one who may not change it': () =>
      spawnerSheet(
        sampleView({
          mayChange: false,
          status: sampleStatus({ state: 'unplaceable', problem: 'Nowhere to place near it.' }),
        }),
        editState({ page: 'tools' }),
      ),
    'a spawn group': () =>
      spawnerSheet(
        sampleView({
          spawner: sampleSpawner({ name: 'Graveyard', group: 'graveyard undead' }),
          groupEntries: [
            { kind: 'zombie', weight: 3 },
            { kind: 'skeleton', weight: 3 },
            { kind: 'ghoul' },
          ],
          status: sampleStatus({ state: 'asleep', alive: 0, creatures: 0 }),
        }),
        editState(),
      ),
    'a plain spawner, off': () =>
      spawnerSheet(
        sampleView({
          spawner: sampleSpawner({ off: true }, { kind: 'chicken', count: 4, range: 4 }),
          status: sampleStatus({ state: 'off', alive: 0, creatures: 0, kills: 0 }),
        }),
        editState(),
      ),
  },
  {
    description:
      '[spawneredit: a spawner, what it is doing, and its pages (what it makes, refill, where, when, tools), for staff.',
    file: import.meta.url,
  },
);

const sampleList = (count: number, near: boolean): SpawnerListRow[] =>
  Array.from({ length: count }, (_, i) => ({
    id: 1200 + i * 7,
    name: ['Orc camp by Yew', 'spawner 1207', 'The crypt below', 'Graveyard'][i % 4]!,
    makes: ['8 of orc, orcish mage', '4 of chicken', 'group "graveyard undead"'][i % 3]!,
    where: `Felucca ${1400 + i * 13}, ${1600 + i * 7}, 0`,
    ...(near ? { distance: 2 + i * 3 } : {}),
    state: (['full', 'waiting', 'asleep', 'unplaceable', 'off'] as const)[i % 5],
  }));

previews(
  'spawner list',
  {
    'found by words': () => spawnerListSheet('5 spawners have "orc"', sampleList(5, false), 0),
    'near, with their areas shown': () =>
      spawnerListSheet(
        '14 spawners within 24 tiles',
        sampleList(14, true),
        0,
        'The nearest 10 have their areas marked for 30 seconds: fire where each stands, sparkles round where it places.',
      ),
  },
  {
    description: '[spawnerfind and [spawnershow: spawners in a list, to open or go to, for staff.',
    file: import.meta.url,
  },
);

const sampleGroups: SpawnGroupRow[] = [
  {
    name: 'graveyard undead',
    notes: 'The undead of a town graveyard, at night.',
    entries: [
      { kind: 'zombie', weight: 3 },
      { kind: 'skeleton', weight: 3 },
      { kind: 'ghoul', max: 1, name: 'a rotting ghoul', hue: 0x455 },
    ],
    usedBy: 14,
  },
  {
    name: 'orc camp',
    entries: [
      { kind: 'orc', weight: 4 },
      { kind: 'orc captain', max: 1 },
    ],
    usedBy: 6,
  },
  {
    name: 'barnyard',
    entries: [{ kind: 'chicken' }, { kind: 'pig' }, { kind: 'sheep' }],
    usedBy: 0,
  },
];

previews(
  'spawn group',
  {
    'the groups': () => spawnGroupListSheet(sampleGroups, 0, true),
    'none yet': () => spawnGroupListSheet([], 0, true),
    'a group': () =>
      spawnGroupSheet(sampleGroups[0]!, { group: 'graveyard undead', table: 0 }, true),
    'an entry opened': () =>
      spawnGroupSheet(sampleGroups[0]!, { group: 'graveyard undead', entry: 2, table: 0 }, true),
    'looked at by one who may not change it': () =>
      spawnGroupSheet(sampleGroups[1]!, { group: 'orc camp', table: 0 }, false),
  },
  {
    description: '[spawngroup: the spawn groups, and one opened to change its entries, for staff.',
    file: import.meta.url,
  },
);
