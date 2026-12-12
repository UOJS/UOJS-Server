import { creature, lootPack, type Being, type Creature } from '@uojs/server/scripting';
import { harm, huedEffect, isFoe } from '../../features/valley-of-eodon/_creatures.ts';
import { teleportTaunt } from '../_sa-champions.ts';
import { FISTS_OF_FURY, RAMPAGE } from '../../skills/_masteries.ts';

/**
 * Zipactriotl, the Kotl's weapon against the Myrmidex, woken in the Kotl
 * antechamber of the Great Pyramid once its eight stasis chambers are lit
 * (Time of Legends, Publish 93: features/myrmidex-threat/index.ts); Destruction of
 * Zipactriotl is to slay it. Goes for people on sight; a murderer to all,
 * not to be provoked, and no poison up to the parasitic's strength harms it.
 * Its blows are Disarm and Paralyzing Blow. In a fight:
 *
 * - Every forty-five to seventy seconds, a Wrestling mastery: Rampage, or
 *   Fists of Fury while its Rampage lasts (or half the time).
 * - Every forty-five to sixty seconds the players within four tiles have
 *   their mana turned to pure energy (1156856), a ring of energy goes about
 *   it, and some seconds later each player and player's pet within four is
 *   hurled fifteen tiles away from it, or until something stops them, for
 *   100 to 150 energy.
 * - Every fifteen seconds, one time in three, it draws to its side one
 *   within sixteen tiles whose pets are about them, not ridden.
 *
 * 60,000 hit points; 35,000 fame and -35,000 karma; five super boss packs.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */

interface MasteryArts {
  creatureUse(creature: Being, spell: number): boolean;
  has(who: Being, spell: number): boolean;
}
const roll = (min: number, max: number): number =>
  min + Math.floor(Math.random() * (max - min + 1));
const DIRECTIONS: readonly (readonly [number, number])[] = [
  [0, -1],
  [1, -1],
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [-1, -1],
];
/** The angles of its ring of energy, out and back. */
const RING = [
  300, 320, 340, 0, 20, 40, 60, 80, 100, 120, 140, 160, 180, 200, 220, 240, 260, 280, 260, 240, 220,
  200, 180, 160, 140, 120, 100, 80, 60, 40, 20, 0, 340, 320, 300,
];
const REACH = 4;

/** Mana to energy, and the blast. */
function special(self: Creature): void {
  for (const who of self.nearby(REACH))
    if (who.isPlayer && !who.dead && !who.isStaff) {
      who.setMana(0);
      who.tellCliloc(1156856, who, { hue: 0x21 }); // *Your mana is converted to pure energy!*
    }
  RING.forEach((angle, i) =>
    self.after(0.35 * i, () => {
      if (self.dead || self.gone) return;
      const x = self.x + Math.trunc(Math.cos((angle / 180) * Math.PI) * REACH),
        y = self.y + Math.trunc(Math.sin((angle / 180) * Math.PI) * REACH);
      const z = self.engine.standableZ({ map: self.map, x, y }) ?? self.z;
      huedEffect(
        self,
        0x3818,
        1150,
        { map: self.map, x: self.x, y: self.y, z: self.z + 10 },
        { map: self.map, x, y, z },
      );
    }),
  );
  self.after(0.33 * RING.length, () => {
    if (self.dead || self.gone) return;
    for (const who of self.nearby(REACH)) {
      if (!isFoe(self, who) || self.engine.forbidden('harm', self, who) !== undefined) continue;
      const dx = Math.sign(who.x - self.x),
        dy = Math.sign(who.y - self.y);
      const [ox, oy] = dx === 0 && dy === 0 ? DIRECTIONS[roll(0, 7)]! : [dx, dy];
      let x = who.x,
        y = who.y,
        z = who.z;
      for (let range = 1; range <= 15; range++) {
        const nz = self.engine.standableZ({ map: self.map, x: x + ox, y: y + oy });
        if (nz === undefined) break;
        x += ox;
        y += oy;
        z = nz;
      }
      if (x !== who.x || y !== who.y) self.engine.teleport(who, { map: self.map, x, y, z });
      harm(self, who, roll(100, 150), { energy: 100 });
    }
  });
}

/** One within sixteen tiles whose pets are about them, not ridden. */
function tamerNear(self: Creature): Being | undefined {
  const pets = self.engine.service<{ petsOf(master: Being): Being[] }>('pets');
  const near = self
    .nearby(16)
    .filter(
      (who) =>
        who.isPlayer &&
        !who.dead &&
        !who.isStaff &&
        self.canSee(who) &&
        (pets?.petsOf(who) ?? []).some((pet) => !pet.gone && !pet.dead && pet.map === who.map),
    );
  return near[roll(0, near.length - 1)];
}

export default creature('zipactriotl', {
  name: 'Zipactriotl',
  bodies: [1405],
  hits: [60000, 60000],
  damage: [22, 26],
  str: 950,
  dex: 825,
  int: 1500,
  stepSeconds: 0.3,
  wrestling: 115,
  tactics: 115,
  anatomy: 50,
  skills: { 'Resisting Spells': 125 },
  resists: {
    physical: [80, 90],
    fire: [60, 70],
    cold: [60, 70],
    poison: [50, 60],
    energy: [70, 80],
  },
  damageTypes: { physical: 50, energy: 50 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  notoriety: 'murderer',
  poisonImmune: 3,
  fame: 35000,
  karma: -35000,
  sound: 609,
  loot: [...lootPack('super boss', 5)],
  since: 'tol',
  onSpawn(self) {
    self.data['weaponSkill'] = 'Wrestling';
    self.data['weaponMoves'] = ['Disarm', 'ParalyzingBlow'];
  },
  onThink(self) {
    const foe = self.target;
    if (!foe || foe.dead) return;
    const now = self.engine.now();
    if (now >= Number(self.data['nextMastery'] ?? 0)) {
      self.data['nextMastery'] = now + roll(45, 70);
      const arts = self.engine.service<MasteryArts>('mastery-abilities');
      arts?.creatureUse(
        self,
        arts.has(self, RAMPAGE) || Math.random() > 0.5 ? FISTS_OF_FURY : RAMPAGE,
      );
    }
    if (now >= Number(self.data['nextSpecial'] ?? 0)) {
      self.data['nextSpecial'] = now + roll(45, 60);
      special(self);
    }
    if (self.ready('teleports to', 15) && Math.random() < 0.33) {
      const who = tamerNear(self);
      if (who && teleportTaunt(self, who)) self.attack(who);
    }
  },
});
