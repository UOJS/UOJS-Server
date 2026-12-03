import { creature } from '@uojs/server/scripting';
import { salvaged } from './_sea-creatures.ts';
import { SEA_SERPENT } from './sea-serpent.ts';

/**
 * A sea serpent, as a special salvage hook pulls one up (High Seas): in all as any other (sea-serpent.ts),
 * but gone half an hour after it rises, and not kept over a restart (_sea-creatures.ts).
 */
export default creature('hpsea serpent', salvaged(SEA_SERPENT));
