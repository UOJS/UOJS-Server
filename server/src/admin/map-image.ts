import type { TileMatrix } from '../world/tile-matrix.ts';

/** One pixel of the overview picture stands for a square of this many tiles. */
export const MAP_SCALE = 8;
/** The side, in tiles and in pixels, of one square of the detailed picture. */
export const MAP_CHUNK = 256;

/**
 * Draws part of a map using the client's radar colours (the same ones its own
 * mini-map uses). Each pixel stands for a square of `step` tiles and takes
 * the colour of whatever stands tallest on the first tile of that square, or
 * the land if nothing does. Pixels that fall off the map are left clear.
 * Returns raw RGBA, `width` by `height` pixels.
 */
function render(
  tiles: TileMatrix,
  radarColors: Uint16Array,
  x0: number,
  y0: number,
  width: number,
  height: number,
  step: number,
): Buffer {
  const pixels = Buffer.alloc(width * height * 4);
  for (let py = 0; py < height; py++) {
    for (let px = 0; px < width; px++) {
      const x = x0 + px * step;
      const y = y0 + py * step;
      if (!tiles.contains(x, y)) continue;
      let colorIndex = tiles.landId(x, y) & 0x3fff;
      let top = tiles.landZ(x, y);
      for (const tile of tiles.staticsAt(x, y)) {
        if (tile.z >= top) {
          top = tile.z;
          colorIndex = 0x4000 + tile.id;
        }
      }
      // Radar colours are 15-bit: five bits each of red, green and blue.
      const color = radarColors[colorIndex] ?? 0;
      const at = (py * width + px) * 4;
      pixels[at] = ((color >> 10) & 0x1f) << 3;
      pixels[at + 1] = ((color >> 5) & 0x1f) << 3;
      pixels[at + 2] = (color & 0x1f) << 3;
      pixels[at + 3] = 255;
    }
  }
  return pixels;
}

/** The whole map as a small picture: one pixel per 8x8 tiles, width/8 by height/8. */
export function renderMap(
  tiles: TileMatrix,
  radarColors: Uint16Array,
  width: number,
  height: number,
): Buffer {
  // Every block of the map is asked about once: its files are read whole for this, and let go after.
  return render(
    tiles.whole(),
    radarColors,
    0,
    0,
    Math.floor(width / MAP_SCALE),
    Math.floor(height / MAP_SCALE),
    MAP_SCALE,
  );
}

/** One square of the map in full: a pixel per tile, MAP_CHUNK on a side, the square numbered (cx, cy) from the top left. */
export function renderChunk(
  tiles: TileMatrix,
  radarColors: Uint16Array,
  cx: number,
  cy: number,
): Buffer {
  return render(tiles, radarColors, cx * MAP_CHUNK, cy * MAP_CHUNK, MAP_CHUNK, MAP_CHUNK, 1);
}
