import { castsSpells, creature } from '@uojs/server/scripting';
import { ELF_HAIR_HUES, ELF_SKIN } from '../../../people/_giver.ts';
import { LAYER, clothesToCorpse, hue, oneOf, wear } from '../../../people/_people.ts';

/**
 * An elf brigand, from Mondain's Legacy on: an elf of the roads, man or
 * woman, always reckoned a murderer, who goes for anyone near and weaves
 * spells as an arcanist. In a shirt of a neutral colour, short pants (a
 * skirt or kilt, for a woman), sandals, shoes, boots or thigh boots, with a
 * weapon and, half the time with a weapon of one hand, a shield. It
 * carries 50 to 150 gold, and three in four leave a pair of severed elf
 * ears. Elf brigands keep the elf brigand camps (game/world/camps.ts).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
const MEN = [
  'Aluniol',
  'Athialon',
  'Bolaevin',
  'Daelas',
  'Rebinil',
  'Tyleelor',
  'Vicaie',
  'Mallew',
  'Jothan',
  'Alethanian',
] as const;
const WOMEN = [
  'Olaeni',
  'Taellia',
  'Nythalia',
  'Aneen',
  'Alelle',
  'Abbein',
  'Yellienir',
  'Anolly',
  'Ciala',
  'Elyni',
] as const;
/** The elves' hair, and the two styles that are one sex's alone. */
const HAIR = [0x2fc0, 0x2fc1, 0x2fc2, 0x2fce, 0x2fcf, 0x2fd1] as const;
const ONE_HANDED = [
  'longsword',
  'cutlass',
  'broadsword',
  'club',
  'dagger',
  'kryss',
  'mace',
] as const;
const TWO_HANDED = ['axe', 'spear', 'quarterStaff'] as const;
const SHIELDS = ['buckler', 'woodenShield', 'metalShield', 'bronzeShield'] as const;

export default creature('elf brigand', {
  name: 'an elf brigand',
  bodies: [605, 606],
  hits: [86, 100],
  damage: [10, 23],
  str: 93,
  dex: 88,
  int: 68,
  stepSeconds: 0.4,
  wrestling: 26,
  tactics: 76,
  skills: { Spellweaving: 62.5, Focus: 62.5, 'Resisting Spells': 36 },
  resists: { physical: [10, 15], fire: [10, 15], poison: [10, 15], energy: [10, 15] },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  notoriety: 'murderer',
  gold: [50, 150],
  fame: 1000,
  karma: -1000,
  abilities: [castsSpells()],
  loot: [{ item: 'severed elf ears', chance: 0.75 }],
  since: 'ml',
  onSpawn(self) {
    const woman = self.body === 606;
    self.rename(`${oneOf(woman ? WOMEN : MEN)} the brigand`);
    self.setHue(oneOf(ELF_SKIN) | 0x8000);
    self.dress(oneOf([...HAIR, woman ? 0x2fcc : 0x2fbf, woman ? 0x2fd0 : 0x2fcd]), LAYER.hair, {
      hue: oneOf(ELF_HAIR_HUES),
    });
    wear(self, 'shirt', hue.neutral());
    wear(self, oneOf(['sandals', 'shoes', 'boots', 'thighBoots'] as const));
    wear(self, woman ? oneOf(['skirt', 'kilt'] as const) : 'shortPants', hue.neutral());
    if (Math.random() < 0.3) return void wear(self, oneOf(TWO_HANDED));
    wear(self, oneOf(ONE_HANDED));
    if (Math.random() < 0.5) wear(self, oneOf(SHIELDS));
  },
  onDeath(self, _killer, corpse) {
    clothesToCorpse(self, corpse);
  },
});
