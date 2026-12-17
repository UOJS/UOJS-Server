import { system, type Being, type Creature, type Thing } from '@uojs/server/scripting';
import {
  BLOOD_SHARES,
  BOSS_SKILLS,
  DOOM_RECIPES,
  GARGISH_FORMS,
  PRIZED_BUDGET,
  PRIZED_LEAST_POWER,
  PRIZED_TRIES,
  TER_MUR,
  TOL_REWARDS,
  VRULKAX_SPEAKS,
  VRULKAX_SPOTS,
  type Reward,
} from './_rework.ts';
import { DOOM_ARTIFACTS } from './_artifacts.ts';
import type { LootRevamp } from '../../items/loot-revamp.ts';

/**
 * Dungeon Doom as Time of Legends' Publish 96 reworked it, from that era on
 * (the numbers and their sources are in _rework.ts):
 *
 * - **The Gauntlet's rewards.** Doom (index.ts) still counts a player's points
 *   toward a reward from each boss they fought, by its fame and their luck;
 *   won, the reward is one of fifteen, each as likely: one of eight old
 *   artifacts, one of the four new ones, a recipe scroll of one of the four
 *   new crafts, one of the other twenty-five old artifacts, or a Prized
 *   magic item of the random item generator, a Lesser Artifact or better
 *   with no other drawback. Into the pack, the bank, or at their feet.
 * - **The blood of the Dark Father.** Whoever was busiest with him (harm
 *   done him, harm taken from him, and healing of those fighting him, the
 *   engine's `onHeal`) is given five, the next three and the third two, into
 *   the pack or the bank.
 * - **The bosses' skills.** The impaler, flesh renderer, shadow knight,
 *   abysmal horror and Dark Father are made with Necromancy and the rest
 *   (their moves are in game/creatures/_creature-moves.ts).
 * - **Vrulkax**, who stands in the Royal City's crafting plaza while Ter Mur
 *   is open, makes the britches of warding, gloves of feudal grip, cuffs of
 *   the archmage and Bow of the Infinite Swarm handed him, if at their full
 *   255 durability, into the gargish britches, the Kilt of Feudal Vise, the
 *   gargish cuffs and the Glaive of the Infinite Swarm, with every property
 *   they had (1157368 for a worn one, 1157365 for anything else); and says
 *   so to whoever comes near (1157369).
 *
 * Kept in the system's store (Vrulkax's serial, what has been given);
 * offered as "doom-rework". Events: `doom.artifact` (with `reward`),
 * `doom.blood`, `doom.converted`.
 */

interface MagicItems {
  make(
    into: Thing,
    magic: { properties: number; intensity: readonly [number, number] },
    killer?: Being,
  ): Thing | undefined;
}

export interface DoomRework {
  /** Whether the rework holds in the world's era. */
  active(): boolean;
  /** A reward of the Gauntlet won: given, and what it was. One of the fifteen may be asked for by its place. */
  reward(who: Being, pick?: number): { reward: string; serial?: number } | undefined;
  /** How things stand, for staff. */
  status(): DoomReworkStatus;
  /** Staff: Vrulkax put in his place now, if he can stand there. */
  placeVrulkax(): boolean;
}
export interface DoomReworkStatus {
  active: boolean;
  rewards: string[];
  given: Record<string, number>;
  blood: number;
  vrulkax: { standing: boolean; serial?: number; at?: { x: number; y: number; z: number } };
  converted: number;
}

const random = (n: number): number => Math.floor(Math.random() * n);
const between = (low: number, high: number): number => low + random(high - low + 1);
const bare = (kind: string | undefined): string => (kind ?? '').replace(/ /g, '');
const NAME_OF = new Map(DOOM_ARTIFACTS.map((one) => [one.key, one]));

export const rewardName = (one: Reward): string =>
  one.kind === 'artifact'
    ? one.keys.length === 1
      ? one.keys[0]!
      : 'a legacy doom artifact'
    : one.kind === 'recipe'
      ? 'a doom recipe scroll'
      : 'a prized item';

export default system(
  'doom-rework',
  ({
    engine,
    shard,
    store,
    provide,
    use,
    every,
    after,
    onDeath,
    onHurt,
    onHeal,
    onSpawn,
    onGive,
    onArrive,
  }) => {
    const active = (): boolean => engine.era.atLeast('tol');
    const terMurOpen = (): boolean => engine.maps().some((map) => map.id === TER_MUR && map.open);
    const count = (key: string, by = 1): void => {
      const given = store.get<Record<string, number>>('given') ?? {};
      store.set('given', { ...given, [key]: (given[key] ?? 0) + by });
    };

    // ---- the Gauntlet's rewards ------------------------------------------------------------

    /** Puts a thing made in the pack, or the bank, or at their feet, with the words for where. */
    function bestow(who: Being, made: Thing | undefined, into: 'pack' | 'bank' | 'ground'): void {
      if (!made) return;
      who.sound(0x5b4);
      who.tellCliloc(1062317); // For your valor in combating the fallen beast, a special artifact has been bestowed on you.
      if (into === 'bank') who.tellCliloc(1079730); // The item has been placed into your bank box.
      if (into === 'ground') who.tellCliloc(1072523); // You find an artifact, but your backpack and bank are too full to hold it.
    }
    function giveKind(
      who: Being,
      kind: string,
      graphic: number,
    ): { made?: Thing; into: 'pack' | 'bank' | 'ground' } {
      const inPack = who.give(kind, 1);
      if (inPack) return { made: inPack, into: 'pack' };
      if (who.bankBox.fits(graphic, 1)) return { made: who.bankBox.add(kind, 1), into: 'bank' };
      return { made: who.drop(kind, 1), into: 'ground' };
    }

    /** The Prized item: a thing of the random item generator, at least a Lesser Artifact, Prized and with no other drawback. */
    function prized(who: Being): { made?: Thing; into: 'pack' | 'bank' | 'ground' } {
      const magic = use<MagicItems>('magic-items');
      const revamp = use<LootRevamp>('loot-revamp');
      if (!magic || !revamp) return { into: 'pack' };
      const kinds = { properties: 5, intensity: [50, 100] as const };
      let into: 'pack' | 'bank' | 'ground' = 'pack';
      let made = who.pack?.fits(0x1f09, 1) ? magic.make(who.pack, kinds, who) : undefined;
      if (!made && who.bankBox.fits(0x1f09, 1)) {
        made = magic.make(who.bankBox, kinds, who);
        into = 'bank';
      }
      if (!made && who.pack) {
        made = magic.make(who.pack, kinds, who);
        if (made) {
          made.place({ map: who.map, x: who.x, y: who.y, z: who.z });
          into = 'ground';
        }
      }
      if (!made) return { into };
      let item: Thing = made;
      const budget = between(PRIZED_BUDGET[0], PRIZED_BUDGET[1]);
      // Asked again until it is strong enough; a thing the generator does not work, or that stays weak, is made anew.
      // A Prized reward is always a Lesser Artifact or better: past the usual tries it is still asked again, only giving up (on a generator that cannot make one at all) after many more.
      for (let tries = 0; tries < PRIZED_TRIES * 20; tries++) {
        revamp.clear(item);
        revamp.generate(item, { budget, luck: revamp.luckOf(who), exact: true, noDrawback: true });
        const power = item.data['itemPower'];
        if (Number(power ?? 0) >= PRIZED_LEAST_POWER) break;
        if (power !== undefined && tries % 8 !== 7) continue;
        const holder: Thing | undefined = item.container;
        const spot = holder ? undefined : item.spot;
        const next: Thing | undefined =
          holder || who.pack ? magic.make(holder ?? who.pack!, kinds, who) : undefined;
        if (!next) continue;
        if (spot) next.place({ map: item.map ?? who.map, ...spot });
        item.remove();
        item = next;
      }
      revamp.setDrawback(item, 'prized');
      return { made: item, into };
    }

    function reward(who: Being, pick?: number): { reward: string; serial?: number } | undefined {
      if (!active()) return undefined;
      const one = TOL_REWARDS[pick ?? random(TOL_REWARDS.length)];
      if (!one) return undefined;
      let given: { made?: Thing; into: 'pack' | 'bank' | 'ground' };
      let name: string;
      if (one.kind === 'artifact') {
        name = one.keys[random(one.keys.length)]!;
        const graphic = NAME_OF.get(name)?.graphic ?? engine.named(name)?.graphic ?? 0x1f09;
        given = giveKind(who, name, graphic);
      } else if (one.kind === 'recipe') {
        const id = DOOM_RECIPES[random(DOOM_RECIPES.length)]!;
        name = `recipe ${id}`;
        given = giveKind(who, 'recipe scroll', 0x2831);
        given.made?.set('recipe', id);
      } else {
        name = 'prized';
        given = prized(who);
      }
      if (!given.made) return undefined;
      bestow(who, given.made, given.into);
      count(rewardName(one));
      engine.announce('doom.artifact', {
        ...engine.describe(who),
        artifact: name,
        reward: rewardName(one),
        serial: given.made.serial,
        where: given.into,
      });
      return { reward: name, serial: given.made.serial };
    }

    // ---- the blood of the Dark Father ------------------------------------------------------

    /** How busy each was with a Dark Father: harm done him and taken from him and healing of his foes, by his serial, then by theirs. */
    const busy = new Map<number, Map<number, number>>();
    const owner = (who: Being | undefined): Being | undefined => who?.master ?? who;
    /** Each Dark Father's hit points when last hurt: what the blow that kills him takes. */
    const lastHits = new Map<number, number>();
    function harmedOne(who: Being, by: Being | undefined, amount: number): void {
      if (!active() || amount <= 0) return;
      const dark =
        bare(who.kind) === 'demonknight' ? who : bare(by?.kind) === 'demonknight' ? by : undefined;
      if (!dark || dark.isPlayer) return;
      const other = owner(dark.is(who) ? by : who);
      if (!other?.isPlayer) return;
      const tally = busy.get(dark.serial) ?? new Map<number, number>();
      busy.set(dark.serial, tally);
      tally.set(other.serial, (tally.get(other.serial) ?? 0) + amount);
    }
    onHurt((who, by, amount) => {
      harmedOne(who, by, amount);
      if (!who.isPlayer && bare(who.kind) === 'demonknight') lastHits.set(who.serial, who.hits);
    });
    // And healing: what a player mends of one in a Dark Father's fight (on his list) counts as theirs.
    onHeal((who, by, amount) => {
      const healer = owner(by);
      if (!active() || amount <= 0 || !healer?.isPlayer) return;
      const patient = owner(who);
      for (const tally of busy.values())
        if (patient && tally.has(patient.serial))
          tally.set(healer.serial, (tally.get(healer.serial) ?? 0) + amount);
    });

    onDeath((victim, killer) => {
      if (bare(victim.kind) !== 'demonknight' || victim.isPlayer) return;
      // The killing blow is not told as harm: it is harm done all the same, what he had left when last hurt.
      harmedOne(
        victim,
        killer,
        use<{ killingBlow(victim: Being): number | undefined }>('combat')?.killingBlow(victim) ??
          lastHits.get(victim.serial) ??
          victim.hitsMax,
      );
      lastHits.delete(victim.serial);
      const tally = busy.get(victim.serial) ?? new Map<number, number>();
      busy.delete(victim.serial);
      // Its striker is on the list, though the blow took nothing (or the fight is not on).
      const last = owner(killer);
      if (last?.isPlayer && !tally.has(last.serial)) tally.set(last.serial, 0);
      if (!active() || tally.size === 0) return;
      const top = [...tally.entries()].sort((a, b) => b[1] - a[1]).slice(0, BLOOD_SHARES.length);
      top.forEach(([serial], i) => {
        const who = shard.being(serial);
        const amount = BLOOD_SHARES[i]!;
        if (!who) return;
        const blood =
          who.give('blood of the dark father', amount) ??
          who.bankBox.add('blood of the dark father', amount);
        if (!blood) return;
        count('blood', amount);
        engine.announce('doom.blood', { ...engine.describe(who), amount, place: i + 1 });
      });
    });

    // ---- the bosses ------------------------------------------------------------------------

    onSpawn((creature: Creature) => {
      if (!active()) return;
      const skills = BOSS_SKILLS[bare(creature.kind)];
      if (!skills) return;
      for (const [skill, value] of Object.entries(skills))
        creature.setSkill(
          skill,
          typeof value === 'number' ? value : between(value[0] * 10, value[1] * 10) / 10,
        );
    });

    // ---- Vrulkax ---------------------------------------------------------------------------

    /** Vrulkax, by the serial kept, if that is still him: he is kept through a restart, but a serial kept from a start before creatures were kept may since be another's. */
    const vrulkax = (): Being | undefined => {
      const one = shard.creature(
        store.get<number>('vrulkax'),
        'vrulkax',
        store.get<number>('vrulkaxRun'),
      );
      return one && !one.dead ? one : undefined;
    };
    function placeVrulkax(): boolean {
      if (!active() || !terMurOpen()) return false;
      if (vrulkax()) return true;
      // The first of his spots he may stand on; where the map says of none (no map files), the first.
      const spots = VRULKAX_SPOTS.map(([x, y, z]) => ({ map: TER_MUR, x, y, z }));
      const fit = spots
        .map((at) => ({ ...at, z: engine.standableZ(at) }))
        .find((at) => at.z !== undefined);
      const made = shard.spawn('vrulkax', fit ? { ...fit, z: fit.z! } : spots[0]!);
      if (!made) return false;
      store.set('vrulkax', made.serial);
      store.set('vrulkaxRun', engine.run);
      return true;
    }
    after(0, () => void placeVrulkax());
    every(60, () => {
      const one = vrulkax();
      if (!active() || !terMurOpen()) {
        if (one) engine.remove(one);
        store.delete('vrulkax');
        store.delete('vrulkaxRun');
        return;
      }
      if (!one) placeVrulkax();
    });

    let spokeAt = 0;
    onArrive((who) => {
      const one = vrulkax();
      if (!one || !who.isPlayer || who.map !== one.map || who.distanceTo(one) > 5) return;
      if (engine.now() < spokeAt) return;
      spokeAt = engine.now() + VRULKAX_SPEAKS;
      who.tellCliloc(1157369, one); // I am the Exalted Artificer. Hand me select human artifacts to convert them for gargoyle use.
    });

    onGive((giver, receiver, thing) => {
      if (receiver.kind !== 'vrulkax') return undefined;
      const form = GARGISH_FORMS.find((one) => one.from === thing.kind);
      if (!form || !active()) {
        giver.tellCliloc(1157365, receiver); // I'm sorry, I cannot accept this item.
        return false;
      }
      if (Number(thing.data['hits'] ?? 0) < 255 || Number(thing.data['maxHits'] ?? 0) < 255) {
        giver.tellCliloc(1157368, receiver); // I can only work with artifacts that are in pristine condition.
        return false;
      }
      const made = giver.give(form.key, 1);
      if (!made) return false;
      // What it had it keeps: its eater, its maker's marks; its name and look are the gargoyles'.
      for (const [key, value] of Object.entries(thing.data))
        if (key !== 'cliloc') made.set(key, value);
      made.set('cliloc', form.cliloc);
      made.setHue(thing.hue);
      count('converted');
      engine.announce('doom.converted', {
        ...engine.describe(giver),
        from: thing.kind,
        to: form.key,
        serial: made.serial,
      });
      thing.consume(1);
      return true;
    });

    // ---- for staff -------------------------------------------------------------------------

    const status = (): DoomReworkStatus => {
      const given = store.get<Record<string, number>>('given') ?? {};
      const one = vrulkax();
      return {
        active: active(),
        rewards: TOL_REWARDS.map(rewardName),
        given: Object.fromEntries(
          Object.entries(given).filter(([key]) => key !== 'blood' && key !== 'converted'),
        ),
        blood: given['blood'] ?? 0,
        vrulkax: one
          ? { standing: true, serial: one.serial, at: { x: one.x, y: one.y, z: one.z } }
          : { standing: false },
        converted: given['converted'] ?? 0,
      };
    };

    /** Staff's actions (the panel and the API): a reward given a player now (`serial`, and `pick`, one of the fifteen by its place, or at random), Vrulkax placed. */
    function staff(action: string, body: Record<string, unknown>): string | { error: string } {
      if (!active()) return { error: "Doom's rework is Time of Legends' (Publish 96)." };
      if (action === 'vrulkax')
        return placeVrulkax()
          ? "Vrulkax stands in the Royal City's crafting plaza."
          : { error: 'Vrulkax could not be placed: Ter Mur is not open.' };
      if (action === 'reward') {
        const who = typeof body['serial'] === 'number' ? shard.being(body['serial']) : undefined;
        if (!who?.isPlayer) return { error: 'There is no such player in the game.' };
        const pick = typeof body['pick'] === 'number' ? body['pick'] : undefined;
        if (
          pick !== undefined &&
          (!Number.isInteger(pick) || pick < 0 || pick >= TOL_REWARDS.length)
        )
          return { error: `The pick is one of the fifteen, 0 to ${TOL_REWARDS.length - 1}.` };
        const given = reward(who, pick);
        return given ? `Gave ${who.name} ${given.reward}.` : { error: 'Nothing could be given.' };
      }
      return { error: 'Say the action: reward or vrulkax.' };
    }

    provide('doom-rework', {
      active,
      reward,
      status,
      placeVrulkax,
      staff,
    } satisfies DoomRework & Record<string, unknown>);
  },
  {
    about:
      "Time of Legends' Doom rework (Publish 96): the Gauntlet's fifteen equal rewards, the new artifacts and recipes, the blood of the Dark Father, the bosses' new skills, and Vrulkax's gargish conversions.",
    since: 'tol',
  },
);
