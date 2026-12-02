import { skill } from '@uojs/server/scripting';
import { examine } from './_examine.ts';

/** Evaluating Intelligence: judging how clever someone is, and for the skilled, how much mana they have left. */
export default skill('Evaluating Intelligence', { use: (by) => examine(by, 'mind') });
