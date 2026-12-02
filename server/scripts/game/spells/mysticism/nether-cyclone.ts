import { spell } from '@uojs/server/scripting';
import { boostOf, chaos, dice, stormTiles } from './_mystic.ts';

/**
 * A cyclone of the nether on everyone within three tiles of a spot: two
 * thirds of the caster's Mysticism and half their Focus or Imbuing, and one
 * to six more, of chaos; and a third as much of their stamina and of their
 * mana taken for ten seconds, the less the further their Resisting Spells is
 * above half the caster's two skills. Only what was taken is given back. A
 * mystic's spell of the eighth circle, from Stygian Abyss on.
 */
export default spell('Nether Cyclone', {
  book: 692,
  circle: 8,
  words: 'Grav Hur',
  reagents: ['mandrake root', 'nightshade', 'sulfurous ash', 'bloodmoss'],
  target: 'spot',
  since: 'sa',
  cast: (caster, { spot }, magic) => {
    if (!spot) return;
    magic.soundAt(spot, 0x64f);
    for (const tile of stormTiles(spot))
      magic.after(0.1 + Math.random() * 0.2, () =>
        magic.sparkleAt({ ...tile, z: spot.z }, 0x375a, 0),
      );
    const mystic = caster.skill('Mysticism');
    const boost = boostOf(caster);
    for (const one of magic.around(spot, 3)) {
      magic.glow(one, 0x374a, 1, 15, 0);
      const damage = (mystic + boost / 2) * 0.66 + dice(1, 6);
      magic.strike(one, damage, { scaled: false, kinds: chaos(caster) });
      // A third of it from each of stamina and mana: less, the further their resistance is above half the caster's two skills.
      const over = one.skill('Resisting Spells') - (mystic + boost) / 2;
      const share = over > 0 ? Math.max(0, 1 - over / 100) : 1;
      const stam = Math.min(one.stam, Math.trunc((damage / 3) * share));
      const mana = Math.min(one.mana, Math.trunc((damage / 3) * share));
      if (stam > 0) one.setStam(one.stam - stam);
      if (mana > 0) one.setMana(one.mana - mana);
      if (stam + mana > 0)
        magic.after(10, () => {
          if (one.dead || one.gone) return;
          one.setStam(Math.min(one.stamMax, one.stam + stam));
          one.setMana(Math.min(one.manaMax, one.mana + mana));
        });
    }
  },
});
