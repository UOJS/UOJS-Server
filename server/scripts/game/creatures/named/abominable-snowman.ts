import { creature, lootPack } from '@uojs/server/scripting';
import { trueFear } from './_sa-bosses.ts';

/**
 * The abominable snowman. Goes for people on sight, and readies Concussion
 * Blow and Crushing Blow (game/creatures/_creature-moves.ts).
 * No poison up to deadly harms it.
 * Its True Fear holds whoever comes within eight tiles, the less the better
 * their Resisting Spells (as the Slasher of Veils', _sa-bosses.ts).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('abominable snowman', {
  name: 'the abominable snowman',
  bodies: [241],
  hue: 0x47e,
  hits: [8000, 8000],
  damage: [21, 27],
  str: 800,
  dex: 150,
  int: 1200,
  stepSeconds: 0.4,
  wrestling: 125,
  tactics: 100,
  anatomy: 118,
  skills: { Poisoning: 120, 'Resisting Spells': 117.5 },
  resists: {
    physical: [60, 70],
    fire: [40, 50],
    cold: [100, 100],
    poison: [60, 70],
    energy: [60, 70],
  },
  damageTypes: { physical: 50, cold: 50 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 3,
  sound: 367,
  loot: [...lootPack('ultra rich', 2)],
  since: 'tol',
  onNotice: (self, who) => trueFear(self, who),
});
