import { creature, lootPack, type CreatureScript } from '@uojs/server/scripting';
import { poisonBreath } from '../../../features/valley-of-eodon/_creatures.ts';

/**
 * A dimetrosaur, of the Valley of Eodon (Time of Legends, Publish 90): "A
 * winged quadriped with an angry temperament and poisonous breath". Goes for
 * people on sight. Its breath poisons all its foes about it, deadly, and
 * burns them 50 poison besides (game/features/valley-of-eodon/_creatures.ts); its moves are Mortal
 * Strike and Dismount (game/creatures/_creature-moves.ts). It can be tamed by a tamer of
 * 102 or better, for three of the five slots, and the taming costs it half
 * its strength, dexterity, intelligence and hit points. Its body yields 1
 * meat and 11 spined hides.
 *
 * In the Dragon Turtle's champion spawn it comes as the champion
 * dimetrosaur: 271 to 299 strength, 360 to 380 hit points, and filthy rich
 * loot in place of ultra rich.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
const dimetrosaur: CreatureScript = {
  name: 'a dimetrosaur',
  bodies: [1285],
  hits: [5300, 5400],
  damage: [18, 21],
  str: 564,
  dex: 175,
  int: 404,
  stepSeconds: 0.4,
  wrestling: 120,
  tactics: 110,
  anatomy: 75,
  skills: { 'Resisting Spells': 130, Poisoning: 90, 'Detecting Hidden': 75, Parrying: 100 },
  resists: {
    physical: [80, 90],
    fire: [60, 70],
    cold: [60, 70],
    poison: [65, 75],
    energy: [65, 75],
  },
  damageTypes: { physical: 90, poison: 10 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  fame: 17000,
  karma: -17000,
  treasureLevel: 6,
  taming: 102,
  eats: ['fruits and vegetables'],
  petSlots: 3,
  statLossAfterTame: true,
  hideKind: 'spined',
  carves: { meat: 1, hides: 11 },
  sounds: { idle: 0x2c4, anger: 0x2c4, attack: 0x2c0, hurt: 0x2c3, death: 0x2c1 },
  abilities: [poisonBreath()],
  loot: [...lootPack('ultra rich', 2)],
  since: 'tol',
};

export default [
  creature('dimetrosaur', dimetrosaur),
  creature('champion dimetrosaur', {
    ...dimetrosaur,
    str: 285,
    hits: [360, 380],
    loot: [...lootPack('filthy rich', 2)],
  }),
];
