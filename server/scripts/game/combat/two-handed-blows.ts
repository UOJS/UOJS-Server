import { client, system, type Being, type Stat, type Thing } from '@uojs/server/scripting';
import { STAVES } from './_maces.ts';
import { canStun, endStun, stun } from './_stun.ts';
import type { TwoHandedBlows } from './_two-handed.ts';

/**
 * The special blows of two-handed weapons before Age of Shadows. They came
 * with Publish 5 (27 April 2000, "the Renaissance Publish"), and from Age of
 * Shadows on every weapon has moves its holder chooses in their place
 * (weapon-abilities.ts). These come of themselves, now and then, with a blow
 * that lands:
 *
 * - A mace's crushing blow is half as hard again. Staves have none.
 * - A sword's concussion blow, which is an axe's or a pole arm's, halves the
 *   victim's intelligence for thirty seconds. One who has a concussion cannot
 *   be given another until it passes.
 * - A spear's paralyzing blow holds the victim fast four seconds, as a
 *   wrestler's stun punch does (_stun.ts).
 *
 * As Publish 13 (August 2001) has it, the chance is a quarter of the
 * attacker's Anatomy in per cent (ten in a hundred at 40, twenty-five at 100),
 * monsters suffer them as players do, and a creature or a person of the land
 * with the Anatomy and such a weapon in hand strikes them too.
 */
const ANATOMY_SHARE = 0.25;
const CRUSH_PERCENT = 50;
const CONCUSSION_SECONDS = 30;
const BLOW_SOUND = 0x11c;
const AXE_SOUND = 0x308;
/** Where a being's script data keeps until when, by the game's clock, they have a concussion. */
const CONCUSSED = 'concussedUntil';
const CONCUSSION = 'concussion';

type Lower = (who: Being, name: string, offsets?: Partial<Record<Stat, number>>) => void;

export default system(
  'two-handed-blows',
  ({ engine, shard, provide, use, onDeath }) => {
    /** The weapon for the hand that someone holds in both of theirs, if they do. */
    const inBothHands = (who: Being): Thing | undefined => {
      const held = who
        .worn()
        .find(
          ({ layer, thing }) =>
            layer === client.layers.twoHanded || thing.arms?.weapon?.twoHanded === true,
        )?.thing;
      const weapon = held?.arms?.weapon;
      return weapon && !weapon.ranged ? held : undefined;
    };
    const lucky = (who: Being): boolean =>
      Math.random() * 100 < who.skill('Anatomy') * ANATOMY_SHARE;
    const lower: Lower = (who, name, offsets) =>
      use<{ lower: Lower }>('afflictions')?.lower(who, name, offsets);

    function crush(attacker: Being): number {
      const held = inBothHands(attacker);
      if (
        !held ||
        held.arms?.weapon?.skill !== 'Mace Fighting' ||
        STAVES.has(held.graphic) ||
        !lucky(attacker)
      )
        return 0;
      attacker.tell('You deliver a crushing blow!');
      attacker.sound(BLOW_SOUND);
      return CRUSH_PERCENT;
    }

    function landed(attacker: Being, target: Being): void {
      if (target.dead) return;
      const held = inBothHands(attacker);
      const weapon = held?.arms?.weapon;
      if (weapon?.skill === 'Fencing') {
        if (!canStun(target) || !lucky(attacker)) return;
        attacker.tell('You deliver a paralyzing blow!');
        target.tell('You receive a paralyzing blow!');
        attacker.sound(BLOW_SOUND);
        stun(target);
      } else if (weapon?.skill === 'Swordsmanship') {
        if (target.data[CONCUSSED] !== undefined || !lucky(attacker)) return;
        attacker.tell('You deliver a concussion blow!');
        target.tell('You receive a concussion blow!');
        attacker.sound(weapon.axe ? AXE_SOUND : BLOW_SOUND);
        concuss(target);
      }
    }

    function concuss(target: Being): void {
      const until = engine.now() + CONCUSSION_SECONDS;
      target.data[CONCUSSED] = until;
      lower(target, CONCUSSION, { int: -Math.floor(target.rawStats.int / 2) });
      engine.later(CONCUSSION_SECONDS, () => {
        if (target.gone || target.data[CONCUSSED] !== until) return;
        delete target.data[CONCUSSED];
        lower(target, CONCUSSION);
        target.tellCliloc(1005033); // You recover from your concussion.
      });
    }

    onDeath((victim) => {
      endStun(victim);
      if (victim.data[CONCUSSED] === undefined) return;
      delete victim.data[CONCUSSED];
      lower(victim, CONCUSSION);
    });

    // Reading the scripts again puts everyone's stats right (afflictions.ts): nobody has a concussion any longer.
    for (const who of shard.everyone()) delete who.data[CONCUSSED];

    provide('two-handed-blows', { crush, landed } satisfies TwoHandedBlows);
  },
  {
    about:
      "Two-handed weapons' special blows, from Renaissance until Age of Shadows, by the attacker's Anatomy: a mace crushes, a sword, axe or pole arm gives a concussion, and a spear holds its victim fast.",
    since: 'uor',
    until: 'aos',
    after: ['afflictions'],
  },
);
