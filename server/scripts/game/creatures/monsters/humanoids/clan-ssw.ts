import { creature, lootPack } from '@uojs/server/scripting';

/**
 * Clan Scratch Savage Wolf, from Stygian Abyss on, of the Cavern of the Discarded. Goes for people on sight, hunts with its pack (canine).
 * Its body yields 1 meat.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('clan ssw', {
  name: 'Clan Scratch Savage Wolf',
  since: 'sa',
  bodies: [98],
  hue: 0x2c,
  hits: [65, 65],
  damage: [8, 10],
  str: 170,
  dex: 244,
  int: 57,
  stepSeconds: 0.4,
  wrestling: 44,
  tactics: 68,
  skills: { Swordsmanship: 99.5, 'Resisting Spells': 42 },
  armor: 50,
  resists: { physical: [30, 35], cold: [40, 45], poison: [25, 30], energy: [20, 25] },
  damageTypes: { physical: 20, cold: 80 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  carves: { meat: 1 },
  sound: 229,
  pack: 'canine',
  loot: [...lootPack('average'), ...lootPack('meager')],
});
