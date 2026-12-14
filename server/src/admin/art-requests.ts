import { HttpError } from './admin-api.ts';
import type { PanelAnswer } from './panel-requests.ts';
import type { PictureAsk } from './pictures.ts';
import { pictureOf } from './pictures-thread.ts';

/**
 * The client's art for the panel, so it can draw windows as the client
 * draws them (gump-render.js, in the browser): read from the shard's client
 * folder by the server and sent in the forms gump-render.js reads. Staff
 * only, behind the panel's sign-in; never on the API (keys get JSON only).
 *
 * - `GET /api/art`: what the folder has (a read, in the catalogue).
 * - `GET /api/art/gumps?ids=1,2,...` and `/api/art/items?ids=...`: up to 100
 *   pictures for windows, or item art by graphic: for each a 32-bit number,
 *   16-bit width, height and flags (1: hued only where grey), then its
 *   16-bit pixels (0 clear); one the client lacks has no size.
 * - `GET /api/art/hues`: hues.mul, a 32-bit count, each hue's 32 colours,
 *   then each one's name in 20 bytes.
 * - `GET /api/art/font?font=1&block=0`: 256 letters of a unicode font from
 *   `block * 256`: each one's offset across and down, width and height
 *   (bytes), then the bitmaps of those that have a size.
 * - `GET /api/art/clilocs?ids=...`: up to 100 of the client's words by
 *   number, as JSON.
 * - `GET /api/art/animations?ids=...`: how up to 100 pieces of item art are
 *   animated (animdata.mul), as JSON: for each that is, its `frames` (the
 *   graphics shown in turn) and `interval`; for the panel's effects.
 * - `GET /api/art/index`: which pictures for windows and which item art the
 *   folder has, as runs of `[first, last]`, and each item's name, as JSON
 *   (for the art browser).
 * All little-endian, gzipped, and kept by the browser for an hour: the
 * client's files do not change while the server runs. What has been sent
 * is kept here too, the most recently asked for. The reading and packing are
 * done on a thread of their own (pictures.ts): the game does not wait for them.
 */

const MOST_IDS = 100;
const KEPT_ANSWERS = 256;

const headers = (type: string): Record<string, string> => ({
  'Cache-Control': 'private, max-age=3600',
  'Content-Type': type,
  'Content-Encoding': 'gzip',
});

export class ArtRequests {
  private readonly folder: () => string | null;
  /** What has been answered, or is being: asked twice at once, it is made once. */
  private readonly answers = new Map<string, Promise<PanelAnswer>>();

  /** `folder` is the client folder the shard reads now (its era's). */
  constructor(folder: () => string | null) {
    this.folder = folder;
  }

  /** Whether a path is one of these. */
  static handles(path: string): boolean {
    return path.startsWith('/api/art/');
  }

  answer(path: string, query: URLSearchParams): Promise<PanelAnswer> {
    const ask = this.read(path, query);
    const key = JSON.stringify(ask);
    const kept = this.answers.get(key);
    if (kept) {
      this.answers.delete(key);
      this.answers.set(key, kept);
      return kept;
    }
    const forget = (): void => {
      if (this.answers.get(key) === answer) this.answers.delete(key);
    };
    const answer = pictureOf(ask).then((made): PanelAnswer => {
      if ('missing' in made) throw new HttpError(404, made.missing);
      if (!('data' in made)) throw new HttpError(404, 'There is nothing here.');
      const type = made.json ? 'application/json; charset=utf-8' : 'application/octet-stream';
      // The index is kept, here and by the browser, only once its pictures' sizes have all been read.
      if (made.unfinished) forget();
      return {
        status: 200,
        binary: Buffer.from(made.data.buffer, made.data.byteOffset, made.data.byteLength),
        headers: {
          ...headers(type),
          ...(made.unfinished ? { 'Cache-Control': 'no-store' } : {}),
        },
      };
    });
    // What could not be made is asked of the files again the next time.
    answer.catch(forget);
    this.answers.set(key, answer);
    if (this.answers.size > KEPT_ANSWERS)
      this.answers.delete(this.answers.keys().next().value ?? key);
    return answer;
  }

  /** The ids asked for, in order and once each: the same ask, however it is written. */
  private ids(query: URLSearchParams, most: number): number[] {
    const words = (query.get('ids') ?? '').split(',').filter((word) => word.trim() !== '');
    if (words.length === 0) throw new HttpError(400, 'Say which, with ids=1,2,3.');
    const ids = [...new Set(words.map(Number))];
    if (ids.some((id) => !Number.isInteger(id) || id < 0 || id > most))
      throw new HttpError(400, `Each id must be a whole number from 0 to ${most}.`);
    if (ids.length > MOST_IDS) throw new HttpError(400, `Ask for at most ${MOST_IDS} at a time.`);
    return ids.sort((a, b) => a - b);
  }

  private whole(query: URLSearchParams, name: string, min: number, max: number): number {
    const value = Number(query.get(name) ?? '');
    if (query.get(name) === null || !Number.isInteger(value) || value < min || value > max)
      throw new HttpError(400, `${name} must be a whole number from ${min} to ${max}.`);
    return value;
  }

  /** What a request asks for; one asked wrongly is refused. */
  private read(path: string, query: URLSearchParams): PictureAsk {
    const kind = path.slice('/api/art/'.length);
    const folder = (): string => {
      const found = this.folder();
      if (!found)
        throw new HttpError(404, 'The client folder is not set, so there is no art to show.');
      return found;
    };
    switch (kind) {
      case 'gumps':
      case 'items':
      case 'animations':
        return { kind, ids: this.ids(query, 0xffff), folder: folder() };
      case 'clilocs':
        return { kind, ids: this.ids(query, 0x7fffffff), folder: folder() };
      case 'font':
        return {
          kind,
          font: this.whole(query, 'font', 0, 12),
          block: this.whole(query, 'block', 0, 255),
          folder: folder(),
        };
      case 'hues':
      case 'index':
        return { kind, folder: folder() };
    }
    throw new HttpError(404, 'There is nothing here.');
  }
}
