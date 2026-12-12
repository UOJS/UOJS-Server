import { system, type Being, type Loot, type Thing } from '@uojs/server/scripting';
import { lastingOf, relast } from '../combat/_condition.ts';
import { propertyOf } from './_properties.ts';
import { SLAYER_GROUPS } from './_slayers.ts';
import { JEWELS, SA_JEWELS, TOOL_WEAPONS, lootArms, lootInstruments } from './_loot-arms.ts';
import { leechCap } from './_sa-properties.ts';

/**
 * Magic arms and jewels as loot, from Age of Shadows on, made as creatures'
 * loot packs and runic tools make them.
 *
 * A creature's loot packs name how likely a magic thing is, how many
 * properties it may have and how strong (game/loot.ts, by pack). The sort of
 * thing is chosen by the pack's weights: a weapon, a bow, a piece of armour,
 * a shield or a jewel. It has one property, and by chance more up to the most
 * the pack allows (the killer's luck may add one), each chosen from those its
 * sort can have and none twice. Each is between the least and most it can be
 * (Hit Chance Increase 1 to 15, a hit spell 2 to 50 in steps of 2...), placed
 * in that range by an intensity drawn from the pack's own range, weak far
 * oftener than strong; luck sometimes lifts it a tenth.
 *
 * A weapon may be a slayer (of one of six groups: a super slayer one time in
 * ten, otherwise one of the group's lesser), or deal some of its harm as
 * fire, cold, poison or energy (and take that colour): as much as its
 * physical harm allows, beside what its metal already deals so. From
 * Mondain's Legacy on a bow may be Balanced or have Velocity (2 to 50 in
 * steps of 2). A jewel may have Enhance Potions (5 to 25 in steps of 5).
 * Armour and shields may have Lower Requirements (10 to 100 in steps of 10)
 * but for leather and studded, which has no Durability either; Mage Armor
 * comes only on what hinders meditation (not leather), and Night Sight not
 * on the elves' own armour, whose wearers see in the dark already.
 *
 * What it is made of is one of the loot lists for the era (_loot-arms.ts),
 * any kind on them alike: the arms of the days before Age of
 * Shadows and those it added, never a later expansion's. Armour may be a hat
 * as well, which has armour's properties but for Lower
 * Requirements, Self Repair and Durability, which a hat here has no part in.
 * Samurai Empire's arms and hats (the no-dachi, the yumi, the do and the
 * kabuto, the kasa and the rest) are loot only where the creature dies on
 * Tokuno, from that expansion on, where they are as likely as any other;
 * anywhere else, and before it, they are not.
 * Without a pack's weights (a treasure chest's arms), any kind on all the
 * lists alike, jewels among them. The killer's
 * luck counts up to 1200 in Age of Shadows, and without a cap from Samurai
 * Empire on. A spellbook a scribe makes may be given
 * properties of its own (game/crafting/crafting.ts): Intelligence, mana, spell speed,
 * spell damage, Lower Reagent and Mana Cost, mana regeneration, up to four
 * of a mage's skills, a slayer.
 *
 * From Stygian Abyss on a weapon's Hit Life Leech and Hit Mana Leech are
 * held at what its speed allows (its swing in seconds times 2500 over a
 * hundred and its Swing Speed Increase, half that for a bow or a thrown
 * weapon: _sa-properties.ts), as the expansion's imbuing had it; its other
 * properties came only by imbuing and on artifacts, and loot has none of
 * them (the loot that has them came with a later rework). On Ter Mur the
 * gargoyles' arms are among the loot (_loot-arms.ts).
 *
 * From High Seas the random item generator (loot-revamp.ts) gives what is
 * made here its properties in place of all the above, by a budget (a
 * creature's by its fame, a chest's by its own ranges, anything else's by
 * the strength asked); what a craftsman makes with a runic tool, and a
 * scribe's spellbook, are as before.
 */

type Kind = 'weapon' | 'ranged' | 'armour' | 'shield' | 'jewel' | 'hat' | 'spellbook';
/** The sorts a pack weighs, hats drawn among the armour. */
type LootKind = 'weapon' | 'ranged' | 'armour' | 'shield' | 'jewel';
type Magic = NonNullable<Loot['magic']>;
/** What the random item generator offers, as far as loot asks it (loot-revamp.ts). */
interface LootRevampMaking {
  sortOf(thing: Thing): string | undefined;
  budgetFor(into: Thing, magic: Magic, chest: boolean): number;
  generate(thing: Thing, options: { budget: number; luck?: number; felucca?: boolean }): void;
  feluccaLuck(who: Being | undefined): number;
  onFelucca(into: Thing): boolean;
}
/** The skills a jewel may raise before Samurai Empire; from it on, Bushido and Ninjitsu too. */
const BONUS_SKILLS = [
  'Swordsmanship',
  'Fencing',
  'Mace Fighting',
  'Archery',
  'Wrestling',
  'Parrying',
  'Tactics',
  'Anatomy',
  'Healing',
  'Magery',
  'Meditation',
  'Evaluating Intelligence',
  'Resisting Spells',
  'Animal Taming',
  'Animal Lore',
  'Veterinary',
  'Musicianship',
  'Provocation',
  'Discordance',
  'Peacemaking',
  'Chivalry',
  'Focus',
  'Necromancy',
  'Stealing',
  'Stealth',
  'Spirit Speak',
];
const SE_BONUS_SKILLS = ['Bushido', 'Ninjitsu'];
/** The skills a spellbook may raise. */
const SPELLBOOK_SKILLS = ['Magery', 'Meditation', 'Evaluating Intelligence', 'Resisting Spells'];
/** Leather (and what is made of it) never gets Durability Bonus, nor Mage Armor, which it needs not. */
const LEATHERY = ['Cloth', 'Leather', 'Studded', 'Spined', 'Horned', 'Barbed'];
/** What allows meditation in full, and so is never Mage Armor: leather (and cloth), not studded. */
const MEDITATES = ['Cloth', 'Leather'];
const RESISTS = ['physical', 'fire', 'cold', 'poison', 'energy'] as const;
/** The most luck counts for in loot before Samurai Empire. */
const LUCK_CAP = 1200;

/** How many properties past the first, by chance, for a pack's most. */
const BONUS_ODDS: Readonly<Record<number, readonly number[]>> = {
  1: [3, 1],
  2: [6, 3, 1],
  3: [10, 6, 3, 1],
  4: [16, 12, 6, 5, 1],
  5: [30, 25, 20, 15, 9, 1],
};

const random = (n: number): number => Math.floor(Math.random() * n);
const between = (least: number, most: number): number => least + random(most - least + 1);

/** What is being made: its properties, the resistances it adds, and the skills it raises. */
interface Making {
  properties: Record<string, number>;
  resists: Record<string, number>;
  skills: Record<string, number>;
  /** A weapon's slayer, and the share of its harm of another kind. */
  slayer?: string;
  kinds?: Record<string, number>;
  /** The shares of its harm it already deals as other kinds than physical (a coloured metal's), before any is given. */
  ownKinds: Record<string, number>;
  /** Placed in its range by intensity between these, in per cent. */
  least: number;
  most: number;
  luckChance: number;
  /** Made by a craftsman with a runic tool: each property's strength is anywhere in the range, not weak oftener than strong. */
  crafted: boolean;
}

export default system(
  'magic-items',
  ({ engine, shard, provide, use, onDeath, onHarm }) => {
    /**
     * Honor's Perfection as luck on what the honoured target leaves, from
     * Samurai Empire on (the killer's Perfection adds to their luck when the
     * body is that of the one they honoured).
     * The honour ends as its target dies, so what it adds is taken as the
     * blows fall and at the death, by killer, and spent on the body's loot.
     */
    type Honor = { luckBonus(killer: Being, victim: Being): number };
    const honourLuck = new Map<number, { victim: number; bonus: number }>();
    const noteHonour = (killer: Being | undefined, victim: Being): void => {
      if (!killer || !engine.era.atLeast('se')) return;
      const bonus = use<Honor>('honor')?.luckBonus(killer, victim) ?? 0;
      if (bonus > 0) honourLuck.set(killer.serial, { victim: victim.serial, bonus });
      else if (honourLuck.get(killer.serial)?.victim !== victim.serial)
        honourLuck.delete(killer.serial);
    };
    onHarm((attacker, target) => noteHonour(attacker, target));
    onDeath((victim, killer) => noteHonour(killer, victim));
    /** The luck honour adds to a killer's next body's loot: only once its target is dead. */
    const honourBonus = (killer: Being): number => {
      const noted = honourLuck.get(killer.serial);
      if (!noted) return 0;
      const victim = shard.being(noted.victim);
      if (victim && !victim.dead) return 0;
      return noted.bonus;
    };

    /** The random item generator, from High Seas on (loot-revamp.ts). */
    const revamped = (): LootRevampMaking | undefined =>
      engine.era.atLeast('hs') ? use<LootRevampMaking>('loot-revamp') : undefined;

    /** A value from low to high, by an intensity weak far oftener than strong, which luck may lift. */
    function scale(making: Making, low: number, high: number): number {
      let percent: number;
      if (making.crafted) percent = between(making.least, making.most);
      else {
        let v = 100 - Math.floor(Math.sqrt(between(0, 10000)));
        if (making.luckChance > random(10000)) v += 10;
        percent = Math.min(
          making.most,
          making.least + Math.trunc(((making.most - making.least) * v) / 100),
        );
      }
      let scaledBy = Math.abs(high - low) + 1;
      scaledBy = Math.trunc(10000 / scaledBy);
      percent *= 10000 + scaledBy;
      return low + Math.trunc(((high - low) * percent) / 1000001);
    }
    const set = (making: Making, key: string, low: number, high: number, step = 1): void =>
      void (making.properties[key] = scale(making, low / step, high / step) * step);
    const add = (making: Making, key: string, amount: number): void => {
      making.properties[key] = (making.properties[key] ?? 0) + amount;
      if (making.properties[key] === 0) delete making.properties[key];
    };
    const resist = (making: Making, kind: string): void =>
      void (making.resists[kind] = (making.resists[kind] ?? 0) + scale(making, 1, 15));
    const channel = (making: Making): void => {
      making.properties['spellChanneling'] = 1;
      add(making, 'castSpeed', -1);
    };
    function skill(making: Making, from?: readonly string[]): void {
      const known = engine.skillNames();
      const open = (
        from ?? [...BONUS_SKILLS, ...(engine.era.atLeast('se') ? SE_BONUS_SKILLS : [])]
      ).filter((name) => known.includes(name) && making.skills[name] === undefined);
      const chosen = open[random(open.length)];
      if (chosen) making.skills[chosen] = scale(making, 1, 15);
    }
    const choose = <T>(list: readonly T[]): T | undefined => list[random(list.length)];

    /** What each sort of thing can have, each a way to give it one property. */
    function pool(kind: Kind, thing: Thing): ((making: Making) => void)[] {
      const material = engine.armourMaterial(thing.graphic) ?? '';
      const leathery = LEATHERY.includes(material);
      // What allows meditation in full (leather) is never Mage Armor; the elves' own armour has no Night Sight.
      const meditates = MEDITATES.includes(material);
      const elven = thing.data['elfOnly'] === true || thing.wearers.race === 'elf';
      switch (kind) {
        case 'weapon':
        case 'ranged':
          return [
            (m) =>
              set(
                m,
                choose([
                  'hitPhysicalArea',
                  'hitFireArea',
                  'hitColdArea',
                  'hitPoisonArea',
                  'hitEnergyArea',
                ])!,
                2,
                50,
                2,
              ),
            (m) =>
              set(
                m,
                choose(['hitMagicArrow', 'hitHarm', 'hitFireball', 'hitLightning'])!,
                2,
                50,
                2,
              ),
            // A bow cannot fight with the best skill or with Magery.
            ...(kind === 'weapon'
              ? [
                  (m: Making) =>
                    random(2) === 0
                      ? void (m.properties['useBestSkill'] = 1)
                      : void (m.properties['mageWeapon'] = 30 - scale(m, 1, 10)),
                ]
              : []),
            (m) => set(m, 'damageIncrease', 0, 50),
            (m) => set(m, 'defendChance', 1, 15),
            (m) => add(m, 'castSpeed', 1),
            (m) => set(m, 'hitChance', 1, 15),
            (m) => set(m, 'luck', 1, 100),
            (m) => set(m, 'swingSpeed', 5, 30, 5),
            channel,
            (m) => set(m, 'hitDispel', 2, 50, 2),
            (m) => set(m, 'hitLeechHits', 2, 50, 2),
            (m) => set(m, 'hitLowerAttack', 2, 50, 2),
            (m) => set(m, 'hitLowerDefend', 2, 50, 2),
            (m) => set(m, 'hitLeechMana', 2, 50, 2),
            (m) => set(m, 'hitLeechStam', 2, 50, 2),
            (m) => set(m, 'lowerRequirements', 10, 100, 10),
            ...RESISTS.map((kind) => (m: Making) => resist(m, kind)),
            (m) => set(m, 'durabilityBonus', 10, 100, 10),
            (m) => void (m.slayer = randomSlayer()),
            (m) => {
              // Of one kind, ten to a hundred per cent by tens, but no more than is still physical beside what its metal deals: in place of that kind's own share.
              const kind = choose(['cold', 'energy', 'fire', 'poison'])!;
              const kinds = { ...m.ownKinds, ...m.kinds };
              const physical = 100 - Object.values(kinds).reduce((sum, n) => sum + n, 0);
              const most = physical + (kinds[kind] ?? 0);
              m.kinds = { ...m.kinds, [kind]: Math.min(most, scale(m, 1, 10) * 10) };
            },
            // From Mondain's Legacy a bow may be Balanced or have Velocity.
            ...(kind === 'ranged' && engine.era.atLeast('ml')
              ? [
                  (m: Making) => void (m.properties['balanced'] = 1),
                  (m: Making) => set(m, 'velocity', 2, 50, 2),
                ]
              : []),
          ];
        case 'shield':
          return [
            channel,
            (m) => set(m, 'defendChance', 1, 15),
            (m) => set(m, 'lowerRequirements', 10, 100, 10),
            // From Mondain's Legacy on a shield reflects blows where before it helped its bearer hit.
            engine.era.atLeast('ml')
              ? (m) => set(m, 'reflectPhysical', 1, 15)
              : (m) => set(m, 'hitChance', 1, 15),
            (m) => add(m, 'castSpeed', 1),
            (m) => set(m, 'selfRepair', 1, 5),
            (m) => set(m, 'durabilityBonus', 10, 100, 10),
          ];
        case 'armour':
          return [
            (m) => set(m, 'selfRepair', 1, 5),
            ...(leathery
              ? []
              : [
                  (m: Making) => set(m, 'lowerRequirements', 10, 100, 10),
                  (m: Making) => set(m, 'durabilityBonus', 10, 100, 10),
                ]),
            ...(meditates ? [] : [(m: Making) => void (m.properties['mageArmour'] = 1)]),
            (m) => set(m, 'regenHits', 1, 2),
            (m) => set(m, 'regenStam', 1, 3),
            (m) => set(m, 'regenMana', 1, 2),
            ...(elven ? [] : [(m: Making) => void (m.properties['nightSight'] = 1)]),
            (m) => set(m, 'hitsBonus', 1, 5),
            (m) => set(m, 'stamBonus', 1, 8),
            (m) => set(m, 'manaBonus', 1, 8),
            (m) => set(m, 'lowerManaCost', 1, 8),
            (m) => set(m, 'lowerReagentCost', 1, 20),
            (m) => set(m, 'luck', 1, 100),
            (m) => set(m, 'reflectPhysical', 1, 15),
            ...RESISTS.map((kind) => (m: Making) => resist(m, kind)),
          ];
        // A hat: armour's, but for what hats here have no part in (Lower Requirements, Self Repair, Durability: a hat has no strength to ask and wears out never).
        case 'hat':
          return [
            (m) => set(m, 'reflectPhysical', 1, 15),
            (m) => set(m, 'regenHits', 1, 2),
            (m) => set(m, 'regenStam', 1, 3),
            (m) => set(m, 'regenMana', 1, 2),
            (m) => void (m.properties['nightSight'] = 1),
            (m) => set(m, 'hitsBonus', 1, 5),
            (m) => set(m, 'stamBonus', 1, 8),
            (m) => set(m, 'manaBonus', 1, 8),
            (m) => set(m, 'lowerManaCost', 1, 8),
            (m) => set(m, 'lowerReagentCost', 1, 20),
            (m) => set(m, 'luck', 1, 100),
            ...RESISTS.map((kind) => (m: Making) => resist(m, kind)),
          ];
        case 'jewel':
          return [
            ...RESISTS.map((kind) => (m: Making) => resist(m, kind)),
            (m) => set(m, 'damageIncrease', 1, 25),
            (m) => set(m, 'defendChance', 1, 15),
            (m) => set(m, 'hitChance', 1, 15),
            (m) => set(m, 'strBonus', 1, 8),
            (m) => set(m, 'dexBonus', 1, 8),
            (m) => set(m, 'intBonus', 1, 8),
            (m) => set(m, 'enhancePotions', 5, 25, 5),
            (m) => add(m, 'castSpeed', 1),
            (m) => set(m, 'castRecovery', 1, 3),
            (m) => set(m, 'lowerManaCost', 1, 8),
            (m) => set(m, 'lowerReagentCost', 1, 20),
            (m) => set(m, 'luck', 1, 100),
            (m) => set(m, 'spellDamage', 1, 12),
            (m) => void (m.properties['nightSight'] = 1),
            ...Array.from({ length: 5 }, () => skill),
          ];
        // A spellbook a scribe makes: Intelligence four times as
        // likely as anything else, and once only; up to four of its skills; a slayer.
        case 'spellbook':
          return [
            bookIntelligence,
            bookIntelligence,
            bookIntelligence,
            bookIntelligence,
            (m) => set(m, 'manaBonus', 1, 8),
            (m) => add(m, 'castSpeed', 1),
            (m) => set(m, 'castRecovery', 1, 3),
            (m) => set(m, 'spellDamage', 1, 12),
            ...Array.from({ length: 4 }, () => (m: Making) => skill(m, SPELLBOOK_SKILLS)),
            (m) => set(m, 'lowerReagentCost', 1, 20),
            (m) => set(m, 'lowerManaCost', 1, 8),
            (m) => set(m, 'regenMana', 1, 2),
            (m) => void (m.slayer = randomSlayer()),
          ];
      }
    }
    const bookIntelligence = (m: Making): void => set(m, 'intBonus', 1, 8);

    /** A slayer of one of the six groups: their super slayer one time in ten, or one of their lesser. */
    function randomSlayer(): string {
      const group = SLAYER_GROUPS[random(6)] ?? SLAYER_GROUPS[0]!;
      if (group.entries.length === 0 || random(100) < 10) return group.super.name;
      return group.entries[random(group.entries.length)]!.name;
    }

    /** A weapon's colour for the kind of harm it mostly deals; nothing if no kind is half of it. */
    function elementalHue(kinds: Record<string, number>): number | undefined {
      let most = 50;
      let hue: number | undefined;
      for (const [kind, base] of [
        ['poison', 1267],
        ['fire', 1255],
        ['energy', 1273],
        ['cold', 1261],
      ] as const) {
        const share = kinds[kind] ?? 0;
        if (share >= most) {
          hue = base + Math.trunc((share - 50) / 10);
          most = share;
        }
      }
      return hue;
    }

    /** One past the first, by the odds for the pack's most. */
    function bonusProperties(most: number): number {
      const odds = BONUS_ODDS[Math.max(1, Math.min(5, most))] ?? [1];
      let roll = random(odds.reduce((sum, n) => sum + n, 0));
      for (let i = odds.length - 1; i >= 0; i--) {
        if (roll < (odds[i] ?? 0)) return i;
        roll -= odds[i] ?? 0;
      }
      return 0;
    }

    /** The chance from luck, in hundredths of a per cent. */
    const luckChance = (luck: number): number =>
      luck > 0 ? Math.trunc(Math.pow(luck, 1 / 1.8) * 100) : 0;

    /**
     * Gives a thing that is already made its properties, as a pack of loot
     * would; or, `crafted`, as a runic tool does: exactly so many properties
     * (`magic.properties`), each anywhere in its range by the intensity.
     */
    function enchant(
      thing: Thing,
      kind: Kind,
      magic: Magic,
      luck = 0,
      crafted = false,
      exact = crafted,
    ): void {
      // From High Seas, what is not made by a craftsman has the random item generator's properties (loot-revamp.ts).
      const revamp = revamped();
      const sort = revamp?.sortOf(thing);
      if (revamp && sort && !crafted && kind !== 'spellbook') {
        revamp.generate(thing, { budget: revamp.budgetFor(thing, magic, exact), luck });
        return;
      }
      const [least, most] = [
        Math.min(magic.intensity[0], magic.intensity[1]),
        Math.max(magic.intensity[0], magic.intensity[1]),
      ];
      const making: Making = {
        properties: { ...((thing.data['properties'] as Record<string, number> | undefined) ?? {}) },
        resists: { ...((thing.data['resists'] as Record<string, number> | undefined) ?? {}) },
        skills: {},
        ownKinds: Object.fromEntries(
          Object.entries(
            (thing.data['damageKinds'] as Record<string, number> | undefined) ?? {},
          ).filter(([kind, share]) => kind !== 'physical' && typeof share === 'number'),
        ),
        least,
        most,
        luckChance: crafted ? 0 : luckChance(luck),
        crafted,
      };
      // Exactly so many, for what is made with a runic tool or put in a paragon's chest; by chance for loot.
      let bonus = exact ? magic.properties - 1 : bonusProperties(magic.properties);
      if (!exact && bonus < magic.properties && making.luckChance > random(10000)) bonus++;
      const count = Math.min(1 + bonus, magic.properties);
      const ways = pool(kind, thing);
      for (let i = 0; i < count && ways.length > 0; i++) {
        const way = ways.splice(random(ways.length), 1)[0];
        way?.(making);
        // A spellbook's Intelligence, four ways to it, is had once only.
        if (way === bookIntelligence)
          for (let j = ways.length - 1; j >= 0; j--) if (ways[j] === way) ways.splice(j, 1);
      }
      // From Stygian Abyss on, leech as the weapon's speed allows.
      const weapon = thing.arms?.weapon;
      if (weapon && engine.era.atLeast('sa')) {
        const seconds = weapon.aos?.ml?.seconds;
        if (seconds !== undefined) {
          const most = leechCap(seconds, making.properties['swingSpeed'] ?? 0, weapon.ranged);
          for (const key of ['hitLeechHits', 'hitLeechMana'])
            if ((making.properties[key] ?? 0) > most) making.properties[key] = most;
        }
      }
      const lasted = lastingOf(thing);
      if (Object.keys(making.properties).length > 0) thing.set('properties', making.properties);
      // What a craftsman makes is seen to by their craft, which knows a fine piece (game/crafting/crafting.ts).
      if (thing.data['crafted'] !== true) relast(thing, lasted);
      if (Object.keys(making.skills).length > 0) thing.set('skillBonuses', making.skills);
      if (Object.keys(making.resists).length > 0) thing.set('resists', making.resists);
      if (making.slayer) thing.set('slayer', making.slayer);
      if (making.kinds) {
        const kinds = {
          ...((thing.data['damageKinds'] as Record<string, number> | undefined) ?? {}),
        };
        // The kind chosen takes the place of the metal's own share of it.
        for (const [kind, share] of Object.entries(making.kinds)) kinds[kind] = share;
        thing.set('damageKinds', kinds);
        const hue = elementalHue(kinds);
        if (hue !== undefined) thing.setHue(hue);
      }
    }

    /**
     * Makes a magic thing in a container (a creature's body), of a sort chosen
     * by the pack's weights. `tokunoArms` false for what is not a creature's
     * loot (a treasure chest), which never has Samurai Empire's arms.
     */
    function make(
      into: Thing,
      magic: Magic,
      killer?: Being,
      exact = false,
      tokunoArms = true,
    ): Thing | undefined {
      // The lists for the era (_loot-arms.ts): Samurai Empire's where the body lies on Tokuno, from that expansion on, and
      // Mondain's Legacy's where it lies in one of that expansion's dungeons; nowhere else.
      const arms = lootArms(engine, into.map, tokunoArms, into.spot);
      const graphics: Record<LootKind, number[]> = {
        weapon: arms.weapon,
        ranged: arms.ranged,
        // A hat as likely as any piece of armour.
        armour: [...arms.armour, ...arms.hat],
        shield: arms.shield,
        jewel: arms.jewel,
      };
      // Without a pack's weights, any one thing of all of them alike, as for a chest.
      const weights: Partial<Record<LootKind, number>> =
        magic.kinds ??
        Object.fromEntries(
          (Object.keys(graphics) as LootKind[]).map((kind) => [kind, graphics[kind].length]),
        );
      const kinds = (Object.keys(graphics) as LootKind[]).filter(
        (kind) => graphics[kind].length > 0 && (weights[kind] ?? 0) > 0,
      );
      let roll = random(kinds.reduce((sum, kind) => sum + (weights[kind] ?? 0), 0));
      const drawn = kinds.find((one) => (roll -= weights[one] ?? 0) < 0);
      const graphic = drawn && choose(graphics[drawn]);
      if (!drawn || graphic === undefined) return undefined;
      const kind: Kind = drawn === 'armour' && arms.hat.includes(graphic) ? 'hat' : drawn;
      const before = new Set(into.contents().map((thing) => thing.serial));
      into.add(graphic, 1);
      const made = into.contents().find((thing) => !before.has(thing.serial));
      if (!made) return undefined;
      // A weapon that looks like a plain tool is made the weapon, not the tool.
      if (TOOL_WEAPONS.has(graphic)) made.set('asWeapon', true);
      const luck = killer ? propertyOf(killer, 'luck') + honourBonus(killer) : 0;
      // From High Seas the random item generator gives it its properties: a kill's by the creature, a chest's by its own budgets.
      const revamp = revamped();
      if (revamp?.sortOf(made)) {
        revamp.generate(made, {
          budget: revamp.budgetFor(into, magic, exact),
          luck: luck + revamp.feluccaLuck(killer),
          felucca: revamp.onFelucca(into),
        });
        return made;
      }
      enchant(
        made,
        kind,
        magic,
        engine.era.atLeast('se') ? luck : Math.min(LUCK_CAP, luck),
        false,
        exact,
      );
      return made;
    }

    /**
     * A loot pack's instrument that slays: one of the loot instruments (the bamboo flute among them from
     * Samurai Empire on), a slayer of any of the six groups as a weapon's is, whatever the creature was;
     * of plain quality.
     */
    function instrument(into: Thing): Thing | undefined {
      const kinds = lootInstruments(engine);
      const made = into.add(kinds[random(kinds.length)]!, 1, { apart: true });
      if (!made) return undefined;
      made.set('slayer', randomSlayer());
      return made;
    }

    /** The sort of arms a thing is, for what it may be given: nothing for what is not arms or a jewel. */
    function kindOf(thing: Thing): Kind | undefined {
      const arms = thing.arms;
      if (arms?.weapon) return arms.weapon.ranged ? 'ranged' : 'weapon';
      if (arms?.armour !== undefined) return thing.wornOn === 2 ? 'shield' : 'armour';
      return JEWELS.includes(thing.graphic) || SA_JEWELS.includes(thing.graphic)
        ? 'jewel'
        : undefined;
    }

    provide('magic-items', { make, instrument, enchant, kindOf });
  },
  {
    about:
      "Magic weapons, armour, shields and jewels in creatures' loot, from Age of Shadows on, with properties chosen and scaled by the loot's strength; luck helps.",
    since: 'aos',
  },
);
