import { creature, lootPack, poisonBite } from '@uojs/server/scripting';

/**
 * A corrosive slime, from Mondain's Legacy on. Goes for people on sight, poisons with its blows (regular).
 * No poison up to regular harms it. It can be tamed, by a tamer of 23.1 or better.
 * A wild one may hold a piece of the Palace of Paroxysmus's offering.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('corrosive slime', {
  name: 'a corrosive slime',
  since: 'ml',
  bodies: [51],
  hits: [15, 19],
  damage: [1, 5],
  str: 28,
  dex: 19,
  int: 18,
  stepSeconds: 0.4,
  wrestling: 26,
  tactics: 25,
  anatomy: 0,
  skills: { Poisoning: 42.6, 'Resisting Spells': 17.4 },
  armor: 8,
  resists: { physical: [5, 10], poison: [15, 20] },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  taming: 23.1,
  poisonImmune: 1,
  sound: 456,
  abilities: [poisonBite({ level: 1, chance: 0.5 })],
  loot: [...lootPack('poor'), ...lootPack('gems')],
  // One wild, and not in Ter Mur, holds one time in ten a gelatanous skull, coagulated legs or a partially digested torso, for the Palace of Paroxysmus's altar.
  onDeath(self, _killer, corpse) {
    if (self.masterSerial !== undefined || self.map === 5 || Math.random() >= 0.1) return;
    corpse?.add(
      ['gelatanous skull', 'coagulated legs', 'partially digested torso'][
        Math.floor(Math.random() * 3)
      ]!,
    );
  },
});
