import { spell } from '@uojs/server/scripting';
import { buffIcons } from '../../../combat/_buff-icons.ts';

/**
 * Reactive Armor from Age of Shadows on: on until it is cast again, it
 * raises physical resistance by fifteen and a twentieth of Inscription, and
 * lowers the four elemental resistances by five each.
 */
export default spell('Reactive Armor', {
  book: 7,
  circle: 1,
  words: 'Flam Sanct',
  reagents: ['garlic', "spiders' silk", 'sulfurous ash'],
  gesture: 236,
  since: 'aos',
  cast: (caster, _target, magic) => {
    const physical = 15 + Math.trunc(caster.skill('Inscription') / 20);
    const on = magic.toggleWard('reactive armour', {
      physical,
      fire: -5,
      cold: -5,
      poison: -5,
      energy: -5,
    });
    magic.glow(caster, 0x376a, 9, 32, on ? 0x1e9 : 0x1ed);
    // Its icon, from Mondain's Legacy on: physical resistance up, and the four others down by five.
    if (on) buffIcons(caster)?.show(caster, 'reactive armor', { args: [physical, 5, 5, 5, 5] });
    else buffIcons(caster)?.hide(caster, 'reactive armor');
  },
});
