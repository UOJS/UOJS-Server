import { pictureOf } from './pictures-thread.ts';

/** The client's words by number, as far as they are known yet; nothing for a number the client has none for. */
export type ClientWords = (id: number) => string | undefined;

/**
 * What `make` makes with the client's words (Cliloc.enu), read on the pictures' own thread: the
 * file is unpacked whole at its first use, which would hold the game for a quarter of a second.
 * Which words it wants is known by making it, so it is made again once those are read (words may
 * name others); it must do nothing but make. Without a client folder, or where the words cannot be
 * read, it is made without them.
 */
export async function withClientWords<T>(
  folder: string | null,
  make: (words: ClientWords) => T,
): Promise<T> {
  const known = new Map<number, string | undefined>();
  for (;;) {
    const unknown = new Set<number>();
    const made = make((id) => {
      if (folder && !known.has(id)) unknown.add(id);
      return known.get(id);
    });
    if (!folder || unknown.size === 0) return made;
    const ids = [...unknown];
    const answer = await pictureOf({ kind: 'words', folder, ids }).catch(() => undefined);
    const words = answer && 'words' in answer ? answer.words : new Map<number, string>();
    for (const id of ids) known.set(id, words.get(id));
  }
}
