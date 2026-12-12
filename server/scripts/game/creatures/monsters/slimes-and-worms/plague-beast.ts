import { creature, lootPack } from '@uojs/server/scripting';
import { fromEra, poisonSpit } from '../../_monster-abilities.ts';

/**
 * A plague beast. Goes for people on sight, sends back what is summoned against it.
 * No poison up to lethal harms it. From Samurai Empire
 * it spits poison at whoever strikes it (game/creatures/_monster-abilities.ts).
 * It carries one to three gems, and four in five a healthy gland, which a plague beast's
 * dissection needs for its backup organ.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('plague beast', {
  name: 'a plague beast',
  bodies: [775],
  hits: [318, 404],
  damage: [20, 24],
  str: 401,
  dex: 80,
  int: 18,
  stepSeconds: 0.4,
  wrestling: 100,
  tactics: 100,
  skills: { 'Resisting Spells': 35 },
  armor: 30,
  resists: {
    physical: [45, 55],
    fire: [40, 50],
    cold: [25, 35],
    poison: [65, 75],
    energy: [25, 35],
  },
  damageTypes: { physical: 60, poison: 40 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 4,
  sounds: { idle: 0x1bf, attack: 0x1c0, hurt: 0x1c1, death: 0x1c2 },
  dispels: true,
  abilities: [fromEra('se', poisonSpit())],
  loot: [
    ...lootPack('filthy rich'),
    ...lootPack('gems', [1, 3]),
    { item: 'plague beast gland', chance: 0.8, since: 'lbr' },
  ],
});
