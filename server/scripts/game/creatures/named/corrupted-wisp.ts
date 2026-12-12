import { creature, lootPack } from '@uojs/server/scripting';
import type { Despise } from '../../features/despise/index.ts';

/**
 * Corrupted Wisp. Fights only when it is attacked.
 * Despise's overlord's lieutenant (High Seas, Publish 78), kept within ten
 * tiles of him (game/features/despise/index.ts).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('corrupted wisp', {
  name: 'Corrupted Wisp',
  bodies: [165],
  hue: 0x7a3,
  hits: [7000, 8000],
  damage: [12, 19],
  str: 650,
  dex: 550,
  int: 550,
  stepSeconds: 0.4,
  wrestling: 118,
  tactics: 118,
  anatomy: 118,
  skills: { 'Resisting Spells': 117.5 },
  resists: {
    physical: [50, 50],
    fire: [60, 70],
    cold: [60, 70],
    poison: [50, 60],
    energy: [60, 70],
  },
  damageTypes: { physical: 40, fire: 30, energy: 30 },
  aggroRange: 0,
  flees: 0.2,
  fleesByChance: true,
  // Red, as its evil overlord is.
  notoriety: 'murderer',
  fame: 8000,
  karma: -8000,
  sound: 466,
  gold: [800, 1000],
  loot: [...lootPack('filthy rich', 3)],
  since: 'hs',
  onThink(self) {
    self.engine.service<Despise>('despise')?.wispThink(self);
  },
});
