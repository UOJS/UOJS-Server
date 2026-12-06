import { system, type Being } from '@uojs/server/scripting';
import {
  dataTable,
  errorSheet,
  errorThen,
  previews,
  sample,
  text,
  window,
  windowKind,
  type Laid,
} from '../_ui/index.ts';

/**
 * Moderation in the game: staff's [warn, [history, [note, [ban and [unban.
 *
 * - "[warn <reason>" (game master) and a click on a player: they are shown a window with the
 *   warning and told it in their journal; one who is not in the game is shown it as they next log
 *   in. It is written on their account's history and counted there (the panel shows how many).
 * - "[history" (game master) and a click on a player: their account's history of moderation in a
 *   window, newest first: every jailing, squelch, freeze, kick, ban, warning and note, by whom,
 *   when and why.
 * - "[note <text>" (game master) and a click on a player: a note on their account, as the panel's
 *   account comments are.
 * - "[ban [time] [reason]" (administrator) and a click on a player: their account is banned, for
 *   good or for a time (30m, 12h, 7d, 2w: minutes, hours, days, weeks), with the reason. They are
 *   told until when and why, and put out of the game a few seconds later. A timed ban ends on its
 *   own. Where the shard shares its accounts, the ban is made on the login service, for every shard.
 * - "[unban <account>" (administrator): lifts the ban on an account by its name.
 *
 * The panel and the API do the same (/api/characters/warn, /api/accounts/ban), and warn through
 * this script's "moderation" service. The history itself is the server's: every step of
 * moderation it hears of is written there, whichever way it came.
 */

/** A warning's window, and an account history's. */
const WARNING_WINDOW = windowKind(0x5340, import.meta.url, 'staff warning');
const HISTORY_WINDOW = windowKind(0x5341, import.meta.url, 'account history');

/** The units of a ban's length: minutes, hours, days, weeks. */
const UNITS: Readonly<Record<string, number>> = {
  m: 60_000,
  h: 3_600_000,
  d: 86_400_000,
  w: 7 * 86_400_000,
};
/** The longest a timed ban may be, as the server takes it: ten years. */
const LONGEST_BAN_MS = 3650 * 86_400_000;

/** A ban's length as staff type it (30m, 12h, 7d, 2w), in milliseconds; undefined if it is not one. */
export function banLength(word: string | undefined): number | undefined {
  const found = /^(\d{1,6})([mhdw])$/i.exec(word ?? '');
  if (!found) return undefined;
  const ms = Number(found[1]) * UNITS[found[2]!.toLowerCase()]!;
  return ms > 0 && ms <= LONGEST_BAN_MS ? ms : undefined;
}

/** A moment as players read it, in UTC: "5 Dec 2026, 14:30 UTC". */
export function moment(at: number | string): string {
  const date = new Date(at);
  const months = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
  const two = (n: number) => String(n).padStart(2, '0');
  return `${date.getUTCDate()} ${months[date.getUTCMonth()]} ${date.getUTCFullYear()}, ${two(date.getUTCHours())}:${two(date.getUTCMinutes())} UTC`;
}

/** The words of a warning, as its window and the journal say it. */
export const warningWords = (reason: string): string =>
  `You have been warned by staff: ${reason} Further trouble may see you jailed or banned.`;

/** A warning's window: a heading in the theme's warning tone, the words, and an OKAY. */
export function warningSheet(reason: string): Laid<'okay'> {
  return errorSheet({
    title: 'A warning from staff',
    text: warningWords(reason),
    kind: WARNING_WINDOW,
    width: 340,
  });
}

/** A step of an account's history, as [history lists it. */
export interface HistoryRow {
  at: string;
  what: string;
  by: string;
  about: string;
}

/** What each step is called in the window. */
const STEP_WORDS: Readonly<Record<string, string>> = {
  jail: 'Jailed',
  release: 'Released',
  squelch: 'Squelched',
  unsquelch: 'Unsquelched',
  freeze: 'Frozen',
  unfreeze: 'Unfrozen',
  kick: 'Kicked',
  ban: 'Banned',
  unban: 'Ban lifted',
  warn: 'Warned',
  'paging-off': 'Paging stopped',
  'paging-on': 'Paging allowed',
  firewall: 'Firewalled',
  note: 'Note',
};

/** An account's history of moderation, newest first, over pages. */
export function historySheet(
  account: string,
  rows: readonly HistoryRow[],
  page: number,
): Laid<{ page: number }> {
  return window<{ page: number }>(
    {
      title: `History of ${account}: ${rows.length} ${rows.length === 1 ? 'step' : 'steps'}`,
      width: 620,
      height: 420,
      kind: HISTORY_WINDOW,
    },
    dataTable<HistoryRow, { page: number }>({
      columns: [
        { title: 'When', width: 'fit' },
        { title: 'What', width: 'fit' },
        { title: 'By', width: 'fit' },
        { title: 'About' },
      ],
      rows,
      page,
      stripes: true,
      pager: { turn: (to) => ({ page: to }) },
      cells: (one) => [
        text(one.at),
        text(one.what),
        text(one.by, { crop: true }),
        text(one.about, { crop: true, width: 'grow' }),
      ],
      empty: text('Staff have done nothing to this account.'),
    }),
  );
}

const sampleHistory = (count: number): HistoryRow[] =>
  sample.names(count).map((name, i) => ({
    at: moment(Date.UTC(2026, 11, 5 - (i % 28), 14, i % 60)),
    what: Object.values(STEP_WORDS)[i % 14]!,
    by: ['Seer Ana', 'GM Bram', 'admin'][i % 3]!,
    about: `${name}: ${['spamming the bank', 'harassment in Britain', '', 'macroing unattended'][i % 4]}`,
  }));

previews(
  'moderation',
  {
    'a warning': () => warningSheet('Please stop spamming the Britain bank with sales.'),
    'an account history, a few steps': () => historySheet('account7', sampleHistory(4), 0),
    'a long history, the last page': () => historySheet('account7', sampleHistory(40), 2),
  },
  {
    description:
      '[warn and [history: a warning shown to a player, and an account history for staff.',
    file: import.meta.url,
  },
);

/** Warnings waiting for players who were not in the game, by character serial. */
type Pending = Record<string, { by: string; reason: string; at: number }[]>;

/** What the moderation script offers the panel and the API. */
export interface ModerationService {
  /** Warns a player: shown now, or as they next log in. An error if there is no such player. */
  warn(serial: number, by: string, reason: string): { delivered: boolean } | { error: string };
}

export default system(
  'moderation',
  ({ engine, shard, store, provide, command, onLogin }) => {
    const NO_ACCESS = 'You do not have the required access level to do this.';
    const pending = (): Pending => store.get<Pending>('pending') ?? {};
    /** Whether staff may do this to someone: a player, or staff of a lower rank. */
    const mayModerate = (by: Being, who: Being): boolean =>
      !who.is(by) && (!who.isStaff || by.staffRank > who.staffRank);

    /** Shows a warning: the window, and the journal. */
    const show = (who: Being, reason: string): void => {
      who.tell(warningWords(reason));
      errorThen(
        who,
        {
          title: 'A warning from staff',
          text: warningWords(reason),
          kind: WARNING_WINDOW,
          width: 340,
        },
        () => undefined,
      );
    };

    function warn(
      serial: number,
      by: string,
      reason: string,
    ): { delivered: boolean } | { error: string } {
      const words = reason
        .replace(/[\u0000-\u001f\u007f]/g, ' ')
        .trim()
        .slice(0, 300);
      if (!words) return { error: 'Say what the warning is for.' };
      const record = engine.character(serial);
      if (!record) return { error: 'There is no such character.' };
      const who = shard.being(serial);
      const there = who !== undefined && !who.gone && who.connected;
      if (there) show(who, words);
      else
        store.set('pending', {
          ...pending(),
          [serial]: [...(pending()[serial] ?? []), { by, reason: words, at: Date.now() }],
        });
      engine.announce('staff.warned', {
        serial,
        name: who?.name ?? record.name,
        account: engine.accountOfCharacter(serial) ?? '',
        by,
        reason: words,
        delivered: there,
      });
      return { delivered: there };
    }

    // A warning given while they were away is shown as they come back.
    onLogin((who) => {
      const waiting = pending()[who.serial];
      if (!waiting) return;
      const rest = { ...pending() };
      delete rest[who.serial];
      store.set('pending', rest);
      for (const one of waiting) show(who, one.reason);
    });

    /** Asks staff to click a player, and does it to them if they may. */
    const onPlayer = (by: Being, prompt: string, then: (who: Being) => void): void => {
      by.tell(prompt);
      by.pickThen(
        (picked) => {
          const who = picked?.being;
          if (!who?.isPlayer) return by.tell('That is not a player.');
          if (!mayModerate(by, who)) return by.tell(NO_ACCESS);
          then(who);
        },
        undefined,
        { ground: false },
      );
    };
    const failed = (by: Being, what: string) => (error: unknown) =>
      by.tell(`${what}: ${error instanceof Error ? error.message : String(error)}`);

    command('warn', {
      access: 'gm',
      usage: 'warn <reason>',
      help: "warns a player you click: they are shown it in a window (or as they next log in), and it is written on their account's history",
      run(by, args) {
        const reason = args.join(' ').trim();
        if (!reason) return by.tell('Usage: [warn <reason>');
        onPlayer(by, 'Whom do you wish to warn?', (who) => {
          const done = warn(who.serial, by.name, reason);
          by.tell(
            'error' in done
              ? done.error
              : done.delivered
                ? `${who.name} is warned.`
                : `${who.name} is warned, and will be shown it as they next log in.`,
          );
        });
      },
    });

    command('history', {
      access: 'gm',
      help: 'shows the account history of a player you click: every warning, jailing, squelch, kick, ban and note, newest first',
      run(by) {
        onPlayer(by, 'Whose history do you wish to see?', (who) => {
          const account = who.account;
          const steps = account ? engine.accountHistory(account) : undefined;
          if (!account || !steps) return by.tell('They have no account.');
          const rows: HistoryRow[] = [...steps].reverse().map((step) => ({
            at: moment(step.at),
            what: STEP_WORDS[step.what] ?? step.what,
            by: step.by,
            about: [
              step.character?.name,
              step.until ? `until ${moment(step.until)}` : undefined,
              step.entry,
              step.reason,
            ]
              .filter((one) => one)
              .join(': '),
          }));
          const open = (page: number): void =>
            void historySheet(account, rows, page).showThen(by, (answer) => {
              if (answer?.pressed) open(answer.pressed.page);
            });
          open(0);
        });
      },
    });

    command('note', {
      access: 'gm',
      usage: 'note <text>',
      help: "writes a note on the account of a player you click, as the panel's account comments",
      run(by, args) {
        const words = args.join(' ').trim();
        if (!words) return by.tell('Usage: [note <text>');
        onPlayer(by, 'On whose account do you wish to write?', (who) => {
          const account = who.account;
          if (!account) return by.tell('They have no account.');
          void engine
            .noteAccount(account, by.name, words)
            .then(
              (written) =>
                by.tell(written ? `The note is on ${account}.` : 'It could not be written.'),
              failed(by, 'It could not be written'),
            );
        });
      },
    });

    command('ban', {
      access: 'admin',
      usage: 'ban [time] [reason]',
      help: 'bans the account of a player you click, for good or for a time (30m, 12h, 7d, 2w), with a reason; they are told why and until when, and disconnected',
      run(by, args) {
        const length = banLength(args[0]);
        const reason = (length !== undefined ? args.slice(1) : args).join(' ').trim();
        if (length === undefined && /^\d+[a-z]*$/i.test(args[0] ?? ''))
          return by.tell(
            'A ban lasts minutes, hours, days or weeks: 30m, 12h, 7d or 2w (ten years at most). Leave it out for a ban for good.',
          );
        onPlayer(by, 'Whom do you wish to ban?', (who) => {
          const account = who.account;
          if (!account) return by.tell('They have no account.');
          const until = length !== undefined ? Date.now() + length : undefined;
          // Where the shard shares its accounts with others, the ban is made on the login service, for all of them.
          void engine
            .banAccount(account, true, {
              by: by.name,
              ...(reason ? { reason } : {}),
              ...(until !== undefined ? { until } : {}),
            })
            .then(
              () =>
                by.tell(
                  `${account} is banned ${until !== undefined ? `until ${moment(until)}` : 'for good'}. [unban ${account} lifts it.`,
                ),
              failed(by, 'They could not be banned'),
            );
        });
      },
    });

    command('unban', {
      access: 'admin',
      usage: 'unban <account>',
      help: 'lifts the ban on an account, by its name',
      run(by, args) {
        const account = args.join(' ').trim();
        if (!account) return by.tell('Usage: [unban <account>');
        void engine
          .banAccount(account, false, { by: by.name })
          .then(
            (found) =>
              by.tell(
                found ? `The ban on ${account} is lifted.` : `There is no account "${account}".`,
              ),
            failed(by, 'The ban could not be lifted'),
          );
      },
    });

    provide('moderation', { warn } satisfies ModerationService);
  },
  "Moderation in the game: staff's [warn, [history, [note, [ban (for good or for a time, with a reason) and [unban.",
);
