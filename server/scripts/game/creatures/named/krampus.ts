import { creature, lootPack, type Being } from '@uojs/server/scripting';
import type { KrampusEncounter } from '../../features/krampus/index.ts';

const krampus = (self: Being): KrampusEncounter | undefined =>
  self.engine.service<KrampusEncounter>('krampus-encounter');

/**
 * Krampus, of Endless Journey's Krampus encounter (Publish 103,
 * game/features/krampus/index.ts, which calls him to the trade routes).
 * Goes for people on sight. Fighting, he pulls a player to his side and
 * breaks the bones of whom he pulled at his next blow, calls his minions
 * about someone, or strikes everyone about him with cold; while the guardians
 * he came with stand, nothing harms him.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('krampus', {
  name: 'Krampus',
  bodies: [1484],
  hits: [40000, 40000],
  damage: [28, 35],
  str: 725,
  dex: 850,
  int: 550,
  stepSeconds: 0.4,
  wrestling: 123,
  tactics: 115,
  skills: { 'Resisting Spells': 150, 'Detecting Hidden': 65, Parrying: 65 },
  resists: {
    physical: [80, 90],
    fire: [70, 80],
    cold: [80, 90],
    poison: [70, 80],
    energy: [70, 80],
  },
  damageTypes: { physical: 50, cold: 50 },
  fame: 30000,
  karma: -30000,
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  loot: [...lootPack('super boss', 5)],
  onThink: (self) => krampus(self)?.krampusThinks(self),
  onHit(self, target) {
    krampus(self)?.krampusHit(self, target);
  },
  since: 'ej',
  sounds: { idle: 0x635, anger: 0x632, hurt: 0x634, death: 0x633 },
});
