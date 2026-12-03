import { system, type Being } from '@uojs/server/scripting';
import { sparedByArea } from '../magic/_indirect.ts';
import { detectable, revealed } from './_detecting.ts';

/**
 * Detecting Hidden without being used, from High Seas' Publish 69 (16
 * December 2010): as a player walks, at most once in two seconds, they may
 * find whoever hides within four tiles of them. Each hider is a roll out of
 * a thousand against one more than the walker's Detecting Hidden (twenty
 * more for an elf) less the hider's Hiding and Stealth taken together and
 * halved: a grandmaster finds a hider with neither skill one step in ten,
 * and a grandmaster of both not at all.
 *
 * Only those the walker could harm are found: never their own party,
 * guild, allies or pets, nor anyone innocent to them (unless the walker is
 * a murderer), and staff above them never; on Trammel's rules only one
 * they have quarrelled with (or, of players, a criminal or a murderer, as
 * with a search). Hidden things within eight tiles that a
 * feature lets be sensed in passing tell the walker "Your keen senses
 * detect something hidden in the area..." (a feature offers `sense` on its
 * service to be asked).
 */
const REACH = 4;
const THINGS_REACH = 8;
const EVERY_SECONDS = 2;
/** The features whose hidden things may be sensed in passing, by their service. */
const SENSED: readonly string[] = [
  'factions',
  'vvv',
  'exodus-encounter',
  'treasures-of-khaldun',
  'going-gumshoe',
  'kotl-city',
];

export default system('passive-detection', ({ engine, onArrive, onLogout, use }) => {
  /** When each walker may next sense, by the game's clock. */
  const next = new Map<number, number>();

  /** Whether a walker may find one hidden near them in passing. */
  function findable(by: Being, hidden: Being): boolean {
    if (hidden.is(by) || !hidden.hidden || hidden.dead) return false;
    if (hidden.staffRank > by.staffRank) return false;
    if (by.invulnerable || hidden.invulnerable) return false;
    if (engine.forbidden('harm', by, hidden) !== undefined) return false;
    if (sparedByArea(by, hidden)) return false;
    if (by.quarrels.aggressors.has(hidden.serial) || by.quarrels.aggressed.has(hidden.serial))
      return true;
    const trammel = engine.maps().find((map) => map.id === hidden.map)?.trammelRules ?? false;
    if (!trammel) return true;
    return hidden.isPlayer && detectable(by, hidden);
  }

  onArrive((by) => {
    if (!engine.era.atLeast('hs') || !by.isPlayer || by.dead || by.isStaff) return;
    const now = engine.now();
    if ((next.get(by.serial) ?? 0) > now) return;
    next.set(by.serial, now + EVERY_SECONDS);
    let skill = by.skill('Detecting Hidden');
    if (skill <= 0) return;
    if (by.race === 'elf') skill += 20;
    for (const hidden of by.nearby(REACH)) {
      if (!findable(by, hidden)) continue;
      const theirs = (hidden.skill('Hiding') + hidden.skill('Stealth')) / 2;
      if (Math.floor(Math.random() * 1000) < skill - theirs + 1) revealed(hidden);
    }
    let sensed = false;
    for (const name of SENSED)
      if (use<{ sense?(by: Being, range: number): boolean }>(name)?.sense?.(by, THINGS_REACH))
        sensed = true;
    if (sensed) by.tellCliloc(1153493); // Your keen senses detect something hidden in the area...
  });
  onLogout((who) => next.delete(who.serial));
});
