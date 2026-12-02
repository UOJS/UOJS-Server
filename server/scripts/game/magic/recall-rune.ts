import { client, item } from '@uojs/server/scripting';

/**
 * A rune, once marked, is known by the place it leads to. The travelling
 * spells work on anything of this kind.
 */
export default item('recall rune', {
  graphic: client.rune,
  everyOne: true,
  onLook(rune) {
    const leadsTo = rune.engine.markOf(rune);
    return leadsTo === undefined ? undefined : `a recall rune for ${leadsTo}`;
  },
});
