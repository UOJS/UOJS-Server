import type { Ability, Being, Creature, ResistKind, Spot } from '@uojs/server/scripting';
import { teleportTaunt } from '../../creatures/_sa-champions.ts';

/**
 * What the Valley of Eodon's creatures do beyond swinging, from Time of
 * Legends (Publish 90, 8 October 2015). The publish names the dinosaurs by
 * what they do ("A winged quadriped with an angry temperament and poisonous
 * breath", "razor sharp talons", "a dangerous tail"); where it gives no
 * numbers, the reference server's are used:
 *
 * - Grasping Claw (the gallusaurus, the wild tigers, the greater phoenix):
 *   one time in ten as its blow lands, thirty seconds apart, for 30 mana,
 *   fifteen in a hundred of its foe's physical resistance gone for five
 *   seconds (1070836); a second claw meanwhile lands on the weakened foe
 *   afresh (1070837), and it comes back after (1070838).
 * - Life Leech (the saurosaurus): one time in ten as its blow lands, for 5
 *   mana, ten to thirty seconds apart, five energy a second for five seconds
 *   drawn from its foe to mend it (1070848, 1070847, 1070849).
 * - Poison Breath (the dimetrosaur): as it thinks with its foe within three
 *   tiles, four times in ten, thirty seconds apart, for 50 mana (a wild one
 *   breathes without), everyone of its foes within ten tiles in its sight
 *   poisoned by its Poisoning (deadly from 60, lethal from 100) and burnt 50
 *   poison besides.
 * - The silverback gorilla's bananas: in a fight, at a foe within twelve
 *   tiles in its sight, a banana thrown that strikes a second later for 50
 *   to 85 physical; three seconds later another three times in four after
 *   every first throw, else five to fifteen seconds' rest.
 * - The infernus's trail of fire: in a fight, every ten to fifteen seconds,
 *   flames about its foe within twelve tiles (under them always, and half
 *   the time on each tile about them) that burn thirty to forty seconds;
 *   whoever is in them, or steps into them, is scorched 50 to 85 fire
 *   (1156084), as often as a second.
 * - The Dragon Turtle's bubbles (eodon champion, game/creatures/monsters/dragons/dragon-turtle.ts): every
 *   twenty-five to thirty-five seconds in a fight, eight bubbles rolling out
 *   from it a tile a second, five to eleven tiles, each of one of seven
 *   colours; a player, or a player's pet, in one's way has 25 of the kind
 *   of resistance its colour stands for gone for thirty seconds (1156192:
 *   physical, fire, cold, poison or energy), and the bubble bursts. Every
 *   forty to sixty seconds it shoots a bubble at each of those foes within
 *   eleven tiles in its sight, of the colour they were struck by last (or
 *   any), which strikes 0.7 seconds later for 60 to 80 of that kind. And
 *   every thirty seconds, one time in four, it draws one of the players
 *   within ten tiles to its side (TeleportsTo).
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
interface BuffIcons {
  show(who: Being, kind: string, options?: { seconds?: number }): void;
  hide(who: Being, ...kinds: string[]): void;
}

const roll = (min: number, max: number): number =>
  min + Math.floor(Math.random() * (max - min + 1));
const here = (who: Being): boolean => !who.gone && !who.dead;

/** Harm from a creature, by its kinds, as a blow's is resisted. */
export function harm(
  self: Being,
  target: Being,
  amount: number,
  kinds: Partial<Record<ResistKind, number>>,
): void {
  self.engine.harmed(self, target);
  const combat = self.engine.service<Combat>('combat');
  if (combat) combat.harm(target, amount, kinds, self);
  else target.damage(amount, self);
}

/** Those a creature of the Valley lays its weight on: players and what serves them, alive, not staff. */
export const isFoe = (self: Being, who: Being): boolean =>
  !who.is(self) && !who.dead && !who.isStaff && (who.isPlayer || who.master?.isPlayer === true);

/** Its foes within so many tiles, in its sight. */
export const foesNear = (self: Being, range: number): Being[] =>
  self.nearby(range).filter((who) => isFoe(self, who) && self.lineTo(who));

/** A special ability's chance as its blow lands: one time in ten, so many seconds apart, for its mana. */
function tries(self: Creature, name: string, mana: number, seconds = 30): boolean {
  if (Math.random() >= 0.1 || self.mana < mana || !self.ready(name, seconds)) return false;
  self.setMana(self.mana - mana);
  return true;
}

/**
 * The client's coloured effect (0xC0): at a spot (`at` alone), or moving from
 * one spot to another; shown to the players about it.
 */
export function huedEffect(
  self: Being,
  graphic: number,
  hue: number,
  at: Required<Spot>,
  to?: Required<Spot>,
): void {
  const p = new DataView(new ArrayBuffer(36));
  const end = to ?? at;
  p.setUint8(0, 0xc0);
  p.setUint8(1, to ? 0 : 2); // moving, or at a spot
  p.setUint16(10, graphic);
  p.setUint16(12, at.x);
  p.setUint16(14, at.y);
  p.setInt8(16, Math.max(-128, Math.min(127, at.z)));
  p.setUint16(17, end.x);
  p.setUint16(19, end.y);
  p.setInt8(21, Math.max(-128, Math.min(127, end.z)));
  p.setUint8(22, to ? 5 : 10); // speed
  p.setUint8(23, to ? 0 : 20); // duration
  p.setUint8(26, 0);
  p.setUint8(27, 0);
  p.setUint32(28, Math.max(0, hue - 1));
  p.setUint32(32, 0);
  const packet = new Uint8Array(p.buffer);
  for (const who of self.engine.beingsNear(at, 18)) if (who.isPlayer) who.send(packet);
}

// ---- Grasping Claw ----

/** Who has a claw's weakness on them, by serial: the resistance it took, and when it ends (the engine's seconds). */
const clawed = new Map<number, number>();
export function graspingClaw(): Ability {
  return {
    name: 'grasping claw',
    hit(self, target) {
      if (!tries(self, 'grasping claw', 30)) return;
      const again = clawed.has(target.serial);
      if (again) target.setResistMod('grasping claw', undefined);
      target.tellCliloc(
        again
          ? 1070837 // The creature lands another blow in your weakened state.
          : 1070836, // The blow from the creature's claws has made you more susceptible to physical attacks.
      );
      const lost = Math.trunc((target.resists.physical * 15) / 100);
      target.setResistMod('grasping claw', { physical: -lost });
      target.effect(0x373a, { speed: 10, duration: 15 });
      const ends = self.engine.now() + 5;
      clawed.set(target.serial, ends);
      self.engine.later(5, () => {
        if (clawed.get(target.serial) !== ends) return;
        clawed.delete(target.serial);
        if (target.gone) return;
        target.setResistMod('grasping claw', undefined);
        target.tellCliloc(1070838); // Your resistance to physical attacks has returned.
      });
    },
  };
}

// ---- Life Leech ----

const leeched = new Map<number, number>();
export function lifeLeech(): Ability {
  return {
    name: 'life leech',
    hit(self, target) {
      // Ten to thirty seconds apart, as the reference server rolls it each time.
      const wait = Number(self.data['life leech wait'] ?? 10);
      if (!tries(self, 'life leech', 5, wait)) return;
      self.data['life leech wait'] = roll(10, 29);
      const run = (leeched.get(target.serial) ?? 0) + 1;
      leeched.set(target.serial, run);
      target.tellCliloc(1070848); // You feel your life force being stolen away!
      let ticks = 0;
      const drain = (): void => {
        if (leeched.get(target.serial) !== run) return;
        if (!here(target) || ticks >= 5) {
          leeched.delete(target.serial);
          if (!target.gone) target.tellCliloc(1070849); // The drain on your life force is gone.
          return;
        }
        ticks++;
        const before = target.hits;
        harm(self, target, 5, { energy: 100 });
        if (!self.gone && !self.dead)
          self.setHits(Math.min(self.hitsMax, self.hits + Math.max(0, before - target.hits)));
        if (here(target)) target.tellCliloc(1070847); // The creature continues to steal your life force!
        self.engine.later(1, drain);
      };
      self.engine.later(1, drain);
    },
  };
}

// ---- Poison Breath ----

/** The poison a creature's breath carries, by its Poisoning: 0 lesser to 4 lethal. */
export const breathPoison = (poisoning: number): number =>
  poisoning >= 100 ? 4 : poisoning > 60 ? 3 : poisoning > 40 ? 2 : poisoning > 20 ? 1 : 0;

export function poisonBreath(options: { damage?: number } = {}): Ability {
  const { damage = 50 } = options;
  return {
    name: 'poison breath',
    think(self, target) {
      if (self.distanceTo(target) > 3 || !self.lineTo(target)) return;
      // A pet needs the mana for it; a wild one breathes without.
      const tame = self.masterSerial !== undefined;
      if (tame && self.mana < 50) return;
      if (Math.random() >= 0.4 || !self.ready('poison breath', 30)) return;
      if (tame) self.setMana(self.mana - 50);
      const level = breathPoison(self.skill('Poisoning'));
      const struck = self
        .nearby(10)
        .filter(
          (who) =>
            !who.is(self) &&
            !who.dead &&
            !who.isStaff &&
            self.lineTo(who) &&
            (who.is(target) || isFoe(self, who) || who.fighting?.is(self) === true),
        );
      for (const who of struck) {
        who.poison(level, self);
        self.engine.sparkle(who, 0x36b0, 0x229);
        if (damage > 0) harm(self, who, damage, { poison: 100 });
      }
    },
  };
}

// ---- the silverback gorilla's bananas ----

const BANANAS = [0x171f, 0x1720, 0x1721, 0x1722];
export function bananas(): Ability {
  return {
    name: 'bananas',
    think(self, target) {
      if (self.engine.now() < Number(self.data['next banana'] ?? 0)) return;
      if (self.distanceTo(target) > 12 || !self.lineTo(target) || !isFoeOrFighting(self, target))
        return;
      const thrown = Number(self.data['bananas thrown'] ?? 0) + 1;
      self.data['bananas thrown'] = thrown;
      // Three times in four it quickly throws another after a first.
      self.data['next banana'] =
        self.engine.now() +
        (thrown % 2 === 1 && Math.random() <= 0.75 ? 3 : 5 + Math.random() * 10);
      self.engine.harmed(self, target);
      self.engine.shoot(self, target, BANANAS[roll(0, BANANAS.length - 1)]!);
      self.engine.later(1, () => {
        if (!here(target) || self.gone) return;
        target.sound(0x11d);
        harm(self, target, roll(50, 85), { physical: 100 });
      });
    },
  };
}
const isFoeOrFighting = (self: Being, who: Being): boolean =>
  isFoe(self, who) || self.fighting?.is(who) === true;

// ---- the infernus's trail of fire ----

/** What lays an infernus's fire (the eodon system): a burning patch at a spot for so many seconds, which scorches its foes. */
export interface FireLayer {
  layFire(by: Being, at: Required<Spot>, seconds: number): void;
}
export function trailOfFire(): Ability {
  return {
    name: 'trail of fire',
    think(self, target) {
      if (self.engine.now() < Number(self.data['next fire'] ?? 0)) return;
      if (self.distanceTo(target) > 12 || target.map !== self.map) return;
      self.data['next fire'] = self.engine.now() + roll(10, 15);
      const layer = self.engine.service<FireLayer>('eodon');
      for (let x = target.x - 1; x <= target.x + 1; x++)
        for (let y = target.y - 1; y <= target.y + 1; y++) {
          if ((x !== target.x || y !== target.y) && Math.random() >= 0.5) continue;
          const z = self.engine.standableZ({ map: target.map, x, y });
          if (z !== undefined) layer?.layFire(self, { map: target.map, x, y, z }, roll(30, 40));
        }
    },
  };
}

/** The fire's bite on one in it: 50 to 85 fire, from the infernus that laid it. */
export function scorch(by: Being, who: Being): void {
  if (!isFoeOrFighting(by, who) || who.dead) return;
  harm(by, who, roll(50, 85), { fire: 100 });
  by.engine.soundAt(who, 0x1dd);
  who.tellCliloc(1156084); // *The trail of fire scorches you, setting you ablaze!*
}

// ---- the Dragon Turtle ----

/** The seven colours of its bubbles, and the harm each stands for. */
export const BUBBLE_HUES: readonly (readonly [hue: number, kind: ResistKind])[] = [
  [0, 'physical'],
  [33, 'fire'],
  [44, 'fire'],
  [9, 'cold'],
  [63, 'poison'],
  [53, 'energy'],
  [117, 'energy'],
];
const BUBBLE = 13920;
/** The eight ways the bubbles roll, as steps of x and y: north round to north-west. */
const WAYS: readonly (readonly [number, number])[] = [
  [0, -1],
  [1, -1],
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [-1, -1],
];
/** Who a bubble struck last, and with which colour; each mod of theirs, to be lifted thirty seconds after. */
const struckBy = new Map<number, number>();
let mods = 0;

/** A bubble's lowering of one kind of resistance, 25 for thirty seconds. */
function soak(self: Being, who: Being, hue: number): void {
  const kind = BUBBLE_HUES.find(([one]) => one === hue)?.[1] ?? 'physical';
  struckBy.set(who.serial, hue);
  const source = `dragon turtle bubble ${++mods}`;
  who.setResistMod(source, { [kind]: -25 });
  who.effect(BUBBLE, { speed: 10, duration: 60 });
  const icons = self.engine.service<BuffIcons>('buff-icons');
  icons?.show(who, 'dragon turtle bubbles', { seconds: 30 });
  self.engine.later(30, () => {
    if (who.gone) return;
    who.setResistMod(source, undefined);
    if (struckBy.get(who.serial) === hue) struckBy.delete(who.serial);
    icons?.hide(who, 'dragon turtle bubbles');
  });
}

/**
 * The Dragon Turtle's breath, as the reference server's dragons breathe: at
 * its foe within twelve tiles in its sight, thirty to forty-five seconds
 * apart, a sixth of its health in fire (0.16 of it, two hundred at most),
 * resisted as fire is.
 */
export function dragonTurtleBreath(): Ability {
  return {
    name: 'dragon breath',
    think(self, target) {
      if (self.distanceTo(target) > 12 || !self.lineTo(target)) return;
      if (self.engine.now() < Number(self.data['next breath'] ?? 0)) return;
      self.data['next breath'] = self.engine.now() + roll(30, 45);
      self.shoot(target, 0x36d4, { speed: 5, explodes: true });
      self.sound(0x227);
      const amount = Math.min(200, Math.trunc(self.hits * 0.16));
      self.engine.later(1, () => {
        if (here(target) && !self.gone && !self.dead) harm(self, target, amount, { fire: 100 });
      });
    },
  };
}

export function dragonTurtleBubbles(): Ability {
  return {
    name: 'bubbles',
    think(self) {
      const now = self.engine.now();
      if (now >= Number(self.data['next bubbles'] ?? 0)) {
        self.data['next bubbles'] = now + roll(25, 35);
        rollBubbles(self);
      }
      if (now >= Number(self.data['next bubble attack'] ?? 0)) {
        self.data['next bubble attack'] = now + roll(40, 60);
        bubbleAttack(self);
      }
      // Every thirty seconds, one time in four, one of the players near is drawn to its side.
      if (self.ready('teleports to', 30) && Math.random() < 0.25) {
        const near = self
          .nearby(10)
          .filter((who) => who.isPlayer && !who.dead && !who.isStaff && self.canSee(who));
        const who = near[roll(0, near.length - 1)];
        if (who) teleportTaunt(self, who);
      }
    },
  };
}

/** Eight bubbles rolling out from it, a tile a second, turning now and then after the third. */
export function rollBubbles(self: Creature): void {
  const length = roll(5, 11);
  const bubbles = WAYS.map((way) => ({
    x: self.x,
    y: self.y,
    way: WAYS.indexOf(way),
    hue: BUBBLE_HUES[roll(0, BUBBLE_HUES.length - 1)]![0],
    burst: false,
  }));
  const map = self.map;
  for (let step = 0; step < length; step++)
    self.engine.later(step + 1, () => {
      if (self.gone || self.dead) return;
      for (const bubble of bubbles) {
        if (bubble.burst) continue;
        if (step > 2 && Math.random() < 0.4) bubble.way = (bubble.way + 1) % 8;
        const [dx, dy] = WAYS[bubble.way]!;
        bubble.x += dx;
        bubble.y += dy;
        const z = self.engine.standableZ({ map, x: bubble.x, y: bubble.y }) ?? self.z;
        const spot = { map, x: bubble.x, y: bubble.y, z };
        const caught = self.engine
          .beingsNear(spot, 0)
          .filter((who) => who.x === bubble.x && who.y === bubble.y && isFoe(self, who));
        if (caught.length > 0) {
          bubble.burst = true;
          for (const who of caught) soak(self, who, bubble.hue);
        } else huedEffect(self, BUBBLE, bubble.hue, spot);
      }
    });
}

/** A bubble shot at each of its foes about it, of the colour that struck them last. */
export function bubbleAttack(self: Creature): void {
  for (const foe of foesNear(self, 11)) {
    const hue = struckBy.get(foe.serial) ?? BUBBLE_HUES[roll(0, BUBBLE_HUES.length - 1)]![0];
    huedEffect(
      self,
      BUBBLE,
      hue,
      { map: self.map, x: self.x, y: self.y, z: self.z + 10 },
      { map: foe.map, x: foe.x, y: foe.y, z: foe.z + 10 },
    );
    self.engine.later(0.7, () => {
      if (self.gone || self.dead || !here(foe)) return;
      const kind = BUBBLE_HUES.find(([one]) => one === hue)?.[1] ?? 'physical';
      harm(self, foe, roll(60, 80), { [kind]: 100 });
    });
  }
}
