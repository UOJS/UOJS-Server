import {
  OWNER,
  PLAYER,
  nameProblem,
  type Follows,
  type LevelDefinition,
} from '../accounts/access-levels.ts';
import { MAX_WEBHOOKS, checkWebhook, type ApiAccess } from '../api/access.ts';
import type { ServerContext } from '../network/connection.ts';
import { RUNNING } from '../version.ts';
import { eraOf, isEraKey } from '../world/eras.ts';
import { mayUse, MAY_ALL, type May } from './access.ts';
import { HttpError, type Action, type Body, type Read, type StaffPrincipal } from './admin-api.ts';
import { SettingsError, type ConfigStore } from './settings.ts';

/**
 * A shard's setup in a file, to set up another shard like it: on a new
 * machine, or beside it on the same login service. The export carries the
 * settings that make one shard like another (each setting says whether it is
 * one, `copied` in settings.ts), the access levels with what each may do,
 * what staff have set up of the scripts (their settings, and which are
 * switched off or mixed in from another era), and the API's webhooks without
 * their secrets. Never the accounts, the characters, the world, who holds which
 * level, nor any password, key or secret.
 *
 * An import shows first what it would change, each part checked on its own:
 * what is not valid here, or not this shard's to change, is listed with why
 * and left out. Applying it is the shard's Owner's, with their password.
 */

/** What a settings file says it is, and the form it is in. */
export const FILE_KIND = 'uojs-shard-settings';
export const FILE_FORMAT = 1;

/** What a settings file never carries, and why: said in the file, the preview and the docs. */
export const NOT_CARRIED: readonly string[] = [
  'Accounts, characters, houses, items and the rest of the world: an import sets a shard up, it does not copy one.',
  'Who holds which access level: staff are given their levels on each shard.',
  'The settings of one machine or one shard: where it listens, its ports and addresses, its folders, its login service, its name.',
  "Passwords, secrets and the API's keys: a webhook taken in is given a secret of its own.",
  "The firewall: it is about the people turned away, and a shard of a login service shares the service's.",
  'Spawners, designs and definitions made on the panel: they are part of the world, kept with it and its backups.',
  "Staff's own buttons and places, the help page queue and announcements: they are about people and times, not setup.",
];

const MAX_LEVELS = 40;
const LEVEL_KEY = /^[a-z0-9][a-z0-9-]{0,31}$/;
const PERMISSION = /^[a-z]+:[A-Za-z0-9_./-]{1,80}$/;
const SCRIPT_NAME = /^[a-z]+:[a-z0-9_.-]{1,80}$/;

/** A part of the file left out, or not taken, for one who may not read it: a level's permissions, or a key's scopes. */
const LEFT_OUT = {
  levels: 'The access levels: your access level, or key, may not see them (accounts).',
  scripts:
    "The scripts' settings and switches: your access level, or key, may not see them (content).",
  webhooks: 'Webhooks: your access level, or key, may not see them (events).',
} as const;

/** The parts of a settings file, as it is written. */
export interface SettingsFile {
  kind: typeof FILE_KIND;
  format: number;
  made: string;
  shard: string;
  commit: string | null;
  era: string;
  settings: Record<string, unknown>;
  levels?: LevelDefinition[];
  scripts?: { settings: Record<string, Record<string, unknown>>; off: string[]; mixed: string[] };
  webhooks?: { url: string; types: string[] }[];
  /** The parts this export left out, besides what no export carries, and why. */
  leftOut: string[];
  notCarried: readonly string[];
}

/** One thing of the file not taken in, and why, as a sentence. */
export interface Refused {
  part: 'file' | 'settings' | 'levels' | 'scripts' | 'webhooks';
  what: string;
  reason: string;
}

export interface ImportPlan {
  from: { shard: string; made: string; commit: string | null; era: string; eraName: string };
  /** The file's era, where it is not this shard's: an import never moves the world. */
  era: { file: string; here: string; note: string } | null;
  settings: {
    key: string;
    label: string;
    from: unknown;
    to: unknown;
    applies: 'now' | 'restart';
  }[];
  levels: {
    key: string;
    name: string;
    change: 'added' | 'changed';
    /** What is different, in words: its name, what it follows, the permissions turned on and off. */
    details: string[];
  }[];
  scriptSettings: {
    script: string;
    setting: string;
    label: string;
    from: unknown;
    to: unknown;
    /** For a script the import switches on: checked once the scripts are read again. */
    afterReading?: true;
    /**
     * For a script switched off here, or of another era, and left so: kept for when it is in use
     * again, and checked then by the script itself.
     */
    keptAside?: true;
    /** Changed here and not there: put back as the script has it (`to` is what that is). */
    reset?: true;
  }[];
  switches: { ref: string; on: boolean; mixed: boolean }[];
  webhooks: { url: string; host: string; types: string[] }[];
  /** How many of each part are already as the file has them. */
  same: { settings: number; levels: number; scriptSettings: number; webhooks: number };
  refused: Refused[];
  /** Whether anything would change. */
  changes: number;
  /** The settings among the changes that take effect only after a restart, by label. */
  restartFor: string[];
  notCarried: readonly string[];
}

/** A plan with what applying it needs besides what the preview shows. */
type FullPlan = ImportPlan & {
  /** The levels between Player and Owner as they would be. */
  newLevels: LevelDefinition[];
  /** Which scripts would be switched off and mixed in, where that would change. */
  nextSwitches: { off: string[]; mixed: string[] } | null;
};

/** What each "follows" is called on the Access levels page. */
const FOLLOWS_NAME: Readonly<Record<Follows, string>> = {
  player: 'Player',
  gm: 'Game master',
  admin: 'Admin',
};

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Words begun with a capital. */
const capital = (words: string): string => `${words.charAt(0).toUpperCase()}${words.slice(1)}`;

const sentence = (words: string): string =>
  `${words.charAt(0).toUpperCase()}${words.slice(1)}${/[.!?]$/.test(words) ? '' : '.'}`;

/** A script, as a preview names it: "system:pets" as "pets (system)". */
const scriptWords = (script: string): string => {
  const at = script.indexOf(':');
  return at < 0 ? script : `${script.slice(at + 1)} (${script.slice(0, at)})`;
};

/** A switched script, as a preview names it: its kind and name from "game/file.ts#system:pets". */
const refWords = (ref: string): string => scriptWords(ref.slice(ref.indexOf('#') + 1));

export function buildSettingsTransferApi(deps: {
  ctx: ServerContext;
  settings: ConfigStore;
  access: ApiAccess;
}): { reads: Record<string, Read>; actions: Record<string, Action> } {
  const { ctx, settings, access } = deps;
  const { roles } = ctx;

  /** Whether whoever asks is at the top of the shard: its Owner, a login service's admin, a key. */
  const atTop = (admin: string, staff?: StaffPrincipal): boolean =>
    (staff?.level ?? roles.levelOf(admin)) >= roles.topRank;

  // ---- export -----------------------------------------------------------------

  const exportFile = (admin: string, staff?: StaffPrincipal): SettingsFile => {
    // A key's scopes, or a level's permissions, as the request carries them (panel-requests.ts).
    const may: May = staff?.may ?? ((permission) => roles.may(admin, permission));
    const values = settings.values();
    const leftOut: string[] = [];
    const file: SettingsFile = {
      kind: FILE_KIND,
      format: FILE_FORMAT,
      made: new Date().toISOString(),
      shard: ctx.config.serverName,
      commit: RUNNING.commit,
      era: ctx.world.era,
      settings: Object.fromEntries(
        // Only those this shard uses: one its host or login service decides is not its to carry.
        settings
          .offered()
          .filter((spec) => spec.copied === true)
          .map((spec) => [spec.key, values[spec.key] ?? null]),
      ),
      leftOut,
      notCarried: NOT_CARRIED,
    };
    if (mayUse(may, '/api/levels', 'read')) file.levels = roles.definitions();
    else leftOut.push(LEFT_OUT.levels);
    if (mayUse(may, '/api/scripts', 'read')) file.scripts = ctx.scripts.setup();
    else leftOut.push(LEFT_OUT.scripts);
    if (settings.onService)
      leftOut.push(
        "Webhooks: a shard of a login service sends none of its own; they are set on the service's API page.",
      );
    else if (/^(key|game):/.test(admin))
      // An address is often a key in itself (a chat service's webhook): only the panel is shown it whole.
      leftOut.push(
        'Webhooks: an API key is not given their addresses whole. Export from the panel.',
      );
    else if (mayUse(may, '/api/webhooks', 'read'))
      // One switched off here stays off: it is left out rather than taken in switched on.
      file.webhooks = access.webhooks
        .filter((hook) => hook.enabled)
        .map((hook) => ({ url: hook.url, types: [...hook.types] }));
    else leftOut.push(LEFT_OUT.webhooks);
    return file;
  };

  // ---- reading a file ---------------------------------------------------------

  /** The file sent, checked to be one: what is wrong with it as a whole is a 400. */
  const fileOf = (body: Body): Record<string, unknown> => {
    const file = body['file'];
    if (!isObject(file) || file['kind'] !== FILE_KIND)
      throw new HttpError(400, 'That is not a UOJS settings file: export one from a shard first.');
    const format = file['format'];
    if (typeof format !== 'number' || !Number.isInteger(format) || format < 1)
      throw new HttpError(400, 'That settings file does not say its form: it cannot be read.');
    if (!isObject(file['settings']))
      throw new HttpError(400, 'That settings file has no settings in it.');
    return file;
  };

  /** A level of the file checked, or why it will not do. */
  const levelOf = (one: unknown): LevelDefinition | string => {
    if (!isObject(one)) return 'An access level in the file is not one.';
    const { key, name, follows, set } = one;
    if (typeof name !== 'string' || nameProblem(name))
      return `An access level has no name that will do${typeof name === 'string' ? `: ${nameProblem(name)}` : '.'}`;
    if (typeof key !== 'string' || !LEVEL_KEY.test(key) || key === PLAYER || key === OWNER)
      return `${name} has no key that will do.`;
    if (follows !== 'player' && follows !== 'gm' && follows !== 'admin')
      return `${name} follows neither Player, Game master nor Admin.`;
    const own: Record<string, boolean> = {};
    if (set !== undefined) {
      if (!isObject(set)) return `${name}'s permissions are not each true or false.`;
      const entries = Object.entries(set);
      if (entries.length > 5000) return `${name} has too many permissions.`;
      for (const [permission, value] of entries) {
        if (typeof value !== 'boolean' || !PERMISSION.test(permission))
          return `${name}: "${permission}" is not a permission set true or false.`;
        own[permission] = value;
      }
    }
    return { key, name: name.trim(), follows: follows as Follows, set: own };
  };

  /** What is different between a level here and the file's, in words. */
  const levelDifferences = (here: LevelDefinition, there: LevelDefinition): string[] => {
    const out: string[] = [];
    if (here.name !== there.name) out.push(`its name, ${here.name} to ${there.name}`);
    if (here.follows !== there.follows)
      out.push(`it follows ${FOLLOWS_NAME[there.follows]}, not ${FOLLOWS_NAME[here.follows]}`);
    const keys = new Set([...Object.keys(here.set), ...Object.keys(there.set)]);
    const on: string[] = [];
    const off: string[] = [];
    const unset: string[] = [];
    for (const key of [...keys].sort()) {
      if (here.set[key] === there.set[key]) continue;
      if (there.set[key] === true) on.push(key);
      else if (there.set[key] === false) off.push(key);
      else unset.push(key);
    }
    const list = (keys: string[]) =>
      `${keys.slice(0, 6).join(', ')}${keys.length > 6 ? ` and ${keys.length - 6} more` : ''}`;
    if (on.length) out.push(`turned on: ${list(on)}`);
    if (off.length) out.push(`turned off: ${list(off)}`);
    if (unset.length) out.push(`as it follows: ${list(unset)}`);
    return out;
  };

  /** Everything the file would change here, and everything it would not, with why. Changes nothing. */
  const plan = (file: Record<string, unknown>, may: May): FullPlan => {
    const refused: Refused[] = [];
    // A part whoever asks may not read is neither shown nor taken: said so instead.
    const mayRead = (
      path: string,
      part: 'levels' | 'scripts' | 'webhooks',
      present: boolean,
    ): boolean => {
      if (!present || mayUse(may, path, 'read')) return present;
      refused.push({ part, what: part, reason: LEFT_OUT[part] });
      return false;
    };
    const fileEra = typeof file['era'] === 'string' ? file['era'] : '';
    const here = ctx.world.era;
    const eraName = isEraKey(fileEra) ? eraOf(fileEra).name : fileEra || 'an era not said';
    const format = file['format'] as number;
    if (format > FILE_FORMAT)
      refused.push({
        part: 'file',
        what: 'The file',
        reason:
          'It was made by a newer UOJS: what this one does not know of it is listed here and left out.',
      });

    // The settings.
    const settingPlan = settings.importPlan(file['settings'] as Record<string, unknown>);
    for (const one of settingPlan.refused)
      refused.push({ part: 'settings', what: one.label, reason: one.reason });

    // The access levels: each of the file's put in place of the one with its key, or added after
    // the file's level below it. Levels only here are kept, and the order of those here is kept,
    // so nobody's rank changes but by what their level becomes.
    const levels: ImportPlan['levels'] = [];
    let sameLevels = 0;
    const definitions = roles.definitions();
    let newLevels = definitions;
    if (mayRead('/api/levels', 'levels', file['levels'] !== undefined)) {
      if (!Array.isArray(file['levels']))
        refused.push({ part: 'levels', what: 'The access levels', reason: 'They are not a list.' });
      else {
        const result = [...definitions];
        let after = -1;
        const seen = new Set<string>();
        for (const one of file['levels'] as unknown[]) {
          const level = levelOf(one);
          if (typeof level === 'string') {
            refused.push({ part: 'levels', what: 'An access level', reason: level });
            continue;
          }
          if (seen.has(level.key)) {
            refused.push({
              part: 'levels',
              what: level.name,
              reason: `${level.name}: the file has a level with its key twice.`,
            });
            continue;
          }
          seen.add(level.key);
          const at = result.findIndex((kept) => kept.key === level.key);
          const clash = result.find(
            (kept) =>
              kept.key !== level.key && kept.name.toLowerCase() === level.name.toLowerCase(),
          );
          if (clash) {
            refused.push({
              part: 'levels',
              what: level.name,
              reason: `${level.name}: a level here is called ${clash.name} already. Rename one of them first.`,
            });
            if (at >= 0) after = at;
            continue;
          }
          if (at >= 0) {
            const details = levelDifferences(result[at]!, level);
            if (details.length === 0) sameLevels++;
            else {
              levels.push({ key: level.key, name: level.name, change: 'changed', details });
              result[at] = level;
            }
            after = at;
            continue;
          }
          if (result.length >= MAX_LEVELS) {
            refused.push({
              part: 'levels',
              what: level.name,
              reason: `${level.name}: a shard has at most ${MAX_LEVELS} levels.`,
            });
            continue;
          }
          result.splice(after + 1, 0, level);
          after++;
          levels.push({
            key: level.key,
            name: level.name,
            change: 'added',
            details: [
              `follows ${FOLLOWS_NAME[level.follows]}`,
              ...levelDifferences({ ...level, set: {} }, level).filter(
                (words) => !words.startsWith('its name'),
              ),
            ],
          });
        }
        newLevels = result;
      }
    }

    // The scripts: which are switched off or mixed in, then their settings.
    const switches: ImportPlan['switches'] = [];
    const scriptSettings: ImportPlan['scriptSettings'] = [];
    let sameScriptSettings = 0;
    const scripts = file['scripts'];
    let nextOff: string[] | undefined;
    let nextMixed: string[] | undefined;
    if (mayRead('/api/scripts', 'scripts', scripts !== undefined)) {
      if (!isObject(scripts))
        refused.push({
          part: 'scripts',
          what: 'The scripts',
          reason: 'They are not in a form that can be read.',
        });
      else {
        const now = ctx.scripts.setup();
        // A list missing, or not one, leaves the switches here as they are: only a list, empty or not, sets them.
        const refs = (list: unknown, what: string): string[] | undefined => {
          if (list === undefined) return undefined;
          if (
            !Array.isArray(list) ||
            list.some((ref) => typeof ref !== 'string' || ref.length > 300)
          ) {
            refused.push({
              part: 'scripts',
              what,
              reason: `${what} are not a list of scripts: those here are left as they are.`,
            });
            return undefined;
          }
          return [...new Set(list as string[])];
        };
        const off = new Set(now.off);
        const mixed = new Set(now.mixed);
        // Switched off there: switched off here, where this shard has the script.
        const fileOff = refs(scripts['off'], 'The scripts switched off');
        for (const ref of fileOff ?? []) {
          const state = ctx.scripts.scriptState(ref);
          if (state === undefined || state === 'outOfEra') {
            refused.push({
              part: 'scripts',
              what: refWords(ref),
              reason: `${capital(refWords(ref))} is switched off there, and is ${state === undefined ? 'no script of this shard' : 'of another era here, and not in use anyway'}.`,
            });
            continue;
          }
          if (state === 'on' || state === 'mixed') {
            off.add(ref);
            switches.push({ ref, on: false, mixed: false });
          }
        }
        // Switched off here and on there: switched on.
        for (const ref of fileOff ? now.off : [])
          if (!fileOff?.includes(ref)) {
            off.delete(ref);
            switches.push({ ref, on: true, mixed: false });
          }
        // Mixed in from another era there: mixed in here, where it is of another era here too.
        const fileMixed = refs(scripts['mixed'], 'The scripts mixed in');
        for (const ref of fileMixed ?? []) {
          const state = ctx.scripts.scriptState(ref);
          if (state === 'mixed') continue;
          // Switched off here, of another era, and switched on by this import: mixed in, as asked.
          const offHereOfAnother =
            state === 'off' && !off.has(ref) && ctx.scripts.offOfAnotherEra(ref);
          if (offHereOfAnother) {
            // Told once, as mixed in, rather than also as switched on.
            const plain = switches.findIndex((one) => one.ref === ref && one.on && !one.mixed);
            if (plain >= 0) switches.splice(plain, 1);
          }
          if (state === 'outOfEra' || offHereOfAnother) {
            mixed.add(ref);
            switches.push({ ref, on: true, mixed: true });
            continue;
          }
          refused.push({
            part: 'scripts',
            what: refWords(ref),
            reason:
              state === undefined
                ? `${capital(refWords(ref))} is mixed in there from another era, and is no script of this shard.`
                : `${capital(refWords(ref))} is mixed in there from another era, and is of this shard's era: it is in use here as it is.`,
          });
        }
        for (const ref of fileMixed ? now.mixed : [])
          if (!fileMixed?.includes(ref)) {
            mixed.delete(ref);
            switches.push({ ref, on: false, mixed: true });
          }
        if (switches.length > 0) {
          nextOff = [...off];
          nextMixed = [...mixed];
        }
        // Scripts switched on by the import offer their settings only once they are read again.
        const switchedOn = switches.filter((one) => one.on).map((one) => one.ref.toLowerCase());
        const waitsForReading = (script: string): boolean =>
          switchedOn.some((ref) => ref.endsWith(`#${script}`));

        const fileSettings = scripts['settings'];
        if (fileSettings !== undefined && !isObject(fileSettings))
          refused.push({
            part: 'scripts',
            what: "The scripts' settings",
            reason: "The scripts' settings are not in a form that can be read.",
          });
        else
          for (const [script, values] of Object.entries(fileSettings ?? {})) {
            const named = scriptWords(script);
            if (!SCRIPT_NAME.test(script) || !isObject(values)) {
              refused.push({
                part: 'scripts',
                what: named,
                reason: `${capital(named)}: its settings cannot be read.`,
              });
              continue;
            }
            for (const [setting, value] of Object.entries(values)) {
              const checked = ctx.scripts.settingCheck(script, setting, value);
              if ('unknown' in checked) {
                if (waitsForReading(script))
                  scriptSettings.push({
                    script,
                    setting,
                    label: setting,
                    from: null,
                    to: value,
                    afterReading: true,
                  });
                else if (ctx.scripts.keptAside(script)) {
                  const kept = now.settings[script]?.[setting];
                  if (!['number', 'boolean', 'string'].includes(typeof value))
                    refused.push({
                      part: 'scripts',
                      what: `${named}: ${setting}`,
                      reason: `${capital(named)}, ${setting}: a setting is a number, yes or no, or words.`,
                    });
                  else if (kept === value) sameScriptSettings++;
                  else
                    scriptSettings.push({
                      script,
                      setting,
                      label: setting,
                      from: kept ?? null,
                      to: value,
                      keptAside: true,
                    });
                } else
                  refused.push({
                    part: 'scripts',
                    what: `${named}: ${setting}`,
                    reason: `${capital(named)} offers no setting "${setting}" here.`,
                  });
                continue;
              }
              if (checked.problem) {
                refused.push({
                  part: 'scripts',
                  what: `${named}: ${checked.label}`,
                  reason: `${capital(named)}, ${checked.label}: ${sentence(checked.problem)}`,
                });
                continue;
              }
              if (checked.now === value) {
                sameScriptSettings++;
                continue;
              }
              scriptSettings.push({
                script,
                setting,
                label: checked.label,
                from: checked.now,
                to: value,
              });
            }
          }
        // Changed here and as the script has it there: put back. Only where the file gives the
        // scripts' settings: without them it says nothing of what is changed there.
        if (isObject(fileSettings))
          for (const [script, kept] of Object.entries(now.settings)) {
            const there = isObject(fileSettings) ? fileSettings[script] : undefined;
            for (const setting of Object.keys(kept)) {
              if (isObject(there) && setting in there) continue;
              const checked = ctx.scripts.settingCheck(script, setting, undefined);
              if ('unknown' in checked) {
                // Kept for a script switched off here: forgotten, as it is not there; for one the
                // import switches on, once it is read again. One no script here offers any more is
                // not in use: nothing to put back.
                if (ctx.scripts.keptAside(script))
                  scriptSettings.push({
                    script,
                    setting,
                    label: setting,
                    from: kept[setting],
                    to: null,
                    ...(waitsForReading(script) ? { afterReading: true } : { keptAside: true }),
                    reset: true,
                  });
                continue;
              }
              if (checked.now === checked.default) {
                sameScriptSettings++;
                continue;
              }
              scriptSettings.push({
                script,
                setting,
                label: checked.label,
                from: checked.now,
                to: checked.default,
                reset: true,
              });
            }
          }
      }
    }

    // Webhooks: one to an address that has one here already is left as it is.
    const webhooks: ImportPlan['webhooks'] = [];
    let sameWebhooks = 0;
    const hooks = file['webhooks'];
    if (mayRead('/api/webhooks', 'webhooks', hooks !== undefined)) {
      if (settings.onService)
        refused.push({
          part: 'webhooks',
          what: 'Webhooks',
          reason:
            "This shard is on a login service, which sends the events of every shard: webhooks are set on the service's API page.",
        });
      else if (!Array.isArray(hooks))
        refused.push({ part: 'webhooks', what: 'Webhooks', reason: 'They are not a list.' });
      else
        for (const one of hooks as unknown[]) {
          if (!isObject(one) || typeof one['url'] !== 'string' || !Array.isArray(one['types'])) {
            refused.push({
              part: 'webhooks',
              what: 'A webhook',
              reason: 'A webhook in the file cannot be read.',
            });
            continue;
          }
          const url = one['url'];
          let host: string;
          try {
            host = new URL(url).host;
          } catch {
            refused.push({
              part: 'webhooks',
              what: 'A webhook',
              reason: 'A webhook has no address that will do.',
            });
            continue;
          }
          // One the shard has, or one listed earlier in the file: each address is sent to once,
          // with every event either asks for.
          const same = new URL(url).toString();
          const earlier = webhooks.find((hook) => new URL(hook.url).toString() === same);
          if (earlier) {
            const types = (one['types'] as unknown[]).filter(
              (t): t is string => typeof t === 'string',
            );
            // Checked on its own first, so a fault in it is told, not lost in the merging.
            const alone = checkWebhook(url, types, !ctx.config.hosted);
            if (typeof alone === 'string') {
              refused.push({
                part: 'webhooks',
                what: host,
                reason: `The webhook to ${host}: ${alone}`,
              });
              continue;
            }
            const checked = checkWebhook(
              url,
              [...new Set([...earlier.types, ...types])],
              !ctx.config.hosted,
            );
            if (typeof checked !== 'string') earlier.types = checked.wanted;
            continue;
          }
          if (access.webhooks.some((hook) => hook.url === same)) {
            sameWebhooks++;
            continue;
          }
          const types = (one['types'] as unknown[]).filter(
            (t): t is string => typeof t === 'string',
          );
          const checked = checkWebhook(url, types, !ctx.config.hosted);
          if (typeof checked === 'string') {
            refused.push({
              part: 'webhooks',
              what: host,
              reason: `The webhook to ${host}: ${checked}`,
            });
            continue;
          }
          if (access.webhooks.length + webhooks.length >= MAX_WEBHOOKS) {
            refused.push({
              part: 'webhooks',
              what: host,
              reason: `The webhook to ${host}: a shard has at most ${MAX_WEBHOOKS} webhooks.`,
            });
            continue;
          }
          webhooks.push({ url, host, types: checked.wanted });
        }
    }

    const changes =
      settingPlan.changes.length +
      levels.length +
      scriptSettings.length +
      switches.length +
      webhooks.length;
    return {
      from: {
        shard: typeof file['shard'] === 'string' ? file['shard'] : '',
        made: typeof file['made'] === 'string' ? file['made'] : '',
        commit: typeof file['commit'] === 'string' ? file['commit'] : null,
        era: fileEra,
        eraName,
      },
      era:
        fileEra && fileEra !== here
          ? {
              file: eraName,
              here: eraOf(here).name,
              note: `The file is from a shard in ${eraName}, and this one is in ${eraOf(here).name}. An import never moves the world: move it on the Settings page's era card first if it should be the same. Scripts and their settings are taken as this era has them.`,
            }
          : null,
      settings: settingPlan.changes,
      levels,
      scriptSettings,
      switches,
      webhooks,
      same: {
        settings: settingPlan.same.length,
        levels: sameLevels,
        scriptSettings: sameScriptSettings,
        webhooks: sameWebhooks,
      },
      refused,
      changes,
      restartFor: settingPlan.changes
        .filter((one) => one.applies === 'restart')
        .map((one) => one.label),
      notCarried: NOT_CARRIED,
      newLevels,
      nextSwitches: nextOff && nextMixed ? { off: nextOff, mixed: nextMixed } : null,
    };
  };

  /** The other actions an import is as good as, whose permissions it needs too. */
  const alsoNeeds = (body: Body): string[] => {
    if (body['dryRun'] === true) return [];
    let found: FullPlan;
    try {
      // Everything the file would change, whatever whoever asks may read: what they may not change refuses it.
      found = plan(fileOf(body), MAY_ALL);
    } catch {
      return [];
    }
    return [
      ...settings.actionsOf(Object.fromEntries(found.settings.map((one) => [one.key, one.to]))),
      ...(found.levels.length ? ['/api/levels/save'] : []),
      ...(found.scriptSettings.length ? ['/api/scripts/setting'] : []),
      ...(found.switches.length ? ['/api/scripts/switch'] : []),
      ...(found.webhooks.length ? ['/api/webhooks/create'] : []),
    ];
  };

  const reads: Record<string, Read> = {
    // This shard's setup as a file, to set another up like it.
    '/api/settings/export': (admin, _query, staff) => exportFile(admin, staff),
  };

  const actions: Record<string, Action> = {
    // Another shard's settings file: what it would change (`dryRun`), or changed, with the Owner's password.
    '/api/settings/import': {
      sensitive: (body) => body['dryRun'] !== true,
      alsoNeeds,
      run: async (body, admin, asked) => {
        if (!atTop(admin, asked?.staff))
          throw new HttpError(
            403,
            roles.waitingForOwner && !ctx.loginService
              ? "Only the shard's Owner may import settings. This shard has no Owner yet: claim the level on the Access levels page first."
              : "Only the shard's Owner may import settings.",
          );
        const file = fileOf(body);
        const found = plan(
          file,
          asked?.staff?.may ?? ((permission) => roles.may(admin, permission)),
        );
        const { newLevels, nextSwitches, ...preview } = found;
        if (body['dryRun'] === true)
          return {
            message:
              found.changes === 0
                ? 'Nothing in the file is different here.'
                : `The file would change ${found.changes} ${found.changes === 1 ? 'thing' : 'things'} here.`,
            data: { plan: preview },
          };
        if (found.changes === 0)
          return 'Nothing in the file is different here, so nothing was changed.';

        const done: string[] = [];
        const notTaken: string[] = found.refused.map((one) => one.reason);
        // The settings: checked one by one already, so these are taken together.
        if (found.settings.length > 0) {
          try {
            const result = settings.update(
              Object.fromEntries(found.settings.map((one) => [one.key, one.to])),
            );
            if (result.now.length) done.push(`settings changed now: ${result.now.join(', ')}`);
            if (result.afterRestart.length)
              done.push(`settings saved for the next restart: ${result.afterRestart.join(', ')}`);
          } catch (error) {
            if (error instanceof SettingsError) throw new HttpError(400, error.message);
            throw error;
          }
        }
        if (found.levels.length > 0) {
          roles.saveLevels(newLevels);
          done.push(
            `access levels ${found.levels.map((one) => `${one.change === 'added' ? 'added' : 'changed'}: ${one.name}`).join(', ')}`,
          );
        }
        // Each webhook's new secret is handed back once, to whoever imported it, for its receiver; never in the message, which is recorded.
        const secrets = found.webhooks.map((hook) => {
          const made = access.createWebhook(hook.url, hook.types, admin, !ctx.config.hosted);
          return { id: made.id, url: made.url, host: hook.host, secret: made.secret };
        });
        if (found.webhooks.length > 0)
          done.push(
            `webhooks added, each with a secret of its own: ${found.webhooks.map((one) => one.host).join(', ')}`,
          );
        // The scripts' settings: those of scripts in use now before any are switched, so one this
        // import switches off keeps them for when it is on again; those of scripts it switches on
        // once they are read. Each is checked again as it is set.
        let scriptCount = 0;
        const setScripts = (afterReading: boolean): void => {
          for (const one of found.scriptSettings) {
            if ((one.afterReading === true) !== afterReading) continue;
            try {
              // Put back for a script read again that no longer offers it: simply forgotten.
              const forget =
                one.reset &&
                one.afterReading &&
                'unknown' in ctx.scripts.settingCheck(one.script, one.setting, undefined);
              if (one.keptAside || forget)
                ctx.scripts.keepSetting(
                  one.script,
                  one.setting,
                  one.reset ? undefined : (one.to as number | boolean | string),
                );
              else ctx.scripts.setSetting(one.script, one.setting, one.reset ? undefined : one.to);
              scriptCount++;
            } catch (error) {
              notTaken.push(
                `${capital(scriptWords(one.script))}, ${one.label}: ${sentence(error instanceof Error ? error.message : String(error))}`,
              );
            }
          }
        };
        setScripts(false);
        if (nextSwitches) {
          await ctx.scripts.setSwitches(nextSwitches.off, nextSwitches.mixed);
          done.push(`scripts switched, and read again: ${found.switches.length}`);
        }
        setScripts(true);
        if (scriptCount > 0) done.push(`script settings changed: ${scriptCount}`);
        const from = found.from.shard ? ` from ${found.from.shard}` : '';
        return {
          message: `Settings imported${from}: ${done.join('; ')}.${notTaken.length ? ` Not taken: ${notTaken.length} (the preview says why).` : ''}`,
          data: { plan: preview, notTaken, webhookSecrets: secrets },
        };
      },
    },
  };

  return { reads, actions };
}
