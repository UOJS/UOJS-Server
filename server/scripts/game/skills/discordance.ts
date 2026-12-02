import { skill } from '@uojs/server/scripting';
import type { Barding } from './barding.ts';

/** Discordance: weakening a creature with a song. What it does is game/skills/barding.ts. */
export default skill('Discordance', {
  use(by) {
    by.engine.service<Barding>('barding')?.discordance(by);
    return 1;
  },
});
