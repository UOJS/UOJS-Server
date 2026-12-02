import { skill } from '@uojs/server/scripting';
import type { Thievery } from './thievery.ts';

/** Stealing: what it may take, and from whom, is game/skills/thievery.ts. */
export default skill('Stealing', {
  use(by) {
    by.engine.service<Thievery>('thievery')?.steal(by);
    return 10;
  },
});
