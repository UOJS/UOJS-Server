import {
  system,
  type Being,
  type Creature,
  type Spot,
  type Thing,
  type TooltipLine,
} from '@uojs/server/scripting';
import { earnedBy } from '../../items/_artifacts.ts';
import type { Damageable } from '../../combat/damageable.ts';
import {
  BEACON_BROKEN,
  BEACON_HITS,
  BEACON_RESISTS,
  BEACON_GRAPHIC,
  BEACON_LAMP,
  BEACON_REWARD,
  BEACON_RUBBLE,
  BLOCKER,
  BLOCKERS,
  CITIES,
  CREST_SETS,
  DOORS,
  FELUCCA,
  FELUCCA_STAIRS,
  GROUP_SIZE,
  INVADERS_PER_GROUP,
  INVASIONS,
  INVASION_BUDGET,
  LEDGE_ZONE,
  MINAX,
  RESTART_SECONDS,
  REWARDS,
  SHARD_SHIELDS,
  STABLE_SPOTS,
  TRAMMEL,
  WAVE_GROUPS,
  counterGain,
  crestKind,
  inCastle,
  inDungeon,
  minaxChance,
  type Reward,
} from './_data.ts';
import {
  confirmThen,
  facingDialog,
  pickFacingThen,
  pickPictureThen,
  pictureSheet,
  previews,
  windowKind,
  type FacingOptions,
  type PictureOptions,
} from '../../_ui/index.ts';
import {
  claimQuestion,
  showRewardsList,
  showTurnIn,
  tradePreviews,
  type RewardRow,
} from '../_turn-in.ts';

// ---- the windows --------------------------------------------------------------------------------

const TURN_IN_WINDOW = windowKind(0x7f71, import.meta.url, "an Agent of the Crown's turn-in");
const REWARDS_WINDOW = windowKind(0x7f72, import.meta.url, "an Agent of the Crown's rewards");
const CLAIM_WINDOW = windowKind(0x7f73, import.meta.url, "an Agent of the Crown's reward claimed");
const SHIELD_WINDOW = windowKind(0x7f74, import.meta.url, 'the decorative shard shields');
const WALL_WINDOW = windowKind(0x7f75, import.meta.url, "a shard shield's wall");

/** A reward's words: a piece bearing the crest of Blackthorn of a set, a shard shield's deed, a painting. */
const rewardName = (reward: Reward): string => {
  const set = CREST_SETS.find((one) =>
    one.pieces.some((piece) => crestKind(one, piece) === reward.kind),
  );
  const piece = set?.pieces.find((one) => crestKind(set, one) === reward.kind);
  if (set && piece) return `${piece.name} bearing the crest of Blackthorn (${set.key})`;
  return reward.kind === 'decorative shard shield deed'
    ? 'a deed for a decorative shard shield'
    : 'a painting of Blackthorn';
};
/** The rewards as the Agents' list shows them. */
const REWARD_ROWS: readonly RewardRow<string>[] = REWARDS.map((one) => ({
  key: one.kind,
  graphic: one.graphic,
  hue: one.hue,
  name: rewardName(one),
  cost: one.cost,
}));
const TURN_IN = {
  title: { cliloc: 1154571 }, // Turn In Minax Artifacts
  intro: { cliloc: 1154520 }, // Click a minor artifact to turn in for reward points.
  verb: 'Turn in',
};
const REWARDS_TITLE = { cliloc: 1154516 }; // Blackthorn Artifacts
const claimOf = (reward: { cost: number; graphic: number; hue?: number; name: string }) =>
  claimQuestion({
    kind: CLAIM_WINDOW,
    text: `${reward.name}, for ${reward.cost} points.`,
    reward,
  });

/** The shard shields to choose from: each look, facing east. */
const shieldOptions = (): PictureOptions<number> => ({
  title: 'Choose from the following:',
  items: Array.from({ length: SHARD_SHIELDS.count }, (_, i) => SHARD_SHIELDS.first + i),
  picture: (graphic) => ({ item: graphic }),
  label: (_graphic, i) => `Shield ${i + 1}`,
  columns: 5,
  kind: SHIELD_WINDOW,
});
/** Which wall a shield hangs on, where both are beside it: false for the west wall, true for the north. */
const wallOptions: FacingOptions<boolean> = {
  title: 'Which way?',
  text: 'Hang it on which wall?',
  facings: [
    { value: false, label: 'The west wall' },
    { value: true, label: 'The north wall' },
  ],
  kind: WALL_WINDOW,
};

tradePreviews('blackthorn agent of the crown', {
  turnIn: { ...TURN_IN, graphics: [0x13b9, 0x1f09, 0x1b76], kind: TURN_IN_WINDOW },
  rewards: { title: REWARDS_TITLE, rewards: REWARD_ROWS, kind: REWARDS_WINDOW },
  claim: (reward) =>
    claimOf({ ...reward, name: typeof reward.name === 'string' ? reward.name : '' }),
  description:
    "Blackthorn's dungeon's Agents of the Crown: Minax's artifacts turned in for points, the artifacts bearing the crest of Blackthorn for them, and one claimed.",
  file: import.meta.url,
});
previews(
  'decorative shard shield',
  {
    'the shields': { draw: () => pictureSheet(shieldOptions(), 0), leads: () => 'which wall' },
    'the shields, the last page': () => pictureSheet(shieldOptions(), 9),
    'which wall': () => facingDialog(wallOptions),
  },
  {
    description:
      'The decorative shard shield deed: the shield to hang, and which wall, where it is beside two.',
    file: import.meta.url,
  },
);
import { creatureBudget } from '../../items/_loot-revamp.ts';
import type { Addons } from '../../housing/addons.ts';
import type { Houses } from '../../housing/houses.ts';
import type { Mounts } from '../../creatures/mounts.ts';
import type { Pets } from '../../creatures/pets.ts';
import { stallsFor } from '../../creatures/stables.ts';

/**
 * Castle Blackthorn's dungeon, from High Seas on: "The dungeon of Castle
 * Blackthorn is open for exploration!" (Publish 85, 21 November 2013),
 * reached from the castle on Felucca and on Trammel, with Publish 84's
 * invasions of the loyalty cities "magically sealed inside the dungeon".
 *
 * - **The dungeon** (6151, 2301, 413 by 539, on Felucca and Trammel): its
 *   creatures are the world's spawns'; no Recall, Gate Travel or Mark in or
 *   out of it, as in any dungeon of the revamps (teleporting within it
 *   still works). Felucca's stairs between the castle and the dungeon are
 *   this system's (Trammel's are the world's teleporters'); its doors and
 *   the blockers on the Britain zone's ledge are placed by staff.
 * - **Castle Blackthorn on Trammel**, where the Agent of the Crown waits, is
 *   an event area: no spells nor the abilities of Chivalry, Bushido and
 *   Ninjitsu (502629, 1062075, 1062938); one who rides in is put on foot
 *   and kept from riding thirty seconds ("Mounts and flying are not
 *   permitted in this area.", 1153052); a pet that comes in is sent to its
 *   master's stables (1153050), or, where it cannot be (a person, a ghost,
 *   one charmed by Dryad Allure, a pack animal with something in its pack,
 *   or stables full), out of the castle (1153053). No Recall, Gate Travel
 *   or Mark there either. The castle on Felucca is a part of Britain and
 *   has no such rules.
 * - **Minax's artifacts**: "Minax artifacts can be found by destroying
 *   Minax's beacons", her minions and the dungeon's creatures. Each kill of
 *   a creature in the dungeon (not a pet nor a summoned one) adds, for each
 *   living player with a right to its loot, half its fame (more by their
 *   luck: times one and a hundredth of its square root) to their count; the
 *   chance is then 0.000863 × 10^(count / 235,000): under a tenth of a per
 *   cent at first, certain at about 720,000. An artifact found ("For your
 *   valor in combating the fallen beast, a special artifact has been
 *   bestowed on you.", 1062317) begins the count again: a random weapon,
 *   armour, shield or jewel of the random item generator, by the creature's
 *   budget (100 at least) and its finder's luck, "bearing the crest of
 *   Minax" (1154507), coloured 1157, never given another name; in the pack,
 *   or the bank (1079730), or at their feet (1072523).
 * - **The Agents of the Crown** (features/blackthorn/people-agent-of-the-crown.ts):
 *   "Minor artifacts can be turned in to Agents of the Crown... in exchange
 *   for Artifacts Bearing the Crest of Blackthorn". Their menu's Turn In
 *   Minax Artifacts (1154571) shows what in the pack bears Minax's crest, a
 *   point each, the count turned in told (1154518; with nothing to turn in
 *   they say 1154519); Claim Blackthorn Artifacts (1154572), or a
 *   double-click, the rewards: the deed for a decorative shard shield and
 *   two paintings (10 points each), and the artifacts bearing the crest of
 *   Blackthorn (features/blackthorn/items.ts) at 25 to 100, confirmed, paid only once
 *   the reward is in the pack (1073621; else 1074361, nothing taken; too few
 *   points 1073122). The robes bearing the crest are among them.
 * - **The invasions**, one on each facet at a time: of one of ten kinds
 *   (dragons, undead, elementals, daemons, orcs, wildlings, frost,
 *   arachnids, fey, nature: their creatures) on one of the nine loyalty
 *   cities (Britain, Jhelom, Minoc, Moonglow, New Magincia, Skara Brae,
 *   Trinsic, Vesper, Yew), never the same kind nor city twice running.
 *   Minax's beacon stands in the city; a wave is two groups, each in a
 *   different zone of the city, of eight to ten of the kind's creatures,
 *   three invaders and a captain (features/blackthorn/people.ts),
 *   who keep within five to ten tiles of the beacon. "Minions must be
 *   killed off before the Captain becomes vulnerable to attack": a captain
 *   is blessed until his group has fallen; and "The beacon will only become
 *   vulnerable to attack after a requisite number of Captains have been
 *   killed": once every captain of the wave is dead (1154550 to those within
 *   twenty). Half broken it surges and calls another wave (1154551), and is
 *   invulnerable until those captains fall. A captain slain gives two
 *   artifacts bearing the crest of Minax (a budget of 700 to 800) to the one
 *   or two who did him most harm within twenty tiles (1154530), each by its
 *   own finder's luck; the beacon destroyed, each who did it a sixteenth of
 *   its health within twelve tiles finds one fifteen times in a hundred
 *   (1154554). Two minutes later the next invasion begins. A server that
 *   starts afresh begins a new invasion on each facet ten seconds after, on
 *   Felucca as on Trammel.
 *
 * Told: blackthorn-dungeon.invasion, .wave, .vulnerable, .ended, .minax,
 * .turned-in, .reward, .pet. Kept: each player's points, turn-ins and count
 * (saved on the character); each facet's last city and kind; the fixtures
 * placed. Offered as "blackthorn-dungeon".
 *
 * Not followed of the game's later scripts: the reveal of the hidden and
 * the poison cloud on one who stands still in the dungeon's south, which
 * no publish of the era describes; the aura of energy given later
 * invaders.
 */

interface Invasion {
  map: number;
  city: number;
  type: number;
  wave: number;
  zones: number[];
  beacon?: number;
  /** The lighthouse and its lamp, and the rubble once it falls. */
  things: number[];
  groups: { captain: number; members: number[] }[];
  half: boolean;
  endedAt?: number;
}

export interface BlackthornDungeon {
  travelForbidden(how: string, spot: Spot): string | undefined;
  /** A Minax artifact for someone: its budget, given as a find from the dungeon. */
  giveMinax(to: Being, budget: number, how: 'kill' | 'captain' | 'beacon'): Thing | undefined;
  /** Whether a thing bears Minax's crest. */
  isMinax(thing: Thing): boolean;
  showRewards(agent: Being, by: Being): void;
  turnIn(agent: Being, by: Being): void;
  claim(by: Being, kind: string): number | undefined;
  /** Gives someone so many of the Agents of the Crown's points (a Dungeon Point Award Token's): their total now. */
  addPoints(who: Being, amount: number): number;
  useShieldDeed(deed: Thing, by: Being): void;
  chopped(by: Being, piece: Thing): void;
  menu(viewer: Being, target: Being): { cliloc: number; range: number; run: () => void }[];
  beingTooltip(who: Being): readonly TooltipLine[];
  begin(map: number, city?: number, type?: number): Invasion | undefined;
  end(map: number): boolean;
  invasionOf(map: number): Invasion | undefined;
  generate(): number;
  remove(): number;
  status(): Record<string, unknown>;
  staff(action: string, body?: Record<string, unknown>): string | { error: string };
  describe(saved: Readonly<Record<string, unknown>>): unknown;
  /** A blow at an invasion's beacon, and its fall (asked by "damageable"). */
  struck(
    thing: Thing,
    by: Being | undefined,
    amount: number,
    kinds?: Partial<Record<keyof typeof BEACON_RESISTS, number>>,
  ): number;
  destroyed(thing: Thing, by: Being | undefined): void;
}

interface Kept {
  points?: number;
  turnedIn?: number;
  count?: number;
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

const KEPT = 'blackthorn';
const AGENT = 'agentofthecrown';
const AWAY = 20;
/** The dungeon's hitching post, by its stairs. */
const HITCHING_POST = { x: 6428, y: 2677, z: 0 } as const;

export default system(
  'blackthorn-dungeon',
  ({
    engine,
    shard,
    store,
    provide,
    use,
    settings,
    forbid,
    onArrive,
    onDeath,
    onHurt,
    after,
    every,
  }) => {
    const hs = (): boolean => engine.era.atLeast('hs');
    const random = (n: number): number => Math.floor(Math.random() * n);
    const between = (low: number, high: number): number => low + random(high - low + 1);
    const mine = settings({
      invasions: {
        label: 'Invasions',
        help: "Minax's invasions of the loyalty cities sealed in the dungeon, one on each of Felucca and Trammel.",
        type: 'boolean',
        default: true,
      },
    });
    const open = (map: number): boolean => engine.maps().some((one) => one.id === map && one.open);
    const kept = (saved: Readonly<Record<string, unknown>>): Kept =>
      (saved[KEPT] as Kept | undefined) ?? {};
    const keep = (who: Being, change: Kept): void =>
      who.save(KEPT, { ...kept(who.saved), ...change });

    // ---- where magic does not carry anyone --------------------------------------------------

    function travelForbidden(how: string, spot: Spot): string | undefined {
      if (!hs()) return undefined;
      const map = spot.map ?? 0;
      if (!inDungeon(map, spot.x, spot.y) && !inCastle(map, spot.x, spot.y)) return undefined;
      if (how === 'teleportFrom' || how === 'teleportTo') return undefined;
      if (how === 'recallTo' || how === 'gateTo') return 'You are not allowed to travel there.';
      return 'Thy spell doth not appear to work...';
    }

    // ---- the castle on Trammel: an event area -------------------------------------------------

    const SCHOOLS = new Map<string, number>();
    const schoolOf = (spell: string): number | undefined => {
      if (SCHOOLS.size === 0) for (const one of engine.spells()) SCHOOLS.set(one.name, one.id);
      return SCHOOLS.get(spell);
    };
    forbid('cast', (caster, spell) => {
      if (!hs() || caster.isStaff || !inCastle(caster.map, caster.x, caster.y)) return undefined;
      const id = schoolOf(spell) ?? 0;
      if (id >= 201 && id <= 210) return 'You cannot use a Paladin ability here.'; // 1062075
      if ((id >= 401 && id <= 406) || (id >= 501 && id <= 508))
        return 'That ability does not seem to work here.'; // 1062938
      return 'You cannot cast spells here.'; // 502629
    });

    const pets = (): Pets | undefined => use<Pets>('pets');

    function sendOut(pet: Being, master: Being | undefined): void {
      const [x, y, z] = STABLE_SPOTS[random(STABLE_SPOTS.length)]!;
      engine.teleport(pet, { map: TRAMMEL, x, y, z });
      master?.tellCliloc(1153053, undefined, { args: pet.name }); // Pets are not permitted in this area. Your pet named ~1_NAME~ could not be sent to the stables, so has been teleported outside the event area.
      engine.announce('blackthorn-dungeon.pet', { pet: pet.name, stabled: false });
    }
    function stable(pet: Creature): void {
      const keeper = pets();
      const serial = pet.masterSerial;
      if (!keeper || serial === undefined) return;
      const master = shard.being(serial);
      const full = master ? keeper.stalled(master).length >= stallsFor(master) : false;
      if (
        pet.bodyType === 'human' ||
        pet.dead ||
        pet.data['allured'] === true ||
        full ||
        (pet.natural?.packAnimal === true && (pet.pack?.contents().length ?? 0) > 0)
      )
        return sendOut(pet, master);
      if (pet.fighting) pet.stopFighting();
      keeper.board(pet, { serial });
      master?.tellCliloc(1153050, undefined, { args: pet.name }); // Pets are not permitted in this location. Your pet named ~1_NAME~ has been sent to the stables.
      engine.announce('blackthorn-dungeon.pet', { pet: pet.name, stabled: true });
    }
    onArrive((who) => {
      if (!hs()) return;
      // Felucca's stairs between the castle and the dungeon.
      if (who.isPlayer && who.map === FELUCCA) {
        const stair = FELUCCA_STAIRS.find(
          ({ from }) => from[0] === who.x && from[1] === who.y && Math.abs(from[2] - who.z) <= 12,
        );
        if (stair) {
          const from = { map: who.map, x: who.x, y: who.y, z: who.z };
          const [x, y, z] = stair.to;
          if (engine.teleport(who, { map: FELUCCA, x, y, z }))
            use<{ bringAlong(master: Being, from: Spot): void }>('pets')?.bringAlong(who, from);
          return;
        }
      }
      if (who.map !== TRAMMEL || who.isStaff || !inCastle(who.map, who.x, who.y)) return;
      if (who.isPlayer) {
        const mounts = use<Mounts>('mounts');
        if (!mounts?.isMounted(who)) return;
        const mount = mounts.dismount(who, { dazedSeconds: 30 });
        who.tellCliloc(1153052); // Mounts and flying are not permitted in this area.
        if (mount && mount.masterSerial !== undefined) stable(mount);
        return;
      }
      if (who.masterSerial !== undefined && !who.summoned) stable(who as Creature);
    });

    // ---- Minax's artifacts ------------------------------------------------------------------

    const lootRevamp = (): LootRevamp | undefined => use<LootRevamp>('loot-revamp');
    const luckOf = (who: Being): number => lootRevamp()?.luckOf(who) ?? 0;
    const isMinax = (thing: Thing): boolean => thing.data['crest'] === 'minax';

    /** Makes a Minax artifact for someone: in their pack, their bank, or at their feet. */
    function giveMinax(
      to: Being,
      budget: number,
      how: 'kill' | 'captain' | 'beacon',
    ): Thing | undefined {
      const magic = use<MagicItems>('magic-items');
      const revamp = lootRevamp();
      if (!magic || !revamp) return undefined;
      const kinds = { properties: 5, intensity: [50, 100] as const };
      let where: 'pack' | 'bank' | 'ground' = 'pack';
      let made = to.pack ? magic.make(to.pack, kinds, to) : undefined;
      if (made && to.pack && to.pack.contents().length > 125) {
        made.remove();
        made = undefined;
      }
      if (!made) {
        made = magic.make(to.bankBox, kinds, to);
        where = 'bank';
      }
      if (!made) return undefined;
      if (where === 'bank' && to.bankBox.contents().length > 150) {
        made.place({ map: to.map, x: to.x, y: to.y, z: to.z });
        where = 'ground';
      }
      revamp.clear(made);
      revamp.generate(made, { budget, luck: luckOf(to), prefix: 0, suffix: 0 });
      made.setHue(MINAX.hue);
      made.set('crest', 'minax');
      made.set('nameLine', { cliloc: MINAX.cliloc, args: `#${made.label}` });
      to.sound(0x5b4);
      if (where === 'bank') to.tellCliloc(1079730); // The item has been placed into your bank box.
      if (where === 'ground') to.tellCliloc(1072523); // You find an artifact, but your backpack and bank are too full to hold it.
      engine.announce('blackthorn-dungeon.minax', {
        ...engine.describe(to),
        how,
        serial: made.serial,
        graphic: made.graphic,
      });
      return made;
    }

    // ---- the agents -------------------------------------------------------------------------

    const isAgent = (who: Being): boolean => !who.isPlayer && who.kind === AGENT;
    const minaxIn = (by: Being): Thing[] =>
      (by.pack?.contents() ?? []).filter(
        (thing) => isMinax(thing) && thing.container?.serial === by.pack?.serial,
      );

    function turnIn(agent: Being, by: Being): void {
      if (!hs() || by.dead) return;
      const found = minaxIn(by);
      if (found.length === 0) return void by.tellCliloc(1154519, agent); // Bring me items bearing the crest of Minax and I will reward you with valuable items.
      showTurnIn(by, {
        kind: TURN_IN_WINDOW,
        ...TURN_IN,
        things: () => (hs() && !by.dead ? minaxIn(by) : undefined),
        hand: (thing) => {
          if (!thing.exists || thing.container?.serial !== by.pack?.serial) return false;
          if (by.distanceTo(agent) > 7) {
            by.tellCliloc(500446); // That is too far away.
            return false;
          }
          const now = kept(by.saved);
          const turnedIn = (now.turnedIn ?? 0) + 1;
          keep(by, { points: (now.points ?? 0) + 1, turnedIn });
          thing.remove();
          by.tellCliloc(1154518, undefined, { args: String(turnedIn) }); // You have turned in ~1_COUNT~ artifacts bearing the crest of Minax.
          engine.announce('blackthorn-dungeon.turned-in', {
            ...engine.describe(by),
            points: (now.points ?? 0) + 1,
          });
          return minaxIn(by).length > 0;
        },
      });
    }

    function showRewards(agent: Being, by: Being): void {
      if (!hs() || !by.isPlayer || by.dead || by.distanceTo(agent) > 5) return;
      showRewardsList<string>(by, {
        kind: REWARDS_WINDOW,
        view: () => ({
          title: REWARDS_TITLE,
          points: kept(by.saved).points ?? 0,
          rewards: REWARD_ROWS,
        }),
        chosen: (kind) => {
          const reward = REWARDS.find((one) => one.kind === kind);
          if (!reward) return;
          confirmThen(by, claimOf({ ...reward, name: rewardName(reward) }), (yes) => {
            if (yes) claim(by, reward.kind);
          });
        },
      });
    }

    /** Claims a reward for its points: what was made, or nothing (and they are told why). */
    function claim(by: Being, kind: string): number | undefined {
      const reward = REWARDS.find((one) => one.kind === kind);
      if (!reward || !hs()) return undefined;
      const now = kept(by.saved);
      if ((now.points ?? 0) < reward.cost) return void by.tellCliloc(1073122); // You don't have enough points for that!
      const pack = by.pack;
      if (!pack || !pack.fits(reward.graphic, 1) || pack.contents().length >= 125)
        return void by.tellCliloc(1074361); // The reward could not be given.  Make sure you have room in your pack.
      const made = pack.add(reward.kind, 1);
      if (!made) return void by.tellCliloc(1074361);
      keep(by, { points: (now.points ?? 0) - reward.cost });
      by.tellCliloc(1073621); // Your reward has been placed in your backpack.
      by.sound(0x5a7);
      engine.announce('blackthorn-dungeon.reward', {
        ...engine.describe(by),
        reward: reward.kind,
        cost: reward.cost,
      });
      return made.serial;
    }

    function menu(
      viewer: Being,
      target: Being,
    ): { cliloc: number; range: number; run: () => void }[] {
      if (!hs() || !isAgent(target) || !viewer.isPlayer) return [];
      return [
        { cliloc: 1154571, range: 5, run: () => turnIn(target, viewer) }, // Turn In Minax Artifacts
        { cliloc: 1154572, range: 5, run: () => showRewards(target, viewer) }, // Claim Blackthorn Artifacts
      ];
    }

    function beingTooltip(who: Being): readonly TooltipLine[] {
      if (!hs() || who.isPlayer) return [];
      if (who.kind === AGENT) return [{ cliloc: 1154517 }]; // Minax Artifact Turn in Officer
      const type = who.data['invasionType'];
      if ((who.kind === 'invader' || who.kind === 'invadercaptain') && typeof type === 'number')
        return [{ cliloc: INVASIONS[type]?.cliloc ?? 1154196 }];
      return [];
    }

    // ---- the decorative shard shield -----------------------------------------------------------

    const addons = (): Addons | undefined => use<Addons>('addons');

    function useShieldDeed(deed: Thing, by: Being): void {
      if (!hs()) return;
      if (!by.pack || !deed.isWithin(by.pack)) return void by.tellCliloc(1042038); // You must have the object in your backpack to use it.
      pickPictureThen(by, shieldOptions(), (east) => {
        if (
          east === undefined ||
          !(east >= SHARD_SHIELDS.first && east < SHARD_SHIELDS.first + SHARD_SHIELDS.count)
        )
          return;
        by.tellCliloc(1049780); // Where would you like to place this decoration?
        by.pickThen((picked) => placeShield(deed, by, east, picked?.spot));
      });
    }

    function placeShield(deed: Thing, by: Being, east: number, spot: Spot | undefined): void {
      if (!spot || !deed.exists) return;
      if (!by.pack || !deed.isWithin(by.pack)) return void by.tellCliloc(1042038);
      const fit = addons();
      if (!fit) return;
      const at = {
        map: by.map,
        x: spot.x,
        y: spot.y,
        z: spot.z ?? engine.standableZ({ map: by.map, x: spot.x, y: spot.y }) ?? by.z,
      };
      const house = engine.houseAt(at);
      if (!house) return void by.tellCliloc(502092); // You must be in your house to do this.
      const north = engine.wallAt({ ...at, y: at.y - 1 });
      const west = engine.wallAt({ ...at, x: at.x - 1 });
      if (!north && !west) return void by.tellCliloc(1049781); // This decoration must be placed next to a wall.
      const place = (facingSouth: boolean): void => {
        // On whatever floor of the house they stand: asked at its own height, and set there once made.
        const found = fit.fitProblem(
          by,
          at,
          facingSouth ? { dx: 0, dy: -1 } : { dx: -1, dy: 0 },
          0,
          true,
        );
        if ('problem' in found) return void by.tellCliloc(found.problem);
        const piece = shard.create(facingSouth ? east + SHARD_SHIELDS.south : east, at);
        if (!piece) return void by.tellCliloc(500269);
        piece.place(at);
        piece.set('artifact', true);
        fit.adopt([piece], 'decorative shard shield deed', found.house, by, {
          answers: 'blackthorn-dungeon',
        });
        deed.consume(1);
      };
      if (north && west)
        pickFacingThen(by, wallOptions, (facingSouth) => {
          if (facingSouth !== undefined) place(facingSouth);
        });
      else place(north);
    }

    function chopped(by: Being, piece: Thing): void {
      const fit = addons();
      const placed = fit?.takeOff(piece);
      if (!placed) return;
      const owner = use<Houses>('houses')?.owns(by, placed.house) ?? false;
      if (!owner && placed.by !== by.serial) {
        // Not theirs to take down: put it back as it was.
        const spot = piece.spot;
        const again = spot
          ? shard.create(piece.graphic, { map: piece.map ?? by.map, ...spot })
          : undefined;
        if (again)
          fit?.adopt([again], placed.deed, placed.house, placed.by, {
            answers: 'blackthorn-dungeon',
          });
        return void by.tellCliloc(1049784); // You can only re-deed this decoration if you are the house owner or originally placed the decoration.
      }
      by.give(placed.deed, 1);
    }

    // ---- the invasions -----------------------------------------------------------------------

    const invasions = new Map<number, Invasion>();
    const harmTo = new Map<number, Map<number, number>>();
    const groupOf = (
      serial: number,
    ): { inv: Invasion; group: Invasion['groups'][number] } | undefined => {
      for (const inv of invasions.values())
        for (const group of inv.groups)
          if (group.captain === serial || group.members.includes(serial)) return { inv, group };
      return undefined;
    };
    const living = (serial: number): Being | undefined => {
      const one = shard.being(serial);
      return one && !one.dead && !one.gone ? one : undefined;
    };
    const beaconSpot = (inv: Invasion): Required<Spot> => {
      const [x, y, z] = CITIES[inv.city]!.beacon;
      return { map: inv.map, x, y, z };
    };
    const vulnerable = (inv: Invasion): boolean =>
      inv.groups.every((group) => living(group.captain) === undefined);
    const blessed = (who: Being): boolean => who.data['blessed'] === true;

    forbid('harm', (_by, target) => {
      if (target.isPlayer) return undefined;
      if (target.kind === 'invadercaptain' && blessed(target)) return true;
      return undefined;
    });

    function tellNear(inv: Invasion, cliloc: number): void {
      const at = beaconSpot(inv);
      for (const who of shard.players())
        if (who.map === inv.map && who.distanceTo(at) <= AWAY)
          who.tellCliloc(cliloc, who, { hue: 1154 });
    }

    function spawnIn(
      inv: Invasion,
      kind: string,
      rect: readonly [number, number, number, number],
    ): Creature | undefined {
      const beacon = beaconSpot(inv);
      const ledge = rect[0] === LEDGE_ZONE.x && rect[1] === LEDGE_ZONE.y;
      let spot: Required<Spot> | undefined;
      for (let i = 0; i < 25 && !spot; i++) {
        const x = rect[0] + random(rect[2]);
        const y = rect[1] + random(rect[3]);
        const z = ledge ? LEDGE_ZONE.z : engine.standableZ({ map: inv.map, x, y });
        if (z !== undefined) spot = { map: inv.map, x, y, z };
      }
      spot ??= {
        map: inv.map,
        x: beacon.x - 10 + random(20),
        y: beacon.y - 10 + random(20),
        z: beacon.z,
      };
      // An invasion is of the moment: its creatures are not saved, and are gone at a restart with it.
      const made = engine.makeCreature(kind, spot, 10, undefined, { passing: true });
      if (!made) return undefined;
      made.setHome(beacon, between(5, 10));
      made.data['invasionType'] = inv.type;
      made.data['untamable'] = true;
      return made;
    }

    function spawnWave(inv: Invasion): void {
      const kind = INVASIONS[inv.type]!;
      const city = CITIES[inv.city]!;
      const zones = [...inv.zones];
      for (let j = 0; j < WAVE_GROUPS && zones.length > 0; j++) {
        const rect = city.zones[zones.splice(random(zones.length), 1)[0]!]!;
        const members: number[] = [];
        for (let i = between(GROUP_SIZE[0], GROUP_SIZE[1]); i > 0; i--) {
          const one = spawnIn(inv, kind.creatures[random(kind.creatures.length)]!, rect);
          if (one) members.push(one.serial);
        }
        for (let i = 0; i < INVADERS_PER_GROUP; i++) {
          const one = spawnIn(inv, 'invader', rect);
          if (one) members.push(one.serial);
        }
        const captain = spawnIn(inv, 'invadercaptain', rect);
        if (!captain) continue;
        // Blessed while any of his group stands: with none to fall, he may be fought at once.
        captain.data['blessed'] = members.length > 0;
        inv.groups.push({ captain: captain.serial, members });
      }
      engine.announce('blackthorn-dungeon.wave', {
        map: inv.map,
        city: city.name,
        invasion: kind.key,
        wave: inv.wave,
      });
    }

    function clear(inv: Invasion): void {
      for (const group of inv.groups)
        for (const serial of [group.captain, ...group.members]) {
          const one = shard.being(serial);
          if (one && !one.isPlayer && !one.gone) engine.remove(one as Creature);
        }
      inv.groups = [];
      for (const serial of inv.things) shard.thing(serial)?.remove();
      inv.things = [];
      store.delete(`things:${inv.map}`);
    }

    function begin(map: number, asked?: number, askedType?: number): Invasion | undefined {
      if (!hs() || !open(map)) return undefined;
      const old = invasions.get(map);
      if (old) clear(old);
      const last = store.get<{ city: number; type: number }>(`last:${map}`);
      // Never the last city or invasion again: one of the others, drawn straight from them.
      const besides = (n: number, was: number | undefined): number =>
        was === undefined || was < 0 || was >= n || n < 2
          ? random(n)
          : (was + 1 + random(n - 1)) % n;
      const city = asked ?? besides(CITIES.length, last?.city);
      const type = askedType ?? besides(INVASIONS.length, last?.type);
      // The city's zones, shuffled.
      const zones = CITIES[city]!.zones.map((_, i) => i);
      for (let i = zones.length - 1; i > 0; i--) {
        const k = random(i + 1);
        [zones[i], zones[k]] = [zones[k]!, zones[i]!];
      }
      const inv: Invasion = {
        map,
        city,
        type,
        wave: 1,
        zones,
        things: [],
        groups: [],
        half: false,
      };
      invasions.set(map, inv);
      store.set(`last:${map}`, { city, type });
      const at = beaconSpot(inv);
      // An invasion is not kept over a restart, and nor is what it stands in the city.
      const light = shard.create(BEACON_GRAPHIC, at, 1, { passing: true });
      const lamp = shard.create(BEACON_LAMP, { ...at, x: at.x - 1 }, 1, { passing: true });
      for (const thing of [light, lamp]) {
        if (!thing) continue;
        thing.setFixed(true);
        inv.things.push(thing.serial);
      }
      store.set(`things:${map}`, inv.things);
      // The lighthouse itself is the beacon, struck as a creature is (game/combat/damageable.ts).
      if (light) {
        use<Damageable>('damageable')?.make(light, {
          hits: BEACON_HITS,
          owner: 'blackthorn-dungeon',
        });
        inv.beacon = light.serial;
        harmTo.delete(light.serial);
      }
      engine.announce('blackthorn-dungeon.invasion', {
        map,
        city: CITIES[city]!.name,
        invasion: INVASIONS[type]!.key,
      });
      spawnWave(inv);
      return inv;
    }

    function end(map: number): boolean {
      const inv = invasions.get(map);
      if (!inv) return false;
      clear(inv);
      invasions.delete(map);
      return true;
    }

    /** The beacon destroyed: the finds in its rubble, and two minutes until the next. */
    function destroyed(inv: Invasion, beacon: Thing): void {
      const at = beaconSpot(inv);
      const done = harmTo.get(beacon.serial) ?? new Map<number, number>();
      let found = 0;
      for (const [serial, harm] of done) {
        const who = shard.being(serial);
        if (!who?.isPlayer || who.dead || who.map !== inv.map) continue;
        if (who.distanceTo(at) > BEACON_REWARD.range || harm < BEACON_HITS * BEACON_REWARD.share)
          continue;
        if (Math.random() >= BEACON_REWARD.chance) continue;
        if (giveMinax(who, between(INVASION_BUDGET[0], INVASION_BUDGET[1]), 'beacon')) {
          who.tellCliloc(1154554); // You recover an artifact bearing the crest of Minax from the rubble.
          found++;
        }
      }
      harmTo.delete(beacon.serial);
      // Its lighthouse falls to rubble.
      for (const serial of inv.things) shard.thing(serial)?.remove();
      inv.things = [];
      for (const [graphic, dx, dy] of BEACON_RUBBLE) {
        const piece = shard.create(graphic, { ...at, x: at.x + dx, y: at.y + dy }, 1, {
          passing: true,
        });
        if (piece) {
          piece.setFixed(true);
          inv.things.push(piece.serial);
        }
      }
      store.set(`things:${inv.map}`, inv.things);
      engine.sparkle(at, 0x36cb, 0x307);
      inv.beacon = undefined;
      inv.endedAt = engine.now();
      engine.announce('blackthorn-dungeon.ended', {
        map: inv.map,
        city: CITIES[inv.city]!.name,
        invasion: INVASIONS[inv.type]!.key,
        found,
      });
      after(RESTART_SECONDS, () => {
        if (invasions.get(inv.map) !== inv || !mine.invasions) return;
        begin(inv.map);
      });
    }

    /** A captain slain: two Minax artifacts to the one or two who did him most harm nearby. */
    function captainSlain(captain: Being, killer: Being | undefined): void {
      // The blow that killed him is harm done too: what he had left when last hurt.
      harmBy(
        captain.serial,
        killer,
        use<{ killingBlow(victim: Being): number | undefined }>('combat')?.killingBlow(captain) ??
          captainHits.get(captain.serial) ??
          captain.hitsMax,
      );
      captainHits.delete(captain.serial);
      const done = harmTo.get(captain.serial) ?? new Map<number, number>();
      harmTo.delete(captain.serial);
      const ranked = [...done]
        .map(([serial, harm]) => ({ who: shard.being(serial), harm }))
        .filter(
          (one): one is { who: Being; harm: number } =>
            one.who?.isPlayer === true &&
            one.who.map === captain.map &&
            one.who.distanceTo(captain) <= AWAY,
        )
        .sort((a, b) => b.harm - a.harm);
      if (ranked.length === 0) return;
      for (let i = 0; i < 2; i++) {
        const to = (ranked[i] ?? ranked[0]!).who;
        to.tellCliloc(1154530); // You notice the crest of Minax on your fallen foe's equipment and decide it may be of some value...
        giveMinax(to, between(INVASION_BUDGET[0], INVASION_BUDGET[1]), 'captain');
      }
    }

    /** Each captain's hit points when last hurt: what the blow that kills him takes. */
    const captainHits = new Map<number, number>();
    onHurt((who, by, amount) => {
      if (who.isPlayer || amount <= 0) return;
      if (who.kind !== 'invadercaptain') return;
      harmBy(who.serial, by, amount);
      captainHits.set(who.serial, who.hits);
    });

    function harmBy(serial: number, by: Being | undefined, amount: number): void {
      const player = by?.isPlayer ? by : by?.master?.isPlayer ? by.master : undefined;
      if (!player) return;
      const done = harmTo.get(serial) ?? new Map<number, number>();
      done.set(player.serial, (done.get(player.serial) ?? 0) + amount);
      harmTo.set(serial, done);
    }

    /** A blow at the beacon: nothing while a captain stands; else what its resistances leave of each kind of harm the blow is made of (physical where that is not said). */
    function struck(
      thing: Thing,
      by: Being | undefined,
      amount: number,
      kinds?: Partial<Record<keyof typeof BEACON_RESISTS, number>>,
    ): number {
      const inv = [...invasions.values()].find((one) => one.beacon === thing.serial);
      if (!inv || !vulnerable(inv)) return 0;
      const shares = Object.entries(kinds ?? {}).filter(
        (entry): entry is [keyof typeof BEACON_RESISTS, number] =>
          entry[0] in BEACON_RESISTS && (entry[1] ?? 0) > 0,
      );
      const whole = shares.reduce((sum, [, share]) => sum + share, 0);
      const taken = Math.round(
        whole > 0
          ? shares.reduce(
              (sum, [kind, share]) =>
                sum + (amount * (share / whole) * (100 - BEACON_RESISTS[kind])) / 100,
              0,
            )
          : (amount * (100 - BEACON_RESISTS.physical)) / 100,
      );
      harmBy(thing.serial, by, taken);
      const left = (use<Damageable>('damageable')?.hitsOf(thing)?.hits ?? BEACON_HITS) - taken;
      if (!inv.half && left > 0 && left < BEACON_HITS / 2) surge(inv);
      return taken;
    }

    function beaconDestroyed(thing: Thing): void {
      const inv = [...invasions.values()].find((one) => one.beacon === thing.serial);
      if (inv) destroyed(inv, thing);
    }

    function surge(inv: Invasion): void {
      // Half broken: it surges, and calls another wave.
      inv.half = true;
      const light = shard.thing(inv.things[0] ?? 0);
      if (light) engine.setGraphic(light, BEACON_BROKEN);
      tellNear(inv, 1154551); // *Minax's Beacon surges with energy into an invulnerable state! Defeat her Captains to weaken the Beacon's defenses!*
      after(1, () => {
        if (invasions.get(inv.map) !== inv || inv.beacon === undefined) return;
        inv.wave++;
        spawnWave(inv);
      });
    }

    onDeath((victim, killer) => {
      if (!hs() || victim.isPlayer || victim.noKillAwards) return;
      // The dungeon's count toward a Minax artifact.
      if (
        inDungeon(victim.map, victim.x, victim.y) &&
        victim.masterSerial === undefined &&
        !victim.summoned
      ) {
        const rights = use<{ lootingRights(victim: Being): number[] }>('corpses')?.lootingRights(
          victim,
        );
        const fame = victim.natural?.fame ?? 0;
        for (const who of earnedBy(victim, killer, shard, rights, true)) {
          const count = (kept(who.saved).count ?? 0) + counterGain(fame, luckOf(who));
          if (minaxChance(count) > Math.random()) {
            const made = giveMinax(who, Math.max(100, creatureBudget(fame, victim.kind)), 'kill');
            if (made) {
              who.tellCliloc(1062317); // For your valor in combating the fallen beast, a special artifact has been bestowed on you.
              keep(who, { count: 0 });
              continue;
            }
          }
          keep(who, { count });
        }
      }
      // The invasions.
      const found = groupOf(victim.serial);
      if (!found) return;
      const { inv, group } = found;
      if (group.captain === victim.serial) {
        captainSlain(victim, killer);
        inv.groups = inv.groups.filter((one) => one !== group);
        if (inv.groups.every((one) => living(one.captain) === undefined)) {
          tellNear(inv, 1154550); // *A sound roars in the distance...Minax's Beacon is vulnerable to attack!!*
          engine.announce('blackthorn-dungeon.vulnerable', {
            map: inv.map,
            city: CITIES[inv.city]!.name,
            wave: inv.wave,
          });
        }
        return;
      }
      group.members = group.members.filter((serial) => serial !== victim.serial && living(serial));
      const captain = living(group.captain);
      if (group.members.length === 0 && captain) captain.data['blessed'] = false;
    });

    // The scripts read afresh (a restart keeps nothing of an invasion, its creatures and things not being saved;
    // a reading of the scripts forgets it but not them): what the last invasion left is taken away, and a new one begins.
    after(10, () => {
      for (const one of engine.creatures())
        if (one.data['invasionType'] !== undefined && !groupOf(one.serial)) engine.remove(one);
      for (const map of [FELUCCA, TRAMMEL]) {
        for (const serial of store.get<number[]>(`things:${map}`) ?? [])
          shard.thing(serial)?.remove();
        store.delete(`things:${map}`);
        if (mine.invasions && hs() && !invasions.has(map)) begin(map);
      }
    });
    // Invasions turned on later, or the world come to High Seas: begun; turned off: ended.
    every(60, () => {
      for (const map of [FELUCCA, TRAMMEL]) {
        const inv = invasions.get(map);
        if (!mine.invasions || !hs()) {
          if (inv) end(map);
          continue;
        }
        if (!inv) begin(map);
        else if (inv.endedAt !== undefined && engine.now() - inv.endedAt > RESTART_SECONDS * 2)
          begin(map);
        else
          // A group whose last member is gone without dying (taken away) leaves its captain open too.
          for (const group of inv.groups) {
            const captain = living(group.captain);
            if (captain && blessed(captain) && !group.members.some((serial) => living(serial)))
              captain.data['blessed'] = false;
          }
      }
    });

    // ---- the fixtures: doors and blockers ----------------------------------------------------

    function generate(): number {
      if (!hs()) return 0;
      const made: number[] = store.get<number[]>('fixtures') ?? [];
      if (made.some((serial) => shard.thing(serial)?.exists)) return 0;
      const placed: number[] = [];
      for (const map of [FELUCCA, TRAMMEL]) {
        if (!open(map)) continue;
        for (const [graphic, x, y, z] of DOORS) {
          const door = shard.create(graphic, { map, x, y, z });
          if (!door) continue;
          door.setFixed(true);
          placed.push(door.serial);
        }
        for (const [x, y, z] of BLOCKERS) {
          const blocker = shard.create(BLOCKER, { map, x, y, z });
          if (!blocker) continue;
          blocker.setFixed(true);
          blocker.setHidden(true);
          placed.push(blocker.serial);
        }
        // The hitching post by the stairs, a stable for pets (game/creatures/stables.ts).
        const post = shard.create('dungeon hitching post', { map, ...HITCHING_POST });
        if (post) {
          post.setFixed(true);
          placed.push(post.serial);
        }
      }
      store.set('fixtures', placed);
      return placed.length;
    }
    function remove(): number {
      let taken = 0;
      for (const serial of store.get<number[]>('fixtures') ?? []) {
        const thing = shard.thing(serial);
        if (thing?.exists) {
          thing.remove();
          taken++;
        }
      }
      store.delete('fixtures');
      return taken;
    }

    // ---- staff and the panel -------------------------------------------------------------------

    function describe(saved: Readonly<Record<string, unknown>>): unknown {
      const one = kept(saved);
      return {
        points: one.points ?? 0,
        turnedIn: one.turnedIn ?? 0,
        count: one.count ?? 0,
        chance: Math.min(1, minaxChance(one.count ?? 0)),
      };
    }

    function status(): Record<string, unknown> {
      const agents = engine.creatures().filter((one) => one.kind === AGENT && !one.dead);
      return {
        invasions: [FELUCCA, TRAMMEL].map((map) => {
          const inv = invasions.get(map);
          if (!inv) return { map, facet: map === FELUCCA ? 'Felucca' : 'Trammel', active: false };
          const lighthouse = inv.beacon !== undefined ? shard.thing(inv.beacon) : undefined;
          const beacon = lighthouse ? use<Damageable>('damageable')?.hitsOf(lighthouse) : undefined;
          return {
            map,
            facet: map === FELUCCA ? 'Felucca' : 'Trammel',
            active: true,
            city: CITIES[inv.city]!.name,
            invasion: INVASIONS[inv.type]!.key,
            wave: inv.wave,
            captains: inv.groups.filter((group) => living(group.captain)).length,
            minions: inv.groups.reduce(
              (sum, group) => sum + group.members.filter((serial) => living(serial)).length,
              0,
            ),
            beacon: beacon
              ? {
                  state: vulnerable(inv) ? 'vulnerable' : 'invulnerable',
                  hits: beacon.hits,
                  hitsMax: beacon.hitsMax,
                  ...beaconSpot(inv),
                }
              : { state: 'destroyed' },
            nextInSeconds:
              inv.endedAt !== undefined
                ? Math.max(0, Math.round(inv.endedAt + RESTART_SECONDS - engine.now()))
                : null,
          };
        }),
        agents: {
          felucca: agents.filter((one) => one.map === FELUCCA).length,
          trammel: agents.filter((one) => one.map === TRAMMEL).length,
        },
        fixtures: (store.get<number[]>('fixtures') ?? []).filter(
          (serial) => shard.thing(serial)?.exists,
        ).length,
        players: shard.players().flatMap((who) => {
          const one = kept(who.saved);
          return one.points || one.turnedIn ? [{ serial: who.serial, name: who.name, ...one }] : [];
        }),
        invasionsOn: mine.invasions,
        rewards: REWARDS.length,
      };
    }

    function staff(action: string, body: Record<string, unknown> = {}): string | { error: string } {
      if (!hs()) return { error: "Castle Blackthorn's dungeon is from High Seas on." };
      const maps =
        body['map'] === undefined
          ? [FELUCCA, TRAMMEL]
          : [Number(body['map'])].filter((m) => m === FELUCCA || m === TRAMMEL);
      if (action === 'start') {
        const city =
          typeof body['city'] === 'string'
            ? CITIES.findIndex((one) => one.key === String(body['city']).toLowerCase())
            : undefined;
        const type =
          typeof body['invasion'] === 'string'
            ? INVASIONS.findIndex((one) => one.key === String(body['invasion']).toLowerCase())
            : undefined;
        if (city === -1)
          return { error: `No such city: say one of ${CITIES.map((one) => one.key).join(', ')}.` };
        if (type === -1)
          return {
            error: `No such invasion: say one of ${INVASIONS.map((one) => one.key).join(', ')}.`,
          };
        const begun = maps.flatMap((map) => {
          const inv = begin(map, city, type);
          return inv
            ? [
                `${map === FELUCCA ? 'Felucca' : 'Trammel'}: ${INVASIONS[inv.type]!.key} on ${CITIES[inv.city]!.name}`,
              ]
            : [];
        });
        return begun.length > 0
          ? `Begun: ${begun.join('; ')}.`
          : { error: 'No facet is open for an invasion.' };
      }
      if (action === 'end') {
        const ended = maps.filter((map) => end(map)).length;
        return `Ended ${ended} invasion${ended === 1 ? '' : 's'}; the next begins within a minute while invasions are on.`;
      }
      if (action === 'place-fixtures')
        return `Placed ${generate()} of the dungeon's doors and blockers.`;
      if (action === 'remove-fixtures')
        return `Took away ${remove()} of the dungeon's doors and blockers.`;
      if (action === 'points') {
        const serial = Number(body['serial']);
        const points = Number(body['points']);
        if (!Number.isInteger(serial) || !Number.isFinite(points) || points < 0)
          return { error: 'Say the character (serial) and their points (0 or more).' };
        const who = shard.being(serial);
        const book = who?.isPlayer ? undefined : engine.character(serial);
        if (who?.isPlayer) keep(who, { points: Math.trunc(points) });
        else if (book) book.save(KEPT, { ...kept(book.saved), points: Math.trunc(points) });
        else return { error: 'No such character.' };
        return `${who?.name ?? book?.name}'s Blackthorn points are now ${Math.trunc(points)}.`;
      }
      return {
        error: 'Say the action: start, end, place-fixtures, remove-fixtures or points.',
      };
    }

    provide('blackthorn-dungeon', {
      travelForbidden,
      addPoints: (who: Being, amount: number): number => {
        const total = Math.max(0, (kept(who.saved).points ?? 0) + Math.trunc(amount));
        keep(who, { points: total });
        return total;
      },
      giveMinax,
      isMinax,
      showRewards,
      turnIn,
      claim,
      useShieldDeed,
      chopped,
      menu,
      beingTooltip,
      begin,
      end,
      invasionOf: (map: number) => invasions.get(map),
      generate,
      remove,
      status,
      staff,
      describe,
      struck,
      destroyed: beaconDestroyed,
    } satisfies BlackthornDungeon);
  },
  {
    since: 'hs',
    about:
      "Castle Blackthorn's dungeon, from High Seas on (Publish 85): its rules and Trammel's castle's, Minax's artifacts from its creatures, the Agents of the Crown's artifacts bearing the crest of Blackthorn, and Minax's invasions of the loyalty cities sealed within it.",
  },
);
