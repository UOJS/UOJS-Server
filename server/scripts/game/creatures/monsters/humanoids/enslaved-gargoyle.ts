import { creature, lootPack } from '@uojs/server/scripting';
import { fromEra, library } from '../../_monster-abilities.ts';

/**
 * An enslaved gargoyle. Goes for people on sight.
 * Its body yields 1 meat. Its blows may burn with Angry
 * Fire (game/creatures/_monster-abilities.ts).
 * One in five carries a gargoyle's pickaxe.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('enslaved gargoyle', {
  name: 'an enslaved gargoyle',
  bodies: [753],
  hits: [186, 212],
  damage: [7, 14],
  str: 331,
  dex: 86,
  int: 93,
  stepSeconds: 0.4,
  wrestling: 60,
  tactics: 60,
  skills: { 'Resisting Spells': 77.6 },
  armor: 35,
  resists: {
    physical: [30, 40],
    fire: [50, 70],
    cold: [15, 25],
    poison: [25, 30],
    energy: [25, 30],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  carves: { meat: 1 },
  sound: 372,
  abilities: [fromEra('se', library('AngryFire'))],
  loot: [
    ...lootPack('average', 2),
    ...lootPack('gems'),
    { item: "gargoyle's pickaxe", chance: 0.2 },
  ],
  since: 'td',
});
