import { skill } from '@uojs/server/scripting';
import { tryStealth } from './_stealth.ts';

/** Stealth: moving while hidden. What a try does is in _stealth.ts, which a Shadowjump tries too. */
export default skill('Stealth', {
  use(by) {
    tryStealth(by);
    return 10;
  },
});
