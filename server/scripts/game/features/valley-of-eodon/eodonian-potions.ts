import { client, system, type Being, type Spot, type Thing } from '@uojs/server/scripting';
import {
  BONUS_SECONDS,
  KURAK_MULTIPLIER,
  KURAK_SECONDS,
  POTIONS,
  RESIST_SECONDS,
  SURGE_SECONDS,
  TER_MUR,
  VILLAGES,
  inPits,
  within,
  type EodonianPotion,
  type PotionKey,
} from '../myrmidex-threat/_data.ts';
import type { MyrmidexThreat } from '../myrmidex-threat/index.ts';
import { hideBuffs, type BuffIcons, type BuffKind } from '../../combat/_buff-icons.ts';

/**
 * The Eodonian potions, from Time of Legends' Publish 93 (31 May 2016), made
 * by an alchemist from recipes 900 to 905 (features/myrmidex-threat/items.ts), each
 * with "a 20 minute cooldown" (but the Kurak's: "No cooldown"), none in a
 * potion keg, and "effects are removed on death". Drunk from the pack or a
 * step away, with a hand free, as any potion; another of the same is not
 * drunk while one's effect lasts ("You are already under a similar
 * effect."). Each shows its buff icon while it lasts:
 *
 * - Barrab Hemolymph Concentrate: "+100 HP regeneration for 10 seconds and
 *   +10 HP increase for 5 minutes"; not while poisoned (1156868), mortally
 *   wounded (1156869) or Confident (1156873), and while its regeneration
 *   lasts Confidence may not be used. Purge Magic or a talisman of Ward Removal takes it.
 * - Jukari Burn Poultice: +10% fire resistance for ten minutes, +10 stamina
 *   for five.
 * - Kurak Ambusher's Essence: three times the harm ("+200% damage") to the
 *   enemies of one's side in the Myrmidex Pits, for ten minutes; drunk
 *   again whenever, its time begun afresh.
 * - Barako Draft of Might: +10% physical and +5% cold resistance for ten
 *   minutes.
 * - Urali Trance Tonic: "+10 mana per second for 10 seconds and +10 Mana
 *   Increase for 5 minutes", and "Faster Casting is treated as the
 *   Protection spell while active": two steps fewer while its icon shows.
 *   Purge Magic or a talisman of Ward Removal takes it.
 * - Sakkhra Prophylaxis: +10% poison and +5% energy resistance for ten
 *   minutes.
 *
 * What they are made of grows in the Valley: lava berry bushes about the
 * Jukari village, river moss about the Urali's and corn stalks in the
 * Sakkhra's fields, each picked bare and growing again elsewhere in the
 * village five to ten minutes later (twelve of each at a time).
 *
 * Fixed from the reference server: its Barako draft gave the physical
 * resistance twice and the cold not at all; its regeneration and mana lasted
 * ten minutes, not the publish's ten seconds.
 *
 * Offered as "eodonian-potions": `drink`, `picked`, `effectsOf`,
 * `purgeable`, `kurakFor`. Told: `eodonian-potions.drunk`.
 */

export interface EodonianPotions {
  drink(by: Being, thing: Thing): void;
  /** A plant of the Valley picked bare (features/myrmidex-threat/items.ts). */
  picked(plant: Thing): void;
  /** The effects someone is under, with the seconds left of each. */
  effectsOf(who: Being): { key: PotionKey; seconds: number }[];
  /** What Purge Magic or a talisman of Ward Removal may take of them (game/magic/mysticism.ts and game/items/talismans.ts ask). */
  purgeable(who: Being): { name: string; take: () => void }[];
  /** Whether someone strikes with the Kurak's essence. */
  kurakFor(who: Being): boolean;
  /** Lays the Valley's plants where none grow: how many. */
  plant(): number;
  status(): { plants: Record<string, number>; drinking: number };
}

/** Each potion's buff icon (game/combat/_buff-icons.ts). */
const ICON_OF: Readonly<Record<PotionKey, BuffKind>> = {
  barrab: 'barrab hemolymph concentrate',
  jukari: 'jukari burn poultice',
  kurak: 'kurak ambushers essence',
  barako: 'barako draft of might',
  urali: 'urali trance tonic',
  sakkhra: 'sakkhra prophylaxis',
};

const BOTTLE = 0x0f0e;
const DRINK_SOUND = 0x031;
/** The plants of the potions: what each is, where it grows, how many at once. */
const PLANTS: readonly { kind: string; tribe: string; count: number }[] = [
  { kind: 'lava berry bush', tribe: 'Jukari', count: 12 },
  { kind: 'river moss patch', tribe: 'Urali', count: 12 },
  { kind: 'sakkhra corn stalk', tribe: 'Sakkhra', count: 12 },
];
const REGROW: readonly [number, number] = [5 * 60, 10 * 60];

const random = (low: number, high: number): number =>
  low + Math.floor(Math.random() * (high - low + 1));

export default system(
  'eodonian-potions',
  ({ engine, shard, store, provide, use, after, every, onDeath, onLogout, forbid, adjust }) => {
    const tol = (): boolean => engine.era.atLeast('tol');
    const now = (): number => engine.now();
    const byKind = new Map(POTIONS.map((potion) => [potion.kind, potion]));
    /** Each drinker's effects, by serial: the potion and when it ends; and what calls off its endings. */
    const effects = new Map<number, Map<PotionKey, { until: number; cancel: (() => void)[] }>>();

    const refresh = (who: Being): void =>
      use<{ refresh(who: Being): void }>('item-properties')?.refresh(who);

    function hasFreeHand(who: Being): boolean {
      const worn = who.worn();
      const one = worn.find(({ layer }) => layer === client.layers.oneHanded)?.thing;
      const two = worn.find(({ layer }) => layer === client.layers.twoHanded)?.thing;
      const balanced =
        Number((two?.data['properties'] as Record<string, unknown> | undefined)?.['balanced']) > 0;
      if (two?.arms?.weapon) return balanced;
      return !one || !two;
    }

    const under = (who: Being, key: PotionKey): boolean =>
      (effects.get(who.serial)?.get(key)?.until ?? 0) > now();

    /** Ends one effect: its laid properties, resistances and icon. */
    function end(who: Being, key: PotionKey): void {
      const mine = effects.get(who.serial);
      const kept = mine?.get(key);
      if (!kept) return;
      for (const cancel of kept.cancel) cancel();
      mine!.delete(key);
      if (mine!.size === 0) effects.delete(who.serial);
      delete who.data[`laid eodonian ${key}`];
      delete who.data[`laid eodonian ${key} surge`];
      who.setResistMod(`eodonian ${key}`, undefined);
      const icons = use<BuffIcons>('buff-icons');
      if (icons) icons.hide(who, ICON_OF[key]);
      else hideBuffs(who, ICON_OF[key]);
      refresh(who);
    }

    /** Lays properties on someone for so many seconds. */
    function lay(
      who: Being,
      key: PotionKey,
      name: string,
      properties: Record<string, number>,
      seconds: number,
    ): () => void {
      who.data[name] = properties;
      refresh(who);
      return after(seconds, () => {
        if (who.data[name] !== properties) return;
        delete who.data[name];
        refresh(who);
        void key;
      });
    }

    function begin(who: Being, potion: EodonianPotion): void {
      const key = potion.key;
      if (under(who, key)) end(who, key);
      const seconds = key === 'kurak' ? KURAK_SECONDS : potion.cooldown;
      const cancel: (() => void)[] = [];
      let mine = effects.get(who.serial);
      if (!mine) effects.set(who.serial, (mine = new Map()));
      mine.set(key, { until: now() + seconds, cancel });
      // Its icon for as long as it lasts, filled with its figures.
      use<BuffIcons>('buff-icons')?.show(who, ICON_OF[key], {
        seconds,
        args: potion.args.split('\t'),
      });
      const resists = (change: Record<string, number>): void => {
        who.setResistMod(`eodonian ${key}`, change);
        cancel.push(after(RESIST_SECONDS, () => who.setResistMod(`eodonian ${key}`, undefined)));
      };
      if (key === 'barrab') {
        cancel.push(lay(who, key, `laid eodonian ${key}`, { hitsBonus: 10 }, BONUS_SECONDS));
        cancel.push(lay(who, key, `laid eodonian ${key} surge`, { regenHits: 100 }, SURGE_SECONDS));
      } else if (key === 'jukari') {
        resists({ fire: 10 });
        cancel.push(lay(who, key, `laid eodonian ${key}`, { stamBonus: 10 }, BONUS_SECONDS));
      } else if (key === 'barako') resists({ physical: 10, cold: 5 });
      else if (key === 'sakkhra') resists({ poison: 10, energy: 5 });
      else if (key === 'urali') {
        cancel.push(lay(who, key, `laid eodonian ${key}`, { manaBonus: 10 }, BONUS_SECONDS));
        // Its casting as under Protection lasts while its icon shows (game/magic/magic.ts reads it).
        who.data[`laid eodonian ${key} surge`] = { protectedCasting: 1 };
        for (let i = 1; i <= SURGE_SECONDS; i++)
          cancel.push(
            after(i, () => {
              if (!who.dead && !who.gone) who.setMana(Math.min(who.manaMax, who.mana + 10));
            }),
          );
      }
      cancel.push(after(seconds, () => end(who, key)));
    }

    function drink(by: Being, thing: Thing): void {
      const potion = byKind.get(thing.kind ?? '');
      if (!potion || by.dead || !tol()) return;
      const carried = thing.holder?.is(by) === true;
      const spot = thing.spot;
      if (!carried && (!spot || by.map !== thing.map || by.distanceTo(spot) > 1))
        return by.tellCliloc(502138); // That is too far away for you to use
      if (!hasFreeHand(by)) return by.tellCliloc(502172); // You must have a free hand to drink a potion.
      if (potion.key === 'barrab') {
        if (use<{ wounded(who: Being): boolean }>('weapon-abilities')?.wounded(by) === true)
          return by.tellCliloc(1156869); // You may not use this with a mortal wound!
        if (by.poisonLevel !== undefined) return by.tellCliloc(1156868); // You may not use this while poisoned!
        if (use<{ stances(who: Being): { confident: boolean } }>('moves')?.stances(by).confident)
          return by.tellCliloc(1156873); // You may not use this while under the effects of confidence!
      }
      if (potion.key !== 'kurak' && under(by, potion.key)) return by.tellCliloc(502173); // You are already under a similar effect.
      by.effect(0x375a, { speed: 10, duration: 15 });
      by.sound(0x1e7);
      by.reveal();
      by.sound(DRINK_SOUND);
      if (by.body >= 400 && !by.worn().some(({ layer }) => layer === client.layers.mount))
        by.animate(34, 5);
      thing.consume(1);
      by.give(BOTTLE, 1);
      begin(by, potion);
      engine.announce('eodonian-potions.drunk', { ...engine.describe(by), potion: potion.key });
    }

    function effectsOf(who: Being): { key: PotionKey; seconds: number }[] {
      return [...(effects.get(who.serial) ?? [])]
        .filter(([, kept]) => kept.until > now())
        .map(([key, kept]) => ({ key, seconds: Math.ceil(kept.until - now()) }));
    }

    function purgeable(who: Being): { name: string; take: () => void }[] {
      return (['barrab', 'urali'] as const)
        .filter((key) => under(who, key))
        .map((key) => ({
          name: key === 'barrab' ? 'Barrab Hemolymph Concentrate' : 'Urali Trance Tonic',
          take: () => end(who, key),
        }));
    }

    const kurakFor = (who: Being): boolean => under(who, 'kurak');

    // "Cannot be used with Confidence, and Confidence cannot be used during its regeneration effect."
    forbid('cast', (caster, spell) =>
      spell === 'Confidence' && caster.data['laid eodonian barrab surge'] !== undefined
        ? 'You may not use this while under the effects of the Barrab Hemolymph Concentrate.'
        : undefined,
    );

    // The Kurak's essence: three times the harm done to the other side's creatures in the pits.
    adjust('harm', (target, from, damage) => {
      if (!from || target.isPlayer || !tol() || !inPits(target)) return undefined;
      const striker = from.isPlayer ? from : undefined;
      if (!striker || !kurakFor(striker)) return undefined;
      if (use<MyrmidexThreat>('myrmidex-threat')?.enemies(target, striker) !== true)
        return undefined;
      if (damage > 0) target.effect(0x37b9, { speed: 10, duration: 5 });
      return damage * KURAK_MULTIPLIER;
    });

    // Effects are removed on death, and do not outlast a visit.
    const endAll = (who: Being): void => {
      for (const key of [...(effects.get(who.serial)?.keys() ?? [])]) end(who, key);
    };
    onDeath((victim) => {
      if (victim.isPlayer) endAll(victim);
    });
    onLogout(({ serial }) => {
      const who = shard.being(serial);
      if (who) endAll(who);
      else effects.delete(serial);
    });

    // ---- the plants -------------------------------------------------------------------------

    const planted = (): Record<string, number[]> =>
      store.get<Record<string, number[]>>('plants') ?? {};
    function sow(kind: string, tribe: string): Thing | undefined {
      const village = VILLAGES.find((one) => one.tribe === tribe);
      if (!village) return undefined;
      for (let tries = 0; tries < 30; tries++) {
        const rect = village.rects[random(0, village.rects.length - 1)]!;
        const x = rect[0] + random(0, rect[2] - 1),
          y = rect[1] + random(0, rect[3] - 1);
        const z = engine.standableZ({ map: TER_MUR, x, y });
        if (z === undefined || engine.houseAt({ map: TER_MUR, x, y }) || !within(rect, { x, y }))
          continue;
        const at: Required<Spot> = { map: TER_MUR, x, y, z };
        if (shard.at(at).length > 0) continue;
        const plant = shard.create(kind, at);
        if (!plant) return undefined;
        plant.place(at);
        plant.setFixed(true);
        if (kind === 'lava berry bush' && Math.random() < 0.5) engine.setGraphic(plant, 0xdc5);
        return plant;
      }
      return undefined;
    }
    function plant(): number {
      if (!tol() || !engine.maps().some((map) => map.id === TER_MUR && map.open)) return 0;
      const kept = planted();
      let laid = 0;
      for (const { kind, tribe, count } of PLANTS) {
        const list = (kept[kind] ?? []).filter((serial) => shard.thing(serial)?.exists);
        while (list.length < count) {
          const made = sow(kind, tribe);
          if (!made) break;
          list.push(made.serial);
          laid++;
        }
        kept[kind] = list;
      }
      store.set('plants', kept);
      return laid;
    }
    function picked(plant: Thing): void {
      // A corn stalk has ears left, or is bare.
      if (plant.kind === 'sakkhra corn stalk') {
        const ears = Number(plant.data['ears'] ?? 1) - 1;
        if (ears > 0) return plant.set('ears', ears);
      }
      const kind = plant.kind ?? '';
      plant.remove();
      const kept = planted();
      kept[kind] = (kept[kind] ?? []).filter((serial) => serial !== plant.serial);
      store.set('plants', kept);
      const one = PLANTS.find((entry) => entry.kind === kind);
      if (!one) return;
      after(random(REGROW[0], REGROW[1]), () => {
        const standing = (planted()[kind] ?? []).filter((s) => shard.thing(s)?.exists).length;
        if (standing >= one.count) return;
        const made = sow(one.kind, one.tribe);
        if (!made) return;
        const now = planted();
        now[kind] = [...(now[kind] ?? []), made.serial];
        store.set('plants', now);
      });
    }
    every(600, () => void plant());
    after(0, () => void plant());

    provide('eodonian-potions', {
      drink,
      picked,
      effectsOf,
      purgeable,
      kurakFor,
      plant,
      status: () => ({
        plants: Object.fromEntries(
          PLANTS.map(({ kind }) => [
            kind,
            (planted()[kind] ?? []).filter((s) => shard.thing(s)?.exists).length,
          ]),
        ),
        drinking: effects.size,
      }),
    } satisfies EodonianPotions);
  },
  {
    about:
      "The Eodonian potions of Time of Legends' Myrmidex Threat: what each of the six does and how long, and the Valley's plants they are made of.",
    since: 'tol',
  },
);
