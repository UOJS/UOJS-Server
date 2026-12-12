import { creature, lootPack } from '@uojs/server/scripting';

/**
 * A vampire mongbat. Fights only when it is attacked.
 * It can be tamed, by a tamer of -18.9 or better. Its body yields 1 meat.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('vampire mongbat', {
  name: 'a vampire mongbat',
  bodies: [39],
  hue: 0x5b5,
  hits: [70, 170],
  damage: [5, 10],
  str: 80,
  dex: 70,
  int: 20,
  stepSeconds: 0.4,
  wrestling: 15,
  tactics: 15,
  skills: { 'Resisting Spells': 32.5 },
  armor: 10,
  resists: { physical: [5, 10] },
  aggroRange: 0,
  flees: 0.2,
  fleesByChance: true,
  taming: -18.9,
  carves: { meat: 1 },
  sound: 422,
  loot: [...lootPack('meager')],
  since: 'hs',
});
