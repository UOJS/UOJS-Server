/**
 * What sort of thing each body is, as the client's own mobtypes.txt says:
 * a monster, a sea monster, an animal, a person, or one of the bodies that
 * are worn (equipment). Tracking sorts what it finds by this, as ServUO does
 * by its body table.
 *
 * Without the client's file (a test, a server with no client folder) a body
 * is guessed by its number, as the client numbers them: monsters below 200,
 * animals below 400, people from 400.
 */
export type BodyType = 'monster' | 'sea monster' | 'animal' | 'human' | 'equipment';

const TYPES: Readonly<Record<string, BodyType>> = {
  MONSTER: 'monster',
  SEA_MONSTER: 'sea monster',
  ANIMAL: 'animal',
  HUMAN: 'human',
  EQUIPMENT: 'equipment',
};

/** Reads mobtypes.txt: a body by its number, then its type, then flags, on each line; # begins a comment. */
export function parseMobTypes(text: string): Map<number, BodyType> {
  const types = new Map<number, BodyType>();
  for (const line of text.split(/\r?\n/)) {
    const [id, type] = line.replace(/#.*/, '').trim().split(/\s+/);
    const body = Number(id);
    const known = TYPES[type ?? ''];
    if (Number.isInteger(body) && known) types.set(body, known);
  }
  return types;
}

/** What a body is: by the client's file where it is known, else by its number. */
export function bodyTypeOf(
  types: ReadonlyMap<number, BodyType> | undefined,
  body: number,
): BodyType {
  return types?.get(body) ?? (body < 200 ? 'monster' : body < 400 ? 'animal' : 'human');
}

/** The ghosts' bodies: a human's, an elf's, a gargoyle's, and the one of 970. */
const GHOST_BODIES: ReadonlySet<number> = new Set([402, 403, 607, 608, 694, 695, 970]);

/** Whether a body is a ghost's. */
export const isGhostBody = (body: number): boolean => GHOST_BODIES.has(body);

/** Whether a body is a living person's (a human's, an elf's, or another body the client counts a person), not a ghost's. */
export function isPersonBody(
  types: ReadonlyMap<number, BodyType> | undefined,
  body: number,
): boolean {
  return !GHOST_BODIES.has(body) && bodyTypeOf(types, body) === 'human';
}

/** Whether a body is a living gargoyle's. */
export const isGargoyleBody = (body: number): boolean => body === 666 || body === 667;

/**
 * Whether someone's paperdoll may be opened by another: a person's, a ghost's, or one whose body
 * a spell or a disguise has changed; anyone may open their own.
 */
export function paperdollOpens(
  types: ReadonlyMap<number, BodyType> | undefined,
  target: { body: number; record: { body: number } },
  self: boolean,
): boolean {
  return (
    self ||
    isPersonBody(types, target.body) ||
    isGhostBody(target.body) ||
    target.body !== target.record.body
  );
}
