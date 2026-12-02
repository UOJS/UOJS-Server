import type { Being, Creature, Loot, ResistKind, Thing } from '@uojs/server/scripting';

/**
 * What Tokuno's creatures of Samurai Empire share: typed harm, the yomotsu's
 * maniacal laugh, the hiryu's dismounting blow and colours, and the lines of
 * loot they pack.
 *
 * Not a script itself (files that begin with an underscore are not read as
 * scripts): the creatures of Tokuno are made with this.
 */

interface Combat {
  harm(
    target: Being,
    amount: number,
    kinds: Partial<Record<ResistKind, number>>,
    from?: Being,
  ): void;
}
interface Mounts {
  isMounted(who: Being): boolean;
  dismount(rider: Being, options?: { dazedSeconds?: number }): unknown;
}

export const roll = (min: number, max: number): number =>
  min + Math.floor(Math.random() * (max - min + 1));

/**
 * A juka lord given power by a juka mage (game/creatures/monsters/humanoids/juka-mage.ts): marked
 * so, with what it had before and until when by the game's clock kept beside the mark, so that a
 * restart meanwhile does not leave it so for ever.
 */
export const JUKA_EMPOWERED = 'jukaEmpowered';
const JUKA_WAS = 'jukaEmpoweredFrom';
interface Empowered {
  hitsMax: number;
  str: number;
  dex: number;
  until: number;
}

/** A juka lord given power for so many seconds, as a juka mage gives it. */
export function empowerJuka(lord: Being, seconds: number): void {
  const was = { hitsMax: lord.hitsMax, str: lord.rawStats.str, dex: lord.rawStats.dex };
  const until = lord.engine.now() + seconds;
  lord.data[JUKA_EMPOWERED] = true;
  lord.data[JUKA_WAS] = { ...was, until };
  const more = Math.floor(was.hitsMax * 0.75);
  const hurt = lord.hits;
  lord.setHitsMax(was.hitsMax + more);
  lord.setHits(Math.min(was.hitsMax + more, hurt + more));
  lord.setRawStat('str', was.str + Math.floor(was.str / 2));
  lord.setRawStat('dex', was.dex + Math.floor(was.dex / 2));
  lord.setStam(lord.stam + Math.floor(was.dex / 2));
  lord.engine.later(seconds, () => {
    const now = lord.data[JUKA_WAS] as Empowered | undefined;
    if (!lord.gone && now?.until === until) unempowerJuka(lord);
  });
}

/** A juka lord's power taken away again: as it was, its wounds kept. */
export function unempowerJuka(lord: Being): void {
  const was = lord.data[JUKA_WAS] as Empowered | undefined;
  delete lord.data[JUKA_EMPOWERED];
  delete lord.data[JUKA_WAS];
  if (!was) return;
  const left = lord.hits;
  lord.setHitsMax(was.hitsMax);
  lord.setRawStat('str', was.str);
  lord.setRawStat('dex', was.dex);
  if (!lord.dead) lord.setHits(Math.max(1, Math.min(left, was.hitsMax)));
}

/** A juka lord put back after a restart: its power ends when it was to, or now if that is past. */
export function restoreJuka(lord: Creature): void {
  if (lord.data[JUKA_EMPOWERED] === undefined) return;
  const was = lord.data[JUKA_WAS] as Empowered | undefined;
  const left = was ? was.until - lord.engine.now() : 0;
  if (!was || left <= 0) return unempowerJuka(lord);
  lord.after(left, () => {
    if ((lord.data[JUKA_WAS] as Empowered | undefined)?.until === was.until) unempowerJuka(lord);
  });
}

/** So much harm of so many kinds, through the target's resistances. */
export function harm(
  self: Being,
  target: Being,
  amount: number,
  kinds: Partial<Record<ResistKind, number>>,
): void {
  const combat = self.engine.service<Combat>('combat');
  if (combat) combat.harm(target, amount, kinds, self);
  else target.damage(amount, self);
}

/**
 * The yomotsu's Maniacal Laugh (the yomotsu warrior's, priest's and
 * elder's): one blow in ten it lands freezes its foe for four seconds, or
 * until they are struck, as Paralyze holds. It takes hold once the blow has
 * done its harm, so that the blow itself does not free them.
 */
export function maniacalLaugh(self: Creature, target: Being): void {
  if (Math.random() >= 0.1) return;
  self.engine.later(0, () => {
    if (target.gone || target.dead) return;
    target.effect(0x37b9, { speed: 10, duration: 5 });
    target.tellCliloc(1070840); // You are frozen as the creature laughs maniacally.
    target.paralyze(4);
  });
}

/**
 * The hiryu's Dismount (the hiryu's and the lesser hiryu's, readied two
 * swings in five, as a creature's weapon ability is): a blow that lands on one riding knocks them
 * from their mount, dazed for ten seconds, and, the hiryu being on foot,
 * hurts them 15 to 25 more, all physical. It costs the hiryu twenty mana,
 * and is not tried without it. On one on foot it does nothing. The
 * Mondain's Legacy rule that a lesser hiryu misses it eight times in ten is
 * left out.
 */
export function hiryuDismount(self: Creature, target: Being): void {
  const mounts = self.engine.service<Mounts>('mounts');
  if (!mounts || Math.random() >= 0.4 || !mounts.isMounted(target)) return;
  if (self.mana < 20) return;
  self.setMana(self.mana - 20);
  target.sound(0x140);
  self.engine.glow(target, 0x3728, 10, 15, 0);
  if (target.isPlayer) target.tellCliloc(1060083); // You fall off of your mount and take damage!
  mounts.dismount(target, { dazedSeconds: 10 });
  harm(self, target, roll(15, 25), { physical: 100 });
}

/** A hiryu's colour (Hiryu.GetHue, LesserHiryu.GetHue): none 1000 times in 1075, else one of thirteen rare ones. */
export function hiryuHue(): number {
  const rand = Math.floor(Math.random() * 1075);
  const rare: readonly (readonly [number, number])[] = [
    [0, 0x855c],
    [1, 0x8490],
    [3, 0x8030],
    [5, 0x8037],
    [8, 0x8295],
    [11, 0x8123],
    [16, 0x8482],
    [24, 0x8487],
    [34, 0x8032],
    [44, 0x8899],
    [54, 0x8495],
    [64, 0x848d],
    [74, 0x847f],
  ];
  return rare.find(([most]) => rand <= most)?.[1] ?? 0;
}

/** A body part or bones: an arm, a leg, a torso, a bone, a rib cage or a pile of bones. */
export const BODY_PART_OR_BONES: Loot = {
  item: [0x1da1, 0x1da2, 0x1d9f, 0x1da4, 0x1da3, 0x0f7e, 0x1b17, 0x1b09],
};

/** A piece of leather armour, six times in twelve (the deathwatch beetles' PackItem): gorget, gloves, arms, legs, cap or tunic. */
export const LEATHER_PIECE: Loot = {
  item: [0x13c7, 0x13c6, 0x13cd, 0x13cb, 0x1db9, 0x13cc],
  chance: 0.5,
};

const WEAPON_LAYERS: ReadonlySet<number> = new Set([1, 2]);
/** The weapons the ronin and the elite ninja carry, and the hand each is held in: a katana, a wakizashi and a longsword in one, the rest in both. */
const CARRIED: ReadonlyMap<number, number> = new Map([
  [0x13ff, 1],
  [0x27a4, 1],
  [0x0f61, 1],
  [0x27a2, 2],
  [0x143e, 2],
  [0x27a3, 2],
  [0x27ae, 2],
  [0x27a9, 2],
  [0x27af, 2],
  [0x27ab, 2],
  [0x27ad, 2],
]);
/** The hand a weapon is held in, if it is one. */
const handOf = (thing: Thing): number | undefined =>
  CARRIED.get(thing.graphic) ?? (thing.arms?.weapon ? thing.wornOn : undefined);
/** What it holds in its hands as a weapon, if anything. */
const heldWeapon = (self: Being): Thing | undefined =>
  self.worn().find(({ thing, layer }) => WEAPON_LAYERS.has(layer) && handOf(thing) !== undefined)
    ?.thing;

/**
 * The ronin's and the elite ninja's ChangeWeapon: in a fight, every thirty
 * seconds to a minute, it puts away what it holds and takes up another of
 * the weapons in its pack, at random. For its onThink; `now` takes the
 * first one up at once, as an elite ninja does when it is made.
 */
export function changeWeapon(self: Creature, now = false): void {
  if (!now && (!self.fighting || Number(self.data['nextWeaponChange'] ?? 0) > self.engine.now()))
    return;
  const held = heldWeapon(self);
  const others = (self.pack?.contents() ?? []).filter(
    (thing) => handOf(thing) !== undefined && thing.data['keptOnDeath'] !== true,
  );
  const next = others[Math.floor(Math.random() * others.length)];
  if (!next) return;
  if (held) self.stow(held);
  self.putOn(next, handOf(next)!);
  self.data['nextWeaponChange'] = self.engine.now() + roll(30, 60);
}

/** What a warrior wore and carried goes into its body (all it wore but hair, and its pack), but for what is marked to stay (`keptOnDeath`): the elite ninja's belt and fukiyas, which cannot be moved. */
export function gearToCorpse(self: Being, corpse: Thing | undefined): void {
  if (!corpse) return;
  const things = [
    ...self
      .worn()
      .flatMap(({ thing, layer }) =>
        layer === 11 || layer === 16 || layer === 21 || layer > 24 ? [] : [thing],
      ),
    ...(self.pack?.contents() ?? []),
  ];
  for (const thing of things)
    if (thing.data['keptOnDeath'] !== true)
      thing.putIn(corpse, { x: roll(40, 100), y: roll(50, 90) });
}

/** The mage's eight reagents. */
export const REAGENTS = [0x0f7a, 0x0f7b, 0x0f84, 0x0f85, 0x0f86, 0x0f88, 0x0f8c, 0x0f8d] as const;
/** The necromancer's five: daemon blood, bat wing, pig iron, nox crystal, grave dust. */
export const NECRO_REAGENTS = [0x0f7d, 0x0f78, 0x0f8a, 0x0f8e, 0x0f8f] as const;

/** Puts so many of a list of things in a body, one at a time and each at random (PackItem called so many times). */
export function packEach(corpse: Thing | undefined, from: readonly number[], times: number): void {
  if (!corpse) return;
  for (let i = 0; i < times; i++) corpse.add(from[Math.floor(Math.random() * from.length)]!, 1);
}
