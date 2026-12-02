import { skill, type Being, type Spot } from '@uojs/server/scripting';
import { between } from './_dice.ts';

/**
 * Detecting Hidden: searching a spot for those who are hiding near it.
 *
 * The reach is a tile for every ten points of skill, at least two, and half
 * that on a failed attempt. Each hider found within it is a contest: the
 * searcher's skill against the hider's Hiding, each with a little luck
 * either way. Staff of higher rank than the searcher are never found. One
 * who searches a house they are a friend of searches all of it (twenty-two
 * tiles about), and finds whoever hides inside it, whatever their skill. A
 * faction member may also find the traps of other factions (game/features/factions/),
 * and from High Seas one of 98 a supply cache of the Exodus Dungeon within
 * three tiles of them (game/features/exodus/), and while the Treasures of Doom
 * run what is hidden on the sign by Doom's sarcophagus (game/features/treasures-of-doom/).
 *
 * From High Seas' Publish 69 (16 December 2010) a searcher "can now only
 * freely detect hidden criminals, murderers, and other aggressor types":
 * where the map has Trammel's rules, a hidden player is found only if they
 * are a criminal or a murderer, or one the searcher has quarrelled with
 * (on Felucca's rules anyone may be). From Time of Legends a ninja under
 * Shadow escapes a search that finds them by its share (mastery-abilities.ts). Left out: the time after which one
 * found may hide again, which the notes tie to Hiding or Magery but do not
 * give.
 */
const SEARCH_RANGE = 12;

/** Whether a searcher may find someone hidden at all: from High Seas, on Trammel's rules, a player only if fair game to them. */
function detectable(by: Being, hidden: Being): boolean {
  if (!by.engine.era.atLeast('hs') || !hidden.isPlayer || by.isStaff) return true;
  const trammel = by.engine.maps().find((map) => map.id === hidden.map)?.trammelRules ?? false;
  if (!trammel) return true;
  return (
    hidden.criminal ||
    hidden.murderer ||
    by.quarrels.aggressors.has(hidden.serial) ||
    by.quarrels.aggressed.has(hidden.serial)
  );
}

export default skill('Detecting Hidden', {
  use(by) {
    by.pickThen((picked) => {
      const at = picked?.being ?? picked?.spot;
      if (!at) return;
      if (by.dead || by.distanceTo(at) > SEARCH_RANGE) return by.tell('That is too far away.');
      const points = by.skill('Detecting Hidden');
      let range = Math.max(2, Math.floor(points / 10));
      if (!by.checkSkill('Detecting Hidden', points / 100)) range = Math.floor(range / 2);
      // A house the searcher is a friend of is searched whole, and hides nobody from them.
      const house = by.engine.houseAt({ map: by.map, x: at.x, y: at.y });
      const theirs =
        house !== undefined &&
        by.engine
          .service<{ befriends(by: Being, house: number): boolean }>('houses')
          ?.befriends(by, house.serial) === true;
      if (theirs) range = 22;
      const inside = (who: Being): boolean =>
        theirs && by.engine.houseAt({ map: who.map, x: who.x, y: who.y })?.serial === house.serial;

      let found = 0;
      // Everyone near the searcher is looked over, and those within reach of the spot are tried.
      const within = (other: { x: number; y: number }): boolean =>
        Math.max(Math.abs(other.x - at.x), Math.abs(other.y - at.y)) <= range;
      for (const hidden of by.nearby(SEARCH_RANGE + range)) {
        if (!hidden.hidden || !within(hidden) || hidden.staffRank > by.staffRank) continue;
        const housed = inside(hidden);
        if (!housed && !detectable(by, hidden)) continue;
        if (!housed && points + between(-10, 10) < hidden.skill('Hiding') + between(-10, 10))
          continue;
        // From Time of Legends a ninja's Shadow makes them the harder to find (mastery-abilities.ts).
        const shadow =
          by.engine.service<{ shadow(who: Being): number }>('mastery-abilities')?.shadow(hidden) ??
          0;
        if (shadow > 0 && Math.random() <= shadow) continue;
        hidden.reveal('You have been revealed!');
        found++;
      }
      // A faction member may find another faction's traps there (game/features/factions/).
      found +=
        by.engine
          .service<{ revealTraps(by: Being, at: Being | Spot, range: number): number }>('factions')
          ?.revealTraps(by, at, range) ?? 0;
      // From High Seas, a member of Vice vs Virtue finds its battle's sigil and enemy traps (game/features/vice-vs-virtue/).
      found +=
        by.engine
          .service<{ reveal(by: Being, at: Spot, range: number): number }>('vvv')
          ?.reveal(by, at, range) ?? 0;
      // From High Seas, the Exodus Dungeon's hidden supply caches (game/features/exodus/).
      found +=
        by.engine
          .service<{ reveal(by: Being, at: Spot, range: number): number }>('exodus-encounter')
          ?.reveal(by, at, range) ?? 0;
      // From High Seas, while the Treasures of Doom run, what is hidden on the sign by the sarcophagus (game/features/treasures-of-doom/).
      found +=
        by.engine
          .service<{ reveal(by: Being, at: Spot, range: number): number }>('treasures-of-doom')
          ?.reveal(by, at, range) ?? 0;
      // From Time of Legends, Kotl City's hidden regal chests (game/features/kotl-city/).
      found +=
        by.engine
          .service<{ reveal(by: Being, at: Spot, range: number): number }>('kotl-city')
          ?.reveal(by, at, range) ?? 0;
      // From Endless Journey, Khaldun's hidden chests while the Treasures of Khaldun run (game/features/treasures-of-khaldun/), and Going Gumshoe's
      // trap doors and the cipher text hidden among the Lycaeum's books (features/going-gumshoe/index.ts).
      for (const name of ['treasures-of-khaldun', 'going-gumshoe'])
        found +=
          by.engine
            .service<{ reveal(by: Being, at: Spot, range: number): number }>(name)
            ?.reveal(by, at, range) ?? 0;
      if (found === 0) by.tell('You can see nothing hidden there.');
    }, 'Where will you search?');
    return 10;
  },
});
