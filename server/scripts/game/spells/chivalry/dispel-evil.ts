import { spell } from '@uojs/server/scripting';
import { sparedByArea } from '../../magic/_indirect.ts';
import { chivalry } from './_paladin.ts';

/** Within eight paces: what was summoned may be sent back, the evil may flee, and those in a necromancer's form lose stamina and mana. A paladin's spell, from Age of Shadows on. */
export default spell('Dispel Evil', {
  book: 204,
  circle: 1,
  words: 'Dispiro Malas',
  skill: 35,
  mana: 10,
  tithing: 10,
  castSeconds: 0.25,
  walking: true,
  since: 'aos',
  // Everyone about the paladin whom they may harm and who is not their own, in their sight or out of it.
  cast: (caster, _target, magic) =>
    chivalry(caster)?.dispelEvil(
      caster,
      magic
        .near(caster, 8)
        .filter(
          (who) =>
            !who.is(caster) &&
            !who.invulnerable &&
            caster.engine.forbidden('harm', caster, who) === undefined &&
            !sparedByArea(caster, who),
        ),
    ),
});
