import { creature } from '@uojs/server/scripting';
import { townsperson } from '../_townsperson.ts';

/**
 * The minter: a banker by another title, who opens a player's bank box when asked and answers "balance" and "withdraw".
 */
export default creature('minter', townsperson('the minter', 0, { banker: true }));
