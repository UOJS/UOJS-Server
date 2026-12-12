import { creature, lootPack } from '@uojs/server/scripting';
import { shameDrops } from '../../../features/shame/_data.ts';

/**
 * A cave troll. Goes for people on sight.
 * Its body yields 2 meat. It rummages through corpses.
 * Slain in Shame it may leave crystals of Shame (game/features/shame/index.ts).
 * It carries a gem, and one to five each of saltpeter, potash, charcoal and black powder.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('cave troll', {
  name: 'a cave troll',
  bodies: [1],
  hue: 0x27e,
  hits: [638, 978],
  damage: [15, 17],
  str: 195,
  dex: 156,
  int: 55,
  stepSeconds: 0.4,
  wrestling: 95,
  tactics: 95,
  skills: { 'Resisting Spells': 80, 'Detecting Hidden': 100 },
  armor: 40,
  resists: {
    physical: [55, 65],
    fire: [45, 55],
    cold: [45, 55],
    poison: [35, 45],
    energy: [35, 45],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  rummages: true,
  carves: { meat: 2 },
  sound: 461,
  loot: [
    ...lootPack('rich', 2),
    ...lootPack('gems'),
    { item: 'saltpeter', amount: [1, 5] },
    { item: 'potash', amount: [1, 5] },
    { item: 'charcoal', amount: [1, 5] },
    { item: 'black powder', amount: [1, 5] },
  ],
  onDeath: shameDrops,
  since: 'hs',
});
