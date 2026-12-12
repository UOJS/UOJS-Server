import { creature } from '@uojs/server/scripting';
import { lordHooks } from './plague-beast-dissection.ts';

/**
 * A plague beast lord, of Lord Blackthorn's Revenge (the Plague of Despair, 2002). Goes for
 * people on sight. No poison up to lethal harms it.
 *
 * Held fast by the Paralyze spell it may be dissected for its mutation core: cut open with a
 * blade, its organs opened, its brains put in their receptacles and its wounds bandaged
 * (plague-beast-dissection.ts). It dissolves with nothing on its body.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('plague beast lord', {
  name: 'a plague beast lord',
  since: 'lbr',
  bodies: [775],
  hits: [1800, 1800],
  damage: [20, 25],
  str: 500,
  dex: 100,
  int: 30,
  stepSeconds: 0.4,
  wrestling: 100,
  tactics: 100,
  armor: 50,
  resists: {
    physical: [45, 55],
    fire: [40, 50],
    cold: [25, 35],
    poison: [75, 85],
    energy: [25, 35],
  },
  damageTypes: { physical: 50, fire: 25, poison: 25 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 4,
  sound: 679,
  sounds: { idle: 0x1bf, attack: 0x1c0, hurt: 0x1c1, death: 0x1c2 },
  ...lordHooks,
});
