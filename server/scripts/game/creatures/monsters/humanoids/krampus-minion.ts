import { creature, lootPack } from '@uojs/server/scripting';
import type { KrampusEncounter } from '../../../features/krampus/index.ts';

/**
 * Minion, of Krampus (Endless Journey, Publish 103: game/features/krampus/index.ts).
 * Goes for people on sight. "Krampus Minions have a chance to drop candy canes."
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('krampus minion', {
  name: 'Minion',
  bodies: [1485],
  hits: [286, 303],
  damage: [7, 14],
  str: 491,
  dex: 86,
  int: 313,
  stepSeconds: 0.4,
  wrestling: 105,
  tactics: 115,
  skills: { 'Detecting Hidden': 65, 'Resisting Spells': 120, Parrying: 65 },
  resists: {
    physical: [60, 70],
    fire: [40, 50],
    cold: [50, 60],
    poison: [40, 50],
    energy: [40, 50],
  },
  damageTypes: { physical: 50, cold: 50 },
  fame: 3000,
  karma: -3000,
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  sound: 422,
  loot: [...lootPack('average'), ...lootPack('low scrolls'), ...lootPack('potions')],
  onDeath(self, _killer, corpse) {
    self.engine.service<KrampusEncounter>('krampus-encounter')?.minionDied(self, corpse);
  },
  since: 'ej',
});
