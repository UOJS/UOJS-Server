import type { Being } from '@uojs/server/scripting';

/**
 * What stands in the way of taking on one guise while in another: the
 * necromancers' and arcanists' forms, Polymorph and Incognito, as each
 * spell looks at the rest before it is cast. Asked of the disguises,
 * transformations, moves, tribes and factions systems, each if it is
 * running.
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */

interface Guises {
  disguise: 'incognito' | 'polymorph' | 'kit' | undefined;
  /** A necromancer's or an arcanist's form, by its spell's name. */
  form: string | undefined;
  /** A ninja's Animal Form. */
  animal: boolean;
  /** In the savage tribe's paint. */
  painted: boolean;
  /** Carrying a town's sigil. */
  sigil: boolean;
}

function guisesOf(who: Being): Guises {
  const engine = who.engine;
  const formOf = (name: string): string | undefined =>
    engine.service<{ formOf(who: Being): string | undefined }>(name)?.formOf(who);
  return {
    disguise: engine.service<{ kind(who: Being): Guises['disguise'] }>('disguises')?.kind(who),
    form: formOf('transformations'),
    animal: formOf('moves') !== undefined,
    painted: engine.service<{ painted(who: Being): boolean }>('tribes')?.painted(who) === true,
    sigil:
      engine.service<{ carriesSigil(who: Being): boolean }>('factions')?.carriesSigil(who) ===
        true ||
      engine.service<{ carriesSigil(who: Being): boolean }>('vvv')?.carriesSigil(who) === true,
  };
}

/** What a fizzled spell says: a form begun under Incognito comes to nothing. */
export const FIZZLES = 'The spell fizzles.'; // 502632

/**
 * Why a necromancer's or an arcanist's form may not be taken now, in the
 * order the game asks: a sigil, Polymorph, a disguise kit, Animal Form; under
 * Incognito it fizzles (`FIZZLES`). Not while flying, but for a form that
 * allows it (`whileFlying`: Vampiric Embrace). Another such form does not
 * stand in the way: it is undone as the new one is taken.
 */
export function transformationProblem(who: Being, whileFlying = false): string | undefined {
  const g = guisesOf(who);
  if (g.sigil) return "You can't do that while carrying the sigil."; // 1061632
  if (g.disguise === 'polymorph') return "You can't do that while polymorphed."; // 1061628
  if (g.disguise === 'kit') return "You can't do that while disguised."; // 1061631
  if (g.animal) return 'You cannot cast that spell in this form.'; // 1061091
  if (who.flying && !whileFlying) return 'You are flying.'; // 1112567
  if (g.disguise === 'incognito') return FIZZLES;
  return undefined;
}

/** Why Polymorph may not be cast now, besides what the spell asks itself: a sigil, a form, savage paint. */
export function polymorphProblem(who: Being): string | undefined {
  const g = guisesOf(who);
  if (g.sigil) return 'You cannot polymorph while you have a Town Sigil'; // 1010521
  if (g.form !== undefined) return 'You cannot polymorph while in that form.'; // 1061633
  if (g.painted) return 'You cannot polymorph while wearing body paint'; // 1042512
  return undefined;
}

/** Why Incognito may not be cast now, besides what the spell asks itself: a sigil, savage paint. */
export function incognitoProblem(who: Being): string | undefined {
  const g = guisesOf(who);
  if (g.sigil) return 'You cannot incognito if you have a sigil'; // 1010445
  if (g.painted) return 'You cannot use incognito while wearing body paint'; // 1042402
  return undefined;
}
