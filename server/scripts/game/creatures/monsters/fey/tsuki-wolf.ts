import { creature, lootPack } from '@uojs/server/scripting';
import { BODY_PART_OR_BONES } from '../../_tokuno-creatures.ts';
import { rage } from '../../_monster-abilities.ts';

/**
 * A tsuki wolf, of Tokuno, from Samurai Empire on. Goes for people on sight.
 * It can be tamed, by a tamer of 96 or better. Its body yields 4 meat, 25
 * hides, and it carries a body part or bones. One in three is of a neutral
 * colour.
 * Its Rage bleeds its foe (game/creatures/_monster-abilities.ts).
 * From Mondain's Legacy it may carry a peculiar seed (game/features/plants/index.ts).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('tsuki wolf', {
  name: 'a tsuki wolf',
  bodies: [250],
  hits: [376, 450],
  damage: [14, 18],
  str: 426,
  dex: 176,
  int: 71,
  stepSeconds: 0.4,
  wrestling: 103,
  tactics: 103,
  anatomy: 45,
  skills: { 'Resisting Spells': 67.6, 'Detecting Hidden': 100, Parrying: 95 },
  resists: {
    physical: [40, 60],
    fire: [50, 70],
    cold: [50, 70],
    poison: [50, 70],
    energy: [50, 70],
  },
  damageTypes: { physical: 90, cold: 5, energy: 5 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  taming: 96,
  petSlots: 3,
  carves: { meat: 4, hides: 25 },
  sounds: { idle: 0x52c, anger: 0x52d, attack: 0x52b, hurt: 0x52e, death: 0x52a },
  since: 'se',
  abilities: [rage()],
  loot: [...lootPack('filthy rich'), BODY_PART_OR_BONES],
  onSpawn(self) {
    if (Math.random() < 1 / 3) self.setHue(1801 + Math.floor(Math.random() * 108));
  },
});
