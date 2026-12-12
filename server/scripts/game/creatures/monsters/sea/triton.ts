import { creature } from '@uojs/server/scripting';
import { bandageSelf } from '../humanoids/_bandaging.ts';

/**
 * Triton. Goes for people on sight.
 * It can be tamed, by a tamer of 96 or better. Its body yields 3 meat, 10 hides.
 * Badly hurt or poisoned, it binds its own wounds, wild or tamed (game/creatures/monsters/humanoids/_bandaging.ts).
 * It carries eleven bandages.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('triton', {
  name: 'Triton',
  bodies: [720],
  hue: 0xa99,
  hits: [651, 700],
  damage: [13, 24],
  str: 177,
  dex: 186,
  int: 111,
  stepSeconds: 0.4,
  wrestling: 120,
  tactics: 88,
  skills: { 'Resisting Spells': 170, Healing: 84.5, 'Detecting Hidden': 50.1, Parrying: 62.5 },
  resists: {
    physical: [45, 55],
    fire: [50, 60],
    cold: [45, 55],
    poison: [35, 45],
    energy: [85, 90],
  },
  damageTypes: { physical: 50, energy: 50 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  taming: 96,
  petSlots: 2,
  carves: { meat: 3, hides: 10 },
  sound: 90,
  since: 'ej',
  loot: [{ item: 'bandage', amount: 11 }],
  onThink: bandageSelf,
});
