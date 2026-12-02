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
