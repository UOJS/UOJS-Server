import { creature, lootPack } from '@uojs/server/scripting';

/**
 * A Rai-Ju, of Tokuno, from Samurai Empire on. Goes for people on sight.
 *
 * Lightning Fist, as its blow lands: one blow in ten it lands
 * strikes with stunning force (1070839): its foe is held where they stand
 * for four seconds, and cannot be held so again until then; then told they
 * can move again (1005603).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
/** Who it has held, until when. */
const STUNNED = 'raiJuStunnedUntil';

export default creature('rai ju', {
  name: 'a Rai-Ju',
  bodies: [199],
  hits: [201, 280],
  damage: [12, 15],
  str: 188,
  dex: 108,
  int: 178,
  stepSeconds: 0.4,
  wrestling: 90,
  tactics: 60,
  anatomy: 30,
  skills: { 'Resisting Spells': 117.6 },
  resists: {
    physical: [45, 65],
    fire: [70, 85],
    cold: [30, 60],
    poison: [50, 70],
    energy: [60, 80],
  },
  damageTypes: { physical: 10, fire: 10, cold: 10, poison: 10, energy: 60 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  bleedImmune: true,
  sound: 838,
  since: 'se',
  loot: [...lootPack('rich', 2), ...lootPack('gems', 2)],
  onHit(self, target) {
    if (Math.random() >= 0.1 || Number(target.data[STUNNED] ?? 0) > self.engine.now()) return;
    target.effect(0x37b9, { speed: 10, duration: 5 });
    target.tellCliloc(1070839); // The creature attacks with stunning force!
    target.setFrozen(true);
    target.data[STUNNED] = self.engine.now() + 4;
    self.engine.later(4, () => {
      delete target.data[STUNNED];
      if (target.gone) return;
      target.setFrozen(false);
      target.tellCliloc(1005603); // You can move again!
    });
  },
});
