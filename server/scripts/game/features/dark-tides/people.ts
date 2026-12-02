import { creature, type CreatureScript } from '@uojs/server/scripting';
import { growHair, LAYER } from '../../people/_people.ts';
import { townsperson } from '../../people/_townsperson.ts';

/**
 * The people of Dark Tides, the necromancer's quest (index.ts):
 *
 * - Mardoth, the Ancient Necromancer, guildmaster of the Necromantic
 *   Brotherhood, in his tower in Umbra: in a robe of deep red, bone gloves,
 *   a black gorget and wizard's hat, with a black staff;
 * - Horus, the Guardian, the blind paladin who keeps the Crystal Cave, in
 *   plate and a cloak, with a bardiche;
 * - Maabus, the Arch Necromancer, who rises from his coffin for a moment
 *   when Animate Dead is cast on it.
 *
 * Questers cannot be hurt and stand where they are. What they say and do is
 * the quest line's. Mardoth and Horus are spawned at their places.
 */

const mardoth = creature(
  'mardoth',
  townsperson('the Ancient Necromancer', 0x66d, {
    givenNames: ['Mardoth'],
    bodies: [400],
    hue: 0x8849,
    str: 100,
    dex: 100,
    int: 25,
    wears: [
      [0x170d, LAYER.shoes, 0x1], // sandals
      [0x1f03, LAYER.outerTorso, 0x66d], // robe
      [0x0df0, LAYER.twoHanded, 0], // black staff
      [0x1718, LAYER.helm, 0x1], // wizard's hat
      [0x1450, LAYER.gloves, 0x66d], // bone gloves
      [0x1413, LAYER.neck, 0x1], // plate gorget
      [0x203c, LAYER.hair, 0x482], // long hair
      [0x2041, LAYER.facialHair, 0x482], // moustache
    ],
  }),
);

const horus = creature(
  'horus',
  townsperson('the Guardian', 0x482, {
    givenNames: ['Horus'],
    bodies: [400],
    hue: 0x83f3,
    str: 100,
    dex: 100,
    int: 25,
    wears: [
      [0x1411, LAYER.pants, 0x849], // plate legs
      [0x1415, LAYER.innerTorso, 0x849], // plate chest
      [0x1410, LAYER.arms, 0x849], // plate arms
      [0x1414, LAYER.gloves, 0x849], // plate gloves
      [0x1413, LAYER.neck, 0x849], // plate gorget
      [0x0f4d, LAYER.twoHanded, 0x482], // bardiche
      [0x170b, LAYER.shoes, 0x001], // boots
      [0x1515, LAYER.cloak, 0x482], // cloak
    ],
    // Hair and a beard of a style at random, of the hair's own colour (Utility.AssignRandomHair and AssignRandomFacialHair, not of a random hue).
    onSpawn: (self) => void growHair(self, { beard: true, colour: 0 }),
  }),
);

const maabus: CreatureScript = {
  name: 'Maabus',
  bodies: [0x94],
  hits: [100, 100],
  damage: [1, 1],
  swingSeconds: 2,
  stepSeconds: 0.8,
  aggroRange: 0,
  invulnerable: true,
};

export default [mardoth, horus, creature('maabus', maabus)];
