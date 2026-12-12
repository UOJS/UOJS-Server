import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import { lichStruck, primevalLich } from '../_sa-champions.ts';

/**
 * Primeval Lich, from Stygian Abyss on: the champion of the Infused, in the
 * Lands of the Lich (Publish 60, the expansion's own, lists it among its
 * champion spawns). Goes for people on sight, casts spells. No poison up to
 * lethal harms it. It rummages through corpses. Its howl, creeping death,
 * unholy touch and teleport taunt are in creatures/_sa-champions.ts.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('primeval lich', {
  name: 'Primeval Lich',
  since: 'sa',
  bodies: [830],
  hits: [30000, 30000],
  damage: [17, 21],
  str: 500,
  dex: 100,
  int: 1000,
  stepSeconds: 0.2,
  wrestling: 110,
  tactics: 105,
  skills: {
    'Evaluating Intelligence': 105,
    Magery: 105,
    Meditation: 110,
    Necromancy: 120,
    'Resisting Spells': 130,
    'Spirit Speak': 120,
  },
  armor: 80,
  resists: {
    physical: [30, 30],
    fire: [30, 30],
    cold: [30, 30],
    poison: [30, 30],
    energy: [20, 20],
  },
  damageTypes: { physical: 20, fire: 20, cold: 20, energy: 20, poison: 20 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  rummages: true,
  bleedImmune: true,
  poisonImmune: 4,
  abilities: [castsSpells(), primevalLich()],
  loot: [...lootPack('ultra rich', 3), ...lootPack('meager')],
  sounds: { idle: 0x621, attack: 0x61e, hurt: 0x620, death: 0x61f },
  // Struck by a blow or a spell, it may call up shadow dwellers.
  onOrder(self, what, about) {
    lichStruck(self, what, about);
  },
});
