import { spell } from '@uojs/server/scripting';
import { dice, stormTiles } from './_mystic.ts';

/** Hail on everyone within two tiles of a spot: fifty-two to fifty-six of cold, shared out among more than two. A mystic's spell of the seventh circle, from Stygian Abyss on. */
export default spell('Hail Storm', {
  book: 691,
  circle: 7,
  words: 'Kal Des Ylem',
  reagents: ['black pearl', 'bloodmoss', 'mandrake root', 'dragon blood'],
  target: 'spot',
  notInTown: true,
  since: 'sa',
  // Time of Legends' Publish 96: "Increased Hail Storm mana cost from 40 to 50". Its harm is shared as Chain Lightning's, as the same publish says, here in every era.
  manaFor: (caster) => (caster.engine.era.atLeast('tol') ? 50 : undefined),
  cast: (_caster, { spot }, magic) => {
    if (!spot) return;
    magic.soundAt(spot, 0x64f);
    for (const tile of stormTiles(spot))
      magic.after(0.1 + Math.random() * 0.2, () =>
        magic.sparkleAt({ ...tile, z: spot.z }, 0x3779, 0),
      );
    const caught = magic.around(spot, 2);
    for (const one of caught) {
      const force = dice(52, 5);
      magic.glow(one, 0x374a, 1, 15, 0);
      magic.strike(one, caught.length > 2 ? Math.trunc((force * 2) / caught.length) : force, {
        delayed: true,
        kinds: { cold: 100 },
      });
    }
  },
});
