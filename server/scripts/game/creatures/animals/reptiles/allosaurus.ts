import { creature, lootPack, type CreatureScript } from '@uojs/server/scripting';

/**
 * An allosaurus, of the Valley of Eodon (Time of Legends, Publish 90): "A
 * towering bipedal carnivore with crushing jaws capable of penetrating even
 * the most protective of armors". Goes for people on sight. Its moves are
 * Armor Pierce, Crushing Blow and Disarm (game/creatures/_creature-moves.ts). Its body
 * yields 3 meat and 11 horned hides.
 *
 * In the Dragon Turtle's champion spawn (game/features/champion-spawns/index.ts) it comes as the
 * champion allosaurus: a weaker one, of 347 to 387 strength and 940 to 1,000
 * hit points, with filthy rich loot in place of ultra rich.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
const allosaurus: CreatureScript = {
  name: 'an allosaurus',
  bodies: [1290],
  hits: [18000, 18000],
  damage: [21, 23],
  str: 764,
  dex: 200,
  int: 139,
  stepSeconds: 0.4,
  wrestling: 60,
  tactics: 130,
  skills: {
    'Resisting Spells': 105,
    Poisoning: 55,
    Parrying: 85,
    Magery: 75,
    'Evaluating Intelligence': 80,
  },
  resists: {
    physical: [65, 75],
    fire: [55, 65],
    cold: [60, 70],
    poison: [90, 100],
    energy: [60, 70],
  },
  damageTypes: { physical: 50, fire: 50 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  fame: 21000,
  karma: -21000,
  treasureLevel: 7,
  hideKind: 'horned',
  carves: { meat: 3, hides: 11 },
  sounds: { idle: 0x2c4, anger: 0x2c4, attack: 0x2c0, hurt: 0x2c3, death: 0x2c1 },
  loot: [...lootPack('ultra rich', 3)],
  since: 'tol',
};

export default [
  creature('allosaurus', allosaurus),
  creature('champion allosaurus', {
    ...allosaurus,
    str: 367,
    hits: [940, 1000],
    loot: [...lootPack('filthy rich', 3)],
  }),
];
