import { creature, type Creature, type CreatureScript } from '@uojs/server/scripting';
import { clothesToCorpse, growHair, hue, LAYER, MEN, oneOf, WOMEN } from '../../people/_people.ts';
import { townsperson } from '../../people/_townsperson.ts';

/**
 * The people of Emino's Undertaking, the new ninja's quest at the ninja's
 * dojo on Malas and in the cave below it (game/features/dojo-quests/emino.ts),
 * from Samurai Empire on:
 *
 * - Daimyo Emino the Notorious: a man's kimono, samurai tabi, a bandana,
 *   plate haidate, do and hiro sode, nunchaku;
 * - Elite Ninja Zoel the Masterful Tactician: a black hakama-shita, ninja
 *   tabi, a tattsuke-hakama, a bandana, a leather ninja belt, tekagi;
 * - the hidden figures in the cells of the cave's inn, a man or a woman in
 *   a tattsuke-hakama and hakama-shita of colours, a kasa, and shoes or
 *   sandals, each of whom says one of two things to whoever comes within
 *   three tiles (1063191, 1063192);
 * - the enshrouded figure overheard at the inn: a death shroud and thigh
 *   boots;
 *
 * questers all, who cannot be hurt and stand where they are; and the
 * henchmen of the cave's great chamber, always reckoned murderers, who fight
 * only whoever sets upon them: a leather ninja jacket and pants, ninja tabi,
 * a kama or a tessen. Their harm, as they fight with what they hold, is the
 * span of those two weapons from Age of Shadows on.
 */

const quester = (
  title: string,
  more: Partial<CreatureScript> & { dress: (self: Creature) => void },
): CreatureScript => {
  const { dress, ...rest } = more;
  return townsperson(title, 0, {
    bodies: [400],
    str: 100,
    dex: 100,
    int: 25,
    since: 'se',
    wears: [],
    ...rest,
    onSpawn(self) {
      self.setHome(undefined, 0);
      dress(self);
    },
  });
};

const emino = creature(
  'emino',
  quester('the Notorious', {
    givenNames: ['Daimyo Emino'],
    hue: 0x83fe,
    dress(self) {
      self.dress(0x203b, LAYER.hair, { hue: 0x901 });
      self.dress(0x2782, LAYER.outerTorso); // male kimono
      self.dress(0x2796, LAYER.shoes); // samurai tabi
      self.dress(0x1540, LAYER.helm); // bandana
      self.dress(0x278d, LAYER.pants); // plate haidate
      self.dress(0x277d, LAYER.innerTorso); // plate do
      self.dress(0x2780, LAYER.arms); // plate hiro sode
      self.dress(0x27ae, LAYER.twoHanded); // nunchaku
    },
  }),
);

const zoel = creature(
  'zoel',
  quester('the Masterful Tactician', {
    givenNames: ['Elite Ninja Zoel'],
    hue: 0x83fe,
    dress(self) {
      self.dress(0x203b, LAYER.hair, { hue: 0x901 });
      self.dress(0x279c, LAYER.outerTorso, { hue: 0x1 }); // hakama-shita
      self.dress(0x2797, LAYER.shoes); // ninja tabi
      self.dress(0x279b, LAYER.pants); // tattsuke-hakama
      self.dress(0x1540, LAYER.helm); // bandana
      self.dress(0x2790, LAYER.waist); // leather ninja belt
      self.dress(0x27ab, LAYER.twoHanded); // tekagi
    },
  }),
);

/** The two things a hidden figure may say: They won't find me here. / Ah, a quiet hideout. */
export const HIDDEN_FIGURE_SAYS = [1063191, 1063192] as const;

const hiddenFigure = creature(
  'hidden figure',
  quester('', {
    name: 'a hidden figure',
    bodies: [400, 401],
    dress(self) {
      self.setHue(hue.skin());
      self.rename(oneOf(self.female ? WOMEN : MEN));
      growHair(self);
      self.dress(0x279b, LAYER.pants, { hue: hue.nondyed() }); // tattsuke-hakama
      self.dress(0x2798, LAYER.helm); // kasa
      self.dress(0x279c, LAYER.outerTorso, { hue: hue.nondyed() }); // hakama-shita
      // Shoes of no colour one time in ten, else of a neutral one.
      const shoes = Math.random() < 0.1 ? 0 : hue.neutral();
      self.dress(Math.random() < 0.5 ? 0x170f : 0x170d, LAYER.shoes, { hue: shoes }); // shoes or sandals
      self.data['says'] = oneOf(HIDDEN_FIGURE_SAYS);
    },
  }),
);

const enshroudedFigure = creature(
  'enshrouded figure',
  quester('', {
    name: 'enshrouded figure',
    hue: 0x8401,
    dress(self) {
      self.rename('enshrouded figure');
      self.dress(0x204e, LAYER.outerTorso); // death shroud
      self.dress(0x1711, LAYER.shoes); // thigh boots
    },
  }),
);

const henchman = creature('henchman', {
  name: 'a henchman',
  bodies: [400],
  str: 45,
  dex: 30,
  int: 5,
  hits: [45, 45],
  damage: [10, 15],
  stepSeconds: 0.4,
  tactics: 50,
  skills: { Swordsmanship: 50 },
  aggroRange: 0,
  flees: 0.2,
  fleesByChance: true,
  notoriety: 'murderer',
  since: 'se',
  onSpawn(self) {
    self.setHue(hue.skin());
    growHair(self, { beard: 0.5 });
    self.dress(0x2793, LAYER.innerTorso); // leather ninja jacket
    self.dress(0x2791, LAYER.pants); // leather ninja pants
    self.dress(0x2797, LAYER.shoes); // ninja tabi
    self.dress(Math.random() < 0.5 ? 0x27ad : 0x27a3, LAYER.twoHanded); // kama or tessen
  },
  onDeath: (self, _killer, corpse) => clothesToCorpse(self, corpse),
});

export default [emino, zoel, hiddenFigure, enshroudedFigure, henchman];
