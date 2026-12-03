import { client, type Being, type Creature, type Thing } from '@uojs/server/scripting';
import type { Potions } from '../../items/potions.ts';

/**
 * How a faction's hired guard fights (people-guards.ts), each time it thinks.
 *
 * Whom it goes for is the factions system's (index.ts `guardThink`); this is
 * what it does once it is at it, by its sort, which allows it some of five
 * ways: `bless` (healing, curing and raising its own stats), `curse`
 * (poisoning and lowering a foe's), `melee` (its weapon), `magic` (spells of
 * harm) and `smart` (the shorter spell combination). Henchmen fight by the
 * weapon; mercenaries by the weapon, smartly; berserkers and death knights by
 * the weapon, blessing and cursing; sorceresses by magic, blessing and
 * cursing; elder wizards and shadow mages by magic, smartly, blessing and
 * cursing; and dragoons, knights and paladins in all five ways.
 *
 * Each guard is made with bandages and potions in its pack (henchmen a few of
 * the plain potions, the rest the greater ones). As it thinks:
 *
 * - Hurt or poisoned, with more than 20 Healing and no bandage at work, it
 *   bandages itself.
 * - A summoned creature at it within twelve tiles (for a guard of 95
 *   intelligence or more) is run from, and, when nothing more pressing is
 *   cast, held fast (four times in ten, with more than 50 mana) or dispelled.
 * - With no spell under way and its last one recovered from:
 *   - poisoned (by more than a lesser poison, with no bandage at work, or one
 *     less than a second and a half from done, or missing more hits than a
 *     roll of 250): Cure, or for one that does not bless, a cure potion;
 *   - else hurt by more than a roll of 200: Recall home, for a mage below a
 *     tenth of its health more than fifteen tiles from home with 11 mana;
 *     else, for one that blesses, Greater Heal (11 mana, 30 hits missing) or
 *     Heal (10 missing, with too little mana or its next blow more than two
 *     seconds off); for any other, a heal potion if it may drink one yet;
 *   - with a foe: on with a spell combination it is in; or, for a mage, one
 *     time in five a new one (four times in five, with 30 mana beyond what it
 *     costs: the shorter for a smart one, the longer otherwise; or else a spell
 *     of harm by its circle, with 70 mana), otherwise a spell of harm;
 *     one time in fifty, with 40 mana, a blessing on itself (Bless for two
 *     stats unraised, or Strength, Agility, Cunning; one that does not bless
 *     drinks a strength or an agility potion), and one time in fifty, for one
 *     that curses, Poison (four times in ten, on a foe not poisoned) or a curse
 *     on its foe (Curse for two stats not lowered, or Weaken, Clumsy, Feeblemind);
 *   - before a Greater Heal, Cure, Strength or Agility, a chance of its
 *     missing hits and ten in a hundred to drink the potion instead (after a
 *     heal potion, a Heal where Greater Heal would be too much); and, casting
 *     nothing, a fighter below a third of its stamina drinks a refresh potion.
 * - Drinking, it puts its weapon in its pack and takes it up again after.
 *
 * Its spells are let go at whom they are for as soon as they are cast, as any
 * creature's are: those of harm at the summoned creature it would be rid of,
 * or else its foe; the rest on itself. (The reference servers hold a guard's
 * spell up to ten seconds before letting it go, and name holds for a
 * combination's Explosions that they never use: neither is taken.)
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */
export type GuardWay = 'bless' | 'curse' | 'melee' | 'magic' | 'smart';

/** The ways each guard fights, by its kind. */
export const GUARD_WAYS: Readonly<Record<string, readonly GuardWay[]>> = {
  'faction henchman': ['melee'],
  'faction mercenary': ['melee', 'smart'],
  'faction berserker': ['melee', 'curse', 'bless'],
  'faction death knight': ['melee', 'curse', 'bless'],
  'faction sorceress': ['magic', 'bless', 'curse'],
  'faction wizard': ['magic', 'smart', 'bless', 'curse'],
  'faction necromancer': ['magic', 'smart', 'bless', 'curse'],
  'faction dragoon': ['magic', 'melee', 'smart', 'bless', 'curse'],
  'faction knight': ['magic', 'melee', 'smart', 'curse', 'bless'],
  'faction paladin': ['magic', 'melee', 'smart', 'curse', 'bless'],
};

/** What each guard carries: so many bandages, and so many potions of the plain or the greater sorts. */
export const GUARD_PACKS: Readonly<
  Record<
    string,
    { bandages: readonly [number, number]; potions: readonly [number, number]; strong: boolean }
  >
> = {
  'faction henchman': { bandages: [10, 20], potions: [1, 4], strong: false },
  'faction mercenary': { bandages: [20, 30], potions: [3, 8], strong: true },
};
const USUAL_PACK = { bandages: [30, 40], potions: [6, 12], strong: true } as const;

/** A kind's entry in one of the tables above: the server keys a kind without its spaces ("factionpaladin"). */
const byKind = <T>(table: Readonly<Record<string, T>>, kind: string): T | undefined =>
  Object.entries(table).find(([key]) => key.replaceAll(' ', '') === kind.replaceAll(' ', ''))?.[1];
/** The ways a guard of a kind fights: by the weapon alone, for one not in the table. */
export const waysOf = (kind: string): readonly GuardWay[] => byKind(GUARD_WAYS, kind) ?? ['melee'];

/** The potions a guard may be made with, each as likely as it is listed. */
const STRONG_POTIONS = [
  ...Array<string>(3).fill('greater heal potion'),
  ...Array<string>(3).fill('greater cure potion'),
  ...Array<string>(2).fill('greater strength potion'),
  ...Array<string>(2).fill('greater agility potion'),
  ...Array<string>(2).fill('total refresh potion'),
  'greater explosion potion',
];
const WEAK_POTIONS = [
  ...Array<string>(3).fill('heal potion'),
  ...Array<string>(3).fill('cure potion'),
  ...Array<string>(2).fill('strength potion'),
  ...Array<string>(2).fill('agility potion'),
  ...Array<string>(2).fill('refresh potion'),
  'explosion potion',
];

const MANA_RESERVE = 30;
/** How far it looks for a summoned creature at it, and how far its spells of harm reach. */
const REACH = 12;

/** A spell combination: the mana it asks beyond the reserve, and its spells, each with its chance in a hundred. */
interface Combo {
  readonly mana: number;
  readonly entries: readonly (readonly [spell: string, chance: number])[];
}
export const COMBOS: Readonly<Record<'simple' | 'strong', Combo>> = {
  simple: {
    mana: 50,
    entries: [
      ['Paralyze', 20],
      ['Explosion', 100],
      ['Poison', 30],
      ['Energy Bolt', 100],
    ],
  },
  strong: {
    mana: 90,
    entries: [
      ['Paralyze', 20],
      ['Explosion', 50],
      ['Poison', 30],
      ['Explosion', 100],
      ['Energy Bolt', 100],
      ['Poison', 30],
      ['Energy Bolt', 100],
    ],
  },
};

/** The spells cast on someone else: the rest are cast on the guard itself. */
const HARMFUL = new Set([
  'Paralyze',
  'Dispel',
  'Explosion',
  'Poison',
  'Energy Bolt',
  'Magic Arrow',
  'Harm',
  'Fireball',
  'Lightning',
  'Mind Blast',
  'Flame Strike',
  'Curse',
  'Weaken',
  'Clumsy',
  'Feeblemind',
]);

/** What the server's bandaging offers a creature that binds its own wounds (game/skills/bandaging.ts). */
interface Bandaging {
  /** Begins work with a bandage on a patient, as the client's "bandage self" does: false if it could not. */
  begin(healer: Being, bandage: Thing, patient: Being): boolean;
  /** When, by the game's clock, the work in a healer's hands is done; nothing if there is none. */
  endsAt(healer: Being): number | undefined;
}

/** What a guard does with its hands: cast, drink, bandage. The game's own, or a test's watching. */
export interface GuardHands {
  cast(self: Creature, spell: string, at: Being | Thing): boolean;
  drink(self: Creature, potion: Thing): void;
  bandage(self: Creature, bandage: Thing): boolean;
}
export const GAME_HANDS: GuardHands = {
  cast: (self, spell, at) => self.cast(spell, { at, free: true }),
  drink: (self, potion) => self.engine.service<Potions>('potions')?.drink(self, potion),
  bandage: (self, bandage) =>
    self.engine.service<Bandaging>('bandaging')?.begin(self, bandage, self) === true,
};

const roll = (n: number): number => Math.floor(Math.random() * n);
const between = ([least, most]: readonly [number, number]): number =>
  least + roll(most - least + 1);

/** Fills a newly made guard's pack: its bandages and potions. */
export function packGuard(self: Creature): void {
  const pack = self.pack ?? self.dress(0x0e75, client.layers.backpack);
  if (!pack) return;
  const sort = byKind(GUARD_PACKS, self.kind) ?? USUAL_PACK;
  self.give('bandage', between(sort.bandages));
  const list = sort.strong ? STRONG_POTIONS : WEAK_POTIONS;
  for (let i = between(sort.potions); i > 0; i--) self.give(list[roll(list.length)]!, 1);
}

/** Everything in a container, and in what it holds. */
function deep(container: Thing | undefined): Thing[] {
  if (!container) return [];
  return container.contents().flatMap((one) => [one, ...(one.isContainer ? deep(one) : [])]);
}

type PotionSort = 'heal' | 'cure' | 'str' | 'dex' | 'refresh';
function potionIn(self: Creature, sort: PotionSort): Thing | undefined {
  const potions = self.engine.service<Potions>('potions');
  if (!potions) return undefined;
  return deep(self.pack).find((thing) => {
    const potion = potions.potionOf(thing);
    if (!potion) return false;
    if (sort === 'heal') return potion.heal !== undefined;
    if (sort === 'cure') return potion.cure !== undefined;
    if (sort === 'refresh') return potion.refresh !== undefined;
    return potion.stat?.stat === sort;
  });
}

/** The weapon in its hands, and the hand it is in. */
function weaponHeld(self: Creature): { thing: Thing; layer: number } | undefined {
  return self
    .worn()
    .find(
      ({ thing, layer }) =>
        (layer === client.layers.oneHanded || layer === client.layers.twoHanded) &&
        thing.arms?.weapon !== undefined,
    );
}

/** Takes up again the weapon it put away to drink, if it is still in its pack. */
function equipWeapon(self: Creature): void {
  const kept = self.data['stowedWeapon'] as { serial: number; layer: number } | undefined;
  if (!kept) return;
  const thing = deep(self.pack).find((one) => one.serial === kept.serial);
  if (thing && !self.worn().some(({ layer }) => layer === kept.layer))
    self.putOn(thing, kept.layer);
  delete self.data['stowedWeapon'];
}

/** When it may next drink a heal potion, by the game's clock (healing potions wait on one another). */
const mayDrinkHeal = (self: Creature): boolean =>
  self.engine.now() >= Number(self.data['healPotionAt'] ?? 0);

/** Drinks a potion of a sort from its pack, its weapon put away meanwhile: false if it has none. */
function usePotion(self: Creature, sort: PotionSort, hands: GuardHands): boolean {
  const potion = potionIn(self, sort);
  if (!potion) return false;
  const held = weaponHeld(self);
  if (held && self.pack) {
    self.data['stowedWeapon'] = { serial: held.thing.serial, layer: held.layer };
    self.stow(held.thing);
  }
  const before = potion.exists ? potion.amount : 0;
  hands.drink(self, potion);
  const drunk = !potion.exists || potion.amount < before;
  if (sort === 'heal' && drunk) {
    const heal = self.engine.service<Potions>('potions')?.potionOf(potion)?.heal;
    const wait = heal ? (self.engine.era.atLeast('aos') ? heal.wait.aos : heal.wait.old) : 10;
    self.data['healPotionAt'] = self.engine.now() + wait;
  }
  if (held) equipWeapon(self);
  return true;
}

/** Seconds until the bandage at work is done: Infinity if there is none. */
function untilBandaged(self: Creature): number {
  const ends = self.engine.service<Bandaging>('bandaging')?.endsAt(self);
  if (ends === undefined) return Infinity;
  const left = ends - self.engine.now();
  if (left < -1) return Infinity;
  return Math.max(0, left);
}

const statOffset = (who: Being, stat: 'str' | 'dex' | 'int'): number =>
  who.statMod(stat, 'buff') + who.statMod(stat, 'curse');

/** Whether a creature is one called up by magic that this guard may send back. */
function dispellable(self: Creature, who: Being): boolean {
  return (
    !who.isPlayer &&
    who.summoned &&
    !who.dead &&
    who.data['animated'] !== true &&
    self.engine.forbidden('harm', self, who) === undefined
  );
}

const targetOf = (who: Being): Being | undefined => (who as Partial<Creature>).target;

/**
 * A summoned creature that is at it within twelve tiles, the nearest (one within two at once):
 * its foe, or one of those it has fought with. None for a guard of less than 95 intelligence, one
 * that is itself summoned, or one that sends back the summoned by nature.
 */
export function dispelTarget(self: Creature): Being | undefined {
  if (self.int < 95 || self.summoned || self.natural?.dispels) return undefined;
  const foe = self.target;
  let best: Being | undefined;
  let bestApart = 0;
  if (
    foe &&
    !foe.dead &&
    self.map === foe.map &&
    self.distanceTo(foe) <= REACH &&
    dispellable(self, foe)
  ) {
    best = foe;
    bestApart = self.distanceTo(foe);
    if (bestApart <= 2) return best;
  }
  const { aggressed, aggressors } = self.quarrels;
  for (const who of self.nearby(REACH)) {
    if (!aggressed.has(who.serial) && !aggressors.has(who.serial)) continue;
    if ((foe && who.is(foe)) || !targetOf(who)?.is(self) || !dispellable(self, who)) continue;
    const apart = self.distanceTo(who);
    if (!best || apart < bestApart) {
      best = who;
      bestApart = apart;
      if (apart <= 2) return best;
    }
  }
  return best;
}

/** One of the spells of harm, by its Magery's circle. */
export function offenceSpell(self: Creature): string {
  const circles = Math.max(1, Math.trunc((self.skill('Magery') + 20) / (100 / 7)));
  const SPELLS = [
    'Magic Arrow',
    'Magic Arrow',
    'Harm',
    'Harm',
    'Fireball',
    'Fireball',
    'Lightning',
    'Lightning',
    'Mind Blast',
    'Paralyze',
    'Energy Bolt',
    'Explosion',
  ];
  return SPELLS[roll(circles * 2)] ?? 'Flame Strike';
}

interface ComboState {
  combo: 'simple' | 'strong';
  index: number;
}

/** The next spell of a combination it is in, past those it passes over: nothing, and the combination over, at its end. */
export function comboNext(self: Creature, foe: Being): string | undefined {
  const state = self.data['guardCombo'] as ComboState | undefined;
  if (!state) return undefined;
  const { entries } = COMBOS[state.combo];
  let index = state.index;
  while (++index < entries.length) {
    const [spell, chance] = entries[index]!;
    if (spell === 'Poison' && foe.poisoned) continue;
    if (chance > roll(100)) {
      self.data['guardCombo'] = { ...state, index };
      return spell;
    }
  }
  delete self.data['guardCombo'];
  return undefined;
}

const directionOf = (dx: number, dy: number): number => {
  const sx = Math.sign(dx);
  const sy = Math.sign(dy);
  return ([
    [7, 0, 1],
    [6, -1, 2],
    [5, 4, 3],
  ][sy + 1]![sx + 1] ?? 0) as number;
};

/** It thinks: as the header says. */
export function guardFights(
  self: Creature,
  ways: readonly GuardWay[],
  hands: GuardHands = GAME_HANDS,
): void {
  if (self.dead || self.gone) return;
  const may = (way: GuardWay): boolean => ways.includes(way);
  const engine = self.engine;
  const now = engine.now();
  const foe =
    self.target && !self.target.dead && self.target.map === self.map ? self.target : undefined;
  const dispel = dispelTarget(self);
  const missing = self.hitsMax - self.hits;
  const hurt = missing > 0;

  // It keeps away from the summoned creature it would send back.
  if (dispel && !self.casting && !self.paralyzed && !self.frozen) {
    const direction = directionOf(self.x - dispel.x, self.y - dispel.y);
    if (direction >= 0) self.step(direction, true);
  }

  // A bandage, whenever it is hurt or poisoned and none is at work.
  if (
    (hurt || self.poisoned) &&
    self.baseSkill('Healing') > 20 &&
    untilBandaged(self) === Infinity
  ) {
    const bandage = deep(self.pack).find((thing) => thing.graphic === client.bandage);
    if (bandage) hands.bandage(self, bandage);
  }

  if (self.casting || self.aiming || now < self.spellReadyAt) return;

  let spell: string | undefined;
  if (self.poisoned) {
    const left = untilBandaged(self);
    if ((self.poisonLevel ?? 0) > 0 || left === Infinity || left < 1.5 || missing > roll(250)) {
      if (may('bless')) spell = 'Cure';
      else usePotion(self, 'cure', hands);
    }
  } else if (hurt && missing > roll(200)) {
    const home = self.home;
    const apart =
      home.map !== undefined && home.map !== self.map
        ? Infinity
        : Math.max(Math.abs(home.x - self.x), Math.abs(home.y - self.y));
    const nextBlow = Number(self.data['swungAt'] ?? -Infinity) + (self.natural?.swingSeconds ?? 0);
    if (
      may('magic') &&
      Math.trunc((self.hits * 100) / Math.max(self.hitsMax, 1)) < 10 &&
      apart > 15 &&
      self.mana >= 11
    )
      spell = 'Recall';
    else if (may('bless')) {
      if (self.mana >= 11 && self.hits + 30 < self.hitsMax) spell = 'Greater Heal';
      else if (self.hits + 10 < self.hitsMax && (self.mana < 11 || nextBlow - now > 2))
        spell = 'Heal';
    } else if (mayDrinkHeal(self)) usePotion(self, 'heal', hands);
  } else if (dispel && (may('magic') || may('bless') || may('curse'))) {
    spell =
      !dispel.paralyzed && self.mana > MANA_RESERVE + 20 && 40 > roll(100) ? 'Paralyze' : 'Dispel';
  }

  if (foe) {
    if (self.data['guardCombo'] !== undefined) {
      if (spell === undefined) spell = comboNext(self, foe);
      else delete self.data['guardCombo'];
    } else if (20 > roll(100) && may('magic')) {
      if (80 > roll(100)) {
        const combo = may('smart') ? 'simple' : 'strong';
        if (self.mana >= MANA_RESERVE + COMBOS[combo].mana) {
          self.data['guardCombo'] = { combo, index: -1 } satisfies ComboState;
          spell = comboNext(self, foe);
        } else if (self.mana >= MANA_RESERVE + 40) spell = offenceSpell(self);
      } else if (self.mana >= MANA_RESERVE + 40) spell = offenceSpell(self);
    }

    if (spell === undefined && 2 > roll(100) && self.mana >= MANA_RESERVE + 10) {
      const raise: string[] = [];
      if (statOffset(self, 'str') <= 0) raise.push('Strength');
      if (statOffset(self, 'dex') <= 0 && may('melee')) raise.push('Agility');
      if (statOffset(self, 'int') <= 0 && may('magic')) raise.push('Cunning');
      if (may('bless')) {
        if (raise.length > 1) spell = 'Bless';
        else if (raise.length === 1) spell = raise[0];
      } else if (raise[0] === 'Strength') usePotion(self, 'str', hands);
      else if (raise[0] === 'Agility') usePotion(self, 'dex', hands);
    }

    if (spell === undefined && 2 > roll(100) && self.mana >= MANA_RESERVE + 10 && may('curse')) {
      if (!foe.poisoned && 40 > roll(100)) spell = 'Poison';
      else {
        const lower: string[] = [];
        if (statOffset(foe, 'str') >= 0) lower.push('Weaken');
        if (statOffset(foe, 'dex') >= 0 && may('melee')) lower.push('Clumsy');
        if (statOffset(foe, 'int') >= 0 && may('magic')) lower.push('Feeblemind');
        if (lower.length > 1) spell = 'Curse';
        else if (lower.length === 1) spell = lower[0];
      }
    }
  }

  // A potion in place of a spell, now and then.
  if (spell !== undefined && missing + 10 > roll(100)) {
    const sort: PotionSort | undefined =
      spell === 'Greater Heal'
        ? 'heal'
        : spell === 'Cure'
          ? 'cure'
          : spell === 'Strength'
            ? 'str'
            : spell === 'Agility'
              ? 'dex'
              : undefined;
    if (sort && !(sort === 'heal' && !mayDrinkHeal(self)) && usePotion(self, sort, hands)) {
      if (spell === 'Greater Heal') {
        if (self.hits + 30 > self.hitsMax && self.hits + 10 < self.hitsMax) spell = 'Heal';
      } else spell = undefined;
    }
  } else if (spell === undefined && self.stam < self.stamMax / 3 && may('melee'))
    usePotion(self, 'refresh', hands);

  if (spell !== undefined) cast(self, spell, foe, dispel, hands);
  equipWeapon(self);
}

function cast(
  self: Creature,
  spell: string,
  foe: Being | undefined,
  dispel: Being | undefined,
  hands: GuardHands,
): boolean {
  if (spell === 'Recall') {
    const home = self.home;
    let rune = deep(self.pack).find((thing) => thing.kind === 'recall rune');
    rune ??= self.give('recall rune');
    if (!rune) return false;
    self.engine.markRune(
      rune,
      { map: home.map ?? self.map, x: home.x, y: home.y, z: home.z ?? self.z },
      "Guard's Home",
    );
    return hands.cast(self, spell, rune);
  }
  if (!HARMFUL.has(spell)) return hands.cast(self, spell, self);
  const at = dispel ?? foe;
  if (!at || at.map !== self.map || self.distanceTo(at) > REACH || !self.canSee(at)) return false;
  return hands.cast(self, spell, at);
}
