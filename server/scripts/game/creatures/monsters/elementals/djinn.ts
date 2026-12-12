import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import type { ExploringTheDeep } from '../../../features/exploring-the-deep/index.ts';

/**
 * Djinn, of Exploring the Deep (Publish 83): it comes to one who seeks its aqua gem by
 * the gypsy camp in Ilshenar (game/features/exploring-the-deep/index.ts). Goes for people on sight, casts spells,
 * and while it has the mana calls up an efreet for each player within ten tiles, each second.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('djinn', {
  name: 'Djinn',
  bodies: [785],
  hue: 0x8130,
  hits: [2003, 2003],
  damage: [11, 13],
  str: 410,
  dex: 250,
  int: 650,
  stepSeconds: 0.4,
  wrestling: 70,
  tactics: 70,
  skills: {
    'Resisting Spells': 70,
    Magery: 110,
    'Evaluating Intelligence': 85,
    'Detecting Hidden': 55,
  },
  resists: {
    physical: [50, 60],
    fire: [60, 70],
    cold: [30, 40],
    poison: [30, 40],
    energy: [80, 90],
  },
  damageTypes: { physical: 0, fire: 50, energy: 50 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  abilities: [castsSpells()],
  loot: [...lootPack('filthy rich')],
  onThink: (self) => self.engine.service<ExploringTheDeep>('exploring-the-deep')?.think(self),
  since: 'hs',
});
