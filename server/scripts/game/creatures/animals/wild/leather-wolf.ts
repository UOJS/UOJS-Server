import { creature, lootPack, type Ability, type Creature } from '@uojs/server/scripting';

/**
 * A leather wolf, from Stygian Abyss on. Fights only when it is attacked, hunts
 * with its pack (canine), and is ever a murderer to look upon. Its body yields
 * 1 meat, 7 hides, and one time in five a leather wolf skin.
 * While it fights it howls for help (1113132): every half a minute its
 * fellows are made up to three, within six tiles of it, and set on whom it
 * fights; they are gone when its fight is over, or it is dead, and are never
 * saved: a restart ends them too.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
/** The fellows each leather wolf has called, by its serial. */
const fellows = new Map<number, Creature[]>();
const dismiss = (self: Creature): void => {
  for (const one of fellows.get(self.serial) ?? []) if (!one.gone && !one.dead) one.remove();
  fellows.delete(self.serial);
};
const howls: Ability = {
  name: 'howls for help',
  think(self, target) {
    if (!self.ready('howls for help', 30)) return;
    const mine = (fellows.get(self.serial) ?? []).filter((one) => !one.gone && !one.dead);
    const watched = fellows.has(self.serial);
    let called = false;
    for (let i = mine.length; i < 3; i++) {
      const at = {
        map: self.map,
        x: self.x + Math.floor(Math.random() * 13) - 6,
        y: self.y + Math.floor(Math.random() * 13) - 6,
        z: self.z,
      };
      const z = self.engine.standableZ(at);
      const [friend] = self.spawn(
        'leather wolf fellow',
        z === undefined ? { passing: true } : { at: { ...at, z }, passing: true },
      );
      if (!friend) continue;
      friend.attack(target);
      mine.push(friend);
      called = true;
    }
    fellows.set(self.serial, mine);
    if (called) {
      for (const who of self.nearby(12)) if (who.isPlayer) who.tellCliloc(1113132, self); // The leather wolf howls for help
      self.sound(0xe6);
    }
    // Gone again once it is no longer fighting.
    if (watched) return;
    const check = (): void => {
      if (self.gone || self.dead || !self.target) return dismiss(self);
      self.after(30, check);
    };
    self.after(30, check);
  },
  death: dismiss,
};

export default creature('leather wolf', {
  since: 'sa',
  notoriety: 'murderer',
  abilities: [howls],
  name: 'a leather wolf',
  bodies: [739],
  hits: [291, 329],
  damage: [12, 23],
  str: 115,
  dex: 114,
  int: 27,
  stepSeconds: 0.4,
  wrestling: 80,
  tactics: 85,
  skills: { 'Resisting Spells': 87.2 },
  resists: {
    physical: [40, 49],
    fire: [20, 29],
    cold: [30, 40],
    poison: [21, 29],
    energy: [20, 25],
  },
  aggroRange: 0,
  flees: 0.2,
  fleesByChance: true,
  carves: { meat: 1, hides: 7 },
  sound: 229,
  sounds: { idle: 0x609, anger: 0x606, hurt: 0x608, death: 0x607 },
  pack: 'canine',
  loot: [...lootPack('meager', 2), { item: 'leather wolf skin', chance: 0.2 }],
});
