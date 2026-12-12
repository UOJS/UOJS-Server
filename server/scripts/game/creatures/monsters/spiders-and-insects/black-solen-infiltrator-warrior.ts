import { creature, lootPack } from '@uojs/server/scripting';
import { solenSpoils } from './_solen.ts';

/**
 * A black solen infiltrator. Goes for people on sight.
 *
 * It carries zoogi fungus (_solen.ts), and leaves a friend of its colony
 * alone (game/features/solen-hives/index.ts).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('black solen infiltrator warrior', {
  name: 'a black solen infiltrator',
  bodies: [806],
  hue: 0x453,
  hits: [96, 107],
  damage: [5, 15],
  str: 218,
  dex: 133,
  int: 78,
  stepSeconds: 0.4,
  wrestling: 80,
  tactics: 80,
  skills: { 'Resisting Spells': 80 },
  armor: 40,
  resists: {
    physical: [20, 35],
    fire: [20, 35],
    cold: [10, 25],
    poison: [20, 35],
    energy: [10, 25],
  },
  damageTypes: { physical: 80, poison: 20 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  sound: 959,
  sounds: { idle: 0xb5, anger: 0xb5, attack: 0x289, hurt: 0xbc, death: 0xe4 },
  loot: [...lootPack('average', 2), ...lootPack('gems', [1, 4])],
  onDeath: solenSpoils(3, 13),
  since: 'lbr',
});
