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
export default creature('black solen infiltrator queen', {
  name: 'a black solen infiltrator',
  bodies: [807],
  hue: 0x453,
  hits: [151, 162],
  damage: [10, 15],
  str: 338,
  dex: 153,
  int: 108,
  stepSeconds: 0.4,
  wrestling: 90,
  tactics: 90,
  skills: { 'Resisting Spells': 90 },
  armor: 50,
  resists: {
    physical: [30, 40],
    fire: [30, 35],
    cold: [25, 35],
    poison: [35, 40],
    energy: [25, 30],
  },
  damageTypes: { physical: 70, poison: 30 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  sound: 959,
  sounds: { idle: 0x259, anger: 0x259, attack: 0x195, hurt: 0x250, death: 0x25b },
  loot: [...lootPack('rich')],
  onDeath: solenSpoils(4, 16),
  since: 'lbr',
});
