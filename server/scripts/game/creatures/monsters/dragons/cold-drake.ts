import { creature, fireBreath, lootPack } from '@uojs/server/scripting';
import { aura } from '../../_monster-abilities.ts';
import { REAGENTS } from '../../_tokuno-creatures.ts';

// Its cold (game/creatures/_monster-abilities.ts).
const COLD = aura('cold');

/**
 * A cold drake. Goes for people on sight, breathes fire.
 * It can be tamed, by a tamer of 96 or better. Its body yields 10 meat, 22 hides.
 * Its cold hurts those near it (game/creatures/_monster-abilities.ts).
 * It carries three of one reagent.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('cold drake', {
  name: 'a cold drake',
  bodies: [60, 61],
  hits: [450, 500],
  damage: [17, 20],
  str: 640,
  dex: 145,
  int: 170,
  stepSeconds: 0.4,
  wrestling: 121,
  tactics: 128,
  skills: { 'Resisting Spells': 102.5, Parrying: 75, 'Detecting Hidden': 45 },
  armor: 60,
  resists: {
    physical: [50, 65],
    fire: [30, 40],
    cold: [75, 90],
    poison: [40, 50],
    energy: [40, 50],
  },
  damageTypes: { physical: 50, cold: 50 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  taming: 96,
  petSlots: 3,
  carves: { meat: 10, hides: 22, dragonBlood: 8 },
  sound: 362,
  abilities: [fireBreath(), COLD.ability],
  onThink: (self) => COLD.think(self),
  loot: [...lootPack('filthy rich', 3), { item: REAGENTS, amount: 3 }],
  since: 'hs',
});
