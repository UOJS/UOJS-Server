import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import { randomWeapon } from './_random-weapon.ts';

/**
 * A bogle. Goes for people on sight, casts spells.
 * No poison up to lethal harms it.
 * It carries a bone and a weapon.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('bogle', {
  name: 'a bogle',
  bodies: [153],
  hits: [46, 60],
  damage: [7, 11],
  str: 88,
  dex: 86,
  int: 48,
  stepSeconds: 0.4,
  wrestling: 50,
  tactics: 53,
  skills: { 'Evaluating Intelligence': 62.6, Magery: 62.6, 'Resisting Spells': 62.6 },
  armor: 28,
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  bleedImmune: true,
  poisonImmune: 4,
  sound: 1154,
  abilities: [castsSpells()],
  loot: [...lootPack('meager'), { item: 'bone' }],
  onDeath(self, _killer, corpse) {
    randomWeapon(self, corpse);
  },
});
