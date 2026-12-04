import { spell, type Being } from '@uojs/server/scripting';
import { buffIcons } from '../../../combat/_buff-icons.ts';

/**
 * Magic Reflection from Age of Shadows on: it no longer turns spells back.
 * On until it is cast again, it lowers physical resistance by twenty-five
 * (less a twentieth of Inscription) and raises the four elemental ones by ten.
 *
 * From High Seas' Publish 69 (16 December 2010) it turns spells back again,
 * from a pool that each spell turned back wears down, and takes twenty from
 * physical resistance, not twenty-five, and five from its most: the pool, and
 * what casting it again does, are magic's (game/magic/magic.ts,
 * `poolReflection`).
 */
export default spell('Magic Reflection', {
  book: 36,
  circle: 5,
  words: 'In Jux Sanct',
  reagents: ['garlic', 'mandrake root', "spiders' silk"],
  gesture: 242,
  since: 'aos',
  cast: (caster, _target, magic) => {
    if (caster.engine.era.atLeast('hs')) {
      const later = caster.engine.service<{ poolReflection(caster: Being): void }>('magic');
      if (later) return later.poolReflection(caster);
    }
    const physical = -25 + Math.trunc(caster.skill('Inscription') / 20);
    const on = magic.toggleWard('magic reflection', {
      physical,
      fire: 10,
      cold: 10,
      poison: 10,
      energy: 10,
    });
    magic.glow(caster, 0x375a, 10, 15, on ? 0x1e9 : 0x1ed);
    // Its icon, from Mondain's Legacy on: physical resistance down, and the four others up by ten.
    if (on)
      buffIcons(caster)?.show(caster, 'magic reflection', {
        args: [physical, '+10', '+10', '+10', '+10'],
      });
    else buffIcons(caster)?.hide(caster, 'magic reflection');
  },
});
