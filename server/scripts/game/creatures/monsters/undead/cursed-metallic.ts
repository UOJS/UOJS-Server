import { castsSpells, creature, type Creature, type Thing } from '@uojs/server/scripting';
import { between } from '../../../people/_people.ts';

/**
 * The cursed metallic knight and mage, in Endless Journey: what Niporailem's
 * cursed gold makes of the dead, a skeletal knight and a bone mage of a
 * metal's colour. Each goes for people on sight; the mage casts as a mage
 * and a necromancer. Their blows are all cold. Neither leaves a body: it
 * falls to nothing, and leaves 75 to 200 gold on the ground.
 *
 * Their numbers can be changed from the panel's Scripts page without touching this file.
 */
const GOLD = 0x0eed;

function metal(self: Creature): void {
  self.setHue(between(2401, 2430));
}
function crumble(self: Creature, _killer: unknown, corpse: Thing | undefined): void {
  corpse?.remove();
  self.drop(GOLD, between(75, 200));
}

const knight = creature('cursed metallic knight', {
  name: 'cursed metallic knight',
  bodies: [147],
  hits: [118, 150],
  damage: [8, 18],
  str: 221,
  dex: 81,
  int: 44,
  stepSeconds: 0.4,
  wrestling: 90,
  tactics: 94,
  skills: { 'Resisting Spells': 72.6 },
  resists: {
    physical: [35, 45],
    fire: [20, 30],
    cold: [50, 60],
    poison: [20, 30],
    energy: [30, 40],
  },
  damageTypes: { cold: 100 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  bleedImmune: true,
  sound: 451,
  since: 'ej',
  onSpawn: metal,
  onDeath: crumble,
});

const mage = creature('cursed metallic mage', {
  name: 'cursed metallic mage',
  bodies: [148],
  hits: [46, 66],
  damage: [3, 7],
  str: 92,
  dex: 70,
  int: 200,
  stepSeconds: 0.4,
  wrestling: 50,
  tactics: 51.9,
  skills: {
    'Evaluating Intelligence': 64.6,
    Magery: 64.7,
    'Spirit Speak': 65.5,
    Necromancy: 65.5,
    'Resisting Spells': 64.5,
  },
  resists: {
    physical: [35, 40],
    fire: [20, 30],
    cold: [50, 60],
    poison: [20, 30],
    energy: [30, 40],
  },
  damageTypes: { cold: 100 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  bleedImmune: true,
  sound: 451,
  abilities: [castsSpells()],
  since: 'ej',
  onSpawn: metal,
  onDeath: crumble,
});

export default [knight, mage];
