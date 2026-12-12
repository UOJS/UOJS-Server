import { creature, castsSpells, fireBreath, lootPack } from '@uojs/server/scripting';
import { arcanistScrolls } from './_arcanist-scrolls.ts';

/**
 * Ilhenir, from Stygian Abyss on. Goes for people on sight, casts spells, breathes fire.
 * No poison up to lethal harms it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('ilhenir', {
  name: 'Ilhenir',
  since: 'sa',
  bodies: [259],
  hue: 0x48c,
  hits: [9000, 9000],
  damage: [21, 28],
  str: 1228,
  dex: 121,
  int: 628,
  stepSeconds: 0.2,
  wrestling: 120,
  tactics: 120,
  anatomy: 118,
  skills: {
    'Evaluating Intelligence': 100,
    Magery: 100,
    Meditation: 0,
    Poisoning: 5.4,
    'Resisting Spells': 120,
  },
  armor: 44,
  resists: {
    physical: [55, 65],
    fire: [50, 60],
    cold: [55, 65],
    poison: [70, 90],
    energy: [65, 75],
  },
  damageTypes: { physical: 60, fire: 20, poison: 20 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  gold: [2000, 2500],
  poisonImmune: 4,
  sound: 589,
  sounds: { idle: 0x582, anger: 0x581, attack: 0x580, hurt: 0x583, death: 0x584 },
  onSpawn(self) {
    self.setTitle('the Stained');
  },
  abilities: [castsSpells(), fireBreath()],
  loot: [arcanistScrolls(1, 3), ...lootPack('ultra rich', 4), ...lootPack('filthy rich')],
});
