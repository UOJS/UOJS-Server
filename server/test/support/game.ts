import { join } from 'node:path';
import { readScripts, type ScriptSystem } from '../../src/scripting/runtime.ts';

/** Where the game's own scripts are: its spells, skills, townsfolk and the items that have behaviour. */
export const GAME_DIR = join(import.meta.dirname, '..', '..', 'scripts', 'game');

/**
 * The game's animals and monsters: hundreds of creatures, each a file of its
 * own, in a folder by what it is (the family folders of game/creatures). What
 * magery summons is written by hand, and the tests are written to it; the
 * creature systems loose at the top of game/creatures, and the townsfolk in
 * game/people, are not the bestiary.
 */
const BESTIARY = /^creatures\/(animals|monsters|mounts|named|summoned)\//;
export const inBestiary = (file: string): boolean =>
  BESTIARY.test(file) && file !== 'creatures/summoned/magery.ts';

/**
 * What they describe, read once for all the tests in a file. The animals and
 * monsters are left out: a test's world has the few creatures the server is
 * built with, whose numbers the tests are written to, and is quicker to make
 * without six hundred more.
 */
export const GAME = await readScripts(GAME_DIR, (file) => !inBestiary(file));

/** The animals and monsters, for a test that is about them. */
export const bestiary = (): ReturnType<typeof readScripts> => readScripts(GAME_DIR, inBestiary);

/**
 * Gives a server assembled by hand the game's own scripts, as a whole
 * server has them from its scripts folder. Call before the scripts are read.
 */
export function withGame(scripts: ScriptSystem): void {
  for (const kind of GAME) scripts.builtin(kind);
}
