import { creature, lootPack } from '@uojs/server/scripting';
import { randomWeapon } from './_random-weapon.ts';

/**
 * A ghoul. Goes for people on sight.
 * No poison up to regular harms it. It carries a weapon.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('ghoul', {
  name: 'a ghoul',
  bodies: [153],
  hits: [46, 60],
  damage: [7, 9],
  str: 88,
  dex: 86,
  int: 48,
  stepSeconds: 0.4,
  wrestling: 50,
  tactics: 53,
  skills: { 'Resisting Spells': 52.6 },
  armor: 28,
  resists: { physical: [25, 30], cold: [20, 30], poison: [5, 10], energy: [10, 20] },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  bleedImmune: true,
  poisonImmune: 1,
  sound: 1154,
  loot: [...lootPack('meager')],
  onDeath(self, _killer, corpse) {
    randomWeapon(self, corpse);
  },
});
