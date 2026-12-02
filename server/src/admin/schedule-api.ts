import type { ServerContext } from '../network/connection.ts';
import { HttpError, type Action, type Body, type Read } from './admin-api.ts';

/**
 * The panel's and the API's way to the scheduler and calendar
 * (scripts/game/schedule): the jobs done by the clock and when each is next,
 * the seasons and which are on, the shard's time, and staff's own
 * announcements. Reached through the service the `schedule` system offers;
 * the server never imports scripts.
 */

interface ScheduleService {
  timeZone(): string;
  weekStart(): string;
  now(): number;
  period(period: 'day' | 'week' | 'month' | 'year', at?: number): number;
  bounds(period: 'day' | 'week' | 'month' | 'year', at?: number): { from: number; to: number };
  show(at: number, withZone?: boolean): string;
  jobs(): {
    name: string;
    title: string | null;
    rule: unknown;
    says: string;
    catchUp: string;
    last: number | null;
    next: number | null;
    enabled: boolean;
    announcement: boolean;
    file: string | null;
  }[];
  seasons(): {
    name: string;
    title: string | null;
    span: unknown;
    mode: string;
    on: boolean;
    from: number | null;
    to: number | null;
    file: string | null;
  }[];
  runNow(name: string): string | undefined;
  announcements(): {
    id: number;
    words: string;
    rule: unknown;
    warn: number[];
    hue?: number;
    by: string;
    made: number;
  }[];
  announce(
    made: { words: string; rule: unknown; warn?: number[]; hue?: number },
    by: string,
  ): { id: number } | { error: string };
  removeAnnouncement(id: number): boolean;
}

export function buildScheduleApi(deps: { ctx: ServerContext }): {
  reads: Record<string, Read>;
  actions: Record<string, Action>;
} {
  const { ctx } = deps;
  const found = (): ScheduleService | undefined =>
    ctx.world.services.get('schedule') as ScheduleService | undefined;
  const schedule = (): ScheduleService => {
    const one = found();
    if (!one) throw new HttpError(409, 'The schedule system is switched off.');
    return one;
  };
  /** A moment as seconds and as the shard's clock shows it. */
  const moment = (s: ScheduleService, at: number | null) =>
    at === null ? null : { at: Math.round(at), shown: s.show(at) };

  const reads: Record<string, Read> = {
    '/api/schedule': () => {
      const s = found();
      if (!s) return { available: false, jobs: [], seasons: [], announcements: [] };
      const now = s.now();
      return {
        available: true,
        timeZone: s.timeZone(),
        weekStart: s.weekStart(),
        now: moment(s, now),
        today: s.period('day'),
        week: s.period('week'),
        nextDay: moment(s, s.bounds('day').to),
        nextWeek: moment(s, s.bounds('week').to),
        jobs: s.jobs().map((job) => ({
          ...job,
          last: moment(s, job.last),
          next: moment(s, job.next),
        })),
        seasons: s.seasons().map((season) => ({
          ...season,
          from: moment(s, season.from),
          to: moment(s, season.to),
        })),
        announcements: s.announcements().map((one) => ({ ...one, made: moment(s, one.made) })),
      };
    },
  };

  const numbers = (value: unknown): number[] =>
    Array.isArray(value)
      ? value.map(Number).filter((n) => Number.isFinite(n))
      : typeof value === 'string' && value.trim()
        ? value
            .split(/[,\s]+/)
            .map(Number)
            .filter((n) => Number.isFinite(n))
        : [];

  const actions: Record<string, Action> = {
    '/api/schedule/run': {
      run: (body: Body, admin) => {
        const name = typeof body['name'] === 'string' ? body['name'].trim() : '';
        if (!name) throw new HttpError(400, 'Say which job.');
        const problem = schedule().runNow(name);
        if (problem) throw new HttpError(404, problem);
        return `${name} is done now (${admin}).`;
      },
    },
    '/api/schedule/announce': {
      run: (body: Body, admin) => {
        let rule = body['rule'];
        if (typeof rule === 'string') {
          try {
            rule = JSON.parse(rule);
          } catch {
            throw new HttpError(400, 'The rule is not JSON.');
          }
        }
        const hue =
          body['hue'] === undefined || body['hue'] === '' ? undefined : Number(body['hue']);
        if (hue !== undefined && (!Number.isInteger(hue) || hue < 0 || hue > 0xffff))
          throw new HttpError(400, 'The hue is a whole number, 0 to 65535.');
        const made = schedule().announce(
          {
            words: typeof body['words'] === 'string' ? body['words'] : '',
            rule,
            warn: numbers(body['warn']),
            ...(hue !== undefined ? { hue } : {}),
          },
          admin,
        );
        if ('error' in made) throw new HttpError(400, made.error);
        return `Announcement ${made.id} is made.`;
      },
    },
    '/api/schedule/unannounce': {
      run: (body: Body) => {
        const id = Number(body['id']);
        if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, 'Say which, by its id.');
        if (!schedule().removeAnnouncement(id))
          throw new HttpError(404, 'There is no such announcement.');
        return `Announcement ${id} is taken away.`;
      },
    },
  };
  return { reads, actions };
}
