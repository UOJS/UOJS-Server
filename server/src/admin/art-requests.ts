import { gzipSync } from 'node:zlib';
import {
  clientArtOf,
  encodeFontBlock,
  encodeHues,
  encodePictures,
  type ClientArt,
} from '../world/client-art.ts';
import { HttpError } from './admin-api.ts';
import type { PanelAnswer } from './panel-requests.ts';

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
 * is kept here too, the most recently asked for.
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
  private readonly answers = new Map<string, PanelAnswer>();

  /** `folder` is the client folder the shard reads now (its era's). */
  constructor(folder: () => string | null) {
    this.folder = folder;
  }

  /** The client's art, or a 404 where the shard has no client folder. */
  private art(): ClientArt {
    const folder = this.folder();
    if (!folder)
      throw new HttpError(404, 'The client folder is not set, so there is no art to show.');
    return clientArtOf(folder);
  }

  /** Whether a path is one of these. */
  static handles(path: string): boolean {
    return path.startsWith('/api/art/');
  }

  answer(path: string, query: URLSearchParams): PanelAnswer {
    const key = this.keyOf(path, query);
    const kept = this.answers.get(key);
    if (kept) {
      this.answers.delete(key);
      this.answers.set(key, kept);
      return kept;
    }
    const answer = this.make(path, query);
    // The index is kept only once its pictures' sizes have all been read.
    if (path === '/api/art/index' && this.art().index().sizes === null) return answer;
    this.answers.set(key, answer);
    if (this.answers.size > KEPT_ANSWERS)
      this.answers.delete(this.answers.keys().next().value ?? key);
    return answer;
  }

  /** The same ask, however it is written: ids in order, once each. */
  private keyOf(path: string, query: URLSearchParams): string {
    if (path === '/api/art/animations')
      return `${this.folder() ?? ''}|${path}|${this.ids(query, 0xffff).join(',')}`;
    if (path === '/api/art/gumps' || path === '/api/art/items' || path === '/api/art/clilocs')
      return `${this.folder() ?? ''}|${path}|${this.ids(query, path === '/api/art/clilocs' ? 0x7fffffff : 0xffff).join(',')}`;
    if (path === '/api/art/font')
      return `${this.folder() ?? ''}|${path}|${query.get('font') ?? ''}|${query.get('block') ?? ''}`;
    return `${this.folder() ?? ''}|${path}`;
  }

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

  private make(path: string, query: URLSearchParams): PanelAnswer {
    const binary = (data: Buffer, type = 'application/octet-stream'): PanelAnswer => ({
      status: 200,
      binary: gzipSync(data),
      headers: headers(type),
    });
    switch (path) {
      case '/api/art/gumps': {
        const art = this.art();
        return binary(
          encodePictures(this.ids(query, 0xffff).map((id) => [id, art.gump(id)] as const)),
        );
      }
      case '/api/art/items': {
        const art = this.art();
        return binary(
          encodePictures(this.ids(query, 0xffff).map((id) => [id, art.item(id)] as const)),
        );
      }
      case '/api/art/hues': {
        const art = this.art();
        const colors = art.hues();
        if (!colors) throw new HttpError(404, 'The client folder has no hues.mul.');
        return binary(encodeHues(colors, art.hueNames()));
      }
      case '/api/art/font': {
        const font = this.whole(query, 'font', 0, 12);
        const block = this.whole(query, 'block', 0, 255);
        const face = this.art().font(font);
        if (!face) throw new HttpError(404, `The client folder has no unicode font ${font}.`);
        return binary(encodeFontBlock(face, block));
      }
      case '/api/art/index': {
        const index = this.art().index();
        const answer = binary(
          Buffer.from(JSON.stringify(index)),
          'application/json; charset=utf-8',
        );
        // Asked again until the pictures' sizes are all read: not kept by the browser before.
        if (index.sizes === null && 'headers' in answer)
          answer.headers['Cache-Control'] = 'no-store';
        return answer;
      }
      case '/api/art/animations': {
        const art = this.art();
        const animations: Record<string, { frames: number[]; interval: number }> = {};
        for (const id of this.ids(query, 0xffff)) {
          const one = art.animation(id);
          if (one) animations[String(id)] = one;
        }
        return binary(Buffer.from(JSON.stringify(animations)), 'application/json; charset=utf-8');
      }
      case '/api/art/clilocs': {
        const art = this.art();
        const words: Record<string, string> = {};
        for (const id of this.ids(query, 0x7fffffff)) {
          const text = art.cliloc(id);
          if (text !== undefined) words[String(id)] = text;
        }
        return binary(Buffer.from(JSON.stringify(words)), 'application/json; charset=utf-8');
      }
    }
    throw new HttpError(404, 'There is nothing here.');
  }
}
