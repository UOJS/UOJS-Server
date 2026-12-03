import { creature, lootPack } from '@uojs/server/scripting';
import { randomWeapon } from './_random-weapon.ts';

/**
 * A spectral spellbinder. Fights only when it is attacked.
 * No poison up to regular harms it. It carries a weapon.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('spellbinder', {
  name: 'a spectral spellbinder',
  bodies: [26, 50, 56],
  hits: [36, 50],
  damage: [3, 6],
  str: 58,
  dex: 56,
  int: 199,
  stepSeconds: 0.4,
  wrestling: 43,
  tactics: 43,
  skills: { 'Resisting Spells': 40.1 },
  armor: 28,
  resists: { physical: [20, 30], cold: [15, 25], poison: [10, 20] },
  aggroRange: 0,
  bleedImmune: true,
  poisonImmune: 1,
  sound: 1154,
  loot: [...lootPack('meager')],
  onDeath(self, _killer, corpse) {
    randomWeapon(self, corpse);
  },
});
