import { client, item, system, type Being, type Thing } from '@uojs/server/scripting';
import type { Specials } from '../combat/_specials.ts';
import type { BuffIcons } from '../combat/_buff-icons.ts';
import { confirmSheet, previews, sample, windowKind } from '../_ui/index.ts';

/**
 * Bandages: the Healing skill (and Veterinary, for beasts).
 *
 * A bandage is used up when the work begins and does its good when the work
 * ends, some seconds later: quickly on someone else, slowly on oneself. Every
 * time the healer is hurt in between, their fingers slip, and each slip costs
 * the result. What the result is depends on the patient at the end: the dead
 * may be raised, the poisoned cured (and nothing else), the wounded healed.
 * From Age of Shadows on one who bleeds from a Bleed Attack has the bleeding
 * stopped (and nothing else), and nothing is done for the mortally wounded.
 * From Samurai Empire on a faction war horse is always raised by its own
 * master, whatever their skill.
 *
 * The numbers are the pre-AOS game's. The healer may walk about and do other
 * things meanwhile, as there; all that is asked is that they are beside the
 * patient, and alive, when the work is done.
 *
 * This file is two scripts: the kind of item a bandage is, and the system
 * that does the bandaging. The first hands every use to the second.
 */

/**
 * The numbers of the work, by era. Before Age of Shadows a bandage is used at
 * arm's length, any hurt makes the fingers slip, and a slip costs four
 * points of the healing. From it on it reaches two paces, only a real blow
 * makes them slip (more than 19 from a player, 26 from anything else; 18 and
 * 25 for a creature at the work), a slip costs a third and more of the
 * healing, the work is quicker, and Anatomy counts for less.
 */
interface Numbers {
  range: number;
  slipsAbove(healer: Being, by: Being | undefined): number;
  delay(healer: Being, patient: Being, beast: boolean): number;
  heals(skill: number, knowledge: number): readonly [least: number, most: number];
  afterSlips(heals: number, slips: number): number;
}
const PRE_AOS: Numbers = {
  range: 1,
  slipsAbove: () => 0,
  /** On oneself, about ten seconds, a little less for the nimble. On another, three to five seconds by the healer's dexterity, and five more to raise the dead. */
  delay: (healer, patient) =>
    patient.is(healer)
      ? 9.4 + 0.6 * ((120 - healer.dex) / 10)
      : (healer.dex >= 100 ? 3 : healer.dex >= 40 ? 4 : 5) + (patient.dead ? 5 : 0),
  heals: (skill, knowledge) => [knowledge / 5 + skill / 5 + 3, knowledge / 5 + skill / 2 + 10],
  afterSlips: (heals, slips) => heals - slips * 4,
};
const AOS: Numbers = {
  range: 2,
  slipsAbove: (healer, by) => (healer.isPlayer ? (by?.isPlayer ? 19 : 26) : by?.isPlayer ? 18 : 25),
  /** On oneself, eleven seconds less a twentieth of dexterity, at least four. On another, two seconds for a beast; for a person, four less a sixtieth of dexterity, and never under two. */
  delay: (healer, patient, beast) => {
    if (patient.is(healer)) return Math.max(4, Math.ceil(11 - healer.dex / 20));
    return beast ? 2 : Math.max(2, Math.ceil(4 - healer.dex / 60));
  },
  heals: (skill, knowledge) => [knowledge / 8 + skill / 5 + 4, knowledge / 6 + skill / 2.5 + 4],
  afterSlips: (heals, slips) => heals - heals * slips * 0.35,
};
/**
 * From High Seas' Publish 71 (21 July 2011): the work on oneself takes at
 * most eight seconds; a blow must be the harder to make the fingers slip, by
 * a twelfth of the healer's dexterity; and a healer of 80 Healing and 80
 * Anatomy at work on themselves tries, halfway through, to cure their poison
 * or stop their bleeding, by a chance of 25 for every point their two skills
 * pass 120 together, less for a stronger poison: what they then heal at the
 * end is divided by the poison's strength (three for a bleed).
 */
const HS: Numbers = {
  ...AOS,
  slipsAbove: (healer, by) => AOS.slipsAbove(healer, by) + Math.trunc(healer.dex / 12),
  delay: (healer, patient, beast) =>
    patient.is(healer)
      ? Math.min(8, AOS.delay(healer, patient, beast))
      : AOS.delay(healer, patient, beast),
};

/** The client's own words, by number. */
const Says = {
  tooFar: 500295, // You are too far away to do that.
  unseen: 500237, // Target can not be seen.
  who: 500948, // Who will you use the bandages on?
  notThat: 500970, // Bandages can not be used on that.
  notDamaged: 500955, // That being is not damaged!
  begin: 500956, // You begin applying the bandages.
  slip: 500961, // Your fingers slip!
  died: 500962, // You were unable to finish your work before you died.
  strayed: 500963, // You did not stay close enough to heal your target.
  raised: 500965, // You are able to resurrect your patient.
  notRaised: 500966, // You are unable to resurrect your patient.
  petNotRaised: 503256, // You fail to resurrect the creature.
  unskilled: 1049656, // You lack the skill to resurrect the dead.
  askOwner: 1049658, // The owner has been asked to sanctify the resurrection.
  noOwner: 1049659, // Neither the owner or friends of the pet are nearby to sanctify the resurrection.
  little: 500967, // You heal what little damage your patient had.
  barely: 500968, // You apply the bandages, but they barely help.
  finished: 500969, // You finish applying the bandages.
  cured: 1010058, // You have cured the target of all poisons.
  wereCured: 1010059, // You have been cured of all poisons.
  notCured: 1010060, // You have failed to cure your target!
  bound: 1060088, // You bind the wound and stop the bleeding
  noLongerBleeding: 1060167, // The bleeding wounds have healed, you are no longer bleeding!
  woundedSelf: 1005000, // You cannot heal yourself in your current state.
  woundedOther: 1010398, // You cannot heal that target in their current state.
} as const;

/** The work a healer has in hand. */
interface Work {
  patient: Being;
  slips: number;
  callOff(): void;
  /** When the work is done, by the game's clock (`engine.now()`). */
  endsAt: number;
  /** From High Seas: what the healing is divided by, for a poison or bleed cured halfway. */
  divideBy?: number;
  /** Worked with an enhanced bandage (a Fountain of Life's, game/features/heritage-items/index.ts): ten points more Healing to the healing. */
  enhanced?: boolean;
  /** Asked as the work is done, by whatever began it for the healer: false, and the bandage does nothing (it has said why). */
  keepOn?: () => boolean;
}

/** The layer a belt is worn on. */
const WAIST = 12;
/** An enhanced bandage's ten points of the healer's skill, to heal with (not to raise or cure). */
export const ENHANCED_BONUS = 10;

/**
 * A bandage used: who it is for is asked, as any bandage asks (an enhanced bandage's kind uses this). It goes by
 * the server's own "bandaging" system: the scripts are read with a number of the reading, so a script elsewhere
 * that imports this file has a copy of it of its own, not the one the system was set up in.
 */
export const useBandage = (thing: Thing, by: Being): void =>
  by.engine.service<{ use(healer: Being, bandage: Thing): void }>('bandaging')?.use(by, thing);

/** A bandage, used, asks who it is for. Every item with a bandage's graphic is one, however it came to be. */
export const bandage = item('bandage', {
  graphic: client.bandage,
  everyOne: true,
  onUse: (thing, by) => useBandage(thing, by),
});

const SANCTIFY_WINDOW = windowKind(0x7d4c, import.meta.url, "a pet's resurrection, to sanctify");

/**
 * A bonded pet's master asked to sanctify its resurrection by another's hand
 * (Veterinary here, Gift of Life in spellweaving.ts): OKAY stands for true.
 */
export const sanctifySheet = (pet: string) =>
  confirmSheet({
    title: 'Resurrection',
    text: `Wilt thou sanctify the resurrection of: ${pet}`,
    kind: SANCTIFY_WINDOW,
  });

previews(
  'sanctify a resurrection',
  {
    'a pet': () => sanctifySheet(`${sample.name(3)} the dragon`),
    'a long name': () => sanctifySheet('Ignatius Bartholomew, the Unbroken Steed of the North'),
  },
  {
    description:
      "A bonded pet's master, asked to let another raise it: by Veterinary, or a gift of life.",
    file: import.meta.url,
  },
);

export default system(
  'bandaging',
  ({ engine, shard, use, provide, onHurt, onPacket, after }) => {
    const working = new Map<number, Work>();
    /** The era's numbers. */
    const era = (): Numbers =>
      engine.era.atLeast('hs') ? HS : engine.era.atLeast('aos') ? AOS : PRE_AOS;
    const specials = (): Specials | undefined => use<Specials>('weapon-abilities');
    const icons = (): BuffIcons | undefined => use<BuffIcons>('buff-icons');

    /**
     * High Seas' self-cure, halfway through the work on oneself: the poison
     * or the bleeding, by a chance. What is then healed is divided by the
     * strength of what was cured (Publish 71).
     */
    function cureHalfway(healer: Being, work: Work): void {
      if (healer.dead || healer.gone || working.get(healer.serial) !== work) return;
      const level = healer.poisonLevel;
      const bleeding = specials()?.bleeding?.(healer) === true;
      if (level === undefined && !bleeding) return;
      const strength = level !== undefined ? level + 1 : 3;
      const chance =
        ((healer.skill('Healing') + healer.skill('Anatomy') - 120) * 25) / (strength * 20);
      if (chance < Math.random() * 100) return;
      if (level !== undefined) {
        if (!healer.cure(healer)) return;
        healer.tellCliloc(Says.wereCured);
      } else {
        specials()?.stopBleeding?.(healer);
        healer.tellCliloc(1060088); // You bind the wound and stop the bleeding
        healer.tellCliloc(1060167); // The bleeding wounds have healed, you are no longer bleeding!
      }
      work.divideBy = strength;
    }
    const atHand = (healer: Being, thing: Thing | undefined): thing is Thing =>
      thing !== undefined &&
      thing.graphic === client.bandage &&
      thing.exists &&
      healer.canReach(thing);

    // A hurt makes a healer's fingers slip: any at all before Age of Shadows, only a real blow from it on.
    onHurt((who, by, amount) => {
      const work = working.get(who.serial);
      if (!work || amount <= era().slipsAbove(who, by)) return;
      work.slips++;
      who.data['bandaging'] = {
        serial: work.patient.serial,
        name: work.patient.name,
        slips: work.slips,
      };
      who.tellCliloc(Says.slip);
    });

    /** Beasts are a veterinarian's work; people, and whatever else walks like one, a healer's. */
    const isBeast = (patient: Being): boolean => !patient.isPlayer && patient.body < 400;

    /**
     * A bonded pet's ghost brought back by Veterinary: at once
     * by its master's own hand; by anyone else's only once its master, within
     * three paces, sanctifies it.
     */
    function raisePet(healer: Being, pet: Being): void {
      const pets = use<{ resurrectPet(pet: Being, by: Being): boolean }>('pets');
      const master = pet.master;
      if (master?.is(healer)) {
        healer.tellCliloc(Says.raised);
        pets?.resurrectPet(pet, healer);
        return;
      }
      if (!master || master.map !== pet.map || master.distanceTo(pet) > 3)
        return healer.tellCliloc(Says.noOwner);
      healer.tellCliloc(Says.askOwner);
      sanctifySheet(pet.name).showThen(master, (answer) => {
        if (answer?.pressed !== true || pet.gone || !pet.dead) return;
        pets?.resurrectPet(pet, healer);
      });
    }

    /** Begins the work on a patient, as the client's "bandage self" or "bandage target" does: false, and why told, if it cannot. */
    function begin(
      healer: Being,
      thing: Thing,
      patient: Being | undefined,
      keepOn?: () => boolean,
    ): boolean {
      if (healer.dead) return false;
      if (!patient) return (void healer.tellCliloc(Says.notThat), false);
      if (
        !atHand(healer, thing) ||
        patient.map !== healer.map ||
        healer.distanceTo(patient) > era().range ||
        !healer.notices(patient)
      )
        return (void healer.tellCliloc(Says.tooFar), false);
      if (!healer.lineTo(patient)) return (void healer.tellCliloc(Says.unseen), false);
      if (
        !patient.dead &&
        !patient.poisoned &&
        patient.hits >= patient.hitsMax &&
        specials()?.bleeding?.(patient) !== true
      )
        return (void healer.tellCliloc(Says.notDamaged), false);
      const forbidden = patient.is(healer) ? undefined : engine.forbidden('help', healer, patient);
      if (forbidden !== undefined) return (void healer.tell(forbidden), false);

      engine.helped(healer, patient);
      // One patient at a time: starting again throws away the work in hand, and its bandage.
      working.get(healer.serial)?.callOff();
      icons()?.hide(healer, 'healing', 'veterinary');
      const enhanced = thing.kind === 'enhanced bandage';
      thing.consume();

      if (!patient.is(healer)) patient.tell(`${healer.name} : Attempting to heal you.`);
      healer.tellCliloc(Says.begin);
      const seconds = era().delay(healer, patient, isBeast(patient));
      const work: Work = {
        patient,
        slips: 0,
        callOff: after(seconds, () => finish(healer, patient)),
        endsAt: engine.now() + seconds,
        ...(enhanced ? { enhanced: true } : {}),
        ...(keepOn ? { keepOn } : {}),
      };
      working.set(healer.serial, work);
      // From High Seas' Publish 71 the healer has an icon for the work, counting down to its end: Veterinary's for a beast.
      icons()?.show(healer, isBeast(patient) ? 'veterinary' : 'healing', {
        seconds,
        args: [patient.name],
      });
      if (
        engine.era.atLeast('hs') &&
        patient.is(healer) &&
        healer.skill('Healing') >= 80 &&
        healer.skill('Anatomy') >= 80
      )
        after(seconds / 2, () => cureHalfway(healer, work));
      healer.data['bandaging'] = { serial: patient.serial, name: patient.name, slips: 0 };
      return true;
    }

    function finish(healer: Being, patient: Being): void {
      const slips = working.get(healer.serial)?.slips ?? 0;
      const divideBy = working.get(healer.serial)?.divideBy ?? 1;
      const enhanced = working.get(healer.serial)?.enhanced === true;
      const keepOn = working.get(healer.serial)?.keepOn;
      working.delete(healer.serial);
      delete healer.data['bandaging'];
      icons()?.hide(healer, 'healing', 'veterinary');
      if (healer.gone) return;
      if (healer.dead) return healer.tellCliloc(Says.died);
      if (patient.gone || patient.map !== healer.map || healer.distanceTo(patient) > era().range)
        return healer.tellCliloc(Says.strayed);
      // Let go by whatever began it (a shard's own system, deciding the healing would no longer do).
      if (keepOn && !keepOn()) return;

      // A creature of Despise's armies is healed by the better of the two (game/features/despise/index.ts).
      const beast =
        isBeast(patient) &&
        !(
          patient.data['despise'] !== undefined &&
          healer.skill('Healing') > healer.skill('Veterinary')
        );
      const [primary, secondary] = beast ? ['Veterinary', 'Animal Lore'] : ['Healing', 'Anatomy'];
      // What is held in hand may add to the healing skill a bandage is worked with (`bandageBonus`, points: Asclepius's 15, High Seas' Exodus Encounter),
      // and from Endless Journey a First Aid Belt worn at the waist (its 10, game/features/treasures-of-khaldun/index.ts), "that stacks with other healing bonuses".
      const skill =
        healer.skill(primary) +
        healer.inHands.reduce((sum, held) => sum + Number(held.data['bandageBonus'] ?? 0), 0) +
        healer
          .worn()
          .filter(({ layer }) => layer === WAIST)
          .reduce((sum, { thing }) => sum + Number(thing.data['bandageBonus'] ?? 0), 0);
      const knowledge = healer.skill(secondary);
      let learns = false;
      let heard = true;

      if (patient.dead) {
        // Only the accomplished can raise the dead, and not every time.
        learns = skill >= 80 && knowledge >= 80;
        const pet = !patient.isPlayer;
        // From Samurai Empire on a faction war horse is always raised by its own master.
        const ownWarHorse =
          pet &&
          engine.era.atLeast('se') &&
          patient.master?.is(healer) === true &&
          use<{ isWarHorse(who: Being): boolean }>('factions')?.isWarHorse(patient) === true;
        const raised = ownWarHorse || (learns && (skill - 68) / 50 - slips * 0.02 > Math.random());
        if (raised && pet) {
          raisePet(healer, patient);
          heard = false;
        } else if (raised) {
          healer.tellCliloc(Says.raised);
          patient.effect(0x376a, { speed: 10, duration: 16 });
          patient.sound(0x214);
          engine.offerResurrection(
            healer,
            patient,
            () => {
              if (!engine.resurrect(patient)) return;
              // From Time of Legends, raising another player is Spirituality (game/social/virtues.ts).
              use<{ raised(healer: Being, ghost: Being): void }>('virtues')?.raised(
                healer,
                patient,
              );
              // Raised by a player, a murderer pays for it.
              if (use<{ murdererPenalty(who: Being): boolean }>('law')?.murdererPenalty(patient))
                patient.recomputeStats();
            },
            { message: 'generic' },
          );
          heard = false;
        } else if (!learns && engine.era.atLeast('aos'))
          healer.tellCliloc(Says.unskilled); // From Age of Shadows on, one who never could is told so.
        else healer.tellCliloc(pet ? Says.petNotRaised : Says.notRaised);
      } else if (patient.poisonLevel !== undefined) {
        // Poison comes first: a bandage spent on the poisoned does nothing for their wounds.
        healer.tellCliloc(Says.finished);
        learns = skill >= 60 && knowledge >= 60;
        if (
          learns &&
          (skill - 30) / 50 - patient.poisonLevel * 0.1 - slips * 0.02 > Math.random() &&
          patient.cure(healer)
        ) {
          if (!patient.is(healer)) healer.tellCliloc(Says.cured);
          patient.tellCliloc(Says.wereCured);
        } else healer.tellCliloc(Says.notCured);
      } else if (specials()?.bleeding?.(patient) === true) {
        // A bandage spent on one who bleeds stops the bleeding, and does nothing for their wounds.
        specials()?.stopBleeding?.(patient);
        healer.tellCliloc(Says.bound);
        patient.tellCliloc(Says.noLongerBleeding);
      } else if (specials()?.wounded(patient) === true) {
        // Nothing heals the mortally wounded.
        healer.tellCliloc(patient.is(healer) ? Says.woundedSelf : Says.woundedOther);
        heard = false;
      } else if (patient.hits >= patient.hitsMax) {
        healer.tellCliloc(Says.little);
      } else {
        learns = true;
        // An enhanced bandage heals as if the healer had ten points more.
        const healing = skill + (enhanced ? ENHANCED_BONUS : 0);
        if ((healing + 10) / 100 - slips * 0.02 > Math.random()) {
          const [least, most] = era().heals(healing, knowledge);
          let heals = least + Math.random() * (most - least);
          if (beast) heals += patient.hitsMax / 100;
          heals = era().afterSlips(heals, slips) / divideBy;
          // A loyalty city's trade deal with the Guild of Healers: 5% more (game/features/city-loyalty/index.ts).
          heals *=
            1 +
            (use<{ bandageBonus(healer: Being): number }>('city-loyalty')?.bandageBonus(healer) ??
              0) /
              100;
          healer.tellCliloc(heals < 1 ? Says.barely : Says.finished);
          const before = patient.hits;
          patient.heal(Math.max(1, Math.floor(heals)), healer);
          engine.announce('player.healed', {
            healer: engine.describe(healer),
            patient: engine.describe(patient),
            amount: patient.hits - before,
          });
          // From High Seas' Publish 82, aggression against the creatures the patient is fighting (game/law/crime.ts).
          use<{ healed(healer: Being, patient: Being, amount: number): void }>('law')?.healed(
            healer,
            patient,
            patient.hits - before,
          );
        } else {
          healer.tellCliloc(Says.barely);
          heard = false;
        }
      }

      if (heard) patient.sound(0x57);
      if (learns) {
        healer.checkSkill(secondary, knowledge / 120);
        healer.checkSkill(primary, skill / 120);
      }
    }

    // A double-click on a bandage: who is it for?
    function askWho(healer: Being, thing: Thing): void {
      healer.reveal();
      healer.tellCliloc(Says.who);
      healer.pickThen(
        (picked) => {
          if (!picked) return;
          // A plague beast lord's innards: its bleeding wounds are patched with a bandage, near or not (game/creatures/monsters/slimes-and-worms/plague-beast-dissection.ts).
          if (picked.thing && !picked.being) {
            const patched = use<{ bandage(by: Being, target: Thing): boolean | undefined }>(
              'plague-beast-dissection',
            )?.bandage(healer, picked.thing);
            if (patched !== undefined) {
              if (patched && thing.exists) thing.consume(1);
              return;
            }
          }
          begin(healer, thing, picked.being);
        },
        undefined,
        { mood: 'helpful' },
      );
    }

    provide('bandaging', {
      /** A bandage double-clicked: who is it for? */
      use: askWho,
      /** Begins work with a bandage on a patient without a cursor, as the client's "bandage self" or "bandage target" does (a creature binding its own wounds): false if it could not. */
      begin: (healer: Being, bandage: Thing, patient: Being, keepOn?: () => boolean): boolean =>
        begin(healer, bandage, patient, keepOn),
      /** How far from the healer a patient may be, in the era: one tile before Age of Shadows, two from it. */
      reach: (): number => era().range,
      /** When, by the game's clock, the work in a healer's hands is done; nothing if there is none. */
      endsAt: (healer: Being): number | undefined => working.get(healer.serial)?.endsAt,
    });

    // The client's "bandage self" and "bandage target" keys name the bandage and the patient in one packet:
    // 0xBF, its length, the number 0x2C, then the two serials. The rest of 0xBF's family is the server's.
    onPacket(0xbf, (healer, packet) => {
      const bytes = Buffer.from(packet);
      if (bytes.length < 13 || bytes.readUInt16BE(3) !== 0x2c) return false;
      const thing = shard.thing(bytes.readUInt32BE(5));
      const patient = shard.being(bytes.readUInt32BE(9));
      if (!thing || !patient) return true;
      // On the one clock a player's actions share: too soon after another, they are told to wait.
      if (!healer.takeAction()) return true;
      if (healer.dead || thing.graphic !== client.bandage) return true;
      if (!atHand(healer, thing)) {
        healer.tellCliloc(Says.tooFar);
        return true;
      }
      // A cursor waiting for something else is put away.
      healer.cancelPick();
      healer.reveal();
      begin(healer, thing, patient);
      return true;
    });
  },
  'Healing with bandages: binding wounds, curing poison, and bringing back the dead, for people and for beasts.',
);
