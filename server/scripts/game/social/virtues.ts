import { client, system, type Being, type Creature, type Thing } from '@uojs/server/scripting';
import {
  button,
  column,
  grid,
  previews,
  questionConfirm,
  row,
  spacer,
  text,
  window,
  windowKind,
  type Laid,
  type Node,
} from '../_ui/index.ts';
import type { Honor } from './_honor.ts';
import type { BuffIcons } from '../combat/_buff-icons.ts';
import type { EndlessAccounts } from './endless-accounts.ts';

/**
 * The virtues, in the eras this
 * server offers: Sacrifice, Justice, Valor and Compassion, which came before
 * Age of Shadows, Honor, from Samurai Empire on, and Honesty, from High Seas
 * on, and Humility and Spirituality, from Time of Legends on. Before an
 * era that has a virtue its picture shows, grey, and using it says so ("That
 * virtue is not active yet.", 1052066).
 *
 * Each virtue is a sum of points: from 4,000 one is a Seeker, from 10,000 a
 * Follower and from 20,000 a Knight; a sum goes no higher than 21,000
 * (22,000 for Sacrifice, 20,000 for Honor). The
 * client's virtue window, from the paperdoll, shows them in their colours,
 * and a virtue is used by clicking its picture.
 *
 * - Valor: earned by killing a champion spawn's creatures of the rank it is
 *   spawning (forty points for each rank) and eight hundred for the champion
 *   itself. Used on a champion's idol: a running spawn moves on a level for
 *   2,500 to 10,000 points by its rank (once a spawn); a resting one starts
 *   again for a Knight's 11,000.
 * - Justice: earned by killing a murderer, by their skill (a tenth of a
 *   point for each of theirs), once in a while. A Seeker may protect another
 *   player on Felucca who accepts; whenever the protected is dealt a scroll
 *   of power by a champion or the Harrower, the protector may be dealt one
 *   too: three in five for a Seeker, four in five a Follower, always a
 *   Knight. The protection is kept with the protected, through logging out
 *   and restarts, until they choose "Cancel Protection" on their own menu,
 *   which tells both it has ended.
 * - Compassion: earned by bringing an escort safe to where it was bound
 *   (game/quests/escorts.ts): two hundred points, four hundred for a
 *   prisoner freed from a camp; at most five times, then not again until a
 *   day after the last of them, and not past the top. It is not used from the virtue window
 *   ("This virtue is not activated through the virtue menu."): Compassion
 *   does nothing more before Mondain's Legacy.
 * - Sacrifice: a player of fame 2,500 or more may set free a lich, succubus,
 *   daemon, evil mage or gargoyle that is unhurt, giving up all their fame
 *   for 500 to 2,000 points, once a day. Each path earned is a resurrection
 *   of oneself, three at most, with what is on one's corpse back in the pack.
 *
 * - Honor (from Samurai Empire on): used
 *   from the window or the client's virtue macro, it asks for a target within
 *   twelve tiles and in sight. Another, unhurt, is honoured: a fight with it
 *   is honourable combat (not a person of good name in a guarded town off
 *   Felucca, and not one somebody else honours). While it lasts (until the
 *   target dies, another is honoured, either leaves, or forty minutes pass)
 *   every blow of the honourer's that lands raises their Perfection by a
 *   tenth of their Bushido (from fifty; at most a hundred), each miss takes
 *   25 off it and helping the target ends it; Perfection is that much more
 *   harm on the target. Killing it restores hit points, stamina and mana by
 *   Perfection and the target's fame (ten at most), and earns Honor while
 *   one's own is below the target's fame: a hundredth of the fame, by the
 *   share of its harm done honourably (in its sight and line, beside it or
 *   from where the honour was declared; a pet's or a poison's is four
 *   fifths), half as much again for a fight wholly honourable that the
 *   target struck first in, a tenth less otherwise; 200 at most, 1 at least.
 *   Targeting oneself is Embrace Honor, asked about first: for 400 points
 *   (600 from 4,399, 1,000 from 10,599) a Seeker's thirty seconds, a
 *   Follower's ninety or a Knight's five minutes of blows a quarter harder on
 *   whoever is within a tile, and creatures do not go for them unless they
 *   are fighting them already; five minutes after it ends, it may be done
 *   again. Honor is spent so, and does not otherwise wane. From Mondain's
 *   Legacy on another player cannot be honoured (1075614), and neither
 *   Embrace Honor nor Perfection makes a blow at a player any harder.
 *   What the fight asks of it is _honor.ts, offered as "honor".
 *
 * - Honesty (from High Seas on, Publish 72): earned by handing in lost items
 *   (game/social/honesty.ts), which also gives its discount at the
 *   merchants. It is not used from the virtue window ("This virtue is not
 *   activated through the virtue menu.").
 *
 * - Humility (from Time of Legends on, Publish 90): saying "lum lum lum"
 *   begins a Humility Hunt (1155802, 1155858): the player, their pets and
 *   what they summon forgo seventy of every resistance (the icon 0x467), and
 *   they may not hide, by the skill, a spell, a potion or a smoke bomb. Each
 *   evil creature (of karma below nothing) slain while it lasts is Humility:
 *   ten for every five thousand of its fame (at least one, sixty at most),
 *   shared among those who earned a share of it. Said again, the hunt ends
 *   (1155800): the resistances come back thirty seconds on, and a minute
 *   after that another may begin (1155796 meanwhile). Used from the window,
 *   a Seeker embraces a pet with Humility for 3,200 points: for twenty
 *   minutes it has 10, 20 or 30 Hit Point Regeneration by the path (the
 *   path's before the points are spent), glows now and then, and its master
 *   has the icon 0x469 with its name and bonus. It ends early when its
 *   master leaves the game, as everyone does at a restart.
 * - Spirituality (from Time of Legends on, Publish 90): earned by healing
 *   another player (bandages, Heal, Greater Heal, Close Wounds, Gift of
 *   Renewal, Cleansing Winds), as much as was healed and fifty at most, and
 *   fifty for raising one. Used from the window, a Seeker gives a living
 *   player or pet a shield for 3,200 points, one at a time: 5%, 10% or 20%
 *   off the harm of creatures by the path (from Publish 94 not of players,
 *   their pets or hirelings), until 50, 100 or 200 has got through or twenty
 *   minutes pass (the icon 0x468). Not on one attuned (1156039), and Attune
 *   Weapon is not cast under it (1156040).
 *
 * Each wanes when unused: Valor by 250 a week, Justice by 950, Sacrifice and
 * Compassion by 500 (Compassion without a word). From High Seas ("All virtues
 * now decay at the same rate as the current rate for Valor", Publish 72)
 * Justice, Sacrifice, Compassion and Honesty all wane by Valor's 250 a week,
 * Honesty without a word as Compassion. The same publish raised "the total
 * virtue point cap" so that a Knight's path is easier to keep, and had
 * skills spend virtue; its notes give no numbers for either, and the caps
 * stand as they were. Murderers cannot invoke a virtue. A virtue's cursor
 * reaches only what is in sight, and so far: Valor and Justice fourteen
 * tiles, Sacrifice eight, Humility and Spirituality ten (Honor twelve).
 *
 * From Endless Journey an Endless Journey account neither uses Justice, gains
 * it, nor protects or is protected by it (Publish 99; endless-accounts.ts):
 * it offers no protection (1111860), is offered none (1111861), and earns
 * none.
 *
 * Offered as "virtues".
 */

export type Virtue =
  | 'humility'
  | 'sacrifice'
  | 'compassion'
  | 'spirituality'
  | 'valor'
  | 'honor'
  | 'justice'
  | 'honesty';
/** The client's order of virtues, the picture each has in its window, where it goes, and its three colours (Seeker, Follower, Knight). */
const VIRTUES: readonly {
  name: Virtue;
  gump: number;
  x: number;
  y: number;
  hues: readonly [number, number, number];
}[] = [
  { name: 'humility', gump: 108, x: 61, y: 71, hues: [0x0481, 0x0963, 0x0965] },
  { name: 'sacrifice', gump: 110, x: 35, y: 135, hues: [0x060a, 0x060f, 0x002a] },
  { name: 'compassion', gump: 105, x: 211, y: 133, hues: [0x08a4, 0x08a7, 0x0034] },
  { name: 'spirituality', gump: 111, x: 61, y: 195, hues: [0x0965, 0x08fd, 0x0480] },
  { name: 'valor', gump: 112, x: 123, y: 46, hues: [0x00ea, 0x0845, 0x0020] },
  { name: 'honor', gump: 107, x: 187, y: 70, hues: [0x0011, 0x0269, 0x013d] },
  { name: 'justice', gump: 109, x: 186, y: 195, hues: [0x08a1, 0x08a3, 0x0042] },
  { name: 'honesty', gump: 106, x: 121, y: 221, hues: [0x0543, 0x0547, 0x0061] },
];
const WEEK = 7 * 86_400_000;
const LOSS: Partial<Record<Virtue, number>> = {
  valor: 250,
  justice: 950,
  sacrifice: 500,
  compassion: 500,
};
const SACRIFICEABLE = new Set([
  'lich',
  'succubus',
  'daemon',
  'evilmage',
  'enslavedgargoyle',
  'gargoyleenforcer',
]);

export type Level = 0 | 1 | 2 | 3;

// ---- the windows ----------------------------------------------------------------------------

const STATUS_WINDOW = windowKind(0x6f80, import.meta.url, 'virtue status');
const PROTECTION_WINDOW = windowKind(0x6f81, import.meta.url, 'protection offered');
const RESURRECTION_WINDOW = windowKind(0x6f82, import.meta.url, 'resurrection by sacrifice');
const PATHS = ['', 'Seeker', 'Follower', 'Knight'] as const;

/** A virtue as the status window shows it: its points, and the path they come to. */
export interface VirtueLine {
  name: Virtue;
  points: number;
  path: Level;
}

/** Each virtue's points and path, in the client's order: the status, from the virtue window's own button. */
export function virtueStatus(lines: readonly VirtueLine[]): Laid<'close'> {
  return window<'close'>(
    { title: 'Virtues', width: 300, kind: STATUS_WINDOW, gap: 'm' },
    grid(
      { columns: [{ share: 1 }, 'fit', 'fit'], gaps: ['l', 'xs'], width: 'grow' },
      lines.flatMap((one) => [
        text(`${one.name[0]!.toUpperCase()}${one.name.slice(1)}`),
        text(one.points.toLocaleString('en-US')),
        one.path > 0 ? text(PATHS[one.path], { tone: 'muted' }) : spacer({ width: 0, height: 0 }),
      ]),
    ),
    row({ justify: 'end', width: 'grow' }, button('close', { look: 'okay', label: 'Close' })),
  );
}

/** A yes and a no, each a button with its words beside it, wrapped where they are long. */
const answers = (yes: string, no: string): Node<boolean> =>
  column<boolean>(
    { gap: 's', width: 'grow' },
    ([true, false] as const).map((value) =>
      button(value, {
        label: text(value ? yes : no, { tone: 'label', wrap: true, width: 'grow' }),
        width: 'grow',
      }),
    ),
  );

/** Justice's offer, to the one a player would protect: yes, or no. */
export function protectionOffer(protector: string): Laid<boolean> {
  return window<boolean>(
    { title: 'Protection', width: 360, kind: PROTECTION_WINDOW, gap: 'm' },
    text(`Another player is offering you their protection: ${protector}`, { wrap: true }),
    answers('Yes, I would like their protection.', 'No thanks, I can take care of myself.'),
  );
}

/** Sacrifice's resurrection, offered to a ghost with one to spend: yes, or no. */
export function resurrectionOffer(): Laid<boolean> {
  return window<boolean>(
    { title: 'Resurrection', width: 360, kind: RESURRECTION_WINDOW, gap: 'm' },
    text('It is possible for you to be resurrected now. Do you wish to try?', { wrap: true }),
    answers(
      'YES - You choose to try to come back to life now.',
      'NO - You prefer to remain a ghost for now.',
    ),
  );
}

/** Embrace Honor's question, the game's own: honour spent on oneself, or not. */
export const embraceHonorQuestion = () =>
  questionConfirm({
    at: [150, 50],
    text: 'Are you sure you want to use honor points on yourself?',
  });

/** The status of so many points of each virtue, as the game counts their paths. */
const statusOf = (points: Partial<Record<Virtue, number>>): VirtueLine[] =>
  VIRTUES.map(({ name }) => {
    const p = points[name] ?? 0;
    const most = name === 'honor' ? 20000 : name === 'sacrifice' ? 22000 : 21000;
    const path = (p < 4000 ? 0 : p >= most ? 3 : Math.trunc((p + 10000) / 10000)) as Level;
    return { name, points: p, path };
  });

previews(
  'virtue status',
  {
    'none yet': () => virtueStatus(statusOf({})),
    'on every path': () =>
      virtueStatus(statusOf({ valor: 21000, honor: 12000, justice: 4500, sacrifice: 3999 })),
  },
  {
    description:
      "Each virtue's points and path, from the status button of the client's virtue window.",
    file: import.meta.url,
  },
);
previews(
  'protection offered',
  {
    offered: () => protectionOffer('Sir Aldous'),
    'a long name': () => protectionOffer('Abernathy Quillfeather of the Western Reach'),
  },
  {
    description: "Justice's offer of protection, shown to the one a player would protect.",
    file: import.meta.url,
  },
);
previews(
  'resurrection by sacrifice',
  { offered: () => resurrectionOffer() },
  {
    description:
      'Sacrifice used by a ghost with a resurrection to spend: to come back now, or not.',
    file: import.meta.url,
  },
);
previews(
  'embrace honor',
  { asked: () => embraceHonorQuestion() },
  {
    description: "Honor used on oneself (from Samurai Empire on): the game's own question.",
    file: import.meta.url,
  },
);

/**
 * Humility's numbers, from Time of Legends (Publish 90, 8 October 2015): the
 * hunt's "-70 resist debuff to all resists" for the player, their pets and
 * summons; "After 30 seconds resists return to normal"; "a 60 second
 * cooldown to re-initiate the hunt"; a pet's "20 minute Hit Point
 * Regeneration buff" of 10, 20 or 30 by the path. What a kill is worth (a
 * tenth of its fame in thousands, by fives: ten for every five thousand, at
 * least one and sixty at most, shared among those who earned a share of it)
 * and what an embrace costs (3,200) are the reference server's, the notes
 * saying only "Humility points for killing evil aligned creatures" and
 * "consume some Humility points".
 */
export const HUMILITY = {
  huntResist: 70,
  huntEndSeconds: 30,
  huntRestSeconds: 60,
  killMost: 60,
  embraceSeconds: 20 * 60,
  regen: [10, 20, 30],
  cost: 3200,
} as const;
/** You have gained in Humility! / You have gained a path in Humility! / You cannot gain more Humility. */
const HUMILITY_GAINS = [1155809, 1155811, 1155808] as const;

/**
 * Spirituality's, from Time of Legends (Publish 90): the shield of a Seeker
 * "5% shield, with 50 shield HP", a Follower's 10% and 100, a Knight's 20% and
 * 200, for twenty minutes; gained "by using targeted heals and
 * resurrections on other players". What is gained (what was healed, fifty at
 * most, and fifty for a resurrection), the twenty minutes and the cost are
 * the reference server's.
 */
export const SPIRITUALITY = {
  reduction: [5, 10, 20],
  pool: [50, 100, 200],
  seconds: 20 * 60,
  cost: 3200,
  healMost: 50,
} as const;
/** You have gained in Spirituality. / You have gained a path in Spirituality! / You cannot gain more Spirituality. */
const SPIRITUALITY_GAINS = [1155832, 1155833, 1155831] as const;

export interface Virtues {
  points(who: Being, virtue: Virtue): number;
  level(who: Being, virtue: Virtue): Level;
  /** Adds to a virtue, telling them by the clilocs given (gained, gained a path). */
  award(
    who: Being,
    virtue: Virtue,
    amount: number,
    told?: readonly [gained: number, path: number],
  ): boolean;
  /** Takes from a virtue; true if there was any. */
  spend(who: Being, virtue: Virtue, amount: number): boolean;
  /** What one's own context menu offers of the virtues: "Cancel Protection" to one protected by Justice. */
  menu(viewer: Being, target: Being): { cliloc: number; range: number; run: () => void }[];
  /** Those protecting someone by Justice who would be dealt a scroll beside them, by their chances; with `near` (the champion that fell), only a protector within a hundred tiles of it. */
  justiceBonus(recipient: Being, near?: Being): Being[];
  /** What the panel shows: each virtue's points and path; from Time of Legends the Humility Hunt, the Spirituality shield on them and the pets they embraced. */
  of(serial: number, saved: Readonly<Record<string, unknown>>): Record<string, unknown>;
  /** Sets a virtue's points for someone in the game, as staff do (event virtues.changed). */
  setPoints(who: Being, virtue: Virtue, value: number): void;
  /** From Time of Legends: whether someone is on a Humility Hunt. */
  hunting(who: Being): boolean;
  /** From Time of Legends: `healer` has healed `patient`, another player, by `amount`: Spirituality, fifty at most. */
  mended(healer: Being, patient: Being, amount: number): void;
  /** From Time of Legends: `healer` has raised `ghost`, another player: fifty Spirituality. */
  raised(healer: Being, ghost: Being): void;
  /** The Hit Point Regeneration a pet has from a Humility embraced on it; 0 if none. */
  humilityOf(pet: Being): number;
  /** The Spirituality shield on someone: who gave it, its share of harm taken off, and what it has left. */
  shieldOf(who: Being): { by: number; reduction: number; pool: number } | undefined;
  useHumility(by: Being): void;
  useSpirituality(by: Being): void;
  /**
   * Compassion for bringing an escort safe (a prisoner, if it was one), by the
   * daily limit, telling them how it went. A quest's escort (game/quests/ml-quests.ts)
   * says how much it is worth, and has them told first that their compassion
   * was noted (1074949).
   */
  compassion(who: Being, prisoner: boolean, quest?: { amount: number }): void;
}

export default system(
  'virtues',
  ({
    engine,
    shard,
    provide,
    use,
    every,
    after,
    forbid,
    onDeath,
    onHurt,
    onLogin,
    onLogout,
    onVirtueRequest,
    onSpeech,
    adjust,
  }) => {
    const sums = (who: Being): Partial<Record<Virtue, number>> =>
      (who.saved['virtues'] as Partial<Record<Virtue, number>> | undefined) ?? {};
    const points = (who: Being, virtue: Virtue): number => sums(who)[virtue] ?? 0;
    const most = (virtue: Virtue): number =>
      virtue === 'honor' ? 20000 : virtue === 'sacrifice' ? 22000 : 21000;
    const level = (who: Being, virtue: Virtue): Level => {
      const v = points(who, virtue);
      return v < 4000 ? 0 : v >= most(virtue) ? 3 : (Math.trunc((v + 10000) / 10000) as Level);
    };
    const set = (who: Being, virtue: Virtue, value: number): void =>
      who.save('virtues', { ...sums(who), [virtue]: Math.max(0, Math.min(most(virtue), value)) });

    /** Whether someone is held to Endless Journey's free account's limits, which have no Justice. */
    const endless = (who: Being): boolean =>
      use<EndlessAccounts>('endless-accounts')?.isEndless(who) === true;
    function award(
      who: Being,
      virtue: Virtue,
      amount: number,
      told?: readonly [number, number],
    ): boolean {
      const current = points(who, virtue);
      if (!who.isPlayer || current >= most(virtue)) return false;
      if (virtue === 'justice' && endless(who)) return false;
      const before = level(who, virtue);
      set(who, virtue, current + amount);
      const path = level(who, virtue) !== before;
      if (told) who.tellCliloc(path ? told[1] : told[0]);
      if (path && virtue === 'sacrifice')
        who.save('resurrections', Math.min(3, Number(who.saved['resurrections'] ?? 0) + 1));
      return true;
    }
    function spend(who: Being, virtue: Virtue, amount: number): boolean {
      const current = points(who, virtue);
      set(who, virtue, current - amount);
      return current > 0;
    }

    // ---- the window ----------------------------------------------------------------

    function show(viewer: Being, beheld: Being): void {
      const pictures = VIRTUES.map((v) => {
        const p = points(beheld, v.name);
        const tier = p < 4000 ? -1 : p < 10000 ? 0 : p >= most(v.name) ? 2 : 1;
        return { x: v.x, y: v.y, gump: v.gump, hue: tier < 0 ? 2402 : v.hues[tier as 0 | 1 | 2] };
      });
      engine.showVirtues(viewer, beheld, pictures, viewer.is(beheld));
    }

    function status(who: Being): void {
      const lines = VIRTUES.map(({ name }) => ({
        name,
        points: points(who, name),
        path: level(who, name),
      }));
      virtueStatus(lines).showThen(who, () => undefined);
    }

    onVirtueRequest((by, beheld, button) => {
      if (button === 1 && beheld && !beheld.is(by)) {
        if (beheld.map === by.map && by.distanceTo(beheld) <= 12) show(by, beheld);
        return;
      }
      if (by.murderer) return by.tellCliloc(1049609); // Murderers cannot invoke this virtue.
      if (button === 1) return show(by, by);
      if (button === 2) return status(by);
      if (button === 112) return useValor(by);
      if (button === 109) return useJustice(by);
      if (button === 110) return useSacrifice(by);
      if (button === 107 && engine.era.atLeast('se')) return useHonor(by);
      // From Time of Legends, Humility and Spirituality are used on a pet, and on a player or a pet.
      if (button === 108 && tol()) return useHumility(by);
      if (button === 111 && tol()) return useSpirituality(by);
      if (button === 105 || (button === 106 && engine.era.atLeast('hs')))
        return by.tellCliloc(1053001); // This virtue is not activated through the virtue menu.
      by.tellCliloc(1052066); // That virtue is not active yet.
    });

    // ---- waning ----------------------------------------------------------------------

    function atrophy(who: Being): void {
      const last = (who.saved['virtueLoss'] as Partial<Record<Virtue, number>> | undefined) ?? {};
      const now = Date.now();
      const next = { ...last };
      // From High Seas every waning virtue wanes at Valor's rate, Honesty among them.
      const hs = engine.era.atLeast('hs');
      const losses: [Virtue, number][] = hs
        ? [...(Object.keys(LOSS) as Virtue[]), 'honesty' as const].map(
            (virtue): [Virtue, number] => [virtue, LOSS.valor!],
          )
        : (Object.entries(LOSS) as [Virtue, number][]);
      for (const [virtue, amount] of losses) {
        if (last[virtue] !== undefined && now - last[virtue]! < WEEK) continue;
        // Compassion and Honesty wane without a word: the game had none for them.
        if (
          last[virtue] !== undefined &&
          spend(who, virtue, amount) &&
          virtue !== 'compassion' &&
          virtue !== 'honesty'
        )
          who.tellCliloc(virtue === 'valor' ? 1054040 : virtue === 'justice' ? 1049373 : 1052041); // You have lost some Valor / Justice / Sacrifice.
        if (virtue === 'sacrifice' && last[virtue] !== undefined)
          who.save('resurrections', level(who, 'sacrifice'));
        next[virtue] = now;
      }
      who.save('virtueLoss', next);
    }
    onLogin(atrophy);
    every(3600, () => shard.players().forEach(atrophy));

    /**
     * Whether what a virtue's cursor picked is within its reach and in sight, as the client's
     * cursors ask: "That is too far away." or "Target can not be seen." if not.
     */
    function inReach(by: Being, at: Being | Thing, range: number): boolean {
      const spot =
        'isPlayer' in at
          ? { map: at.map, x: at.x, y: at.y, z: at.z }
          : at.spot && at.map !== undefined
            ? { map: at.map, ...at.spot }
            : undefined;
      if (!spot || spot.map !== by.map || by.distanceTo(spot) > range) {
        by.tellCliloc(500446); // That is too far away.
        return false;
      }
      // A thing (a champion's idol) from their eyes to its middle: from their feet the ground was in the way.
      const seen = ('isPlayer' in at && at.is(by)) || by.canSee(at);
      if (!seen) by.tellCliloc(500237); // Target can not be seen.
      return seen;
    }
    /** How far each virtue's cursor reaches. */
    const REACH = { valor: 14, justice: 14, sacrifice: 8, humility: 10, spirituality: 10 } as const;

    // ---- Valor -----------------------------------------------------------------------

    function useValor(by: Being): void {
      if (by.dead) return;
      by.tellCliloc(1054034); // Target the Champion Idol of the Champion you wish to challenge!.
      by.pickThen(
        (picked) => {
          const idol = picked?.thing;
          if (idol && !inReach(by, idol, REACH.valor)) return;
          const spawns = use<{
            challenge(by: Being, idol: Thing, valor: number, knight: boolean): number | undefined;
          }>('champion-spawns');
          if (!idol || !spawns) return by.tellCliloc(1054035); // You must target a Champion Idol to challenge the Champion's spawn!
          if (by.hidden) return by.tellCliloc(1052015); // You cannot do that while hidden.
          const consumed = spawns.challenge(
            by,
            idol,
            points(by, 'valor'),
            level(by, 'valor') === 3,
          );
          if (consumed) spend(by, 'valor', consumed);
        },
        undefined,
        { ground: false },
      );
    }

    // ---- Justice ---------------------------------------------------------------------

    /**
     * Who protects someone: kept with the protected, through their logging out and restarts, until
     * they cancel it from their own menu. A protector may protect more than one.
     */
    const PROTECTOR = 'justiceProtector';
    const protectorOf = (who: Being): number | undefined => {
      const serial = who.saved[PROTECTOR];
      return typeof serial === 'number' ? serial : undefined;
    };
    const offering = new Set<number>();
    const refusedUntil = new Map<number, number>();
    /** Until when one who has gained Justice for a murderer's death gains none for another. */
    const nextJustice = new Map<number, number>();

    /** "Cancel Protection" on one's own menu: the protection ends, and both are told. */
    function cancelProtection(who: Being): void {
      const protector = protectorOf(who);
      if (protector === undefined) return;
      who.save(PROTECTOR, undefined);
      const args = `${who.name}\t${shard.nameOf(protector) ?? ''}`;
      // The protective relationship between ~1_PLAYER1~ and ~2_PLAYER2~ has been ended.
      shard.being(protector)?.tellCliloc(1049371, undefined, { args });
      who.tellCliloc(1049371, undefined, { args });
    }
    /** What one's own menu offers of the virtues: Cancel Protection, to one protected. */
    function menu(
      viewer: Being,
      target: Being,
    ): { cliloc: number; range: number; run: () => void }[] {
      if (!viewer.is(target) || protectorOf(viewer) === undefined) return [];
      return [{ cliloc: 3006157, range: 0, run: () => cancelProtection(viewer) }]; // Cancel Protection
    }

    function useJustice(by: Being): void {
      if (by.dead) return;
      if (endless(by)) return by.tellCliloc(1111860); // Endless Journey account players cannot offer protection to another player.
      const problem = justiceProblem(by);
      if (problem) return by.tellCliloc(problem);
      by.tellCliloc(1049366); // Choose the player you wish to protect.
      by.pickThen(
        (picked) => {
          const target = picked?.being;
          if (target && !inReach(by, target, REACH.justice)) return;
          const again = justiceProblem(by);
          if (again) return by.tellCliloc(again);
          if (!target || !target.isPlayer) return by.tellCliloc(1049678); // Only players can be protected.
          if (endless(target)) return by.tellCliloc(1111861); // Endless Journey account players cannot be protected by another player.
          if (target.map !== 0) return by.tellCliloc(1049372); // You cannot use this ability here.
          if (target.is(by) || target.criminal || target.murderer) return by.tellCliloc(1049436); // That player cannot be protected.
          if (protectorOf(target) !== undefined || offering.has(target.serial))
            return by.tellCliloc(1049369); // You cannot protect that player right now.
          offering.add(target.serial);
          protectionOffer(by.name).showThen(target, (answer) => {
            offering.delete(target.serial);
            const args = `${by.name}\t${target.name}`;
            if (answer?.pressed !== true) {
              target.tellCliloc(1049453, undefined, { args }); // You have declined protection from ~1_NAME~.
              by.tellCliloc(1049454, undefined, { args }); // ~2_NAME~ has declined your protection.
              refusedUntil.set(by.serial, engine.now() + 15 * 60);
              return;
            }
            const late = justiceProblem(by);
            if (late) return by.tellCliloc(late);
            if (
              target.map !== 0 ||
              target.criminal ||
              target.murderer ||
              protectorOf(target) !== undefined
            )
              return by.tellCliloc(1049369);
            target.save(PROTECTOR, by.serial);
            target.tellCliloc(1049451, undefined, { args }); // You are now being protected by ~1_NAME~.
            by.tellCliloc(1049452, undefined, { args }); // You are now protecting ~2_NAME~.
          });
        },
        undefined,
        { ground: false },
      );
    }

    function justiceProblem(by: Being): number | undefined {
      if (level(by, 'justice') < 1) return 1049610; // You must reach the first path in this virtue to invoke it.
      if (engine.now() < (refusedUntil.get(by.serial) ?? 0)) return 1049370; // You must wait a while before offering your protection again.
      if (protectorOf(by) !== undefined) return 1049542; // You cannot protect someone while being protected.
      if (by.map !== 0) return 1049372; // You cannot use this ability here.
      return undefined;
    }

    // An offer they had not answered is no longer in the way of another once they leave; protection outlasts it.
    onLogout(({ serial }) => {
      offering.delete(serial);
      if ((refusedUntil.get(serial) ?? 0) <= engine.now()) refusedUntil.delete(serial);
      if ((nextJustice.get(serial) ?? 0) <= engine.now()) nextJustice.delete(serial);
    });

    /** The regions of the map for Justice: Felucca's mainland, its dungeons and the lost lands are each apart. */
    const regionOf = (who: Being): number =>
      who.map >= 2 ? 0 : who.x < 5120 ? 0 : who.y < 2304 ? 1 : 2;
    // A champion's scroll goes to a protector only within a hundred tiles of the champion; the Harrower's asks no such thing.
    function justiceBonus(recipient: Being, near?: Being): Being[] {
      const protector = shard.being(protectorOf(recipient) ?? 0);
      if (
        !protector ||
        endless(protector) ||
        endless(recipient) ||
        protector.map !== recipient.map ||
        (near !== undefined && (near.map !== protector.map || protector.distanceTo(near) > 100)) ||
        protector.murderer ||
        protector.criminal ||
        regionOf(protector) !== regionOf(recipient)
      )
        return [];
      const chance = [0, 60, 80, 100][level(protector, 'justice')]!;
      if (chance <= Math.random() * 100) return [];
      protector.tellCliloc(1049368); // You have been rewarded for your dedication to Justice!
      return [protector];
    }

    // Killing a murderer earns Justice, by their skill, once in a while.
    onDeath((victim, by) => {
      const killer = by?.master ?? by;
      if (!victim.isPlayer || !victim.murderer || !killer?.isPlayer || killer.is(victim)) return;
      if (engine.now() < (nextJustice.get(killer.serial) ?? 0)) return;
      const total = engine.skillNames().reduce((sum, name) => sum + victim.skill(name), 0) * 10;
      if (award(killer, 'justice', Math.trunc(total / 7), [1049363, 1049367])) {
        killer.effect(0x375a, { speed: 9, duration: 20 });
        killer.sound(0x1f7);
        nextJustice.set(killer.serial, engine.now() + 60 * Math.max(1, Math.trunc(total / 1000)));
      }
    });

    // ---- Sacrifice -------------------------------------------------------------------

    const fame = ():
      | {
          fameOf(who: Being): number;
          karmaOf(who: Being): number;
          awardFame(who: Being, offset: number, tell?: boolean): void;
        }
      | undefined => use('fame');

    function useSacrifice(by: Being): void {
      if (by.hidden) return by.tellCliloc(1052015); // You cannot do that while hidden.
      if (by.dead) return resurrectSelf(by);
      by.pickThen(
        (picked) => {
          const target = picked?.being as Creature | undefined;
          if (!target || !inReach(by, target, REACH.sacrifice)) return;
          if (!SACRIFICEABLE.has(target.kind.replace(/ /g, '')) || target.master || target.summoned)
            return by.tellCliloc(1052014); // You cannot sacrifice your fame for that creature.
          if ((target.hits * 100) / Math.max(1, target.hitsMax) < 90) return by.tellCliloc(1052013); // You cannot sacrifice for this monster because it is too damaged.
          if (by.hidden) return by.tellCliloc(1052015);
          if (points(by, 'sacrifice') >= most('sacrifice')) return by.tellCliloc(1052068); // You have already attained the highest path in this virtue.
          const mine = fame()?.fameOf(by) ?? 0;
          if (mine < 2500) return by.tellCliloc(1052017); // You do not have enough fame to sacrifice.
          if (Date.now() - Number(by.saved['lastSacrifice'] ?? 0) < 86_400_000)
            return by.tellCliloc(1052016); // You must wait approximately one day before sacrificing again.
          const gain = mine < 5000 ? 500 : mine < 10000 ? 1000 : 2000;
          fame()?.awardFame(by, -mine, false);
          target.sayCliloc(1052009, { hue: 0x3b2 }); // I have seen the error of my ways!
          by.tellCliloc(1052010); // You have set the creature free.
          after(1, () => shard.being(target.serial) && engine.remove(target));
          by.save('lastSacrifice', Date.now());
          award(by, 'sacrifice', gain, [1054160, 1052008]);
          by.tellCliloc(1052016);
        },
        undefined,
        { ground: false },
      );
    }

    function resurrectSelf(by: Being): void {
      if (by.criminal) return by.tellCliloc(1052007); // You cannot use this ability while flagged as a criminal.
      if (level(by, 'sacrifice') < 1) return by.tellCliloc(1052004); // You cannot use this ability.
      if (Number(by.saved['resurrections'] ?? 0) <= 0) return by.tellCliloc(1052005); // You do not have any resurrections left.
      resurrectionOffer().showThen(by, (answer) => {
        if (answer?.pressed !== true || !by.dead || Number(by.saved['resurrections'] ?? 0) <= 0)
          return;
        if (!engine.resurrect(by)) return;
        by.save('resurrections', Number(by.saved['resurrections'] ?? 0) - 1);
        // What lies on one's last corpse, wherever it lies, comes back to the pack: all that can
        // be moved, but the hair and beard laid on it.
        let corpse: Thing | undefined;
        let died = -Infinity;
        for (const one of engine.corpses()) {
          const kept = engine.corpseOf(one);
          if (kept?.owner === by.serial && kept.died > died) [corpse, died] = [one, kept.died];
        }
        if (!corpse || !by.pack) return;
        const HAIR = new Set<number>([client.layers.hair, client.layers.facialHair]);
        const hair = new Set(
          (engine.corpseOf(corpse)?.worn ?? [])
            .filter((one) => HAIR.has(one.layer))
            .map((one) => one.serial),
        );
        for (const thing of corpse.contents())
          if (thing.movable && !hair.has(thing.serial)) thing.putIn(by.pack);
      });
    }

    // ---- Honor (from Samurai Empire on) ---------------------------------------------

    /**
     * One honourable fight: who honours whom, from where it was declared, how
     * much of the target's harm was done and how much of it honourably, the
     * Perfection reached, and who struck first.
     */
    interface Honouring {
      source: number;
      target: number;
      from: { map: number; x: number; y: number };
      honourable: number;
      total: number;
      perfection: number;
      /** Who struck first: nobody yet, the honourer ("delivered"), or the target ("granted"). */
      firstHit: 'none' | 'delivered' | 'granted';
      /** The next harm to the target is a poison's. */
      poisoned: boolean;
      /** The target's hit points when last seen hurt, for the harm of the blow that kills it. */
      lastHits: number;
      /** When it ends of itself, by the game's clock: forty minutes on. */
      until: number;
    }
    /** Every honourable fight, by the honourer's serial; and who honours each target. */
    const honouring = new Map<number, Honouring>();
    const honouredBy = new Map<number, number>();
    /** Who embraces their honour, until when by the game's clock. */
    const embracing = new Map<number, number>();
    const HONOR_RANGE = 12;
    const EMBRACE_WAIT_MS = 5 * 60_000;

    const sentBy = (who: Being): Honouring | undefined => honouring.get(who.serial);
    const receivedBy = (who: Being): Honouring | undefined => {
      const source = honouredBy.get(who.serial);
      return source === undefined ? undefined : honouring.get(source);
    };
    const honourActive = (who: Being): boolean => (embracing.get(who.serial) ?? 0) > engine.now();

    /** The icons by the status bar, from Mondain's Legacy on (game/combat/buff-icons.ts): the one honouring is shown whom, and their Perfection achieved. */
    const icons = (): BuffIcons | undefined => use<BuffIcons>('buff-icons');

    function endHonouring(context: Honouring): void {
      if (honouring.get(context.source) === context) honouring.delete(context.source);
      if (honouredBy.get(context.target) === context.source) honouredBy.delete(context.target);
      const source = shard.being(context.source);
      if (source) icons()?.hide(source, 'honored', 'achieve perfection');
    }

    function useHonor(by: Being): void {
      if (by.dead) return;
      by.tellCliloc(1063160); // Target what you wish to honor.
      by.pickThen(
        (picked) => {
          const target = picked?.being;
          if (!target || by.dead) return;
          if (target.is(by)) return embraceHonor(by);
          if (target.map !== by.map || by.distanceTo(target) > HONOR_RANGE)
            return by.tellCliloc(1063232); // You are too far away to honor your opponent
          if (!by.canSee(target)) return by.tellCliloc(500237); // Target can not be seen.
          honour(by, target);
        },
        undefined,
        { ground: false },
      );
    }

    /** Declares honourable combat on a target, if it may be. */
    function honour(source: Being, target: Being): void {
      const theirs = receivedBy(target);
      if (theirs) {
        if (theirs.source === source.serial) return source.tellCliloc(1115882); // You don't need to declare again. You are already under Honorable Combat with this target.
        return source.tellCliloc(1063233); // Somebody else is honoring this opponent
      }
      if (target.hits < target.hitsMax) return source.tellCliloc(1063166); // You cannot honor this monster because it is too damaged.
      // A person of good name may not be honoured in a guarded town, but on Felucca.
      const fairGame =
        !target.isPlayer && (target.kindNotoriety === 3 || target.kindNotoriety === 6);
      if (target.bodyType === 'human' && !fairGame && source.town?.guarded && source.map !== 0)
        return source.tellCliloc(1001018); // You cannot perform negative acts on your target.
      // From Mondain's Legacy on players are not to be honoured.
      if (target.isPlayer && engine.era.atLeast('ml')) return source.tellCliloc(1075614); // You cannot honor other players.
      const before = sentBy(source);
      if (before) endHonouring(before);
      const context: Honouring = {
        source: source.serial,
        target: target.serial,
        from: { map: source.map, x: source.x, y: source.y },
        honourable: 0,
        total: 0,
        perfection: 0,
        firstHit: 'none',
        poisoned: false,
        lastHits: target.hits,
        until: engine.now() + 40 * 60,
      };
      honouring.set(source.serial, context);
      honouredBy.set(target.serial, source.serial);
      source.face(directionTo(source, target));
      source.tellCliloc(1115884); // You Started Honorable Combat!
      icons()?.show(source, 'honored', { args: [target.name] });
      // The bow of one on foot in their own body.
      if (source.body === (source.female ? 401 : 400) && !mounted(source)) source.animate(32, 5);
    }

    const mounted = (who: Being): boolean =>
      who.worn().some(({ layer }) => layer === client.layers.mount);
    function directionTo(from: Being, to: Being): number {
      const [dx, dy] = [Math.sign(to.x - from.x), Math.sign(to.y - from.y)];
      const ways: Readonly<Record<string, number>> = {
        '0,-1': 0,
        '1,-1': 1,
        '1,0': 2,
        '1,1': 3,
        '0,1': 4,
        '-1,1': 5,
        '-1,0': 6,
        '-1,-1': 7,
      };
      return ways[`${dx},${dy}`] ?? from.facing;
    }

    /** How long Embrace Honor lasts at each path, in seconds: nothing below a Seeker's. */
    const embraceSeconds = (who: Being): number => [0, 30, 90, 300][level(who, 'honor')]!;

    function embraceHonor(by: Being): void {
      if (honourActive(by)) return by.tellCliloc(1063230); // You must wait awhile before you can embrace honor again.
      if (embraceSeconds(by) === 0) return by.tellCliloc(1063234); // You do not have enough honor to do that
      const waited = Date.now() - Number(by.saved['lastHonorUse'] ?? 0);
      if (waited < EMBRACE_WAIT_MS)
        return by.tellCliloc(1063240, undefined, {
          args: String(Math.ceil((EMBRACE_WAIT_MS - waited) / 60_000)),
        }); // You must wait ~1_HONOR_WAIT~ minutes before embracing honor again
      embraceHonorQuestion().showThen(by, (answer) => {
        if (answer?.pressed === true && !by.gone) activateEmbrace(by);
      });
    }

    /** Embrace Honor begun: no check again once the window is answered. */
    function activateEmbrace(by: Being): void {
      const seconds = embraceSeconds(by);
      const honor = points(by, 'honor');
      spend(by, 'honor', honor < 4399 ? 400 : honor < 10599 ? 600 : 1000);
      const until = engine.now() + seconds;
      embracing.set(by.serial, until);
      by.tellCliloc(1063235); // You embrace your honor
      after(seconds, () => {
        if (embracing.get(by.serial) !== until) return;
        embracing.delete(by.serial);
        const now = shard.being(by.serial);
        if (!now) return;
        now.save('lastHonorUse', Date.now());
        now.tellCliloc(1063236); // You no longer embrace your honor
      });
    }

    /** Someone harmed: whoever honours them counts it, and the target striking its honourer first grants it. */
    onHurt((who, by, amount) => {
      const received = receivedBy(who);
      if (received) {
        targetDamaged(received, who, by, amount);
        received.lastHits = who.hits;
      }
      const sent = sentBy(who);
      if (sent && by?.serial === sent.target && sent.firstHit === 'none') sent.firstHit = 'granted';
    });

    /** The honoured target harmed: the share done honourably, and who struck first. */
    function targetDamaged(
      context: Honouring,
      target: Being,
      by: Being | undefined,
      amount: number,
    ): void {
      if (context.firstHit === 'none') context.firstHit = 'delivered';
      // A poison's harm is counted in the whole as well as four fifths of it in the honourable share, so the share can never
      // come to more than all of it.
      context.total += amount;
      if (context.poisoned) {
        context.honourable += amount * 0.8;
        context.poisoned = false;
        return;
      }
      if (by?.serial === context.source) {
        const fair =
          target.canSee(by) &&
          target.lineTo(by) &&
          ((by.map === target.map && by.distanceTo(target) <= 1) ||
            (by.map === context.from.map && by.x === context.from.x && by.y === context.from.y));
        context.honourable += fair ? amount : amount * 0.8;
      } else if (by && by.masterSerial === context.source) context.honourable += amount * 0.8;
    }

    /** The honoured target has died: the honourer is restored by their Perfection and may gain in Honor. */
    function targetKilled(context: Honouring, target: Being, killer: Being | undefined): void {
      // The blow that killed it is harm done too.
      if (context.lastHits > 0) targetDamaged(context, target, killer, context.lastHits);
      endHonouring(context);
      const source = shard.being(context.source);
      if (!source) return;
      const targetFame = fame()?.fameOf(target) ?? target.natural?.fame ?? 0;
      if (context.perfection > 0 && !source.dead) {
        const restore = Math.min(
          Math.trunc((context.perfection * (targetFame + 5000)) / 25000),
          10,
        );
        source.setHits(Math.min(source.hitsMax, source.hits + restore));
        source.setStam(Math.min(source.stamMax, source.stam + restore));
        source.setMana(Math.min(source.manaMax, source.mana + restore));
      }
      if (points(source, 'honor') > targetFame) return;
      let gain =
        Math.trunc(targetFame / 100) * (context.total > 0 ? context.honourable / context.total : 1);
      gain *= context.honourable === context.total && context.firstHit === 'granted' ? 1.5 : 0.9;
      const awarded = Math.max(1, Math.min(Math.trunc(gain), 200));
      if (points(source, 'honor') >= most('honor')) return source.tellCliloc(1063228); // You cannot gain more Honor.
      award(source, 'honor', awarded, [1063225, 1063226]); // You have gained in Honor. / You have gained a path in Honor!
    }

    onDeath((victim, killer) => {
      // A death that is none (a change of form) is no kill to gain by.
      const received = victim.noKillAwards ? undefined : receivedBy(victim);
      if (received) targetKilled(received, victim, killer);
    });

    // Honour ends when either leaves the game or is gone, or forty minutes after it began.
    onLogout(({ serial }) => {
      const sent = honouring.get(serial);
      if (sent) endHonouring(sent);
      const source = honouredBy.get(serial);
      const received = source === undefined ? undefined : honouring.get(source);
      if (received) endHonouring(received);
      embracing.delete(serial);
    });
    every(1, () => {
      for (const context of [...honouring.values()]) {
        const target = shard.being(context.target);
        if (!shard.being(context.source) || !target || engine.now() >= context.until)
          endHonouring(context);
      }
    });

    // One who embraces their honor is not set upon by a creature that is not fighting them already (as it
    // chooses whom to go for): one they have harmed may still answer them.
    forbid('harm', (by, target) =>
      !by.isPlayer &&
      target.isPlayer &&
      honourActive(target) &&
      !by.fighting?.is(target) &&
      !by.quarrels.aggressors.has(target.serial)
        ? 'They embrace their honor.'
        : undefined,
    );

    const honor: Honor & {
      active(who: Being): boolean;
      perfection(source: Being, target: Being): number;
      luckBonus(killer: Being, victim: Being): number;
      helped(helper: Being, whom: Being): void;
      targetPoisoned(target: Being): void;
      declare(source: Being, target: Being): void;
      honours(source: Being): number | undefined;
    } = {
      damageBonus(attacker, target) {
        if (!engine.era.atLeast('se') || !attacker.isPlayer) return 0;
        // From Mondain's Legacy on honour adds nothing to a blow at another player.
        if (target.isPlayer && engine.era.atLeast('ml')) return 0;
        let bonus = 0;
        if (
          honourActive(attacker) &&
          attacker.map === target.map &&
          attacker.distanceTo(target) <= 1
        )
          bonus += 25;
        const sent = sentBy(attacker);
        if (sent?.target === target.serial) bonus += sent.perfection;
        return bonus;
      },
      targetHit(target, attacker) {
        const context = receivedBy(target);
        if (!context || attacker.serial !== context.source || context.perfection === 100) return;
        const bushido = Math.trunc(attacker.skill('Bushido'));
        if (bushido < 50) return;
        context.perfection += Math.trunc(bushido / 10);
        if (context.perfection >= 100) {
          context.perfection = 100;
          attacker.tellCliloc(1063254); // You have Achieved Perfection in inflicting damage to this opponent!
          // Shown to the one who achieved it, for five seconds: how much, and against whom.
          icons()?.show(attacker, 'achieve perfection', { seconds: 5, args: [100, target.name] });
        } else attacker.tellCliloc(1063255); // You gain in Perfection as you precisely strike your opponent.
      },
      targetMissed(target, attacker) {
        const context = receivedBy(target);
        if (!context || attacker.serial !== context.source || context.perfection === 0) return;
        context.perfection -= 25;
        icons()?.hide(attacker, 'achieve perfection');
        if (context.perfection <= 0) {
          context.perfection = 0;
          attacker.tellCliloc(1063256); // You have lost all Perfection in fighting this opponent.
        } else attacker.tellCliloc(1063257); // You have lost some Perfection in fighting this opponent.
      },
      /** Whether someone embraces their honor now. */
      active: honourActive,
      /** The Perfection someone has reached against whom they honour; nothing against anyone else. */
      perfection: (source, target) =>
        sentBy(source)?.target === target.serial ? (sentBy(source)?.perfection ?? 0) : 0,
      /** The luck Perfection adds to what the honoured target leaves (its square, a tenth of it). */
      luckBonus(killer, victim) {
        const sent = sentBy(killer);
        return sent?.target === victim.serial
          ? Math.trunc((sent.perfection * sent.perfection) / 10)
          : 0;
      },
      /** Helping the honoured target loses all Perfection. */
      helped(helper, whom) {
        const sent = sentBy(helper);
        if (!sent || sent.target !== whom.serial) return;
        sent.perfection = 0;
        icons()?.hide(helper, 'achieve perfection');
        helper.tellCliloc(1063256); // You have lost all Perfection in fighting this opponent.
      },
      /** Honor used on another, as the virtue's cursor answered with them would (from Samurai Empire on): for a shard's own system. */
      declare(source, target) {
        if (!engine.era.atLeast('se') || source.dead || target.is(source)) return;
        if (target.map !== source.map || source.distanceTo(target) > HONOR_RANGE)
          return source.tellCliloc(1063232); // You are too far away to honor your opponent
        if (!source.canSee(target)) return source.tellCliloc(500237); // Target can not be seen.
        honour(source, target);
      },
      /** Whom someone honours now, by serial, if anyone. */
      honours: (source) => sentBy(source)?.target,
      /** A poison is about to harm someone: if they are honoured, it counts as a poison's harm. */
      targetPoisoned(target) {
        const context = receivedBy(target);
        if (context) context.poisoned = true;
      },
    };
    provide('honor', honor);

    // ---- Compassion -------------------------------------------------------------------

    /** Five gains a day at most, the day counted from the first of them, kept with the character. */
    function compassion(who: Being, prisoner: boolean, quest?: { amount: number }): void {
      if (!who.isPlayer) return;
      let gains = Number(who.saved['compassionGains'] ?? 0);
      if (gains > 0 && Date.now() > Number(who.saved['nextCompassionDay'] ?? 0)) {
        gains = 0;
        who.save('nextCompassionDay', undefined);
      }
      if (gains >= 5) return who.tellCliloc(1053004); // You must wait about a day before you can gain in compassion again.
      // You have demonstrated your compassion!  Your kind actions have been noted.
      if (quest && points(who, 'compassion') < most('compassion'))
        who.tellCliloc(1074949, undefined, { hue: 0x2a });
      const amount = quest ? quest.amount : prisoner ? 400 : 200;
      if (!award(who, 'compassion', amount, [1053002, 1053005])) return who.tellCliloc(1053003); // You have achieved the highest path of compassion and can no longer gain any further.
      // You have gained in compassion. / You have achieved a path in compassion!
      who.save('nextCompassionDay', Date.now() + 86_400_000);
      who.save('compassionGains', gains + 1);
    }

    // ---- Humility and Spirituality (from Time of Legends) ------------------------------

    const tol = (): boolean => engine.era.atLeast('tol');
    const pets = (): { petsOf(master: Being): Being[] } | undefined => use('pets');
    const say = (who: Being, gained: boolean, path: boolean, numbers: readonly number[]): void =>
      who.tellCliloc(gained ? (path ? numbers[1]! : numbers[0]!) : numbers[2]!);
    /** Adds to a virtue, telling them by `numbers` (gained, gained a path, can gain no more). */
    function gain(who: Being, virtue: Virtue, amount: number, numbers: readonly number[]): void {
      if (amount <= 0) return;
      const before = level(who, virtue);
      const gained = award(who, virtue, amount);
      say(who, gained, gained && level(who, virtue) !== before, numbers);
    }

    /** A Humility Hunt: who is under its lowered resistances, and whether it is ending. */
    interface Hunt {
      readonly lowered: Set<number>;
      ending: boolean;
    }
    const hunts = new Map<number, Hunt>();
    /** Until when one whose hunt has ended may not begin another. */
    const huntRest = new Map<number, number>();
    const HUNT_MOD = 'humility hunt';
    const lowerFor = (hunt: Hunt, who: Being): void => {
      if (hunt.lowered.has(who.serial)) return;
      hunt.lowered.add(who.serial);
      const minus = -HUMILITY.huntResist;
      who.setResistMod(HUNT_MOD, {
        physical: minus,
        fire: minus,
        cold: minus,
        poison: minus,
        energy: minus,
      });
      engine.glow(who, 0x373a, 10, 16, 0);
    };
    /** Their resistances come back, theirs and their pets', and the hunt is over. */
    function endHunt(serial: number): void {
      const hunt = hunts.get(serial);
      if (!hunt) return;
      hunts.delete(serial);
      for (const one of hunt.lowered) {
        const who = shard.being(one);
        if (!who) continue;
        who.setResistMod(HUNT_MOD, undefined);
        icons()?.hide(who, 'humility hunt');
      }
    }

    /**
     * "lum lum lum": a hunt begun, or, spoken again, ended; its resistances
     * come back thirty seconds on, and a minute after that another may begin.
     */
    function humilityHunt(by: Being): void {
      if (by.dead) return;
      const hunt = hunts.get(by.serial);
      if (hunt) {
        if (hunt.ending) return by.tellCliloc(1155796); // You have already ended your journey on the Path of Humility.  You must wait before you restart your path.
        hunt.ending = true;
        by.tellCliloc(1155800); // You have ended your journey on the Path of Humility.
        engine.announce('humility.hunt', { ...engine.describe(by), state: 'ending' });
        after(HUMILITY.huntEndSeconds, () => {
          if (!hunts.has(by.serial)) return;
          endHunt(by.serial);
          huntRest.set(by.serial, engine.now() + HUMILITY.huntRestSeconds);
          engine.announce('humility.hunt', { ...engine.describe(by), state: 'over' });
        });
        return;
      }
      if ((huntRest.get(by.serial) ?? 0) > engine.now()) return by.tellCliloc(1155796);
      const begun: Hunt = { lowered: new Set(), ending: false };
      hunts.set(by.serial, begun);
      lowerFor(begun, by);
      for (const pet of pets()?.petsOf(by) ?? []) lowerFor(begun, pet);
      const args = String(HUMILITY.huntResist);
      by.tellCliloc(1155802, undefined, { args }); // You have begun your journey on the Path of Humility.  Your resists have been debuffed by ~1_DEBUFF~.
      by.tellCliloc(1155858); // You are now on a Humility Hunt. For each kill while you forgo the protection of resists, you shall continue on your path to Humility.  You may end your Hunt by speaking "Lum Lum Lum" at any time.
      icons()?.show(by, 'humility hunt', { args: [HUMILITY.huntResist] });
      engine.announce('humility.hunt', { ...engine.describe(by), state: 'begun' });
    }
    const hunting = (who: Being): boolean => hunts.has(who.serial);

    onSpeech((speaker, text) => {
      if (tol() && speaker.isPlayer && text.toLowerCase().includes('lum lum lum'))
        humilityHunt(speaker);
    });
    // A pet tamed or summoned while the hunt holds forgoes its resistances too.
    every(2, () => {
      for (const [serial, hunt] of hunts) {
        const hunter = shard.being(serial);
        if (!hunter || hunt.ending) continue;
        for (const pet of pets()?.petsOf(hunter) ?? []) lowerFor(hunt, pet);
      }
    });
    // Nobody hides while on the hunt: not by the skill, a spell, a potion, nor anything used.
    forbid('hide', (who) =>
      tol() && hunting(who) ? 'You cannot hide while on a Humility Hunt.' : undefined,
    );
    // Each evil creature slain while on the hunt is Humility, by its fame, shared among those who earned a share of it.
    onDeath((victim) => {
      if (!tol() || victim.isPlayer || victim.noKillAwards || hunts.size === 0) return;
      if ((fame()?.karmaOf(victim) ?? 0) >= 0) return;
      after(0, () => {
        const rights =
          use<{ lootingRights(victim: Being): number[] }>('corpses')?.lootingRights(victim) ?? [];
        const earners = new Set<number>();
        for (const serial of rights) {
          const one = shard.being(serial);
          const player = one?.isPlayer ? one : one?.master?.isPlayer ? one.master : undefined;
          if (player) earners.add(player.serial);
        }
        if (earners.size === 0) return;
        const worth = Math.min(
          HUMILITY.killMost,
          Math.max(1, Math.trunc((fame()?.fameOf(victim) ?? 0) / 5000) * 10),
        );
        const share = Math.trunc(worth / earners.size);
        for (const serial of earners) {
          const hunter = shard.being(serial);
          if (hunter && hunting(hunter)) gain(hunter, 'humility', share, HUMILITY_GAINS);
        }
      });
    });

    /** The pets embraced with Humility: by the pet's serial, whose embrace, its bonus, and until when. */
    const embraced = new Map<number, { by: number; regen: number; until: number }>();
    const EMBRACE = 'laid humility';
    function unembrace(pet: number, tell: boolean): void {
      const held = embraced.get(pet);
      if (!held) return;
      embraced.delete(pet);
      const creature = shard.being(pet);
      if (creature) delete creature.data[EMBRACE];
      const user = shard.being(held.by);
      if (!user) return;
      icons()?.hide(user, 'humility');
      if (tell) user.tellCliloc(1155823, user); // *Your pet's power returns to normal*
    }

    /**
     * An embrace a pet carries that this server is not keeping (one from before a restart, whose
     * embracer has left the game as everyone does at a restart): lifted, as a logout lifts it.
     */
    function staleEmbrace(pet: Being): void {
      if (pet.data[EMBRACE] !== undefined && !embraced.has(pet.serial)) delete pet.data[EMBRACE];
    }

    /** Embrace Humility: a pet's hit points come back faster for twenty minutes, by the path, for some of the virtue. */
    function useHumility(by: Being): void {
      if (level(by, 'humility') < 1) return by.tellCliloc(1155812); // You must be at least a Seeker of Humility to Invoke this ability.
      if (by.dead) return;
      by.tellCliloc(1155817); // Target the pet you wish to embrace with your Humility.
      by.pickThen(
        (picked) => {
          const pet = picked?.being;
          if (pet && !inReach(by, pet, REACH.humility)) return;
          if (!pet || pet.isPlayer || pet.masterSerial === undefined) return by.tellCliloc(1155813); // You can only embrace your Humility on a pet.
          if (pet.dead) return by.tellCliloc(1155815); // You cannot embrace Humility on the dead!
          const path = level(by, 'humility');
          if (path < 1) return by.tellCliloc(1155812);
          staleEmbrace(pet);
          if (embraced.has(pet.serial)) return by.tellCliloc(1156047); // That pet has already embraced Humility.
          // The bonus is the path's before the virtue is spent on it.
          const regen = HUMILITY.regen[path - 1]!;
          spend(by, 'humility', HUMILITY.cost);
          by.tellCliloc(1155818); // You have lost some Humility.
          const until = engine.now() + HUMILITY.embraceSeconds;
          embraced.set(pet.serial, { by: by.serial, regen, until });
          // Its end goes with it, so a restart that loses the timer below does not leave it on for good.
          pet.data[EMBRACE] = { regenHits: regen, ends: until, by: by.serial };
          by.tellCliloc(1155819, by, { hue: 1150 }); // *Your pet surges with the power of your Humility!*
          engine.glow(pet, 0x373a, 10, 16, 0);
          icons()?.show(by, 'humility', {
            seconds: HUMILITY.embraceSeconds,
            args: [pet.name, regen],
          });
          engine.announce('humility.embraced', {
            ...engine.describe(by),
            pet: engine.describe(pet),
            regen,
          });
          after(HUMILITY.embraceSeconds, () => {
            if (embraced.get(pet.serial)?.until === until) unembrace(pet.serial, true);
          });
        },
        undefined,
        { ground: false },
      );
    }
    // As the server starts or its scripts are read again, the embraces the pets carry are taken up
    // again where their embracer is still in the game (a reload), with the time they have left, and
    // lifted where not: everyone has left the game at a restart, and leaving ends an embrace.
    after(0, () => {
      const now = engine.now();
      for (const pet of engine.creatures()) {
        const laid = pet.data[EMBRACE] as
          { regenHits?: unknown; ends?: unknown; by?: unknown } | undefined;
        if (laid === undefined || embraced.has(pet.serial)) continue;
        const user = typeof laid.by === 'number' ? shard.being(laid.by) : undefined;
        const until = typeof laid.ends === 'number' ? laid.ends : 0;
        if (!user?.isPlayer || until <= now || typeof laid.regenHits !== 'number') {
          delete pet.data[EMBRACE];
          continue;
        }
        embraced.set(pet.serial, { by: user.serial, regen: laid.regenHits, until });
        after(until - now, () => {
          if (embraced.get(pet.serial)?.until === until) unembrace(pet.serial, true);
        });
      }
    });
    // A pet away while its master was (in the stables, from Samurai Empire on) comes back with them,
    // and with any embrace it carried from before a restart lifted.
    onLogin((who) => {
      after(0, () => {
        for (const pet of pets()?.petsOf(who) ?? []) staleEmbrace(pet);
      });
    });
    // Pets embraced so are seen to be.
    every(3, () => {
      for (const serial of embraced.keys()) {
        const pet = shard.being(serial);
        if (!pet || pet.dead) unembrace(serial, false);
        else engine.glow(pet, 0x376a, 9, 32, 0);
      }
    });

    /** Spirituality's shields: by the one who gave it, on whom, how much of each harm it takes, what it has left, and until when. */
    interface Shield {
      readonly on: number;
      readonly reduction: number;
      pool: number;
      readonly until: number;
    }
    const shields = new Map<number, Shield>();
    const shieldOn = (who: Being): [number, Shield] | undefined =>
      [...shields].find(([, shield]) => shield.on === who.serial);
    function unshield(by: number, tell: boolean): void {
      const shield = shields.get(by);
      if (!shield) return;
      shields.delete(by);
      const on = shard.being(shield.on);
      if (!on) return;
      icons()?.hide(on, 'spirituality');
      if (tell) on.tellCliloc(1155840); // Your spirit is no longer embraced. You feel less powerful.
    }

    /** Embrace Spirituality: a living player or pet takes less harm, by the path, until the shield is spent or twenty minutes pass. */
    function useSpirituality(by: Being): void {
      if (by.dead) return;
      if (level(by, 'spirituality') < 1) return by.tellCliloc(1155829); // You must be a Seeker of Spirituality to invoke this Virtue.
      by.tellCliloc(1155827); // Target whom you wish to embrace with your Spirituality
      by.pickThen(
        (picked) => {
          const target = picked?.being;
          if (target && !inReach(by, target, REACH.spirituality)) return;
          const path = level(by, 'spirituality');
          if (path < 1) return by.tellCliloc(1155829);
          if (!target) return by.tellCliloc(1155837); // You can only embrace players and pets with Spirituality.
          if (target.dead) return by.tellCliloc(1155828); // Thy target must be among the living.
          if (!target.isPlayer && target.masterSerial === undefined) return by.tellCliloc(1155837);
          if (shieldOn(target)) return by.tellCliloc(1155836); // They are already embraced by Spirituality.
          if (use<{ attuned?(who: Being): boolean }>('spellweaving')?.attuned?.(target))
            return by.tellCliloc(1156039); // You may not use the Spirituality Virtue while the Attunement spell is active.
          // One shield of theirs at a time: a new one takes the place of the last.
          unshield(by.serial, true);
          const shield: Shield = {
            on: target.serial,
            reduction: SPIRITUALITY.reduction[path - 1]!,
            pool: SPIRITUALITY.pool[path - 1]!,
            until: engine.now() + SPIRITUALITY.seconds,
          };
          spend(by, 'spirituality', SPIRITUALITY.cost);
          shields.set(by.serial, shield);
          by.tellCliloc(1155835); // You have lost some Spirituality.
          target.tellCliloc(1155839); // Your spirit has been embraced! You feel more powerful!
          icons()?.show(target, 'spirituality', { args: [shield.reduction, shield.pool] });
          engine.announce('spirituality.shield', {
            ...engine.describe(by),
            on: engine.describe(target),
            reduction: shield.reduction,
            pool: shield.pool,
          });
          after(SPIRITUALITY.seconds, () => {
            if (shields.get(by.serial) === shield) unshield(by.serial, true);
          });
        },
        undefined,
        { ground: false },
      );
    }
    // The shield takes its share of harm from creatures (from Publish 94, not from players, their pets nor hirelings), and is spent by what gets through.
    adjust('harm', (target, from, damage) => {
      if (!tol() || shields.size === 0 || damage <= 0) return undefined;
      if (from && (from.isPlayer || from.masterSerial !== undefined)) return undefined;
      const held = shieldOn(target);
      if (!held) return undefined;
      const [by, shield] = held;
      const through = Math.trunc(damage - (damage * shield.reduction) / 100);
      shield.pool -= through;
      engine.glow(target, 0x373a, 10, 16, 0);
      if (shield.pool <= 0) unshield(by, true);
      else icons()?.show(target, 'spirituality', { args: [shield.reduction, shield.pool] });
      return through;
    });

    /** Spirituality for healing another player: as much as was healed, fifty at most. */
    function mended(healer: Being, patient: Being, amount: number): void {
      if (!tol() || amount <= 0 || !healer.isPlayer || !patient.isPlayer || healer.is(patient))
        return;
      gain(healer, 'spirituality', Math.min(SPIRITUALITY.healMost, amount), SPIRITUALITY_GAINS);
    }
    /** Spirituality for raising another player: fifty. */
    function raised(healer: Being, ghost: Being): void {
      if (!tol() || !healer.isPlayer || !ghost.isPlayer || healer.is(ghost)) return;
      gain(healer, 'spirituality', SPIRITUALITY.healMost, SPIRITUALITY_GAINS);
    }

    onLogout(({ serial }) => {
      endHunt(serial);
      huntRest.delete(serial);
      unshield(serial, false);
      for (const [by, shield] of shields) if (shield.on === serial) unshield(by, false);
      for (const [pet, held] of embraced) if (held.by === serial) unembrace(pet, false);
    });

    /** What the panel shows of someone's virtues: each one's points and path, and from Time of Legends their hunt, shield and embraced pets. */
    function of(serial: number, saved: Readonly<Record<string, unknown>>): Record<string, unknown> {
      const kept = (saved['virtues'] as Partial<Record<Virtue, number>> | undefined) ?? {};
      const named = ['', 'Seeker', 'Follower', 'Knight'] as const;
      const shield = [...shields].find(([, one]) => one.on === serial);
      return {
        virtues: VIRTUES.map(({ name }) => {
          const value = kept[name] ?? 0;
          const path =
            value < 4000 ? 0 : value >= most(name) ? 3 : Math.trunc((value + 10000) / 10000);
          return { virtue: name, points: value, path: named[path] || null, most: most(name) };
        }),
        hunt: hunts.has(serial) ? { ending: hunts.get(serial)!.ending } : null,
        shield: shield
          ? {
              by: shield[0],
              reduction: shield[1].reduction,
              pool: shield[1].pool,
              secondsLeft: Math.max(0, Math.round(shield[1].until - engine.now())),
            }
          : null,
        embraced: [...embraced]
          .filter(([, held]) => held.by === serial)
          .map(([pet, held]) => ({
            pet,
            regen: held.regen,
            secondsLeft: Math.max(0, Math.round(held.until - engine.now())),
          })),
      };
    }
    /** Staff set a virtue's points for someone in the game. */
    function setPoints(who: Being, virtue: Virtue, value: number): void {
      const was = points(who, virtue);
      set(who, virtue, value);
      if (virtue === 'sacrifice') who.save('resurrections', level(who, 'sacrifice'));
      engine.announce('virtues.changed', {
        ...engine.describe(who),
        virtue,
        points: points(who, virtue),
        was,
        why: 'staff',
      });
    }

    provide('virtues', {
      of,
      menu,
      setPoints,
      points,
      level,
      award,
      spend,
      justiceBonus,
      compassion,
      hunting,
      mended,
      raised,
      humilityOf: (pet: Being) => embraced.get(pet.serial)?.regen ?? 0,
      shieldOf: (who: Being) => {
        const held = shieldOn(who);
        return held ? { by: held[0], reduction: held[1].reduction, pool: held[1].pool } : undefined;
      },
      useHumility,
      useSpirituality,
    } satisfies Virtues);
  },
  'The virtues of these eras: Valor from champion spawns, Justice from slaying murderers and protecting others, Sacrifice of fame for a resurrection, Compassion from escorts; from Time of Legends Humility’s hunt and embrace and Spirituality’s shield; the client’s virtue window.',
);
