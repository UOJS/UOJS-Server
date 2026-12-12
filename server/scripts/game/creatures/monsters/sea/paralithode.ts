import { creature, lootPack } from '@uojs/server/scripting';

/**
 * Paralithode, of Gravewater Lake and its wreck (Exploring the Deep, Publish 83): the one
 * follower that may go under the lake with its master. Goes for people on sight; out of a
 * fight it hides where it is, rooted, until something comes for it or someone it could go for
 * comes within five tiles, whom it then ambushes.
 * No poison up to lethal harms it. It can be tamed, by a tamer of 47.1 or better. Its body yields 9 meat, 20 hides.
 * It carries two fertile dirt.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('paralithode', {
  name: 'Paralithode',
  bodies: [729],
  hue: 0x782,
  hits: [1800, 2000],
  damage: [20, 24],
  str: 686,
  dex: 95,
  int: 28,
  stepSeconds: 0.4,
  wrestling: 105,
  tactics: 98,
  anatomy: 99,
  skills: { 'Resisting Spells': 71.9, Parrying: 105, 'Detecting Hidden': 50 },
  resists: {
    physical: [65, 75],
    fire: [50, 60],
    cold: [60, 70],
    poison: [50, 60],
    energy: [50, 60],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  bleedImmune: true,
  taming: 47.1,
  petSlots: 4,
  poisonImmune: 4,
  carves: { meat: 9, hides: 20 },
  sounds: { anger: 0x21d, attack: 0x232 },
  loot: [
    ...lootPack('gems', 2),
    { item: 0x0f81, amount: 2 }, // fertile dirt
  ],
  onThink(self) {
    if (self.fighting) {
      if (self.data['cantWalk'] === true) self.data['cantWalk'] = undefined;
      return;
    }
    if (self.masterSerial !== undefined) return;
    // Hidden, it is rooted until one it could go for comes within five tiles, whom it then springs at.
    const near = self.prey(5).length > 0;
    if (self.hidden) {
      if (near === (self.data['cantWalk'] === true))
        self.data['cantWalk'] = near ? undefined : true;
      return;
    }
    if (!near && self.ready('hide', 1)) {
      self.hide();
      self.data['cantWalk'] = true;
    }
  },
  onHurt(self) {
    self.data['cantWalk'] = undefined;
  },
  since: 'hs',
});
