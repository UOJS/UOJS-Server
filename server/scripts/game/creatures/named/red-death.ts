import { creature, fireBreath, lootPack } from '@uojs/server/scripting';
import { arcanistScrolls } from './_arcanist-scrolls.ts';

/**
 * Red Death, from Mondain's Legacy on. Fights only when it is attacked, breathes fire, and stands its ground however hurt.
 * No poison up to lethal harms it.
 * Its master may ride it. Its body holds Resolve's bridle, for Malas's quest.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('red death', {
  name: 'Red Death',
  since: 'ml',
  bodies: [793],
  hue: 0x21,
  hits: [1540, 1605],
  damage: [25, 29],
  str: 322,
  dex: 243,
  int: 249,
  stepSeconds: 0.4,
  wrestling: 133,
  tactics: 132,
  anatomy: 132,
  skills: { 'Resisting Spells': 131.2 },
  resists: { physical: [60, 70], cold: [0, 0], poison: [100, 100], energy: [0, 0], fire: [90, 90] },
  damageTypes: { physical: 25, cold: 0, fire: 75 },
  aggroRange: 0,
  poisonImmune: 4,
  // It gives a Mondain's Legacy artifact, and such creatures never run from a fight.
  sound: 451,
  abilities: [fireBreath()],
  loot: [
    arcanistScrolls(0, 1),
    ...lootPack('ultra rich', 3),
    ...lootPack('medium scrolls', 2),
    ...lootPack('high scrolls', 2),
    { item: 'resolves bridle' },
  ],
  ridable: true,
});
