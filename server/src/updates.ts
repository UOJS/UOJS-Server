import { RUNNING, downloadedCommit, type VersionSource } from './version.ts';

/**
 * Whether there is a newer UOJS. The newest commits of UOJS-Server are read
 * from GitHub and this copy's own is looked for among them here, so GitHub is
 * told nothing of the copy that asks. They are read only when someone looks
 * at the version (the panel, the API), and kept for some hours: a server
 * nobody looks at asks nothing.
 */

/** A version of UOJS: a commit of UOJS-Server. */
export interface Release {
  commit: string;
  /** The first seven letters of it, as people write it. */
  short: string;
  /** When it was made. */
  date: string;
  /** The first line of what it says it changed. */
  subject: string;
}

/**
 * How a copy stands:
 * - `current`: it is the newest;
 * - `behind`: there are newer ones;
 * - `unlisted`: it is not among the newest commits: it has changes of its own, or is very old;
 * - `unknown`: its own commit cannot be told;
 * - `waiting`: the newest are being asked for, for the first time;
 * - `failed`: they could not be read (`problem` says why);
 * - `off`: the setting says not to look;
 * - `hosted`: a host runs it, and updates it.
 */
export type UpdateState =
  'current' | 'behind' | 'unlisted' | 'unknown' | 'waiting' | 'failed' | 'off' | 'hosted';

export interface Updates {
  state: UpdateState;
  /** How many newer versions there are, where it is known. */
  behind: number | null;
  /** The version that runs, where it is among the newest. */
  running: Release | null;
  newest: Release | null;
  /** The newer versions, newest first: no more than NEWER_TOLD of them. */
  newer: Release[];
  /** When the newest were last read. */
  checkedAt: string | null;
  /** Why they could not be read the last time, or null. */
  problem: string | null;
}

/** What the panel and the API are told of the version of one process. */
export interface VersionView {
  commit: string | null;
  short: string | null;
  source: VersionSource | null;
  /** The commit the files were changed to since the process started, as by git pull: it runs once UOJS is started again. */
  downloaded: string | null;
  updates: Updates;
}

export const COMMITS_URL =
  'https://api.github.com/repos/UOJS/UOJS-Server/commits?sha=main&per_page=100';
/** How long the newest commits are kept before they are asked for again. */
export const KEPT_MS = 6 * 60 * 60_000;
/** How long after a failure they are asked for again. */
export const AGAIN_MS = 15 * 60_000;
/** The least time between two asked for by hand: GitHub allows sixty an hour from one address. */
export const LEAST_MS = 60_000;
/** Less than a shard waits for its login service (ten seconds), so that the shard hears what GitHub did. */
const ASK_MS = 7_000;
const NEWER_TOLD = 20;

export const shortOf = (commit: string): string => commit.slice(0, 7);

/** What is told where nothing is known of other versions. */
export function noUpdates(state: UpdateState, problem: string | null = null): Updates {
  return {
    state,
    behind: null,
    running: null,
    newest: null,
    newer: [],
    checkedAt: null,
    problem,
  };
}

/** GitHub's list of commits as releases: anything else it might say is refused. */
export function releasesOf(said: unknown): Release[] {
  if (!Array.isArray(said) || said.length === 0) throw new Error('GitHub gave no list of versions');
  return said.map((one: unknown) => {
    const { sha, commit } = (one ?? {}) as {
      sha?: unknown;
      commit?: { message?: unknown; committer?: { date?: unknown } | null } | null;
    };
    const date = commit?.committer?.date;
    if (
      typeof sha !== 'string' ||
      !/^[0-9a-f]{40}$/.test(sha) ||
      typeof date !== 'string' ||
      Number.isNaN(Date.parse(date))
    )
      throw new Error('GitHub gave a list that could not be read');
    const message = typeof commit?.message === 'string' ? commit.message : '';
    return {
      commit: sha,
      short: shortOf(sha),
      date: new Date(date).toISOString(),
      subject: (message.split('\n')[0] ?? '').trim().slice(0, 200),
    };
  });
}

export class UpdateChecker {
  private readonly ask: typeof fetch;
  private readonly now: () => number;
  /** The newest commits, newest first. */
  private releases: Release[] = [];
  private etag: string | null = null;
  private checkedAt: number | null = null;
  private triedAt: number | null = null;
  private problem: string | null = null;
  private asking: Promise<void> | undefined;

  constructor(options: { fetch?: typeof fetch; now?: () => number } = {}) {
    this.ask = options.fetch ?? fetch;
    this.now = options.now ?? Date.now;
  }

  /** Reads the newest commits. Asked twice at once, it asks once. Never throws: `problem` says what went wrong. */
  check(): Promise<void> {
    this.asking ??= this.read().finally(() => (this.asking = undefined));
    return this.asking;
  }

  /** As `check`, unless they were asked for within the last minute. */
  async checkByHand(): Promise<void> {
    if (this.asking) return this.asking;
    if (this.triedAt !== null && this.now() - this.triedAt < LEAST_MS) return;
    await this.check();
  }

  private async read(): Promise<void> {
    this.triedAt = this.now();
    try {
      const answer = await this.ask(COMMITS_URL, {
        headers: {
          accept: 'application/vnd.github+json',
          'user-agent': 'UOJS',
          ...(this.etag ? { 'if-none-match': this.etag } : {}),
        },
        signal: AbortSignal.timeout(ASK_MS),
      });
      // 304: nothing new since they were last read.
      if (answer.status !== 304) {
        if (answer.status === 403 || answer.status === 429)
          throw new Error('GitHub has had too many questions from this address, and asks to wait');
        if (!answer.ok) throw new Error(`GitHub answered ${answer.status}`);
        this.releases = releasesOf(await answer.json());
        this.etag = answer.headers.get('etag');
      }
      this.checkedAt = this.now();
      this.problem = null;
    } catch (error) {
      const why = error instanceof Error ? error : new Error(String(error));
      this.problem =
        why.name === 'TimeoutError'
          ? 'GitHub did not answer in time'
          : ((why.cause as Error | undefined)?.message ?? why.message);
    }
  }

  /** How a copy at a commit stands, from what was last read; asks again in the background when that is old. */
  view(commit: string | null): Updates {
    const wait = this.problem === null ? KEPT_MS : AGAIN_MS;
    if (this.triedAt === null || this.now() - this.triedAt >= wait) void this.check();
    const newest = this.releases[0] ?? null;
    const told = {
      newest,
      checkedAt: this.checkedAt === null ? null : new Date(this.checkedAt).toISOString(),
      problem: this.problem,
    };
    if (!newest) return noUpdates(this.problem === null ? 'waiting' : 'failed', this.problem);
    if (commit === null) return { ...noUpdates('unknown'), ...told };
    const at = this.releases.findIndex((one) => one.commit === commit);
    if (at < 0) return { ...noUpdates('unlisted'), ...told };
    return {
      ...told,
      state: at === 0 ? 'current' : 'behind',
      behind: at,
      running: this.releases[at] ?? null,
      newer: this.releases.slice(0, Math.min(at, NEWER_TOLD)),
    };
  }
}

/** How a copy at a commit stands, where `checker` looks for updates and the setting lets it; with `check`, after asking anew. */
export async function updatesFor(
  checker: UpdateChecker | undefined,
  commit: string | null,
  { on, hosted = false, check = false }: { on: boolean; hosted?: boolean; check?: boolean },
): Promise<Updates> {
  if (hosted) return noUpdates('hosted');
  if (!checker || !on) return noUpdates('off');
  if (check) await checker.checkByHand();
  return checker.view(commit);
}

/** This process's version, with how it stands. */
export function versionView(updates: Updates): VersionView {
  return {
    commit: RUNNING.commit,
    short: RUNNING.commit === null ? null : shortOf(RUNNING.commit),
    source: RUNNING.source,
    downloaded: downloadedCommit(),
    updates,
  };
}

/** What asking for the newest by hand answers, in words. */
export function updateWords(updates: Updates): string {
  if (updates.problem)
    return `The newest versions could not be read: ${updates.problem}.${updates.newest ? ' What is shown is from the last time they were.' : ''}`;
  switch (updates.state) {
    case 'current':
      return 'This is the newest UOJS.';
    case 'behind':
      return updates.behind === 1
        ? 'There is a newer UOJS.'
        : `There are ${updates.behind} newer versions of UOJS.`;
    case 'off':
      return 'UOJS does not look for updates here: turn on Look for updates in the settings.';
    case 'hosted':
      return 'Your host updates UOJS here.';
    default:
      return updates.newest
        ? `The newest UOJS is ${updates.newest.short}.`
        : 'The newest versions are not known yet.';
  }
}
