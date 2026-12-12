import { creature, lootPack } from '@uojs/server/scripting';

/**
 * A daemon. Goes for people on sight, sends back what is summoned against it.
 * No poison up to lethal harms it.
 * From Mondain's Legacy on it attacks young players as it does anyone else.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('the butcher', {
  name: 'a daemon',
  bodies: [306],
  hue: 0x81b,
  hits: [700, 1000],
  damage: [15, 27],
  str: 275,
  dex: 110,
  int: 900,
  stepSeconds: 0.4,
  wrestling: 78,
  tactics: 100,
  skills: { 'Detecting Hidden': 80, Meditation: 120, Poisoning: 160, 'Resisting Spells': 190 },
  armor: 49,
  resists: {
    physical: [70, 80],
    fire: [25, 40],
    cold: [60, 70],
    poison: [60, 70],
    energy: [35, 40],
  },
  damageTypes: { physical: 20, cold: 40, energy: 40 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 4,
  sound: 679,
  dispels: true,
  ignoresYoungProtection: true,
  loot: [...lootPack('ultra rich', 2)],
});
