import { creature, castsSpells, lootPack, poisonBite } from '@uojs/server/scripting';
import { fromEra, library } from '../../_monster-abilities.ts';
import { arcanistScrolls } from '../../named/_arcanist-scrolls.ts';

/**
 * A fetid essence. Goes for people on sight, casts spells, poisons with its blows (deadly).
 * No poison up to deadly harms it. From Mondain's Legacy its Essence
 * of Disease sickens those about it (game/creatures/_monster-abilities.ts).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('fetid essence', {
  name: 'a fetid essence',
  bodies: [273],
  hits: [551, 650],
  damage: [21, 25],
  str: 126,
  dex: 230,
  int: 501,
  stepSeconds: 0.4,
  wrestling: 83,
  tactics: 83,
  anatomy: 2,
  skills: {
    Meditation: 95.4,
    'Evaluating Intelligence': 90.4,
    Magery: 99.8,
    Poisoning: 100,
    'Resisting Spells': 106.2,
  },
  resists: {
    physical: [40, 50],
    fire: [40, 50],
    cold: [40, 50],
    poison: [70, 90],
    energy: [75, 80],
  },
  damageTypes: { physical: 30, poison: 70 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 3,
  sounds: { idle: 0x56b, anger: 0x56d, attack: 0x56c, hurt: 0x56c, death: 0x56e },
  abilities: [
    castsSpells(),
    poisonBite({ level: 3, chance: 0.5 }),
    fromEra('ml', library('EssenceOfDisease')),
  ],
  loot: [arcanistScrolls(0, 1), ...lootPack('filthy rich')],
});
