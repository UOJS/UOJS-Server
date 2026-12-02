import { Session } from 'node:inspector';
import { readFileSync } from 'node:fs';
import { mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

/**
 * Records the server's own CPU profile for a while, on demand: every
 * function the process ran, sampled about once a millisecond, whether it is
 * measured by the profiler's labels or not (the server's own code, the
 * database, garbage collection). Saved as a `.cpuprofile` file in the logs
 * folder, which Chrome's DevTools open (Performance, Load profile), and
 * summed up here as the functions that took the most time of their own.
 *
 * One recording at a time. Recording slows the server a little while it
 * runs, which is why it is asked for and never left running.
 */

export const PROFILE_SECONDS = { least: 5, most: 120 } as const;
/** Recordings kept in the logs folder: the oldest go. */
const KEEP_RECORDINGS = 20;
const PREFIX = 'profile-';
const SUFFIX = '.cpuprofile';
const NAME = /^profile-[0-9TZ-]+\.cpuprofile$/;

/** A function's share of a recording. */
export interface ProfileLine {
  function: string;
  /** The file and line it is in, relative to the server where it is the server's. */
  where: string;
  selfMs: number;
  /** Its share of the time the process was busy, in percent. */
  percent: number;
}

export interface ProfileSummary {
  name: string;
  time: string;
  seconds: number;
  /** How much of the recording the process was busy (not waiting), in percent. */
  busyPercent: number;
  top: ProfileLine[];
}

interface CpuProfile {
  nodes: {
    id: number;
    callFrame: { functionName: string; url: string; lineNumber: number };
  }[];
  samples?: number[];
  timeDeltas?: number[];
  startTime: number;
  endTime: number;
}

export class CpuRecorder {
  private readonly folder: string;
  private readonly root: string;
  private recording: { endsAt: number; seconds: number } | undefined;
  /** The recordings kept, newest first, summed up: read from the folder once (`load`), then kept up as they are made. */
  private kept: ProfileSummary[] = [];

  /** `folder` is where recordings are kept; `root` is what file paths in a summary are said relative to. */
  constructor(folder: string, root: string) {
    this.folder = folder;
    this.root = root.replaceAll('\\', '/');
  }

  /** The recording under way, if any. */
  get active(): { endsAt: string; seconds: number } | undefined {
    return this.recording
      ? { endsAt: new Date(this.recording.endsAt).toISOString(), seconds: this.recording.seconds }
      : undefined;
  }

  /** Records for `seconds`, then saves the recording and sums it up. Refused while one is under way. */
  async record(seconds: number): Promise<ProfileSummary> {
    if (this.recording) throw new Error('A recording is already under way.');
    this.recording = { endsAt: Date.now() + seconds * 1000, seconds };
    const session = new Session();
    session.connect();
    const post = <T>(method: string, params?: object): Promise<T> =>
      new Promise((done, fail) =>
        session.post(method, params ?? {}, (error, result) =>
          error ? fail(error) : done(result as T),
        ),
      );
    try {
      await post('Profiler.enable');
      await post('Profiler.start');
      await new Promise((done) => setTimeout(done, seconds * 1000));
      const { profile } = await post<{ profile: CpuProfile }>('Profiler.stop');
      await post('Profiler.disable');
      const time = new Date();
      const name = `${PREFIX}${time.toISOString().replaceAll(':', '-').replace(/\.\d+/, '')}${SUFFIX}`;
      await mkdir(this.folder, { recursive: true });
      await writeFile(join(this.folder, name), JSON.stringify(profile));
      const summary = { name, time: time.toISOString(), seconds, ...summarise(profile, this.root) };
      this.kept.unshift(summary);
      await this.prune();
      return summary;
    } finally {
      session.disconnect();
      this.recording = undefined;
    }
  }

  /** The recordings kept, newest first, each summed up. */
  get recordings(): readonly ProfileSummary[] {
    return this.kept;
  }

  /** Reads the recordings already in the folder, as the server starts. */
  async load(): Promise<void> {
    this.kept = await this.list();
  }

  private async list(): Promise<ProfileSummary[]> {
    const names = await this.names();
    const summaries: ProfileSummary[] = [];
    for (const name of names.reverse()) {
      try {
        const profile = JSON.parse(await readFile(join(this.folder, name), 'utf8')) as CpuProfile;
        const made = await stat(join(this.folder, name));
        summaries.push({
          name,
          time: made.mtime.toISOString(),
          seconds: Math.round((profile.endTime - profile.startTime) / 1e6),
          ...summarise(profile, this.root),
        });
      } catch {
        // A file that cannot be read is passed over.
      }
    }
    return summaries;
  }

  /** One recording's file, as Chrome's DevTools read it; undefined for a name that is not one. Asked for rarely, by hand. */
  file(name: string): unknown {
    if (!NAME.test(name) || !this.kept.some((one) => one.name === name)) return undefined;
    try {
      return JSON.parse(readFileSync(join(this.folder, name), 'utf8')) as unknown;
    } catch {
      return undefined;
    }
  }

  private async names(): Promise<string[]> {
    try {
      return (await readdir(this.folder)).filter((name) => NAME.test(name)).sort();
    } catch {
      return [];
    }
  }

  private async prune(): Promise<void> {
    const names = await this.names();
    const gone = names.slice(0, Math.max(0, names.length - KEEP_RECORDINGS));
    for (const name of gone) await rm(join(this.folder, name), { force: true });
    this.kept = this.kept.filter((one) => !gone.includes(one.name));
  }
}

/** The functions that took the most time of their own in a recording. */
export function summarise(
  profile: CpuProfile,
  root: string,
  most = 30,
): { busyPercent: number; top: ProfileLine[] } {
  const byNode = new Map(profile.nodes.map((node) => [node.id, node]));
  const selfUs = new Map<number, number>();
  const samples = profile.samples ?? [];
  const deltas = profile.timeDeltas ?? [];
  for (let i = 0; i < samples.length; i++) {
    const id = samples[i]!;
    selfUs.set(id, (selfUs.get(id) ?? 0) + (deltas[i] ?? 0));
  }
  const lines = new Map<string, ProfileLine & { us: number }>();
  let idle = 0;
  let all = 0;
  for (const [id, us] of selfUs) {
    const frame = byNode.get(id)?.callFrame;
    if (!frame) continue;
    all += us;
    if (frame.functionName === '(idle)') {
      idle += us;
      continue;
    }
    const where = frame.url ? `${shortPath(frame.url, root)}:${frame.lineNumber + 1}` : '';
    const key = `${frame.functionName}|${where}`;
    const kept = lines.get(key) ?? {
      function: frame.functionName || '(anonymous)',
      where,
      selfMs: 0,
      percent: 0,
      us: 0,
    };
    kept.us += us;
    lines.set(key, kept);
  }
  const busy = all - idle;
  return {
    busyPercent: all > 0 ? Math.round((busy / all) * 1000) / 10 : 0,
    top: [...lines.values()]
      .sort((a, b) => b.us - a.us)
      .slice(0, most)
      .map(({ us, ...line }) => ({
        ...line,
        selfMs: Math.round(us / 100) / 10,
        percent: busy > 0 ? Math.round((us / busy) * 1000) / 10 : 0,
      })),
  };
}

function shortPath(url: string, root: string): string {
  const path = decodeURIComponent(url.replace(/^file:\/\/\/?/, '')).replaceAll('\\', '/');
  const at = path.toLowerCase().indexOf(root.toLowerCase());
  return at >= 0 ? path.slice(at + root.length).replace(/^\//, '') : path;
}
