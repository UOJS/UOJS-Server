import { creature } from '@uojs/server/scripting';
import { LAYER, bePerson, hue, oneOf, wear } from '../_people.ts';

/** Tokuno's dress, by the client's graphics. */
const KASA = 0x2798;
const OBI = 0x27a0;
const FEMALE_KIMONO = 0x2783;
const MALE_KIMONO = 0x2782;
const KAMISHIMO = 0x2799;
const HAKAMA_SHITA = 0x279c;
const JIN_BAORI = 0x27a1;
const HAKAMA = 0x279a;
const TATTSUKE_HAKAMA = 0x279b;
const WARAJI = 0x2796;

/**
 * A galleon's pilot, from High Seas: the man or woman at a galleon's helm
 * who answers its orders as a tillerman does, made by the boats system
 * (game/world/boats.ts) when the galleon is put on the water, and kept
 * where they stand while it sails. They cannot be hurt and never walk.
 * Dressed as a sailor: a fancy shirt, a doublet or a shirt; shoes, boots,
 * sandals or thigh boots (now and then of no colour); long or short pants,
 * or for a woman a kilt or skirt as often as not; each of a blue, green,
 * red, yellow or neutral colour. On Tokuno, from Samurai Empire, in
 * Tokuno's dress: a kasa and an obi half the time, a kimono (or for a man a
 * kamishimo) one time in four, else a fancy shirt with a jin-baori or a
 * hakama-shita, with a hakama or a tattsuke-hakama; sandals or waraji.
 */
export default creature('galleon pilot', {
  name: 'a pilot',
  bodies: [400, 401],
  hits: [100, 100],
  damage: [1, 1],
  stepSeconds: 2,
  wrestling: 0,
  aggroRange: 0,
  invulnerable: true,
  notoriety: 'innocent',
  since: 'hs',
  onSpawn(self) {
    bePerson(self, undefined, { beard: 0.5 });
    const colour = (): number => hue.nondyed();
    const shoes = (): number => (Math.random() < 0.1 ? 0 : hue.neutral());
    if (self.map === 4) {
      const put = (graphic: number, layer: number, tint: number): void =>
        void self.dress(graphic, layer, { hue: tint });
      if (Math.random() < 0.5) put(KASA, LAYER.helm, colour());
      if (Math.random() < 0.5) put(OBI, LAYER.waist, colour());
      if (Math.random() < 0.25)
        put(
          self.female ? FEMALE_KIMONO : oneOf([MALE_KIMONO, KAMISHIMO]),
          LAYER.outerTorso,
          colour(),
        );
      else {
        if (Math.random() < 0.5) {
          wear(self, 'fancyShirt', colour());
          put(JIN_BAORI, LAYER.middleTorso, colour());
        } else put(HAKAMA_SHITA, LAYER.outerTorso, colour());
        if (Math.random() < 0.5) put(HAKAMA, LAYER.outerLegs, colour());
        else put(TATTSUKE_HAKAMA, LAYER.pants, colour());
      }
      if (Math.random() < 0.5) wear(self, 'sandals', shoes());
      else put(WARAJI, LAYER.shoes, shoes());
      return;
    }
    wear(self, oneOf(['fancyShirt', 'doublet', 'shirt'] as const), colour());
    wear(self, oneOf(['shoes', 'boots', 'sandals', 'thighBoots'] as const), shoes());
    if (self.female)
      wear(
        self,
        oneOf(['shortPants', 'kilt', 'kilt', 'skirt', 'skirt', 'skirt'] as const),
        colour(),
      );
    else wear(self, oneOf(['longPants', 'shortPants'] as const), colour());
  },
});
