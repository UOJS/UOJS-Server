import {
  client,
  system,
  type Being,
  type CanvasPart,
  type Creature,
  type EraKey,
  type Spot,
  type Thing,
  type TooltipLine,
} from '@uojs/server/scripting';
import { sayCliloc } from '../../people/_people.ts';
import { Sheet, accessWindow, previews, sample, windowKind, type Choice } from '../../_ui/index.ts';
import { statueHue, type StatueType } from './items-reward-items.ts';
import { bankBalance, payFromBank } from '../../economy/_bank.ts';
import type { Addons } from '../../housing/addons.ts';
import type { Houses } from '../../housing/houses.ts';
import { GATES } from '../../world/public-moongates.ts';
import type { TownCriers } from '../../people/town-criers.ts';

/**
 * What the veterans' rewards do, those of them that are more than a look (their kinds are
 * game/features/veteran-rewards/items-reward-items.ts; the rewards program that gives them is index.ts):
 *
 * - **The red soulstone** (Mondain's Legacy, Publish 42: "Allows you to store and transfer skills
 *   between characters on the same account ... Soulstones are account specific"). Bound to the
 *   account of whoever first uses it (1070714 to any other). Used within two paces, empty, it asks
 *   which skill to keep (1061087), and with the skill's lock set to lower takes all its points
 *   (1070712); holding one, it offers them back (1070719), into a skill set to raise, its points
 *   coming from those set to lower where the total would pass the cap, never past the skill's own
 *   cap and only over less (the error windows 1070710/1070711, 1070717 with 1070716, 1070715 and
 *   1070802), or to be emptied (1070724, 1070726). Not within two minutes of a fight (1070727), for
 *   a criminal (1070728), where leaving the game would linger (1070729), dead (1070730), casting
 *   (1070733), poisoned (1070734), paralysed (1070735) or under a scroll of alacrity (1078115); from
 *   Endless Journey (Publish 100) not on an active mastery, nor out of one's own body. Its
 *   look lights while it holds a skill, and it says which and its owner (1070721, 1041602).
 * - **The commodity deed box** (Mondain's Legacy, Publish 55: "A box that lets owners use commodity
 *   deeds in their house. It must be secured to work"): a commodity deed in it, secured, is filled
 *   and redeemed as in the bank box (economy/commodity-deed.ts), and 1080525 while it is not.
 * - **The crystal portal** (Stygian Abyss) and **the corrupted crystal portal** (High Seas,
 *   Publish 69: "Dungeon Teleporter"): locked down in a house, and used by whom its access level
 *   lets (its menu's Set Access Level, the owner's at first). Double-clicked within three paces it
 *   shows its instructions (1113946 to 1113950; 1150075 to 1150078 and 1155586); a name spoken
 *   within two paces takes the speaker there with their pets: "britain mint" a bank, "minoc
 *   moongate" a moongate, "fel" before either for Felucca's; the corrupted, "dungeon shame" and the
 *   like. Only to places of the era and of the world's open maps (the moongates as the public
 *   moongates stand, the Valley of Eodon's from Time of Legends), and by the rules of travelling by
 *   magic: not for a criminal, in a fight, overloaded, casting or carrying a trade order, nor where
 *   magic may not carry one, nor for the young to Felucca.
 * - **The bracelet of binding** and **the greater bracelet of binding** (High Seas, Publish 73:
 *   "bind with 10 people at once"). A bracelet is bound to another in the same pack (1054001,
 *   1054003); worn, it carries its wearer to whoever wears its twin, two seconds after it is used,
 *   for a charge: by the rules of recall, and to a house's ban spot if its twin's wearer is in a
 *   house (1070905); on another facet only from Age of Shadows. Its menu: Activate, Search, Bind or
 *   Rebind and Inscribe (6170 to 6175). Charges come from powder of translocation, 999 at most.
 *   The greater one, worn, opens its list of ten: an empty place binds to a player wearing a
 *   bracelet, who is asked (1151773) and, wearing a greater one, binds back into a place of their
 *   choosing; a bound place takes its wearer there; Remove releases both (1151774).
 * - **The statue makers** (Mondain's Legacy, Publish 42: "The statue will mimic your appearance,
 *   including clothing, armor and weapons. The statue is re-deedable"): used from the pack by one in
 *   their own shape, aimed at a spot of a house they own or co-own (1076192), clear and not by its
 *   door, they leave a plinth and on it the user's likeness, of the maker's stone; a window chooses
 *   its pose (ready, casting, salute, all praise me, fighting, hands on hips), the way it faces and
 *   its shade, and Sculpt keeps it; Cancel turns it to its deed. Its owner or a co-owner may
 *   Demolish it (6275) for its deed, which, placed again, may Restore the statue it was. The house
 *   coming down leaves the deed. The statue says who sculpted it (1076202), Lord or Lady by fame;
 *   the plinth, double-clicked, its name, when and of what. Statues are raised again as the world
 *   starts.
 * - **The weapon engraving tool** (Mondain's Legacy, Publish 42: "Only highly skilled tinkerer's
 *   can replace the gem", ten uses): a weapon one carries, or within three paces, is engraved with
 *   forty letters at most (1072361), or its engraving taken off (1072362), a use each. Spent, one of
 *   75 Tinkering with a blue diamond may replace the tip (a chance of their skill; 1076165, or
 *   1076175 a cracked diamond), or a tinker do it for 100,000 gold and the diamond (6271, 1076169).
 * - **The statuette engraving tool** (Mondain's Legacy, Publish 53, June 2008: "Statuette
 *   engraving tools will be available, sold by NPC tinkers"): a monster statuette engraved as a
 *   weapon is, ten uses; worn out, the tool is gone (1044038), never mended.
 * - **The embroidery tool** (Endless Journey, Publish 104, a fourth year's: "Used to embroider
 *   clothing items. It is recharged through NPC tinkers"): clothing (not armour, nor what is
 *   worn on a finger, wrist, neck or ear) is embroidered with forty letters as a weapon is
 *   engraved, in the client's words for embroidering (1158838 to 1158846), ten uses. Spent, one
 *   of 75 Tailoring (its words say "tailoring", 1158837) may mend it with a blue diamond, or a
 *   tinker recharge it as they do the engraving tool.
 * - **The spellbook and runebook straps** (Publish 110, third years': "Blessed container to accept
 *   only spellbooks", "only runebooks & runic atlases", up to 25 books, kept on death, and the books
 *   used from inside them): a spellbook in a strap in the pack is cast from as one in the pack is.
 * - **The ethereal retouching tool** (Stygian Abyss): an ethereal mount in the pack made solid
 *   (1113816) or see-through again (1113817).
 * - **Coral the Owl** (Time of Legends): locked down, she cries the town criers' news to whoever
 *   asks for "news" within twelve tiles (502978 or 1005643), a line every three seconds.
 *
 * Offered as "veteran-reward-items". Told: veteran-reward-items.soulstone, .portal, .bound,
 * .statue, .engraved.
 */

export interface VeteranRewardItems {
  useSoulstone(stone: Thing, by: Being): void;
  soulstoneTooltip(stone: Thing): TooltipLine[];
  usePortal(portal: Thing, by: Being): void;
  /** Where a crystal portal's words take one, if anywhere. */
  destination(
    kind: 'crystal portal' | 'corrupted crystal portal',
    words: string,
  ): Required<Spot> | undefined;
  useBracelet(bracelet: Thing, by: Being): void;
  braceletName(bracelet: Thing): TooltipLine;
  braceletTooltip(bracelet: Thing): TooltipLine[];
  useStatueMaker(maker: Thing, by: Being): void;
  usePlinth(plinth: Thing, by: Being): void;
  useEngravingTool(tool: Thing, by: Being): void;
  useRetouchingTool(tool: Thing, by: Being): void;
  /** Asked by the add-ons system: a plinth chopped, and the house coming down. */
  chopped(by: Being, piece: Thing): void;
  falling(pieces: readonly Thing[], by: number): void;
  /** The deed the add-ons system left for a statue whose house came down: the statue is kept by it from then on. */
  deedLeft(deed: Thing, by: number): void;
  menu(viewer: Being, target: Being): { cliloc: number; range: number; run: () => void }[];
  thingMenu(
    viewer: Being,
    thing: Thing,
  ): { cliloc: number; range: number; enabled?: boolean; run: () => void }[];
  beingTooltip(who: Being): readonly TooltipLine[];
  /** The statues standing, for staff. */
  status(): VeteranRewardItemsStatus;
  /** Staff take a statue down: its deed is left where it stood. */
  takeDownStatue(id: number): string | { error: string };
}

export interface VeteranRewardItemsStatus {
  statues: {
    id: number;
    name: string;
    type: StatueType;
    house: number;
    map: number;
    x: number;
    y: number;
    z: number;
    pose: string;
    sculptedBy: string | null;
    sculptedOn: string | null;
    standing: boolean;
  }[];
}

type Level = 'owner' | 'co-owner' | 'friend' | 'guild' | 'anyone';

/** A kept statue: what it looks like, where it stands, who made it. */
interface Statue {
  type: StatueType;
  name: string;
  body: number;
  worn: { graphic: number; layer: number }[];
  pose: number;
  material: number;
  facing: number;
  map: number;
  x: number;
  y: number;
  z: number;
  house: number;
  plinth?: number;
  sculptedBy?: { serial: number; name: string };
  sculptedOn?: number;
  /** Turned to its deed: the deed's serial, while it is one; -1 while it waits for one (a fallen house's), or is a backup. */
  deed?: number;
  /** A deed's statue kept to restore while the new one it made is shaped: that new statue's id. */
  backupFor?: number;
  /** When its house fell, its deed still to be left. */
  fallingAt?: number;
  rewardYear?: number;
}

const POSES = [
  { name: 'ready', cliloc: 1076208, action: 4, frame: 0 },
  { name: 'casting', cliloc: 1076209, action: 16, frame: 2 },
  { name: 'salute', cliloc: 1076210, action: 33, frame: 1 },
  { name: 'all praise me', cliloc: 1076211, action: 17, frame: 4 },
  { name: 'fighting', cliloc: 1076212, action: 31, frame: 5 },
  { name: 'hands on hips', cliloc: 1076213, action: 6, frame: 1 },
] as const;
/** The ways a statue may face, by the client's direction, named. */
const FACINGS = [1075389, 1075388, 1075387, 1076204, 1075386, 1075391, 1075390, 1076205];
const MATERIAL_WORDS = (type: StatueType, material: number): number =>
  material === 0
    ? type === 'bronze'
      ? 1076187
      : type === 'jade'
        ? 1076186
        : 1076182
    : material === 1
      ? type === 'marble'
        ? 1076183
        : 1076182
      : material === 2
        ? 1076184
        : 1076185;
const TYPE_WORDS: Record<StatueType, number> = { marble: 1076181, jade: 1076180, bronze: 1076230 };

/** The banks a crystal portal takes one to, by the town's word: Trammel's, and Felucca's after "fel". */
const MINTS: Readonly<Record<string, readonly [map: number, x: number, y: number, z: number]>> = {
  britain: [1, 1434, 1699, 2],
  bucs: [1, 2724, 2192, 0],
  cove: [1, 2238, 1195, 0],
  delucia: [1, 5274, 3991, 37],
  haven: [1, 3500, 2571, 14],
  jhelom: [1, 1417, 3821, 0],
  magincia: [1, 3728, 2164, 20],
  minoc: [1, 2498, 561, 0],
  moonglow: [1, 4471, 1177, 0],
  nujelm: [1, 3770, 1308, 0],
  papua: [1, 5675, 3144, 12],
  serpent: [1, 2895, 3479, 15],
  skara: [1, 596, 2138, 0],
  trinsic: [1, 1823, 2821, 0],
  vesper: [1, 2899, 676, 0],
  wind: [1, 5345, 93, 15],
  yew: [1, 643, 858, 0],
  ocllo: [1, 3687, 2523, 0],
  luna: [3, 1015, 527, -65],
  zento: [4, 741, 1261, 30],
  ilshenar: [2, 1232, 557, -19],
};
/** Of them, those only Felucca's words take one to, and those of one map whatever is said. */
const ONE_MAP = new Set(['luna', 'zento', 'ilshenar']);
/** The moongates' words, as the public moongates name their towns (Vesper's is Minoc's, the nearest). */
const GATE_WORDS: Readonly<Record<string, string>> = {
  moonglow: 'Moonglow',
  britain: 'Britain',
  jhelom: 'Jhelom',
  yew: 'Yew',
  minoc: 'Minoc',
  vesper: 'Minoc',
  trinsic: 'Trinsic',
  skara: 'Skara Brae',
  magincia: 'Magincia',
  haven: 'Haven',
  bucs: "Buccaneer's Den",
  compassion: 'Compassion',
  honesty: 'Honesty',
  honor: 'Honor',
  humility: 'Humility',
  justice: 'Justice',
  sacrifice: 'Sacrifice',
  spirituality: 'Spirituality',
  valor: 'Valor',
  chaos: 'Chaos',
  luna: 'Luna',
  umbra: 'Umbra',
  isamu: 'Isamu-Jima',
  makoto: 'Makoto-Jima',
  homare: 'Homare-Jima',
  termur: 'Royal City',
  eodon: 'Valley of Eodon',
};
/** The corrupted portal's dungeons: their ways in, Trammel's (Felucca's after "fel"), and the era each came with. */
const DUNGEONS: Readonly<
  Record<string, { at: readonly [map: number, x: number, y: number, z: number]; since?: EraKey }>
> = {
  covetous: { at: [1, 2498, 921, 0] },
  deceit: { at: [1, 4111, 434, 5] },
  despise: { at: [1, 1301, 1080, 0] },
  destard: { at: [1, 1176, 2640, 2] },
  ice: { at: [1, 1999, 81, 4] },
  fire: { at: [1, 2923, 3409, 8] },
  hythloth: { at: [1, 4721, 3824, 0] },
  orc: { at: [1, 1017, 1429, 0] },
  shame: { at: [1, 511, 1565, 0] },
  wrong: { at: [1, 2043, 238, 10] },
  wind: { at: [1, 1361, 895, 0] },
  doom: { at: [3, 2368, 1267, -85], since: 'aos' },
  citadel: { at: [4, 1345, 769, 19], since: 'se' },
  fandancer: { at: [4, 970, 222, 23], since: 'se' },
  mines: { at: [4, 257, 786, 63], since: 'se' },
  bedlam: { at: [3, 2068, 1372, -75], since: 'ml' },
  labyrinth: { at: [3, 1732, 975, -75], since: 'ml' },
  prism: { at: [1, 3786, 1095, 18], since: 'ml' },
  sanctuary: { at: [1, 761, 1644, 0], since: 'ml' },
  palace: { at: [1, 5624, 3040, 13], since: 'ml' },
  grove: { at: [1, 580, 1655, 0], since: 'ml' },
  caves: { at: [1, 1717, 2991, 0], since: 'ml' },
  blackthorn: { at: [1, 1482, 1474, 0], since: 'hs' },
  underworld: { at: [1, 4195, 3263, 5], since: 'sa' },
  abyss: { at: [5, 946, 71, 72], since: 'sa' },
};
/** Of them, those of one map whatever is said; and Blackthorn's way in on Felucca, which is its own. */
const ONE_MAP_DUNGEONS = new Set([
  'doom',
  'citadel',
  'fandancer',
  'mines',
  'bedlam',
  'labyrinth',
  'abyss',
]);
const FEL_BLACKTHORN = [0, 1520, 1418, 15] as const;

/** An ethereal mount's look made solid: its graphic and colour, where they are not the same graphic uncoloured. */
export const SOLID_LOOKS: Readonly<Record<number, readonly [graphic: number, hue: number]>> = {
  0x3eaa: [0x3ea0, 0], // horse
  0x3eab: [0x3ea6, 0], // llama
  0x3eac: [0x3ea5, 0], // ostard
  0x3e9a: [0x3eba, 0], // ridgeback
  0x3e9b: [0x3eb4, 0], // unicorn
  0x3e97: [0x3ebc, 0], // beetle
  0x3e9c: [0x3ead, 0], // ki-rin
  0x3e98: [0x3ebd, 0x851], // swamp dragon
};

const TWO_MINUTES = 120;
const ENGRAVING_USES = 10;
const RECHARGE_GOLD = 100_000;
const BLUE_DIAMOND = 0x3198;
const STATUE_RANGE = 18;
/** The statue's creature, by its kind as creatures are known (game/features/veteran-rewards/people.ts). */
const STATUE_KIND = 'characterstatue';
const WINDOW = {
  soulstone: windowKind(0x7610, import.meta.url, 'the soulstone'),
  soulstoneConfirm: windowKind(0x7611, import.meta.url, 'Confirm Soulstone Transfer'),
  soulstoneError: windowKind(0x7612, import.meta.url, "the soulstone's error"),
  portal: windowKind(0x7613, import.meta.url, "the crystal portal's instructions"),
  bracelet: windowKind(0x7614, import.meta.url, 'the greater bracelet of binding'),
  bind: windowKind(0x7615, import.meta.url, 'bracelets bound'),
  statue: windowKind(0x7616, import.meta.url, 'the character statue maker'),
  plinth: windowKind(0x7617, import.meta.url, "a statue's plinth"),
  engraving: windowKind(0x7618, import.meta.url, 'the engraving tool'),
  engravingRepair: windowKind(0x7619, import.meta.url, 'an engraving tool mended'),
  access: windowKind(0x761a, import.meta.url, "a veteran reward's Set Access"),
} as const;

const random = (): number => Math.random();

// ---- the windows, drawn from plain values ---------------------------------------------

/** The standard frame with three dark bands under a see-through patch, as the soulstone's and the statue maker's windows have it. */
function banded<T>(sheet: Sheet<T>, width: number, height: number): Sheet<T> {
  return sheet
    .panel(0, 0, width, height, 0x13be)
    .tiled(10, 10, width - 20, 20, 0xa40)
    .tiled(10, 40, width - 20, height - 80, 0xa40)
    .tiled(10, height - 30, width - 20, 20, 0xa40)
    .alpha(10, 10, width - 20, height - 20);
}

/** Which skill goes into the soulstone: each skill it may take a button, 26 to a page the client turns. */
function skillsSheet(names: readonly string[]): Sheet<'cancel' | { skill: string }> {
  const sheet = banded(
    new Sheet<'cancel' | { skill: string }>({
      width: 520,
      height: 440,
      frame: 0,
      kind: WINDOW.soulstone,
      at: [50, 50],
    }),
    520,
    440,
  )
    .cliloc(10, 12, 500, 20, 1061087, 0x7fff) // Which skill do you wish to transfer to the Soulstone?
    .button(10, 410, 'cancel', [0xfb1, 0xfb2])
    .cliloc(45, 412, 450, 20, 1060051, 0x7fff); // CANCEL
  const PER = 26;
  names.forEach((name, i) => {
    const at = i % PER;
    if (at === 0) {
      const page = i / PER + 1;
      if (page > 1)
        sheet.turn(260, 380, page, [0xfa5, 0xfa6]).cliloc(305, 382, 200, 20, 1011066, 0x7fff); // Next page
      sheet.page(page);
      if (page > 1)
        sheet.turn(10, 380, page - 1, [0xfae, 0xfaf]).cliloc(55, 382, 200, 20, 1011067, 0x7fff); // Previous page
    }
    const x = at < PER / 2 ? 10 : 260;
    const y = 40 + (at % (PER / 2)) * 25;
    sheet.button(x, y, { skill: name }, [0xfa5, 0xfa6]).text(x + 45, y + 2, name, 0x481);
  });
  return sheet;
}

/** A skill and its points, as the soulstone's confirmation shows them. */
export interface SoulstoneView {
  skill: string;
  /** What the skill is now, and its cap. */
  value: number;
  cap: number;
  /** What it will be: 0 when it goes into the stone, the stored points when they come out. */
  after: number;
  /** Whether the stone holds the points already (retrieved), or is to take them. */
  stored: boolean;
}

type SoulstonePress = 'transfer' | 'again' | 'retrieve' | 'remove' | 'cancel';

/** Confirm Soulstone Transfer: the skill, its value and cap, and what it will be; into the stone, or back out. */
function transferSheet(view: SoulstoneView): Sheet<SoulstonePress> {
  const sheet = banded(
    new Sheet<SoulstonePress>({
      width: 520,
      height: 440,
      frame: 0,
      kind: WINDOW.soulstoneConfirm,
      at: [50, 50],
    }),
    520,
    440,
  )
    .cliloc(10, 12, 500, 20, 1070709, 0x7fff) // <CENTER>Confirm Soulstone Transfer</CENTER>
    .cliloc(10, 42, 500, 138, 1061067, { color: 0x7fff, scroll: true }) // <CENTER>Soulstone</CENTER><BR> You are using a Soulstone. ...
    .cliloc(10, 200, 390, 20, view.stored ? 1070718 : 1062297, 0x7fff) // Skill Stored: / Skill Chosen:
    .text(210, 200, view.skill, 0x481)
    .cliloc(10, 220, 390, 20, 1062298, 0x7fff) // Current Value:
    .text(210, 220, view.value.toFixed(1), 0x481)
    .cliloc(10, 240, 390, 20, 1062299, 0x7fff) // Current Cap:
    .text(210, 240, view.cap.toFixed(1), 0x481)
    .cliloc(10, 260, 390, 20, 1062300, 0x7fff) // New Value:
    .text(210, 260, view.after.toFixed(1), 0x481);
  if (view.stored)
    sheet
      .button(10, 360, 'retrieve', [0xfa5, 0xfa6])
      .cliloc(45, 362, 450, 20, 1070719, 0x7fff) // Activate the stone.  I am ready to retrieve the skill points from it.
      .button(10, 380, 'remove', [0xfa5, 0xfa6])
      .cliloc(45, 382, 450, 20, 1070723, 0x7fff); // Remove all skill points from this stone and DO NOT absorb them.
  else
    sheet
      .button(10, 360, 'transfer', [0xfa5, 0xfa6])
      .cliloc(45, 362, 450, 20, 1070720, 0x7fff) // Activate the stone.  I am ready to transfer the skill points to it.
      .button(10, 380, 'again', [0xfa5, 0xfa6])
      .cliloc(45, 382, 450, 20, 1062279, 0x7fff); // No, let me make another selection.
  return sheet.button(10, 410, 'cancel', [0xfb1, 0xfb2]).cliloc(45, 412, 450, 20, 1060051, 0x7fff); // CANCEL
}

/**
 * The soulstone's warnings, each with Continue and CANCEL: the skill points
 * about to be deleted (`kind` the confirmation's), or why it could not be
 * done (the error's).
 */
function warningSheet(title: number, words: number, kind: number): Sheet<'continue' | 'cancel'> {
  return banded(
    new Sheet<'continue' | 'cancel'>({ width: 520, height: 440, frame: 0, kind, at: [50, 50] }),
    520,
    440,
  )
    .cliloc(10, 12, 500, 20, title, 0x7fff)
    .cliloc(10, 42, 500, 110, words, { color: 0x7fff, scroll: true })
    .button(10, 380, 'continue', [0xfa5, 0xfa6])
    .cliloc(45, 382, 450, 20, 1052072, 0x7fff) // Continue
    .button(10, 410, 'cancel', [0xfb1, 0xfb2])
    .cliloc(45, 412, 450, 20, 1060051, 0x7fff); // CANCEL
}
/** Confirm Soulstone Skill Removal: WARNING! ... They will be DELETED. */
const emptySheet = () => warningSheet(1070725, 1070724, WINDOW.soulstoneConfirm);
/** Why the soulstone would not: a title and the words, the client's. */
const soulstoneError = (title: number, words: number) =>
  warningSheet(title, words, WINDOW.soulstoneError);

/** The crystal portal's book of instructions, three pages the client turns. */
const PORTAL_BOOK: readonly CanvasPart[] = [
  { x: 0, y: 0, picture: 0x1fe },
  { page: 1 },
  { x: 40, y: 30, cliloc: 1113945, width: 150, height: 48 }, // Crystal Portal
  { x: 40, y: 160, cliloc: 1113300, width: 150, height: 16 }, // by
  { x: 40, y: 180, cliloc: 1113299, width: 150, height: 32 }, // <center>(unknown)</center>
  { x: 230, y: 30, cliloc: 1113946, width: 145, height: 160 }, // This crystal portal allows you to teleport directly to a bank or a moongate...
  { x: 250, y: 200, text: '1', hue: 0 },
  { x: 356, y: 0, turn: 2, art: [0x200, 0x200] },
  { page: 2 },
  { x: 40, y: 35, cliloc: 1113947, width: 150, height: 160 }, // moongate, say the gate's name and "moongate"...
  { x: 230, y: 30, cliloc: 1113948, width: 145, height: 160 }, // CITY NAMES: ...
  { x: 90, y: 200, text: '2', hue: 0 },
  { x: 250, y: 200, text: '3', hue: 0 },
  { x: 0, y: 0, turn: 1, art: [0x1ff, 0x1ff] },
  { x: 356, y: 0, turn: 3, art: [0x200, 0x200] },
  { page: 3 },
  { x: 40, y: 35, cliloc: 1113949, width: 150, height: 160 }, // MOONGATE NAMES ...
  { x: 230, y: 30, cliloc: 1113950, width: 145, height: 160 }, // luna, umbra, isamu, makoto, homare, termur, eodon...
  { x: 90, y: 200, text: '4', hue: 0 },
  { x: 250, y: 200, text: '5', hue: 0 },
  { x: 0, y: 0, turn: 2, art: [0x1ff, 0x1ff] },
];
/** The corrupted crystal portal's, to the dungeons. */
const CORRUPTED_BOOK: readonly CanvasPart[] = [
  { x: 0, y: 0, picture: 0x1fe },
  { page: 1 },
  { x: 40, y: 30, cliloc: 1150074, width: 150, height: 48 }, // Corrupted Crystal Portal
  { x: 40, y: 160, cliloc: 1113300, width: 150, height: 16 }, // by
  { x: 40, y: 180, cliloc: 1113299, width: 150, height: 32 }, // <center>(unknown)</center>
  { x: 230, y: 30, cliloc: 1150076, width: 145, height: 160 }, // This corrupted portal allows you to teleport directly to a dungeon...
  { x: 250, y: 200, text: '1', hue: 0 },
  { x: 356, y: 0, turn: 2, art: [0x200, 0x200] },
  { page: 2 },
  { x: 40, y: 35, cliloc: 1150077, width: 150, height: 160 }, // For Felucca, say "fel" then same rules as above...
  { x: 230, y: 30, cliloc: 1150075, width: 145, height: 160 }, // DUNGEON NAMES: ...
  { x: 90, y: 200, text: '2', hue: 0 },
  { x: 250, y: 200, text: '3', hue: 0 },
  { x: 0, y: 0, turn: 1, art: [0x1ff, 0x1ff] },
  { x: 356, y: 0, turn: 3, art: [0x200, 0x200] },
  { page: 3 },
  { x: 40, y: 35, cliloc: 1155586, width: 150, height: 160 }, // sanctuary, blackthorn.
  { x: 230, y: 30, cliloc: 1150078, width: 145, height: 160 }, // The same teleportation rules apply...
  { x: 90, y: 200, text: '4', hue: 0 },
  { x: 250, y: 200, text: '5', hue: 0 },
  { x: 0, y: 0, turn: 2, art: [0x1ff, 0x1ff] },
];
/** A crystal portal's instructions: how to say where to go. */
const portalSheet = (corrupted: boolean) =>
  new Sheet<never>({ width: 420, height: 240, frame: 0, kind: WINDOW.portal, at: [245, 200] }).add(
    ...(corrupted ? CORRUPTED_BOOK : PORTAL_BOOK),
  );

/** A place of a greater bracelet's list: whom it is bound to (and whether they are in the game), or empty. */
export type BraceletSlot = { name: string; here: boolean } | null;
type BraceletPress = { slot: number } | { go: number } | { remove: number };

/**
 * The greater bracelet of binding: ten places, each bound to someone (go
 * to them while they are in the game, release them) or empty (bind
 * someone there); with one waiting to be placed, the empty places to put
 * them in.
 */
function braceletSheet(view: {
  slots: readonly BraceletSlot[];
  charges: number;
  pending: boolean;
}): Sheet<BraceletPress> {
  const sheet = new Sheet<BraceletPress>({
    width: 220,
    height: 320,
    frame: 0,
    kind: WINDOW.bracelet,
    at: [100, 100],
  });
  sheet
    .panel(0, 0, 220, 320, 5170)
    // **Choose slot to bind** / Greater Bracelet of Binding
    .cliloc(0, 3, 220, 20, view.pending ? 1151796 : 1151769, 0x19);
  if (!view.pending)
    sheet.cliloc(40, 275, 220, 20, 1017337, { args: String(view.charges), color: 0x19 }); // Teleport Charges: ~1_val~
  view.slots.forEach((friend, i) => {
    const y = 25 + i * 25;
    if (friend) {
      sheet.text(60, y, friend.name, 0x21);
      if (!view.pending) {
        if (friend.here) sheet.button(32, y + 3, { go: i }, [0x2c89, 0x2c8a]);
        sheet.button(165, y, { remove: i }, [4017, 4019]);
      }
    } else sheet.button(25, y, { slot: i }, [4006, 4005]).cliloc(60, y, 150, 20, 3006110); // Empty
  });
  return sheet;
}

/** A bracelet bound, or released: the question (the client's words with the other's name), Yes and No. */
const bindSheet = (question: number, name: string) =>
  new Sheet<'yes' | 'no'>({ width: 405, height: 110, frame: 0, kind: WINDOW.bind, at: [200, 200] })
    .panel(0, 0, 405, 110, 5054)
    .tiled(10, 10, 385, 90, 2702)
    .alpha(10, 10, 385, 90)
    .cliloc(55, 20, 285, 60, question, { args: name, color: 0x7fff })
    .text(110, 60, 'Yes', 0x481)
    .button(75, 60, 'yes', [4005, 4007])
    .text(250, 60, 'No', 0x481)
    .button(285, 60, 'no', [4005, 4007]);
/** ~1_val~ is attempting to bind bracelets with you.  Do you accept? */
const bindAsked = (from: string) => bindSheet(1151773, from);
/** Releasing ~1_val~'s bracelet from yours.  Are you sure you want to do this? */
const releaseAsked = (friend: string) => bindSheet(1151774, friend);

/** What the statue maker's window shows: the pose, the way it faces and the material (the client's words for each), and whether it may be restored. */
export interface StatueView {
  pose: number;
  facing: number;
  material: number;
  restore: boolean;
}
type StatuePress =
  'pose+' | 'pose-' | 'dir+' | 'dir-' | 'mat+' | 'mat-' | 'cancel' | 'sculpt' | 'restore';

/** The Character Statue Maker: the pose, the direction and the material, each turned back and on; Cancel, Sculpt, and Restore for a statue from its deed. */
function statueSheet(view: StatueView): Sheet<StatuePress> {
  const sheet = banded(
    new Sheet<StatuePress>({
      width: 327,
      height: 324,
      frame: 0,
      kind: WINDOW.statue,
      at: [60, 36],
    }),
    327,
    324,
  )
    .cliloc(14, 12, 327, 20, 1076156, 0x7fff) // Character Statue Maker
    .cliloc(133, 41, 120, 20, 1076168, 0x7fff) // Choose Pose
    .cliloc(133, 61, 120, 20, view.pose, 0x77e)
    .button(163, 81, 'pose+', [0xfa5, 0xfa7])
    .button(133, 81, 'pose-', [0xfae, 0xfb0])
    .cliloc(133, 126, 120, 20, 1076170, 0x7fff) // Choose Direction
    .cliloc(133, 146, 120, 20, view.facing, 0x77e)
    .button(163, 167, 'dir+', [0xfa5, 0xfa7])
    .button(133, 167, 'dir-', [0xfae, 0xfb0])
    .cliloc(133, 211, 120, 20, 1076171, 0x7fff) // Choose Material
    .cliloc(133, 231, 120, 20, view.material, 0x77e)
    .button(163, 253, 'mat+', [0xfa5, 0xfa7])
    .button(133, 253, 'mat-', [0xfae, 0xfb0])
    .button(10, 294, 'cancel', [0xfb1, 0xfb2])
    .cliloc(45, 294, 80, 20, 1006045, 0x7fff) // Cancel
    .button(234, 294, 'sculpt', [0xfb7, 0xfb9])
    .cliloc(269, 294, 80, 20, 1076174, 0x7fff); // Sculpt
  if (view.restore)
    sheet.button(107, 294, 'restore', [0xfab, 0xfad]).cliloc(142, 294, 80, 20, 1076193, 0x7fff); // Restore
  return sheet;
}

/** A statue's plinth: whose likeness it is, when it was sculpted, and of what. */
const plinthSheet = (view: { name: string; when: string; type: number }) =>
  new Sheet<never>({ width: 260, height: 160, frame: 0, kind: WINDOW.plinth, at: [60, 30] })
    .picture(0, 0, 0x24f4)
    .text(55, 50, view.name, 0)
    .text(55, 75, view.when, 0)
    .cliloc(55, 100, 150, 20, view.type, 0);

/** The engraving tool's window (the embroidery tool's, `sewn`): what is typed is put on the object. */
const engravingSheet = (sewn: boolean) =>
  new Sheet<'okay' | 'cancel'>({
    width: 450,
    height: 360,
    frame: 0,
    kind: WINDOW.engraving,
    at: [0, 0],
  })
    .panel(50, 50, 400, 300, 0xa28)
    .cliloc(50, 70, 400, 20, sewn ? 1158846 : 1072359, 0) // <CENTER>Embroidery / Engraving Tool</CENTER>
    .cliloc(75, 95, 350, 145, 1072360, { color: 0, back: true, scroll: true }) // Please enter the text to add to the selected object...
    .entry(78, 246, 343, 'text', '')
    .button(125, 300, 'okay', [0x81a, 0x81b])
    .button(320, 300, 'cancel', [0x819, 0x818]);

/** A spent engraving tool: its tip replaced by its owner, or recharged by a tinker (`tinker`). */
const repairSheet = (tinker: boolean) =>
  new Sheet<'yes' | 'cancel'>({
    width: 291,
    height: 133,
    frame: 0,
    kind: WINDOW.engravingRepair,
    at: [200, 200],
  })
    .panel(0, 0, 291, 133, 0x13be)
    .tiled(5, 5, 280, 100, 0xa40)
    // It will cost you 100,000 gold and a blue diamond to recharge your weapon engraver with 10 charges. / You will need a blue diamond to repair the tip of the engraver...
    .cliloc(9, 9, 272, 100, tinker ? 1076169 : 1076176, 0x7fff)
    .cliloc(195, 109, 120, 20, tinker ? 1076172 : 1076177, 0x7fff) // Recharge it / Replace the tip.
    .button(160, 107, 'yes', [0xfb7, 0xfb8])
    .button(5, 107, 'cancel', [0xfb1, 0xfb2])
    .cliloc(40, 109, 100, 20, 1060051, 0x7fff); // CANCEL

/** Who may use what a house's owner locked down: Set Access, on the standard frame. */
const LEVELS: readonly Choice<Level>[] = [
  ['owner', 1061277], // Owner Only
  ['co-owner', 1061278], // Co-Owners
  ['friend', 1061279], // Friends
  ['guild', 1063455], // Guild Members
  ['anyone', 1061626], // Anyone
];
const accessSheet = (now: Level) =>
  accessWindow({ look: 'simple', kind: WINDOW.access, choices: LEVELS, now });

const SAMPLE_STONE: SoulstoneView = {
  skill: 'Magery',
  value: 80,
  cap: 100,
  after: 0,
  stored: false,
};
previews(
  'red soulstone',
  {
    'which skill': {
      draw: () => skillsSheet(sample.skills().slice(0, 30)),
      leads: (pressed) => (typeof pressed === 'object' ? 'into the stone' : undefined),
    },
    'into the stone': { draw: () => transferSheet(SAMPLE_STONE), leads: { again: 'which skill' } },
    'out of the stone': {
      draw: () => transferSheet({ ...SAMPLE_STONE, value: 20, after: 80, stored: true }),
      leads: { remove: 'deleted' },
    },
    deleted: emptySheet,
    'could not': () => soulstoneError(1070717, 1070716), // Unable to Absorb Selected Skill from Soulstone
  },
  {
    description:
      "A veteran's red soulstone: a skill's points put into it, and taken back out (or deleted) by a character of its account.",
    file: import.meta.url,
  },
);
previews(
  'crystal portal',
  { instructions: () => portalSheet(false), corrupted: () => portalSheet(true) },
  {
    description:
      "A crystal portal locked down in a house: how to say a bank's or a moongate's name, or a dungeon's for the corrupted one.",
    file: import.meta.url,
  },
);
const SAMPLE_SLOTS: BraceletSlot[] = [
  { name: sample.name(3), here: true },
  { name: sample.name(5), here: false },
  ...Array.from({ length: 8 }, () => null),
];
previews(
  'greater bracelet of binding',
  {
    'some bound': {
      draw: () => braceletSheet({ slots: SAMPLE_SLOTS, charges: 7, pending: false }),
      leads: (pressed) =>
        typeof pressed === 'object' && pressed !== null && 'remove' in pressed
          ? 'released'
          : undefined,
    },
    'one to place': () => braceletSheet({ slots: SAMPLE_SLOTS, charges: 7, pending: true }),
    'asked to bind': () => bindAsked(sample.name(4)),
    released: () => releaseAsked(sample.name(3)),
  },
  {
    description:
      'A greater bracelet of binding: ten places, each bound to another wearer who agrees, to go to them for a charge.',
    file: import.meta.url,
  },
);
previews(
  'character statue maker',
  {
    placed: () =>
      statueSheet({
        pose: POSES[0].cliloc,
        facing: FACINGS[2]!,
        material: 1076186,
        restore: false,
      }),
    'from its deed': () =>
      statueSheet({ pose: POSES[1].cliloc, facing: FACINGS[4]!, material: 1076184, restore: true }),
    plinth: () =>
      plinthSheet({
        name: sample.name(4),
        when: 'Sun, 15 Feb 2026 12:00:00 GMT',
        type: TYPE_WORDS.jade,
      }),
  },
  {
    description:
      "A veteran's statue maker: its user's likeness posed, turned and of its material, then sculpted on a plinth that tells whose it is.",
    file: import.meta.url,
  },
);
previews(
  'weapon engraving tool',
  {
    engraving: () => engravingSheet(false),
    embroidery: () => engravingSheet(true),
    'its tip replaced': () => repairSheet(false),
    'recharged by a tinker': () => repairSheet(true),
  },
  {
    description:
      'The weapon engraving tool and the embroidery tool: the words to put on an object, and a spent tool mended.',
    file: import.meta.url,
  },
);
previews(
  'veteran reward set access',
  { 'owner only': () => accessSheet('owner'), anyone: () => accessSheet('anyone') },
  {
    description: "Set Access of a crystal portal locked down in its owner's house.",
    file: import.meta.url,
  },
);

/** The spellbook and runebook straps' most books (Publish 110: "Can hold up to 25"). */
export const STRAP_HOLDS = 25;
/** What graphics are spellbooks: of Magery, Necromancy, Chivalry, Bushido, Ninjitsu, Spellweaving, Mysticism and the bards'. */
const SPELLBOOK_GRAPHICS = new Set([
  0x0efa, 0x2252, 0x2253, 0x238c, 0x23a0, 0x2d50, 0x2d9d, 0x225a,
]);

export default system(
  'veteran-reward-items',
  ({ engine, shard, store, provide, use, onSpeech, onArrive, onLogout, after, every, forbid }) => {
    // ---- the spellbook and runebook straps ----------------------------------------------------

    /** Whether a strap takes a thing: a spellbook into a spellbook strap; a runebook or runic atlas into a runebook strap. */
    const strapTakes = (strap: Thing, thing: Thing): boolean =>
      strap.kind === 'spellbook strap'
        ? SPELLBOOK_GRAPHICS.has(thing.graphic)
        : thing.kind === 'runebook' || thing.kind === 'runic atlas';
    forbid('put', (by, { thing, into }) => {
      if (
        !('graphic' in into) ||
        (into.kind !== 'spellbook strap' && into.kind !== 'runebook strap')
      )
        return undefined;
      if (!strapTakes(into, thing)) {
        by.tellCliloc(1074836); // The container cannot hold that type of object.
        return ' ';
      }
      if (into.contents().length >= STRAP_HOLDS) {
        by.tellCliloc(1080017); // That container cannot hold more items.
        return ' ';
      }
      return undefined;
    });

    const houses = (): Houses | undefined => use<Houses>('houses');
    const addons = (): Addons | undefined => use<Addons>('addons');
    const inPack = (thing: Thing, by: Being): boolean =>
      by.pack !== undefined && thing.isWithin(by.pack);
    const worn = (thing: Thing, by: Being): boolean =>
      by.worn().some((one) => one.thing.serial === thing.serial);
    const lockedIn = (thing: Thing): number | undefined =>
      typeof thing.data['lockedDown'] === 'number' && thing.spot && thing.map !== undefined
        ? engine.houseAt({ map: thing.map, ...thing.spot })?.serial
        : undefined;
    const levelOf = (thing: Thing): Level => (thing.data['level'] as Level | undefined) ?? 'owner';
    const spotOf = (thing: Thing): Required<Spot> | undefined =>
      thing.spot && thing.map !== undefined
        ? { map: thing.map, x: thing.spot.x, y: thing.spot.y, z: thing.spot.z ?? 0 }
        : undefined;
    const magic = (): {
      travelForbidden(how: string, spot: Spot, who?: Being): string | undefined;
    } =>
      use<{ travelForbidden(how: string, spot: Spot, who?: Being): string | undefined }>(
        'magic',
      ) ?? { travelForbidden: () => undefined };

    /** Why someone may not travel as by magic now, told them: a criminal, in a fight, overloaded, casting, or by what forbids recalling. */
    function mayNotTravel(by: Being, to: Required<Spot> | undefined): boolean {
      if (by.criminal) return (by.tellCliloc(1005561, undefined, { hue: 0x22 }), true); // Thou'rt a criminal and cannot escape so easily.
      // The heat of battle is a quarrel with another player, not with a monster.
      const battle =
        use<{ heatOfBattle(who: Being): boolean }>('law')?.heatOfBattle(by) ??
        [...by.quarrels.aggressors.values(), ...by.quarrels.aggressed.values()].some(
          (one) => one.player,
        );
      if (battle) return (by.tellCliloc(1005564, undefined, { hue: 0x22 }), true); // Wouldst thou flee during the heat of battle??
      if (by.overloaded) return (by.tellCliloc(502359, undefined, { hue: 0x22 }), true); // Thou art too encumbered to move.
      if (by.casting) return (by.tellCliloc(1049616), true); // You are too busy to do that at the moment.
      const forbidden = engine.forbidden('cast', by, 'recall');
      if (forbidden) return (by.tell(forbidden), true);
      const from = magic().travelForbidden('recallFrom', by, by);
      if (from) return (by.tell(from), true);
      if (to) {
        const there = magic().travelForbidden('recallTo', to, by);
        if (there) return (by.tellCliloc(1019004), true); // You are not allowed to travel there.
        if (to.map === 0 && use<{ isYoung(who: Being): boolean }>('young')?.isYoung(by) === true)
          return (by.tellCliloc(1049543), true); // You decide against traveling to Felucca while you are still young.
      }
      return false;
    }

    /** Takes someone, and their pets beside them, somewhere, with a flash at each end. */
    function carry(by: Being, to: Required<Spot>, sound = 0x1fe): void {
      const from = { map: by.map, x: by.x, y: by.y, z: by.z };
      engine.sparkle(from, 0x3728, sound);
      const pets = (use<{ petsOf(master: Being): Being[] }>('pets')?.petsOf(by) ?? []).filter(
        (pet) => pet.map === by.map && pet.distanceTo(by) <= 3 && !pet.dead,
      );
      const z = engine.standableZ(to) ?? to.z;
      engine.teleport(by, { ...to, z });
      for (const pet of pets) engine.teleport(pet, { ...to, z });
      engine.sparkle({ ...to, z }, 0x3728, sound);
    }

    // ---- the red soulstone ----------------------------------------------------------------------

    const stoneSkill = (stone: Thing): { skill: string; value: number } | undefined => {
      const skill = stone.data['skill'];
      const value = Number(stone.data['skillValue'] ?? 0);
      return typeof skill === 'string' && value > 0 ? { skill, value } : undefined;
    };
    const total = (by: Being): number =>
      engine.skillNames().reduce((sum, name) => sum + Math.round(by.baseSkill(name) * 10), 0);

    /** The bodies a living player has of their own: a man and a woman of each race (human, elf, gargoyle). */
    const OWN_BODIES = new Set([400, 401, 605, 606, 666, 667]);

    /** Why a soulstone may not be used now, told them: false if it may. */
    function soulstoneRefused(stone: Thing, by: Being): boolean {
      if (!stone.exists || !by.isPlayer) return true;
      const at = stone.holder ?? (stone.spot && stone.map === by.map ? stone.spot : undefined);
      if (!at || (stone.holder && !stone.holder.is(by)) || by.distanceTo(at) > 2)
        return (by.tellCliloc(1019045), true); // I can't reach that.
      const bound = stone.data['account'];
      if (typeof bound === 'string' && bound !== by.account) return (by.tellCliloc(1070714), true); // This is an Account Bound Soulstone, and your character is not bound to it.  You cannot use this Soulstone.
      // From Endless Journey (Publish 100): "Players can no longer use soulstones with an active mastery", and "Players must
      // now be in their default body in order to use soulstones".
      if (engine.era.atLeast('ej')) {
        if (
          use<{ current(who: Being): string | undefined }>('masteries')?.current(by) !== undefined
        )
          return (by.tellCliloc(1158431), true); // You may not use a soulstone while your character has a skill mastery active.
        if (!OWN_BODIES.has(by.body)) return (by.tellCliloc(1158464), true); // You may not use a soulstone in your current form.
      }
      const now = engine.now();
      if ([...by.quarrels.aggressed.values()].some((one) => now - one.at < TWO_MINUTES))
        return (by.tellCliloc(1070727), true); // You must wait two minutes after engaging in combat before you can use a Soulstone.
      if (by.criminal) return (by.tellCliloc(1070728), true); // You must wait two minutes after committing a criminal act before you can use a Soulstone.
      if ((use<{ lingerSeconds(who: Being): number }>('logout')?.lingerSeconds(by) ?? 0) > 0)
        return (by.tellCliloc(1070729), true); // In order to use your Soulstone, you must be in a safe log-out location.
      if (by.dead) return (by.tellCliloc(1070730), true); // You may not use a Soulstone while your character is dead.
      if (by.casting) return (by.tellCliloc(1070733), true); // You may not use a Soulstone while your character is casting a spell.
      if (by.poisoned) return (by.tellCliloc(1070734), true); // You may not use a Soulstone while your character is poisoned.
      if (by.paralyzed) return (by.tellCliloc(1070735), true); // You may not use a Soulstone while your character is paralyzed.
      if (use<{ active(who: Being): unknown }>('alacrity')?.active(by) !== undefined)
        return (by.tellCliloc(1078115), true); // You may not use a soulstone while your character is under the effects of a Scroll of Alacrity.
      return false;
    }

    function useSoulstone(stone: Thing, by: Being): void {
      if (soulstoneRefused(stone, by)) return;
      if (stone.data['account'] === undefined && by.account) stone.set('account', by.account);
      if (stoneSkill(stone)) return offerBack(stone, by);
      chooseSkill(stone, by);
    }

    function chooseSkill(stone: Thing, by: Being): void {
      const names = engine.skillNames().filter((name) => by.baseSkill(name) > 0);
      skillsSheet(names).showThen(by, (answer) => {
        const pressed = answer?.pressed;
        const name = typeof pressed === 'object' ? pressed.skill : undefined;
        if (!name || !engine.skillNames().includes(name) || stoneSkill(stone)) return;
        if (soulstoneRefused(stone, by)) return;
        confirmTake(stone, by, name);
      });
    }

    function confirmTake(stone: Thing, by: Being, name: string): void {
      const now = by.baseSkill(name);
      transferSheet({
        skill: name,
        value: now,
        cap: by.skillCap(name),
        after: 0,
        stored: false,
      }).showThen(by, (answer) => {
        if (!answer || answer.pressed === 'cancel' || stoneSkill(stone)) return;
        if (soulstoneRefused(stone, by)) return;
        if (answer.pressed === 'again') return chooseSkill(stone, by);
        if (answer.pressed !== 'transfer') return;
        const value = by.baseSkill(name);
        if (value <= 0) return;
        if (by.skillLock(name) !== 'down') return error(stone, by, 1070710, 1070711);
        stone.set('skill', name);
        stone.set('skillValue', value);
        stone.set('lastUser', by.name);
        by.setSkill(name, 0);
        engine.setGraphic(stone, 0x32f4);
        by.tellCliloc(1070712); // You have successfully transferred your skill points into the Soulstone.
        flourish(by);
        engine.announce('veteran-reward-items.soulstone', {
          ...engine.describe(by),
          what: 'stored',
          skill: name,
          value,
        });
      });
    }

    function offerBack(stone: Thing, by: Being): void {
      const held = stoneSkill(stone)!;
      transferSheet({
        skill: held.skill,
        value: by.baseSkill(held.skill),
        cap: by.skillCap(held.skill),
        after: held.value,
        stored: true,
      }).showThen(by, (answer) => {
        if (!answer || answer.pressed === 'cancel' || !stoneSkill(stone)) return;
        if (soulstoneRefused(stone, by)) return;
        if (answer.pressed === 'remove') return confirmEmpty(stone, by);
        if (answer.pressed === 'retrieve') retrieve(stone, by);
      });
    }

    /** Takes a stone's points back: into a skill set to raise, the room for them taken from those set to lower. */
    function retrieve(stone: Thing, by: Being): void {
      const held = stoneSkill(stone);
      if (!held) return;
      const { skill, value } = held;
      const tenths = Math.round(value * 10);
      const have = Math.round(by.baseSkill(skill) * 10);
      let wanted = tenths - have - (Math.round(by.totalSkillCap * 10) - total(by));
      if (by.skillLock(skill) !== 'up') return error(stone, by, 1070717, 1070716);
      if (wanted > 0) {
        const free = engine
          .skillNames()
          .filter((name) => name !== skill && by.skillLock(name) === 'down')
          .reduce((sum, name) => sum + Math.round(by.baseSkill(name) * 10), 0);
        if (wanted > free) return error(stone, by, 1070717, 1070716);
      }
      if (value > by.skillCap(skill)) return error(stone, by, 1070717, 1070715);
      if (by.baseSkill(skill) >= value) return error(stone, by, 1070717, 1070802);
      if (wanted > 0)
        for (const name of engine.skillNames()) {
          if (name === skill || by.skillLock(name) !== 'down') continue;
          const points = Math.round(by.baseSkill(name) * 10);
          if (points <= 0) continue;
          const taken = Math.min(points, wanted);
          by.setSkill(name, (points - taken) / 10);
          wanted -= taken;
          if (wanted <= 0) break;
        }
      by.setSkill(skill, value);
      stone.set('skillValue', 0);
      stone.set('skill', undefined);
      stone.set('lastUser', by.name);
      engine.setGraphic(stone, 0x32f3);
      by.tellCliloc(1070713); // You have successfully absorbed the Soulstone's skill points.
      flourish(by);
      engine.announce('veteran-reward-items.soulstone', {
        ...engine.describe(by),
        what: 'absorbed',
        skill,
        value,
      });
    }

    function confirmEmpty(stone: Thing, by: Being): void {
      emptySheet().showThen(by, (answer) => {
        if (answer?.pressed !== 'continue' || !stoneSkill(stone)) return;
        if (soulstoneRefused(stone, by)) return;
        stone.set('skillValue', 0);
        stone.set('skill', undefined);
        engine.setGraphic(stone, 0x32f3);
        by.tellCliloc(1070726); // You have successfully deleted the Soulstone's skill points.
      });
    }

    function error(stone: Thing, by: Being, title: number, words: number): void {
      soulstoneError(title, words).showThen(by, (answer) => {
        if (answer?.pressed === 'continue') useSoulstone(stone, by);
      });
    }

    function flourish(by: Being): void {
      engine.soundAt({ map: by.map, x: by.x, y: by.y, z: by.z }, 0x243);
      engine.glow(by, 0x375a, 35, 90, 0);
    }

    function soulstoneTooltip(stone: Thing): TooltipLine[] {
      const held = stoneSkill(stone);
      const lines: TooltipLine[] = [];
      if (held) lines.push({ cliloc: 1070721, args: `${held.skill}\t${held.value.toFixed(1)}` }); // Skill stored: ~1_skillname~ ~2_skillamount~
      const owner = stone.data['lastUser'];
      lines.push({ cliloc: 1041602, args: typeof owner === 'string' ? owner : '#1074235' }); // Owner: ~1_val~ / Unknown
      return lines;
    }

    // ---- the crystal portals --------------------------------------------------------------------

    const at = (
      [map, x, y, z]: readonly [number, number, number, number],
      felucca: boolean,
      oneMap: boolean,
    ): Required<Spot> => ({ map: oneMap ? map : felucca ? 0 : map, x, y, z });
    const mapOpen = (map: number): boolean =>
      engine.maps().some((one) => one.id === map && one.open);

    function destination(
      kind: 'crystal portal' | 'corrupted crystal portal',
      words: string,
    ): Required<Spot> | undefined {
      const said = words.trim().toLowerCase().split(/\s+/);
      const felucca = said[0] === 'fel';
      const rest = felucca ? said.slice(1) : said;
      let to: Required<Spot> | undefined;
      if (kind === 'corrupted crystal portal') {
        if (rest.length !== 2 || rest[0] !== 'dungeon') return undefined;
        const name = rest[1]!;
        const dungeon = DUNGEONS[name];
        if (!dungeon || (dungeon.since && !engine.era.atLeast(dungeon.since))) return undefined;
        if (felucca && ONE_MAP_DUNGEONS.has(name)) return undefined;
        to =
          felucca && name === 'blackthorn'
            ? at(FEL_BLACKTHORN, true, true)
            : at(dungeon.at, felucca, ONE_MAP_DUNGEONS.has(name));
      } else {
        if (rest.length !== 2) return undefined;
        const [town, what] = rest as [string, string];
        if (what === 'mint') {
          const mint = MINTS[town];
          if (!mint || (felucca && ONE_MAP.has(town))) return undefined;
          // Trammel's banks from Renaissance; New Haven's bank from Mondain's Legacy; Ocllo's only on Felucca.
          if (town === 'ocllo' && !felucca) return undefined;
          if (town === 'haven' && !engine.era.atLeast('ml')) return undefined;
          to = at(mint, felucca, ONE_MAP.has(town));
        } else if (what === 'moongate') {
          const name = GATE_WORDS[town];
          if (!name) return undefined;
          const gate = gateNamed(name, felucca);
          if (!gate) return undefined;
          to = gate;
        } else return undefined;
      }
      if (!to || !mapOpen(to.map)) return undefined;
      return to;
    }

    /** A public moongate standing in this era by its town's name: on Felucca, or (for Britannia's) Trammel's. */
    function gateNamed(name: string, felucca: boolean): Required<Spot> | undefined {
      const era = engine.era;
      for (const gates of GATES) {
        if (gates.map <= 1 && (gates.map === 0) !== felucca) continue;
        if (gates.map > 1 && felucca) continue;
        const town = gates.towns.find(
          (one) =>
            (one.name === name ||
              (name === 'Magincia' && one.name === 'New Magincia') ||
              (name === 'Haven' && one.name === 'New Haven')) &&
            (!one.since || era.atLeast(one.since)) &&
            (!one.until || !era.atLeast(one.until)),
        );
        if (town) return { map: gates.map, x: town.x, y: town.y, z: town.z };
      }
      return undefined;
    }

    /** Whether a portal may be used by someone now, told them why not. */
    function portalRefused(portal: Thing, by: Being): boolean {
      const house = lockedIn(portal);
      if (house === undefined)
        return (by.tell('This must be locked down in a house to use!'), true);
      if (!by.isStaff && houses()?.secureAccess(by, house, levelOf(portal)) !== true)
        return (by.tellCliloc(503301, undefined, { hue: 0x22 }), true); // You don't have permission to do that.
      return false;
    }

    function usePortal(portal: Thing, by: Being): void {
      const spot = spotOf(portal);
      if (!spot || spot.map !== by.map || by.distanceTo(spot) > 3) return by.tellCliloc(1019045); // I can't reach that.
      if (portalRefused(portal, by)) return;
      const corrupted = portal.kind === 'corrupted crystal portal';
      portalSheet(corrupted).showThen(by, () => {});
    }

    /** A name said beside a crystal portal: there, if it may be. */
    function heardByPortal(speaker: Being, text: string): void {
      if (!speaker.isPlayer || speaker.dead) return;
      const portals = engine
        .thingsNear(speaker, 2)
        .filter(
          (thing) =>
            (thing.kind === 'crystal portal' || thing.kind === 'corrupted crystal portal') &&
            thing.spot !== undefined,
        );
      for (const portal of portals) {
        const to = destination(portal.kind as 'crystal portal', text);
        if (!to) continue;
        if (portalRefused(portal, speaker) || mayNotTravel(speaker, to)) return;
        carry(speaker, to);
        engine.announce('veteran-reward-items.portal', {
          ...engine.describe(speaker),
          portal: portal.kind,
          to,
        });
        return;
      }
    }

    // ---- the bracelets of binding --------------------------------------------------------------

    const greater = (bracelet: Thing): boolean => bracelet.kind === 'greater bracelet of binding';
    const charges = (bracelet: Thing): number => Number(bracelet.data['charges'] ?? 0);
    const twinOf = (bracelet: Thing): Thing | undefined => {
      const serial = bracelet.data['bound'];
      const twin = typeof serial === 'number' ? shard.thing(serial) : undefined;
      return twin?.exists ? twin : undefined;
    };
    /** Who wears a bracelet, if anyone in the game does. */
    const wearerOf = (bracelet: Thing): Being | undefined => {
      const holder = bracelet.holder;
      return holder && !holder.gone && worn(bracelet, holder) ? holder : undefined;
    };
    const wornBracelet = (who: Being): Thing | undefined =>
      who
        .worn()
        .find(
          ({ thing }) =>
            thing.kind === 'bracelet of binding' || thing.kind === 'greater bracelet of binding',
        )?.thing;
    interface Friend {
      serial: number;
      name: string;
      bracelet: number;
    }
    const friendsOf = (bracelet: Thing): (Friend | null)[] => {
      const kept = (bracelet.data['friends'] as (Friend | null)[] | undefined) ?? [];
      return Array.from({ length: 10 }, (_, i) => kept[i] ?? null);
    };
    const setFriends = (bracelet: Thing, friends: (Friend | null)[]): void =>
      bracelet.set('friends', friends.some((one) => one !== null) ? friends : undefined);

    function braceletName(bracelet: Thing): TooltipLine {
      const inscription = String(bracelet.data['inscription'] ?? '');
      return {
        cliloc: 1054000,
        args: `${charges(bracelet)}${inscription ? ` :\t${inscription}` : '\t '}`,
      }; // a bracelet of binding : ~1_val~ ~2_val~
    }
    const braceletTooltip = (bracelet: Thing): TooltipLine[] =>
      greater(bracelet) ? [{ cliloc: 1060741, args: String(charges(bracelet)) }] : []; // charges: ~1_val~

    function useBracelet(bracelet: Thing, by: Being): void {
      if (greater(bracelet)) return openGreater(bracelet, by);
      if (twinOf(bracelet)) return activate(bracelet, by);
      bind(bracelet, by);
    }

    function bind(bracelet: Thing, by: Being): void {
      if (!bracelet.holder?.is(by)) return by.tellCliloc(1042664); // You must have the object in your backpack to use it.
      by.tellCliloc(1054001); // Target the bracelet of binding you wish to bind this bracelet to.
      by.pickThen((picked) => {
        const other = picked?.thing;
        if (!bracelet.exists || !bracelet.holder?.is(by)) return by.tellCliloc(1042664);
        if (!other || other.kind !== 'bracelet of binding') return by.tellCliloc(1054002); // You can only bind this bracelet to another bracelet of binding!
        if (other.serial === bracelet.serial) return by.tellCliloc(1054012); // You cannot bind a bracelet of binding to itself!
        if (!other.holder?.is(by)) return by.tellCliloc(1042664);
        bracelet.set('bound', other.serial);
        by.sound(0xf9);
        by.tellCliloc(1054003); // You bind the bracelet to its counterpart. The bracelets glow with power.
      });
    }

    function inscribe(bracelet: Thing, by: Being): void {
      if (!bracelet.holder?.is(by)) return by.tellCliloc(1042664);
      by.tellCliloc(1054009); // Enter the text to inscribe upon the bracelet :
      by.promptThen((text) => {
        if (!bracelet.exists) return;
        if (text === undefined) return by.tellCliloc(1054010); // You decide not to inscribe the bracelet at this time.
        if (!bracelet.holder?.is(by)) return by.tellCliloc(1042664);
        bracelet.set('inscription', text.slice(0, 64));
        by.tellCliloc(1054011); // You mark the bracelet with your inscription.
      });
    }

    /** Whether a bracelet may carry its wearer to its twin's: told why not. */
    function braceletRefused(bracelet: Thing, by: Being, twin: Thing | undefined): boolean {
      if (charges(bracelet) <= 0) return (by.tellCliloc(1054005), true); // The bracelet glows black. It must be charged before it can be used again.
      if (!worn(bracelet, by)) return (by.tellCliloc(1054004), true); // You must equip the bracelet in order to use its power.
      const there = twin ? wearerOf(twin) : undefined;
      if (!there || !there.isPlayer || there.gone) return (by.tellCliloc(1054006), true); // The bracelet emits a red glow. The bracelet's twin is not available for transport.
      if (!engine.era.atLeast('aos') && there.map !== by.map) return (by.tellCliloc(1054014), true); // The bracelet glows black. The bracelet's target is on another facet.
      if (by.in('Jail')) return (by.tellCliloc(1114345, undefined, { hue: 0x35 }), true); // You'll need a better jailbreak plan than that!
      if (there.in('Jail')) return (by.tellCliloc(1019004), true); // You are not allowed to travel there.
      return mayNotTravel(by, { map: there.map, x: there.x, y: there.y, z: there.z });
    }

    const trying = new Set<number>();
    function activate(bracelet: Thing, by: Being): void {
      const twin = twinOf(bracelet);
      if (!twin) return;
      if (!bracelet.holder?.is(by)) return by.tellCliloc(1042664);
      if (trying.has(bracelet.serial)) return by.tellCliloc(1054013); // The bracelet is already attempting contact. You decide to wait a moment.
      by.sound(0xf9);
      by.tellCliloc(1151783, by); // *The bracelet begins to glow*
      by.setFrozen(true);
      trying.add(bracelet.serial);
      after(2, () => {
        trying.delete(bracelet.serial);
        if (!by.gone) by.setFrozen(false);
        if (!bracelet.exists || by.gone || by.dead) return;
        const now = twinOf(bracelet);
        if (braceletRefused(bracelet, by, now)) return;
        const there = wearerOf(now!)!;
        bracelet.set('charges', charges(bracelet) - 1);
        const house = engine.houseAt(there);
        const ban = house ? houses()?.banSpotOf(house.serial) : undefined;
        carry(by, ban ?? { map: there.map, x: there.x, y: there.y, z: there.z }, 0x1fc);
        if (ban) by.tellCliloc(1070905); // Strong magics have redirected you to a safer location!
        engine.announce('veteran-reward-items.bound', {
          ...engine.describe(by),
          to: there.serial,
        });
      });
    }

    function search(bracelet: Thing, by: Being): void {
      if (!bracelet.holder?.is(by)) return by.tellCliloc(1042664);
      if (!braceletRefused(bracelet, by, twinOf(bracelet))) by.tellCliloc(1054015); // The bracelet's twin is available for transport.
    }

    /** A greater bracelet's list: ten places, each bound to someone or empty; or, with one waiting to be placed, the places to put it in. */
    function openGreater(bracelet: Thing, by: Being, pending?: Friend): void {
      if (!worn(bracelet, by)) return by.tellCliloc(1151772); // You must be wearing this item to bind to another character.
      const friends = friendsOf(bracelet);
      braceletSheet({
        slots: friends.map((friend) =>
          friend
            ? { name: friend.name, here: shard.being(friend.serial)?.isPlayer === true }
            : null,
        ),
        charges: charges(bracelet),
        pending: pending !== undefined,
      }).showThen(by, (answer) => {
        if (!answer || !bracelet.exists) return;
        const pressed = answer.pressed;
        const what = 'slot' in pressed ? 'slot' : 'go' in pressed ? 'go' : 'remove';
        const i = 'slot' in pressed ? pressed.slot : 'go' in pressed ? pressed.go : pressed.remove;
        if (!worn(bracelet, by)) return by.tellCliloc(1151772);
        const now = friendsOf(bracelet);
        if (what === 'slot' && now[i] === null) {
          if (pending) {
            now[i] = pending;
            setFriends(bracelet, now);
            bracelet.set('pending', undefined);
            return openGreater(bracelet, by);
          }
          return chooseFriend(bracelet, by, i);
        }
        if (what === 'go' && now[i]) {
          bracelet.set('bound', now[i]!.bracelet);
          return activate(bracelet, by);
        }
        if (what === 'remove' && now[i]) return confirmRelease(bracelet, by, i);
      });
    }

    function chooseFriend(bracelet: Thing, by: Being, slot: number): void {
      by.pickThen((picked) => {
        const other = picked?.being;
        if (!bracelet.exists) return;
        if (!other?.isPlayer) return by.tellCliloc(1151775); // You may not bind your bracelet to that.
        if (other.is(by)) return by.tellCliloc(1151779); // The bracelet cannot bind with itself.
        if (friendsOf(bracelet).some((one) => one?.serial === other.serial))
          return by.tellCliloc(1151770); // This bracelet is already bound to this character.
        if (!worn(bracelet, by)) return by.tellCliloc(1151772);
        const theirs = wornBracelet(other);
        if (!theirs) return by.tellCliloc(1151771); // The target player must be wearing a Bracelet of Binding or Greater Bracelet of Binding for the device to work.
        if (asking.has(other.serial) || (greater(theirs) && theirs.data['pending'] !== undefined))
          return by.tellCliloc(1151833); // You may not get confirmation from this player at this time.
        const full = greater(theirs)
          ? friendsOf(theirs).every((one) => one !== null)
          : twinOf(theirs) !== undefined;
        if (full) return by.tellCliloc(1151781); // The target player's greater bracelet of binding is full.
        by.tellCliloc(1151777, undefined, { args: other.name }); // Waiting for ~1_val~ to respond.
        askToBind(other, by, bracelet, slot);
      });
    }

    const asking = new Set<number>();
    function askToBind(asked: Being, from: Being, bracelet: Thing, slot: number): void {
      asking.add(asked.serial);
      bindAsked(from.name).showThen(asked, (answer) => {
        asking.delete(asked.serial);
        if (answer?.pressed !== 'yes')
          return from.tellCliloc(1151778, undefined, { args: asked.name }); // ~1_val~ has declined your request to bind bracelets.
        const theirs = wornBracelet(asked);
        if (!theirs || !bracelet.exists || !worn(bracelet, from)) {
          asked.tellCliloc(1151772);
          return from.tellCliloc(1151771);
        }
        const mine = friendsOf(bracelet);
        if (mine[slot] !== null) return;
        mine[slot] = { serial: asked.serial, name: asked.name, bracelet: theirs.serial };
        setFriends(bracelet, mine);
        engine.announce('veteran-reward-items.bound', {
          ...engine.describe(from),
          with: asked.serial,
          slot,
        });
        if (greater(theirs)) {
          if (friendsOf(theirs).some((one) => one?.serial === from.serial)) return;
          const back = { serial: from.serial, name: from.name, bracelet: bracelet.serial };
          theirs.set('pending', back);
          openGreater(theirs, asked, back);
        } else theirs.set('bound', bracelet.serial);
      });
    }

    function confirmRelease(bracelet: Thing, by: Being, slot: number): void {
      const friend = friendsOf(bracelet)[slot];
      if (!friend) return;
      releaseAsked(friend.name).showThen(by, (answer) => {
        if (answer?.pressed !== 'yes' || !bracelet.exists) return;
        const now = friendsOf(bracelet);
        if (now[slot]?.serial !== friend.serial) return;
        now[slot] = null;
        setFriends(bracelet, now);
        if (bracelet.data['bound'] === friend.bracelet) bracelet.set('bound', undefined);
        const theirs = shard.thing(friend.bracelet);
        if (theirs?.exists) {
          if (greater(theirs))
            setFriends(
              theirs,
              friendsOf(theirs).map((one) => (one?.serial === by.serial ? null : one)),
            );
          else if (theirs.data['bound'] === bracelet.serial) theirs.set('bound', undefined);
          if (theirs.data['bound'] === bracelet.serial) theirs.set('bound', undefined);
        }
        openGreater(bracelet, by);
      });
    }

    // ---- the statues ----------------------------------------------------------------------------

    const statues = (): Record<string, Statue> =>
      store.get<Record<string, Statue>>('statues') ?? {};
    const keepStatue = (id: number, statue: Statue | undefined): void => {
      const all = { ...statues() };
      if (statue) all[id] = statue;
      else delete all[id];
      store.set('statues', all);
    };
    const statueOf = (id: number): Statue | undefined => statues()[id];
    const standing = new Map<number, Creature>();
    const idOfStatue = (who: Being): number | undefined => {
      const id = who.data['characterStatue'];
      return typeof id === 'number' ? id : undefined;
    };
    const statueHueOf = (statue: Statue): number => statueHue(statue.type, statue.material);
    const NATURAL = new Set([400, 401, 605, 606, 666, 667]);

    /** The statue's pose to everyone who can see it: the client's word for a statue's frozen frame. */
    function showPose(statue: Statue, made: Being, to?: Being): void {
      const pose = POSES[statue.pose] ?? POSES[0];
      const packet = new Uint8Array(17);
      const view = new DataView(packet.buffer);
      view.setUint8(0, 0xbf);
      view.setUint16(1, 17);
      view.setUint16(3, 0x19);
      view.setUint8(5, 5);
      view.setUint32(6, made.serial);
      view.setUint8(10, 0);
      view.setUint8(11, 0xff);
      view.setUint8(12, 1);
      view.setUint8(13, 0);
      view.setUint8(14, pose.action);
      view.setUint8(15, 0);
      view.setUint8(16, pose.frame);
      const viewers = to
        ? [to]
        : engine.beingsNear(made, STATUE_RANGE).filter((one) => one.isPlayer);
      for (const viewer of viewers) viewer.send(packet);
    }

    /** Raises a kept statue where it stands, dressed as it was, in its stone. */
    function raise(id: number, statue: Statue): Creature | undefined {
      standing.get(id)?.remove();
      standing.delete(id);
      // Raised again from its record as the world starts, it is not saved: neither it nor what it wears.
      const made = engine.makeCreature(
        STATUE_KIND,
        { map: statue.map, x: statue.x, y: statue.y, z: statue.z + 5 },
        0,
        undefined,
        { passing: true },
      );
      if (!made) return undefined;
      made.data['characterStatue'] = id;
      made.data['cantWalk'] = true;
      made.setFrozen(true);
      dress(made, statue);
      standing.set(id, made);
      return made;
    }
    function dress(made: Creature, statue: Statue): void {
      made.rename(statue.name);
      made.setBody(statue.body);
      made.setHome({ map: statue.map, x: statue.x, y: statue.y, z: statue.z + 5 }, 0);
      const hue = statueHueOf(statue);
      made.setHue(hue);
      for (const { thing, layer } of made.worn())
        if (layer !== client.layers.backpack) thing.remove();
      for (const piece of statue.worn)
        made.dress(piece.graphic, piece.layer, { hue, passing: true });
      made.face(statue.facing);
      made.redraw();
      showPose(statue, made);
    }

    /** Someone's likeness: their name, body, and all they wear but their pack, mount and bank. */
    const likeness = (by: Being): Pick<Statue, 'name' | 'body' | 'worn'> => ({
      name: by.name,
      body: by.body,
      worn: by
        .worn()
        .filter(
          ({ layer }) =>
            layer !== client.layers.backpack &&
            layer !== client.layers.mount &&
            layer !== client.layers.bank,
        )
        .map(({ thing, layer }) => ({ graphic: thing.graphic, layer })),
    });

    function useStatueMaker(maker: Thing, by: Being): void {
      if (!inPack(maker, by)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
      if (!NATURAL.has(by.body)) return by.tellCliloc(1073648); // You may only proceed while in your original state...
      by.tellCliloc(1076194); // Select a place where you would like to put your statue.
      by.pickThen(
        (picked) => {
          const spot = picked?.spot;
          if (!spot || !maker.exists) return;
          if (!inPack(maker, by)) return by.tellCliloc(1042001);
          if (!NATURAL.has(by.body)) return by.tellCliloc(1073648);
          if (
            picked?.thing &&
            picked.thing.data['lockedDown'] === undefined &&
            picked.thing.data['secure'] === undefined &&
            picked.thing.data['addon'] === undefined
          )
            return by.tellCliloc(1076191); // Statues can only be placed in houses.
          const where = {
            map: by.map,
            x: spot.x,
            y: spot.y,
            z: spot.z ?? engine.standableZ({ map: by.map, x: spot.x, y: spot.y }) ?? by.z,
          };
          const house = engine.houseAt(where);
          if (!house || !(houses()?.coOwns(by, house.serial) ?? false))
            return by.tellCliloc(1076192); // Statues can only be placed in houses where you are the owner or co-owner.
          const fit = addons()?.fitProblem(by, where, undefined, 0, true);
          if (!fit) return;
          if ('problem' in fit) return by.tellCliloc(fit.problem === 500271 ? 500271 : 500269); // You cannot build near the door. / You cannot build that there.
          place(maker, by, where, fit.house);
        },
        undefined,
        { ground: true },
      );
    }

    function place(maker: Thing, by: Being, where: Required<Spot>, house: number): void {
      const type = (maker.data['statueType'] as StatueType | undefined) ?? 'marble';
      const id = (store.get<number>('nextStatue') ?? 1) + 0;
      store.set('nextStatue', id + 1);
      const backup =
        maker.kind === 'character statue deed' && typeof maker.data['statue'] === 'number'
          ? (maker.data['statue'] as number)
          : undefined;
      const statue: Statue = {
        type,
        ...likeness(by),
        pose: 0,
        material: 0,
        facing: 4,
        ...where,
        house,
        ...(typeof maker.data['rewardYear'] === 'number'
          ? { rewardYear: maker.data['rewardYear'] as number }
          : {}),
      };
      const plinth = shard.create('character statue plinth', where);
      if (!plinth) return by.tellCliloc(500269);
      plinth.place(where);
      plinth.setHue(statueHueOf(statue));
      plinth.set('characterStatue', id);
      statue.plinth = plinth.serial;
      keepStatue(id, statue);
      addons()?.adopt([plinth], 'character statue deed', house, by, {
        answers: 'veteran-reward-items',
        deedData: {
          statue: id,
          statueType: type,
          statueName: statue.name,
          ...(statue.rewardYear ? { rewardYear: statue.rewardYear } : {}),
        },
      });
      const made = raise(id, statue);
      if (!made) {
        plinth.remove();
        keepStatue(id, undefined);
        return by.tellCliloc(500269);
      }
      // The statue a deed kept stays to be restored while the new one is shaped.
      const kept = backup !== undefined ? statueOf(backup) : undefined;
      if (backup !== undefined && kept) keepStatue(backup, { ...kept, deed: -1, backupFor: id });
      maker.remove();
      sculpt(id, by);
      customise(id, by, kept ? backup : undefined);
    }

    function sculpt(id: number, by: Being): void {
      const statue = statueOf(id);
      if (!statue) return;
      const lordly = use<{ lordly(who: Being): string }>('fame')?.lordly(by) ?? '';
      keepStatue(id, {
        ...statue,
        sculptedBy: { serial: by.serial, name: lordly ? `${lordly} ${by.name}` : by.name },
        sculptedOn: Date.now(),
      });
      engine.announce('veteran-reward-items.statue', {
        ...engine.describe(by),
        what: 'sculpted',
        id,
        house: statue.house,
      });
    }

    /** The statues whose shaping window is open now: a backup kept for one is wanted only while it is. */
    const customising = new Set<number>();

    /** The window that sets a statue's pose, way and shade; with a backup (from a deed), Restore. */
    function customise(id: number, by: Being, backup?: number): void {
      const statue = statueOf(id);
      if (!statue) return;
      customising.add(id);
      statueSheet({
        pose: POSES[statue.pose]!.cliloc,
        facing: FACINGS[statue.facing]!,
        material: MATERIAL_WORDS(statue.type, statue.material),
        restore: backup !== undefined && statueOf(backup) !== undefined,
      }).showThen(by, (answer) => {
        customising.delete(id);
        const now = statueOf(id);
        if (!now || now.deed !== undefined) return;
        const change = (next: Partial<Statue>): void => {
          const changed = { ...now, ...next };
          keepStatue(id, changed);
          const made = standing.get(id);
          if (made && !made.gone) dress(made, changed);
          const plinth = changed.plinth ? shard.thing(changed.plinth) : undefined;
          if (plinth?.exists) plinth.setHue(statueHueOf(changed));
          customise(id, by, backup);
        };
        switch (answer?.pressed) {
          case 'sculpt': {
            if (backup !== undefined) keepStatue(backup, undefined);
            return sculpt(id, by);
          }
          case 'pose+':
            return change({ pose: (now.pose + 1) % POSES.length });
          case 'pose-':
            return change({ pose: (now.pose + POSES.length - 1) % POSES.length });
          case 'dir+':
            return change({ facing: (now.facing + 1) % 8 });
          case 'dir-':
            return change({ facing: (now.facing + 7) % 8 });
          case 'mat+':
            return change({ material: (now.material + 1) % 4 });
          case 'mat-':
            return change({ material: (now.material + 3) % 4 });
          case 'restore': {
            const was = backup !== undefined ? statueOf(backup) : undefined;
            if (!was) return customise(id, by, backup);
            return change({
              name: was.name,
              body: was.body,
              worn: was.worn,
              pose: was.pose,
              material: was.material,
              facing: was.facing,
            });
          }
          default:
            // Cancelled, or closed: it goes back to its deed, and the statue its old deed kept is gone with that deed.
            if (!demolish(id, by)) return customise(id, by, backup);
            if (backup !== undefined) keepStatue(backup, undefined);
        }
      });
    }

    /** Takes a statue down for its deed in someone's pack, keeping it to restore. False if their pack has no room. */
    function demolish(id: number, by: Being): boolean {
      const statue = statueOf(id);
      if (!statue) return false;
      const deed = by.pack?.add('character statue deed', 1);
      if (!deed) {
        by.tellCliloc(500720); // You don't have enough room in your backpack!
        return false;
      }
      deed.set('statueType', statue.type);
      deed.set('statue', id);
      deed.set('statueName', statue.name);
      if (statue.rewardYear !== undefined) deed.set('rewardYear', statue.rewardYear);
      takeDown(id, statue, deed.serial);
      engine.announce('veteran-reward-items.statue', {
        ...engine.describe(by),
        what: 'demolished',
        id,
        house: statue.house,
      });
      return true;
    }

    /** Takes a statue and its plinth out of the world; kept as its deed's backup while that deed lasts. */
    function takeDown(id: number, statue: Statue, deed: number | undefined): void {
      const made = standing.get(id);
      if (made && !made.gone) made.remove();
      standing.delete(id);
      const plinth = statue.plinth ? shard.thing(statue.plinth) : undefined;
      if (plinth?.exists) {
        addons()?.takeOff(plinth);
        if (plinth.exists) plinth.remove();
      }
      if (deed === undefined) return keepStatue(id, undefined);
      const { plinth: _gone, ...rest } = statue;
      void _gone;
      keepStatue(id, { ...rest, deed });
    }

    function usePlinth(plinth: Thing, by: Being): void {
      const id = Number(plinth.data['characterStatue'] ?? 0);
      const statue = statueOf(id);
      if (!statue) return;
      const when = statue.sculptedOn ? new Date(statue.sculptedOn).toUTCString() : '';
      plinthSheet({ name: statue.name, when, type: TYPE_WORDS[statue.type] }).showThen(
        by,
        () => {},
      );
    }

    function chopped(by: Being, piece: Thing): void {
      if (piece.kind === 'character statue plinth') usePlinth(piece, by);
    }

    /** The house is coming down: each statue on it goes, its deed (left by the add-ons system) keeping it. */
    function falling(pieces: readonly Thing[]): void {
      for (const piece of pieces) {
        const id = Number(piece.data['characterStatue'] ?? 0);
        const statue = statueOf(id);
        if (!statue) continue;
        const made = standing.get(id);
        if (made && !made.gone) made.remove();
        standing.delete(id);
        const { plinth: _gone, ...rest } = statue;
        void _gone;
        keepStatue(id, { ...rest, deed: -1, fallingAt: Date.now() });
      }
    }

    /** The deed left for a statue of a fallen house: kept by its serial, so that the statue is forgotten when the deed is no more. */
    function deedLeft(deed: Thing): void {
      const id = Number(deed.data['statue'] ?? 0);
      const statue = statueOf(id);
      if (statue && statue.deed === -1 && statue.backupFor === undefined) {
        const { fallingAt: _left, ...rest } = statue;
        void _left;
        keepStatue(id, { ...rest, deed: deed.serial });
      }
    }

    /** How long a fallen house's statue waits for its deed before it is forgotten. */
    const FALLING_WAIT = 10 * 60 * 1000;

    /** Statues raised as the world starts; those whose plinth is gone and whose deed is gone forgotten. */
    function tend(starting = false): void {
      let deeds: Thing[] | undefined;
      for (const [key, statue] of Object.entries(statues())) {
        const id = Number(key);
        if (statue.deed !== undefined) {
          if (statue.deed === -1) {
            // A backup is wanted while the new statue's shaping window is open; a restart or a lost answer ends it.
            if (statue.backupFor !== undefined) {
              if (!customising.has(statue.backupFor)) keepStatue(id, undefined);
              continue;
            }
            // A fallen house's: its deed, left as the house fell, found by what it keeps as the world starts
            // (a restart between the two), and otherwise, none left after a while, forgotten.
            if (starting) {
              deeds ??= engine.madeAs(['character statue deed']);
              const left = deeds.find((one) => one.exists && one.data['statue'] === id);
              if (left) {
                deedLeft(left);
                continue;
              }
            }
            if (Date.now() - (statue.fallingAt ?? 0) > FALLING_WAIT) keepStatue(id, undefined);
            continue;
          }
          const deed = shard.thing(statue.deed);
          if (!deed?.exists || deed.data['statue'] !== id) keepStatue(id, undefined);
          continue;
        }
        const plinth = statue.plinth ? shard.thing(statue.plinth) : undefined;
        if (!plinth?.exists) {
          const made = standing.get(id);
          if (made && !made.gone) made.remove();
          standing.delete(id);
          keepStatue(id, undefined);
          continue;
        }
        const made = standing.get(id);
        if (!made || made.gone) raise(id, statue);
      }
    }
    // Any statue standing as the scripts are read (left by an earlier reading of them, or saved before statues
    // were not) is taken away, to be raised afresh from its record, dressed and frozen as it should be.
    for (const one of engine.creaturesOfKind((kind) => kind === STATUE_KIND)) engine.remove(one);
    after(0, () => tend(true));
    every(60, () => tend());

    // Who comes into sight of a statue is shown its pose.
    const seen = new Map<number, Set<number>>();
    onLogout((who) => void seen.delete(who.serial));
    onArrive((who) => {
      if (!who.isPlayer || standing.size === 0) return;
      const near = new Set<number>();
      const before = seen.get(who.serial) ?? new Set<number>();
      for (const [id, made] of standing) {
        if (made.gone || made.map !== who.map || made.distanceTo(who) > STATUE_RANGE) continue;
        near.add(id);
        const statue = statueOf(id);
        if (!before.has(id) && statue) showPose(statue, made, who);
      }
      seen.set(who.serial, near);
    });

    function menu(
      viewer: Being,
      target: Being,
    ): { cliloc: number; range: number; run: () => void }[] {
      const entries: { cliloc: number; range: number; run: () => void }[] = [];
      const id = idOfStatue(target);
      if (id !== undefined && !viewer.dead) {
        const statue = statueOf(id);
        if (statue && (viewer.isStaff || (houses()?.coOwns(viewer, statue.house) ?? false)))
          entries.push({ cliloc: 6275, range: 2, run: () => void demolish(id, viewer) }); // Demolish
      }
      // A tinker replaces a weapon engraving tool's tip.
      if (
        engine.era.atLeast('ml') &&
        !viewer.dead &&
        (target.kind === 'tinker' || target.kind === 'tinkerguildmaster') &&
        !target.isPlayer
      )
        entries.push({ cliloc: 6271, range: 6, run: () => tinkerRecharge(target, viewer) }); // Recharge
      return entries;
    }

    function beingTooltip(who: Being): readonly TooltipLine[] {
      const id = idOfStatue(who);
      const statue = id !== undefined ? statueOf(id) : undefined;
      return statue?.sculptedBy ? [{ cliloc: 1076202, args: statue.sculptedBy.name }] : []; // Sculpted by ~1_Name~
    }

    // ---- the weapon engraving tool --------------------------------------------------------------

    const usesOf = (tool: Thing): number => Number(tool.data['uses'] ?? 0);
    const spentTool = (by: Being): Thing | undefined =>
      (by.pack?.contents() ?? []).find(
        (thing) =>
          (thing.kind === 'weapon engraving tool' || thing.kind === 'embroidery tool') &&
          usesOf(thing) <= 0,
      );
    /** The embroidery tool's words, where they are not the engraving tool's. */
    const embroidery = (tool: Thing | undefined): boolean => tool?.kind === 'embroidery tool';
    /** What the embroidery tool embroiders: clothing, not armour, shields or jewellery. */
    const CLOTHING_LAYERS = new Set([3, 4, 5, 6, 7, 10, 12, 13, 17, 19, 20, 22, 23, 24]);
    const diamondIn = (by: Being): Thing | undefined =>
      (by.pack?.contents() ?? []).find(
        (thing) => thing.kind === 'blue diamond' || thing.graphic === BLUE_DIAMOND,
      );

    /**
     * Whether something is one a tool may engrave: a weapon (a shield for
     * the Shield Engraving Tool, a treasure chest's find from Endless
     * Journey), carried, or lying free within three paces, or in a house
     * they are a friend of.
     */
    function engravable(target: Thing, by: Being, tool?: Thing): boolean {
      const shield = target.arms?.armour !== undefined && target.wornOn === 2;
      const clothing =
        target.arms === undefined &&
        target.wornOn !== undefined &&
        CLOTHING_LAYERS.has(target.wornOn);
      if (
        embroidery(tool)
          ? !clothing
          : tool?.kind === 'shield engraving tool'
            ? !shield
            : tool?.kind === 'statuette engraving tool'
              ? typeof target.data['statuette'] !== 'string'
              : target.arms?.weapon === undefined
      )
        return false;
      if (target.holder) return target.holder.is(by);
      const spot = spotOf(target);
      if (!spot || spot.map !== by.map || by.distanceTo(spot) > 3) return false;
      if (
        target.movable &&
        target.data['lockedDown'] === undefined &&
        target.data['secure'] === undefined
      )
        return true;
      const house = engine.houseAt(spot);
      return house !== undefined && (houses()?.befriends(by, house.serial) ?? false);
    }

    function useEngravingTool(tool: Thing, by: Being): void {
      const sewn = embroidery(tool);
      // The tinkers' statuette engraving tool is never mended: worn out, it is gone.
      if (usesOf(tool) <= 0 && tool.kind === 'statuette engraving tool') {
        tool.remove();
        return by.tellCliloc(1044038); // You have worn out your tool!
      }
      if (usesOf(tool) <= 0) {
        if (by.skill(sewn ? 'Tailoring' : 'Tinkering') < 75)
          by.tellCliloc(sewn ? 1158837 : 1076178); // Your tailoring / tinkering skill is too low to fix this yourself. ...
        else if (!diamondIn(by))
          by.tellCliloc(1076166); // You do not have a blue diamond needed to recharge the engraving tool.
        else confirmRepair(tool, by, undefined);
        return by.tellCliloc(sewn ? 1158844 : 1076163); // There are no charges left on this embroidery / engraving tool.
      }
      by.tellCliloc(sewn ? 1158838 : 1072357); // Select an object to embroider / engrave.
      by.pickThen((picked) => {
        const target = picked?.thing;
        if (!tool.exists) return;
        if (!target || !engravable(target, by, tool))
          return by.tellCliloc(sewn ? 1158843 : 1072309); // The selected item cannot be embroidered / engraved by this tool.
        engravingSheet(sewn).showThen(by, (answer) => {
          if (answer?.pressed !== 'okay' || !tool.exists || !target.exists) return;
          if (!inPack(tool, by)) return by.tellCliloc(1062334); // This item must be in your backpack to be used.
          if (!engravable(target, by, tool)) return by.tellCliloc(1072311); // The engraving failed.
          const text = (answer.text['text'] ?? '').slice(0, 40);
          if (text === '') {
            if (target.data['engraved'] === undefined)
              return by.tellCliloc(sewn ? 1158840 : 1072363); // The object was not embroidered / engraved.
            target.set('engraved', undefined);
            return by.tellCliloc(sewn ? 1158839 : 1072362); // You remove the embroidery / engraving from the object.
          }
          target.set('engraved', text);
          tool.set('uses', usesOf(tool) - 1);
          by.tellCliloc(sewn ? 1158841 : 1072361); // You embroider / engraved the object.
          if (usesOf(tool) <= 0 && tool.kind === 'statuette engraving tool') {
            tool.remove();
            by.tellCliloc(1044038); // You have worn out your tool!
          }
          engine.announce('veteran-reward-items.engraved', {
            ...engine.describe(by),
            serial: target.serial,
            text,
          });
        });
      });
    }

    function confirmRepair(tool: Thing, by: Being, tinker: Being | undefined): void {
      repairSheet(tinker !== undefined).showThen(by, (answer) => {
        if (answer?.pressed !== 'yes' || !tool.exists) return;
        const diamond = diamondIn(by);
        if (tinker) {
          if (usesOf(tool) > 0) return void sayCliloc(tinker, 1076164);
          if (!diamond || bankBalance(by) < RECHARGE_GOLD || !payFromBank(by, RECHARGE_GOLD))
            return void sayCliloc(tinker, 1076167); // You need a 100,000 gold and a blue diamond to recharge the weapon engraver.
          diamond.consume(1);
          tool.set('uses', ENGRAVING_USES);
          return void sayCliloc(tinker, 1076165); // Your weapon engraver should be good as new!
        }
        const skill = embroidery(tool) ? 'Tailoring' : 'Tinkering';
        if (by.skill(skill) < 75) return by.tellCliloc(embroidery(tool) ? 1158837 : 1076178);
        if (!diamond) return by.tellCliloc(1076166);
        diamond.consume(1);
        if (random() < by.skill(skill) / 100) {
          tool.set('uses', ENGRAVING_USES);
          by.tellCliloc(1076165); // Your engraver should be good as new!
        } else by.tellCliloc(1076175); // You cracked the diamond attempting to fix the engraver.
      });
    }

    function tinkerRecharge(tinker: Being, by: Being): void {
      const tool = spentTool(by);
      if (!tool) return void sayCliloc(tinker, 1076164); // I can only help with this if you are carrying an engraving tool that needs repair.
      if (bankBalance(by) < RECHARGE_GOLD) return void sayCliloc(tinker, 1076167);
      confirmRepair(tool, by, tinker);
    }

    // ---- the ethereal retouching tool --------------------------------------------------------

    function useRetouchingTool(tool: Thing, by: Being): void {
      if (!inPack(tool, by)) return by.tellCliloc(1042010); // You must have the object in your backpack to use it.
      by.tellCliloc(1113815); // Target the ethereal mount you wish to retouch.
      by.pickThen((picked) => {
        const mount = picked?.thing;
        if (!tool.exists) return;
        if (!inPack(tool, by)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
        const ethereal =
          mount !== undefined &&
          ((mount.kind?.startsWith('ethereal ') === true &&
            mount.kind !== 'ethereal retouching tool') ||
            mount.kind === 'rideable polar bear');
        // Endless Journey's war boar "cannot be altered with the Retouching Tool" (Publish 108).
        if (!mount || !ethereal || mount.data['noRetouch'] === true) return by.tellCliloc(1046439); // That is not a valid target.
        if (!inPack(mount, by)) return by.tellCliloc(1045158); // You must have the item in your backpack to target it.
        const solid = mount.data['solid'] === true;
        mount.set('solid', solid ? undefined : true);
        by.tellCliloc(solid ? 1113817 : 1113816); // Your ethereal mount's transparency has been restored. / Your ethereal mount's body has been solidified.
      });
    }

    // ---- Coral the Owl ----------------------------------------------------------------------------

    const crying = new Set<number>();
    function heardByOwl(speaker: Being, text: string, keywords: readonly number[]): void {
      if (!speaker.isPlayer || speaker.dead) return;
      if (!keywords.includes(0x30) && !/\bnews\b/i.test(text)) return;
      for (const owl of engine.thingsNear(speaker, 12)) {
        if (owl.kind !== 'coral the owl' || lockedIn(owl) === undefined || crying.has(owl.serial))
          continue;
        if (!speaker.lineTo(owl)) continue;
        const news = use<TownCriers>('town-criers')?.news() ?? [];
        if (news.length === 0) {
          owl.sayCliloc(1005643); // I have no news at this time.
          continue;
        }
        const piece = news[Math.floor(random() * news.length)]!;
        owl.sayCliloc(502978); // Some of the latest news!
        crying.add(owl.serial);
        piece.lines.forEach((line, i) =>
          after(1 + i * 3, () => {
            if (owl.exists) owl.say(line);
            if (i === piece.lines.length - 1) crying.delete(owl.serial);
          }),
        );
        if (piece.lines.length === 0) crying.delete(owl.serial);
      }
    }

    onSpeech((speaker, text, keywords) => {
      heardByPortal(speaker, text);
      heardByOwl(speaker, text, keywords);
    });

    // ---- menus ----------------------------------------------------------------------------------

    function setLevel(thing: Thing, by: Being): void {
      const house = lockedIn(thing);
      if (house === undefined) return;
      accessSheet(levelOf(thing)).showThen(by, (answer) => {
        const level = answer?.pressed;
        if (!level || !thing.exists || level === levelOf(thing)) return by.tellCliloc(1061281); // Access level unchanged.
        thing.set('level', level);
        by.tellCliloc(1061280); // New access level set.
      });
    }

    function thingMenu(
      viewer: Being,
      thing: Thing,
    ): { cliloc: number; range: number; enabled?: boolean; run: () => void }[] {
      if (viewer.dead) return [];
      if (thing.kind === 'crystal portal' || thing.kind === 'corrupted crystal portal') {
        const house = lockedIn(thing);
        return house !== undefined &&
          ((houses()?.owns(viewer, house) ?? false) || thing.data['lockedDown'] === viewer.serial)
          ? [{ cliloc: 3006203, range: 6, run: () => setLevel(thing, viewer) }] // Set Access Level
          : [];
      }
      if (thing.kind === 'bracelet of binding' && thing.holder?.is(viewer)) {
        const bound = twinOf(thing) !== undefined;
        return [
          { cliloc: 6170, range: 18, enabled: bound, run: () => activate(thing, viewer) }, // Activate
          { cliloc: 6171, range: 18, enabled: bound, run: () => search(thing, viewer) }, // Search
          { cliloc: bound ? 6174 : 6173, range: 18, run: () => bind(thing, viewer) }, // Bind / Rebind
          { cliloc: 6175, range: 18, run: () => inscribe(thing, viewer) }, // Inscribe
        ];
      }
      return [];
    }

    function status(): VeteranRewardItemsStatus {
      return {
        statues: Object.entries(statues())
          .filter(([, statue]) => statue.deed === undefined)
          .map(([key, statue]) => ({
            id: Number(key),
            name: statue.name,
            type: statue.type,
            house: statue.house,
            map: statue.map,
            x: statue.x,
            y: statue.y,
            z: statue.z,
            pose: POSES[statue.pose]?.name ?? 'ready',
            sculptedBy: statue.sculptedBy?.name ?? null,
            sculptedOn: statue.sculptedOn ? new Date(statue.sculptedOn).toISOString() : null,
            standing: standing.get(Number(key))?.gone === false,
          })),
      };
    }

    function takeDownStatue(id: number): string | { error: string } {
      const statue = statueOf(id);
      if (!statue || statue.deed !== undefined)
        return { error: `There is no statue #${id} standing.` };
      const deed = shard.create('character statue deed', {
        map: statue.map,
        x: statue.x,
        y: statue.y,
        z: statue.z,
      });
      if (!deed) return { error: 'Its deed could not be made.' };
      deed.place({ map: statue.map, x: statue.x, y: statue.y, z: statue.z });
      deed.set('statueType', statue.type);
      deed.set('statue', id);
      deed.set('statueName', statue.name);
      if (statue.rewardYear !== undefined) deed.set('rewardYear', statue.rewardYear);
      takeDown(id, statue, deed.serial);
      engine.announce('veteran-reward-items.statue', {
        what: 'taken down',
        id,
        house: statue.house,
      });
      return `Took down the statue of ${statue.name}; its deed lies where it stood.`;
    }

    provide('veteran-reward-items', {
      useSoulstone,
      soulstoneTooltip,
      usePortal,
      destination,
      useBracelet,
      braceletName,
      braceletTooltip,
      useStatueMaker,
      usePlinth,
      useEngravingTool,
      useRetouchingTool,
      chopped,
      falling,
      deedLeft,
      menu,
      thingMenu,
      beingTooltip,
      status,
      takeDownStatue,
    } satisfies VeteranRewardItems);
  },
  {
    about:
      "The veterans' rewards that do something: the red soulstone, the commodity deed box, the crystal and corrupted crystal portals, the bracelets of binding, the statue makers and their statues, the weapon engraving and ethereal retouching tools, and Coral the Owl.",
  },
);
