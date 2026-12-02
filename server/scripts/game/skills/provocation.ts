import { skill } from '@uojs/server/scripting';
import type { Barding } from './barding.ts';

/** Provocation: setting one creature upon another. What it does is game/skills/barding.ts. */
export default skill('Provocation', {
  use(by) {
    by.engine.service<Barding>('barding')?.provocation(by);
    return 1;
  },
});
