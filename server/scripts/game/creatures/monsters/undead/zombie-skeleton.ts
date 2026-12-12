import { creature, lootPack } from '@uojs/server/scripting';

/**
 * A zombie skeleton. Goes for people on sight.
 * No poison up to regular harms it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('zombie skeleton', {
  name: 'a zombie skeleton',
  bodies: [147],
  hits: [2500, 2500],
  damage: [8, 18],
  str: 500,
  dex: 500,
  int: 500,
  stepSeconds: 0.4,
  wrestling: 90,
  tactics: 98,
  skills: { 'Resisting Spells': 72.6 },
  armor: 18,
  resists: {
    fire: [50, 50],
    energy: [50, 50],
    physical: [50, 50],
    cold: [50, 50],
    poison: [50, 50],
  },
  damageTypes: { physical: 40, cold: 60 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  bleedImmune: true,
  poisonImmune: 1,
  sound: 451,
  loot: [...lootPack('meager')],
  since: 'hs',
});
