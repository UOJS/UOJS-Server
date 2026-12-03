import { creature, lootPack } from '@uojs/server/scripting';

/**
 * An impaler. Goes for people on sight, sends back what is summoned against it.
 * No poison up to lethal harms it.
 * From Mondain's Legacy on it attacks young players as it does anyone else.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('impaler', {
  name: 'an impaler',
  bodies: [306],
  hits: [5000, 5000],
  damage: [31, 35],
  str: 190,
  dex: 45,
  int: 190,
  stepSeconds: 0.4,
  wrestling: 100,
  tactics: 100,
  skills: { 'Resisting Spells': 100, Poisoning: 160, 'Detecting Hidden': 100 },
  armor: 49,
  resists: {
    physical: [90, 90],
    fire: [60, 60],
    cold: [75, 75],
    poison: [60, 60],
    energy: [100, 100],
  },
  aggroRange: 10,
  poisonImmune: 4,
  sound: 679,
  dispels: true,
  ignoresYoungProtection: true,
  loot: [...lootPack('ultra rich', 2)],
  since: 'aos',
});
