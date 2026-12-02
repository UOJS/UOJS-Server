import { system, type Being, type Creature } from '@uojs/server/scripting';
import {
  KIN_RANGE,
  TRIBES,
  TRIBESMEN,
  TRIBE_POISON_IMMUNE,
  WAR_CRY,
  WAR_CRY_HUE,
  YELL_WAIT,
  tribeOf,
  type Tribe,
} from './_tribes.ts';

/**
 * The tribes of the Valley of Eodon, from Time of Legends (Publish 90, 8
 * October 2015): the Jukari, Kurak, Barrab, Barako, Urali and Sakkhra, whose
 * warriors, shamans and chieftains are features/valley-of-eodon/people.ts.
 * What this system does:
 *
 * - Kin. Whoever does one of them harm (a blow swung, a harmful spell),
 *   every other of its tribe within ten tiles who is fighting nobody joins
 *   in against them, crying "Ahhhh-OOOO! Ahhh-OOOO!" (1156584) as it does,
 *   each no more than once in three to six minutes. The tribes are not at
 *   war with one another: kin are only of one's own tribe. From the
 *   Myrmidex Threat (Publish 93) the Barrab are of the Myrmidex's side and
 *   the rest of the Eodonians', and each goes for the other side's
 *   (game/features/myrmidex-threat/index.ts).
 * - The Barrab shrug off poison up to deadly, where the rest of their
 *   tribesmen's kind do not.
 *
 * Offered as "eodon-tribes": `tribeOf(being)`, `poisonImmune(being)` (asked
 * by game/combat/afflictions.ts), `status()`. Told: `eodon-tribes.kin` (who joined whom
 * against whom).
 */

export interface EodonTribes {
  /** The tribe one of the tribesmen is of; nothing for anyone else. */
  tribeOf(who: Being): Tribe | undefined;
  /** The strongest poison that does nothing to someone for their tribe's sake, from 0 to 4: the Barrab's deadly. */
  poisonImmune(who: Being): number | undefined;
  status(): EodonTribesStatus;
}

export interface EodonTribesStatus {
  tribes: readonly Tribe[];
  /** How many of each tribe are in the world, by rank. */
  people: Record<Tribe, { warriors: number; shamans: number; chieftains: number }>;
  /** How often kin have joined a fight since the server started. */
  calls: number;
}

const isTribesman = (who: Being): boolean => !who.isPlayer && TRIBESMEN.includes(who.kind);

export default system(
  'eodon-tribes',
  ({ engine, shard, provide, onHarm }) => {
    const tol = (): boolean => engine.era.atLeast('tol');
    const random = (low: number, high: number): number =>
      low + Math.floor(Math.random() * (high - low + 1));
    let calls = 0;

    function tribeOfBeing(who: Being): Tribe | undefined {
      if (!isTribesman(who)) return undefined;
      return tribeOf(who.data['tribe']) ?? TRIBES.find((one) => who.name.includes(` ${one} `));
    }

    // Kin join a fight against whoever does one of them harm.
    onHarm((attacker, target) => {
      if (!tol() || !isTribesman(target) || attacker.is(target) || attacker.dead) return;
      const tribe = tribeOfBeing(target);
      if (!tribe || tribeOfBeing(attacker) === tribe) return;
      const now = engine.now();
      const joined: number[] = [];
      for (const kin of target.nearby(KIN_RANGE)) {
        if (kin.is(target) || kin.is(attacker) || kin.dead || tribeOfBeing(kin) !== tribe) continue;
        const one = kin as Creature;
        if (one.target && !one.target.dead) continue;
        one.setWarMode(true, false);
        one.attack(attacker);
        joined.push(one.serial);
        if (now >= Number(one.data['yellAgain'] ?? 0)) {
          one.data['yellAgain'] = now + random(YELL_WAIT[0], YELL_WAIT[1]);
          for (const listener of one.watchers())
            listener.tellCliloc(WAR_CRY, one, { hue: WAR_CRY_HUE }); // Ahhhh-OOOO! Ahhh-OOOO!
        }
      }
      if (joined.length === 0) return;
      calls++;
      engine.announce('eodon-tribes.kin', {
        tribe,
        attacker: engine.describe(attacker),
        target: target.serial,
        joined,
      });
    });

    function poisonImmune(who: Being): number | undefined {
      const tribe = tribeOfBeing(who);
      return tribe ? TRIBE_POISON_IMMUNE[tribe] : undefined;
    }

    function status(): EodonTribesStatus {
      const people = Object.fromEntries(
        TRIBES.map((tribe) => [tribe, { warriors: 0, shamans: 0, chieftains: 0 }]),
      ) as EodonTribesStatus['people'];
      for (const who of shard.everyone()) {
        const tribe = tribeOfBeing(who);
        if (!tribe) continue;
        const count = people[tribe];
        if (who.kind === 'tribewarrior') count.warriors++;
        else if (who.kind === 'tribeshaman') count.shamans++;
        else count.chieftains++;
      }
      return { tribes: TRIBES, people, calls };
    }

    provide('eodon-tribes', {
      tribeOf: tribeOfBeing,
      poisonImmune,
      status,
    } satisfies EodonTribes);
  },
  {
    about:
      "The Valley of Eodon's six tribes, from Time of Legends: their kin joining a fight against whoever harms one of them, and the Barrab's resistance to poison.",
    since: 'tol',
  },
);
