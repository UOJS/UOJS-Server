import { creature, lootPack, type Creature } from '@uojs/server/scripting';
import { roll } from '../../_tokuno-creatures.ts';
import { bandageSelf } from './_bandaging.ts';

/**
 * An orc scout. Goes for people on sight, fights from a distance with its bow.
 * It carries three to five apples, sixty to seventy arrows and some bandages.
 * Its body yields 1 meat. It rummages through corpses.
 * Out of a fight it hides now and then (one thought in twenty; one in ten when
 * nearly dead, one in a hundred when poisoned). In a fight, one thought in
 * twenty-five, it flashes four to six tiles away from the nearest player
 * fighting it. One thought in five, with a hidden player within ten tiles, it
 * looks for the hidden as one skilled at it does, no oftener than every ten seconds.
 * Badly hurt or poisoned, it binds its own wounds with bandages (_bandaging.ts).
 * From High Seas one in two carries yeast.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
/** Looks for the hidden about it: each within reach of its skill is found if its skill, ten more or less, matches their Hiding, ten more or less. */
function detectHidden(self: Creature): void {
  const hidden = self.nearby(10).filter((one) => one.isPlayer && !one.isStaff && one.hidden);
  if (hidden.length === 0 || !self.ready('detect hidden', 10)) return;
  self.sound(0x340);
  const skill = self.skill('Detecting Hidden');
  for (const one of hidden) {
    if (self.distanceTo(one) > Math.floor(skill / 10)) continue;
    if (skill + roll(-10, 10) >= one.skill('Hiding') + roll(-10, 10)) one.reveal();
  }
}

function hideAway(self: Creature): void {
  if (self.hidden || self.dead) return;
  const chance = self.poisoned ? 0.01 : self.hits < 20 ? 0.1 : 0.05;
  if (Math.random() >= chance) return;
  self.effect(0x3728, { speed: 10, duration: 10 });
  self.sound(0x22f);
  self.hide();
}

/** Flashes four to six tiles straight away from the nearest player fighting it, if it can stand and see there. */
function flashAway(self: Creature): void {
  const from = self
    .nearby(11)
    .find((one) => one.isPlayer && !one.hidden && !one.dead && one.fighting?.is(self) === true);
  if (!from) return;
  let dx = self.x - from.x;
  let dy = self.y - from.y;
  if (dx === 0 && dy === 0) {
    dx = roll(-1, 1);
    dy = dx === 0 ? (Math.random() < 0.5 ? -1 : 1) : roll(-1, 1);
  }
  const length = Math.sqrt(dx * dx + dy * dy);
  const far = roll(4, 6);
  const x = self.x + Math.trunc((dx / length) * far);
  const y = self.y + Math.trunc((dy / length) * far);
  for (const [ox, oy] of [
    [0, 0],
    [-1, -1],
    [0, -1],
    [1, -1],
    [-1, 0],
    [1, 0],
    [-1, 1],
    [0, 1],
    [1, 1],
  ] as const) {
    const spot = { x: x + ox, y: y + oy, z: self.z, map: self.map };
    if (!self.lineTo(spot) || !self.moveTo(spot)) continue;
    self.effect(0x376a, { speed: 9, duration: 32 });
    self.sound(0x1fe);
    return;
  }
}

export default creature('orc scout', {
  name: 'an orc scout',
  bodies: [181],
  hits: [58, 72],
  damage: [5, 7],
  str: 108,
  dex: 116,
  int: 48,
  stepSeconds: 0.4,
  wrestling: 0,
  tactics: 68,
  anatomy: 70,
  skills: {
    'Resisting Spells': 62.6,
    Fencing: 60.1,
    Archery: 100.1,
    Parrying: 50.1,
    Healing: 90.1,
    'Detecting Hidden': 110.1,
    Hiding: 110,
    Stealth: 100.1,
  },
  resists: {
    physical: [25, 35],
    fire: [30, 40],
    cold: [15, 25],
    poison: [15, 20],
    energy: [25, 30],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  rummages: true,
  ranged: { range: 10, effect: 0x0f42 },
  carves: { meat: 1 },
  sound: 1114,
  loot: [
    ...lootPack('rich'),
    { item: 0x09d0, amount: [3, 5] }, // apples
    { item: 'arrow', amount: [60, 70] },
    { item: 'bandage', amount: [1, 15] },
    { item: 'yeast', chance: 0.5, since: 'hs' },
  ],
  onThink(self) {
    if (self.dead) return;
    bandageSelf(self);
    if (self.masterSerial !== undefined) return;
    if (Math.random() < 0.2) detectHidden(self);
    if (!self.fighting) hideAway(self);
    else if (Math.random() < 0.04) flashAway(self);
  },
  onOrder(self, what) {
    if (what === 'fleeing') hideAway(self);
  },
});
