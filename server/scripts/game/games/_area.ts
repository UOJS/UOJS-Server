/**
 * A part of a run's field, as the library's zones and objectives name it: a box, a circle about a
 * spot, or any tiles the game says. Places are the map's own (as a field's room is), not offsets
 * from its corner.
 */
export type Area =
  | { readonly box: readonly [x: number, y: number, width: number, height: number] }
  | { readonly around: { readonly x: number; readonly y: number }; readonly radius: number }
  | { readonly tiles: (x: number, y: number) => boolean };

/** Tiles apart, as a step goes: the longer way across or down. */
export const apart = (a: { x: number; y: number }, b: { x: number; y: number }): number =>
  Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

/** The way to face (0 north, round by the east to 7) that goes most nearly so far across and down. */
export const wayTowards = (dx: number, dy: number): number =>
  (Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 2 + 8) & 7;

/** Whether a spot is in a box: its north-west corner, and how wide and high (the east and south edges outside it). */
export function inBox(
  box: readonly [x: number, y: number, width: number, height: number],
  at: { readonly x: number; readonly y: number },
): boolean {
  const [x, y, width, height] = box;
  return at.x >= x && at.x < x + width && at.y >= y && at.y < y + height;
}

/** Whether a spot is in an area. A circle counts tiles as a step counts them: the farther of the two ways. */
export function inArea(area: Area, at: { readonly x: number; readonly y: number }): boolean {
  if ('box' in area) return inBox(area.box, at);
  if ('around' in area)
    return Math.max(Math.abs(at.x - area.around.x), Math.abs(at.y - area.around.y)) <= area.radius;
  return area.tiles(at.x, at.y);
}

/** An area in words, for staff: "a box of 5 by 5 at 1020, 980", "within 3 of 1022, 982", "tiles of its own". */
export function areaWords(area: Area): string {
  if ('box' in area) {
    const [x, y, width, height] = area.box;
    return `a box of ${width} by ${height} at ${x}, ${y}`;
  }
  if ('around' in area) return `within ${area.radius} of ${area.around.x}, ${area.around.y}`;
  return 'tiles of its own';
}

/** Felucca and Trammel, by their map numbers. */
export const FELUCCA = 0;
export const TRAMMEL = 1;

/** A game's setting to put its gate and fields on Felucca rather than Trammel. */
export const FELUCCA_SETTING = {
  label: 'Gate and fields on Felucca',
  help: 'On Trammel unless this is on (or the world has no Trammel yet).',
  type: 'boolean',
  default: false,
} as const;

/** The map a game's gate and fields are on: Trammel, unless `onFelucca` or the world has no Trammel open yet. */
export function fieldMap(
  engine: { maps(): readonly { id: number; open: boolean }[] },
  onFelucca = false,
): number {
  return !onFelucca && engine.maps().some((m) => m.id === TRAMMEL && m.open) ? TRAMMEL : FELUCCA;
}
