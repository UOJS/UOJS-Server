import { creature, castsSpells, lootPack, type Being, type Creature } from '@uojs/server/scripting';
import { between, due, foesNear, harm, putOff, random } from './_sa-bosses.ts';
import { seaBosses, damageShip, unseat } from './_sea-bosses.ts';

/**
 * Osiredon the Scalis Enforcer, from High Seas (Publish 68): drawn up by a
 * fabled fishing net one time in eight (game/skills/fishing.ts and
 * game/creatures/sea-bosses.ts). He swims and never walks; goes for people on sight and
 * casts as a necromancer and mage does.
 *
 * - Every fifteen to twenty seconds a burst of fire about him: fifty to 125
 *   to each player and pet within eight tiles.
 * - Once a minute a water ball at whoever he fights within twelve: three
 *   tenths of their life, ten to forty, and off any mount for ten seconds.
 * - Struck from afar (a spell, an arrow), one time in four he calls a
 *   three parasitic eels beside whoever did it, at most once each half minute
 *   and while fewer than twenty-five are about; an eel lasts two minutes at most (Publish 70).
 * - Every two minutes he rams the ship of whoever he fights, two tiles off,
 *   for three to eight of its hit points, and bursts.
 * - Tainted life: whoever leeches life from him is hurt instead (1116778).
 *
 * Dead, his artifacts, body and the rest are game/creatures/sea-bosses.ts's.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
const EEL_SECONDS = 120;
const EELS_MOST = 25;

function burst(self: Creature): void {
  for (const who of foesNear(self, 8)) {
    who.effect(0x36bd, { speed: 20, duration: 10 });
    who.sound(0x307);
    harm(self, who, between(50, 125), { fire: 100 });
  }
  putOff(self, 'burst', between(15, 20));
}

function waterBall(self: Creature): void {
  const target = self.target;
  if (!target || target.dead || target.map !== self.map || self.distanceTo(target) > 12) return;
  if (!self.lineTo(target)) return;
  const damage = Math.max(10, Math.min(40, target.hits * 0.3));
  self.engine.fly(self, target, 0x36d4, 5, 0);
  harm(self, target, Math.trunc(damage), { physical: 100 });
  unseat(target, 10);
  putOff(self, 'water ball', 60);
}

function eel(self: Creature, near: Being): void {
  const eels = ((self.data['eels'] as number[] | undefined) ?? []).filter((serial) =>
    self.nearby(40).some((who) => who.serial === serial && !who.dead),
  );
  if (eels.length >= EELS_MOST) return void (self.data['eels'] = eels);
  // Three at once, about whoever struck him.
  for (let i = 0; i < 3; i++) {
    const at = { map: near.map, x: near.x - 1 + random(3), y: near.y - 1 + random(3), z: near.z };
    const [made] = self.spawn('parasitic eel', { at, passing: true });
    if (!made) continue;
    if (near.isPlayer) made.attack(near);
    made.after(EEL_SECONDS, () => {
      if (!made.dead && !made.gone) self.engine.remove(made);
    });
    eels.push(made.serial);
  }
  self.data['eels'] = eels;
  putOff(self, 'eel', 30);
}

export default creature('osiredon', {
  name: 'osiredon the scalis enforcer',
  bodies: [1068],
  hits: [75000, 75000],
  damage: [19, 26],
  str: 853,
  dex: 143,
  int: 131,
  stepSeconds: 0.2,
  wrestling: 125,
  tactics: 130,
  skills: {
    'Resisting Spells': 125.2,
    Magery: 124.8,
    'Evaluating Intelligence': 110.1,
    'Detecting Hidden': 100,
    Necromancy: 125.5,
    'Spirit Speak': 190,
  },
  resists: {
    physical: [80, 90],
    fire: [80, 90],
    cold: [85, 95],
    poison: [80, 90],
    energy: [80, 90],
  },
  damageTypes: { physical: 40, cold: 30, energy: 30 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  swims: true,
  waterOnly: true,
  fame: 25000,
  karma: -25000,
  carves: { meat: 5, scales: { amount: 20, colour: 'all' } },
  sound: 589,
  abilities: [castsSpells()],
  loot: [...lootPack('super boss', 5)],
  since: 'hs',
  onSpawn(self) {
    self.data['taintedLife'] = true;
    self.data['swims'] = true;
  },
  onThink(self) {
    if (due(self, 'burst')) burst(self);
    if (!self.target || self.target.dead) return;
    if (due(self, 'water ball')) waterBall(self);
    if (due(self, 'ram') && damageShip(self, self.target, 2, [3, 8])) {
      burst(self);
      putOff(self, 'ram', 120);
    }
  },
  onHurt(self, by) {
    if (!by || by.is(self) || self.distanceTo(by) <= 1) return;
    if (due(self, 'eel') && Math.random() < 0.25) eel(self, by);
  },
  onDeath(self, _killer, corpse) {
    seaBosses(self)?.died(self, corpse);
  },
});
