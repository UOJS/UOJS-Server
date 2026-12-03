import { client, skill, type Being, type Thing } from '@uojs/server/scripting';

/**
 * Forensic Evaluation, as it is before
 * Stygian Abyss: "Show me the crime." (501000), and a click within ten tiles.
 *
 * - A body, with thirty points or more, checked from 30 to 55: the first to
 *   read it is remembered, and those after are told who found it first
 *   (1042750); of a person, who killed them (1042751: whoever they last
 *   fought, or "no one"); and who has disturbed the body (1042752), or that
 *   nobody has (501002).
 * - A person, with 36 points or more, checked from 36 to 100: whether they
 *   are of the thieves' guild (501004).
 * - A chest, with 41 points or more, checked from 41 to 100: who picked its
 *   lock (1042749), if anyone did since it was last locked.
 *
 * - From High Seas, a lost item (Honesty's, Publish 72), with 41 points or
 *   more, checked from 41 to 100: the town it is from, and from 61 points
 *   whose it is (game/social/honesty.ts).
 *
 * - From Endless Journey, Going Gumshoe's clues (features/going-gumshoe/index.ts),
 *   at any skill.
 *
 * Too little skill notices nothing unusual (501003); a failed check
 * determines nothing (501001). Anything else clicked tells nothing.
 */
const RANGE = 10;

interface Locks {
  isChest(thing: Thing): boolean;
}

/** The chance of a check from one number of points (never) to another (always). */
const between = (points: number, low: number, high: number): number =>
  Math.max(0, Math.min(1, (points - low) / (high - low)));

export default skill('Forensic Evaluation', {
  delay: 1,
  use(by) {
    by.reveal();
    by.tellCliloc(501000); // Show me the crime.
    by.pickThen(
      (picked) => {
        const points = by.skill('Forensic Evaluation');
        const being = picked?.being;
        const thing = picked?.thing;
        const where = being ?? thing?.holder ?? thing?.spot;
        if (
          !where ||
          (thing && !thing.holder && thing.map !== by.map) ||
          (being && being.map !== by.map) ||
          by.distanceTo(where) > RANGE
        )
          return;
        if (thing && thing.graphic === client.corpse) return body(by, thing, points);
        if (being) return person(by, being, points);
        // From High Seas, a lost item: where it is from, and whose (game/social/).
        if (
          thing &&
          by.engine
            .service<{ forensics(by: Being, thing: Thing, points: number): boolean }>('honesty')
            ?.forensics(by, thing, points)
        )
          return;
        // From Endless Journey, Going Gumshoe's clues: the headstones, trap doors, books and dust (features/going-gumshoe/index.ts).
        if (
          thing &&
          by.engine
            .service<{ forensics(by: Being, thing: Thing): boolean }>('going-gumshoe')
            ?.forensics(by, thing)
        )
          return;
        // From Endless Journey, Admiral Jack's frozen corpse by his wreck (game/features/jolly-roger/index.ts).
        if (
          thing &&
          by.engine
            .service<{ forensics(by: Being, thing: Thing): boolean }>('jolly-roger')
            ?.forensics(by, thing)
        )
          return;
        if (thing && by.engine.service<Locks>('locks')?.isChest(thing))
          return chest(by, thing, points);
      },
      undefined,
      { ground: false },
    );
  },
});

function body(by: Being, corpse: Thing, points: number): void {
  if (points < 30) return by.tellCliloc(501003); // You notice nothing unusual.
  if (!by.checkSkill('Forensic Evaluation', between(points, 30, 55), corpse))
    return by.tellCliloc(501001); // You cannot determine anything useful.
  const first = corpse.data['forensicist'];
  if (typeof first === 'string')
    by.tellCliloc(1042750, undefined, { args: first }); // The forensicist ~1_NAME~ has already discovered that:
  else corpse.set('forensicist', by.name);
  if (corpse.data['human'] === true) {
    const killer = corpse.data['killer'] as { serial: number; name: string } | undefined;
    by.tellCliloc(1042751, undefined, {
      args: killer ? (by.engine.character(killer.serial)?.name ?? killer.name) : 'no one',
    }); // This person was killed by ~1_KILLER_NAME~
  }
  const looters = Array.isArray(corpse.data['looters'])
    ? (corpse.data['looters'] as { name: string }[])
    : [];
  if (looters.length > 0)
    by.tellCliloc(1042752, undefined, { args: looters.map((one) => one.name).join(', ') }); // This body has been distrubed by ~1_PLAYER_NAMES~
  else by.tellCliloc(501002); // The corpse has not been desecrated.
}

function person(by: Being, them: Being, points: number): void {
  if (points < 36) return by.tellCliloc(501003); // You notice nothing unusual.
  if (!by.checkSkill('Forensic Evaluation', between(points, 36, 100), them))
    return by.tellCliloc(501001); // You cannot determine anything useful.
  const guild = them.isPlayer
    ? by.engine.service<{ guildOf(who: Being): string | undefined }>('npc-guilds')?.guildOf(them)
    : undefined;
  by.tellCliloc(guild === 'thief guildmaster' ? 501004 : 501003); // That individual is a thief! / You notice nothing unusual.
}

function chest(by: Being, box: Thing, points: number): void {
  if (points < 41) return by.tellCliloc(501003); // You notice nothing unusual.
  if (!by.checkSkill('Forensic Evaluation', between(points, 41, 100), box))
    return by.tellCliloc(501001); // You cannot determine anything useful.
  const picker = box.data['pickedBy'] as { serial: number; name: string } | undefined;
  if (picker)
    by.tellCliloc(1042749, undefined, {
      args: by.engine.character(picker.serial)?.name ?? picker.name,
    }); // This lock was opened by ~1_PICKER_NAME~
  else by.tellCliloc(501003); // You notice nothing unusual.
}
