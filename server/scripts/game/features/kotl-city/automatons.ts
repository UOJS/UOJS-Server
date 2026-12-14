import { system, type Being, type Creature, type Spot, type Thing } from '@uojs/server/scripting';
import {
  ACTIVATE_SECONDS,
  BLACKROCK_CLILOC,
  BLACKROCK_REPAIR,
  INGOT_GRAPHICS,
  IRON_CLILOC,
  REPAIR_AMOUNT,
  automatonKindOf,
  isAutomaton,
  metalOfAutomaton,
} from './_automatons.ts';
import { ingotKind, materialNamed, materialOf } from '../../crafting/_materials.ts';

/**
 * The Kotl automaton, from Time of Legends (Publish 94): "A craftable 4 slot
 * pet that can be used and controlled by Grandmaster tinkers", "Found in the
 * 'Assemblies' section of the Tinkering menu" (recipe 458, from Hal's
 * rewards or a tinker's bulk orders): 300 ingots, an automaton actuator, a
 * stasis chamber power core ("Purchasable from the Collector in the Lycaeum
 * or in chests hidden inside the Kotl City") and an inoperative automaton
 * head ("Recovered from Automatons in the Kotl City or found in chests hidden
 * inside the Kotl City"); 100 Tinkering, of which 25 short may try.
 *
 * - **The head**, made of a metal, is that metal's colour and blessed:
 *   "Rebuilt ~1_MATTYPE~ Automaton Head" (1157022). Used by a grandmaster
 *   tinker (1157006 otherwise), in three seconds (1157007 while it is) it
 *   becomes a Kotl automaton of its metal ("Automatons retain the hue of the
 *   metal they are crafted from and receive double the bonuses":
 *   _automatons.ts), bonded to them, a pet of four hands, where they
 *   have the hands for it (1049607).
 * - **Its master**: "Requires Grandmaster Tinkering to use and control": one
 *   below 100 Tinkering is not obeyed (1157043). It cannot be given to
 *   another, and one released is gone (game/creatures/pets.ts).
 * - **Broken**: "When an Automaton reaches zero health a 'Broken Automaton
 *   Head' will be placed in the owner's backpack" (1157048), "~1_NAME~'s
 *   Broken ~2_TYPE~ Automaton Head" (1157046), blessed: no ghost, no body;
 *   the automaton is kept out of the world, and "Broken Automatons still
 *   count against pet control slots while in a broken state". "Broken
 *   Automatons cannot be traded, transferred, stolen, or dropped" (1076254,
 *   1076256).
 * - **Mended**: "Broken Automatons can be repaired using 75 ingots matching
 *   the material type of the Automaton", by a tinker's tools' "Repair" on the
 *   head in the pack (game/crafting/crafting.ts); "Can only be performed by the owner"
 *   (1157051). Too few: 1157050. The automaton stands again beside its
 *   owner, whole (1044279). The blackrock automaton of the bulk orders
 *   (Publish 95, game/features/bulk-orders/rewards.ts) breaks and is mended the same way,
 *   of 75 crystalline blackrock (as the reference server has it; nothing
 *   else says), 1157179.
 *
 * Told: kotl-automatons.activated, .broken, .repaired. Offered as
 * "kotl-automatons".
 *
 * A veterinarian raises a broken automaton too, for nothing (game/creatures/veterinarians.ts):
 * it stands again beside its owner, its head gone.
 */

export interface KotlAutomatons {
  /** A grandmaster tinker brings a Kotl automaton head to life, after three seconds. */
  activate(head: Thing, by: Being): void;
  /** An automaton pet has fallen: it is kept out of the world, and its master given its broken head. True if so. */
  broken(pet: Creature): boolean;
  /** Its owner mends a broken head with its metal, as a tinker's Repair: true if it was a broken head (mended or not). */
  repair(by: Being, head: Thing): boolean;
  /** Whether a pet heeds its master for being an automaton: only a grandmaster tinker's. */
  obeys(pet: Being, master: Being): boolean;
  /** The broken automatons whose heads someone carries: what a veterinarian offers to raise (game/creatures/veterinarians.ts). */
  brokenOf(by: Being): { head: Thing; name: string; kind: string }[];
  /** A veterinarian raises one: true if it stands again. */
  revive(head: Thing, by: Being): boolean;
  /** The words a head is named by. */
  nameOf(head: Thing): { cliloc: number; args?: string };
  status(): AutomatonStatus;
}

export interface AutomatonStatus {
  pets: { serial: number; name: string; kind: string; master: number | null }[];
  broken: { head: number; owner: number; name: string; kind: string }[];
}

interface Pets {
  adopt(pet: Creature, master: Being): void;
  bond(pet: Being): boolean;
  handsFull(master: Being): number;
  readonly hands: number;
  stable(creature: Creature, rider: Being, holder?: Thing): number;
  unstable(id: number, at: Spot): Creature | undefined;
}
interface Broken {
  id: number;
  owner: number;
  name: string;
  kind: string;
}

const KIND_OF_HEAD = 'broken automaton head';

export default system(
  'kotl-automatons',
  ({ engine, shard, store, provide, use, forbid }) => {
    const tol = (): boolean => engine.era.atLeast('tol');
    const pets = (): Pets | undefined => use<Pets>('pets');
    const inPack = (thing: Thing, by: Being): boolean =>
      by.pack !== undefined && thing.isWithin(by.pack);

    /** The client's words for what an automaton is made of. */
    const madeOfCliloc = (kind: string | undefined): number =>
      (kind ?? '').replace(/ /g, '').toLowerCase() === 'blackrockautomaton'
        ? BLACKROCK_CLILOC
        : (metalOfAutomaton(kind)?.cliloc ?? IRON_CLILOC);

    function nameOf(head: Thing): { cliloc: number; args?: string } {
      if (head.kind === KIND_OF_HEAD) {
        const of = head.data['automaton'] as Broken | undefined;
        return of
          ? { cliloc: 1157046, args: `${of.name}\t#${madeOfCliloc(of.kind)}` } // ~1_NAME~'s Broken ~2_TYPE~ Automaton Head
          : { cliloc: 1157002 };
      }
      const metal = materialNamed(head.data['material'] as string | undefined);
      return { cliloc: 1157022, args: `#${metal?.cliloc ?? IRON_CLILOC}` }; // Rebuilt ~1_MATTYPE~ Automaton Head
    }

    // ---- bringing a head to life ------------------------------------------------------------

    const activating = new Set<number>();
    function activate(head: Thing, by: Being): void {
      if (!by.isPlayer || !tol()) return;
      if (!inPack(head, by)) return void by.tellCliloc(1042001); // That must be in your pack for you to use it.
      if (by.baseSkill('Tinkering') < 100) return void by.tellCliloc(1157006); // You must be a Grandmaster Tinker to activate an Automaton.
      if (activating.has(head.serial)) return void by.tellCliloc(1157007); // The Automaton is already being activated.
      activating.add(head.serial);
      engine.later(ACTIVATE_SECONDS, () => {
        activating.delete(head.serial);
        if (!head.exists || by.gone || by.dead) return;
        const keeper = pets();
        const kind = automatonKindOf(head.data['material'] as string | undefined);
        if (!keeper || keeper.handsFull(by) + 4 > keeper.hands) return void by.tellCliloc(1049607); // You have too many followers to control that creature.
        const automaton = shard.spawn(kind, { map: by.map, x: by.x, y: by.y, z: by.z });
        if (!automaton) return;
        keeper.adopt(automaton, by);
        keeper.bond(automaton);
        head.remove();
        by.sound(0x23b);
        shard.emit('activated', {
          ...engine.describe(by),
          automaton: automaton.serial,
          kind: automaton.kind,
        });
      });
    }

    // ---- breaking, and mending -------------------------------------------------------------

    const brokenList = (): Record<string, Broken & { head: number }> =>
      store.get<Record<string, Broken & { head: number }>>('broken') ?? {};

    function broken(pet: Creature): boolean {
      if (!tol() || !isAutomaton(pet.kind)) return false;
      const master = pet.master;
      const keeper = pets();
      if (!master?.isPlayer || !keeper) return false;
      const name = pet.name;
      const kind = pet.kind;
      const id = keeper.stable(pet, master);
      // The head goes into the pack whatever it holds, or the bank if there is no pack.
      const head =
        master.pack?.add(KIND_OF_HEAD, 1, { apart: true }) ??
        master.bankBox.add(KIND_OF_HEAD, 1, { apart: true });
      if (!head) return true;
      const of: Broken = { id, owner: master.serial, name, kind };
      head.set('automaton', of);
      store.set('broken', { ...brokenList(), [id]: { ...of, head: head.serial } });
      master.tellCliloc(1157048); // A broken automaton head has been placed in your backpack.
      shard.emit('broken', { ...engine.describe(master), name, kind, head: head.serial });
      return true;
    }

    /** Every pile in a pack, however deep. */
    const everything = (container: Thing): Thing[] =>
      container.contents().flatMap((one) => [one, ...everything(one)]);

    function repair(by: Being, head: Thing): boolean {
      if (head.kind !== KIND_OF_HEAD) return false;
      if (!inPack(head, by)) {
        by.tellCliloc(1042001); // That must be in your pack for you to use it.
        return true;
      }
      const of = head.data['automaton'] as Broken | undefined;
      if (!of || of.owner !== by.serial) {
        by.tellCliloc(1157051); // You must be the owner of that pet to have it repair.
        return true;
      }
      const blackrock = madeOfCliloc(of.kind) === BLACKROCK_CLILOC;
      const metal = metalOfAutomaton(of.kind);
      const piles = everything(by.pack!).filter((pile) =>
        blackrock
          ? pile.kind === BLACKROCK_REPAIR
          : INGOT_GRAPHICS.includes(pile.graphic) &&
            (metal ? pile.kind === ingotKind(metal.name) : materialOf(pile) === undefined),
      );
      const have = piles.reduce((sum, pile) => sum + pile.amount, 0);
      if (have < REPAIR_AMOUNT) {
        if (blackrock) by.tellCliloc(1157179, undefined, { args: `\t${of.name}` });
        else
          by.tellCliloc(1157050, undefined, {
            args: `#${metal?.cliloc ?? IRON_CLILOC}\t${of.name}`,
          }); // You need 75 ~1_MATERIAL~ ingots to repair the ~2_CREATURE~.
        by.tellCliloc(1044280); // You fail to repair the item.
        return true;
      }
      let left = REPAIR_AMOUNT;
      for (const pile of piles) {
        if (left <= 0) break;
        const take = Math.min(left, pile.amount);
        pile.consume(take);
        left -= take;
      }
      const back = bringBack(head, of, by);
      if (!back) return true;
      back.setHits(back.hitsMax);
      by.sound(0x23b);
      by.tellCliloc(1044279); // You repair the item.
      shard.emit('repaired', { ...engine.describe(by), automaton: back.serial, kind: back.kind });
      return true;
    }

    /** A broken automaton stands again beside its owner, and its head is gone. */
    function bringBack(head: Thing, of: Broken, by: Being): Creature | undefined {
      const back = pets()?.unstable(of.id, { map: by.map, x: by.x, y: by.y, z: by.z });
      head.remove();
      const rest = { ...brokenList() };
      delete rest[of.id];
      store.set('broken', rest);
      if (!back) by.tell('Your automaton could not be brought back.');
      return back;
    }

    /** The broken heads in someone's pack that are their own: what a veterinarian may raise, from Time of Legends. */
    const brokenOf = (by: Being): { head: Thing; name: string; kind: string }[] =>
      !tol() || !by.pack
        ? []
        : everything(by.pack).flatMap((head) => {
            const of =
              head.kind === KIND_OF_HEAD
                ? (head.data['automaton'] as Broken | undefined)
                : undefined;
            return of && of.owner === by.serial ? [{ head, name: of.name, kind: of.kind }] : [];
          });

    /** A veterinarian raises a broken automaton, for nothing: it stands again beside its owner, as a ghost raised would. */
    function revive(head: Thing, by: Being): boolean {
      const of = head.data['automaton'] as Broken | undefined;
      if (!tol() || !of || of.owner !== by.serial || !inPack(head, by)) return false;
      const back = bringBack(head, of, by);
      if (!back) return false;
      shard.emit('repaired', {
        ...engine.describe(by),
        automaton: back.serial,
        kind: back.kind,
        vet: true,
      });
      return true;
    }

    function obeys(pet: Being, master: Being): boolean {
      if (!isAutomaton(pet.kind) || master.isStaff) return true;
      if (master.baseSkill('Tinkering') >= 100) return true;
      master.tellCliloc(1157043); // You lack the skill to command this Automaton.
      return false;
    }

    // A broken head stays with its owner: not dropped, traded nor handed to another.
    const isBroken = (thing: Thing): boolean => thing.kind === KIND_OF_HEAD;
    forbid('drop', (_by, thing) => (isBroken(thing) ? 'That item cannot be dropped.' : undefined)); // 1076254
    forbid('trade', (_by, offer) =>
      offer.thing && isBroken(offer.thing) ? 'That item cannot be traded.' : undefined,
    ); // 1076256
    forbid('put', (by, offer) =>
      isBroken(offer.thing) && 'isPlayer' in offer.into && !offer.into.is(by)
        ? 'That item cannot be traded.'
        : undefined,
    );

    function status(): AutomatonStatus {
      return {
        pets: shard
          .everyone()
          .filter((one) => !one.isPlayer && isAutomaton(one.kind))
          .map((one) => ({
            serial: one.serial,
            name: one.name,
            kind: one.kind,
            master: one.masterSerial ?? null,
          })),
        broken: Object.values(brokenList()).map((one) => ({
          head: one.head,
          owner: one.owner,
          name: one.name,
          kind: one.kind,
        })),
      };
    }

    provide('kotl-automatons', {
      activate,
      broken,
      repair,
      obeys,
      brokenOf,
      revive,
      nameOf,
      status,
    } satisfies KotlAutomatons);
  },
  {
    about:
      "Time of Legends' Kotl automaton (Publish 94): the head a grandmaster tinker makes of recipe 458 and brings to life, of its metal; obeying only a grandmaster tinker; broken at zero health to a head mended with 75 of its metal. The blackrock automaton breaks and is mended alike.",
    since: 'tol',
  },
);
