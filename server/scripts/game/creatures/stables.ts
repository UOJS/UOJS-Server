import { system, type Being, type Creature, type Thing } from '@uojs/server/scripting';
import type { Pets } from './pets.ts';
import type { Guards } from '../law/guards.ts';
import { bankBalance, payFromBank } from '../economy/_bank.ts';
import {
  pickFromSheet,
  pickFromThen,
  previews,
  sample,
  windowKind,
  type PickFromOptions,
} from '../_ui/index.ts';

/**
 * Stables, as the animal trainer keeps them.
 *
 * Near an animal trainer, a player says "stable" (or picks Stable from the
 * trainer's menu) and then the pet: for thirty gold, from the pack or else
 * the bank, it leaves the world and its master's hands until it is
 * claimed. Not a person, nor someone else's pet, nor a ghost, nor what was
 * summoned, nor a pack animal with something in its pack, nor one in a
 * fight. How many stalls one has is by the sum of Animal Taming, Animal
 * Lore and Veterinary (two, three from 160, four from 200, five from 240),
 * and one more for each ten points of each of them above ninety. From Stygian
 * Abyss two more: "Added two new stable slots for those with the SA
 * Entitlement" (Publish 60, 8 September 2009). From Time of Legends two more: "All tamers, regardless of mastery selection, receive
 * two additional stable slots" (Publish 90, 8 October 2015).
 *
 * "claim" brings every stabled pet back, as far as its master's hands
 * allow; "claim <name>" the one of that name, or a list to choose from if
 * none is; "stablecount" tells how many stalls are used. From Samurai
 * Empire on a stabled pet comes back wonderfully happy.
 *
 * A trainer will not deal with a murderer where the guards keep the peace
 * (in the trainer's town or theirs), as a banker will not: off a map of
 * Felucca's rules they do not hear the words, and Stable and Claim All are
 * greyed on the menu. In Felucca they serve anyone.
 *
 * A dungeon's hitching post (High Seas' Gravewater Lake and Castle
 * Blackthorn's dungeon) keeps a stable as a trainer does, from its menu:
 * Stable and Claim All, within twelve tiles. So does a house's hitching
 * post, from Mondain's Legacy, and Endless Journey's Pet Castle, a stall's
 * worth of hitching rope at a time (game/housing/house-hitching-posts.ts, game/features/store-items/index.ts).
 */

const FEE = 30;
const HEARS = 12;
const STABLE = 3006126; // the client's words: Stable
const CLAIM_ALL = 3006127; // Claim All

/** How many stalls someone may have, by their skills and the era. */
export function stallsFor(who: Being): number {
  const [taming, lore, vet] = [
    who.skill('Animal Taming'),
    who.skill('Animal Lore'),
    who.skill('Veterinary'),
  ];
  const sum = taming + lore + vet;
  let most = sum >= 240 ? 5 : sum >= 200 ? 4 : sum >= 160 ? 3 : 2;
  for (const skill of [taming, lore, vet]) if (skill >= 100) most += Math.floor((skill - 90) / 10);
  if (who.engine.era.atLeast('sa')) most += 2;
  if (who.engine.era.atLeast('tol')) most += 2;
  // And Animal Taming's mastery's Boarding, a stall a level (game/skills/masteries.ts).
  most +=
    who.engine
      .service<{ passive(who: Being, spell: number): number }>('masteries')
      ?.passive(who, 745) ?? 0;
  return most;
}

const CLAIM_WINDOW = windowKind(0x7dc4, import.meta.url, 'the stabled pets to claim');

/** The list of stabled pets to claim one from, by their names, over pages. */
const claimOptions = <P extends { name: string }>(stalled: readonly P[]): PickFromOptions<P> => ({
  title: 'Which pet wouldst thou claim?',
  items: stalled,
  label: (pet) => pet.name,
  height: Math.min(400, 110 + stalled.length * 28),
  kind: CLAIM_WINDOW,
});

previews(
  'stables',
  {
    'two pets': () =>
      pickFromSheet(claimOptions([{ name: 'Shadowmane' }, { name: 'a pack llama' }]), 0),
    'many pets, the last page': () =>
      pickFromSheet(
        claimOptions(sample.names(24).map((name) => ({ name: `${name} the steed` }))),
        1,
      ),
  },
  {
    description: 'The stables: the pets to claim one from, where the one named is not there.',
    file: import.meta.url,
  },
);

export default system(
  'stables',
  ({ engine, shard, use, provide, onSpeech }) => {
    const pets = (): Pets | undefined => use<Pets>('pets');
    // From High Seas, an arena's Arena Manager keeps a stable too (game/features/arenas/index.ts).
    const isTrainer = (who: Being): boolean =>
      !who.isPlayer &&
      (who.kind === 'animaltrainer' ||
        who.kind === 'gypsyanimaltrainer' ||
        who.kind === 'arenamanager');
    const trainerNear = (who: Being): Being | undefined =>
      engine.beingsNear(who, HEARS).find(isTrainer);
    /** Whether a trainer turns someone away: a murderer where the guards keep the peace (game/law/guards.ts), but never on a map of Felucca's rules. */
    const refused = (who: Being, trainer: Being): boolean =>
      use<Guards>('guards')?.vendorAccess(who, trainer) === false &&
      engine.maps().find((one) => one.id === who.map)?.trammelRules === true;

    /** How far someone is from a trainer, or from a hitching post where it stands. */
    const apart = (who: Being, from: Being | Thing): number => {
      if ('isPlayer' in from) return who.distanceTo(from);
      return from.spot && from.map === who.map
        ? who.distanceTo({ map: from.map, ...from.spot })
        : Infinity;
    };
    const isPost = (thing: Thing): boolean => thing.kind === 'dungeon hitching post';

    /** Takes gold from the pack, or else the bank: false if there is not so much in either. */
    function pay(who: Being, gold: number): boolean {
      if ((who.pack?.gold ?? 0) >= gold) return who.pack?.takeGold(gold) === true;
      engine.showBankBox(who);
      return payFromBank(who, gold);
    }

    function beginStable(who: Being, trainer: Being | Thing, onStabled?: () => void): void {
      if (who.dead) return;
      if ((who.pack?.gold ?? 0) < FEE && bankBalance(who) < FEE)
        return who.tellCliloc(1042556, trainer); // Thou dost not have enough gold, not even in thy bank account.
      who.tellCliloc(1042558); // I charge 30 gold per pet for a real week's stable time. I will withdraw it from thy bank account. Which animal wouldst thou like to stable here?
      who.pickThen(
        (picked) => {
          const pet = picked?.being;
          if (pet) endStable(who, trainer, pet, onStabled);
        },
        undefined,
        { ground: false },
      );
    }

    function endStable(
      who: Being,
      trainer: Being | Thing,
      pet: Being,
      onStabled?: () => void,
    ): void {
      const keeper = pets();
      if (who.dead || !keeper) return;
      const creature = pet.isPlayer ? undefined : (shard.being(pet.serial) as Creature | undefined);
      // Asked at the trainer, of an animal at hand: not from across the town.
      if (apart(who, trainer) > HEARS || pet.map !== who.map || who.distanceTo(pet) > HEARS)
        return who.tellCliloc(500446); // That is too far away.
      if (pet.isPlayer || pet.bodyType === 'human') return who.tellCliloc(502672, trainer); // HA HA HA! Sorry, I am not an inn.
      if (!creature || pet.masterSerial === undefined) return who.tellCliloc(1048053, trainer); // You can't stable that!
      if (pet.masterSerial !== who.serial) return who.tellCliloc(1042562, trainer); // You do not own that pet!
      if (pet.dead) return who.tellCliloc(1049668, trainer); // Living pets only, please.
      if (pet.summoned) return who.tellCliloc(502673, trainer); // I can not stable summoned creatures.
      // Nor a humanoid charmed by Dryad Allure.
      if (pet.data['allured'] === true) return who.tellCliloc(1048053, trainer); // You can't stable that!
      if ((pet.pack?.contents().length ?? 0) > 0) return who.tellCliloc(1042563, trainer); // You need to unload your pet.
      if (pet.fighting) return who.tellCliloc(1042564, trainer); // I'm sorry.  Your pet seems to be busy.
      if (keeper.stalled(who).length >= stallsFor(who)) return who.tellCliloc(1042565, trainer); // You have too many pets in the stables!
      if (!who.isStaff && !pay(who, FEE)) return who.tellCliloc(502677, trainer); // But thou hast not the funds in thy bank account!
      keeper.board(creature, who);
      onStabled?.();
      who.tellCliloc(engine.era.atLeast('aos') ? 1049677 : 502679, trainer); // Your pet has been stabled. / Very well, thy pet is stabled...
      engine.announce('pet.stabled', { master: engine.describe(who), pet: pet.name });
    }

    function claim(
      who: Being,
      trainer: Being | Thing,
      name?: string,
      onClaimed?: (count: number) => void,
    ): void {
      const keeper = pets();
      if (who.dead || !keeper) return;
      const stalled = keeper.stalled(who);
      if (stalled.length === 0) return who.tellCliloc(502671, trainer); // But I have no animals stabled with me at the moment!
      const wanted = name
        ? stalled.filter((one) => one.name.toLowerCase() === name.toLowerCase())
        : stalled;
      if (name && wanted.length === 0) return claimList(who, trainer, onClaimed);
      let claimed = false;
      let count = 0;
      for (const one of wanted) {
        if (keeper.handsFull(who) + one.slots > keeper.hands) {
          who.tellCliloc(1049612, trainer, { args: one.name }); // ~1_NAME~ remained in the stables because you have too many followers.
          continue;
        }
        if (keeper.claim(one.id, { map: who.map, x: who.x, y: who.y, z: who.z })) {
          claimed = true;
          count++;
        }
      }
      if (claimed) onClaimed?.(count);
      if (claimed) who.tellCliloc(1042559, trainer); // Here you go... and good day to you!
    }

    function claimList(
      who: Being,
      trainer: Being | Thing,
      onClaimed?: (count: number) => void,
    ): void {
      const stalled = pets()?.stalled(who) ?? [];
      pickFromThen(who, claimOptions(stalled), (chosen) => {
        if (!chosen) return;
        if (apart(who, trainer) > HEARS) return who.tellCliloc(500446); // That is too far away.
        claim(who, trainer, chosen.name, onClaimed);
      });
    }

    onSpeech((speaker, text) => {
      if (!speaker.isPlayer || speaker.dead) return;
      const said = text.trim().toLowerCase();
      if (!/\b(stable|claim|stablecount)\b/.test(said)) return;
      const trainer = trainerNear(speaker);
      if (!trainer || refused(speaker, trainer)) return;
      if (said.includes('stablecount'))
        return speaker.tellCliloc(1071250, undefined, {
          args: `${pets()?.stalled(speaker).length ?? 0}\t${stallsFor(speaker)}`,
        }); // ~1_USED~/~2_MAX~ stable stalls used.
      if (/\bstable\b/.test(said)) return beginStable(speaker, trainer);
      const named = said.replace(/^.*\bclaim\b/, '').trim();
      claim(speaker, trainer, named || undefined);
    });

    provide('stables', {
      /** What the trainer's menu offers: Stable, and Claim All for one with pets stabled, greyed for one it turns away. */
      menu: (viewer: Being, target: Being) => {
        if (!isTrainer(target) || viewer.dead) return [];
        // Greyed for one the trainer turns away.
        const enabled = !refused(viewer, target);
        const entries = [
          {
            cliloc: STABLE,
            range: HEARS,
            enabled,
            run: () => {
              if (!refused(viewer, target)) beginStable(viewer, target);
            },
          },
        ];
        if ((pets()?.stalled(viewer).length ?? 0) > 0)
          entries.push({
            cliloc: CLAIM_ALL,
            range: HEARS,
            enabled,
            run: () => {
              if (!refused(viewer, target)) claim(viewer, target);
            },
          });
        return entries;
      },
      /** A hitching post's menu: as a trainer's. */
      thingMenu: (viewer: Being, thing: Thing) => {
        if (!isPost(thing) || viewer.dead) return [];
        const entries = [{ cliloc: STABLE, range: HEARS, run: () => beginStable(viewer, thing) }];
        if ((pets()?.stalled(viewer).length ?? 0) > 0)
          entries.push({ cliloc: CLAIM_ALL, range: HEARS, run: () => claim(viewer, thing) });
        return entries;
      },
      stallsFor,
      /** A keeper of another system's (a house's hitching post, a Pet Castle): Stable at it, told once a pet is boarded. */
      stableAt: (who: Being, keeper: Thing, onStabled?: () => void) =>
        beginStable(who, keeper, onStabled),
      /** Claims at it: every pet, or one by name; told how many came back. */
      claimAt: (who: Being, keeper: Thing, name?: string, onClaimed?: (count: number) => void) =>
        claim(who, keeper, name, onClaimed),
      /** The list of stabled pets to claim one from, at it. */
      claimListAt: (who: Being, keeper: Thing, onClaimed?: (count: number) => void) =>
        claimList(who, keeper, onClaimed),
    });
  },
  "Stables: an animal trainer boards a player's pets for thirty gold and gives them back when claimed.",
);
