import { system, type Being, type Thing } from '@uojs/server/scripting';
import { Sheet, previews, windowKind } from '../_ui/index.ts';
import { bankBalance, payFromBank } from '../economy/_bank.ts';

/**
 * The veterinarians raise pets, from Stygian Abyss on ("With the Stygian
 * Abyss expansion, pets can now be resurrected by NPCs"; the client's words
 * for it are of those years, 1113193 on): "NPC Veterinarians in stables
 * across the land will resurrect a ghostly pet – for a fee."
 *
 * - One coming within three paces of a vet, in sight of them, with the ghost
 *   of a bonded pet of their own within twelve paces and in sight, is held
 *   where they stand and shown the vet's window (1113193, 1113284): each
 *   ghost with its fee, one chosen, and "Your pet will suffer 0.2 points of
 *   skill-loss if resurrected in this manner" (1113286). A minute and the
 *   window goes, and they may move again.
 * - The fee "is deducted from your bank" (from Time of Legends the account's
 *   gold first: game/economy/_bank.ts), "scaled according to the taming requirement of
 *   the pet being restored": by the game's own table, by tens of its taming
 *   (0, 4, 4, 16, 36, 100, 256, 676, 1,764, 4,624, 12,100 and from 110
 *   30,000 gold). Paid, the ghost lives again (pets.ts), with a tenth of a
 *   point more lost from each skill than its master's hand would cost
 *   ("a loss of .2 skill points instead of the usual .1"), and the bank's
 *   word of what was taken and what is left (1060398, 1060022). Too little
 *   in the bank: 1060020. Declined: 1113197.
 * - Too soon after it fell, "That creature's spirit lacks cohesion, try again
 *   in a few minutes" (1113279): "about 10 minutes after the pet dies".
 * - From Time of Legends a Kotl or blackrock automaton's broken head in its
 *   owner's pack is offered too, for nothing, and raised it stands again
 *   beside them (game/features/kotl-city/automatons.ts).
 *
 * A player's own Veterinary raises a pet's ghost in every era with bonded
 * pets (game/skills/bandaging.ts). Told: `veterinarians.resurrected` (the pet, its
 * `fee`; who). The reference server's fee is a sum of its own (100 and
 * 1.1041 to the power of the taming, at most 30,000); the game's table is
 * taken here.
 */

export interface Veterinarians {
  /** What a vet asks to raise a pet, by its taming. */
  feeFor(pet: Being): number;
  /** Shows someone the vet's window, if they have a ghost of a pet near (or a broken automaton): true if shown. */
  offer(vet: Being, by: Being): boolean;
}

interface Pets {
  petsOf(master: Being): Being[];
  resurrectPet(pet: Being, by: Being): boolean;
}
interface Automatons {
  brokenOf(by: Being): { head: Thing; name: string; kind: string }[];
  revive(head: Thing, by: Being): boolean;
}

/** The fee by tens of the pet's taming, from nothing to 100; from 110 on it is 30,000. */
const FEES = [0, 4, 4, 16, 36, 100, 256, 676, 1764, 4624, 12100] as const;
const MOST_FEE = 30_000;
const NEAR = 3;
const GHOSTS = 12;
const COHESION_SECONDS = 10 * 60;
const HELD_SECONDS = 60;
const WINDOW = windowKind(0x76, import.meta.url, "the veterinarian's offer");

/** A vet's fee for a pet that takes so much taming. */
export function vetFee(taming: number | undefined): number {
  const tens = Math.floor(Math.max(0, taming ?? 0) / 10);
  return tens >= FEES.length ? MOST_FEE : FEES[tens]!;
}

type Offered =
  | { sort: 'ghost'; pet: Being; fee: number }
  | { sort: 'automaton'; head: Thing; name: string; fee: 0 };

/** What the vet's window offers: each ghost (or broken automaton) by its name, with its fee. */
type VetOffer = readonly { name: string; fee: number }[];

/**
 * The vet's window, as the game's: its words, a round button for each pet
 * offered with its name and fee (the first chosen), what it costs the pet,
 * and OKAY and CANCEL. It cannot be closed with a right-click.
 */
function vetSheet(offered: VetOffer): Sheet<'ok' | 'cancel'> {
  const sheet = new Sheet<'ok' | 'cancel'>({
    width: 395,
    height: 397,
    at: [150, 50],
    frame: 0,
    closable: false,
    kind: WINDOW,
  })
    .panel(0, 0, 395, 397, 0xe10)
    .tiled(15, 15, 365, 370, 0xa40)
    .cliloc(30, 20, 355, 35, 1113193, 0x7fff) // Ah, thine pet seems to be in dire condition! I can help thee, but must charge a small fee...
    .cliloc(30, 72, 345, 40, 1113284, 0x7fff) // Please select the pet you wish to resurrect:
    .cliloc(20, 280, 345, 40, 1113286, 0x7fff) // Your pet will suffer 0.2 points of skill-loss if resurrected in this manner.
    .button(110, 343, 'ok', [0xf7, 0xf8])
    .button(230, 343, 'cancel', [0xf2, 0xf1]);
  offered.forEach((one, i) =>
    sheet
      .radio(30, 102 + i * 35, `pet ${i}`, { on: i === 0, art: [0x25ff, 0x2602] })
      .text(70, 107 + i * 35, `${one.name}  ${one.fee}`, 0x47e),
  );
  return sheet;
}

previews(
  'veterinarian',
  {
    'one ghost': () => vetSheet([{ name: 'Shadowmane', fee: 4624 }]),
    'ghosts and an automaton': () =>
      vetSheet([
        { name: 'Shadowmane', fee: 4624 },
        { name: 'a frenzied ostard', fee: 36 },
        { name: 'a fire steed', fee: 12100 },
        { name: 'a Kotl automaton', fee: 0 },
      ]),
  },
  {
    description:
      "Stygian Abyss's veterinarians: a pet's ghost (or a broken automaton) to raise, for a fee.",
    file: import.meta.url,
  },
);

export default system(
  'veterinarians',
  ({ engine, shard, provide, use, onArrive, onLogout }) => {
    const sa = (): boolean => engine.era.atLeast('sa');
    const isVet = (who: Being): boolean => !who.isPlayer && who.kind === 'veterinarian';
    const feeFor = (pet: Being): number => vetFee(pet.natural?.taming);

    function offered(by: Being): Offered[] {
      const ghosts = (use<Pets>('pets')?.petsOf(by) ?? [])
        .filter(
          (pet) => pet.dead && pet.map === by.map && by.distanceTo(pet) <= GHOSTS && by.lineTo(pet),
        )
        .map((pet): Offered => ({ sort: 'ghost', pet, fee: feeFor(pet) }));
      const automatons = (use<Automatons>('kotl-automatons')?.brokenOf(by) ?? []).map(
        ({ head, name }): Offered => ({ sort: 'automaton', head, name, fee: 0 }),
      );
      return [...ghosts, ...automatons];
    }

    const held = new Map<number, () => void>();
    function release(by: Being): void {
      const close = held.get(by.serial);
      held.delete(by.serial);
      by.setFrozen(false);
      close?.();
    }
    onLogout((who) => {
      held.get(who.serial)?.();
      held.delete(who.serial);
    });

    function offer(vet: Being, by: Being): boolean {
      if (!sa() || !by.isPlayer || by.dead) return false;
      const list = offered(by);
      if (list.length === 0) return false;
      held.get(by.serial)?.();
      by.setFrozen(true);
      const sheet = vetSheet(
        list.map((one) => ({
          name: one.sort === 'ghost' ? one.pet.name : one.name,
          fee: one.fee,
        })),
      );
      const close = sheet.showThen(by, (answer) => {
        if (held.get(by.serial) !== close) return;
        held.delete(by.serial);
        by.setFrozen(false);
        if (answer?.pressed !== 'ok') return void by.tellCliloc(1113197); // You decide against paying the Veterinarian, and the ghost of your pet looks at you sadly...
        const chosen =
          list[
            Math.max(
              0,
              list.findIndex((_, i) => answer.on(`pet ${i}`)),
            )
          ];
        if (chosen) raise(vet, by, chosen);
      });
      held.set(by.serial, close);
      engine.later(HELD_SECONDS, () => {
        if (held.get(by.serial) === close) release(by);
      });
      return true;
    }

    function raise(vet: Being, by: Being, chosen: Offered): void {
      if (chosen.sort === 'automaton') {
        if (use<Automatons>('kotl-automatons')?.revive(chosen.head, by)) {
          by.sound(0x214);
          shard.emit('resurrected', { ...engine.describe(by), pet: chosen.name, fee: 0 });
        }
        return;
      }
      const pet = chosen.pet;
      if (!pet.dead) return void by.tellCliloc(501041); // Target is not dead.
      if (pet.map !== by.map || !by.lineTo(pet)) return void by.tellCliloc(503376); // Target cannot be seen.
      if (by.distanceTo(pet) > GHOSTS) return void by.tellCliloc(500643); // Target is too far away.
      if (pet.masterSerial !== by.serial) return void by.tellCliloc(1113200); // You must be the owner of that pet to have it resurrected.
      const died = Number(pet.data['diedAt'] ?? -Infinity);
      if (engine.now() - died < COHESION_SECONDS) return void by.tellCliloc(1113279); // That creature's spirit lacks cohesion. Try again in a few minutes.
      if (!payFromBank(by, chosen.fee)) return void by.tellCliloc(1060020); // Unfortunately, you do not have enough cash in your bank to cover the cost of the healing.
      // A vet's hand is not its master's: two tenths of a point from each skill (pets.ts).
      if (!use<Pets>('pets')?.resurrectPet(pet, vet)) return;
      pet.sound(0x214);
      by.tellCliloc(1060398, undefined, { args: String(chosen.fee) }); // ~1_AMOUNT~ gold has been withdrawn from your bank box.
      by.tellCliloc(1060022, undefined, { args: String(bankBalance(by)), hue: 0x16 }); // You have ~1_AMOUNT~ gold in cash remaining in your bank box.
      shard.emit('resurrected', { ...engine.describe(by), pet: pet.name, fee: chosen.fee });
    }

    // Coming within three paces of a vet, from further off.
    const lastSpot = new Map<number, { map: number; x: number; y: number }>();
    onArrive((who) => {
      if (!who.isPlayer || !sa()) return;
      const before = lastSpot.get(who.serial);
      lastSpot.set(who.serial, { map: who.map, x: who.x, y: who.y });
      if (who.dead || held.has(who.serial)) return;
      for (const vet of who.nearby(NEAR)) {
        if (!isVet(vet) || !vet.lineTo(who)) continue;
        const wasNear =
          before !== undefined &&
          before.map === vet.map &&
          Math.max(Math.abs(before.x - vet.x), Math.abs(before.y - vet.y)) <= NEAR;
        if (!wasNear && offer(vet, who)) return;
      }
    });
    onLogout((who) => void lastSpot.delete(who.serial));

    provide('veterinarians', { feeFor, offer } satisfies Veterinarians);
  },
  {
    about:
      "The veterinarians raise bonded pets' ghosts for a fee from the bank, from Stygian Abyss on, and from Time of Legends a broken automaton for nothing.",
    since: 'sa',
  },
);
