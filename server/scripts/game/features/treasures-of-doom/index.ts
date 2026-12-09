import {
  system,
  type Being,
  type Spot,
  type Thing,
  type TooltipLine,
} from '@uojs/server/scripting';
import { earnedBy } from '../../items/_artifacts.ts';
import { creatureBudget } from '../../items/_loot-revamp.ts';
import { propertyOf } from '../../items/_properties.ts';
import { eventSeason, type EventMode, type SeasonalEvent } from '../seasonal-events/_data.ts';
import {
  Sheet,
  confirmThen,
  pictureWindow,
  previews,
  reader,
  windowKind,
} from '../../_ui/index.ts';
import {
  chooseRingSkill,
  claimQuestion,
  ringPreviews,
  showRewardsList,
  showTurnIn,
  tradePreviews,
  type RewardRow,
} from '../_turn-in.ts';
import {
  CAREY,
  DOOM_ARTIFACT,
  ELIZABETH,
  MALAS,
  MANUSCRIPTS,
  MOONGATE,
  MOONGATE_TO,
  OWAIN,
  PLAQUE,
  PLAQUE_TO,
  PLAQUE_WORD,
  REWARDS,
  RING_BONUS,
  RING_SKILLS,
  SEASON,
  SIGN,
  STORIES,
  TINCTURE_MS,
  VASES,
  VASE_AREA,
  VASE_MINUTES,
  artifactChance,
  countGain,
  inDoom,
  inMonastery,
  DOOM_SEASON,
  type Page,
} from './_data.ts';

/**
 * The Treasures of Doom, from High Seas on: Publish 87 (21 October 2014),
 * "available for a limited time during the Halloween season" (that year to
 * the first of December, and by Publish 88 "reactivated until 12/6/2014"),
 * and back each autumn after.
 *
 * - **The research camp** outside Dungeon Doom on Malas: Elizabeth the
 *   Professor tells of the excavation (her window of pages and choices),
 *   and Carey the Researcher, "Artifacts of Doom Trader", trades the
 *   artifacts for rewards and raises the dead who come to her, as a
 *   shrine's healer does: "you can resurrect at the research camp". Near
 *   her, she says so (1155591) every twenty-five seconds at most.
 * - **Artifacts of Doom**: "Slaying monsters inside Dungeon Doom (the
 *   dungeon and its Gauntlet) gives a chance for an Artifact of Doom to
 *   drop into your backpack ... Luck and creature difficulty play a factor,
 *   while your chances lower while hidden." Each kill there (not a pet nor
 *   a summoned creature) adds, for each living player with a right to its
 *   loot, half its fame, more by the square root of their luck in a hundred
 *   (half that for one hidden), to their count; the chance is then
 *   0.000863 × 10^(count / 235,000). One found ("You notice the crest of
 *   Doom on your fallen foe's equipment...", 1155588) begins the count
 *   again: a random weapon, armour, shield or jewel of the random item
 *   generator, of the creature's budget (100 at least) and its finder's
 *   luck, named "of Doom" (1155589) and coloured 2301; in the pack, or the
 *   bank (1079730), or at their feet (1072523).
 * - **Carey**: her menu's "Artifacts of Doom" shows what in the pack is of
 *   Doom, a point each (1155590); with none she says 1155591. "Claim
 *   Rewards" (1155593), or a double-click, the rewards, each confirmed and
 *   paid for only once it is in the pack (1073621; else 1074361, nothing
 *   taken; too few points 1073122): a Lantern of Light with its owner's
 *   name (30), the Tincture of Silver (10), the Antique Documents Kit (10),
 *   the title deeds The Atoned, Defender of the Living and Preserver of the
 *   Faith (20, 30 and 50), the Crook of Humility, the Scepter of Pride, the
 *   Cloak of Light, the Boots of Escaping and the Sterling Silver Ring (50
 *   each). Their things are game/features/treasures-of-doom/items.ts.
 * - **The ancient clay vases**: three lie in Doom's halls at a time, fixed in
 *   place but there to be stolen as anything is (by its weight, at any
 *   Stealing), the thief told it is sealed with wax (1155626). One taken is
 *   replaced one to three minutes later. A blade on one in the pack cuts the
 *   wax and it shatters (1155629), half the time leaving ancient parchment,
 *   "in need of restoration by a skilled Scribe" (1155628).
 * - **The prophetic manuscript**, a scribe's (Inscription, "Other", 90 to
 *   115): ten ancient parchment, ten wood pulp, five beeswax and an antique
 *   documents kit; "if the craft fails, the antique documents kit will not
 *   be consumed" (game/crafting/crafting.ts). One of five texts at random, by Owain the
 *   Blind Prophet, whose characters "spell out the name of Mondain's
 *   murdered father".
 * - **The plaque and the monastery**: a plaque in the dungeon, of raised
 *   runic characters (1155660, to one who comes near, every ten minutes),
 *   asks for a word (1155661); the father's name takes one into the Doom
 *   monastery, anything else nothing (1155663). Owain the Blind keeps
 *   there, with his prophecy; its moongate leads back. Magic carries no one
 *   in nor out of the monastery (teleporting within it works). The worn
 *   wooden sign by the sarcophagus (1155659) shows its inscription; Detect
 *   Hidden reveals what is hidden on it (1155658), and it shows that after.
 *
 * It runs while the "Treasures of Doom" setting says: off (the default), on,
 * or in season (21 October to 6 December, as the event first ran). While it
 * runs its people, plaque, sign, moongate and vases stand (placed within a
 * minute, and taken away when it stops); the monastery's travel rule holds
 * from High Seas on either way. Staff: "[treasuresofdoom", the panel's World
 * page and the "treasures-of-doom" service.
 *
 * Told: treasures-of-doom.artifact, .turned-in, .reward, .placed, .removed.
 * Kept: each player's count and points (saved on the character), what is
 * placed, the vases and when the next is due (the store).
 *
 * The Cloak of Light is altered at a soul forge, by a grandmaster tailor or
 * a tailoring alter contract, into the Wing Armor of Light, its gargoyle form
 * (items.ts). Not followed: the Crook of Humility's damage
 * increase is 20, where the notes write it as "-20%"; a crook of Spell
 * Channeling with less damage is no reward the game's tables have.
 */

/** What this system offers under the name "treasures-of-doom". */
export interface TreasuresOfDoom {
  /** Whether the event runs now, by its setting and the date. */
  running(): boolean;
  /** Places the camp, the plaque, the sign, the moongate and the vases: how many things. Nothing where Malas is not open. */
  place(): number;
  /** Takes them all away: how many. */
  remove(): number;
  status(): DoomStatus;
  staff(action: string, body?: Record<string, unknown>): string | { error: string };
  /** An Artifact of Doom for someone, of a budget: in their pack, their bank, or at their feet. */
  giveArtifact(to: Being, budget: number): Thing | undefined;
  isArtifact(thing: Thing): boolean;
  turnIn(carey: Being, by: Being): void;
  showRewards(carey: Being, by: Being): void;
  /** Claims a reward by its key: what was made, or nothing (and they are told why). */
  claim(by: Being, key: string): Thing | undefined;
  /** Makes a reward's thing by its key, for staff. */
  make(into: Thing, key: string, owner?: string): Thing | undefined;
  describe(saved: Readonly<Record<string, unknown>>): { points: number; count: number };
  story(who: Being, name: 'elizabeth' | 'owain'): void;
  menu(viewer: Being, target: Being): { cliloc: number; range: number; run: () => void }[];
  beingTooltip(who: Being): readonly TooltipLine[];
  travelForbidden(how: string, spot: Spot): string | undefined;
  carve(by: Being, thing: Thing): boolean;
  stolen(thing: Thing, by: Being): boolean;
  reveal(by: Being, at: Spot, range: number): number;
  usePlaque(plaque: Thing, by: Being): void;
  useSign(sign: Thing, by: Being): void;
  useTincture(tincture: Thing, by: Being): void;
  useRing(ring: Thing, by: Being): void;
  useDeed(deed: Thing, by: Being): void;
  readManuscript(manuscript: Thing, by: Being): void;
}

export interface DoomStatus {
  setting: string;
  running: boolean;
  season: { from: string; to: string };
  placed: boolean;
  carey: boolean;
  elizabeth: boolean;
  owain: boolean;
  vases: { serial: number; x: number; y: number; z: number }[];
  /** When the next vase is due, if one is missing (ISO time). */
  nextVase: string | null;
  players: { serial: number; name: string; points: number; count: number; chance: number }[];
}

interface Kept {
  points?: number;
  count?: number;
}
interface Placed {
  spawners: number[];
  things: number[];
}
interface LootRevamp {
  generate(
    thing: Thing,
    options: { budget: number; luck?: number; prefix?: number; suffix?: number },
  ): void;
  clear(thing: Thing): void;
  luckOf(who: Being): number;
}
interface MagicItems {
  make(
    into: Thing,
    magic: { properties: number; intensity: readonly [number, number] },
    killer?: Being,
  ): Thing | undefined;
}

const KEPT = 'treasuresOfDoom';
const KINDS = { carey: 'carey', elizabeth: 'elizabeth', owain: 'owain' } as const;
const NEAR_CAREY = 8;
const SPEAK_EVERY = 25_000;
const MESSAGE_EVERY = 10 * 60_000;
const STORY_WINDOW = windowKind(0x7a, import.meta.url, "Elizabeth's and Owain's stories");
const JOURNAL_WINDOW = windowKind(0x7b, import.meta.url, 'a prophetic manuscript');
const SIGN_WINDOW = windowKind(0x7c, import.meta.url, "Doom's sign");
const TURN_IN_WINDOW = windowKind(0x7f63, import.meta.url, "Carey's turn-in");
const REWARDS_WINDOW = windowKind(0x7f64, import.meta.url, "Carey's rewards");
const CLAIM_WINDOW = windowKind(0x7f65, import.meta.url, "a reward of Carey's claimed");
const RING_WINDOW = windowKind(0x7f66, import.meta.url, "the Sterling Silver Ring's skill");
const RING_SURE_WINDOW = windowKind(
  0x7f67,
  import.meta.url,
  "the Sterling Silver Ring's skill asked",
);
const BLADE_SOUNDS = [0x3e, 0x3f, 0x40, 0x41];
const MINUTE = 60_000;

const random = (n: number): number => Math.floor(Math.random() * n);
const between = (low: number, high: number): number => low + random(high - low + 1);
const two = (n: number): string => String(n).padStart(2, '0');

// ---- the windows ------------------------------------------------------------------------------

const TITLE = { cliloc: 1155595 }; // Artifacts of Doom
/** The rewards as Carey's list shows them. */
const REWARD_ROWS: readonly RewardRow<string>[] = REWARDS.map((one) => ({
  key: one.key,
  graphic: one.graphic,
  hue: one.hue,
  name: { cliloc: one.cliloc },
  cost: one.cost,
}));
const claimOf = (reward: { cost: number; graphic: number; hue?: number }) =>
  claimQuestion({ kind: CLAIM_WINDOW, text: `It costs ${reward.cost} points.`, reward });

tradePreviews('treasures of doom carey', {
  turnIn: {
    title: TITLE,
    verb: 'Turn in',
    graphics: [0x13b9, 0x1f09, 0x1b76],
    kind: TURN_IN_WINDOW,
  },
  rewards: { title: TITLE, rewards: REWARD_ROWS, kind: REWARDS_WINDOW },
  claim: claimOf,
  description:
    'Carey of the Treasures of Doom: Artifacts of Doom turned in for points, her rewards for them, and a reward claimed.',
  file: import.meta.url,
});
ringPreviews('sterling silver ring', {
  skills: RING_SKILLS,
  bonus: RING_BONUS,
  kinds: [RING_WINDOW, RING_SURE_WINDOW],
  description:
    'The Sterling Silver Ring of the Treasures of Doom: the skill it is to give a bonus to, and whether they are sure.',
  file: import.meta.url,
});

/**
 * A conversation of the camp's (the game's own window): the scroll (454 by
 * 480), its title, OK, and its pages the client turns, each its words and
 * the choices that turn to another.
 */
function storySheet(story: { title: number; pages: readonly Page[] }): Sheet<'ok'> {
  const sheet = new Sheet<'ok'>({
    width: 454,
    height: 480,
    at: [100, 100],
    frame: 0,
    closable: false,
    kind: STORY_WINDOW,
  })
    .panel(0, 0, 454, 480, 9380)
    .cliloc(140, 45, 250, 24, story.title, 0x7fff)
    .button(345, 440, 'ok', [0xf7, 0xf8]);
  story.pages.forEach((one, i) => {
    sheet.page(i + 1).cliloc(107, 140, 300, 150, one.words, { scroll: true, color: 0x7fff });
    (one.choices ?? []).forEach((choice, n) =>
      sheet
        .turn(115, 300 + n * 20, choice.page, [0x26b0, 0x26b1])
        .cliloc(145, 300 + n * 20, 250, 24, choice.words, 0x7fff),
    );
  });
  return sheet;
}

/** A prophetic manuscript (the game's own window): its page, its title and its words, by its number among them. */
const manuscriptSheet = (index: number) =>
  reader({
    width: 500,
    height: 640,
    at: [10, 10],
    frame: 0,
    kind: JOURNAL_WINDOW,
    picture: { picture: 0x761c, x: 0, y: 0 },
    title: {
      x: 50,
      y: 20,
      cliloc: 1154645,
      args: `#${MANUSCRIPTS.title + index}`,
      width: 450,
      height: 20,
    },
    body: {
      x: 95,
      y: 50,
      cliloc: MANUSCRIPTS.words + index,
      width: 380,
      height: 600,
      scroll: true,
    },
  });

/** Doom's sign (the game's own window): its picture, as it is or with what Detect Hidden found on it. */
const signSheet = (revealed: boolean) =>
  pictureWindow({
    picture: revealed ? 0x7779 : 0x7724,
    width: 400,
    height: 400,
    at: [150, 150],
    kind: SIGN_WINDOW,
  });

previews(
  'treasures of doom camp',
  {
    "Elizabeth's account": () => storySheet(STORIES.elizabeth),
    "Owain's prophecy": () => storySheet(STORIES.owain),
    'a prophetic manuscript': () => manuscriptSheet(2),
    'the sign': () => signSheet(false),
    'the sign, revealed': () => signSheet(true),
  },
  {
    description:
      "The Treasures of Doom's camp: Elizabeth's and Owain's stories, a prophetic manuscript read, and the sign as it is and as Detect Hidden shows it.",
    file: import.meta.url,
  },
);

export default system(
  'treasures-of-doom',
  ({
    engine,
    shard,
    store,
    settings,
    provide,
    use,
    command,
    every,
    after,
    onDeath,
    onArrive,
    onLogout,
  }) => {
    const mine = settings({
      running: {
        label: 'Treasures of Doom',
        help: 'The Treasures of Doom of High Seas (Publish 87): off, on, or in season (21 October to 6 December, as it first ran). While it runs the research camp stands outside Doom and its creatures give Artifacts of Doom.',
        type: 'choice',
        default: 'off',
        options: ['off', 'on', 'in season'],
      },
    });

    const hs = (): boolean => engine.era.atLeast('hs');
    const malasOpen = (): boolean => engine.maps().some((map) => map.id === MALAS && map.open);
    const { running } = eventSeason(engine, {
      name: 'treasures of doom',
      title: 'The Treasures of Doom: Artifacts of Doom, and the research camp outside it',
      mode: () => mine.running,
      season: () => DOOM_SEASON,
      allowed: () => hs() && malasOpen(),
      file: import.meta.url,
    });

    const kept = (saved: Readonly<Record<string, unknown>>): Kept =>
      (saved[KEPT] as Kept | undefined) ?? {};
    const keep = (who: Being, change: Kept): void => {
      const next = { ...kept(who.saved), ...change };
      who.save(KEPT, (next.points ?? 0) === 0 && (next.count ?? 0) === 0 ? undefined : next);
    };
    const describe = (saved: Readonly<Record<string, unknown>>) => ({
      points: kept(saved).points ?? 0,
      count: kept(saved).count ?? 0,
    });

    const lootRevamp = (): LootRevamp | undefined => use<LootRevamp>('loot-revamp');
    const luckOf = (who: Being): number =>
      lootRevamp()?.luckOf(who) ?? Math.max(0, propertyOf(who, 'luck'));

    // ---- the Artifacts of Doom ------------------------------------------------------------------

    const isArtifact = (thing: Thing): boolean => thing.data['crest'] === 'doom';

    function giveArtifact(to: Being, budget: number): Thing | undefined {
      const magic = use<MagicItems>('magic-items');
      const revamp = lootRevamp();
      if (!magic || !revamp) return undefined;
      const kinds = { properties: 5, intensity: [50, 100] as const };
      let where: 'pack' | 'bank' | 'ground' = 'pack';
      let made = to.pack?.fits(0x1f09, 1) ? magic.make(to.pack, kinds, to) : undefined;
      if (!made && to.bankBox.fits(0x1f09, 1)) {
        made = magic.make(to.bankBox, kinds, to);
        where = 'bank';
      }
      if (!made && to.pack) {
        made = magic.make(to.pack, kinds, to);
        if (made) {
          made.place({ map: to.map, x: to.x, y: to.y, z: to.z });
          where = 'ground';
        }
      }
      if (!made) return undefined;
      revamp.clear(made);
      revamp.generate(made, {
        budget: Math.max(DOOM_ARTIFACT.leastBudget, budget),
        luck: luckOf(to),
        prefix: 0,
        suffix: 0,
      });
      made.setHue(DOOM_ARTIFACT.hue);
      made.set('crest', 'doom');
      made.set('nameLine', { cliloc: DOOM_ARTIFACT.cliloc, args: `#${made.label}` });
      to.sound(0x5b4);
      to.tellCliloc(1155588); // You notice the crest of Doom on your fallen foe's equipment and decide it may be of some value...
      if (where === 'bank') to.tellCliloc(1079730); // The item has been placed into your bank box.
      if (where === 'ground') to.tellCliloc(1072523); // You find an artifact, but your backpack and bank are too full to hold it.
      shard.emit('artifact', {
        ...engine.describe(to),
        serial: made.serial,
        graphic: made.graphic,
        where,
      });
      return made;
    }

    onDeath((victim, killer) => {
      if (victim.isPlayer || victim.noKillAwards || !running()) return;
      if (!inDoom(victim.map, victim.x, victim.y)) return;
      if (victim.masterSerial !== undefined || victim.summoned) return;
      const fame = victim.natural?.fame ?? 0;
      if (fame <= 0) return;
      const rights = use<{ lootingRights(victim: Being): number[] }>('corpses')?.lootingRights(
        victim,
      );
      for (const who of earnedBy(victim, killer, shard, rights, true)) {
        const count = (kept(who.saved).count ?? 0) + countGain(fame, luckOf(who), who.hidden);
        if (artifactChance(count) > Math.random()) {
          const made = giveArtifact(who, creatureBudget(fame, victim.kind));
          if (made) {
            keep(who, { count: 0 });
            continue;
          }
        }
        keep(who, { count });
      }
    });

    // ---- Carey: turning in and the rewards ---------------------------------------------------------

    const isCarey = (who: Being): boolean => !who.isPlayer && who.kind === KINDS.carey;
    const artifactsIn = (by: Being): Thing[] =>
      (by.pack?.contents() ?? []).filter(
        (thing) => isArtifact(thing) && thing.container?.serial === by.pack?.serial,
      );

    function turnIn(carey: Being, by: Being): void {
      if (!running() || by.dead || !by.isPlayer) return;
      const found = artifactsIn(by);
      if (found.length === 0) return void by.tellCliloc(1155591, carey); // Bring me items of Doom and I will reward you with valuable items.
      showTurnIn(by, {
        kind: TURN_IN_WINDOW,
        title: TITLE,
        verb: 'Turn in',
        things: () => (running() && !by.dead && by.isPlayer ? artifactsIn(by) : undefined),
        closed: () => void by.tellCliloc(1155591, carey),
        hand: (thing) => {
          if (!thing.exists || thing.container?.serial !== by.pack?.serial) return false;
          if (carey.gone || by.distanceTo(carey) > 7) {
            by.tellCliloc(500446); // That is too far away.
            return false;
          }
          const points = (kept(by.saved).points ?? 0) + 1;
          keep(by, { points });
          thing.remove();
          by.tellCliloc(1155590, undefined, { args: String(points) }); // You have turned in ~1_COUNT~ artifacts of Doom
          shard.emit('turned-in', { ...engine.describe(by), points });
          return artifactsIn(by).length > 0;
        },
      });
    }

    function showRewards(carey: Being, by: Being): void {
      if (!running() || !by.isPlayer || by.dead || by.distanceTo(carey) > 5) return;
      showRewardsList<string>(by, {
        kind: REWARDS_WINDOW,
        view: () => ({ title: TITLE, points: kept(by.saved).points ?? 0, rewards: REWARD_ROWS }),
        chosen: (key) => {
          const reward = REWARDS.find((one) => one.key === key);
          if (!reward) return;
          confirmThen(by, claimOf(reward), (yes) => {
            if (yes && !carey.gone && by.distanceTo(carey) <= 7) claim(by, reward.key);
          });
        },
      });
    }

    /** Makes a reward's thing into a container: a lantern named for its owner, a deed of its title. */
    function make(into: Thing, key: string, owner?: string): Thing | undefined {
      const reward = REWARDS.find((one) => one.key === key);
      if (!reward || !into.fits(reward.graphic, 1)) return undefined;
      const made = into.add(reward.kind, 1);
      if (!made) return undefined;
      if (reward.title !== undefined) made.set('title', reward.title);
      if (reward.kind === 'lantern of light' && owner) {
        made.set('ownerName', owner);
        made.set('nameLine', { cliloc: 1155597, args: owner }); // ~1_NAME~'s Lantern of Light
      }
      return made;
    }

    function claim(by: Being, key: string): Thing | undefined {
      const reward = REWARDS.find((one) => one.key === key);
      if (!reward || !running()) return undefined;
      const now = kept(by.saved).points ?? 0;
      if (now < reward.cost) return void by.tellCliloc(1073122); // You don't have enough points for that!
      const made = by.pack ? make(by.pack, key, by.name) : undefined;
      if (!made) return void by.tellCliloc(1074361); // The reward could not be given.  Make sure you have room in your pack.
      keep(by, { points: now - reward.cost });
      by.tellCliloc(1073621); // Your reward has been placed in your backpack.
      by.sound(0x5a7);
      shard.emit('reward', { ...engine.describe(by), reward: key, cost: reward.cost });
      return made;
    }

    function menu(
      viewer: Being,
      target: Being,
    ): { cliloc: number; range: number; run: () => void }[] {
      if (!running() || !isCarey(target) || !viewer.isPlayer) return [];
      return [
        { cliloc: 1155595, range: 2, run: () => turnIn(target, viewer) }, // Artifacts of Doom
        { cliloc: 1155593, range: 2, run: () => showRewards(target, viewer) }, // Claim Rewards
      ];
    }

    function beingTooltip(who: Being): readonly TooltipLine[] {
      return hs() && isCarey(who) ? [{ cliloc: 1155594 }] : []; // Artifacts of Doom Trader
    }

    // ---- the conversations and the manuscripts ------------------------------------------------------

    function story(who: Being, name: 'elizabeth' | 'owain'): void {
      storySheet(STORIES[name]).showThen(who, () => {});
    }

    function readManuscript(manuscript: Thing, by: Being): void {
      if (!by.pack || !manuscript.isWithin(by.pack)) return;
      manuscriptSheet(Number(manuscript.data['index'] ?? 0)).showThen(by, () => {});
    }

    // ---- the reward things ----------------------------------------------------------------------

    const inPack = (thing: Thing, by: Being): boolean =>
      by.pack !== undefined && thing.isWithin(by.pack);
    const near = (thing: Thing, by: Being, range: number): boolean => {
      const lies = thing.holder ?? thing.spot;
      return (
        lies !== undefined && (!thing.holder || thing.holder.is(by)) && by.distanceTo(lies) <= range
      );
    };

    function useDeed(deed: Thing, by: Being): void {
      if (!inPack(deed, by)) return void by.tellCliloc(1042001); // That must be in your pack for you to use it.
      const title = Number(deed.data['title'] ?? 0);
      if (!title) return;
      const titles = use<{ grantTitle(who: Being, title: number): boolean }>('collections');
      const held = Array.isArray(by.saved['rewardTitles'])
        ? (by.saved['rewardTitles'] as number[])
        : [];
      const granted = titles
        ? titles.grantTitle(by, title)
        : !held.includes(title) && (by.save('rewardTitles', [...held, title]), true);
      if (!granted) return void by.tellCliloc(1073626); // You already have that title!
      by.tellCliloc(1155605, undefined, { args: `#${title}` }); // Thou hath been bestowed the title ~1_TITLE~!
      deed.remove();
    }

    /** What the Tincture of Silver may be put on: a weapon, a spellbook or an instrument. */
    const SPELLBOOKS = new Set([0x0efa, 0x2252, 0x2253, 0x238c, 0x23a0, 0x2d50, 0x2d9d]);
    const slayable = (thing: Thing): boolean =>
      thing.arms?.weapon !== undefined ||
      SPELLBOOKS.has(thing.graphic) ||
      use<{ isInstrument(thing: Thing): boolean }>('barding')?.isInstrument(thing) === true;
    const treated = (): number[] => store.get<number[]>('tinctured') ?? [];

    function useTincture(tincture: Thing, by: Being): void {
      if (!inPack(tincture, by)) return void by.tellCliloc(1042001); // That must be in your pack for you to use it.
      by.tellCliloc(1155613); // Target the weapon, spellbook, or instrument you wish to apply this to...
      by.pickThen(
        (picked) => {
          const target = picked?.thing;
          if (!tincture.exists || !inPack(tincture, by)) return;
          if (!target || !slayable(target)) return void by.tellCliloc(1155615); // You cannot apply Tincture of Silver to this item.
          if (target.data['tincture'] !== undefined) return void by.tellCliloc(1155614); // This item is already treated with Tincture of Silver!
          const slot =
            target.data['slayer'] === undefined
              ? 'slayer'
              : target.data['slayer2'] === undefined
                ? 'slayer2'
                : undefined;
          if (!slot) return void by.tellCliloc(1155680); // You cannot apply Tincture of Silver to items that are already slayers!
          target.set(slot, 'silver');
          target.set('tincture', { slot, until: Date.now() + TINCTURE_MS });
          store.set('tinctured', [...treated(), target.serial]);
          tincture.consume(1);
          by.tellCliloc(1155616); // You carefully apply Tincture of Silver to the item.  The effects will fade in one hour.
        },
        undefined,
        { ground: false },
      );
    }

    /** The tincture's hour runs out: the slaying it gave is gone. */
    function fadeTinctures(): void {
      const left: number[] = [];
      for (const serial of treated()) {
        const thing = shard.thing(serial);
        const tincture = thing?.data['tincture'] as { slot: string; until: number } | undefined;
        if (!thing?.exists || !tincture) continue;
        if (tincture.until > Date.now()) {
          left.push(serial);
          continue;
        }
        if (thing.data[tincture.slot] === 'silver') thing.set(tincture.slot, undefined);
        thing.set('tincture', undefined);
      }
      if (left.length > 0) store.set('tinctured', left);
      else store.delete('tinctured');
    }

    function useRing(ring: Thing, by: Being): void {
      if (!inPack(ring, by) || !by.isPlayer || ring.data['ringSkill'] !== undefined) return;
      chooseRingSkill(by, {
        skills: RING_SKILLS,
        bonus: RING_BONUS,
        kinds: [RING_WINDOW, RING_SURE_WINDOW],
        then: (skill) => {
          if (!ring.exists || ring.data['ringSkill'] !== undefined) return;
          const bonuses = {
            ...((ring.data['skillBonuses'] as Record<string, number> | undefined) ?? {}),
          };
          bonuses[skill] = (bonuses[skill] ?? 0) + RING_BONUS;
          ring.set('skillBonuses', bonuses);
          ring.set('ringSkill', skill);
          by.showAfresh();
        },
      });
    }

    // ---- the vases ----------------------------------------------------------------------------

    const placed = (): Placed | undefined => store.get<Placed>('placed');
    const vases = (): Thing[] =>
      (store.get<number[]>('vases') ?? []).flatMap((serial) => {
        const vase = shard.thing(serial);
        return vase?.exists && vase.spot && !vase.container && vase.data['stealable'] ? [vase] : [];
      });

    function spawnVase(): Thing | undefined {
      for (let tries = 0; tries < 50; tries++) {
        const x = VASE_AREA[0] + random(VASE_AREA[2]);
        const y = VASE_AREA[1] + random(VASE_AREA[3]);
        const z = engine.standableZ({ map: MALAS, x, y });
        if (z === undefined) continue;
        const spot = { map: MALAS, x, y, z };
        const vase = shard.create('ancient clay vase', spot);
        if (!vase) return undefined;
        vase.place(spot);
        vase.setFixed(true);
        vase.set('stealable', 'treasures-of-doom');
        vase.set('stealAtAnySkill', true);
        vase.set('doomEvent', true);
        return vase;
      }
      return undefined;
    }

    /** Keeps three vases lying: any missing is replaced when it is due, one to three minutes after it went. */
    function checkVases(now = false): void {
      if (!running() || !placed()) return;
      const lying = vases();
      const serials = lying.map((one) => one.serial);
      const due = store.get<number>('nextVase');
      if (lying.length >= VASES) {
        store.set('vases', serials);
        store.delete('nextVase');
        return;
      }
      if (!now && due === undefined) {
        store.set('vases', serials);
        store.set('nextVase', Date.now() + between(VASE_MINUTES[0], VASE_MINUTES[1]) * MINUTE);
        return;
      }
      if (!now && due !== undefined && due > Date.now()) return;
      const count = now ? VASES - lying.length : 1;
      for (let i = 0; i < count; i++) {
        const vase = spawnVase();
        if (vase) serials.push(vase.serial);
      }
      store.set('vases', serials);
      if (serials.length < VASES)
        store.set('nextVase', Date.now() + between(VASE_MINUTES[0], VASE_MINUTES[1]) * MINUTE);
      else store.delete('nextVase');
    }

    function stolen(thing: Thing, by: Being): boolean {
      if (thing.data['stealable'] !== 'treasures-of-doom' || !by.pack) return false;
      thing.setFixed(false);
      // One that will not go into the pack lies there still, to be stolen another time.
      if (!thing.putIn(by.pack)) {
        thing.setFixed(true);
        return false;
      }
      thing.set('stealable', undefined);
      thing.set('stealAtAnySkill', undefined);
      by.tellCliloc(1155626, by); // *It appears to be an ancient vase. The top is sealed with some kind of wax. A bladed item would perhaps be useful...*
      store.set(
        'vases',
        (store.get<number[]>('vases') ?? []).filter((serial) => serial !== thing.serial),
      );
      checkVases();
      return true;
    }

    function carve(by: Being, thing: Thing): boolean {
      if (thing.kind !== 'ancient clay vase' || !hs()) return false;
      if (!inPack(thing, by)) return false;
      by.sound(BLADE_SOUNDS[random(BLADE_SOUNDS.length)]!);
      by.tellCliloc(1155629, by); // *The vase shatters as you cut away the sealing wax!*
      thing.remove();
      if (0.5 > Math.random()) by.give('ancient parchment', 1) ?? by.drop('ancient parchment', 1);
      return true;
    }

    // ---- the plaque, the sign and the monastery ---------------------------------------------------

    function usePlaque(plaque: Thing, by: Being): void {
      if (!near(plaque, by, 2) || !by.isPlayer) return;
      by.tellCliloc(1155661); // What is the name of Mondain's father? (the plaque's question)
      by.promptThen((text) => {
        if (!text || by.dead || !plaque.exists) return;
        if (text.trim().toLowerCase() !== PLAQUE_WORD) return void by.tellCliloc(1155663); // Nothing happens.
        engine.sparkle({ map: by.map, x: by.x, y: by.y, z: by.z }, 0x3728, 0x1fe);
        engine.teleport(by, PLAQUE_TO);
        engine.sparkle(PLAQUE_TO, 0x3728, 0x1fe);
      });
    }

    const revealed = (sign: Thing, by: Being): boolean =>
      ((sign.data['revealedTo'] as number[] | undefined) ?? []).includes(by.serial);
    function useSign(sign: Thing, by: Being): void {
      if (!running() || !near(sign, by, 2)) return;
      signSheet(revealed(sign, by)).showThen(by, () => {});
    }

    /** Detect Hidden on the sign: what is hidden on it shows, to that searcher, for good. */
    function reveal(by: Being, at: Spot, range: number): number {
      if (!running() || by.map !== MALAS) return 0;
      let found = 0;
      for (const serial of placed()?.things ?? []) {
        const sign = shard.thing(serial);
        if (sign?.kind !== 'doom sign' || !sign.spot) continue;
        if (Math.max(Math.abs(sign.spot.x - at.x), Math.abs(sign.spot.y - at.y)) > range) continue;
        if (random(Math.max(1, Math.trunc(by.skill('Detecting Hidden')))) >= 100) continue;
        if (!revealed(sign, by)) {
          sign.set('revealedTo', [
            ...((sign.data['revealedTo'] as number[] | undefined) ?? []),
            by.serial,
          ]);
          by.tellCliloc(1155658, by); // *You reveal something hidden about the object...*
        }
        useSign(sign, by);
        found++;
      }
      return found;
    }

    function travelForbidden(how: string, spot: Spot): string | undefined {
      if (!hs() || !inMonastery(spot.map ?? 0, spot.x, spot.y)) return undefined;
      if (how === 'teleportFrom' || how === 'teleportTo') return undefined;
      if (how === 'recallTo' || how === 'gateTo') return 'You are not allowed to travel there.';
      return 'Thy spell doth not appear to work...';
    }

    // ---- who comes near: Carey's word, the plaque's and the sign's ---------------------------------

    let careySpoke = 0;
    const toldAt = new Map<string, number>();
    onLogout((who) => {
      for (const key of [...toldAt.keys()])
        if (key.startsWith(`${who.serial}:`)) toldAt.delete(key);
    });
    onArrive((who) => {
      if (!who.isPlayer || who.dead || who.map !== MALAS || !running()) return;
      const nearCamp = Math.max(Math.abs(who.x - CAREY.x), Math.abs(who.y - CAREY.y)) <= NEAR_CAREY;
      if (nearCamp && Date.now() >= careySpoke) {
        const carey = who.nearby(NEAR_CAREY).find((one) => isCarey(one));
        if (carey) {
          careySpoke = Date.now() + SPEAK_EVERY;
          who.tellCliloc(1155591, carey); // Bring me items of Doom and I will reward you with valuable items.
        }
      }
      for (const [what, spot, words] of [
        ['plaque', PLAQUE, 1155660], // *You examine the plaque...there appears to be a series of runic characters that are raised up...they look like buttons...*
        ['sign', SIGN, 1155659], // *The wooden sign seems in oddly good condition for how old the sarcophagus is. Most of the inscription is worn away...*
      ] as const) {
        if (Math.max(Math.abs(who.x - spot.x), Math.abs(who.y - spot.y)) > 3) continue;
        const key = `${who.serial}:${what}`;
        if ((toldAt.get(key) ?? 0) > Date.now()) continue;
        toldAt.set(key, Date.now() + MESSAGE_EVERY);
        who.tellCliloc(words, who);
      }
    });

    // ---- placing and taking away -------------------------------------------------------------------

    function place(): number {
      if (placed() || !hs() || !malasOpen()) return 0;
      const spawners: number[] = [];
      for (const [kind, spot, range] of [
        [KINDS.carey, CAREY, 2],
        [KINDS.elizabeth, ELIZABETH, 2],
        [KINDS.owain, OWAIN, 10],
      ] as const)
        spawners.push(
          engine.addSpawner({ kind, count: 1, ...spot, range, respawnSeconds: 300 }).id,
        );
      const things: number[] = [];
      for (const [kind, spot] of [
        ['doom plaque', PLAQUE],
        ['doom sign', SIGN],
        ['doom monastery moongate', MOONGATE],
      ] as const) {
        const made = shard.create(kind, spot);
        if (!made) continue;
        made.place(spot);
        made.setFixed(true);
        if (kind === 'doom monastery moongate') made.set('gate', { ...MOONGATE_TO });
        things.push(made.serial);
      }
      store.set('placed', { spawners, things } satisfies Placed);
      checkVases(true);
      const made = spawners.length + things.length + vases().length;
      shard.emit('placed', { made });
      return made;
    }

    function remove(): number {
      const was = placed();
      let taken = 0;
      for (const id of was?.spawners ?? []) if (engine.removeSpawner(id)) taken++;
      for (const serial of [...(was?.things ?? []), ...(store.get<number[]>('vases') ?? [])]) {
        const thing = shard.thing(serial);
        // A vase stolen away is the thief's.
        if (thing?.exists && !thing.container && !thing.holder) {
          thing.remove();
          taken++;
        }
      }
      store.delete('placed');
      store.delete('vases');
      store.delete('nextVase');
      if (was) shard.emit('removed', { taken });
      return taken;
    }

    /** What stands is what the setting says: placed while the event runs, taken away when it stops. */
    function sync(): void {
      if (running() && !placed()) place();
      else if (!running() && placed()) remove();
      else checkVases();
    }
    after(1, sync);
    every(60, () => {
      sync();
      fadeTinctures();
    });

    // ---- for staff ------------------------------------------------------------------------------

    // Only the creatures of that kind are looked at, not everyone in the world.
    const standing = (kind: string): boolean =>
      engine.creaturesOfKind((one) => one === kind).some((one) => !one.isPlayer && !one.dead);

    function status(): DoomStatus {
      const due = store.get<number>('nextVase');
      return {
        setting: mine.running,
        running: running(),
        season: {
          from: `${two(SEASON.from[0])}-${two(SEASON.from[1])}`,
          to: `${two(SEASON.to[0])}-${two(SEASON.to[1])}`,
        },
        placed: placed() !== undefined,
        carey: standing(KINDS.carey),
        elizabeth: standing(KINDS.elizabeth),
        owain: standing(KINDS.owain),
        vases: vases().map((vase) => ({
          serial: vase.serial,
          x: vase.spot!.x,
          y: vase.spot!.y,
          z: vase.spot!.z ?? 0,
        })),
        nextVase: due !== undefined ? new Date(due).toISOString() : null,
        players: shard
          .players()
          .filter((who) => (kept(who.saved).points ?? 0) > 0 || (kept(who.saved).count ?? 0) > 0)
          .map((who) => ({
            serial: who.serial,
            name: who.name,
            ...describe(who.saved),
            chance: Math.min(1, artifactChance(kept(who.saved).count ?? 0)),
          })),
      };
    }

    function staff(action: string, body: Record<string, unknown> = {}): string | { error: string } {
      if (!hs()) return { error: 'The Treasures of Doom are from High Seas on.' };
      if (action === 'place') {
        if (!running())
          return {
            error:
              'The Treasures of Doom are not running: set the "Treasures of Doom" setting to on, or in season while it is.',
          };
        if (placed()) return 'The Treasures of Doom are placed already.';
        return `Placed ${place()} things of the Treasures of Doom.`;
      }
      if (action === 'remove') return `Took away ${remove()} things of the Treasures of Doom.`;
      if (action === 'vases') {
        if (!running() || !placed()) return { error: 'The Treasures of Doom are not placed.' };
        checkVases(true);
        return `${vases().length} ancient clay vases lie in Doom.`;
      }
      const who = typeof body['serial'] === 'number' ? shard.being(body['serial']) : undefined;
      if (action === 'points' || action === 'artifact' || action === 'reward') {
        if (!who?.isPlayer) return { error: 'There is no player of that serial in the game.' };
        if (action === 'points') {
          const points = body['points'];
          if (typeof points !== 'number' || !Number.isInteger(points) || points < 0)
            return { error: 'The points are a whole number, nothing or more.' };
          keep(who, { points });
          return `${who.name} has ${points} points.`;
        }
        if (action === 'artifact') {
          const budget = typeof body['budget'] === 'number' ? body['budget'] : 300;
          const made = giveArtifact(who, budget);
          return made
            ? `Gave ${who.name} an Artifact of Doom.`
            : { error: 'It could not be made.' };
        }
        const key = typeof body['key'] === 'string' ? body['key'] : '';
        if (!REWARDS.some((one) => one.key === key))
          return { error: `The reward is one of ${REWARDS.map((one) => one.key).join(', ')}.` };
        const made = who.pack ? make(who.pack, key, who.name) : undefined;
        return made ? `Gave ${who.name} the reward.` : { error: 'Their pack has no room.' };
      }
      return { error: 'Say the action: place, remove, vases, points, artifact or reward.' };
    }

    command('treasuresofdoom', {
      access: 'gm',
      usage: 'treasuresofdoom [place | remove | vases | status]',
      help: "places the Treasures of Doom's camp, plaque, sign, moongate and vases (while the event's setting runs it); with remove takes them away; vases lays the missing vases now; status says how it stands",
      run(by, args) {
        const action = args[0] ?? 'place';
        if (action === 'status') {
          const s = status();
          return by.tell(
            `Treasures of Doom: the setting is ${s.setting}, and it ${s.running ? 'runs' : 'does not run'}; ${s.placed ? 'placed' : 'not placed'}; Carey ${s.carey ? 'stands' : 'does not stand'}, ${s.vases.length} vases lie; ${s.players.length} players have points or a count.`,
          );
        }
        const said = staff(action);
        by.tell(typeof said === 'string' ? said : said.error);
      },
    });

    provide('treasures-of-doom', {
      running,
      place,
      remove,
      status,
      staff,
      giveArtifact,
      isArtifact,
      turnIn,
      showRewards,
      claim,
      make,
      describe,
      story,
      menu,
      beingTooltip,
      travelForbidden,
      carve,
      stolen,
      reveal,
      usePlaque,
      useSign,
      useTincture,
      useRing,
      useDeed,
      readManuscript,
      // How it stands among the seasonal events (game/features/seasonal-events/index.ts).
      seasonalEvent: (): SeasonalEvent => ({
        key: 'treasures-of-doom',
        name: 'Treasures of Doom',
        since: 'hs',
        publish: 'Publish 87',
        mode: mine.running as EventMode,
        running: running(),
        season: DOOM_SEASON,
        setting: { script: 'system:treasures-of-doom', name: 'running' },
        about: "Doom's creatures give Artifacts of Doom, traded at the research camp outside it.",
      }),
    } satisfies TreasuresOfDoom & { seasonalEvent(): SeasonalEvent });
  },
  {
    about:
      'The Treasures of Doom, from High Seas on (Publish 87): Artifacts of Doom from Dungeon Doom traded at the research camp for rewards, the ancient clay vases and the prophetic manuscripts, Owain the Blind; an event staff turn on, or let run in season.',
    since: 'hs',
  },
);
