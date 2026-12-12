import {
  system,
  type Being,
  type Creature,
  type EraKey,
  type Thing,
  type TooltipLine,
} from '@uojs/server/scripting';
import {
  REMOVALS,
  SUMMONS,
  TALISMAN_CRAFTS,
  TALISMAN_GRAPHICS,
  TALISMAN_SLAYERS,
  talismanSlays,
  TOTEM_SUMMONS,
  ownTalisman,
  randomTalisman,
  type TalismanFoe,
  type TalismanState,
} from './_talismans.ts';
import { SLAYERS } from './_slayers.ts';
import type { BuffIcons } from '../combat/_buff-icons.ts';

/**
 * Talismans, from Mondain's Legacy on: worn on their own layer (the client's
 * ninth), and used by double-clicking them while worn.
 *
 * - A summoner calls up one of seventeen creatures for ten minutes (one at a
 *   time, taking a follower's place like any pet, and gone as the talisman is
 *   taken off) or gives ten boards, ingots or bandages; ten to fifty charges,
 *   and a minute (a thing) or half an hour (a creature) to recharge. The
 *   Birds of Britannia library talisman calls up any one of them by chance,
 *   a thing one at a time.
 * - A talisman of Ward Removal, Lasting Damage Removal or Curse Removal is
 *   aimed at someone within twelve tiles: it ends their Magic Reflection,
 *   Reactive Armor and Protection (and from Time of Legends the Barrab and
 *   Urali potions of the Myrmidex Threat, game/features/valley-of-eodon/eodonian-potions.ts); their bleeding and mortal wound; or their
 *   Weaken, Clumsy, Feeblemind, Curse, paralysis, Evil Omen, Strangle and
 *   Corpse Skin. Twenty minutes to recharge, half of them without end and the
 *   rest with ten to fifty charges.
 * - Recharging counts down ten seconds at a time while it is worn; one taken
 *   off stops, and put on again starts its whole time afresh.
 * - A killer makes the wearer's blows harder on one kind of creature, by ten
 *   to a hundred in a hundred, added once to what else makes the blow harder;
 *   a protection takes five to sixty in a hundred off all harm that kind of
 *   creature does the wearer; a talisman's slayer, or a weapon's (the Flesh
 *   Ripper's, the Misericord's), doubles a blow on its creatures.
 * - A craft's success bonus adds to the chance of making a thing of that
 *   trade, and its exceptional bonus to the chance of it being exceptional.
 * - One time in fifty a talisman is bound to the first who puts it on: blessed
 *   for them, and no one else may wear it.
 *
 * A talisman's tooltip names it by what it does ("Talisman of Ward Removal",
 * "Talisman of Cow Summoning"), says how long it has to recharge while worn,
 * and its killer, protection and crafting bonuses; its slayer and its owner
 * follow the skills and properties (tooltips.ts asks here).
 *
 * The talismans as things are game/items/talismans-items.ts; what each may be is
 * _talismans.ts. Asked by the rest of the game: `random(into)` (a random
 * talisman in a container or someone's pack: the reward bags', the peerless
 * bosses'), `dress`, `use`, `put`/`takenOff`, `look`, `nameLine`,
 * `tooltip`, `slayerLines`, `ownerLine`, `killerBonus` and `slayerBonus`
 * (asked by the fight for each blow), `craftBonus` (asked by crafting),
 * `describe`/`notes` (the panel's), `recharge` (staff's), `wornBy`.
 */

export interface Talismans {
  /** A random talisman, made in a container or in someone's pack (at their feet if it will not go in). */
  random(into: Thing | Being): Thing | undefined;
  /** Makes a thing a talisman: a random one, or one of the artifacts' and rewards' by its key. */
  dress(thing: Thing, key?: string): void;
  /** Double-clicked: summons, or hands the wearer a cursor for what it lifts. */
  use(thing: Thing, by: Being): void;
  put(thing: Thing, by: Being): void;
  takenOff(thing: Thing, by: Being): void;
  look(thing: Thing): { cliloc: number; args?: string } | undefined;
  nameLine(thing: Thing): TooltipLine | undefined;
  tooltip(thing: Thing): TooltipLine[];
  slayerLines(thing: Thing): TooltipLine[];
  ownerLine(thing: Thing): TooltipLine | undefined;
  stateOf(thing: Thing): TalismanState | undefined;
  wornBy(who: Being): Thing | undefined;
  killerBonus(attacker: Being, target: Being): number;
  slayerBonus(attacker: Being, target: Being): number;
  craftBonus(by: Being, trade: string): { success: number; exceptional: number };
  /** From Time of Legends: spends a charge of a worn bulk orders' talisman of a trade, for a failure it saves from waste (a master craftsman talisman) or a spellbook it improves (the spellbook improvement talisman). False if none is worn with a charge. */
  spendCraftCharge(by: Being, trade: string, what: 'failure' | 'spellbook'): boolean;
  recharge(thing: Thing): boolean;
  describe(thing: Thing): Record<string, unknown> | undefined;
  notes(thing: Thing): string[];
}

const TALISMAN_LAYER = 9;
const RANGE = 12;
const SUMMON_SECONDS = 600;

/** A creature's kind as this server keys it. */
const bare = (kind: string): string => kind.toLowerCase().replace(/[^a-z]/g, '');

interface Pets {
  summon(caster: Being, kind: string, seconds: number): Creature | undefined;
  handsFull(master: Being): number;
  readonly hands: number;
  dismiss(creature: Being): void;
}
interface Afflictions {
  liftCurses(who: Being): boolean;
  free(who: Being): void;
  wardEnded(who: Being): void;
}

export default system(
  'talismans',
  ({ engine, shard, provide, use, after, adjust, forbid, onLogin }) => {
    const stateOf = (thing: Thing): TalismanState | undefined => {
      const kept = thing.data['talisman'];
      return kept && typeof kept === 'object' ? (kept as TalismanState) : undefined;
    };
    const save = (thing: Thing, state: TalismanState): void => thing.set('talisman', { ...state });
    /** The talisman someone wears, if they wear one. */
    const wornBy = (who: Being): Thing | undefined =>
      who
        .worn()
        .find(({ thing, layer }) => layer === TALISMAN_LAYER && stateOf(thing) !== undefined)
        ?.thing;
    const isWorn = (thing: Thing): boolean => {
      const holder = thing.holder;
      return holder !== undefined && wornBy(holder)?.serial === thing.serial;
    };

    function dress(thing: Thing, key?: string): void {
      const own = key ? ownTalisman(key) : undefined;
      const state = own ?? randomTalisman();
      if (!own)
        thing.set('cliloc', 1071023); // Talisman
      // Time of Legends' bulk order talismans: the master craftsman talisman is named so, the spellbook one a talisman.
      else if (own.failureProtection)
        thing.set('cliloc', 1157217); // Master Craftsman Talisman
      else if (own.improvesSpellbook) thing.set('cliloc', 1071023); // Talisman
      save(thing, state);
    }

    function random(into: Thing | Being): Thing | undefined {
      const graphic = TALISMAN_GRAPHICS[Math.floor(Math.random() * TALISMAN_GRAPHICS.length)]!;
      const made =
        'serial' in into && 'contents' in into
          ? into.add(graphic, 1)
          : ((into.pack?.fits(graphic, 1) ? into.give(graphic, 1) : undefined) ??
            into.drop(graphic, 1));
      if (!made) return undefined;
      dress(made);
      return made;
    }

    // ---- recharging, ten seconds at a time while worn ----

    const ticking = new Map<number, () => void>();
    function startTimer(thing: Thing): void {
      if (ticking.has(thing.serial)) return;
      const serial = thing.serial;
      const tick = (): void => {
        ticking.delete(serial);
        const now = shard.thing(serial);
        const state = now && stateOf(now);
        if (!now || !state) return;
        state.chargeTime = state.chargeTime - 10 > 0 ? state.chargeTime - 10 : 0;
        save(now, state);
        if (state.chargeTime > 0) ticking.set(serial, after(10, tick));
      };
      ticking.set(serial, after(10, tick));
    }
    const stopTimer = (thing: Thing): void => {
      ticking.get(thing.serial)?.();
      ticking.delete(thing.serial);
    };

    /** Spent: its whole time to recharge again, and a charge gone where it has charges. */
    function spent(thing: Thing): void {
      const state = stateOf(thing);
      if (!state) return;
      state.chargeTime = state.maxChargeTime;
      if (state.charges > 0 && state.maxCharges > 0) state.charges -= 1;
      save(thing, state);
      if (state.chargeTime > 0) startTimer(thing);
    }

    /** Why it cannot be used now, as the client's words: not worn, recharging, or out of charges. */
    function notReady(thing: Thing, by: Being, state: TalismanState): boolean {
      if (!isWorn(thing) || !thing.holder?.is(by)) {
        by.tellCliloc(502641); // You must equip this item to use it.
        return true;
      }
      if (state.chargeTime > 0) {
        by.tellCliloc(1074882, undefined, { args: String(state.chargeTime) }); // You must wait ~1_val~ seconds for this to recharge.
        return true;
      }
      if (state.charges === 0 && state.maxCharges > 0) {
        by.tellCliloc(1042544); // This item is out of charges.
        return true;
      }
      return false;
    }

    function use_(thing: Thing, by: Being): void {
      const state = stateOf(thing);
      if (!state || notReady(thing, by, state)) return;
      // The mana phasing orb: its wearer's next uses of mana are free (game/features/treasure-maps/artifacts.ts).
      if (state.phasing) {
        const phasing = use<{ beginPhase(who: Being): boolean }>('treasure-artifacts');
        if (phasing?.beginPhase(by)) spent(thing);
        return;
      }
      // One made before it was a random summoner is one all the same.
      const random =
        state.randomSummoner === true ||
        (thing.madeAs ?? thing.kind) === 'birds of britannia talisman';
      const summons =
        state.summoner !== undefined
          ? SUMMONS[state.summoner]
          : random
            ? SUMMONS[Math.floor(Math.random() * SUMMONS.length)]
            : state.totem
              ? {
                  what: TOTEM_SUMMONS[Math.floor(Math.random() * TOTEM_SUMMONS.length)]!,
                  cliloc: 0,
                }
              : undefined;
      if (summons?.item) {
        // Called up by chance, a thing comes one at a time.
        const amount = random ? 1 : summons.item.amount;
        const graphic = engine.named(summons.what)?.graphic;
        if (graphic === undefined || !by.pack?.fits(graphic, amount)) return by.tellCliloc(500720); // You don't have enough room in your backpack!
        by.give(summons.what, amount);
        by.tellCliloc(summons.item.told);
        spent(thing);
      } else if (summons) {
        const before = state.creature !== undefined ? shard.being(state.creature) : undefined;
        const pets = use<Pets>('pets');
        // One at a time, and it takes a hand as a pet does.
        if (
          (before && !before.dead && !before.gone) ||
          !pets ||
          (by.isPlayer && pets.handsFull(by) + 1 > pets.hands)
        )
          return by.tellCliloc(1074270); // You have too many followers to summon another one.
        const made = pets.summon(by, summons.what, SUMMON_SECONDS);
        if (!made) return;
        // Called up, but no summoned thing: it takes a follower's place as a pet does, and no spell sends it back.
        made.setSummoned(false);
        engine.glow(made, 0x3728, 1, 10, 0);
        save(thing, { ...stateOf(thing)!, creature: made.serial });
        spent(thing);
      }
      if (state.removal) {
        by.pickThen(
          (picked) => {
            const target = picked?.being;
            const now = stateOf(thing);
            if (!now || !thing.exists) return;
            if (!isWorn(thing) || !thing.holder?.is(by)) return by.tellCliloc(502641); // You must equip this item to use it.
            if (!target) return by.tellCliloc(1046439); // That is not a valid target.
            if (by.distanceTo(target) > RANGE || !by.lineTo(target)) return by.tellCliloc(1046439);
            if (notReady(thing, by, now)) return;
            lift(by, target, now.removal!);
            spent(thing);
          },
          undefined,
          { ground: false, mood: 'helpful' },
        );
      }
    }

    /** What a talisman lifts from someone. */
    function lift(by: Being, target: Being, removal: NonNullable<TalismanState['removal']>): void {
      if (removal === 'curse') {
        target.sound(0xf6);
        target.sound(0x1f7);
        engine.glow(target, 0x3709, 1, 30, 0);
        const afflictions = use<Afflictions>('afflictions');
        afflictions?.liftCurses(target);
        if (target.paralyzed) afflictions?.free(target);
        use<{ liftCurses(who: Being): void }>('necromancy')?.liftCurses(target);
        target.tellCliloc(1072408); // Any curses on you have been lifted
        if (!target.is(by)) by.tellCliloc(1072409); // Your targets curses have been lifted
      } else if (removal === 'damage') {
        target.sound(0x201);
        engine.glow(target, 0x3728, 1, 13, 0);
        const specials = use<{ stopBleeding?(who: Being): boolean; heal(who: Being): void }>(
          'weapon-abilities',
        );
        specials?.stopBleeding?.(target);
        specials?.heal(target);
        target.tellCliloc(1072405); // Your lasting damage effects have been removed!
        if (!target.is(by)) by.tellCliloc(1072406); // Your Targets lasting damage effects have been removed!
      } else {
        target.sound(0x201);
        engine.glow(target, 0x3728, 1, 13, 0);
        const wards = target.wards;
        if (wards.magicReflect > 0 || wards.reactiveArmour > 0 || wards.protection > 0)
          use<Afflictions>('afflictions')?.wardEnded(target);
        // From Age of Shadows the three are resistances the spells lend (and Magic Reflection's pool, from High
        // Seas): those end too, and their icons with them, as Purge Magic takes them (game/magic/mysticism.ts).
        const icons = use<BuffIcons>('buff-icons');
        if (target.resistMod('magic reflection')) {
          use<{ endPool(who: Being): void }>('magic')?.endPool(target);
          target.setResistMod('magic reflection', undefined);
          icons?.hide(target, 'magic reflection');
        }
        if (target.resistMod('reactive armour')) {
          target.setResistMod('reactive armour', undefined);
          icons?.hide(target, 'reactive armor');
        }
        if (target.resistMod('protection')) {
          target.setResistMod('protection', undefined);
          target.setSkillMod('protection', 'Resisting Spells', undefined);
          icons?.hide(target, 'protection', 'arch protection');
        }
        // From Time of Legends, the Barrab and Urali potions too ("Removable by ... Talisman of Ward Removal", Publish 93).
        for (const ward of use<{ purgeable(who: Being): { take(): void }[] }>(
          'eodonian-potions',
        )?.purgeable(target) ?? [])
          ward.take();
        target.tellCliloc(1072402); // Your wards have been removed!
        if (!target.is(by)) by.tellCliloc(1072403); // Your target's wards have been removed!
      }
    }

    /** Put on: bound to its first wearer if it is to be, and if it was recharging, its whole time afresh. */
    function put(thing: Thing, by: Being): void {
      const state = stateOf(thing);
      if (!state) return;
      if (state.blessed && state.owner === undefined && by.isPlayer) {
        state.owner = by.serial;
        state.ownerName = by.name;
        thing.set('blessed', true);
      }
      if (state.chargeTime > 0) {
        state.chargeTime = state.maxChargeTime;
        startTimer(thing);
      }
      save(thing, state);
    }

    /** Taken off: what it called up goes, and its recharging stops where it is. */
    function takenOff(thing: Thing, _by: Being): void {
      const state = stateOf(thing);
      if (!state) return;
      stopTimer(thing);
      if (state.creature !== undefined) {
        const creature = shard.being(state.creature);
        if (creature && !creature.gone) {
          engine.glow(creature, 0x3728, 8, 20, 0);
          engine.soundAt(creature, 0x201);
          use<Pets>('pets')?.dismiss(creature);
        }
        delete state.creature;
        save(thing, state);
      }
    }

    // Only its owner may wear a talisman bound to someone.
    forbid('equip', (by, thing) => {
      const state = stateOf(thing);
      if (!state || state.owner === undefined || state.owner === by.serial || by.isStaff) return;
      return 'You are not the owner.'; // 1010437
    });

    // A talisman worn by someone coming back into the game takes up its recharging where it was.
    onLogin((who) => {
      const worn = wornBy(who);
      const state = worn && stateOf(worn);
      if (worn && state && state.chargeTime > 0) startTimer(worn);
    });

    // ---- what it says of itself ----

    /** What it is called: its own name where it has one, or by what it summons or lifts. */
    function look(thing: Thing): { cliloc: number; args?: string } | undefined {
      const state = stateOf(thing);
      if (!state) return undefined;
      if (thing.data['cliloc'] !== 1071023) return undefined;
      if (state.summoner !== undefined)
        return { cliloc: 1072400, args: `#${SUMMONS[state.summoner]!.cliloc}` }; // Talisman of ~1_name~ Summoning
      if (state.removal) return { cliloc: 1072389, args: `#${1072000 + REMOVALS[state.removal]}` }; // Talisman of ~1_name~
      return undefined;
    }
    const nameLine = (thing: Thing): TooltipLine | undefined => look(thing);

    const foeLine = (cliloc: number, foe: TalismanFoe | undefined): TooltipLine[] =>
      foe && foe.amount > 0 ? [{ cliloc, args: `#${foe.cliloc}\t${foe.amount}` }] : [];

    /** The name of the craft it helps, for its tooltip. */
    const craftLabel = (state: TalismanState): string => {
      const label = state.craft ? TALISMAN_CRAFTS[state.craft]?.label : undefined;
      if (typeof label === 'number') return `#${label}`;
      const index = engine.skillNames().indexOf(label ?? 'Alchemy');
      return `#${1044060 + Math.max(0, index)}`;
    };

    /** Its own lines, after its name: recharging while worn, its killer and protection, its crafting bonuses. */
    function tooltip(thing: Thing): TooltipLine[] {
      const state = stateOf(thing);
      if (!state) return [];
      const lines: TooltipLine[] = [];
      if (state.phasing) lines.push({ cliloc: 1060741, args: String(state.charges) }); // charges: ~1_val~
      if (isWorn(thing) && state.maxChargeTime > 0)
        lines.push(
          state.chargeTime > 0
            ? { cliloc: 1074884, args: String(state.chargeTime) } // Charge time left: ~1_val~
            : { cliloc: 1074883 }, // Fully Charged
        );
      lines.push(...foeLine(1072388, state.killer)); // ~1_NAME~ Killer: +~2_val~%
      lines.push(...foeLine(1072387, state.protection)); // ~1_NAME~ Protection: +~2_val~%
      if (state.exceptional)
        lines.push({ cliloc: 1072395, args: `${craftLabel(state)}\t${state.exceptional}` }); // ~1_NAME~ Exceptional Bonus: ~2_val~%
      if (state.success)
        lines.push({ cliloc: 1072394, args: `${craftLabel(state)}\t${state.success}` }); // ~1_NAME~ Bonus: ~2_val~%
      // Time of Legends' bulk order talismans: their charges, and what they do.
      if (state.failureProtection || state.improvesSpellbook) {
        if (state.charges > 0) lines.push({ cliloc: 1049116, args: String(state.charges) }); // [ Charges: ~1_CHARGES~ ]
        lines.push({ cliloc: state.failureProtection ? 1157213 : 1157212 }); // Crafting Failure Protection
      }
      return lines;
    }

    /** A talisman's slayer, or a weapon's of the talismans' kinds: "mage slayer". */
    function slayerLines(thing: Thing): TooltipLine[] {
      const state = stateOf(thing);
      const own = state?.slayer;
      const weapons = thing.data['talismanSlayer'];
      const lines: TooltipLine[] = [];
      if (own) {
        const slayer = TALISMAN_SLAYERS.get(own);
        if (slayer) lines.push({ cliloc: slayer.cliloc });
        // From Time of Legends, a super slayer of the weapons' (the Enchantress' Cameo's, game/features/shadowguard/items-artifacts.ts).
        else {
          const weapons = SLAYERS.get(own);
          if (weapons) lines.push({ cliloc: weapons.slayer.title });
        }
      }
      if (typeof weapons === 'string') {
        const slayer = TALISMAN_SLAYERS.get(weapons);
        if (slayer) lines.push({ cliloc: slayer.cliloc });
      }
      return lines;
    }

    /** Bound to its first wearer: "Owned by ~1_name~", or by nobody yet. */
    function ownerLine(thing: Thing): TooltipLine | undefined {
      const state = stateOf(thing);
      if (!state?.blessed) return undefined;
      return { cliloc: 1072304, args: state.ownerName ?? 'Nobody' }; // Owned by ~1_name~
    }

    // ---- what it does for its wearer ----

    /** A killer's bonus, once, on the one kind of creature it is a killer of: from Mondain's Legacy on, for a player's blow. */
    function killerBonus(attacker: Being, target: Being): number {
      if (target.isPlayer) return 0;
      const worn = wornBy(attacker);
      const killer = worn ? stateOf(worn)?.killer : undefined;
      return killer && killer.kind === bare(target.kind) ? killer.amount : 0;
    }

    /** A talisman's slayer worn, and a weapon's of the talismans' kinds: each doubles the blow on its creatures. */
    function slayerBonus(attacker: Being, target: Being): number {
      if (target.isPlayer) return 0;
      const kind = bare(target.kind);
      const worn = wornBy(attacker);
      const own = worn ? stateOf(worn)?.slayer : undefined;
      const weapons = attacker.weapon.thing?.data['talismanSlayer'];
      const era = (one: EraKey): boolean => engine.era.atLeast(one);
      if (own && talismanSlays(TALISMAN_SLAYERS.get(own), kind, era)) return 100;
      if (own && !TALISMAN_SLAYERS.has(own) && SLAYERS.get(own)?.slayer.kinds.includes(kind))
        return 100;
      if (typeof weapons === 'string' && talismanSlays(TALISMAN_SLAYERS.get(weapons), kind, era))
        return 100;
      return 0;
    }

    // A protection takes its share off all harm its kind of creature does the wearer.
    adjust('harm', (target, from, damage) => {
      if (!from || from.isPlayer) return;
      const worn = wornBy(target);
      const protection = worn ? stateOf(worn)?.protection : undefined;
      if (!protection || protection.kind !== bare(from.kind)) return;
      return Math.trunc(damage * (1 - protection.amount / 100));
    });

    /** The bonuses to a trade the talisman someone wears gives, in a hundred: to succeed, and to be exceptional. */
    function craftBonus(by: Being, trade: string): { success: number; exceptional: number } {
      const worn = wornBy(by);
      const state = worn ? stateOf(worn) : undefined;
      if (!state?.craft || TALISMAN_CRAFTS[state.craft]?.trade !== trade)
        return { success: 0, exceptional: 0 };
      return { success: state.success ?? 0, exceptional: state.exceptional ?? 0 };
    }

    /** A worn bulk orders' talisman of the trade spends a charge, from Time of Legends; one spent of its last is gone (1157211). */
    function spendCraftCharge(by: Being, trade: string, what: 'failure' | 'spellbook'): boolean {
      if (!engine.era.atLeast('tol')) return false;
      const worn = wornBy(by);
      const state = worn ? stateOf(worn) : undefined;
      if (!worn || !state || state.charges <= 0) return false;
      if (what === 'failure' ? !state.failureProtection : !state.improvesSpellbook) return false;
      if (!state.craft || TALISMAN_CRAFTS[state.craft]?.trade !== trade) return false;
      state.charges -= 1;
      save(worn, state);
      if (what === 'spellbook') {
        by.tellCliloc(1157210); // Your talisman magically improves your spellbook.
        if (state.charges <= 0) {
          by.tellCliloc(1157211); // Your talisman has been destroyed.
          worn.remove();
        }
      }
      return true;
    }

    // ---- for staff ----

    function recharge(thing: Thing): boolean {
      const state = stateOf(thing);
      if (!state) return false;
      stopTimer(thing);
      state.chargeTime = 0;
      state.charges = state.maxCharges;
      save(thing, state);
      return true;
    }

    function describe(thing: Thing): Record<string, unknown> | undefined {
      const state = stateOf(thing);
      if (!state) return undefined;
      const summons =
        state.summoner !== undefined
          ? SUMMONS[state.summoner]!.what.replace(/^summoned /, '')
          : state.totem
            ? 'a skeletal knight or a sheep'
            : undefined;
      return {
        ...(summons ? { summons } : {}),
        ...(state.removal ? { removes: state.removal } : {}),
        charges: state.maxCharges > 0 ? state.charges : null,
        maxCharges: state.maxCharges,
        rechargeSeconds: state.maxChargeTime,
        chargeTimeLeft: state.chargeTime,
        ...(state.slayer ? { slayer: state.slayer } : {}),
        ...(state.killer
          ? { killer: { kind: state.killer.kind, amount: state.killer.amount } }
          : {}),
        ...(state.protection
          ? { protection: { kind: state.protection.kind, amount: state.protection.amount } }
          : {}),
        ...(state.craft
          ? { craft: state.craft, success: state.success ?? 0, exceptional: state.exceptional ?? 0 }
          : {}),
        bound: state.blessed === true,
        ...(state.ownerName ? { owner: state.ownerName } : {}),
      };
    }

    function notes(thing: Thing): string[] {
      const d = describe(thing);
      if (!d) return [];
      const parts = [
        d['summons'] && `summons ${d['summons']}`,
        d['removes'] &&
          `removes ${d['removes'] === 'damage' ? 'lasting damage' : `${d['removes']}s`}`,
        d['charges'] !== null && `${d['charges']} of ${d['maxCharges']} charges`,
        Number(d['rechargeSeconds']) > 0 &&
          (Number(d['chargeTimeLeft']) > 0
            ? `recharging, ${d['chargeTimeLeft']} s left of ${d['rechargeSeconds']}`
            : `charged (${d['rechargeSeconds']} s to recharge)`),
        d['slayer'] && `${d['slayer']} slayer`,
        state(d['killer']) && `${state(d['killer'])} killer`,
        state(d['protection']) && `${state(d['protection'])} protection`,
        Number(d['success']) > 0 && `${d['craft']} +${d['success']}%`,
        Number(d['exceptional']) > 0 && `${d['craft']} exceptional +${d['exceptional']}%`,
        d['bound'] === true && `bound to ${d['owner'] ?? 'its first wearer'}`,
      ].filter((part): part is string => typeof part === 'string' && part !== '');
      return [`talisman${parts.length > 0 ? `: ${parts.join(', ')}` : ''}`];
    }
    const state = (foe: unknown): string | undefined =>
      foe && typeof foe === 'object'
        ? `${(foe as TalismanFoe).kind} +${(foe as TalismanFoe).amount}%`
        : undefined;

    provide('talismans', {
      random,
      dress,
      use: use_,
      put,
      takenOff,
      look,
      nameLine,
      tooltip,
      slayerLines,
      ownerLine,
      stateOf,
      wornBy,
      killerBonus,
      slayerBonus,
      craftBonus,
      spendCraftCharge,
      recharge,
      describe,
      notes,
    } satisfies Talismans);
  },
  {
    about:
      "Talismans, from Mondain's Legacy on: summoners and the talismans that lift wards, lasting harm or curses, with their charges and recharging; killers, protections, slayers and crafting bonuses.",
    since: 'ml',
  },
);
