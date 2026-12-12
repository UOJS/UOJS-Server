import { creature, lootPack } from '@uojs/server/scripting';
import type { ExploringTheDeep } from '../../../features/exploring-the-deep/index.ts';

/**
 * Diabolical Seaweed, of the wreck under Gravewater Lake (Exploring the Deep, Publish 83).
 * Goes for people on sight; it cannot walk, and each second pulls everyone within nine tiles
 * who may be harmed (players, their pets and what is summoned) to beside itself, for 1 to 10
 * (game/features/exploring-the-deep/index.ts). It rummages through corpses. Its body holds a fine gem,
 * a parasitic plant, a luminescent fungi and four or five piles of four or five reagents.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('diabolical seaweed', {
  name: 'Diabolical Seaweed',
  bodies: [129],
  hue: 0x77a,
  hits: [501, 532],
  damage: [10, 23],
  str: 469,
  dex: 411,
  int: 133,
  stepSeconds: 0.2,
  wrestling: 52,
  tactics: 108,
  skills: { 'Resisting Spells': 52.4 },
  armor: 60,
  resists: {
    physical: [35, 40],
    fire: [20, 30],
    cold: [10, 20],
    poison: [100, 100],
    energy: [10, 20],
  },
  damageTypes: { physical: 60, poison: 40 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  rummages: true,
  loot: [
    ...lootPack('meager'),
    {
      item: [
        'blue diamond',
        'fire ruby',
        'brilliant amber',
        'perfect emerald',
        'dark sapphire',
        'turquoise',
        'ecru citrine',
        'white pearl',
      ],
    },
    { item: 'parasitic plant' },
    { item: 'luminescent fungi' },
  ],
  onSpawn(self) {
    self.data['cantWalk'] = true;
  },
  onThink: (self) => self.engine.service<ExploringTheDeep>('exploring-the-deep')?.think(self),
  onDeath(_self, _killer, corpse) {
    const reagents = [
      'black pearl',
      'bloodmoss',
      'garlic',
      'ginseng',
      'mandrake root',
      'nightshade',
      'sulfurous ash',
      "spiders' silk",
    ];
    for (let i = 4 + Math.floor(Math.random() * 2); i > 0; i--)
      corpse?.add(
        reagents[Math.floor(Math.random() * reagents.length)]!,
        4 + Math.floor(Math.random() * 2),
        { apart: true },
      );
  },
  since: 'hs',
});
