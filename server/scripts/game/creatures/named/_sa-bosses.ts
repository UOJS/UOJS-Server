import type { Being, Creature, ResistKind, Spot, Thing } from '@uojs/server/scripting';
import type { SaPeerlessBoss } from '../../features/peerless/sa.ts';
import { buffIcons } from '../../combat/_buff-icons.ts';

/**
 * What Stygian Abyss's bosses do beyond swinging and casting, as the
 * expansion's own publish tells it (8 September 2009): Medusa's Petrifying
 * Gaze, her statues, Venomous Bite and Lethal Arrow; the Stygian Dragon's
 * Flight and Fury, Crimson Meteor and Stygian Fireball; the Slasher of
 * Veils' Daemonic Targeting, Immortal Death, Spell Chain, True Fear and Angry
 * Fire. Where the publish gives no numbers, the game's scripts' are used.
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
  canFight(attacker: Being, target: Being | undefined): boolean;
}

export const random = (n: number): number => Math.floor(Math.random() * n);
export const between = (low: number, high: number): number => low + random(high - low + 1);
export const spotOf = (who: Being): Required<Spot> => ({
  map: who.map,
  x: who.x,
  y: who.y,
  z: who.z,
});
export const lairs = (self: Being): SaPeerlessBoss | undefined =>
  self.engine.service<SaPeerlessBoss>('sa-peerless');
const combat = (self: Being): Combat | undefined => self.engine.service<Combat>('combat');
const KINDS: readonly ResistKind[] = ['physical', 'fire', 'cold', 'poison', 'energy'];

/** Harm of some kinds to someone, from a boss. */
export function harm(
  self: Being,
  target: Being,
  amount: number,
  kinds: Partial<Record<ResistKind, number>>,
): void {
  self.engine.harmed(self, target);
  const fight = combat(self);
  if (fight) fight.harm(target, amount, kinds, self);
  else target.damage(amount, self);
}
/** Chaos: one kind of harm at random. */
export const chaos = (): Partial<Record<ResistKind, number>> => ({ [KINDS[random(5)]!]: 100 });

/** Whom a boss may lay its weight on: players and what serves them, alive, not staff, not itself. */
export const isFoe = (self: Being, who: Being): boolean =>
  !who.is(self) &&
  !who.dead &&
  !who.isStaff &&
  !who.data['petrified'] &&
  (who.isPlayer || who.master?.isPlayer === true);

/** Its foes within so many tiles, in its sight. */
export const foesNear = (self: Being, range: number): Being[] =>
  self.nearby(range).filter((who) => isFoe(self, who) && self.lineTo(who));

/** Seconds by the game's clock, and whether its moment for a thing has come. */
export const now = (self: Being): number => self.engine.now();
export const due = (self: Being, name: string): boolean =>
  now(self) >= Number(self.data[`next ${name}`] ?? 0);
export const putOff = (self: Being, name: string, seconds: number): void => {
  self.data[`next ${name}`] = now(self) + seconds;
};

/** A spot near it where one may stand. */
export function near(self: Being, range: number, of: Being = self): Required<Spot> {
  return (
    lairs(self)?.near(spotOf(of), range) ?? {
      map: of.map,
      x: of.x + between(-range, range),
      y: of.y + between(-range, range),
      z: of.z,
    }
  );
}

/** A helper beside a spot, counted with its master's lair (or simply there). */
export function helper(self: Creature, kind: string, at: Spot): Creature | undefined {
  const service = lairs(self);
  if (service) return service.helper(self, kind, at);
  const [one] = self.spawn(kind, { at, passing: true });
  return one;
}

/** The client's words to every player near it. */
export function tellNear(self: Being, cliloc: number, range = 12, hue?: number): void {
  for (const who of self.nearby(range))
    if (who.isPlayer) who.tellCliloc(cliloc, undefined, hue !== undefined ? { hue } : undefined);
}

/** The closest player, or pet of one, to someone within so many tiles. */
export function closestFoe(self: Being, of: Being, range: number): Being | undefined {
  return of
    .nearby(range)
    .filter((who) => isFoe(self, who))
    .sort((a, b) => of.distanceTo(a) - of.distanceTo(b))[0];
}

// ---- a statue: held fast and unharmed, until released --------------------------------

const STONE_HUE = 761;
/**
 * Turned to stone; for so many seconds if said, the moment it ends kept on them by the game's
 * clock (which runs on over a restart), so that a restart, which keeps no wait, does not leave
 * them stone for ever (see `restoreStone`).
 */
export function petrify(who: Being, stoneHue = true, seconds?: number): void {
  who.data['petrified'] = true;
  if (seconds !== undefined) who.data['petrified until'] = who.engine.now() + seconds;
  else delete who.data['petrified until'];
  who.setFrozen(true);
  if (stoneHue && !who.isPlayer) {
    who.data['hue before stone'] = who.hue;
    who.setHue(STONE_HUE);
  }
}
export function unpetrify(who: Being): void {
  if (who.gone) return;
  delete who.data['petrified'];
  delete who.data['petrified until'];
  who.setFrozen(false);
  buffIcons(who)?.hide(who, 'medusa stone');
  const hue = who.data['hue before stone'];
  if (typeof hue === 'number') {
    who.setHue(hue);
    delete who.data['hue before stone'];
  }
}

/** From High Seas on, the client's Medusa Stone icon on a player she has turned to stone, counting down to free. */
export function stoneIcon(who: Being, seconds: number): void {
  if (who.isPlayer && seconds > 0) buffIcons(who)?.show(who, 'medusa stone', { seconds });
}

// ---- Medusa --------------------------------------------------------------------------

/** The creatures turned to stone about her, of which she wakes one now and then. */
export const STONE_KINDS = [
  'ophidian warrior',
  'ophidian archmage',
  'wailing banshee',
  'ogre lord',
  'dragon',
  'undead gargoyle',
];
const MAX_STATUES = 5;
/** Those of her helpers that are statues of creatures, and the clones of whom she has gazed at. */
const statuesOf = (self: Being): number[] => (self.data['statues'] as number[] | undefined) ?? [];
const clonesOf = (self: Being): number[] => (self.data['clones'] as number[] | undefined) ?? [];

/** A statue of one of the old creatures beside her, at most five: now and then, while she fights. */
export function raiseStatue(self: Creature): void {
  if (!due(self, 'statue')) return;
  putOff(self, 'statue', between(30, 150));
  const alive = statuesOf(self).filter((serial) => {
    const one = self.nearby(30).find((who) => who.serial === serial);
    return one !== undefined && !one.dead && one.data['petrified'] === true;
  });
  if (alive.length >= MAX_STATUES) return void (self.data['statues'] = alive);
  const statue = helper(self, STONE_KINDS[random(STONE_KINDS.length)]!, near(self, 8));
  if (!statue) return void (self.data['statues'] = alive);
  petrify(statue);
  statue.stopFighting();
  self.data['statues'] = [...alive, statue.serial];
}

/** One of her statues woken, against the nearest player. */
export function releaseStatue(self: Creature): void {
  const statues = self
    .nearby(30)
    .filter((who) => statuesOf(self).includes(who.serial) && !who.dead && who.data['petrified']);
  const statue = statues[random(statues.length)] as Creature | undefined;
  if (!statue) return;
  self.data['statues'] = statuesOf(self).filter((serial) => serial !== statue.serial);
  unpetrify(statue);
  tellNear(statue, 1112767, 12, 43); // Medusa releases one of the petrified creatures!!
  const foe = closestFoe(self, statue, 12);
  if (foe) statue.attack(foe);
}

/** Someone near her she may turn to stone: a player, or a player's pet, in her sight. */
function gazeTarget(self: Creature): Being | undefined {
  const near = foesNear(self, 12);
  return near[random(near.length)];
}

/**
 * Her Petrifying Gaze: one she can see is turned to stone, unless a gorgon
 * lens turns it (and she looks again sooner), and a statue of them is left
 * beside her. Five to ten seconds later they can move again; as long again
 * and the statue wakes, an evil twin, against whoever is nearest.
 */
export function gaze(self: Creature): void {
  if (!due(self, 'gaze')) return;
  const target = gazeTarget(self);
  if (!target) return putOff(self, 'gaze', between(25, 65));
  if (lairs(self)?.blockGaze(target)) return putOff(self, 'gaze', between(25, 65));
  putOff(self, 'gaze', between(45, 75));
  const spot = near(self, 8);
  self.engine.sparkle(spot, 0x37b9, 0);
  const seconds = between(5, 10);
  const clone = helper(self, 'medusa clone', spot);
  if (clone) {
    clone.order('copy', target);
    petrify(clone, true, seconds * 2);
    self.data['clones'] = [...clonesOf(self), clone.serial];
  }
  petrify(target, false, seconds);
  self.engine.harmed(self, target);
  const owner = !target.isPlayer && !target.summoned ? target.master : undefined;
  if (owner)
    owner.tellCliloc(1113281, undefined, { hue: 43 }); // Your pet has been petrified!
  else target.tellCliloc(1112768); // You have been turned to stone!!!
  stoneIcon(target, seconds);
  self.engine.later(seconds, () => {
    unpetrify(target);
    if (owner) owner.tellCliloc(1113285, undefined, { hue: 43 }); // Beware! A statue of your pet has been created!
  });
  self.engine.later(seconds * 2, () => {
    if (!clone || clone.gone || clone.dead) return;
    unpetrify(clone);
    tellNear(clone, 1112767); // Medusa releases one of the petrified creatures!!
    const foe = closestFoe(self, clone, 12);
    if (foe) clone.attack(foe);
  });
}

/**
 * Medusa put back after a restart: those about her she had turned to stone for a while are
 * stone until that while is up (or free now, if it is past), a clone then waking against the
 * nearest foe; her statues, stone until she wakes them, are held fast again (being held is not
 * saved).
 */
export function restoreStone(self: Creature): void {
  for (const who of self.engine.beingsNear(self, 40)) {
    if (!who.data['petrified'] || who.dead) continue;
    const until = who.data['petrified until'];
    if (typeof until !== 'number') {
      who.setFrozen(true);
      continue;
    }
    const wake = (): void => {
      if (who.gone || who.data['petrified until'] !== until) return;
      unpetrify(who);
      if (!clonesOf(self).includes(who.serial) || who.dead) return;
      const foe = closestFoe(self, who, 12);
      if (foe) who.attack(foe);
    };
    const left = until - self.engine.now();
    if (left <= 0) wake();
    else {
      who.setFrozen(true);
      stoneIcon(who, left);
      self.engine.later(left, wake);
    }
  }
}

/** Her helpers, statues and clones, gone with her. */
export function clearMedusa(self: Being): void {
  const mine = new Set([...statuesOf(self), ...clonesOf(self)]);
  for (const who of self.nearby(40)) if (mine.has(who.serial) && !who.dead) self.engine.remove(who);
}

/** Her Venomous Bite: one blow in ten that lands, half a minute apart, poisons its target and every foe within three of her. */
export function venomousBite(self: Creature, target: Being): void {
  if (Math.random() >= 0.1 || self.mana < 30 || !self.ready('venomous bite', 30)) return;
  self.setMana(self.mana - 30);
  const level = hitPoison();
  for (const who of [target, ...foesNear(self, 3).filter((one) => !one.is(target))]) {
    target.sound(0xdd);
    who.effect(0x3728, { speed: 244, duration: 25 });
    who.tell(`${self.name} : poisoned you!`); // 1008097
    who.poison(level, self);
  }
}
/** Her Lethal Arrow: half her arrows that land poison, deadly four times in five, else lethal. */
export function lethalArrow(self: Creature, target: Being): void {
  if (Math.random() < 0.5) target.poison(hitPoison(), self);
}
const hitPoison = (): number => (Math.random() < 0.8 ? 3 : 4);

/** Her living scales: two or three at a time, seven to nine in all, a minute apart. */
export function harvestScales(self: Creature, by: Being): void {
  if (by.distanceTo(self) > 2) return by.tellCliloc(500446); // That is too far away.
  const left = Number(self.data['scales'] ?? between(8, 9));
  if (left <= 0) return by.tellCliloc(1112674); // There's nothing left to harvest from this creature.
  if (!due(self, 'harvest')) return by.tellCliloc(1112677); // The creature is still recovering from the previous harvest. Try again in a few seconds.
  const amount = Math.min(left, between(2, 3));
  self.data['scales'] = left - amount;
  putOff(self, 'harvest', 60);
  const scales = by.give('medusa light scales', amount) ?? by.drop('medusa light scales', amount);
  scales?.setHue(1266);
  by.tellCliloc(1112676); // You harvest magical resources from the creature and place it in your bag.
  self.drop(0x122d); // blood
}

// ---- the Stygian Dragon ---------------------------------------------------------------

/** The fire it leaves: a field that burns 2 to 4 those of players' side who stand in it each second. */
export function fireField(self: Creature, spot: Required<Spot>, seconds: number): void {
  const south = Math.random() < 0.5;
  const flame = self.engine.conjure(
    south ? 0x398c : 0x3996,
    spot,
    { kind: 'fire', by: self, magery: 0, blocks: false },
    seconds,
  );
  if (!flame) return;
  const burn = (): void => {
    if (!flame.exists || !flame.spot) return;
    for (const who of self.engine.beingsNear({ ...flame.spot, map: spot.map }, 0))
      if (who.x === flame.spot.x && who.y === flame.spot.y && isFoe(self, who))
        harm(self, who, between(2, 4), { fire: 100 });
    self.engine.later(1, burn);
  };
  self.engine.later(1, burn);
}

/**
 * Crimson Meteor: "Rains fireballs down on the arena, creating AoE
 * firefields." Fireballs fall about where its foe stood for six seconds,
 * fields of fire rising where they strike (one time in three, twenty-five
 * seconds); halfway, each of its foes who stood within two tiles of that
 * spot as it began takes 70 to 125 fire.
 */
export function crimsonMeteor(self: Creature, target: Being): void {
  const centre = spotOf(target);
  const caught = self.engine
    .beingsNear(centre, 2)
    .filter((who) => isFoe(self, who) && Math.abs(who.x - centre.x) <= 2);
  for (let tick = 0; tick < 25; tick++)
    self.engine.later(tick * 0.25, () => {
      if (self.gone) return;
      const spot = {
        map: centre.map,
        x: centre.x - 2 + random(5),
        y: centre.y - 2 + random(5),
        z: centre.z,
      };
      self.engine.soundAt(spot, 0x11d);
      if (Math.random() < 0.33) fireField(self, spot, 25);
      if (tick === 12)
        for (const who of caught) {
          if (who.gone || who.dead) continue;
          harm(self, who, between(70, 125), { fire: 100 });
          who.effect(0x36bd, { speed: 1, duration: 15 });
        }
    });
}

/** The column of fire: eight fields in a line from it toward its foe, burning 25 to 32 seconds. */
export function fireColumn(self: Creature, target: Being): void {
  const dx = Math.sign(target.x - self.x);
  const dy = Math.sign(target.y - self.y);
  if (dx === 0 && dy === 0) return;
  for (let i = 1; i <= 8; i++) {
    const x = self.x + dx * i,
      y = self.y + dy * i;
    const z = self.engine.standableZ({ map: self.map, x, y, z: self.z }) ?? self.z;
    fireField(self, { map: self.map, x, y, z }, between(25, 32));
  }
}

/** The Stygian Fireball: "void energy that rushes as multiple streaks of crackling energy towards a target": two seconds of streaks, then 120 to 150 chaos. */
export function stygianFireball(self: Creature, target: Being): void {
  if (self.distanceTo(target) > 10) return;
  self.sound(0x1f3);
  for (let tick = 0; tick <= 10; tick++)
    self.engine.later(tick * 0.2, () => {
      if (self.gone || target.gone) return;
      self.shoot(target, 0x46e6, { speed: 7 });
      if (tick === 10)
        self.engine.later(0.2, () => {
          if (!self.gone && !target.gone && !target.dead)
            harm(self, target, between(120, 150), chaos());
        });
    });
}

/** Flight and Fury: "The Stygian Dragon can freely fly around the arena": it takes wing and comes down beside another of its foes. */
export function flightAndFury(self: Creature): void {
  const foes = foesNear(self, 20).filter((who) => self.distanceTo(who) > 2);
  const to = foes[random(foes.length)];
  if (!to) return;
  self.animate(24);
  self.engine.teleport(self, near(self, 2, to));
  self.attack(to);
}

// ---- the Slasher of Veils ---------------------------------------------------------------

/** Angry Fire: one blow in ten that lands, thirty mana and half a minute apart, 30 to 40 more, of fire, physical and chaos. */
export function angryFire(self: Creature, target: Being): void {
  if (Math.random() >= 0.1 || self.mana < 30 || !self.ready('angry fire', 30)) return;
  self.setMana(self.mana - 30);
  harm(self, target, between(30, 40), { physical: 60, fire: 20, energy: 20 });
  target.effect(0x3709, { speed: 10, duration: 30 });
  target.sound(0x208);
  target.tellCliloc(1070823); // The creature hits you with its Angry Fire.
}

/** True Fear: one who comes within eight is held fast by fear, the less the better their Resisting Spells; one to three minutes before it takes them again. */
export function trueFear(self: Creature, who: Being): void {
  if (!isFoe(self, who) || !who.isPlayer || self.distanceTo(who) > 8) return;
  const key = `fear ${who.serial}`;
  if (!due(self, key)) return;
  // What it keeps of those whose time is past goes, so that it does not keep everyone it ever met.
  for (const [name, at] of Object.entries(self.data))
    if (name.startsWith('next fear ') && Number(at) <= now(self)) delete self.data[name];
  putOff(self, key, between(60, 180));
  const seconds = Math.max(1, Math.trunc(13 - who.skill('Resisting Spells') / 10));
  const cliloc =
    seconds <= 2
      ? 1080339 // A sense of discomfort passes through you, but it fades quickly
      : seconds <= 4
        ? 1080340 // An unfamiliar fear washes over you, and for a moment you're unable to move
        : seconds <= 7
          ? 1080341 // Panic grips you! You're unable to move, to think, to feel anything but fear!
          : seconds <= 10
            ? 1080342 // Terror slices into your very being, destroying any chance of resisting ~1_name~ you might have had
            : 1080343; // Everything around you dissolves into darkness as ~1_name~'s burning eyes fill your vision
  who.tellCliloc(cliloc, undefined, { args: self.name, hue: 0x21 });
  who.setFrozen(true);
  // From High Seas on, the client's True Fear icon, counting down to free.
  buffIcons(who)?.show(who, 'true fear', { seconds });
  self.engine.later(seconds, () => {
    if (who.gone) return;
    who.setFrozen(false);
    buffIcons(who)?.hide(who, 'true fear');
    who.tellCliloc(1005603); // You can move again!
  });
}

/**
 * Daemonic Targeting: "discern the most effective enemies, and quickly
 * dispatch damage to them": now and then it turns on whoever has done it the
 * most harm of late; and a caster who hurts it from afar, half the time, finds
 * it beside them.
 */
export function daemonicTargeting(self: Creature): void {
  if (!due(self, 'targeting')) return;
  putOff(self, 'targeting', 10);
  const harmed = (self.data['harmedBy'] as Record<string, number> | undefined) ?? {};
  const best = Object.entries(harmed).sort((a, b) => b[1] - a[1])[0];
  const who = best ? self.nearby(15).find((one) => String(one.serial) === best[0]) : undefined;
  self.data['harmedBy'] = {};
  if (who && isFoe(self, who) && !who.is(self.target ?? self)) self.attack(who);
}
export function noteHarm(self: Creature, by: Being | undefined, amount: number): void {
  const who = by?.isPlayer ? by : by?.master?.isPlayer ? by.master : undefined;
  if (!who) return;
  const harmed = (self.data['harmedBy'] as Record<string, number> | undefined) ?? {};
  harmed[who.serial] = (harmed[who.serial] ?? 0) + amount;
  self.data['harmedBy'] = harmed;
}
export function leapAtCaster(self: Creature, caster: Being): void {
  if (Math.random() >= 0.5 || caster.dead || caster.map !== self.map) return;
  if (self.distanceTo(caster) <= 1 || self.distanceTo(caster) > 10) return;
  self.engine.teleport(self, spotOf(caster));
  self.sound(0x1fe);
  self.attack(caster);
}

/** Spell Chain: "Rapidly casts several spells in a row": now and then three of its harmful spells at its foe, one after another. */
const CHAIN = ['Flame Strike', 'Energy Bolt', 'Lightning', 'Mind Blast', 'Explosion'];
export function spellChain(self: Creature, target: Being): void {
  if (!due(self, 'spell chain') || self.distanceTo(target) > 10 || !self.lineTo(target)) return;
  putOff(self, 'spell chain', between(30, 60));
  for (let i = 0; i < 3; i++)
    self.engine.later(i * 1.5, () => {
      if (self.gone || self.dead || target.dead || target.gone) return;
      self.cast(CHAIN[random(CHAIN.length)]!, { at: target, free: true });
    });
}

/** Immortal Death: "Can turn invulnerable mobs vulnerable before slaying them": a statue, or one held unharmed, is no longer so before its blows. */
export function immortalDeath(self: Creature, target: Being): void {
  if (target.data['petrified']) unpetrify(target);
}

/** A boss has fallen: its lair is told, and its artifacts dealt (game/creatures/sa-bosses.ts). */
export function fallen(self: Being, corpse: Thing | undefined): void {
  lairs(self)?.slain(self);
  self.engine
    .service<{ died(boss: Being, corpse: Thing | undefined): void }>('sa-bosses')
    ?.died(self, corpse);
}
