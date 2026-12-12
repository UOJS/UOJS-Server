import { creature, lootPack } from '@uojs/server/scripting';

/**
 * A bound soul. Goes for people on sight.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('bound soul', {
  name: 'a bound soul',
  bodies: [970],
  hue: 0x4001,
  hits: [600, 620],
  damage: [17, 22],
  str: 165,
  dex: 135,
  int: 30,
  stepSeconds: 0.4,
  wrestling: 105,
  tactics: 110,
  skills: { 'Resisting Spells': 107.5 },
  resists: {
    physical: [80, 95],
    fire: [30, 40],
    cold: [20, 30],
    poison: [70, 80],
    energy: [30, 40],
  },
  damageTypes: { physical: 10, cold: 30, poison: 30, energy: 30 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  loot: [...lootPack('filthy rich', 3)],
  since: 'hs',
});
