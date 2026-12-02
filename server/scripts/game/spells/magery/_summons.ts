import type { Being, SpellScript } from '@uojs/server/scripting';
import type { Pets } from '../../creatures/pets.ts';

/**
 * What the summoning spells have in common. What is summoned, whom it
 * serves and for how long it stays is the pets system's
 * (game/creatures/pets.ts); a spell says which kind and for how long.
 */
type Cast = SpellScript['cast'];
const SUMMON_SOUND = 0x217;

export const pets = (caster: Being): Pets | undefined => caster.engine.service<Pets>('pets');

/** Four seconds for each point of the caster's Magery: what the elementals, the daemon and a summoned beast are given. */
export const byMagery = (caster: Being): number => caster.skill('Magery') * 4;
/** Eighty seconds to two minutes: what a blade spirit or an energy vortex is given. From Age of Shadows on, two minutes for blade spirits and a minute and a half for a vortex. */
export const briefly = (caster: Being, kind: string): number =>
  caster.engine.era.atLeast('aos')
    ? kind === 'energy vortex'
      ? 90
      : 120
    : 80 + Math.floor(Math.random() * 40);

/** Why a caster cannot summon a kind now, if they cannot: asked before the words are spoken. */
export const canSummon =
  (kind: string): NonNullable<SpellScript['canCast']> =>
  (caster) =>
    pets(caster)?.summonProblem(caster, kind);

/** A spell that calls up one of a kind beside the caster, to serve them. */
export const serves =
  (kind: string): Cast =>
  (caster) => {
    const made = pets(caster)?.summon(caster, kind, byMagery(caster));
    if (made) made.sound(SUMMON_SOUND);
  };

/** A spell that looses one of a kind at a spot, to go for whatever is nearest. */
export const loosed =
  (kind: string): Cast =>
  (caster, { spot }) => {
    if (!spot) return;
    const made = pets(caster)?.summon(caster, kind, briefly(caster, kind), {
      wild: true,
      at: spot,
    });
    if (made) made.sound(0x212);
  };
