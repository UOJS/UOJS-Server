import { registerHooks } from 'node:module';

/**
 * A shard's own script read again reads its own helpers again with it.
 *
 * The scripts are read again by importing each file with a number of the
 * reading (`?v=3`), which Node takes for a new module. What a file imports
 * beside itself (`./_data.ts`, a helper of a package uploaded whole) has no
 * number, and Node hands back the copy it read the first time: a changed
 * helper would never be seen, and a script changed to use something new of
 * it would not load. So a shard's own files are imported marked `own`, and
 * what they import of their own by a path (`./`, `../`) is given their number
 * too, and is read afresh at each reading.
 *
 * The game's own files are not marked: the helpers they share (the window
 * library's registries of kinds, previews and themes) must stay one copy,
 * which the server and every script see alike. A shard's script reaches them
 * as a package (`@uojs/server/ui`), which is never read again.
 */
export const OWN = 'own';

/** The server's own game folder, beside this file. */
const GAME = new URL('../../scripts/game/', import.meta.url).href;
/** The game's own folder, as a file URL ending in a slash: what is in it is never read twice, whoever imports it. */
let gameFolder = GAME;
/** Says where the game's own folder is, where it is not the server's own (the setting `gameScriptsDir`). */
export function setGameFolder(url: string | undefined): void {
  gameFolder = url === undefined ? GAME : url.endsWith('/') ? url : `${url}/`;
}

registerHooks({
  resolve(specifier, context, nextResolve) {
    const resolved = nextResolve(specifier, context);
    const parent = context.parentURL;
    if (
      !parent?.startsWith('file:') ||
      !(specifier.startsWith('./') || specifier.startsWith('../')) ||
      !resolved.url.startsWith('file:')
    )
      return resolved;
    const lower = resolved.url.toLowerCase();
    if (lower.startsWith(gameFolder.toLowerCase()) || lower.startsWith(GAME.toLowerCase()))
      return resolved;
    const from = new URL(parent).searchParams;
    const version = from.get('v');
    if (!from.has(OWN) || version === null) return resolved;
    const url = new URL(resolved.url);
    url.searchParams.set('v', version);
    url.searchParams.set(OWN, '');
    return { ...resolved, url: url.href };
  },
});
