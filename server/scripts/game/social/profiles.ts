import { system, type Being } from '@uojs/server/scripting';

/**
 * The profile on a player's paperdoll: the scroll at its foot, which shows
 * their title, what they have written about themselves, and a line below.
 *
 * In every era:
 *
 * - Only a player has a profile, and only one on the same map, within 12
 *   tiles and in sight is shown it.
 * - Its head is their title as the paperdoll gives it (game/social/fame.ts).
 *   Its foot, to its owner, is how old their account is ("This account is 3
 *   days old."); a locked profile says "Your profile has been locked." to its
 *   owner and "This profile has been locked." to staff, and nothing to anyone
 *   else.
 * - A player writes their own, up to 511 characters (the client's packet
 *   allows no more), unless staff have locked it: "Your profile is locked.
 *   You may not change it." A locked profile is sent with no serial, so the
 *   client offers no way to write in it.
 * - Staff may write in the profile of anyone of a lower rank; anyone else
 *   writing another's is told "You do not have permission to do that."
 *
 * When staff write in someone else's profile, it is that profile that
 * changes, not the writer's own (a slip in the original, fixed here). Staff
 * may write in a locked profile of a lower rank, which is how a locked one is
 * mended.
 *
 * A profile and whether it is locked are kept with the character (`saved`):
 * "profile" and "profileLocked". Staff lock, unlock and clear profiles in the
 * game ("[profile lock", "[profile unlock", "[profile clear", then a click)
 * and from the admin panel's character page (POST /api/characters/profile).
 * Writing one is announced as "profiles.changed". Offered to the rest of the
 * game as "profiles".
 */

/** What the client allows, and the server takes. */
const MOST = 511;
const RANGE = 12;

/** What this system offers under the name "profiles". */
export interface Profiles {
  /** A request from the client's profile scroll (packet 0xB8): one to show, or (with `text`) one written. */
  request(by: Being, request: { of: number; text?: string }): void;
  /** What someone's profile says, and whether it is locked. */
  of(who: Being): { text: string; locked: boolean };
  /** Changes a profile, by staff or by the script: its words, or whether it is locked. */
  set(who: Being, change: { text?: string; locked?: boolean }): void;
}

interface Fame {
  title(who: Being, beholder?: Being): string;
}

/** Whole days, hours, minutes or seconds: the largest there is one of. */
export function accountAge(ms: number): string {
  for (const [unit, size] of [
    ['day', 86_400_000],
    ['hour', 3_600_000],
    ['minute', 60_000],
    ['second', 1000],
  ] as const) {
    const count = Math.floor(ms / size);
    if (count >= 1) return `This account is ${count} ${unit}${count !== 1 ? 's' : ''} old.`;
  }
  return '';
}

export default system(
  'profiles',
  ({ engine, shard, use, provide, command }) => {
    const textOf = (who: Being): string =>
      typeof who.saved['profile'] === 'string' ? (who.saved['profile'] as string) : '';
    const lockedOf = (who: Being): boolean => who.saved['profileLocked'] === true;

    function show(beholder: Being, beheld: Being): void {
      if (!beheld.isPlayer) return;
      if (
        beholder.map !== beheld.map ||
        beholder.distanceTo(beheld) > RANGE ||
        !(beholder.is(beheld) || beholder.canSee(beheld))
      )
        return;
      const header = use<Fame>('fame')?.title(beheld, beholder) ?? beheld.name;
      const own = beholder.is(beheld);
      const locked = lockedOf(beheld);
      let footer = '';
      if (locked) {
        if (own) footer = 'Your profile has been locked.';
        else if (beholder.isStaff) footer = 'This profile has been locked.';
      }
      if (footer === '' && own && beheld.account !== undefined) {
        const made = engine.accountCreated(beheld.account);
        if (made !== undefined) footer = accountAge(Date.now() - made);
      }
      beholder.showProfile(beheld, {
        header,
        body: textOf(beheld),
        footer,
        writable: !own || !locked,
      });
    }

    function write(writer: Being, beheld: Being, text: string): void {
      const own = writer.is(beheld);
      if (!own && writer.staffRank <= beheld.staffRank)
        return writer.tell('You do not have permission to do that.');
      if (!beheld.isPlayer) return;
      if (own && lockedOf(beheld) && !writer.isStaff)
        return writer.tell('Your profile is locked. You may not change it.');
      set(beheld, { text });
      shard.emit('changed', {
        character: beheld.serial,
        name: beheld.name,
        by: writer.serial,
        byName: writer.name,
        staff: !own,
      });
    }

    function set(who: Being, change: { text?: string; locked?: boolean }): void {
      if (change.text !== undefined) who.save('profile', change.text.slice(0, MOST) || undefined);
      if (change.locked !== undefined) who.save('profileLocked', change.locked || undefined);
    }

    command('profile', {
      access: 'gm',
      usage: 'profile lock | unlock | clear',
      help: "locks or unlocks a player's profile, or clears it: then click them",
      run(by, args) {
        const what = (args[0] ?? '').toLowerCase();
        if (what !== 'lock' && what !== 'unlock' && what !== 'clear')
          return by.tell('Usage: [profile lock | unlock | clear');
        by.pickThen(
          (picked) => {
            const who = picked?.being;
            if (!who?.isPlayer) return by.tell('That is not a player.');
            if (!who.is(by) && who.staffRank >= by.staffRank)
              return by.tell("You can't do that to someone with higher Accesslevel than you!");
            set(who, what === 'clear' ? { text: '' } : { locked: what === 'lock' });
            by.tell(
              what === 'clear'
                ? `${who.name}'s profile is cleared.`
                : `${who.name}'s profile is ${what}ed.`,
            );
          },
          `Whose profile is to be ${what === 'clear' ? 'cleared' : `${what}ed`}?`,
        );
      },
    });

    provide('profiles', {
      request(by: Being, request: { of: number; text?: string }) {
        const beheld = shard.being(request.of);
        if (!beheld) return;
        if (request.text === undefined) show(by, beheld);
        else write(by, beheld, request.text);
      },
      of: (who: Being) => ({ text: textOf(who), locked: lockedOf(who) }),
      set,
    } satisfies Profiles);
  },
  "The profile on a player's paperdoll: written by its owner, locked by staff.",
);
