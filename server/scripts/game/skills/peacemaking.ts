import { skill } from '@uojs/server/scripting';
import type { Barding } from './barding.ts';

/** Peacemaking: calming a creature, or everyone about. What it does is game/skills/barding.ts. */
export default skill('Peacemaking', {
  use(by) {
    by.engine.service<Barding>('barding')?.peacemaking(by);
    return 1;
  },
});
