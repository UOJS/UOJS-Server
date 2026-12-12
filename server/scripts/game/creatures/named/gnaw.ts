import { creature, enrage, lootPack } from '@uojs/server/scripting';
import { arcanistScrolls } from './_arcanist-scrolls.ts';

/**
 * Gnaw, from Mondain's Legacy on. Goes for people on sight, fights harder when badly hurt, hunts with its pack (canine).
 * Its body yields 4 meat, 28 hides.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('gnaw', {
  name: 'Gnaw',
  since: 'ml',
  bodies: [23],
  hue: 0x130,
  hits: [786, 837],
  damage: [16, 22],
  str: 156,
  dex: 124,
  int: 57,
  stepSeconds: 0.4,
  wrestling: 108,
  tactics: 99,
  skills: { 'Resisting Spells': 103.2 },
  armor: 22,
  resists: {
    physical: [60, 70],
    fire: [50, 60],
    cold: [20, 30],
    poison: [20, 30],
    energy: [23, 40],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  carves: { meat: 4, hides: 28 },
  sound: 229,
  pack: 'canine',
  abilities: [enrage()],
  loot: [arcanistScrolls(0, 1), ...lootPack('filthy rich', 2)],
  // Its body holds Gnaw's fang, for the Twisted Weald's altar: 30 times in a hundred.
  onDeath(_self, _killer, corpse) {
    if (Math.random() < 0.3) corpse?.add('gnaws fang');
  },
});
