import { skill } from '@uojs/server/scripting';
import { examine } from './_examine.ts';

/** Anatomy: judging how strong and how nimble someone is, and for the skilled, how tired. */
export default skill('Anatomy', { use: (by) => examine(by, 'body') });
