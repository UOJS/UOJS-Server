import { spell } from '@uojs/server/scripting';

/** Adds to the armour of every player around a spot, for a time. A spell of the fourth circle. */
export default spell('Arch Protection', {
  book: 26,
  circle: 4,
  words: 'Vas Uus Sanct',
  reagents: ['garlic', 'ginseng', 'mandrake root', 'sulfurous ash'],
  gesture: 215,
  // Before Age of Shadows; from it on, arch-protection-aos.ts.
  until: 'aos',
  target: 'spot',
  cast: (_caster, { spot }, magic) => {
    if (!spot) return;
    magic.soundAt(spot, 0x299);
    for (const one of magic.near(spot, 3)) {
      if (one.dead || !one.isPlayer) continue;
      if (magic.armour(one, Math.floor(magic.magery / 10 + 1), Math.min(magic.magery * 1.2, 144)))
        magic.glow(one, 0x375a, 9, 20, 0x1f7);
    }
  },
});
