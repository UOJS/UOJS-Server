import { creature, lootPack } from '@uojs/server/scripting';

/**
 * An ice hound. Goes for people on sight, hunts with its pack (canine).
 * It can be tamed, by a tamer of 85.5 or better. Its body yields 1 meat.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('ice hound', {
  name: 'an ice hound',
  bodies: [98],
  hue: 0x481,
  hits: [66, 125],
  damage: [11, 17],
  str: 126,
  dex: 93,
  int: 48,
  stepSeconds: 0.4,
  wrestling: 0,
  skills: { Swordsmanship: 99 },
  armor: 30,
  resists: { physical: [25, 35], cold: [40, 50], poison: [10, 20], energy: [10, 20] },
  damageTypes: { physical: 20, cold: 80 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  taming: 85.5,
  carves: { meat: 1 },
  sound: 229,
  pack: 'canine',
  loot: [...lootPack('average'), ...lootPack('meager')],
});
