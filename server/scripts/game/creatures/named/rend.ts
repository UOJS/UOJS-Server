import { creature, fireBreath, lootPack } from '@uojs/server/scripting';
import { library } from '../_monster-abilities.ts';

/**
 * Rend, from Mondain's Legacy on. Goes for people on sight, breathes fire.
 * Its body yields 5 meat, 10 hides. Its Grasping Claw weakens its foe (game/creatures/_monster-abilities.ts).
 * Its master may ride it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('rend', {
  name: 'Rend',
  since: 'ml',
  bodies: [276],
  hue: 0x455,
  hits: [5176, 6100],
  damage: [26, 33],
  str: 1273,
  dex: 374,
  int: 622,
  stepSeconds: 0.35,
  wrestling: 143,
  tactics: 137,
  anatomy: 69,
  skills: { 'Resisting Spells': 100.5 },
  resists: {
    physical: [75, 85],
    fire: [81, 94],
    cold: [46, 55],
    poison: [35, 44],
    energy: [45, 52],
  },
  damageTypes: { physical: 100, poison: 0, energy: 0 },
  aggroRange: 10,
  carves: { meat: 5, hides: 10 },
  sound: 362,
  abilities: [fireBreath(), library('GraspingClaw')],
  loot: [...lootPack('ultra rich', 3)],
  ridable: true,
});
