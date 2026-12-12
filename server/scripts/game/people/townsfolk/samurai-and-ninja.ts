import { creature, type Creature, type CreatureScript } from '@uojs/server/scripting';
import { bePerson, clothesToCorpse, growHair, hue, LAYER, oneOf } from '../_people.ts';

/**
 * The samurai and the ninja of Zento, from Samurai Empire on: townsfolk who
 * wander about their spawn and fight only when attacked, a man or a woman of
 * a name of their own with their title, of a hundred strength and dexterity
 * and twenty-five intelligence, carrying 250 to 300 gold. Each has hair of
 * one of the undyed colours, and a man a beard of it six times in seven.
 *
 * - The samurai: a lajatang, a wakizashi or a no-dachi; leather suneate,
 *   plate suneate or studded haidate; a leather jingasa, a chain hatsuburi,
 *   a heavy plate jingasa or a decorative plate kabuto; a leather do and
 *   hiro sode, and samurai tabi of a colour. Arms Lore 72, Bushido 74.5,
 *   Parrying 72, Swordsmanship 74.5, with which it fights. Its harm is the
 *   span of its three weapons from Age of Shadows on, 11 to 18.
 * - The ninja: for a man a leather ninja hood; leather ninja pants, belt and
 *   jacket, and ninja tabi. Fencing and Mace Fighting 72, Ninjitsu 70,
 *   Parrying 72, Tactics and Swordsmanship 74.5. It fights with its fists, 1
 *   to 4, and has no Wrestling. Its belt holds no shuriken.
 *
 * Neither readies Bushido's or Ninjitsu's moves: both fight as a plain
 * fighter does. They would teach, but this server has no teaching. What they
 * wore falls with their bodies.
 */

const folk = (
  name: string,
  title: string,
  dress: (self: Creature) => void,
  more: Partial<CreatureScript>,
): CreatureScript => ({
  name,
  bodies: [400, 401],
  hits: [100, 100],
  str: 100,
  dex: 100,
  int: 25,
  stepSeconds: 0.4,
  aggroRange: 0,
  flees: 0.2,
  fleesByChance: true,
  notoriety: 'innocent',
  gold: [250, 300],
  since: 'se',
  ...more,
  onSpawn(self) {
    bePerson(self, title, { beard: 0 });
    // Hair of an undyed colour, and for a man a beard of it six times in seven.
    for (const { thing, layer } of self.worn())
      if (layer === LAYER.hair || layer === LAYER.facialHair) thing.remove();
    growHair(self, { beard: 6 / 7, colour: hue.nondyed() });
    dress(self);
  },
  onDeath(self, _killer, corpse) {
    clothesToCorpse(self, corpse);
  },
});

export default [
  creature(
    'samurai',
    folk(
      'a samurai',
      'the samurai',
      (self) => {
        // A lajatang, a wakizashi (held in one hand) or a no-dachi.
        const weapon = oneOf([0x27a7, 0x27a4, 0x27a2]);
        self.dress(weapon, weapon === 0x27a4 ? LAYER.oneHanded : LAYER.twoHanded);
        self.dress(oneOf([0x2786, 0x2788, 0x278b]), LAYER.pants); // leather suneate, plate suneate or studded haidate
        self.dress(oneOf([0x2776, 0x2774, 0x2777, 0x2778]), LAYER.helm); // leather jingasa, chain hatsuburi, heavy plate jingasa, decorative plate kabuto
        self.dress(0x27c6, LAYER.innerTorso); // leather do
        self.dress(0x277e, LAYER.arms); // leather hiro sode
        self.dress(0x2796, LAYER.shoes, { hue: hue.nondyed() }); // samurai tabi
      },
      {
        damage: [11, 18],
        wrestling: 74.5,
        skills: { 'Arms Lore': 72, Bushido: 74.5, Parrying: 72, Swordsmanship: 74.5 },
      },
    ),
  ),
  creature(
    'ninja',
    folk(
      'a ninja',
      'the ninja',
      (self) => {
        if (!self.female) self.dress(0x278e, LAYER.helm); // leather ninja hood
        self.dress(0x2791, LAYER.pants); // leather ninja pants
        self.dress(0x2790, LAYER.waist); // leather ninja belt
        self.dress(0x2793, LAYER.innerTorso); // leather ninja jacket
        self.dress(0x2797, LAYER.shoes); // ninja tabi
      },
      {
        damage: [1, 4],
        wrestling: 0,
        tactics: 74.5,
        skills: {
          Fencing: 72,
          'Mace Fighting': 72,
          Ninjitsu: 70,
          Parrying: 72,
          Swordsmanship: 74.5,
        },
      },
    ),
  ),
];
