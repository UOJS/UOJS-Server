import { creature } from '@uojs/server/scripting';
import { quickenOnSpell, slowWhenCalm } from './_quickened.ts';

/**
 * A fire beetle, of Tokuno, from Samurai Empire on. Goes for people on sight.
 * It can be tamed, by a tamer of 93.9 or better. Its body yields 16 meat;
 * it carries 16 to 25 sulfurous ash and two iron ingots.
 * Its master may ride it. Ore is smelted beside it as at a forge (only
 * smelting looks for it: game/crafting/gathering.ts), and it must be beaten down to a
 * tenth of its health before it is first tamed, losing half its stats and
 * hit points when it is (skills/animal-taming.ts).
 * A harmful spell quickens a wild one to a tenth of a second a step until
 * its fight is over (_quickened.ts).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('fire beetle', {
  name: 'a fire beetle',
  bodies: [169],
  hue: 0x489,
  hits: [200, 200],
  damage: [7, 20],
  str: 300,
  dex: 100,
  int: 500,
  stepSeconds: 0.4,
  wrestling: 100,
  tactics: 100,
  skills: { 'Resisting Spells': 90 },
  resists: {
    physical: [40, 40],
    fire: [70, 75],
    cold: [10, 10],
    poison: [30, 30],
    energy: [30, 30],
  },
  damageTypes: { physical: 0, fire: 100 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  taming: 93.9,
  eats: ['meat'],
  petSlots: 3,
  subdueBeforeTame: true,
  carves: { meat: 16 },
  sounds: { idle: 0x21d, anger: 0x21d, attack: 0x162, hurt: 0x163, death: 0x21d },
  ridable: true,
  since: 'se',
  loot: [
    { item: 0x0f8c, amount: [16, 25] }, // sulfurous ash
    { item: 0x1bf2, amount: 2 }, // iron ingots
  ],
  onOrder: (self, what) => quickenOnSpell(self, what),
  onThink: slowWhenCalm,
});
