import { creature, type Creature } from '@uojs/server/scripting';
import { townsperson } from '../../people/_townsperson.ts';
import { LAYER, WEAR, sayCliloc } from '../../people/_people.ts';

/**
 * The people of the Witch's Apprentice (game/features/witch-apprentice/index.ts).
 * They stand at their places, cannot be hurt, and talk from their menu's
 * "Talk".
 *
 * - Grizelda the Hag, at her hut east of the road between Skara Brae and Yew: a black robe
 *   and wizard's hat, sandals, a gold bracelet, long hair and a gnarled staff.
 * - Captain Blackheart the Drunken Pirate, at Buccaneer's Den: a fancy shirt,
 *   red long pants, sash and gloves, thigh boots, a black tricorne hat, a long
 *   beard and a cutlass. Every one to three minutes he says *hic*, from the
 *   moment he is spawned, not only once the world has been saved and loaded
 *   again.
 * - Zeefzorpul, the imp, who is only ever seen for a moment when the quest
 *   calls him up, and is gone at once if the world is loaded with him in it.
 */
const W = (what: keyof typeof WEAR, hue = 0): readonly [number, number, number] => [
  WEAR[what][0],
  WEAR[what][1],
  hue,
];

const grizelda = creature(
  'grizelda',
  townsperson('the Hag', 0, {
    bodies: [0x191],
    hue: 0x83ea,
    givenNames: ['Grizelda'],
    wears: [
      W('robe', 0x1),
      W('sandals'),
      W('wizardsHat', 0x1),
      [0x1086, 14, 0],
      [0x203c, LAYER.hair, 0],
      W('gnarledStaff'),
    ],
    since: 'aos',
  }),
);

const blackheart = creature(
  'blackheart',
  townsperson('the Drunken Pirate', 0, {
    bodies: [0x190],
    hue: 0x83ef,
    givenNames: ['Captain Blackheart'],
    wears: [
      W('fancyShirt'),
      W('longPants', 0x66d),
      W('thighBoots'),
      W('tricorneHat', 0x1),
      W('bodySash', 0x66d),
      W('leatherGloves', 0x66d),
      [0x203e, LAYER.facialHair, 0x455],
      W('cutlass'),
    ],
    since: 'aos',
    onThink(self: Creature) {
      const next = self.data['hicAt'] as number | undefined;
      const now = self.engine.now();
      if (next === undefined || now >= next) {
        if (next !== undefined) sayCliloc(self, 500849); // *hic*
        self.data['hicAt'] = now + 60 + Math.floor(Math.random() * 121);
      }
    },
  }),
);

const zeefzorpul = creature('zeefzorpul', {
  name: 'Zeefzorpul',
  bodies: [0x4a],
  hits: [100, 100],
  damage: [1, 1],
  swingSeconds: 2,
  stepSeconds: 0.8,
  aggroRange: 0,
  invulnerable: true,
  since: 'aos',
  // Only the quest calls him up, and marks him so; one found without its mark has come back with the world, and goes (Zeefzorpul.Deserialize).
  onThink(self: Creature) {
    if (self.data['called'] !== true) self.remove();
  },
});

export default [grizelda, blackheart, zeefzorpul];
