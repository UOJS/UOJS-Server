import { system, type Being, type Thing } from '@uojs/server/scripting';
import { confirmSheet, previews, windowKind } from '../_ui/index.ts';

/**
 * Stealing from monsters, from Mondain's Legacy on (Publish 57, 18 December
 * 2008: "Players can now steal various items from monsters").
 *
 * - A thief aims Stealing at a monster (not a pet, nothing summoned, nobody
 *   who cannot be harmed): from what it carries, "Gold, bandages, gems,
 *   potions, scrolls" (its loot's of those, put in its pack the first time
 *   a thief tries it), a thing at random by the skill's usual rule of
 *   weight; and "A given monster can be stolen from once in its lifetime"
 *   (1094948 after).
 * - "Thieves with GM skills or higher have a chance at stealing rare
 *   items" (1094947): of a hundred, 2 at 100 Stealing, 5 from 100.1, 8 from
 *   110.1, 10 at 120, and by the monster's fame "scaled from 1 to 40"
 *   (30,000 the fortieth level) 1 more from level 15, 2 from 25, 3 from 35
 *   and 5 at 40 ("a thief with 120 skills stealing from a level 40 monster
 *   would have a 15% chance"). "Rare items only drop in Fel Dungeons and
 *   Champ Spawn areas (all facets)". From High Seas, the Exodus Encounter's
 *   zealots (Publish 79, the rogue's path) give a Key to the ritual so,
 *   wherever they stand.
 * - The rare things (game/skills/monster-stealables.ts): the seed of life
 *   and mana draught, 25 to 40 hit points or mana "even through poison and
 *   mortal wounds", ten minutes between (1079263); the gem of salvation,
 *   on its carrier's death a choice to rise as at a shrine, the gem spent
 *   (1095132), six hours between (1095131, 1095130); the balms and lotions,
 *   thirty minutes (1095134 as one wears off), one at a time ("Using a Balm
 *   or Lotion while one is already active will replace the effects of the
 *   first"): ten strength, intelligence or dexterity (1095136, 1095137,
 *   1095138, as a blessing is held); the balm of protection half to all
 *   (rolled each time) of harm with no one behind it, the places' acid, cold
 *   water and fire (1095143); the stone skin lotion physical resistance 30
 *   and fire and cold 5 less; the life shield lotion half to all of the
 *   harm of a succubus or the Harrower's tentacles.
 *
 * Not followed: a thief of exactly 120 alone having 120's chance; level
 * bonuses from 25, 30 and 35 (the publish's are from 15, 25 and 35); a
 * balm refused while another holds. Offered as "monster-stealing".
 */

const RARES = [
  'seed of life',
  'mana draught',
  'gem of salvation',
  'balm of strength',
  'balm of wisdom',
  'balm of swiftness',
  'balm of protection',
  'stone skin lotion',
  'life shield lotion',
] as const;
/** The Exodus Encounter's Keys, which its zealots give (High Seas). */
const ZEALOT_KEYS = [
  'exodus summoning alter',
  'exodus summoning rite',
  'robeof rite',
  'exodus sacrifical dagger',
] as const;
const BALMS: Readonly<Record<string, { stat?: 'str' | 'int' | 'dex'; cliloc?: number }>> = {
  'balm of strength': { stat: 'str', cliloc: 1095136 },
  'balm of wisdom': { stat: 'int', cliloc: 1095137 },
  'balm of swiftness': { stat: 'dex', cliloc: 1095138 },
  'balm of protection': { cliloc: 1095143 },
  'stone skin lotion': {},
  'life shield lotion': {},
};
const BALM_SECONDS = 30 * 60;
const QUICK_SECONDS = 10 * 60;
const GEM_SECONDS = 6 * 3600;
const LIFE_DRAINERS = new Set(['succubus', 'harrowertentacles']);
const FELUCCA = 0;

/** The chance in a hundred of a rare thing: by Stealing, and by the monster's fame on its forty levels. */
export function rareChance(stealing: number, fame: number): number {
  let chance = 0;
  if (stealing >= 120) chance += 10;
  else if (stealing >= 110.1) chance += 8;
  else if (stealing >= 100.1) chance += 5;
  else if (stealing >= 100) chance += 2;
  const held = Math.min(30000, Math.max(1, fame));
  const level = Math.trunc((40 / 29999) * held - 40 / 29999);
  if (level >= 40) chance += 5;
  else if (level >= 35) chance += 3;
  else if (level >= 25) chance += 2;
  else if (level >= 15) chance += 1;
  return chance;
}

/** Whether a thing is of what a monster's pack offers a thief: gold, bandages, gems, potions and scrolls, none magic. */
export function isCommon(thing: Thing): boolean {
  if (thing.data['properties'] !== undefined) return false;
  const g = thing.graphic;
  return (
    g === 0x0eed ||
    g === 0x0e21 ||
    (g >= 0x0f06 && g <= 0x0f0e) ||
    (g >= 0x0f0f && g <= 0x0f30) ||
    (g >= 0x1f2d && g <= 0x1f72) ||
    (g >= 0x2260 && g <= 0x2270)
  );
}

export interface MonsterStealing {
  /** Whether a creature is one a thief may steal from so. */
  isMonster(target: Being): boolean;
  /** What a monster carries for a thief, put in its pack the first time (its loot's gold, bandages, gems, potions and scrolls). */
  stock(target: Being): void;
  /** Whether it has been stolen from (once in its lifetime), and marks it so. */
  stolen(target: Being): boolean;
  markStolen(target: Being): void;
  /** The rare thing's try, after the pack's: from 100 Stealing, where the rare are. */
  rare(by: Being, target: Being): Thing | undefined;
  use(thing: Thing, by: Being): void;
  /** The balm or lotion on someone, and its seconds left. */
  balmOf(who: Being): { kind: string; seconds: number } | undefined;
}

const GEM_WINDOW = windowKind(0x7d47, import.meta.url, 'the gem of salvation');

/** The gem of salvation's offer to its carrier, dead: Rise stands for true. */
const gemSheet = () =>
  confirmSheet({
    title: 'Gem of Salvation',
    text: 'Invoke the power of the Gem of Salvation, and rise?',
    kind: GEM_WINDOW,
  });

previews(
  'gem of salvation',
  { offered: gemSheet },
  {
    description: "A gem of salvation's carrier, dead: the choice to rise, the gem spent.",
    file: import.meta.url,
  },
);

export default system(
  'monster-stealing',
  ({ engine, shard, use, every, after, adjust, onDeath, onLogin, provide }) => {
    const ml = (): boolean => engine.era.atLeast('ml');
    const now = (): number => engine.now();
    const random = (n: number): number => Math.floor(Math.random() * n);
    const pick = <T>(list: readonly T[]): T => list[random(list.length)]!;

    /**
     * A moment kept with a character, so many seconds on: by the game's clock, which begins again each time
     * the server starts, and by the world's, so that a wait does not grow by as long as the server had run.
     */
    interface Moment {
      at: number;
      real: number;
    }
    const moment = (seconds: number): Moment => ({
      at: now() + seconds,
      real: Date.now() + seconds * 1000,
    });
    /** The seconds left to a moment kept: the sooner of its two clocks'. One kept by the game's clock alone and further off than `most` is of a clock that has begun again since, and is over. */
    const leftOf = (kept: unknown, most: number): number => {
      if (typeof kept === 'number') return kept - now() > most ? 0 : Math.max(0, kept - now());
      if (!kept || typeof kept !== 'object') return 0;
      const { at, real } = kept as Partial<Moment>;
      return Math.max(
        0,
        Math.min(Number(at ?? 0) - now(), (Number(real ?? 0) - Date.now()) / 1000),
      );
    };

    const isMonster = (target: Being): boolean =>
      !target.isPlayer &&
      !target.invulnerable &&
      !target.shop &&
      target.masterSerial === undefined &&
      !target.summoned;
    const stolen = (target: Being): boolean => target.data['stolenFrom'] === true;
    const markStolen = (target: Being): void => void (target.data['stolenFrom'] = true);

    function stock(target: Being): void {
      if (!ml() || target.data['stealStocked'] === true || !isMonster(target)) return;
      target.data['stealStocked'] = true;
      const box = shard.create(0x0e75, { map: target.map, x: target.x, y: target.y, z: target.z });
      if (!box) return;
      box.setHidden(true);
      engine.lootInto(target, box);
      const pack = target.pack ?? target.dress(0x0e75, 21);
      for (const thing of box.contents())
        if (isCommon(thing) && thing.putIn(pack)) thing.set('stealStock', true);
      box.remove();
    }

    /** Where the rare are: Felucca's dungeons, and champion spawns on any facet. */
    function rareHere(target: Being): boolean {
      if (target.kind === 'exoduszealot') return true;
      const at = { map: target.map, x: target.x, y: target.y, z: target.z };
      if (target.map === FELUCCA && engine.placeAt(at)?.kind === 'dungeon') return true;
      return use<{ within(spot: unknown): boolean }>('champion-spawns')?.within(at) === true;
    }

    function rare(by: Being, target: Being): Thing | undefined {
      if (!ml() || !isMonster(target) || !rareHere(target)) return undefined;
      const skill = by.skill('Stealing');
      if (skill < 100) return undefined;
      const fame = target.natural?.fame ?? 0;
      if (random(100) + 1 > rareChance(skill, fame)) return undefined;
      const kind =
        target.kind === 'exoduszealot' && engine.era.atLeast('hs')
          ? pick(ZEALOT_KEYS)
          : pick(RARES);
      const made = by.pack?.add(kind, 1) ?? by.drop(kind, 1);
      if (made) by.tellCliloc(1094947); // You successfully steal a special item from the creature!
      return made;
    }

    // What a monster carried for thieves and kept is not left on its body: its body has its loot.
    onDeath((victim) => {
      if (victim.isPlayer || victim.data['stealStocked'] !== true) return;
      after(0, () => {
        for (const corpse of engine.corpses())
          if (engine.corpseOf(corpse)?.owner === victim.serial)
            for (const thing of corpse.contents())
              if (thing.data['stealStock'] === true) thing.remove();
      });
    });

    // ---- the rare things ---------------------------------------------------------------------

    const balmOf = (who: Being): { kind: string; seconds: number } | undefined => {
      const kept = who.saved['balm'] as { kind: string; until: unknown } | undefined;
      if (!kept) return undefined;
      const seconds = Math.round(leftOf(kept.until, BALM_SECONDS));
      return seconds > 0 ? { kind: kept.kind, seconds } : undefined;
    };

    function applyBalm(who: Being, kind: string, seconds: number): void {
      const balm = BALMS[kind];
      if (!balm) return;
      if (balm.stat)
        use<{
          bless(who: Being, stats: readonly string[], offsets: number, seconds: number): boolean;
        }>('afflictions')?.bless(who, [balm.stat], 10, seconds);
      if (kind === 'stone skin lotion')
        who.setResistMod('stone skin lotion', { physical: 30, fire: -5, cold: -5 });
    }

    function endBalm(who: Being, told = true): void {
      const kept = who.saved['balm'] as { kind: string } | undefined;
      if (!kept) return;
      who.save('balm', undefined);
      if (kept.kind === 'stone skin lotion') who.setResistMod('stone skin lotion', undefined);
      const stat = BALMS[kept.kind]?.stat;
      if (stat) {
        who.setStatMod(stat, 'buff', 0);
        who.recomputeStats();
      }
      if (told) who.tellCliloc(1095134); // The effects of the balm or lotion have worn off.
    }

    function use_(thing: Thing, by: Being): void {
      if (!ml() || by.dead) return;
      if (!by.pack || !thing.isWithin(by.pack)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
      const kind = thing.kind ?? '';
      if (kind === 'seed of life' || kind === 'mana draught') {
        const key = kind === 'seed of life' ? 'seedAt' : 'draughtAt';
        const wait = leftOf(by.saved[key], QUICK_SECONDS);
        if (wait > 0) return by.tellCliloc(1079263, undefined, { args: String(Math.ceil(wait)) }); // You must wait ~1_seconds~ seconds before you can use this item.
        const amount = 25 + random(16);
        if (kind === 'seed of life') {
          if (by.hits >= by.hitsMax) return by.tellCliloc(1049547); // You are already at full health.
          by.setHits(Math.min(by.hitsMax, by.hits + amount));
          by.tellCliloc(1095126); // The bitter seed instantly restores some of your health!
        } else {
          if (by.mana >= by.manaMax) return by.tellCliloc(1095127); // You are already at full mana.
          by.setMana(Math.min(by.manaMax, by.mana + amount));
          by.tellCliloc(1095128); // The sour draught instantly restores some of your mana!
        }
        thing.consume(1);
        by.save(key, moment(QUICK_SECONDS));
        return;
      }
      if (kind === 'gem of salvation') return by.tellCliloc(1094939, by); // Gem of Salvation: it works on its carrier's death.
      if (!BALMS[kind]) return;
      // Another replaces the first.
      endBalm(by, false);
      by.save('balm', { kind, until: moment(BALM_SECONDS) });
      applyBalm(by, kind, BALM_SECONDS);
      const cliloc = BALMS[kind]!.cliloc;
      if (cliloc) by.tellCliloc(cliloc);
      else by.tell(`You applied the ${kind}.`);
      thing.consume(1);
    }

    every(10, () => {
      for (const who of shard.players()) {
        const kept = who.saved['balm'] as { until: unknown } | undefined;
        if (kept && leftOf(kept.until, BALM_SECONDS) <= 0) endBalm(who);
      }
    });
    // A balm's time runs on while one is away; one still holding is put on again.
    onLogin((who) => {
      const held = balmOf(who);
      if (held) applyBalm(who, held.kind, held.seconds);
      else if (who.saved['balm'] !== undefined) endBalm(who, false);
    });

    adjust('harm', (target, from, damage) => {
      if (!ml() || !target.isPlayer) return undefined;
      const held = balmOf(target)?.kind;
      const cut = (): number => Math.round(damage * (1 - (50 + random(51)) / 100));
      if (held === 'balm of protection' && from === undefined) return cut();
      if (held === 'life shield lotion' && from && LIFE_DRAINERS.has(from.kind)) return cut();
      return undefined;
    });

    // The gem of salvation: on its carrier's death, the choice to rise.
    onDeath((victim) => {
      if (!ml() || !victim.isPlayer) return;
      const gem = victim.pack?.contents().find((one) => one.kind === 'gem of salvation');
      if (!gem) return;
      after(2, () => {
        if (!victim.dead || !gem.exists) return;
        const wait = leftOf(victim.saved['gemAt'], GEM_SECONDS);
        if (wait > 0) {
          const left = Math.ceil(wait);
          return left >= 60
            ? victim.tellCliloc(1095131, undefined, { args: String(Math.floor(left / 60)) }) // Your spirit lacks cohesion. You must wait ~1_minutes~ minutes...
            : victim.tellCliloc(1095130, undefined, { args: String(left) }); // ... ~1_seconds~ seconds ...
        }
        gemSheet().showThen(victim, (answer) => {
          if (
            answer?.pressed !== true ||
            !victim.dead ||
            !gem.exists ||
            !victim.pack ||
            !gem.isWithin(victim.pack)
          )
            return;
          if (!engine.resurrect(victim)) return victim.tellCliloc(502391); // Thou can not be resurrected there!
          victim.sound(0x214);
          gem.remove();
          victim.save('gemAt', moment(GEM_SECONDS));
          victim.tellCliloc(1095132); // The gem infuses you with its power and is destroyed in the process.
        });
      });
    });

    provide('monster-stealing', {
      isMonster,
      stock,
      stolen,
      markStolen,
      rare,
      use: use_,
      balmOf,
    } satisfies MonsterStealing);
  },
  {
    since: 'ml',
    about:
      "Stealing from monsters (Mondain's Legacy, Publish 57): once a monster, what it carries, and for a grandmaster thief in Felucca's dungeons and champion spawns a chance of a rare seed, draught, gem, balm or lotion.",
  },
);
