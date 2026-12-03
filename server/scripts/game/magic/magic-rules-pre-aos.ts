import { system, type Being } from '@uojs/server/scripting';
import { dice, type MagicRules } from './_magic-rules.ts';

/** The bodies the client counts among people's that are not living people: ghosts. */
const GHOSTLY: ReadonlySet<number> = new Set([402, 403, 607, 608, 970]);

/**
 * The numbers of Magery before Age of Shadows.
 *
 * Half a second to cast, and a quarter more for each circle past the first.
 * A blow breaks any spell but one of the first circle, unless Protection
 * holds. A spell's damage is its own dice, three quarters of that if the
 * target resists, and more or less by the caster's Evaluating Intelligence
 * and Magery against the target's Resisting Spells; beasts and monsters take
 * it twice as hard. A blessing or a curse is a point and a tenth of Magery,
 * for a second and a fifth for each point of it.
 */
export default system(
  'magic-rules',
  ({ provide }) => {
    const magery = (who: Being): number => who.skill('Magery');
    /** Whether someone has a person's body: the client's human bodies, less the ghosts', and the gargoyles' two. */
    const humanBody = (who: Being): boolean =>
      (who.bodyType === 'human' && !GHOSTLY.has(who.body)) || who.body === 694 || who.body === 695;

    /** How much harder or softer a spell lands for the caster's Evaluating Intelligence and Magery against the target's resistance. */
    function damageScalar(caster: Being, target: Being): number {
      const evaluation = caster.skill('Evaluating Intelligence');
      const resist = target.skill('Resisting Spells');
      let scalar = 1 + (evaluation - resist) / (evaluation > resist ? 500 : 200);
      scalar += (magery(caster) - 100) / 400;
      // Beasts and monsters take spells twice as hard as people do: any body but a person's, as the client sorts bodies.
      if (!target.isPlayer && !humanBody(target)) scalar *= 2;
      return Math.max(0, scalar);
    }

    const rules: MagicRules = {
      castSeconds: (_caster, circle) => 0.5 + (circle - 1) * 0.25,
      // Before Age of Shadows nothing worn hastens or cheapens a spell.
      recoverySeconds: (_caster, setting) => setting,
      manaCost: (_caster, mana, scalar = 1) => Math.trunc(mana * scalar),
      reagentsSpared: () => false,
      staysInHand: () => false,
      // The first circle is too quick to interrupt; Protection is a chance that a blow will not.
      disturbed: (who, circle) => circle !== 1 && !(who.wards.protection > Math.random() * 100),
      // The nearer the spell was to being cast, the sooner another may be begun.
      afterDisturbSeconds: (progress) => Math.max(0.2, 1 - Math.sqrt(progress)),
      delaySeconds: () => 0.5,
      heldFizzles: () => false,
      newCastCancelsAim: () => false,

      strike(caster, target, base, options, resisted) {
        let damage = base;
        if (options.cap !== undefined)
          damage = Math.min(options.cap, damage * damageScalar(caster, target));
        if (resisted()) damage *= options.resisted ?? 0.75;
        if (options.cap === undefined) damage *= damageScalar(caster, target);
        return { amount: damage };
      },

      statChange: (_curse, caster) => ({
        offset: 1 + Math.floor(magery(caster) * 0.1),
        seconds: magery(caster) * 1.2,
      }),

      /** Magery and Poisoning together decide how strong, less with distance; a master's has a chance of being deadly. */
      poisonLevel(caster, target) {
        let total = magery(caster) + caster.skill('Poisoning');
        const away = Math.hypot(target.x - caster.x, target.y - caster.y);
        if (away >= 3) total -= (away - 3) * 10;
        return total >= 200 && Math.random() < 0.1 ? 3 : total > 170 ? 2 : total > 130 ? 1 : 0;
      },

      /**
       * Almost always resisted (at the spell's own chance, which tests and
       * trains Resisting Spells as any resist does), and ruinous when not: up
       * to a hundred points of mana gone, or all of it to a vampire.
       */
      drain(caster, target, toCaster, _resistChance, resisted) {
        if (resisted()) return;
        const taken = toCaster
          ? Math.min(target.mana, caster.manaMax - caster.mana)
          : target.mana >= 100
            ? dice(1, 100)
            : target.mana > 0
              ? dice(1, target.mana)
              : 0;
        if (taken <= 0) return;
        target.setMana(target.mana - taken);
        if (toCaster) caster.setMana(caster.mana + taken);
      },

      cureFactor: () => 1750,
      nightSightLevel: (caster) => Math.floor((26 * magery(caster)) / 100),
    };
    provide('magic-rules', rules);
  },
  {
    about:
      'The numbers of Magery before Age of Shadows: how long a spell takes, what breaks it, how its harm is reckoned and resisted, and how strong its blessings, curses, poison and drains are.',
    until: 'aos',
  },
);
