import { creature, type Creature, type CreatureScript } from '@uojs/server/scripting';
import { makeGargoyle } from '../gargish-vendors.ts';
import { LAYER, between, clothesToCorpse, hue, isWoman } from '../_people.ts';
import { goodHealer } from './wandering-healer.ts';

/**
 * The common gargoyles of Ter Mur, from Stygian Abyss on, who sell nothing:
 *
 * - The refugee ("Refugee"), of the camps and the fishing village: a
 *   gargoyle man or woman in a cloth chest and kilt, the man in cloth legs
 *   too, wandering about as an animal does and never picking a fight.
 * - The warrior ("Warrior"), about the Royal City's palace: in gargish plate
 *   (chest, arms, legs and kilt, a woman's cut for a woman), plate talons
 *   and a glass sword; it wanders as the refugee does.
 * - The gargish wandering healer: a wandering healer of the roads
 *   (wandering-healer.ts, whose stats, skills, pack and judgement of ghosts
 *   it has: no criminal, no murderer) who is a gargoyle, in gargish cloth
 *   with its gnarled staff.
 *
 * A woman's horns are 0x42AB of colour 1762 and a man's 0x425B of 1801. A
 * refugee or warrior may be hurt, and what it wore is left on its body.
 */
const HORNS = { woman: [0x42ab, 1762], man: [0x425b, 1801] } as const;
/** A gargoyle's skin. */
const skin = (): number => between(0x6db, 0x6f3) | 0x8000;

const gargoyle = (
  name: string,
  dress: (self: Creature) => void,
  more: Partial<CreatureScript> = {},
): CreatureScript => ({
  name,
  bodies: [666, 667],
  hits: [31, 31],
  damage: [1, 4],
  str: 31,
  dex: 41,
  int: 51,
  stepSeconds: 0.4,
  wrestling: 20,
  aggroRange: 0,
  flees: 0.1,
  notoriety: 'innocent',
  since: 'sa',
  ...more,
  onSpawn(self) {
    self.setHue(skin());
    const [horns, colour] = isWoman(self) ? HORNS.woman : HORNS.man;
    self.dress(horns, LAYER.hair, { hue: colour });
    dress(self);
  },
  onDeath(self, _killer, corpse) {
    clothesToCorpse(self, corpse);
  },
});

export default [
  creature(
    'gargish refugee',
    gargoyle('Refugee', (self) => {
      if (isWoman(self)) {
        self.dress(0x405, LAYER.innerTorso); // female gargish cloth chest
        self.dress(0x407, LAYER.outerLegs, { hue: hue.neutral() }); // and kilt
      } else {
        self.dress(0x406, LAYER.innerTorso); // gargish cloth chest
        self.dress(0x408, LAYER.outerLegs); // kilt
        self.dress(0x40a, LAYER.pants, { hue: hue.neutral() }); // and legs
      }
    }),
  ),
  creature(
    'gargish warrior',
    gargoyle('Warrior', (self) => {
      const woman = isWoman(self);
      self.dress(woman ? 0x309 : 0x30a, LAYER.innerTorso); // gargish plate chest
      self.dress(woman ? 0x30b : 0x30c, LAYER.outerLegs); // kilt
      self.dress(woman ? 0x30d : 0x30e, LAYER.pants); // legs
      self.dress(woman ? 0x307 : 0x308, LAYER.arms); // arms
      self.dress(0x42de, LAYER.shoes); // plate talons
      self.dress(0x90c, LAYER.oneHanded); // a glass sword
    }),
  ),
  creature('gargish wandering healer', {
    ...goodHealer,
    since: 'sa',
    onSpawn(self) {
      goodHealer.onSpawn?.(self);
      makeGargoyle(self);
    },
  }),
];
