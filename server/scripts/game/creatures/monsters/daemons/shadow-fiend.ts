import { creature } from '@uojs/server/scripting';

/**
 * A shadow fiend, of the Treasures of Khaldun (Endless Journey, Publish
 * 101): of the third rank of Khal Ankur's champion spawn, with the cultist
 * ambushers. Goes for people on sight. It rummages through corpses.
 * Half a minute after it appears, hidden players within three tiles of it
 * are shown. It leaves no body: it is gone in a shimmer.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('shadow fiend', {
  name: 'a shadow fiend',
  bodies: [16],
  hue: 0x803,
  hits: [300, 500],
  damage: [10, 22],
  str: 350,
  dex: 225,
  int: 50,
  stepSeconds: 0.4,
  wrestling: 100,
  tactics: 100,
  skills: { 'Resisting Spells': 120, 'Detecting Hidden': 250, Hiding: 100, Meditation: 100 },
  resists: {
    physical: [30, 40],
    fire: [20, 30],
    cold: [50, 70],
    poison: [60, 70],
    energy: [5, 10],
  },
  damageTypes: { physical: 20, cold: 80 },
  fame: 1000,
  karma: -1000,
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  rummages: true,
  sounds: { idle: 0x37a, anger: 0x379, attack: 0x37f, hurt: 0x380, death: 0x381 },
  since: 'ej',
  onSpawn(self) {
    self.after(30, () => {
      if (self.gone || self.dead) return;
      for (const one of self.nearby(3))
        if (
          one.isPlayer &&
          !one.isStaff &&
          one.hidden &&
          self.engine.forbidden('harm', self, one) === undefined
        )
          one.reveal();
    });
  },
  onDeath(self, _killer, corpse) {
    self.effect(0x376a, { speed: 10, duration: 1 });
    corpse?.remove();
  },
});
