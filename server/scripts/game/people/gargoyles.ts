import { system, type Being } from '@uojs/server/scripting';
import type { BuffIcons } from '../combat/_buff-icons.ts';
import { berserkOf } from './_gargoyles.ts';

/**
 * The gargoyles' own gifts, from Stygian Abyss on, for a gargoyle player:
 *
 * - Berserk: for every fifth of their health lost they deal 15% more with
 *   their weapons and 3% more with their spells, up to 60% and 12% at four
 *   fifths lost (laid on them as Damage Increase and Spell Damage Increase,
 *   `laid berserk`, under the usual caps), with the Berserk icon by their
 *   status bar saying how much while it lasts.
 * - Deadly Aim: five more Hit Chance Increase, and their cap at 50 where
 *   others' is 45 (45 too from High Seas' Publish 81); and Throwing never below 20 (game/combat/combat-rules-aos.ts and the
 *   server's skills).
 * - Mystic Insight and Master Artisan: Mysticism and Imbuing never below 30.
 * - Two more points of Mana Regeneration (game/combat/combat-rules-aos.ts).
 * - Their wings (flying.ts); no riding (game/creatures/mounts.ts), no quiver (game/items/quivers.ts),
 *   and the gear of their own people only (race-equipment.ts).
 *
 * A gargoyle learns nothing of Archery, which it cannot use, and nobody
 * else learns Throwing, which only a gargoyle's arms are made for.
 */

export default system(
  'gargoyles',
  ({ engine, shard, use, adjust, onHurt, onDeath, onLogin, every }) => {
    const sa = (): boolean => engine.era.atLeast('sa');
    const icons = (): BuffIcons | undefined => use<BuffIcons>('buff-icons');
    /** What Berserk last gave each player, so the icon is shown afresh only when it changes. */
    const shown = new Map<number, number>();

    /** Lays on a gargoyle what Berserk gives at their health now, and shows or hides its icon. */
    function berserk(who: Being): void {
      const gargoyle = sa() && who.isPlayer && who.race === 'gargoyle' && !who.dead;
      const { damage, spell } = gargoyle
        ? berserkOf(who.hits, who.hitsMax)
        : { damage: 0, spell: 0 };
      if (damage === (shown.get(who.serial) ?? 0)) return;
      if (damage > 0) {
        who.data['laid berserk'] = { damageIncrease: damage, spellDamage: spell };
        shown.set(who.serial, damage);
        icons()?.show(who, 'berserk', { args: [damage, spell] });
      } else {
        delete who.data['laid berserk'];
        shown.delete(who.serial);
        icons()?.hide(who, 'berserk');
      }
    }

    // Coming into the game, nothing is laid on them yet.
    onLogin((who) => {
      shown.delete(who.serial);
      berserk(who);
    });
    onHurt((who) => berserk(who));
    onDeath((victim) => berserk(victim));
    // Mending is not told: health is looked at every second.
    every(1, () => {
      for (const who of shard.players())
        if (who.race === 'gargoyle' || shown.has(who.serial)) berserk(who);
      for (const serial of [...shown.keys()]) if (!shard.being(serial)) shown.delete(serial);
    });

    adjust('skillGain', (who, skill) => {
      if (!sa() || !who.isPlayer) return undefined;
      if (skill === 'Archery' && who.race === 'gargoyle') return 0;
      if (skill === 'Throwing' && who.race !== 'gargoyle') return 0;
      return undefined;
    });
  },
  {
    about:
      "The gargoyles' gifts: Berserk, Deadly Aim, Mystic Insight and Master Artisan, and their mana; no Archery learnt by them, nor Throwing by others.",
    since: 'sa',
  },
);
