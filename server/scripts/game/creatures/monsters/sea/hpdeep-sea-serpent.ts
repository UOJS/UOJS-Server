import { creature } from '@uojs/server/scripting';
import { salvaged } from './_sea-creatures.ts';
import { DEEP_SEA_SERPENT } from './deep-sea-serpent.ts';

/**
 * A deep sea serpent, as a special salvage hook pulls one up (High Seas): in all as any other (deep-sea-serpent.ts),
 * but gone half an hour after it rises, and not kept over a restart (_sea-creatures.ts).
 */
export default creature('hpdeep sea serpent', salvaged(DEEP_SEA_SERPENT));
