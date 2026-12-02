import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

/**
 * The game's engines: how the server's own parts ask the game's systems for
 * the fight, the casting of spells, trade, poison and the wards, corpses and
 * creatures. They are scripts, in the `engines` folder of the game's scripts,
 * written against the server's own parts (`@uojs/server/core`): each turns a
 * mobile into a Being and asks the system of the same name. The server knows
 * each only by its types; the thing itself is read from the scripts folder as
 * the server starts, which is what this does.
 *
 * A shard's scripts folder is looked in first, so a shard may put its own
 * `engines/combat.ts` in place of the game's. An engine is read once: a
 * change to one takes a restart.
 */
export async function loadEngine<Module>(
  name: string,
  folders: readonly (string | null)[],
): Promise<Module> {
  for (const folder of folders) {
    const file = folder === null ? undefined : join(folder, 'engines', `${name}.ts`);
    if (file !== undefined && existsSync(file))
      return (await import(pathToFileURL(file).href)) as Module;
  }
  throw new Error(
    `the engine "${name}" is in none of the scripts folders (${folders.filter((f) => f !== null).join(', ') || 'none are set'}): the game cannot run without it`,
  );
}
