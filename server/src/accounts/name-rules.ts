/**
 * The words a character's name may not have, as the game refuses them: a
 * name that begins with a staff member's or a noble's title, or that has an
 * offensive word, a title of skill or rank, or a name of the game's own as a
 * word of its own (between the start or end and a space, dash, full stop or
 * apostrophe). A name refused at creation is given as "Generic Player", as
 * the game gives it. Of any length, letters and the four marks only, none at
 * the start and never two together.
 */

/** What a name may not begin with, whatever follows. */
const NOT_AT_START = ['seer', 'counselor', 'gm', 'admin', 'lady', 'lord'];

/** What a name may not have as a word. */
const NOT_A_WORD = new Set([
  // Offensive words.
  'jigaboo',
  'chigaboo',
  'wop',
  'kyke',
  'kike',
  'tit',
  'spic',
  'prick',
  'piss',
  'lezbo',
  'lesbo',
  'felatio',
  'dyke',
  'dildo',
  'chinc',
  'chink',
  'cunnilingus',
  'cum',
  'cocksucker',
  'cock',
  'clitoris',
  'clit',
  'ass',
  'hitler',
  'penis',
  'nigga',
  'nigger',
  'klit',
  'kunt',
  'jiz',
  'jism',
  'jerkoff',
  'jackoff',
  'goddamn',
  'fag',
  'blowjob',
  'bitch',
  'asshole',
  'dick',
  'pussy',
  'snatch',
  'cunt',
  'twat',
  'shit',
  'fuck',
  // Titles of skill and rank, and names of the game's own.
  'tailor',
  'smith',
  'scholar',
  'rogue',
  'novice',
  'neophyte',
  'merchant',
  'medium',
  'master',
  'mage',
  'lb',
  'journeyman',
  'grandmaster',
  'fisherman',
  'expert',
  'chef',
  'carpenter',
  'british',
  'blackthorne',
  'blackthorn',
  'beggar',
  'archer',
  'apprentice',
  'adept',
  'gamemaster',
  'frozen',
  'squelched',
  'invulnerable',
  'osi',
  'origin',
]);

/** What a refused name becomes. */
export const REFUSED_NAME = 'Generic Player';

/** Whether a character may be called this: the game's rules for a name, its letters and its words. */
export function acceptableName(name: string): boolean {
  const lower = name.trim().toLowerCase();
  if (!/^[a-z](?:[a-z]|[ '.-](?![ '.-]))*$/.test(lower) || lower.length < 2 || lower.length > 16)
    return false;
  if (NOT_AT_START.some((start) => lower.startsWith(start))) return false;
  return !lower.split(/[ '.-]/).some((word) => NOT_A_WORD.has(word));
}
