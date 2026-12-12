import { creature, type Creature } from '@uojs/server/scripting';

/**
 * A nature's fury, called up by an arcanist's Nature's Fury from Mondain's
 * Legacy on: it serves nobody and goes for whatever is nearest. Ever a
 * murderer to look upon; no poison harms it, and it does not bleed. Its
 * sting is poison, and grows as it lives (game/magic/spellweaving.ts). It buzzes and
 * swirls every seven seconds. Dispelled from a hundred and twenty-five points
 * of skill, over ninety. Like everything summoned it leaves no body and is
 * never saved.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
const swirl = (self: Creature): void => {
  if (self.gone || self.dead) return;
  self.effect(0x91c, { speed: 10, duration: 180 });
  self.sound(0xe);
  self.sound(0x1bc);
  self.after(7, () => swirl(self));
};

export default creature('nature fury', {
  name: "a nature's fury",
  bodies: [51],
  hue: 0x4001,
  hits: [80, 80],
  damage: [6, 8],
  str: 150,
  dex: 150,
  int: 100,
  stepSeconds: 0.4,
  wrestling: 90,
  tactics: 100,
  skills: { 'Resisting Spells': 70 },
  resists: { physical: [90, 90] },
  damageTypes: { poison: 100, physical: 0 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  bleedImmune: true,
  poisonImmune: 4,
  notoriety: 'murderer',
  since: 'ml',
  onSpawn(self) {
    self.setMana(0);
    swirl(self);
  },
});
