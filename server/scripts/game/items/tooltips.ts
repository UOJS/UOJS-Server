import { client, system, type Being, type Thing, type TooltipLine } from '@uojs/server/scripting';
import { weaponKinds } from '../combat/combat.ts';
import { conditionOf, settledCondition } from '../combat/_condition.ts';
import { materialNamed } from '../crafting/_materials.ts';
import { SLAYERS } from './_slayers.ts';
import { PROPERTIES, SKILL_BONUSES, inEra, propertiesOf, skillBonusesOf } from './_properties.ts';

/**
 * Tooltips: what a thing or a creature says of itself when the pointer rests
 * on it, from Age of Shadows on (the era they came with). Each line is one of
 * the client's own texts, by number, with its blanks filled in, in the order
 * the game has always given them.
 *
 * An item says its name (its graphic's own, a stack's count, or the name it
 * has been given), who made it and whether it is exceptional, whatever its
 * kind's script adds (`tooltip` on an item script), the skills it raises and
 * its properties (Hit Chance Increase and the like, _properties.ts), and then
 * what it is as arms: for a weapon what its blows are made of, its damage,
 * speed, reach, the strength it needs, its hands and its skill (in Age of
 * Shadows not for one that fights with the best skill, which from Samurai
 * Empire on still says it); for armour, and for clothing that resists (a
 * hat), what it resists; and for either, its durability once it has seen a fight.
 * A creature says its name, and whether it is tame or summoned. From
 * Mondain's Legacy on a veteran reward says which year's it is, a player the
 * reward title they chose, and a collection's representative its tier.
 */

const Says = {
  named: 1042971, // ~1_NOTHING~
  stack: 1050039, // ~1_NUMBER~ ~2_ITEMNAME~
  remains: 1046414, // the remains of ~1_NAME~
  mobile: 1050045, // ~1_PREFIX~~2_NAME~~3_SUFFIX~
  craftedBy: 1050043, // crafted by ~1_NAME~
  exceptional: 1060636, // exceptional
  exceptionalClothing: 1018303, // Exceptional
  physicalDamage: 1060403, // physical damage ~1_val~%
  ofMaterial: 1053099, // ~1_oretype~ ~2_armortype~
  damage: 1061168, // weapon damage ~1_val~ - ~2_val~
  speed: 1061167, // weapon speed ~1_val~
  range: 1061169, // range ~1_val~
  strength: 1061170, // strength requirement ~1_val~
  twoHanded: 1061171, // two-handed weapon
  oneHanded: 1061824, // one-handed weapon
  durability: 1060639, // durability ~1_val~ / ~2_val~
  tame: 502006, // (tame)
  summoned: 1049646, // (summoned)
  skillBonus: 1060451, // ~1_skillname~ +~2_val~ (and the four after it, for a second to a fifth skill)
  skillName: 1044060, // the first skill's name; the rest follow in the client's order
} as const;

/** The line that names the skill a weapon is used with. */
const SKILL: Readonly<Record<string, number>> = {
  Swordsmanship: 1061172,
  'Mace Fighting': 1061173,
  Fencing: 1061174,
  Archery: 1061175,
  Throwing: 1112075, // skill required: throwing
};

/** Kinds of harm a weapon deals, in the tooltip's order, each with the line that says it. */
const DAMAGE_KINDS = [
  ['physical', 1060403],
  ['fire', 1060405],
  ['cold', 1060404],
  ['poison', 1060406],
  ['energy', 1060407],
  ['chaos', 1072846],
] as const;

/** What a talisman says of itself, from Mondain's Legacy on (talismans.ts): its name by what it does, its slayer, its owner. */
interface TalismanLines {
  nameLine(thing: Thing): TooltipLine | undefined;
  slayerLines(thing: Thing): TooltipLine[];
  ownerLine(thing: Thing): TooltipLine | undefined;
}

/** What the random item generator says of a thing, from High Seas on (loot-revamp.ts). */
interface LootLines {
  nameLine(thing: Thing): TooltipLine | undefined;
  tailLines(thing: Thing): TooltipLine[];
}

/** A refined piece's line for a resistance: "physical resist ~1_val~% / ~2_symb~~3_val~% Max". */
const REFINED_RESIST: Readonly<Record<string, number>> = {
  physical: 1153735,
  fire: 1153737,
  cold: 1153739,
  poison: 1153736,
  energy: 1153738,
};
/** What a piece of armour's refinement adds to each resistance's most (game/crafting/armour-refinement.ts). */
function refinedOf(thing: Thing): Record<string, number> {
  const kept = thing.data['refined'];
  const found: Record<string, number> = {};
  if (kept && typeof kept === 'object')
    for (const [kind, value] of Object.entries(kept as Record<string, unknown>))
      if (typeof value === 'number' && value !== 0) found[kind] = value;
  return found;
}

/** Resistances, in the tooltip's order, each with the line that says it. */
const RESISTS = [
  ['physical', 1060448],
  ['fire', 1060447],
  ['cold', 1060445],
  ['poison', 1060449],
  ['energy', 1060446],
] as const;

/** The spellbooks' graphics (magery, necromancy, chivalry, bushido, ninjitsu, spellweaving, mysticism): a spellbook says no weight. */
const SPELLBOOKS = new Set([0x0efa, 0x2253, 0x2252, 0x238c, 0x23a0, 0x2d50, 0x2d9d]);

/** The client's "Nth Year Veteran Reward" for a year: the first nine in a row, the tenth and eleventh and the twelfth to fifteenth further on, and the twentieth's of Time of Legends (Publish 98.2); none for the years between. */
const rewardYearLine = (year: number): number | undefined =>
  year === 20
    ? 1158003
    : year > 15
      ? undefined
      : 1076216 + (year < 10 ? year : year < 12 ? year - 9 + 4240 : year - 11 + 37585);

export default system(
  'tooltips',
  ({ engine, provide }) => {
    /** Its name: given or its kind's as words, or the client's own for its graphic; with the count, for a stack. */
    function name(thing: Thing): TooltipLine {
      // A player's corpse or bones, unless a script has given it a name of its own.
      const dead = thing.givenName ? undefined : engine.corpseOf(thing);
      if (dead) return { cliloc: Says.remains, args: dead.name };
      // A corpse's amount is the body it shows, not a count.
      const count = thing.graphic === client.corpse ? 1 : thing.amount;
      // A talisman is named by what it summons or lifts: "Talisman of Ward Removal".
      const talisman = engine.service<TalismanLines>('talismans')?.nameLine(thing);
      if (talisman) return talisman;
      // From High Seas: a weapon Assassin Honed is Assassin's Edge (Publish 74), and loot or a reforging may name a thing (loot-revamp.ts).
      if (engine.era.atLeast('hs') && propertiesOf(thing)['assassinHoned'])
        return { cliloc: 1152207 }; // Assassin's Edge
      // A thing whose script has written its name line (an armour refinement, game/crafting/armour-refinement.ts).
      const own = thing.data['nameLine'] as TooltipLine | undefined;
      if (own && typeof own.cliloc === 'number' && count <= 1) return own;
      const named = engine.service<LootLines>('loot-revamp')?.nameLine(thing);
      if (named && count <= 1) return named;
      // A name given it comes first; then the client's own words for it, where it carries their number; then its kind's name.
      const kindName =
        typeof thing.data['cliloc'] === 'number' && thing.madeAs
          ? engine.named(thing.madeAs)?.label
          : undefined;
      const given =
        kindName !== undefined && thing.givenName === kindName ? undefined : thing.givenName;
      if (count > 1) return { cliloc: Says.stack, args: `${count}\t${given ?? `#${thing.label}`}` };
      if (given) return { cliloc: Says.named, args: given };
      // Made of a coloured metal or leather: "dull copper platemail tunic".
      const material = materialNamed(thing.data['material'] as string | undefined);
      return material
        ? { cliloc: Says.ofMaterial, args: `#${material.cliloc}\t#${thing.label}` }
        : { cliloc: thing.label };
    }

    /** From Mondain's Legacy, "Weight: 3 stones", with all it holds; nothing for scenery a player could not pick up (unless locked down in a house), a spellbook or a corpse. */
    function weightLine(thing: Thing): TooltipLine | undefined {
      if (!engine.era.atLeast('ml') || SPELLBOOKS.has(thing.graphic)) return undefined;
      if (!thing.movable && thing.data['lockedDown'] === undefined) return undefined;
      const stones = thing.weight;
      if (stones <= 0) return undefined;
      return { cliloc: stones === 1 ? 1072788 : 1072789, args: String(stones) }; // Weight: ~1_WEIGHT~ stone(s)
    }

    function item(thing: Thing): TooltipLine[] {
      const lines: TooltipLine[] = [name(thing)];
      // A piece of an item set says so, and while its set is whole the set's totals (item-sets.ts).
      const sets = engine.service<{
        headLines(thing: Thing): TooltipLine[];
        tailLines(thing: Thing): TooltipLine[];
      }>('item-sets');
      lines.push(...(sets?.headLines(thing) ?? []));
      // On a player vendor's shelf: its price, and the seller's description.
      lines.push(
        ...(engine
          .service<{ tooltip(thing: Thing): readonly TooltipLine[] }>('player-vendors')
          ?.tooltip(thing) ?? []),
      );
      const maker = thing.data['maker'];
      if (typeof maker === 'string' && maker !== '')
        lines.push({ cliloc: Says.craftedBy, args: maker });
      const arms = thing.arms;
      // Exceptional: armour and arms say it one way, clothing another.
      if (thing.data['quality'] === 'exceptional')
        lines.push({ cliloc: arms ? Says.exceptional : Says.exceptionalClothing });
      // Blessed, cursed or (from Age of Shadows) insured, right after who made it: one of them, the first that holds.
      if (thing.data['blessed'] === true)
        lines.push({ cliloc: 1038021 }); // blessed
      else if (thing.data['cursed'] === true)
        lines.push({ cliloc: 1049643 }); // cursed
      else if (thing.data['insured'] === true) lines.push({ cliloc: 1061682 }); // insured
      // From Mondain's Legacy, what it weighs with all it holds: what a thing could be picked up, or is locked down in a house, says it; scenery, a spellbook and a corpse do not.
      const weight = weightLine(thing);
      if (weight) lines.push(weight);
      // Imbued, from Stygian Abyss on (game/crafting/imbuing.ts).
      const imbued = thing.data['timesImbued'];
      if (typeof imbued === 'number' && imbued > 0 && engine.era.atLeast('sa'))
        lines.push({ cliloc: 1080418 }); // (Imbued)
      // From Endless Journey, what is of the Treasures of Khaldun's Caddellite (game/features/treasures-of-khaldun/index.ts), and a Khal Ankur spawn's shard bound scroll.
      if (thing.infused === 'caddellite' && engine.era.atLeast('ej'))
        lines.push({ cliloc: 1158662 }); // Caddellite Infused
      if (thing.data['shardBound'] === true) lines.push({ cliloc: 1155536 }); // Shard Bound
      // The Deluxe Starter Pack's things (game/features/store-items/starter-pack.ts).
      if (thing.data['accountBound'] === true) lines.push({ cliloc: 1155526 }); // Account Bound
      // A quest item says so, and a quest's starting item how long it lasts (game/quests/ml-quests.ts).
      lines.push(
        ...(engine
          .service<{ tooltip(thing: Thing): readonly TooltipLine[] }>('ml-quests')
          ?.tooltip(thing) ?? []),
      );
      // From High Seas, a lost item says so, and the minutes left to hand it in (game/social/honesty.ts).
      lines.push(
        ...(engine
          .service<{ tooltip(thing: Thing): readonly TooltipLine[] }>('honesty')
          ?.tooltip(thing) ?? []),
      );
      // From High Seas, a thing in a Clean Up Britannia mailbox says who sent it, and a Bestial piece its Berserk (game/features/cleanup-britannia/index.ts).
      lines.push(
        ...(engine
          .service<{ tooltip(thing: Thing): readonly TooltipLine[] }>('cleanup-britannia')
          ?.tooltip(thing) ?? []),
      );
      // From High Seas, Vice vs Virtue's things: "VvV Item", a keg's potions, and whose it is (game/features/vice-vs-virtue/index.ts).
      lines.push(
        ...(engine
          .service<{ tooltip(thing: Thing): readonly TooltipLine[] }>('vvv')
          ?.tooltip(thing) ?? []),
      );
      // A script's own lines; a cursed line among them is said once, where the game says it, above.
      lines.push(
        ...thing.ownTooltip.filter(
          (line) => !(line.cliloc === 1049643 && thing.data['cursed'] === true),
        ),
      );
      // A line a script has written on a thing of its own (a quest's special map: the Myrmidex Threat's).
      const lore = thing.data['loreLine'] as TooltipLine | undefined;
      if (lore && typeof lore.cliloc === 'number') lines.push(lore);
      // What a weapon engraving tool engraved on it, in quotes (game/features/veteran-rewards/reward-items.ts).
      const engraved = thing.data['engraved'];
      if (typeof engraved === 'string' && engraved !== '')
        lines.push({ cliloc: 1062613, args: engraved });
      // From High Seas, an item stolen from Wrong's treasure room, until it is out of the dungeon (game/features/wrong/index.ts).
      if (typeof thing.data['hotChest'] === 'number' && engine.era.atLeast('hs'))
        lines.push({ cliloc: 1152081 }, { cliloc: 1152082 }); // Enchanted Hot Item; (Escape from dungeon to remove spell)
      // The skills it raises, up to five, then its properties in the client's order.
      const skills = engine.skillNames();
      Object.entries(skillBonusesOf(thing))
        .filter(([skill]) => skills.includes(skill))
        .slice(0, SKILL_BONUSES)
        .forEach(([skill, amount], i) =>
          lines.push({
            cliloc: Says.skillBonus + i,
            args: `#${Says.skillName + skills.indexOf(skill)}\t${amount}`,
          }),
        );
      // Only an elf may wear one of the elves' own, from Mondain's Legacy on, and only a gargoyle the gargoyles' own from Stygian Abyss on (game/people/race-equipment.ts).
      const only = thing.data['elfOnly'] === true ? 'elf' : thing.wearers.race;
      if (only === 'elf' && engine.era.atLeast('ml')) lines.push({ cliloc: 1075086 }); // Elves Only
      if (only === 'gargoyle' && engine.era.atLeast('sa')) lines.push({ cliloc: 1111709 }); // Gargoyles Only
      // A poisoned weapon says its poison and how many doses are left: "greater poison charges: 14".
      const poison = thing.data['poison'];
      const doses = Number(thing.data['poisonCharges']);
      // Mondain's Legacy's two poisons say their own names: "parasitic poison charges", "darkglow poison charges".
      const sort = thing.data['poisonSort'];
      if (arms?.weapon && typeof poison === 'number' && doses > 0)
        lines.push({
          cliloc: sort === 'parasitic' ? 1072852 : sort === 'darkglow' ? 1072853 : 1062412 + poison,
          args: String(doses),
        });
      // A slayer says which: "orc slayer".
      const slayer = SLAYERS.get(thing.data['slayer'] as string);
      if (slayer) lines.push({ cliloc: slayer.slayer.title });
      // A talisman's slayer, or a weapon's of the talismans' kinds: "mage slayer" (talismans.ts).
      lines.push(...(engine.service<TalismanLines>('talismans')?.slayerLines(thing) ?? []));
      const own = propertiesOf(thing);
      for (const info of PROPERTIES) {
        const value = own[info.key];
        // A later expansion's property says nothing before it.
        if (value === undefined || !inEra(info, (era) => engine.era.atLeast(era))) continue;
        if (info.silent) continue;
        lines.push(
          info.flag ? { cliloc: info.cliloc } : { cliloc: info.cliloc, args: String(value) },
        );
      }
      // Gorgon lenses set into it against Medusa's gaze, from Stygian Abyss on (game/features/peerless/sa.ts).
      const lenses = Number(thing.data['gorgonCharges'] ?? 0);
      if (lenses > 0 && engine.era.atLeast('sa'))
        lines.push({ cliloc: 1112590, args: String(lenses) }); // Gorgon Lens Charges: ~1_val~
      // From Endless Journey (Publish 104), the chance its wearer last parried with it at (game/combat/combat-rules-aos.ts).
      const parry = thing.data['lastParryChance'];
      if (typeof parry === 'number' && parry > 0 && engine.era.atLeast('ej'))
        lines.push({ cliloc: 1158861, args: String(parry) }); // Last Parry Chance: ~1_val~%
      // A talisman bound to its first wearer says whose it is.
      const owner = engine.service<TalismanLines>('talismans')?.ownerLine(thing);
      if (owner) lines.push(owner);
      // A veteran reward says its year from Mondain's Legacy on: "2nd Year Veteran Reward".
      const year = thing.data['rewardYear'];
      const yearLine = typeof year === 'number' && year >= 1 ? rewardYearLine(year) : undefined;
      if (yearLine !== undefined && engine.era.atLeast('ml')) lines.push({ cliloc: yearLine });
      // A weapon under Immolating Weapon says so, from Mondain's Legacy on (game/magic/spellweaving.ts).
      if (
        arms?.weapon &&
        engine.service<{ immolated(thing: Thing): boolean }>('spellweaving')?.immolated(thing)
      )
        lines.push({ cliloc: 1111917 }); // Immolated
      // A weapon, a jewel or clothing may add to its wearer's resistances (clothing what its look does, and what it has of its own); armour says its own below.
      const given = thing.data['resists'];
      const look = arms ? undefined : engine.resistsOf(thing.graphic);
      if (!arms?.resists && ((given && typeof given === 'object') || look)) {
        for (const [kind, cliloc] of RESISTS) {
          const own =
            given && typeof given === 'object' ? (given as Record<string, unknown>)[kind] : 0;
          const value = (typeof own === 'number' ? own : 0) + (look?.[kind] ?? 0);
          if (value !== 0) lines.push({ cliloc, args: String(value) });
        }
      }
      // From High Seas a Massive thing needs 125 strength (loot-revamp.ts).
      const massive = own['massive'] && engine.era.atLeast('hs') ? 125 : undefined;
      if (arms?.weapon) {
        const weapon = arms.weapon;
        // From Age of Shadows on a weapon's numbers are its own for the era, where they are known.
        const later = engine.era.atLeast('aos') && weapon.aos ? weapon.aos : undefined;
        // From Mondain's Legacy on, where they changed again: its damage, its strength, and its swing in seconds ("2.5s").
        const latest = engine.era.atLeast('ml') ? later?.ml : undefined;
        const [least, most] = latest?.damage ?? later?.damage ?? weapon.damage;
        const strength = latest?.strength ?? (later ? later.strength : weapon.strength);
        // What its blows are made of: physical, and fire, cold, poison, energy and chaos where it has them.
        const kinds = weaponKinds(thing, true);
        for (const [kind, cliloc] of DAMAGE_KINDS)
          if (kinds[kind]) lines.push({ cliloc, args: String(kinds[kind]) });
        lines.push({ cliloc: Says.damage, args: `${least}\t${most}` });
        lines.push({
          cliloc: Says.speed,
          args: latest ? `${latest.seconds}s` : String(later?.speed ?? weapon.speed),
        });
        if (weapon.range > 1) lines.push({ cliloc: Says.range, args: String(weapon.range) });
        if (massive ?? strength)
          lines.push({ cliloc: Says.strength, args: String(massive ?? strength) });
        lines.push({ cliloc: weapon.twoHanded ? Says.twoHanded : Says.oneHanded });
        // Its skill, but in Age of Shadows not for a weapon that fights with the best skill: from Samurai Empire on always.
        const skill = SKILL[weapon.skill];
        if (skill && (engine.era.atLeast('se') || !own['useBestSkill']))
          lines.push({ cliloc: skill });
      } else if (arms?.resists) {
        // From High Seas a refined piece says its refinement of each most beside it (game/crafting/armour-refinement.ts).
        const refined = engine.era.atLeast('hs') ? refinedOf(thing) : {};
        for (const [kind, cliloc] of RESISTS) {
          const value = arms.resists[kind];
          const by = refined[kind] ?? 0;
          if (by !== 0)
            lines.push({
              cliloc: REFINED_RESIST[kind]!,
              args: `${value}\t${by > 0 ? '+' : ''}\t${by}`,
            });
          else if (value !== 0) lines.push({ cliloc, args: String(value) });
        }
        const defend = -Object.values(refined).reduce((sum, n) => sum + n, 0);
        if (defend !== 0)
          lines.push({ cliloc: 1153733, args: `${defend > 0 ? '+' : ''}\t${defend}` }); // defense chance increase ~1_symb~~2_val~% Max
      }
      // The strength a piece of armour or a shield asks (armour-strength.ts).
      const asks = arms?.weapon
        ? undefined
        : (massive ??
          engine.service<{ of(thing: Thing): number | undefined }>('armour-strength')?.of(thing));
      if (asks) lines.push({ cliloc: Says.strength, args: String(asks) });
      // Every weapon and piece of armour has a condition from when it is made: one none has asked for yet is rolled now.
      const condition = arms
        ? thing.exists
          ? settledCondition(thing)
          : conditionOf(thing)
        : undefined;
      if (condition)
        lines.push({ cliloc: Says.durability, args: `${condition.hits}\t${condition.most}` });
      // From High Seas, near the end: how strong loot made it (loot-revamp.ts).
      lines.push(...(engine.service<LootLines>('loot-revamp')?.tailLines(thing) ?? []));
      // A piece of a set not whole: what the whole set would add.
      lines.push(...(sets?.tailLines(thing) ?? []));
      return lines;
    }

    function being(who: Being): TooltipLine[] {
      // A paragon is named so after its name; and what the shard's systems add: a famed player's Lord or
      // Lady before it (game/social/fame.ts), "(Young)", a guild's abbreviation.
      const parts = engine.nameParts(who);
      const before = parts.before;
      const after = [who.data['paragon'] ? '(Paragon)' : '', parts.after].filter(Boolean).join(' ');
      // A pirate captain is named in the client's words, as the bounty board names him (game/features/npc-ships/index.ts).
      const pirate = who.isPlayer
        ? undefined
        : engine
            .service<{ nameLine(who: Being): TooltipLine | undefined }>('npc-ships')
            ?.nameLine(who);
      const lines: TooltipLine[] = [
        pirate ?? { cliloc: Says.mobile, args: `${before} \t${who.name}\t ${after}` },
      ];
      if (parts.above) lines.push({ cliloc: 1042971, args: parts.above });
      // A player vendor's shop.
      lines.push(
        ...(engine
          .service<{ beingTooltip(who: Being): readonly TooltipLine[] }>('player-vendors')
          ?.beingTooltip(who) ?? []),
      );
      if (who.summoned) lines.push({ cliloc: Says.summoned });
      else if (who.masterSerial !== undefined) lines.push({ cliloc: Says.tame });
      // A bonded pet says so.
      if (engine.service<{ isBonded(creature: Being): boolean }>('pets')?.isBonded(who))
        lines.push({ cliloc: 1049608 }); // (bonded)
      // A parrot on its perch says how many weeks old it is, from Mondain's Legacy (game/features/peerless/parrot-perch.ts).
      lines.push(
        ...(engine
          .service<{ beingTooltip(who: Being): readonly TooltipLine[] }>('parrot-perches')
          ?.beingTooltip(who) ?? []),
      );
      // A player's reward title, and a collection's representative its tier and points (game/features/collections/index.ts).
      lines.push(
        ...(engine
          .service<{ beingTooltip(who: Being): readonly TooltipLine[] }>('collections')
          ?.beingTooltip(who) ?? []),
      );
      // A governor's title of a loyalty city (game/features/city-loyalty/index.ts).
      lines.push(
        ...(engine
          .service<{ beingTooltip(who: Being): readonly TooltipLine[] }>('city-loyalty')
          ?.beingTooltip(who) ?? []),
      );
      // Vela says what she is, from High Seas (game/features/void-pool/index.ts).
      lines.push(
        ...(engine
          .service<{ beingTooltip(who: Being): readonly TooltipLine[] }>('void-pool')
          ?.beingTooltip(who) ?? []),
      );
      // A quest giver says so (game/quests/ml-quests.ts).
      lines.push(
        ...(engine
          .service<{ beingTooltip(who: Being): readonly TooltipLine[] }>('ml-quests')
          ?.beingTooltip(who) ?? []),
      );
      // A barded swamp dragon's armour points, and who made it if exceptional.
      lines.push(
        ...(engine
          .service<{ beingTooltip(who: Being): readonly TooltipLine[] }>('dragon-barding')
          ?.beingTooltip(who) ?? []),
      );
      // Castle Blackthorn's dungeon's people: an invader's invasion, an Agent of the Crown (game/features/blackthorn/index.ts).
      lines.push(
        ...(engine
          .service<{ beingTooltip(who: Being): readonly TooltipLine[] }>('blackthorn-dungeon')
          ?.beingTooltip(who) ?? []),
      );
      // Despise's armies: a creature's power, and who holds it by a wisp orb (game/features/despise/index.ts).
      lines.push(
        ...(engine
          .service<{ beingTooltip(who: Being): readonly TooltipLine[] }>('despise')
          ?.beingTooltip(who) ?? []),
      );
      // Clean Up Britannia's officers, "Clean Up Britannia Reward Trader" (game/features/cleanup-britannia/index.ts).
      lines.push(
        ...(engine
          .service<{ beingTooltip(who: Being): readonly TooltipLine[] }>('cleanup-britannia')
          ?.beingTooltip(who) ?? []),
      );
      // A mannequin's description, from Endless Journey (game/features/mannequins/index.ts).
      lines.push(
        ...(engine
          .service<{ beingTooltip(who: Being): readonly TooltipLine[] }>('mannequins')
          ?.beingTooltip(who) ?? []),
      );
      // Vice vs Virtue's Silver Traders, "Vice vs Virtue Reward Vendor" (game/features/vice-vs-virtue/index.ts).
      lines.push(
        ...(engine
          .service<{ beingTooltip(who: Being): readonly TooltipLine[] }>('vvv')
          ?.beingTooltip(who) ?? []),
      );
      // The Treasures of Doom's Carey, "Artifacts of Doom Trader" (game/features/treasures-of-doom/index.ts).
      lines.push(
        ...(engine
          .service<{ beingTooltip(who: Being): readonly TooltipLine[] }>('treasures-of-doom')
          ?.beingTooltip(who) ?? []),
      );
      // The Treasures of Kotl City's Hal, "Artifacts of the Kotl City Trader" (game/features/kotl-city/index.ts).
      lines.push(
        ...(engine
          .service<{ beingTooltip(who: Being): readonly TooltipLine[] }>('kotl-city')
          ?.beingTooltip(who) ?? []),
      );
      // The Treasures of the Sorcerer's Dungeon's Researcher, "Artifacts of Enchanted Origin Trader" (game/features/sorcerers-dungeon/index.ts).
      lines.push(
        ...(engine
          .service<{ beingTooltip(who: Being): readonly TooltipLine[] }>('sorcerers-dungeon')
          ?.beingTooltip(who) ?? []),
      );
      // Endless Journey's Black Market Merchant, "Maritime Black Market Merchant" (game/features/rising-tide/index.ts).
      lines.push(
        ...(engine
          .service<{ beingTooltip(who: Being): readonly TooltipLine[] }>('rising-tide')
          ?.beingTooltip(who) ?? []),
      );
      // Endless Journey's Researcher at the camp before Khaldun, "Artifacts of the Cult Trader" (game/features/treasures-of-khaldun/index.ts).
      lines.push(
        ...(engine
          .service<{ beingTooltip(who: Being): readonly TooltipLine[] }>('treasures-of-khaldun')
          ?.beingTooltip(who) ?? []),
      );
      // Endless Journey's Jolly Roger: a player's shrine battle virtue title, a shrine master's army (game/features/jolly-roger/index.ts).
      lines.push(
        ...(engine
          .service<{ beingTooltip(who: Being): readonly TooltipLine[] }>('jolly-roger')
          ?.beingTooltip(who) ?? []),
      );
      // Endless Journey's Forsaken Foes: "Soulbound", and the Fellowship Adept's shop (game/features/forsaken-foes/index.ts).
      lines.push(
        ...(engine
          .service<{ beingTooltip(who: Being): readonly TooltipLine[] }>('forsaken-foes')
          ?.beingTooltip(who) ?? []),
      );
      // A veteran's character statue, "Sculpted by" its maker (game/features/veteran-rewards/reward-items.ts).
      lines.push(
        ...(engine
          .service<{ beingTooltip(who: Being): readonly TooltipLine[] }>('veteran-reward-items')
          ?.beingTooltip(who) ?? []),
      );
      // A galleon's pilot: how worn and how damaged his ship is (game/world/boats.ts).
      lines.push(
        ...(engine
          .service<{ beingTooltip(who: Being): readonly TooltipLine[] }>('boats')
          ?.beingTooltip(who) ?? []),
      );
      return lines;
    }

    provide('tooltips', { item, being });
  },
  {
    about:
      "What things and creatures say of themselves when the pointer rests on them, from Age of Shadows on: name, maker, magic properties, a weapon's numbers, armour's resistances, durability.",
    since: 'aos',
  },
);
