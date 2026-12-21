import type { Ability, Being, Creature, ResistKind } from '@uojs/server/scripting';
import { sayCliloc } from '../people/_people.ts';
import { buffIcons } from '../combat/_buff-icons.ts';

/**
 * What Stygian Abyss's two champions of Felucca do beyond swinging and
 * casting, as the expansion's own notes (8 September 2009) describe them;
 * where the notes give no number, the numbers are the ones the game's
 * emulators settled on, and where neither has one, ours is said.
 *
 * The Primeval Lich (champion of the Infused, in the Lands of the Lich):
 *
 * - Howl of the Lich: "a cold blast radius causing cold damage to all
 *   players and their pets": everyone of the players' side within sixteen
 *   tiles takes three fifths of their health in cold, never less than 100
 *   nor more than 200.
 * - Creeping Death: lightning on up to six of the players' side within
 *   fifteen tiles, as hard as the howl (in energy).
 *   The howl and the lightning are tried one time in five as a blow of its
 *   lands, one or the other, 25 to 35 seconds apart.
 * - Unholy Touch: "temporarily draining some of his skills and attributes":
 *   as it thinks, 5 to 27 seconds apart, nine times in ten the one it fights,
 *   if within eight tiles and its to harm, loses for thirty seconds a share of
 *   every skill and resistance they have: a fifth, less a hundredth for each
 *   ten points of Resisting Spells (a tenth at grandmaster). Not again while
 *   it lasts. It is a caster and seldom lands a blow, so it is not kept to
 *   its blows.
 * - Shadow dwellers: one time in twenty as it is struck by a blow or a spell,
 *   two or three come up about it and go for whoever struck it
 *   (`lichStruck`, which its script calls as it hears so).
 * - Teleport Taunt: "taunt players out of attack range when they attack the
 *   lich with ranged weapons or magic": hurt from more than a tile away by a
 *   player (or a player's pet, whose master it takes), one time in four, no
 *   more than once in five seconds, it pulls them to its side and turns on
 *   them.
 *
 * The Abyssal Infernal (champion of Terror, in the Abyssal Lair), every 35 to
 * 45 seconds while it fights, one of:
 *
 * - Meteors: "burning meteors to devastate the battlefield": it cries out
 *   (1112362) and a second and three quarters later everyone of the players'
 *   side within eight tiles takes 90 to 110 fire.
 * - Condemnation: "teleporting them to one of the 5 lava pits around in
 *   lair", stunned for a while and burning: a player within eight tiles is
 *   sent to a pit, held fifteen seconds, and burns there 5 to 10 fire each
 *   two seconds while held (the burning's number is ours: neither the notes
 *   nor any emulator gives one). They walk back.
 * - Mark of One: "greatly reduces the targets HP": its foe loses half the
 *   health they have (ours: no number is given anywhere).
 *
 * And Fiendish Calling, "weak versions of Elementals in small groups (5%
 * chance)": one time in twenty as its blow lands, three of one kind of the
 * summoned elementals (air, earth, fire or water) about its foe, none while
 * its last are standing.
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */

interface Combat {
  harm(
    target: Being,
    amount: number,
    kinds: Partial<Record<ResistKind, number>>,
    from?: Being,
  ): void;
}

const roll = (min: number, max: number): number =>
  min + Math.floor(Math.random() * (max - min + 1));

function harm(
  self: Being,
  target: Being,
  amount: number,
  kinds: Partial<Record<ResistKind, number>>,
): void {
  const combat = self.engine.service<Combat>('combat');
  if (combat) combat.harm(target, amount, kinds, self);
  else target.damage(amount, self);
}

/** Players and their pets within so many tiles, alive and not staff. */
function playersSide(self: Being, range: number): Being[] {
  return self
    .nearby(range)
    .filter(
      (one) =>
        !one.dead &&
        !one.isStaff &&
        !one.is(self) &&
        (one.isPlayer || one.master?.isPlayer === true),
    );
}

/** Three fifths of their health, from 100 to 200: the Lich's howl and lightning. */
const lichBlow = (who: Being): number => Math.min(200, Math.max(100, Math.floor(who.hits * 0.6)));

/** When a creature may next try a timed ability, by name, on the game's clock: kept with it, so it goes as it goes. */
function due(self: Creature, name: string): boolean {
  return self.engine.now() >= Number(self.data[`next ${name}`] ?? 0);
}
function wait(self: Creature, name: string, seconds: number): void {
  self.data[`next ${name}`] = self.engine.now() + seconds;
}

// ---- the Primeval Lich ----

export function howlOfTheLich(self: Creature): number {
  self.sound(0x64c);
  self.effect(0x3709, { speed: 10, duration: 30 });
  const struck = playersSide(self, 16);
  for (const who of struck) harm(self, who, lichBlow(who), { cold: 100 });
  return struck.length;
}

export function creepingDeath(self: Creature): number {
  const struck = playersSide(self, 15)
    .filter((one) => one.kind !== 'shadowdweller')
    .slice(0, 6);
  for (const who of struck) {
    who.lightning();
    who.sound(0x51d);
    harm(self, who, lichBlow(who), { energy: 100 });
  }
  return struck.length;
}

/** Two or three shadow dwellers come up about the Lich and go for whoever struck it: how many. */
export function shadowDwellers(self: Creature, by: Being): number {
  const count = roll(2, 3);
  const at = { map: self.map, x: self.x, y: self.y, z: self.z };
  // Of the fight, gone at a restart.
  const made = self.spawn('shadow dweller', { at, count, passing: true });
  for (const dweller of made) if (!by.dead && !by.gone) dweller.attack(by);
  return made.length;
}

/** The Lich hears it is struck, by a blow or a spell (its script's onOrder): one time in twenty, shadow dwellers. */
export function lichStruck(self: Creature, what: string, by: Being | undefined): void {
  if (!by || self.dead || (what !== 'got melee attack' && what !== 'damaged by spell')) return;
  if (Math.random() < 0.05) shadowDwellers(self, by);
}

/** Those the Lich's touch has drained, and what was laid on them. */
const touched = new Set<number>();
export function unholyTouch(self: Creature, target: Being): boolean {
  if (touched.has(target.serial) || target.dead) return false;
  const scalar = (20 - target.skill('Resisting Spells') / 10) / 100;
  const resists: Partial<Record<ResistKind, number>> = {};
  for (const kind of ['physical', 'fire', 'cold', 'poison', 'energy'] as const)
    if (target.resists[kind] > 0) resists[kind] = -Math.floor(target.resists[kind] * scalar);
  const skills = self.engine
    .skillNames()
    .filter((name) => target.skill(name) > 0)
    .map((name) => [name, Math.round(target.skill(name) * scalar * 10) / 10] as const);
  touched.add(target.serial);
  target.setResistMod('unholy touch', resists);
  for (const [name, less] of skills) target.setSkillMod(`unholy touch: ${name}`, name, -less);
  target.sound(0x458);
  self.engine.later(30, () => {
    touched.delete(target.serial);
    if (target.gone) return;
    target.setResistMod('unholy touch', undefined);
    for (const [name] of skills) target.setSkillMod(`unholy touch: ${name}`, name, undefined);
  });
  return true;
}

export function teleportTaunt(self: Creature, by: Being): boolean {
  const who = by.isPlayer ? by : by.master?.isPlayer ? by.master : undefined;
  if (!who || who.dead || who.isStaff || who.map !== self.map) return false;
  const away = self.distanceTo(who);
  if (away <= 1 || away > 16) return false;
  const from = { map: who.map, x: who.x, y: who.y, z: who.z };
  const at = [
    [-1, -1],
    [-1, 0],
    [-1, 1],
    [0, -1],
    [0, 1],
    [1, -1],
    [1, 0],
    [1, 1],
  ]
    .map(([dx, dy]) => {
      const x = self.x + dx!,
        y = self.y + dy!;
      const z = self.engine.standableZ({ map: self.map, x, y });
      return z === undefined ? undefined : { map: self.map, x, y, z };
    })
    .find((spot) => spot !== undefined) ?? { map: self.map, x: self.x, y: self.y, z: self.z };
  if (!self.engine.teleport(who, at)) return false;
  self.engine.sparkle(from, 0x3728, 0x1fe);
  who.effect(0x3728, { speed: 10, duration: 10 });
  self.attack(who);
  return true;
}

/** The Primeval Lich's four, as one ability. */
export function primevalLich(): Ability {
  return {
    name: 'primeval lich',
    think(self, target) {
      if (!due(self, 'touch') || target.dead || self.distanceTo(target) > 8) return;
      if (self.engine.forbidden('harm', self, target) !== undefined) return;
      wait(self, 'touch', 5 + Math.random() * 22);
      if (Math.random() < 0.9) unholyTouch(self, target);
    },
    hit(self) {
      if (!due(self, 'blast') || Math.random() >= 0.2) return;
      wait(self, 'blast', roll(25, 35));
      if (Math.random() < 0.5) howlOfTheLich(self);
      else creepingDeath(self);
    },
    hurt(self, by) {
      if (!by || Math.random() >= 0.25 || !due(self, 'taunt')) return;
      if (teleportTaunt(self, by)) wait(self, 'taunt', 5);
    },
  };
}

// ---- the Abyssal Infernal ----

/** The five lava pits about the Abyssal Lair of Felucca. */
export const LAVA_PITS: readonly { x: number; y: number; z: number }[] = [
  { x: 6949, y: 701, z: 32 },
  { x: 6941, y: 761, z: 32 },
  { x: 7015, y: 688, z: 32 },
  { x: 7043, y: 751, z: 32 },
  { x: 6999, y: 798, z: 32 },
];

export function meteors(self: Creature): void {
  sayCliloc(self, 1112362); // You will burn to a pile of ash!
  self.engine.soundAt(self, 0x349);
  self.effect(0x3709, { speed: 10, duration: 30 });
  const struck = playersSide(self, 8);
  self.after(1.75, () => {
    self.engine.soundAt(self, 0x44b);
    for (const who of struck)
      if (!who.gone && !who.dead && who.distanceTo(self) <= 8)
        harm(self, who, roll(90, 110), { fire: 100 });
  });
}

const condemned = new Set<number>();
export function condemnation(self: Creature): Being | undefined {
  const choices = playersSide(self, 8).filter((one) => one.isPlayer && !condemned.has(one.serial));
  const who = choices[Math.floor(Math.random() * choices.length)];
  if (!who) return undefined;
  const pit = LAVA_PITS[Math.floor(Math.random() * LAVA_PITS.length)]!;
  if (!self.engine.teleport(who, { map: self.map, ...pit })) return undefined;
  condemned.add(who.serial);
  who.effect(0x376a, { speed: 9, duration: 32 });
  who.sound(0x1fe);
  who.setFrozen(true);
  // From High Seas on, held by the client's True Fear icon, counting down the fifteen seconds.
  buffIcons(who)?.show(who, 'true fear', { seconds: 15 });
  let left = 7;
  const burn = (): void => {
    if (who.gone || who.dead || left-- <= 0) return;
    harm(self, who, roll(5, 10), { fire: 100 });
    self.engine.later(2, burn);
  };
  self.engine.later(2, burn);
  self.engine.later(15, () => {
    condemned.delete(who.serial);
    if (who.gone) return;
    who.setFrozen(false);
    buffIcons(who)?.hide(who, 'true fear');
    who.tellCliloc(1005603); // You can move again!
  });
  return who;
}

export function markOfOne(self: Creature, target: Being): number {
  if (target.dead) return 0;
  const lost = Math.floor(target.hits / 2);
  target.effect(0x37b9, { speed: 10, duration: 5 });
  target.sound(0x1f1);
  target.damage(lost, self);
  return lost;
}

/** The elementals each Abyssal Infernal last called, by its serial: forgotten as it dies or goes. */
const callers = new Map<number, { by: Creature; made: Creature[] }>();
const ELEMENTALS = [
  'summoned air elemental',
  'summoned earth elemental',
  'summoned fire elemental',
  'summoned water elemental',
];
export function fiendishCalling(self: Creature, target: Being): Creature[] {
  // Any taken away without dying are forgotten here.
  for (const [serial, { by }] of callers) if (by.gone || by.dead) callers.delete(serial);
  const standing = (callers.get(self.serial)?.made ?? []).filter((one) => !one.gone && !one.dead);
  if (standing.length > 0) return [];
  const kind = ELEMENTALS[Math.floor(Math.random() * ELEMENTALS.length)]!;
  const made = self.spawn(kind, {
    at: { map: target.map, x: target.x, y: target.y, z: target.z },
    count: 3,
    // Of the fight, gone at a restart.
    passing: true,
  });
  for (const one of made) one.attack(target);
  callers.set(self.serial, { by: self, made });
  return made;
}

/** The Abyssal Infernal's four, as one ability. */
export function abyssalInfernal(): Ability {
  return {
    name: 'abyssal infernal',
    think(self, target) {
      if (!due(self, 'power')) return;
      wait(self, 'power', roll(35, 45));
      const which = Math.floor(Math.random() * 3);
      if (which === 0) meteors(self);
      else if (which === 1) condemnation(self);
      else markOfOne(self, target);
    },
    hit(self, target) {
      if (Math.random() < 0.05) fiendishCalling(self, target);
    },
    death(self) {
      callers.delete(self.serial);
    },
  };
}
