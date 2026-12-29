import { system, type Being, type Creature } from '@uojs/server/scripting';
import { sayCliloc } from './_people.ts';

/**
 * Hirelings: fighters, mages, rangers, bards and the rest who work for gold
 * (people/townsfolk/hirelings.ts).
 *
 * - Greeted ("hail", "hello"...), or asked to "hire" or after a "servant",
 *   within six paces, or from its menu, one not yet hired says what it asks a
 *   day: one gold and one more for every thirty-five points of its fighting,
 *   healing and magic (Anatomy, Tactics, Mace Fighting, Swordsmanship,
 *   Fencing, Archery, Resisting Spells, Healing, Magery and Parrying).
 * - Given gold, at least a day's pay, it works for whoever gave it, for as
 *   many days as the gold pays for, if they have two hands free (a hireling
 *   is two of a master's followers). Given anything else: "'Tis crass of me,
 *   but I want gold." One already hired takes nothing.
 * - Hired, it does as a pet does when told (game/creatures/pets.ts: "all
 *   follow me", "all kill" and the rest, and its menu), but is never hungry
 *   and never bonds; it fights only whoever attacks it or its master.
 * - Every half hour from its hiring, a hireling's day, its pay for the day
 *   comes out of what it was given; when what is left will not pay for another
 *   it says "I regret nothing!" and goes: paid for two days, it works two.
 *   The time the shard was not running is no day of its. What it still holds
 *   lies on its body if it dies.
 * - Hirelings are kept, with their pay, as pets are: across a restart.
 *
 * The pay is always what its skill asks, worked out before it is ever asked,
 * and a hireling starts with none in hand: it works the days it says it will.
 *
 * Offered as "hirelings".
 */

const PAY_SECONDS = 30 * 60;
/** How often the hirelings are looked over for whose day has ended. */
const LOOK_SECONDS = 60;
const HEARING = 6;
const PAID_SKILLS = [
  'Anatomy',
  'Tactics',
  'Mace Fighting',
  'Swordsmanship',
  'Fencing',
  'Archery',
  'Resisting Spells',
  'Healing',
  'Magery',
  'Parrying',
];
const GOLD = 0x0eed;

interface Pets {
  adopt(
    pet: Creature,
    master: Being,
    loyalty?: number,
    id?: number,
    terms?: { hired?: boolean },
  ): void;
  idOf(pet: Being): number | undefined;
  handsFull(master: Being): number;
  slotsOf(creature: Being): number;
  readonly hands: number;
}

export interface Hirelings {
  /** Whether a creature is one that may be hired. */
  isHireling(who: Being): boolean;
  /** What it asks a day, in gold. */
  pay(hireling: Being): number;
  /** The gold of its pay it still holds; nothing for one not hired. */
  held(hireling: Being): number | undefined;
  /** Someone pays it: hired for as many days as the gold pays, if it will be. True if it took the gold. */
  hire(hireling: Creature, by: Being, gold: number): boolean;
  menu(viewer: Being, target: Being): { cliloc: number; range: number; run: () => void }[];
}

export default system(
  'hirelings',
  ({ engine, shard, store, use, provide, every, onGive, onSpeech, onDeath, on }) => {
    const pets = (): Pets | undefined => use<Pets>('pets');
    const isHireling = (who: Being): boolean => !who.isPlayer && who.data['hireling'] === true;
    /** What each hireling holds of its pay, by the number it is kept under as a pet. */
    const wages = (): Record<string, number> => store.get<Record<string, number>>('held') ?? {};
    const idOf = (who: Being): number | undefined => pets()?.idOf(who);

    const pay = (hireling: Being): number =>
      Math.trunc(
        PAID_SKILLS.reduce((sum, skill) => sum + Math.trunc(hireling.skill(skill)), 0) / 35,
      ) + 1;
    /** When each hireling's day ends, by the same number: the time of day in seconds, which holds over a restart. */
    const days = (): Record<string, number> => store.get<Record<string, number>>('dayEnds') ?? {};
    const forget = (id: number): void => {
      const ends = { ...days() };
      delete ends[id];
      store.set('dayEnds', ends);
    };
    const held = (hireling: Being): number | undefined => {
      const id = idOf(hireling);
      return id === undefined ? undefined : wages()[id];
    };
    const sayCost = (hireling: Being): void => sayCliloc(hireling, 1043256, String(pay(hireling))); // I am available for hire for ~1_AMOUNT~ gold coins a day. If thou dost give me gold, I will work for thee.

    function hire(hireling: Creature, by: Being, gold: number): boolean {
      if (hireling.masterSerial !== undefined) {
        by.tellCliloc(1042495, hireling); // I have already been hired.
        return false;
      }
      const daily = pay(hireling);
      if (gold < daily) {
        sayCost(hireling);
        return false;
      }
      const helpers = pets();
      if (!helpers) return false;
      if (helpers.handsFull(by) + helpers.slotsOf(hireling) > helpers.hands && !by.isStaff) {
        by.tellCliloc(500896, hireling); // I see you already have an escort.
        return false;
      }
      helpers.adopt(hireling, by, 100, undefined, { hired: true });
      const id = idOf(hireling);
      if (id === undefined) return false;
      hireling.data['hiredAs'] = id;
      store.set('held', { ...wages(), [id]: (wages()[id] ?? 0) + gold });
      store.set('dayEnds', { ...days(), [id]: engine.wallClock() + PAY_SECONDS });
      by.tellCliloc(1043258, hireling, { args: String(Math.floor(gold / daily)) }); // I thank thee for paying me.  I will work for thee for ~1_NUMBER~ days.
      engine.announce('hireling.hired', {
        hireling: engine.describe(hireling),
        by: engine.describe(by),
        gold,
        pay: daily,
      });
      return true;
    }

    // Gold dropped on it hires it; anything else it will not have.
    onGive((giver, receiver, thing) => {
      if (!isHireling(receiver) || receiver.dead) return undefined;
      const hireling = shard.creature(receiver.serial);
      if (!hireling) return undefined;
      if (hireling.masterSerial !== undefined) {
        // Its master's food and the like are its own business; it takes no more pay.
        if (thing.graphic === GOLD) giver.tellCliloc(1042495, hireling); // I have already been hired.
        return false;
      }
      if (thing.graphic !== GOLD) {
        giver.tellCliloc(1043268, hireling); // 'Tis crass of me, but I want gold.
        return false;
      }
      if (!hire(hireling, giver, thing.amount)) return false;
      thing.remove();
      return true;
    });

    onSpeech((speaker, text, keywords) => {
      if (!speaker.isPlayer || speaker.dead) return;
      const said = text.toLowerCase();
      const asks =
        keywords.some((word) => word === 0x3b || word === 0x162 || word === 0x0c) ||
        /\b(hire|servant|serve|slave|greetings|hello|hail|hey|yo)\b/.test(said);
      if (!asks) return;
      for (const hireling of engine.beingsNear(speaker, HEARING).filter(isHireling)) {
        if (hireling.dead) continue;
        if (hireling.masterSerial === undefined) sayCost(hireling);
        else sayCliloc(hireling, 1042495); // I have already been hired.
      }
    });

    // Its day's pay, every half hour from its hiring, from what it holds: with too little left, it goes.
    every(LOOK_SECONDS, () => {
      const all = { ...wages() };
      const ends = { ...days() };
      const now = engine.wallClock();
      for (const hireling of engine
        .creaturesWith('hireling')
        .filter((one) => isHireling(one) && one.masterSerial !== undefined)) {
        const id = idOf(hireling);
        if (id === undefined) continue;
        hireling.data['hiredAs'] = id;
        // One hired before its days were kept begins a day now; and a day that ended while the shard was down ends now, once.
        const endsAt = ends[id];
        if (endsAt === undefined) {
          ends[id] = now + PAY_SECONDS;
          continue;
        }
        if (now < endsAt) continue;
        ends[id] = now + PAY_SECONDS;
        const daily = pay(hireling);
        const left = (all[id] ?? 0) - daily;
        if (left < daily) {
          sayCliloc(hireling, 503235); // I regret nothing!
          delete all[id];
          delete ends[id];
          engine.announce('hireling.left', {
            hireling: engine.describe(hireling),
            master: hireling.masterSerial ?? null,
          });
          hireling.engine
            .service<{ release(pet: Creature, why: 'released'): void }>('pets')
            ?.release(hireling, 'released');
          hireling.remove();
          continue;
        }
        all[id] = left;
      }
      store.set('held', all);
      store.set('dayEnds', ends);
    });

    // What it still holds lies on its body.
    onDeath((victim) => {
      if (!isHireling(victim)) return;
      const id = idOf(victim) ?? (victim.data['hiredAs'] as number | undefined);
      const gold = id === undefined ? 0 : (wages()[id] ?? 0);
      if (id !== undefined) {
        const all = { ...wages() };
        delete all[id];
        store.set('held', all);
        forget(id);
      }
      if (gold <= 0) return;
      const corpse = engine
        .thingsNear(victim, 0)
        .filter((thing) => thing.graphic === 0x2006)
        .at(-1);
      corpse?.add('gold', gold);
    });

    // Let go by its master, it is for hire again, and what it held is gone with the bargain.
    on('pet.released', (data) => {
      const serial = Number((data['pet'] as { serial?: number } | undefined)?.serial);
      const one = shard.creature(serial);
      if (!one || !isHireling(one)) return;
      const id = idOf(one) ?? (one.data['hiredAs'] as number | undefined);
      if (id === undefined) return;
      delete one.data['hiredAs'];
      const all = { ...wages() };
      delete all[id];
      store.set('held', all);
      forget(id);
    });

    function menu(
      viewer: Being,
      target: Being,
    ): { cliloc: number; range: number; run: () => void }[] {
      if (!isHireling(target) || target.masterSerial !== undefined || viewer.dead) return [];
      return [{ cliloc: 3006120, range: 3, run: () => sayCost(target) }]; // Hire
    }

    provide('hirelings', { isHireling, pay, held, hire, menu } satisfies Hirelings);
  },
  'Hirelings: fighters, mages, rangers and the rest who follow orders as pets do, for a day’s pay in gold.',
);
