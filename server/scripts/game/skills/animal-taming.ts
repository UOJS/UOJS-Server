import { client, skill, type Being, type Creature } from '@uojs/server/scripting';
import type { Pets } from '../creatures/pets.ts';
import type { PetTraining } from '../creatures/pet-training.ts';
import { TAMEABLE_FROM_TOL } from '../creatures/_pet-training.ts';

/**
 * Animal Taming, by the pre-AOS rules.
 *
 * The tamer picks an animal and talks to it, three or four times, a few
 * seconds apart, each time showing themselves if they were hidden. They
 * must stay within reach and in its sight, and the animal may not be hurt
 * meanwhile (the tamer may: a dragon bites while it is talked to). Nobody tries an animal that takes more
 * skill than they have, nor one somebody else is taming. Then comes the one
 * roll: next to nothing at just what the animal takes, even at twenty-five
 * points over, certain at fifty. An animal that has had masters before is
 * harder by six points for each, and one that has had five will have no
 * sixth; but a master it has had before tames it again without a roll.
 * Each time the tamer speaks to an animal that was never theirs, their
 * Animal Lore is exercised. What a master may then ask of it is the pets
 * system's (game/creatures/pets.ts).
 *
 * Some creatures take the attempt badly (dragons and wyrms, the nightmare,
 * the hiryus, the cu sidhe and the like: ANGERED): nineteen times in twenty
 * such a one is angered instead and turns on the tamer, and no taming is
 * begun. A ki-rin is tamed only by men, a unicorn only by women.
 *
 * In every era a creature tamed keeps nine
 * tenths of each of its skills (86 in a hundred if it was held fast while it
 * was being tamed, and a greater dragon 72 with its Magery at nine tenths,
 * the first time), each time it is tamed. One that must be beaten into
 * submission first (its kind's `subdueBeforeTame`: a fire beetle, a giant
 * beetle, a giant ice worm) cannot be tamed above a tenth of its health
 * unless it has had a master before (1054025), and one whose
 * kind says so (`statLossAfterTame`: those, and the hiryu and lesser hiryu)
 * loses half its strength, dexterity, intelligence and most hit points each
 * time it is tamed (Time of Legends' pet training
 * spares one tamed before, which is not Samurai Empire's). Only an elf may
 * tame a cu sidhe (a creature of Mondain's Legacy).
 *
 * Publish 97's new tameables (the shadow wyrm, the phoenix, the frost and
 * stygian drakes and the rest: game/creatures/_pet-training.ts) may be tamed only from Time
 * of Legends; and from it a creature tamed takes the slots and the taming its
 * power gives it (game/creatures/pet-training.ts).
 */
/** How near a tamer must be to begin, and to keep on: two and six paces before Age of Shadows, three and seven from it on. */
const reach = (by: {
  engine: { era: { atLeast(era: 'aos'): boolean } };
}): { begin: number; keep: number } =>
  by.engine.era.atLeast('aos') ? { begin: 3, keep: 7 } : { begin: 2, keep: 6 };
const PAUSE = 3;
/** What a tamer says to the animal, by the client's numbers: one of three sorts, then one of that sort. */
const COAXING: readonly (readonly [first: number, count: number])[] = [
  [502790, 4], // Will you be my friend? / I've always wanted a pet like you. / Don't be afraid. / I won't hurt you.
  [1005608, 6], // I promise to take good care of you. ... It would be mutually beneficial if we were to join forces.
  [1010593, 4], // Here... / Nice... / Good... / Come here...
];
/** The most masters a creature will have had. */
const MOST_MASTERS = 5;
/** The kinds that are angered by an attempt to tame them, written without spaces. */
const ANGERED: ReadonlySet<string> = new Set([
  'bloodfox',
  'colddrake',
  'cusidhe',
  'dimetrosaur',
  'dragon',
  'dragonwolf',
  'dreadspider',
  'dreadwarhorse',
  'frostdragon',
  'frostmite',
  'gallusaurus',
  'greaterdragon',
  'hiryu',
  'icewyrm',
  'lesserhiryu',
  'lion',
  'najasaurus',
  'nightmare',
  'osseinram',
  'paralithode',
  'phoenix',
  'reptalon',
  'runebeetle',
  'sabertoothedtiger',
  'saurosaurus',
  'serpentinedragon',
  'shadowwyrm',
  'skree',
  'stygiandrake',
  'swampdragon',
  'triceratops',
  'tsukiwolf',
  'whitewyrm',
]);
const bare = (kind: string | undefined): string =>
  (kind ?? '').toLowerCase().replace(/[^a-z]/g, '');
/** Who is taming an animal now, which it remembers while it lasts: the tamer's serial, and the latest the taming can end by the game's clock. */
const tamerOf = (animal: Being): number | undefined => {
  const kept = animal.data['tamedBy'] as { serial: number; until: number } | undefined;
  return kept && kept.until > animal.engine.now() ? kept.serial : undefined;
};

/** The masters a creature has had, by serial, as far as it remembers who they were. */
const ownersOf = (animal: Being): number[] =>
  Array.isArray(animal.data['owners']) ? (animal.data['owners'] as number[]) : [];
/** How many masters a creature has had, which it remembers. */
const mastersOf = (animal: Being): number =>
  Math.max(
    ownersOf(animal).length,
    typeof animal.data['masters'] === 'number' ? animal.data['masters'] : 0,
  );

/** Whether an animal must still be subdued: one that must be beaten into submission, never tamed before, above a tenth of its health. */
const mustBeSubdued = (animal: Being): boolean =>
  animal.natural?.subdueBeforeTame === true &&
  mastersOf(animal) === 0 &&
  animal.hits > animal.hitsMax / 10;

/** Scales each of a creature's skills to a share of what it was, to the tenth below. */
function scaleSkills(animal: Being, scalar: number): void {
  for (const name of client.skills) {
    const points = animal.skill(name);
    if (points > 0) animal.setSkill(name, Math.trunc(points * 10 * scalar) / 10);
  }
}

/** Scales a creature's stats and most hit points to a share of what they were; what it has left of each is kept, as far as the new most allows. */
function scaleStats(animal: Being, scalar: number): void {
  const [hits, stam, mana] = [animal.hits, animal.stam, animal.mana];
  for (const stat of ['str', 'dex', 'int'] as const)
    animal.setRawStat(stat, Math.max(1, Math.trunc(animal.rawStats[stat] * scalar)));
  animal.setHitsMax(Math.max(1, Math.trunc(animal.hitsMax * scalar)));
  animal.setHits(Math.min(hits, animal.hitsMax));
  animal.setStam(Math.min(stam, animal.stamMax));
  animal.setMana(Math.min(mana, animal.manaMax));
}

/** How long other skills are held while the cursor is up, or a taming goes on: freed the moment either ends. */
const HOLD_SECONDS = 40;

export default skill('Animal Taming', {
  use(by) {
    by.tellCliloc(502789); // Tame which animal?
    by.pickThen(
      (picked) => {
        // Other skills wait while the cursor is up; a cursor cancelled or refused frees them at once.
        if (!by.data['taming']) by.waitBeforeSkill(0);
        if (!picked) return;
        by.reveal();
        const pets = by.engine.service<Pets>('pets');
        const animal = picked.being as Creature | undefined;
        if (!pets || !animal) return by.tellCliloc(502801); // You can't tame that!
        if (animal.isPlayer) return by.tellCliloc(502469, animal); // That being cannot be tamed.
        const least = animal.natural?.taming;
        if (least === undefined || animal.summoned || animal.data['untamable'] === true)
          return by.tellCliloc(1049655, animal); // That creature cannot be tamed.
        if (animal.map !== by.map || by.distanceTo(animal) > reach(by).begin)
          return by.tellCliloc(500446); // That is too far away.
        if (!by.lineTo(animal)) return by.tellCliloc(500237); // Target cannot be seen.
        if (animal.masterSerial !== undefined) return by.tellCliloc(502804, animal); // That animal looks tame already.
        const kind = bare(animal.kind);
        // A ki-rin is tamed only by men, a unicorn only by women.
        if (kind === 'kirin' && by.female) return by.tellCliloc(1049653, animal); // That creature can only be tamed by males.
        if (kind === 'unicorn' && !by.female) return by.tellCliloc(1049652, animal); // That creature can only be tamed by females.
        // Only an elf may tame a cu sidhe.
        if (kind === 'cusidhe' && by.race !== 'elf') return by.tellCliloc(502801, animal); // You can't tame that!
        // Publish 97's new tameables, only from Time of Legends.
        if (!by.engine.era.atLeast('tol') && TAMEABLE_FROM_TOL.has(kind))
          return by.tellCliloc(502801, animal); // You can't tame that!
        if (by.data['taming']) return by.tellCliloc(500118); // You must wait a few moments to use another skill.
        if (pets.handsFull(by) + pets.slotsOf(animal) > pets.hands) return by.tellCliloc(1049611); // You have too many followers to tame that creature.
        /** Whether the tamer was its master before: such a one it takes back without a roll, however many it has had. */
        const former = ownersOf(animal).includes(by.serial);
        if (mastersOf(animal) >= MOST_MASTERS && !former) return by.tellCliloc(1005615, animal); // This animal has had too many owners and is too upset for you to tame.
        if (mustBeSubdued(animal)) return by.tellCliloc(1054025, animal); // You must subdue this creature before you can tame it!
        if (by.skill('Animal Taming') < least && !by.isStaff) return by.tellCliloc(502806, animal); // You have no chance of taming this creature.
        if (tamerOf(animal) !== undefined) return by.tellCliloc(502802, animal); // Someone else is already taming this.
        // Some take the attempt badly, nineteen times in twenty, and turn on the tamer.
        if (ANGERED.has(kind) && Math.random() <= 0.95) {
          by.tellCliloc(502805, animal); // You seem to anger the beast!
          const own = animal.natural?.sounds?.anger;
          const firstSound = animal.natural?.sound;
          if (own !== undefined) animal.sound(own);
          else if (firstSound !== undefined) animal.sound(firstSound + 1);
          if (by.engine.forbidden('harm', animal, by) === undefined) animal.attack(by);
          return;
        }
        // The roll runs over fifty points from a tenth under what it takes, six more for each master it has had.
        const needed = least + mastersOf(animal) * 6 - 0.1;

        by.data['taming'] = true;
        // While the taming lasts other skills wait, and as it ends, however it ends, they are free.
        by.waitBeforeSkill(HOLD_SECONDS);
        animal.data['tamedBy'] = { serial: by.serial, until: by.engine.now() + PAUSE * 6 };
        const animalHits = animal.hits;
        let left = 3 + Math.floor(Math.random() * 2);
        /** Whether it was held fast at any moment of the taming, which costs it more of its skills. */
        let heldFast = false;
        by.tellCliloc(1010597, by, { hue: 0x59 }); // *You start to tame the creature.*
        by.sayCliloc(1010598, { hue: 0x59, except: by }); // *begins taming a creature.*
        /** The taming is over: with a line over the animal, or one from the server, or none. */
        const end = (cliloc?: number, over = true): void => {
          delete by.data['taming'];
          if (!by.gone) by.waitBeforeSkill(0);
          if (!animal.gone && tamerOf(animal) === by.serial) delete animal.data['tamedBy'];
          if (cliloc) by.tellCliloc(cliloc, over && !animal.gone ? animal : undefined);
        };
        /** Speaking to an animal that was never theirs exercises a tamer's Animal Lore. */
        const lore = (): void => {
          if (!former) by.checkSkill('Animal Lore', by.skill('Animal Lore') / 120, animal);
        };
        const coax = (): void => {
          if (by.gone) return end();
          if (animal.gone || animal.dead) return end();
          if (animal.map !== by.map || by.distanceTo(animal) > reach(by).keep) return end(502795); // You are too far away to continue taming.
          if (by.dead) return end(502796); // You are dead, and cannot continue taming.
          if (!by.lineTo(animal)) return end(1049654, false); // You do not have a clear path to the animal you are taming, and must cease your attempt.
          if (animal.masterSerial !== undefined) return end(502804); // That animal looks tame already.
          if (mustBeSubdued(animal)) return end(1054025); // You must subdue this creature before you can tame it!
          if (animal.hits < animalHits) return end(502794); // The animal is too angry to continue taming.
          if (animal.paralyzed) heldFast = true;
          if (left-- > 0) {
            by.reveal();
            const [first, count] = COAXING[Math.floor(Math.random() * COAXING.length)]!;
            by.sayCliloc(first + Math.floor(Math.random() * count));
            lore();
            return by.engine.later(PAUSE, coax);
          }
          by.reveal();
          if (pets.handsFull(by) + pets.slotsOf(animal) > pets.hands) return end(1049611, false); // You have too many followers to tame that creature.
          lore();
          if (
            !former &&
            !by.checkSkill('Animal Taming', (by.skill('Animal Taming') - needed) / 50, animal) &&
            !by.isStaff
          )
            return end(502798); // You fail to tame the creature.
          const first = mastersOf(animal) === 0;
          if (first && kind === 'greaterdragon') {
            // A greater dragon keeps less of its skills than any, but nine tenths of its Magery (a hundred at least).
            const magery = Math.max(100, animal.skill('Magery') * 0.9);
            scaleSkills(animal, 0.72);
            if (animal.skill('Magery') > 0) animal.setSkill('Magery', Math.trunc(magery * 10) / 10);
          } else scaleSkills(animal, first && heldFast ? 0.86 : 0.9);
          // A dragon turtle hatchling tamed for the first time loses more than half of what it has left of each
          // skill (it keeps 45 in a hundred), each to be trained again to 100.
          if (first && kind === 'dragonturtlehatchling') scaleSkills(animal, 0.45);
          // From Time of Legends only the first taming costs it its stats.
          if (animal.natural?.statLossAfterTame && (!by.engine.era.atLeast('tol') || first))
            scaleStats(animal, 0.5);
          // It remembers each master it has had, and counts each once.
          if (!former) {
            animal.data['masters'] = mastersOf(animal) + 1;
            animal.data['owners'] = [...ownersOf(animal), by.serial];
          }
          pets.adopt(animal, by);
          by.engine.service<PetTraining>('pet-training')?.tamed(animal, by);
          by.engine.announce('pet.tamed', {
            pet: by.engine.describe(animal),
            master: by.engine.describe(by),
          });
          if (former)
            end(502797, false); // That wasn't even challenging.
          else end(502799); // It seems to accept you as master.
        };
        by.engine.later(PAUSE, coax);
      },
      undefined,
      { ground: false },
    );
    return HOLD_SECONDS;
  },
});
