import { gzipSync } from 'node:zlib';
import {
  artSummary,
  clientArtOf,
  encodeFontBlock,
  encodeHues,
  encodePictures,
  type ArtSummary,
} from '../world/client-art.ts';
import { openTiles, type MapSources } from '../world/tile-matrix.ts';
import { renderChunk, renderMap } from './map-image.ts';
import { windowArt, type WindowArt, type WindowArtAsk } from './window-art.ts';

/**
 * The pictures the panel is sent, read from the client's files and packed:
 * each map as a whole and in squares, and the client's art (art-requests.ts
 * says in what form). Reading and packing a page's pictures takes up to half
 * a second, so it is done on a thread of its own (pictures-thread.ts), and
 * the game does not pause for it. This is the work itself, and is all that
 * thread reads of the server.
 */

/** A picture asked for, with all it is drawn from: it is sent to the thread as it is. */
export type PictureAsk =
  | { kind: 'map'; tiles: MapSources; radarColors: Uint16Array; width: number; height: number }
  | { kind: 'square'; tiles: MapSources; radarColors: Uint16Array; cx: number; cy: number }
  | {
      kind: 'gumps' | 'items' | 'clilocs' | 'animations';
      folder: string;
      ids: readonly number[];
    }
  | { kind: 'font'; folder: string; font: number; block: number }
  | { kind: 'hues' | 'index'; folder: string }
  | { kind: 'summary'; folder: string }
  /** The client's words by number, for the server itself. */
  | { kind: 'words'; folder: string; ids: readonly number[] }
  /** A window drawn and measured for the layout checker. */
  | { kind: 'window'; folder: string; window: WindowArtAsk };

export type PictureAnswer =
  | {
      /** Gzipped. */
      data: Uint8Array;
      json: boolean;
      /** The index while the pictures' sizes are still being read: to be asked for again. */
      unfinished?: boolean;
    }
  | { summary: ArtSummary }
  | { words: Map<number, string> }
  | { window: WindowArt }
  /** The client folder has no such thing, and what to say of it. */
  | { missing: string };

const binary = (data: Buffer): PictureAnswer => ({ data: gzipSync(data), json: false });
const json = (value: unknown): PictureAnswer => ({
  data: gzipSync(Buffer.from(JSON.stringify(value))),
  json: true,
});

export function makePicture(ask: PictureAsk): PictureAnswer {
  if (ask.kind === 'map' || ask.kind === 'square') {
    const tiles = openTiles(ask.tiles);
    try {
      return binary(
        ask.kind === 'map'
          ? renderMap(tiles, ask.radarColors, ask.width, ask.height)
          : renderChunk(tiles, ask.radarColors, ask.cx, ask.cy),
      );
    } finally {
      tiles.close();
    }
  }
  if (ask.kind === 'summary') return { summary: artSummary(ask.folder) };
  const art = clientArtOf(ask.folder);
  switch (ask.kind) {
    case 'window':
      return { window: windowArt(ask.window, art) };
    case 'words': {
      const words = new Map<number, string>();
      for (const id of ask.ids) {
        const text = art.cliloc(id);
        if (text !== undefined) words.set(id, text);
      }
      return { words };
    }
    case 'gumps':
      return binary(encodePictures(ask.ids.map((id) => [id, art.gump(id)] as const)));
    case 'items':
      return binary(encodePictures(ask.ids.map((id) => [id, art.item(id)] as const)));
    case 'hues': {
      const colors = art.hues();
      return colors
        ? binary(encodeHues(colors, art.hueNames()))
        : { missing: 'The client folder has no hues.mul.' };
    }
    case 'font': {
      const face = art.font(ask.font);
      return face
        ? binary(encodeFontBlock(face, ask.block))
        : { missing: `The client folder has no unicode font ${ask.font}.` };
    }
    case 'index': {
      const index = art.index();
      return { ...json(index), ...(index.sizes === null ? { unfinished: true } : {}) };
    }
    case 'animations': {
      const animations: Record<string, { frames: number[]; interval: number }> = {};
      for (const id of ask.ids) {
        const one = art.animation(id);
        if (one) animations[String(id)] = one;
      }
      return json(animations);
    }
    case 'clilocs': {
      const words: Record<string, string> = {};
      for (const id of ask.ids) {
        const text = art.cliloc(id);
        if (text !== undefined) words[String(id)] = text;
      }
      return json(words);
    }
  }
}
