import { system, type Being, type Creature, type Spot, type Thing } from '@uojs/server/scripting';
import {
  ask,
  askSheet,
  blank,
  button,
  column,
  confirmDialog,
  dataTable,
  defaultTheme,
  grid,
  list,
  live,
  menu,
  numberSheet,
  pickNumberThen,
  previews,
  row,
  sample,
  swatch,
  text,
  window,
  windowKind,
  type Laid,
  type Node,
} from '../../_ui/index.ts';
import {
  FACTIONS,
  GUARD_TYPES,
  IMBUE,
  MERCHANT_TITLES,
  RANKS,
  TAXES,
  TOWNS,
  VENDOR_TYPES,
  type FactionDefinition,
  type Stronghold,
  type TownDefinition,
} from './_data.ts';
import type { Pets } from '../../creatures/pets.ts';

/**
 * Factions, on Felucca, in every era. They are raised by staff with "[factions".
 *
 * Four factions, Minax, the Council of Mages, the True Britannians and the
 * Shadowlords, each with a stronghold that only its members (and those of
 * the others, and staff) may enter and where nobody may build. A player
 * joins at a faction's signup stone, outside its stronghold: not one who is
 * young, nor one with another character in a faction, nor one in a guild
 * but not its leader, nor a guild of Order or Chaos or at war; a guild's
 * leader brings the whole guild in, and members who may not join are put
 * out of the guild. While one faction has over two hundred members, none
 * may grow past three times the smallest. A new member is given a robe in
 * the faction's colour.
 *
 * On Felucca members of different factions are enemies, orange to each
 * other, and may fight freely; none may help a member of another faction
 * anywhere. Killing an enemy member is worth a tenth of their kill points
 * (one to forty), taken from them, once in three hours from the same
 * victim, with forty silver for each point if they had any; those at minus
 * six or below are worth nothing. Killing a creature serving another
 * faction is worth thirty silver. The faction's tithe of every award goes
 * to its treasury. Whoever is killed by an enemy member, or by themselves,
 * loses a third of every skill for twenty minutes. A member's rank, one to
 * ten, is where their kill points stand among their faction's, and their
 * title (or a merchant title they choose, with ninety points in a craft)
 * shows over their name on Felucca; rank also says how many faction items
 * they may wear. Members not active for two days lose a tenth of their kill
 * points to those who were. One with five points may honour a faction mate
 * with four ("I honor your leadership").
 *
 * Each faction elects a commander: every five days campaigning opens for a
 * day to members of rank five or more, ten at most, then three days of
 * voting, one vote to an account. The commander sets the tithe, sends
 * silver from the treasury to the faction's towns, messages the faction
 * twice an hour at most ("message faction"), and appoints each town's
 * sheriff and finance minister ("you are fired" to dismiss one).
 *
 * Each town has a sigil on its monolith. It cannot be lifted, only stolen
 * (Stealing 80, by a member not disguised); its carrier glows. Taken to the
 * thief's stronghold monolith for that town, it is corrupted there over
 * twenty-four hours (ten from Samurai Empire on); stolen away meanwhile, its
 * corruption is kept for fifteen minutes (thirty from Samurai Empire on). A sigil corrupted by a faction, put on its town's
 * monolith by a member of it, captures the town (10,000 silver to the
 * treasury), and then cannot be stolen for three days. A carried sigil goes
 * home after an hour, when its carrier leaves the game, or when they die
 * (to their killer instead, if a faction member near enough to take it).
 *
 * A town its faction holds earns 10,000 silver a day, changed by its tax.
 * The finance minister sets the tax (once in twelve hours: it changes every
 * shopkeeper's prices in the town) and buys faction shopkeepers; the
 * sheriff hires guards and orders them ("orders", then "attack", "warn" or
 * "ignore" a faction or the civilians, "patrol", "follow"). Each costs a
 * daily upkeep; what the town cannot pay is let go. The guards and
 * shopkeepers a town has are saved, as every creature is; any that no longer
 * stands as the shard starts is raised again where it stood. Members may imbue what
 * they craft in a town of their faction's, near the right shopkeeper, with
 * the faction's colour for silver; only its members may wear such things.
 *
 * From Mondain's Legacy on a faction may have only one trap on a tile
 * (1075263), and anyone may walk through a faction shopkeeper.
 *
 * Quitting takes three days, ended at the next login after. Kept in the
 * system's store. Offered as "factions".
 *
 * Until High Seas: Publish 86 (25 September 2014) ended the factions, and
 * Vice vs Virtue took their place. A world come to High Seas is at the last
 * of its publishes, so it has none; what was raised of them is taken away
 * then (ended.ts).
 */

const FACET = 0;
const MINUTE = 60_000,
  HOUR = 3_600_000,
  DAY = 86_400_000;
const LEAVE_PERIOD = 3 * DAY;
const CREDIT_PERIOD = 3 * HOUR;
/** How long an item imbued at a town's forge or loom stays a faction item. */
const IMBUE_LASTS = 21 * DAY;
/** How long a faction death's skill loss lasts: twenty minutes, five from Stygian Abyss. */
const SKILL_LOSS_SECONDS = { before: 20 * 60, sa: 5 * 60 };
/** How long a stolen sigil keeps its corruption, and how long corrupting takes: shorter from SE on. */
const SIGIL_GRACE = { before: 15 * MINUTE, se: 30 * MINUTE },
  CORRUPTION = { before: 24 * HOUR, se: 10 * HOUR },
  RETURN = HOUR,
  PURIFICATION = 3 * DAY;
const PENDING = 5 * DAY,
  CAMPAIGN = DAY,
  VOTING = 3 * DAY;
const CANDIDATE_RANK = 5,
  MAX_CANDIDATES = 10;
const ATROPHY = 47 * HOUR;
const STABILITY_ACTIVATION = 200;
const CAPTURE_BONUS = 10_000;
const TAX_PERIOD = 12 * HOUR;
const TRANSFER = 10_000;
const SIGIL_HUE = 0x0b;
const RANGE = 2;
const MAX_TRAPS = 15;

/** The faction traps: where each may be set, what it does, and what is said. */
const TRAP_KINDS: Readonly<
  Record<
    string,
    {
      allowed: 'stronghold' | 'any town' | 'own town';
      effect: number;
      sound: number;
      attack: number;
      disarm: number;
      poisons?: boolean;
    }
  >
> = {
  'faction gas trap': {
    allowed: 'stronghold',
    effect: 0x3709,
    sound: 0x230,
    attack: 1010542,
    disarm: 502376,
    poisons: true,
  },
  'faction explosion trap': {
    allowed: 'any town',
    effect: 0x36bd,
    sound: 0x307,
    attack: 1010543,
    disarm: 1010539,
  },
  'faction saw trap': {
    allowed: 'own town',
    effect: 0x11ad,
    sound: 0x218,
    attack: 1010544,
    disarm: 1010540,
  },
  'faction spike trap': {
    allowed: 'own town',
    effect: 0x11a4,
    sound: 0x22e,
    attack: 1010545,
    disarm: 1010541,
  },
};
const dice = (count: number, sides: number): number =>
  Array.from({ length: count }, () => 1 + random(sides)).reduce((a, b) => a + b, 0);

type Reaction = 'ignore' | 'warn' | 'attack';

interface Member {
  faction: string;
  name: string;
  account?: string;
  points: number;
  joined: number;
  active?: boolean;
  /** When they began to quit. */
  leaving?: number;
  /** Whom their death has lately credited, and when, by serial. */
  credited?: Record<string, number>;
  merchant?: string;
}

interface Candidate {
  serial: number;
  /** The accounts that have voted for them. */
  votes: string[];
}

interface Trap {
  serial: number;
  kind: string;
  placer: number;
  placed: number;
}

interface FactionState {
  /** Its traps, at most fifteen. */
  traps?: Trap[];
  treasury: number;
  tithe: number;
  commander?: number;
  election: { state: 'pending' | 'campaign' | 'election'; since: number; candidates: Candidate[] };
  lastAtrophy: number;
  broadcasts: number[];
}

interface Hired {
  serial: number;
  kind: string;
  reactions?: Record<string, Reaction>;
  follow?: number;
  /** Where it was set down, or last told to patrol: it is raised there again, if it no longer stands, when the shard starts. */
  at?: { map: number; x: number; y: number; z: number };
}

interface TownState {
  owner?: string;
  sheriff?: number;
  finance?: number;
  silver: number;
  tax: number;
  taxChanged?: number;
  lastIncome?: number;
  guards: Hired[];
  vendors: Hired[];
}

interface SigilState {
  serial: number;
  /** The monolith it was last on, which is home: the town's at first. */
  last: number;
  /** Whether it is on that monolith now. */
  placed: boolean;
  carrier?: number;
  corrupted?: string;
  corrupting?: string;
  corruptionStart?: number;
  graceStart?: number;
  purificationStart?: number;
  lastStolen?: number;
}

interface Built {
  /** By "town:<town>", "<faction>:<town>", "join:<faction>", "stone:<faction>", "townstone:<town>". */
  things: Record<string, number>;
}

export interface Factions {
  /** The faction someone is in, by its key ("minax", "council", "true", "shadow"). */
  factionOf(who: Being | number): string | undefined;
  /** Whether two are enemies by faction on the factions' map. */
  enemies(viewer: Being, target: Being): boolean;
  /** The same, to be asked of many who see someone at once: undefined if they are nobody's enemy so. */
  enemiesOf(target: Being): ((viewer: Being) => boolean) | undefined;
  rankOf(serial: number): number;
  /** Whether someone carries a town's sigil: they may not be helped out of where they are stuck. */
  carriesSigil(who: Being): boolean;
  inStronghold(spot: Spot): boolean;
  /** Whether a creature is one of the factions' war horses, living or dead. */
  isWarHorse(who: Being): boolean;
  stealSigil(by: Being, sigil: Thing): void;
  /** A town sigil's tooltip: who has corrupted it, and whether it is being corrupted or purified. */
  sigilTooltip(sigil: Thing): { cliloc: number }[];
  generate(): number;
  remove(): number;
}

const random = (n: number): number => Math.floor(Math.random() * n);
/** "This sigil has been corrupted by ...", by the faction that corrupted it. */
const SIGIL_CONTROL: Readonly<Record<string, number>> = {
  minax: 1042252,
  council: 1042253,
  true: 1042254,
  shadow: 1042255,
};
const defOf = (key: string | undefined): FactionDefinition | undefined =>
  FACTIONS.find((f) => f.key === key);
const townDef = (key: string | undefined): TownDefinition | undefined =>
  TOWNS.find((t) => t.key === key);
const signupName = (f: FactionDefinition): string =>
  `The faction signup stone for the ${f.key === 'minax' ? 'Followers of Minax' : f.name}`;
const stoneName = (f: FactionDefinition): string =>
  `The Faction Stone of ${f.key === 'minax' ? 'Minax' : `the ${f.name}`}`;
const within = (
  rects: readonly (readonly [number, number, number, number])[],
  x: number,
  y: number,
): boolean => rects.some(([rx, ry, w, h]) => x >= rx && y >= ry && x < rx + w && y < ry + h);

// ---- the windows --------------------------------------------------------------------------------------

/** The factions' windows: the stones', the offices', and what they ask. One open at a time, each in the place of the one before. */
const FACTION_WINDOW = windowKind(0x6c40, import.meta.url, 'the factions');

const grouped = (n: number): string => n.toLocaleString('en-US');
const signed = (tax: number): string => `${tax > 0 ? '+' : ''}${tax}%`;

/** Facts down a window: each its words muted, and its value beside them. */
const facts = (lines: readonly (readonly [string, string])[]) =>
  grid(
    { columns: ['fit', { share: 1 }], gaps: ['m', 'xs'], width: 'grow' },
    lines.flatMap(([label, value]) => [
      text(label, { tone: 'muted' }),
      text(value, { crop: true, width: 'grow' }),
    ]),
  );

/** A line of a stone's menu: a choice to press, or words where there is none to be had. */
type Line<V> = { value: V; label: string } | { note: string };

/** A menu's lines down a column: each choice a button with its words, each note muted where its button would be. */
function lines<V>(of: readonly (Line<V> | false)[]): Node<V> {
  return column<V>(
    { gap: 's', name: 'menu' },
    of.map(
      (one) =>
        one &&
        ('note' in one
          ? row({ gap: 5, align: 'center' }, blank('pick'), text(one.note, { tone: 'muted' }))
          : button(one.value, { label: one.label })),
    ),
  );
}

/** Joining a faction at its signup stone, asked first. */
export const joinConfirm = (faction: string): Laid<boolean> =>
  confirmDialog({
    title: faction,
    text: `Join the ${faction}?`,
    yes: 'Continue',
    no: 'Cancel',
    kind: FACTION_WINDOW,
  });

/** A crafted thing to imbue with its maker's faction's colour, for silver. */
export interface ImbueView {
  exceptional: boolean;
  cost: number;
  silver: number;
  primary: number;
  secondary: number;
}
export type ImbuePress = 'primary' | 'secondary' | 'cancel';

/** Imbue with Faction properties?: what it costs, the silver carried, and the faction's two colours. */
export function imbueWindow(view: ImbueView): Laid<ImbuePress> {
  return window<ImbuePress>(
    { title: 'Faction imbue', width: 300, kind: FACTION_WINDOW, gap: 'm' },
    text('Imbue with Faction properties?', { wrap: true }),
    facts([
      ['Item quality:', view.exceptional ? 'Exceptional' : 'Average'],
      ['Item Cost:', grouped(view.cost)],
      ['Your Silver:', grouped(view.silver)],
    ]),
    row(
      { gap: 'l', align: 'center' },
      swatch(view.primary, { box: [32, 32] }),
      button<ImbuePress>('primary', { label: 'Primary Color' }),
    ),
    row(
      { gap: 'l', align: 'center' },
      swatch(view.secondary, { box: [32, 32] }),
      button<ImbuePress>('secondary', { label: 'Secondary Color' }),
    ),
    row(
      { justify: 'end', width: 'grow' },
      button<ImbuePress>('cancel', { look: 'cancel', label: 'Cancel' }),
    ),
  );
}

/** A town's stone, as someone sees it: who holds it and its offices, and what they may do there. */
export interface TownStoneView {
  town: string;
  /** The faction that holds it, by name. */
  owner?: string;
  sheriff?: string;
  finance?: string;
  /** Its treasury, to a member of the faction holding it. */
  treasury?: number;
  /** Whether they command the faction holding it: they appoint and fire its officers. */
  commands: boolean;
  isSheriff: boolean;
  isFinance: boolean;
}
export type TownStonePress =
  | 'sheriff'
  | 'finance'
  | 'fire sheriff'
  | 'fire finance'
  | 'sheriff menu'
  | 'finance menu'
  | 'exit';

/** A town's stone: who holds the town, its sheriff and finance minister, and to its commander and officers their offices. */
export function townStoneWindow(view: TownStoneView): Laid<TownStonePress> {
  return window<TownStonePress>(
    { title: view.town, width: 400, kind: FACTION_WINDOW, gap: 'm' },
    text(`Town stone for ${view.town}`),
    text(
      view.owner
        ? `This city is controlled by the ${view.owner}.`
        : 'This city is not controlled by any faction.',
      { wrap: true },
    ),
    facts([
      ['Sheriff:', view.sheriff ?? 'none'],
      ['Finance Minister:', view.finance ?? 'none'],
      ...(view.treasury !== undefined
        ? ([['Treasury:', `${grouped(view.treasury)} silver`]] as const)
        : []),
    ]),
    lines<TownStonePress>([
      view.commands &&
        (view.sheriff === undefined
          ? { value: 'sheriff', label: 'Appoint a sheriff' }
          : { value: 'fire sheriff', label: 'Fire the sheriff' }),
      view.commands &&
        (view.finance === undefined
          ? { value: 'finance', label: 'Appoint a finance minister' }
          : { value: 'fire finance', label: 'Fire the finance minister' }),
      view.isSheriff && { value: 'sheriff menu', label: 'Sheriff' },
      view.isFinance && { value: 'finance menu', label: 'Finance minister' },
    ]),
    row(
      { justify: 'end', width: 'grow' },
      button<TownStonePress>('exit', { look: 'cancel', label: 'Exit' }),
    ),
  );
}

/** What a town's officer may buy for it: each kind, its price, and how many there are of the most. */
export interface HireView {
  kind: string;
  label: string;
  price: number;
  hired: number;
  most: number;
}

/** A table of what may be bought, each with its button. */
const hireTable = <T>(
  rows: readonly HireView[],
  what: string,
  press: (kind: string) => T,
  verb: string,
) =>
  dataTable<HireView, T>({
    columns: [
      { title: what },
      { title: 'Price', width: 'fit', align: 'end' },
      { title: 'Hired', width: 'fit', align: 'end' },
      { width: 'fit' },
    ],
    rows,
    stripes: true,
    cells: (one) => [
      text(one.label, { crop: true, width: 'grow' }),
      text(`${grouped(one.price)} silver`),
      text(`${one.hired}/${one.most}`, { tone: one.hired >= one.most ? 'muted' : 'body' }),
      button<T>(press(one.kind), { look: 'small', label: verb }),
    ],
  });

export type SheriffPress = { hire: string } | 'exit';

/** The sheriff's menu: the town's treasury, and its guards to hire. */
export function sheriffWindow(view: {
  town: string;
  treasury: number;
  guards: readonly HireView[];
}): Laid<SheriffPress> {
  return window<SheriffPress>(
    { title: `Sheriff of ${view.town}`, width: 420, kind: FACTION_WINDOW, gap: 'm' },
    text(`Treasury: ${grouped(view.treasury)} silver`),
    hireTable<SheriffPress>(view.guards, 'Guard', (kind) => ({ hire: kind }), 'Hire'),
    row(
      { justify: 'end', width: 'grow' },
      button<SheriffPress>('exit', { look: 'cancel', label: 'Exit' }),
    ),
  );
}

export type FinancePress = { buy: string } | 'tax' | 'exit';

/** The finance minister's menu: the treasury, its income and upkeep, the tax, and shopkeepers to buy. */
export function financeWindow(view: {
  town: string;
  treasury: number;
  income: number;
  upkeep: number;
  tax: number;
  vendors: readonly HireView[];
}): Laid<FinancePress> {
  return window<FinancePress>(
    { title: `Finance Minister of ${view.town}`, width: 440, kind: FACTION_WINDOW, gap: 'm' },
    facts([
      ['Treasury:', `${grouped(view.treasury)} silver`],
      ['Daily income:', grouped(view.income)],
      ['Upkeep:', grouped(view.upkeep)],
      ['Net:', grouped(view.income - view.upkeep)],
      ['Tax:', signed(view.tax)],
    ]),
    button<FinancePress>('tax', { label: 'Change prices' }),
    hireTable<FinancePress>(view.vendors, 'Shopkeeper', (kind) => ({ buy: kind }), 'Buy'),
    row(
      { justify: 'end', width: 'grow' },
      button<FinancePress>('exit', { look: 'cancel', label: 'Exit' }),
    ),
  );
}

/** The town's prices, changed by its finance minister: each tax, the one in force lit. */
export function taxWindow(now: number): Laid<number | 'cancel'> {
  return window<number | 'cancel'>(
    { title: 'Change prices', width: 220, kind: FACTION_WINDOW, gap: 'm' },
    menu<number | 'cancel'>({
      items: TAXES.map((tax) => ({ value: tax, label: signed(tax) })),
      now,
    }),
    row(
      { justify: 'end', width: 'grow' },
      button<number | 'cancel'>('cancel', { look: 'cancel', label: 'Cancel' }),
    ),
  );
}

/** A faction's stone, as one of its members sees it. */
export interface FactionStoneView {
  title: string;
  faction: string;
  leader: string;
  tithe: number;
  /** Whether they have a merchant title declared. */
  merchant: boolean;
  /** Whether they may use the commander's options. */
  commander: boolean;
}
export type FactionStonePress =
  'cities' | 'statistics' | 'merchant' | 'unmerchant' | 'vote' | 'commander' | 'leave' | 'exit';

/** The faction stone's menu: who leads, the tithe, and the faction's business. */
export function factionStoneWindow(view: FactionStoneView): Laid<FactionStonePress> {
  return window<FactionStonePress>(
    { title: view.title, width: 440, kind: FACTION_WINDOW, gap: 'm' },
    text(view.faction),
    facts([
      ['Led By:', view.leader],
      ['Tithe rate:', `${view.tithe}%`],
    ]),
    lines<FactionStonePress>([
      { value: 'cities', label: 'City status' },
      { value: 'statistics', label: 'Statistics' },
      view.merchant
        ? { value: 'unmerchant', label: 'Undeclare faction merchant' }
        : { value: 'merchant', label: 'Declare faction merchant' },
      { value: 'vote', label: 'Vote for leadership' },
      view.commander
        ? { value: 'commander', label: 'Commander options' }
        : { note: 'Commander options' },
      { value: 'leave', label: 'Leave this faction' },
    ]),
    row(
      { justify: 'end', width: 'grow' },
      button<FactionStonePress>('exit', { look: 'cancel', label: 'Exit' }),
    ),
  );
}

/** Leaving the faction, asked first. */
export const leaveConfirm = (): Laid<boolean> =>
  confirmDialog({
    title: 'Leave this faction?',
    text: 'Are you sure you want to leave this faction?',
    yes: 'Continue',
    no: 'Cancel',
    kind: FACTION_WINDOW,
  });

export type ListPress = 'back' | { page: number };
const LIST_PAGE = 12;

/** Lines of the stone's over pages (the cities, one's statistics), and the way back. */
export function factionList(title: string, of: readonly string[], page: number): Laid<ListPress> {
  return window<ListPress>(
    { title, width: 380, kind: FACTION_WINDOW, gap: 'm' },
    list<string, ListPress>({
      items: of,
      page,
      perPage: LIST_PAGE,
      gap: 's',
      pager: { turn: (to) => ({ page: to }) },
      row: (line) => text(line, { crop: true, width: 'grow' }),
    }),
    row(
      { justify: 'end', width: 'grow' },
      button<ListPress>('back', { look: 'back', label: 'Back' }),
    ),
  );
}

export type MerchantPress = { title: string } | 'back';

/** The merchant titles one may take, by their crafts, the one shown lit. */
export function merchantWindow(titles: readonly string[], now?: string): Laid<MerchantPress> {
  return window<MerchantPress>(
    { title: 'Merchant options', width: 300, kind: FACTION_WINDOW, gap: 'm' },
    text('Select the title you wish to display', { wrap: true }),
    titles.length > 0
      ? menu<MerchantPress>({
          items: titles.map((title) => ({ value: { title }, label: title })),
          ...(now !== undefined ? { now: { title: now } } : {}),
        })
      : text('No craft of yours is high enough for a merchant title.', {
          tone: 'muted',
          wrap: true,
        }),
    row(
      { justify: 'end', width: 'grow' },
      button<MerchantPress>('back', { look: 'back', label: 'Back' }),
    ),
  );
}

/** The commander's options: the tithe, the silver in the treasury, and the towns to send it to. */
export interface CommanderView {
  tithe: number;
  treasury: number;
  /** The towns the faction holds that may be sent silver, when the treasury has enough. */
  towns: readonly { key: string; name: string }[];
}
export type CommanderPress = 'tithe' | 'back' | { to: string };

export function commanderWindow(view: CommanderView): Laid<CommanderPress> {
  return window<CommanderPress>(
    { title: 'Commander options', width: 420, kind: FACTION_WINDOW, gap: 'm' },
    facts([
      ['Tithe rate:', `${view.tithe}%`],
      ['Silver available:', grouped(view.treasury)],
    ]),
    button<CommanderPress>('tithe', { label: 'Change tithe rate' }),
    view.towns.map((town) =>
      button<CommanderPress>(
        { to: town.key },
        { label: `Transfer ${grouped(TRANSFER)} silver to ${town.name}` },
      ),
    ),
    row(
      { justify: 'end', width: 'grow' },
      button<CommanderPress>('back', { look: 'back', label: 'Back' }),
    ),
  );
}

/** The commander's election as a member sees it, by its stage. */
export type ElectionView =
  | { stage: 'pending'; hours: number }
  | {
      stage: 'campaign';
      candidates: readonly string[];
      /** Whether they stand, or may stand. */
      standing: boolean;
      mayRun: boolean;
    }
  | {
      stage: 'election';
      candidates: readonly { serial: number; name: string }[];
      /** Whether they may vote: a member whose account has not voted. */
      mayVote: boolean;
    };
export type ElectionPress = 'run' | 'withdraw' | 'back' | { vote: number };

/** Faction Commander Election: when the next campaign begins, who stands, or the ballot. */
export function electionWindow(view: ElectionView): Laid<ElectionPress> {
  return window<ElectionPress>(
    { title: 'Faction commander election', width: 420, kind: FACTION_WINDOW, gap: 'm' },
    view.stage === 'pending' &&
      text(`The next election campaign begins in ${view.hours} hours.`, { wrap: true }),
    view.stage === 'campaign' && [
      text('Campaigning for the Faction Commander election is under way.', { wrap: true }),
      view.candidates.map((name) => text(name, { crop: true, width: 'grow' })),
      view.standing
        ? button<ElectionPress>('withdraw', { label: 'Withdraw from the election' })
        : view.mayRun && button<ElectionPress>('run', { label: 'Run for office' }),
    ],
    view.stage === 'election' && [
      text('Cast your vote for Faction Commander.', { wrap: true }),
      view.candidates.map((one) =>
        view.mayVote
          ? button<ElectionPress>({ vote: one.serial }, { label: one.name })
          : text(one.name, { crop: true, width: 'grow' }),
      ),
    ],
    row(
      { justify: 'end', width: 'grow' },
      button<ElectionPress>('back', { look: 'back', label: 'Back' }),
    ),
  );
}

/** A faction war horse bought from a faction's shopkeeper, its price asked first. */
export const warHorseConfirm = (silver: number, gold: number): Laid<boolean> =>
  confirmDialog({
    title: 'Purchase a Faction War Horse',
    text: `It costs ${grouped(silver)} silver and ${grouped(gold)} gold.`,
    yes: 'Continue',
    no: 'Cancel',
    kind: FACTION_WINDOW,
  });

/** What the tithe's number picker asks. */
const TITHE_TITLE = 'Select the % for the new tithe rate';

/** The commander's message to the faction, asked to be typed. */
const MESSAGE = { title: 'Faction message', text: 'Enter Faction Message', kind: FACTION_WINDOW };

const SHADOW = FACTIONS.find((one) => one.key === 'shadow') ?? FACTIONS[0]!;
const hired = (types: typeof GUARD_TYPES, kinds: readonly string[]): HireView[] =>
  kinds.map((kind, i) => {
    const type = types[kind]!;
    return { kind, label: type.label, price: type.price, hired: i * 3, most: type.most };
  });
previews(
  'faction signup',
  {
    join: () => joinConfirm(SHADOW.name),
    imbue: () =>
      imbueWindow({
        exceptional: true,
        cost: 1000,
        silver: 2450,
        primary: SHADOW.primary,
        secondary: SHADOW.secondary,
      }),
    'a war horse': () => warHorseConfirm(500, 3000),
  },
  {
    description:
      "Joining a faction at its signup stone; a thing imbued with the faction's colour; a war horse bought.",
    file: import.meta.url,
  },
);
const BRITAIN_STONE: TownStoneView = {
  town: 'Britain',
  owner: SHADOW.name,
  sheriff: sample.name(2),
  treasury: 24_500,
  commands: true,
  isSheriff: false,
  isFinance: false,
};
previews(
  'faction town stone',
  {
    'to its commander': () => townStoneWindow(BRITAIN_STONE),
    'to its sheriff': {
      draw: () => townStoneWindow({ ...BRITAIN_STONE, commands: false, isSheriff: true }),
      leads: { 'sheriff menu': { window: 'faction town office', preview: 'the sheriff' } },
    },
    'to its finance minister': {
      draw: () =>
        townStoneWindow({
          ...BRITAIN_STONE,
          commands: false,
          finance: sample.name(5),
          isFinance: true,
        }),
      leads: { 'finance menu': { window: 'faction town office', preview: 'the finance minister' } },
    },
    'held by nobody': () =>
      townStoneWindow({ town: 'Moonglow', commands: false, isSheriff: false, isFinance: false }),
  },
  {
    description: "A town's faction stone: who holds the town, its officers, and their offices.",
    file: import.meta.url,
  },
);
previews(
  'faction town office',
  {
    'the sheriff': () =>
      sheriffWindow({
        town: 'Britain',
        treasury: 24_500,
        guards: hired(GUARD_TYPES, ['faction henchman', 'faction mercenary', ...SHADOW.guards]),
      }),
    'the finance minister': {
      draw: () =>
        financeWindow({
          town: 'Britain',
          treasury: 24_500,
          income: 11_000,
          upkeep: 4_500,
          tax: 10,
          vendors: hired(VENDOR_TYPES, Object.keys(VENDOR_TYPES)),
        }),
      leads: { tax: 'prices' },
    },
    prices: () => taxWindow(0),
  },
  {
    description:
      "A faction town's sheriff and finance minister: guards and shopkeepers bought, and the prices.",
    file: import.meta.url,
  },
);
const STONE: FactionStoneView = {
  title: stoneName(SHADOW),
  faction: SHADOW.name.toUpperCase(),
  leader: sample.name(7),
  tithe: 20,
  merchant: false,
  commander: true,
};
previews(
  'faction stone',
  {
    'its commander': {
      draw: () => factionStoneWindow(STONE),
      leads: {
        cities: { window: 'faction list', preview: 'city status' },
        statistics: { window: 'faction list', preview: 'statistics' },
        merchant: { window: 'faction merchant', preview: 'three crafts' },
        vote: { window: 'faction election', preview: 'campaigning' },
        commander: { window: 'faction commander', preview: 'with silver to send' },
        leave: { window: 'faction leave', preview: 'asked' },
      },
    },
    'a merchant': () =>
      factionStoneWindow({ ...STONE, leader: 'Nobody', merchant: true, commander: false }),
  },
  { description: "A faction's stone, used by its members.", file: import.meta.url },
);
previews(
  'faction list',
  {
    'city status': () =>
      factionList(
        'City status',
        TOWNS.map((town, i) => `${town.name}: ${i % 3 === 0 ? SHADOW.name : 'Neutral'}`),
        0,
      ),
    statistics: () =>
      factionList('Statistics', ['Name: Lord Blackthorne', 'score: 42', 'Rank: 6'], 0),
  },
  {
    description: "A faction stone's lists: the towns' holders, and one's own standing.",
    file: import.meta.url,
  },
);
previews(
  'faction merchant',
  {
    'three crafts': () => merchantWindow(['Scribe', 'Tinker', 'Blacksmith'], 'Tinker'),
    'no craft high enough': () => merchantWindow([]),
  },
  { description: 'The merchant titles a faction member may show.', file: import.meta.url },
);
previews(
  'faction commander',
  {
    'with silver to send': {
      draw: () =>
        commanderWindow({
          tithe: 20,
          treasury: 32_000,
          towns: [
            { key: 'britain', name: 'Britain' },
            { key: 'moonglow', name: 'Moonglow' },
          ],
        }),
      leads: { tithe: { window: 'faction tithe', preview: 'at twenty' } },
    },
    'too little silver': () => commanderWindow({ tithe: 0, treasury: 4_000, towns: [] }),
  },
  {
    description: "A faction commander's options: the tithe, and silver for its towns.",
    file: import.meta.url,
  },
);
previews(
  'faction tithe',
  {
    'at twenty': () =>
      numberSheet(
        {
          value: 20,
          min: 0,
          max: 100,
          step: 10,
          title: TITHE_TITLE,
          kind: FACTION_WINDOW,
          theme: defaultTheme(),
        },
        20,
        { min: 0, max: 100 },
      ),
  },
  { description: "The tithe of a faction's awards set by its commander.", file: import.meta.url },
);
const NOMINEES = sample.names(4);
previews(
  'faction election',
  {
    'between campaigns': () => electionWindow({ stage: 'pending', hours: 61 }),
    campaigning: () =>
      electionWindow({ stage: 'campaign', candidates: NOMINEES, standing: false, mayRun: true }),
    standing: () =>
      electionWindow({ stage: 'campaign', candidates: NOMINEES, standing: true, mayRun: false }),
    voting: () =>
      electionWindow({
        stage: 'election',
        candidates: NOMINEES.map((name, i) => ({ serial: i + 1, name })),
        mayVote: true,
      }),
    'voted already': () =>
      electionWindow({
        stage: 'election',
        candidates: NOMINEES.map((name, i) => ({ serial: i + 1, name })),
        mayVote: false,
      }),
  },
  { description: "A faction's election of its commander, at its stone.", file: import.meta.url },
);
previews(
  'faction leave',
  { asked: () => leaveConfirm() },
  { description: 'Leaving a faction, at its stone.', file: import.meta.url },
);
previews(
  'faction message',
  { asked: () => askSheet(MESSAGE) },
  {
    description: 'The message a faction commander sends the faction ("message faction").',
    file: import.meta.url,
  },
);

export default system(
  'factions',
  ({
    engine,
    shard,
    store,
    provide,
    use,
    every,
    after,
    command,
    forbid,
    adjust,
    nameAs,
    on,
    onArrive,
    onDeath,
    onLogin,
    onLogout,
    onSpeech,
  }) => {
    // ---- the store ------------------------------------------------------------

    const member = (serial: number): Member | undefined => store.get<Member>(`member:${serial}`);
    const saveMember = (serial: number, m: Member): void => store.set(`member:${serial}`, m);
    const memberSerials = (faction?: string): number[] =>
      store
        .keys()
        .filter((key) => key.startsWith('member:'))
        .map((key) => Number(key.slice(7)))
        .filter((serial) => !faction || member(serial)?.faction === faction);
    const fstate = (key: string): FactionState =>
      store.get<FactionState>(`faction:${key}`) ?? {
        treasury: 0,
        // Half of all silver earned goes to the treasury until a commander says otherwise.
        tithe: 50,
        election: { state: 'pending', since: Date.now(), candidates: [] },
        lastAtrophy: Date.now(),
        broadcasts: [],
      };
    const saveF = (key: string, s: FactionState): void => store.set(`faction:${key}`, s);
    const tstate = (key: string): TownState =>
      store.get<TownState>(`town:${key}`) ?? { silver: 0, tax: 0, guards: [], vendors: [] };
    const saveT = (key: string, s: TownState): void => store.set(`town:${key}`, s);
    const sstate = (town: string): SigilState | undefined => store.get<SigilState>(`sigil:${town}`);
    const saveS = (town: string, s: SigilState): void => store.set(`sigil:${town}`, s);
    const built = (): Built | undefined => store.get<Built>('built');
    const sameKind = (a: string, b: string): boolean => a.replace(/ /g, '') === b.replace(/ /g, '');
    /** A hired guard or shopkeeper, if it still stands: its serial may be another's after a restart. */
    const standing = (hired: Hired): Being | undefined => {
      const who = shard.being(hired.serial);
      return who && !who.isPlayer && sameKind(who.kind, hired.kind) ? who : undefined;
    };

    /** A member's faction; a member's pet or summoned creature is of its master's. */
    const memberFaction = (who: Being | number): string | undefined => {
      const m = member(typeof who === 'number' ? who : who.serial);
      if (m) return m.faction;
      const being = typeof who === 'number' ? shard.being(who) : who;
      return being && !being.isPlayer && being.masterSerial !== undefined
        ? member(being.masterSerial)?.faction
        : undefined;
    };
    /** Whose side someone is on: a member's faction, their creatures' too, and a town's guard's, whoever holds the town. */
    const factionOf = (who: Being | number): string | undefined =>
      memberFaction(who) ?? guardFaction(typeof who === 'number' ? who : who.serial);
    /** A town's guard serves whoever holds the town. */
    const guardFaction = (serial: number): string | undefined => {
      for (const town of TOWNS) {
        const t = tstate(town.key);
        if (t.owner && t.guards.some((g) => g.serial === serial)) return t.owner;
      }
      return undefined;
    };
    const sigilGrace = (): number =>
      engine.era.atLeast('se') ? SIGIL_GRACE.se : SIGIL_GRACE.before;
    const corruptionPeriod = (): number =>
      engine.era.atLeast('se') ? CORRUPTION.se : CORRUPTION.before;
    const strongholdOf = (f: FactionDefinition): Stronghold =>
      f.movedFrom && !engine.era.atLeast(f.movedFrom.until) ? f.movedFrom.stronghold : f.stronghold;
    const nameOf = (serial: number | undefined): string =>
      serial === undefined ? 'Nobody' : (shard.nameOf(serial) ?? member(serial)?.name ?? 'someone');
    const tellFaction = (faction: string, cliloc: number, args?: string): void => {
      for (const who of shard.players())
        if (member(who.serial)?.faction === faction)
          who.tellCliloc(cliloc, undefined, args !== undefined ? { args } : undefined);
    };
    const sayFaction = (faction: string, text: string): void => {
      for (const who of shard.players())
        if (member(who.serial)?.faction === faction) who.tell(text);
    };

    // ---- rank ---------------------------------------------------------------------

    function rankOf(serial: number): number {
      const m = member(serial);
      if (!m || m.points <= 0) return 1;
      const positive = memberSerials(m.faction)
        .map((s) => [s, member(s)!.points] as const)
        .filter(([, p]) => p > 0)
        .sort((a, b) => b[1] - a[1]);
      const index = positive.findIndex(([s]) => s === serial);
      const permille =
        positive.length === 1
          ? 1000
          : Math.trunc(((positive.length - index) * 1000) / positive.length);
      return RANKS.find(([, above]) => permille >= above)?.[0] ?? 1;
    }
    /** How many faction items one may wear: their rank's number, and nine for the commander. */
    const wearableOf = (serial: number): number => {
      const m = member(serial);
      if (m && fstate(m.faction).commander === serial) return 9;
      return RANKS.find(([rank]) => rank === rankOf(serial))?.[2] ?? 4;
    };
    const titleOf = (serial: number): string => {
      const f = defOf(member(serial)?.faction);
      if (!f) return '';
      const rank = rankOf(serial);
      const index = rank === 10 ? 0 : rank === 9 ? 1 : rank >= 7 ? 2 : rank >= 4 ? 3 : 4;
      return f.titles[index]![1];
    };

    // On Felucca each member's standing shows over their name, in their faction's colour.
    nameAs((who) => {
      const m = member(who.serial);
      const f = defOf(m?.faction);
      if (!m || !f || !who.isPlayer || who.map !== FACET) return undefined;
      const town = TOWNS.find((t) => tstate(t.key).sheriff === who.serial);
      const finance = TOWNS.find((t) => tstate(t.key).finance === who.serial);
      const female = who.female;
      if (fstate(f.key).commander === who.serial)
        return { above: `(Commanding ${female ? 'Lady' : 'Lord'} of the ${f.name})` };
      if (town) return { above: `(The Sheriff of ${town.name}, ${f.name})` };
      if (finance) return { above: `(The Finance Minister of ${finance.name}, ${f.name})` };
      return { above: `(${m.merchant ?? titleOf(who.serial)}, ${f.name})` };
    });

    // ---- who stands how to whom ---------------------------------------------------

    /** Whether each who looks is an enemy of someone; nothing for one who is nobody's enemy by faction. */
    function enemiesOf(target: Being): ((viewer: Being) => boolean) | undefined {
      const theirs = target.map === FACET ? factionOf(target) : undefined;
      if (theirs === undefined) return undefined;
      return (viewer) => {
        const ours = viewer.map === FACET ? factionOf(viewer) : undefined;
        return ours !== undefined && ours !== theirs;
      };
    }
    const enemies = (viewer: Being, target: Being): boolean => enemiesOf(target)?.(viewer) ?? false;

    // Nobody but a member of the same faction helps a faction's member, or a member's creature:
    // anywhere before Mondain's Legacy, and on Felucca from it on.
    forbid('help', (by, target) => {
      if (by.isStaff || target.isStaff || by.is(target)) return undefined;
      if (engine.era.atLeast('ml') && by.map !== FACET) return undefined;
      const theirs = memberFaction(target);
      if (theirs === undefined || memberFaction(by) === theirs) return undefined;
      return { cliloc: 1001017 }; // You cannot perform beneficial acts on your target.
    });

    const inStronghold = (spot: Spot): boolean =>
      (spot.map ?? 0) === FACET &&
      FACTIONS.some((f) => within(strongholdOf(f).area, spot.x, spot.y));
    // Only members of a faction (and their creatures), and staff, may go into a stronghold.
    forbid('step', (who, to) => {
      if (who.isStaff || factionOf(who) || who.map !== FACET) return undefined;
      if (!inStronghold({ ...to, map: who.map }) || inStronghold(who)) return undefined;
      if (who.isPlayer) who.tellCliloc(1061637); // You are not allowed to access this.
      return true;
    });

    // ---- joining and leaving ------------------------------------------------------

    const guilds = ():
      | {
          guildOf(who: Being): { id: string } | undefined;
          details(
            id: string,
          ):
            | { leader: number; members: number[]; type: string; atWar: boolean; alliance?: string }
            | undefined;
          dismiss(serial: number, id: string, cliloc?: number): void;
        }
      | undefined => use('guilds');
    const isYoung = (who: Being): boolean =>
      use<{ isYoung(who: Being): boolean }>('young')?.isYoung(who) === true;
    const accountHasFaction = (who: Being): boolean => {
      if (!who.account) return false;
      return engine
        .charactersOf(who.account)
        .some((serial) => serial !== who.serial && member(serial) !== undefined);
    };

    /** Whether an account has been barred from the factions by staff ("[factions ban"). */
    const banned = (account: string | undefined): boolean =>
      account !== undefined && store.get(`banned:${account.toLowerCase()}`) !== undefined;

    function useJoinStone(stone: Thing, by: Being): void {
      const f = defOf(String(stone.data['faction'] ?? ''));
      if (!f) return;
      if (!stone.spot || stone.map !== by.map || by.distanceTo(stone.spot) > RANGE)
        return by.tellCliloc(1019045); // I can't reach that.
      if (factionOf(by) || !by.isPlayer) return;
      joinConfirm(f.name).showThen(by, (answer) => {
        if (answer?.pressed === true) joinAccepted(by, f);
      });
    }

    function joinAccepted(by: Being, f: FactionDefinition): void {
      if (factionOf(by)) return;
      if (isYoung(by)) return by.tellCliloc(1010104); // You cannot join a faction as a young player
      if (accountHasFaction(by)) return by.tellCliloc(1005059); // You cannot join a faction because you already declared your allegiance with another character
      if (banned(by.account)) return by.tellCliloc(1005052); // You are currently banned from the faction system
      const g = guilds();
      const mine = g?.guildOf(by);
      const guild = mine ? g?.details(mine.id) : undefined;
      if (guild && guild.leader !== by.serial) return by.tellCliloc(1005057); // You cannot join a faction because you are in a guild and not the guildmaster
      // From Samurai Empire on, the new guilds may join at war, but not in an alliance.
      const newGuilds = engine.era.atLeast('se');
      if (guild && !newGuilds && guild.type !== 'standard') return by.tellCliloc(1042161); // You cannot join a faction because your guild is an Order or Chaos type.
      if (guild?.atWar && !newGuilds) return by.tellCliloc(1005056); // You cannot join a faction with active Wars
      if (guild?.alliance !== undefined && newGuilds) return by.tellCliloc(1080454); // Your guild cannot join a faction while in an alliance with non-factioned guilds.
      const incoming = guild ? guild.members.length : 1;
      if (!stable(f.key, incoming)) return by.tellCliloc(1018031); // In the interest of faction stability, this faction declines to accept new members for now.
      if (!guild || !mine) {
        join(by, f);
        return by.tellCliloc(1005058); // You have joined the faction
      }
      for (const serial of guild.members) {
        const who = shard.being(serial);
        if (who) joinGuilded(who, f, mine.id);
      }
    }

    /** A guild's member brought into the faction its leader joined, or put out of the guild if they may not be. */
    function joinGuilded(who: Being, f: FactionDefinition, guild: string): void {
      // One already of a faction is not switched to another: they leave the guild.
      const already = member(who.serial);
      if (already) {
        if (already.faction !== f.key) guilds()?.dismiss(who.serial, guild, 1005281); // You have been kicked out of your guild due to factional overlap
        return;
      }
      if (isYoung(who)) return void guilds()?.dismiss(who.serial, guild, 1042283); // You have been kicked out of your guild!  Young players may not remain in a guild which is allied with a faction.
      if (accountHasFaction(who)) return void guilds()?.dismiss(who.serial, guild, 1005281); // You have been kicked out of your guild due to factional overlap
      if (banned(who.account)) return void guilds()?.dismiss(who.serial, guild, 1005052); // You are currently banned from the faction system
      join(who, f);
      who.tellCliloc(1042756, undefined, { args: f.name }); // You are now joining a faction:
    }

    /** A guild's member who was away when its leader brought it into a faction is brought in as they come back. */
    function joinWithGuild(who: Being): void {
      // Not one put out of the faction (by staff, or the guild's quitting): only joining again brings them back.
      if (member(who.serial) || store.get(`removed:${who.serial}`) !== undefined) return;
      const g = guilds();
      const mine = g?.guildOf(who);
      const guild = mine ? g?.details(mine.id) : undefined;
      if (!mine || !guild || guild.leader === who.serial) return;
      const leader = member(guild.leader);
      const f = defOf(leader?.faction);
      if (!leader || !f || leader.leaving !== undefined) return;
      joinGuilded(who, f, mine.id);
    }

    /** The stability rule: while any faction has over two hundred members, none may grow to more than three times the smallest. */
    function stable(faction: string, incoming: number): boolean {
      const sizes = FACTIONS.map((f) => memberSerials(f.key).length);
      if (!sizes.some((size) => size > STABILITY_ACTIVATION)) return true;
      const smallest = Math.min(...sizes);
      return ((memberSerials(faction).length + incoming) * 100) / 300 <= smallest;
    }

    function join(who: Being, f: FactionDefinition): void {
      store.delete(`removed:${who.serial}`);
      saveMember(who.serial, {
        faction: f.key,
        name: who.name,
        ...(who.account ? { account: who.account } : {}),
        points: 0,
        joined: Date.now(),
      });
      const robe = who.give('faction robe', 1);
      if (robe) {
        robe.setHue(f.primary);
        robe.set('faction', f.key);
        who.tellCliloc(1010374); // You have been granted a robe which signifies your faction
      }
      who.effect(0x373a, { speed: 10, duration: 30 });
      who.sound(0x209);
      who.showAfresh();
      engine.announce('faction.joined', { ...engine.describe(who), faction: f.name });
    }

    function beginLeaving(by: Being): void {
      const m = member(by.serial);
      if (!m) return;
      const g = guilds();
      const mine = g?.guildOf(by);
      const guild = mine ? g?.details(mine.id) : undefined;
      if (guild && guild.leader !== by.serial) return by.tellCliloc(1005061); // You cannot quit the faction because you are not the guild master
      const now = Date.now();
      if (!guild) {
        saveMember(by.serial, { ...m, leaving: now });
        return by.tellCliloc(1005065); // You will be removed from the faction in 3 days
      }
      for (const serial of guild.members) {
        const mm = member(serial);
        if (!mm) continue;
        saveMember(serial, { ...mm, leaving: now });
        shard.being(serial)?.tellCliloc(1005060); // Your guild is now quitting the faction.
      }
      by.tellCliloc(1042285); // Your guild is now quitting the faction.
    }

    /** At login (and while in the game), whoever has been quitting for three days is out. */
    function checkLeaving(who: Being): void {
      const m = member(who.serial);
      if (!m?.leaving || Date.now() < m.leaving + LEAVE_PERIOD) return;
      removeMember(who.serial);
      who.tellCliloc(1005163); // You have now quit your faction
    }

    function removeMember(serial: number): void {
      const m = member(serial);
      if (!m) return;
      // What they carry of the sigils goes home.
      for (const town of TOWNS) if (sstate(town.key)?.carrier === serial) returnHome(town.key);
      // Their offices.
      const f = fstate(m.faction);
      if (f.commander === serial) delete f.commander;
      f.election.candidates = f.election.candidates.filter((c) => c.serial !== serial);
      // A vote cast in the election now being held leaves with them.
      if (f.election.state === 'election' && m.account !== undefined)
        for (const c of f.election.candidates) c.votes = c.votes.filter((a) => a !== m.account);
      saveF(m.faction, f);
      for (const town of TOWNS) {
        const t = tstate(town.key);
        if (t.sheriff === serial || t.finance === serial)
          saveT(town.key, {
            ...t,
            ...(t.sheriff === serial ? { sheriff: undefined } : {}),
            ...(t.finance === serial ? { finance: undefined } : {}),
          });
      }
      store.delete(`member:${serial}`);
      // Not brought back in with their guild as they next come into the game (joinWithGuild).
      store.set(`removed:${serial}`, true);
      // Their kill points go one at a time to the active members of every faction who have any.
      if (m.points > 0)
        distribute(
          m.points,
          memberSerials().filter((s) => {
            const one = member(s);
            return one?.active === true && one.points > 0;
          }),
        );
      const who = shard.being(serial);
      if (who) {
        // Faction items are only for members to wear: what they wear of them goes into the pack, kept.
        const pack = who.pack;
        if (pack)
          for (const { thing } of who.worn())
            if (factionTag(thing) !== undefined) thing.putIn(pack);
        who.showAfresh();
      }
      engine.announce('faction.left', {
        serial,
        name: m.name,
        faction: defOf(m.faction)?.name ?? m.faction,
      });
    }

    function distribute(points: number, among: number[]): void {
      if (among.length === 0) return;
      for (let i = 0; i < points; i++) {
        const serial = among[random(among.length)]!;
        const m = member(serial);
        if (m) saveMember(serial, { ...m, points: m.points + 1 });
      }
    }

    const deepContents = (container: Thing | undefined): Thing[] => {
      if (!container) return [];
      const out: Thing[] = [];
      for (const thing of container.contents()) {
        out.push(thing);
        if (thing.isContainer) out.push(...deepContents(thing));
      }
      return out;
    };
    const silverOf = (who: Being): number =>
      deepContents(who.pack)
        .filter((t) => t.kind === 'silver')
        .reduce((sum, t) => sum + t.amount, 0);
    function paySilver(who: Being, amount: number): boolean {
      if (silverOf(who) < amount) return false;
      let left = amount;
      for (const pile of deepContents(who.pack).filter((t) => t.kind === 'silver')) {
        const take = Math.min(left, pile.amount);
        pile.consume(take);
        left -= take;
        if (left <= 0) break;
      }
      return true;
    }
    /** Silver earned: the faction's tithe of it to the treasury, the rest to the pack. */
    function awardSilver(who: Being, faction: string, silver: number): number {
      if (silver <= 0) return 0;
      const f = fstate(faction);
      const tithed = Math.trunc((silver * f.tithe) / 100);
      saveF(faction, { ...f, treasury: f.treasury + tithed });
      const left = silver - tithed;
      if (left > 0) who.give('silver', left);
      return left;
    }

    // ---- deaths ---------------------------------------------------------------------

    onDeath((victim, by) => {
      // A sigil goes with its carrier's death.
      for (const town of TOWNS)
        if (sstate(town.key)?.carrier === victim.serial) carrierDied(town.key, victim, by);
      const killer = by?.master ?? by;
      if (!killer || !killer.isPlayer) return;
      const killerState = member(killer.serial);
      if (!killerState) return;
      if (!victim.isPlayer) {
        // A creature sworn to a faction (a town's guard), not a member's pet.
        const theirs = guardFaction(victim.serial);
        if (
          victim.map === FACET &&
          theirs &&
          theirs !== killerState.faction &&
          !victim.noKillAwards
        ) {
          const silver = awardSilver(killer, killerState.faction, 30);
          if (silver > 0)
            killer.tellCliloc(1042748, undefined, { args: silver.toLocaleString('en-US') }); // Thou hast earned ~1_AMOUNT~ silver for vanquishing the vile creature.
        }
        return;
      }
      const victimState = member(victim.serial);
      if (!victimState) return;
      if (killer.is(victim) || killerState.faction !== victimState.faction) skillLoss(victim);
      if (killerState.faction === victimState.faction) return;
      const credited = Object.fromEntries(
        Object.entries(victimState.credited ?? {}).filter(
          ([, at]) => Date.now() - at < CREDIT_PERIOD,
        ),
      );
      if (victimState.points <= -6) {
        killer.tellCliloc(501693); // This victim is not worth enough to get kill points from.
        // Ethics (game/features/ethics/index.ts): life force still goes from one ethic's follower to the other's, as their silver could be given; and that counts as given.
        if (
          credited[String(killer.serial)] === undefined &&
          use<{ factionKill(killer: Being, victim: Being): boolean }>('ethics')?.factionKill(
            killer,
            victim,
          )
        ) {
          saveMember(victim.serial, {
            ...victimState,
            credited: { ...credited, [String(killer.serial)]: Date.now() },
          });
        }
        return;
      }
      const award = Math.min(40, Math.max(1, Math.trunc(victimState.points / 10)));
      if (credited[String(killer.serial)] !== undefined) {
        saveMember(victim.serial, { ...victimState, credited });
        return killer.tellCliloc(1042231); // You have recently defeated this enemy and thus their death brings you no honor.
      }
      let killerNow = member(killer.serial)!;
      let victimNow: Member = { ...victimState, credited };
      if (victimState.points > 0) {
        victimNow.active = true;
        if (random(3) < 1) killerNow = { ...killerNow, active: true };
        saveMember(killer.serial, killerNow);
        const silver = awardSilver(killer, killerState.faction, award * 40);
        if (silver > 0)
          killer.tellCliloc(1042736, undefined, {
            args: `${silver.toLocaleString('en-US')} silver\t${victim.name}`,
          }); // You have earned ~1_SILVER_AMOUNT~ pieces for vanquishing ~2_PLAYER_NAME~!
        killerNow = member(killer.serial)!;
      }
      victimNow = {
        ...victimNow,
        points: victimNow.points - award,
        credited: { ...credited, [String(killer.serial)]: Date.now() },
      };
      saveMember(victim.serial, victimNow);
      saveMember(killer.serial, { ...killerNow, points: killerNow.points + award });
      const offset = award !== 1 ? 0 : 2;
      const args = `${award}\t${victim.name}\t${killer.name}`;
      killer.tellCliloc(1042737 + offset, undefined, { args }); // Thou hast been honored with ~1_KILL_POINTS~ kill point(s) for vanquishing ~2_DEAD_PLAYER~!
      victim.tellCliloc(1042738 + offset, undefined, { args }); // Thou has lost ~1_KILL_POINTS~ kill point(s) to ~3_ATTACKER_NAME~ for being vanquished!
      // Ethics (game/features/ethics/index.ts): and life force, from one ethic's follower to the other's.
      use<{ factionKill(killer: Being, victim: Being): boolean }>('ethics')?.factionKill(
        killer,
        victim,
      );
    });

    // Skill loss: until when each is in it, by the game's clock, kept in the store so that it holds
    // over a restart (the game's clock runs on across one); what it takes off is put on again as
    // they come back into the game, and its end is looked for every few seconds.
    const lossKey = (serial: number): string => `skillLoss:${serial}`;
    const lossUntil = (serial: number): number | undefined => store.get<number>(lossKey(serial));
    const inSkillLoss = (who: Being | number): boolean =>
      (lossUntil(typeof who === 'number' ? who : who.serial) ?? 0) > engine.now();
    /** A third of every skill's base taken (what is trained, not what items and spells add). */
    function loseSkills(who: Being): void {
      for (const name of engine.skillNames()) {
        const points = who.baseSkill(name);
        if (points > 0) who.setSkillMod(`faction loss: ${name}`, name, -points / 3);
      }
    }
    function endSkillLoss(serial: number): void {
      store.delete(lossKey(serial));
      const now = shard.being(serial);
      if (now)
        for (const name of engine.skillNames())
          now.setSkillMod(`faction loss: ${name}`, name, undefined);
    }
    function skillLoss(who: Being): void {
      if (inSkillLoss(who)) return;
      const seconds = engine.era.atLeast('sa') ? SKILL_LOSS_SECONDS.sa : SKILL_LOSS_SECONDS.before;
      store.set(lossKey(who.serial), engine.now() + seconds);
      loseSkills(who);
    }
    every(5, () => {
      for (const key of store.keys())
        if (key.startsWith('skillLoss:') && !inSkillLoss(Number(key.slice(10))))
          endSkillLoss(Number(key.slice(10)));
    });
    // From Age of Shadows, one in skill loss learns nothing until it is over.
    adjust('skillGain', (who) =>
      engine.era.atLeast('aos') && who.isPlayer && inSkillLoss(who) ? 0 : undefined,
    );

    // ---- kill points wither ----------------------------------------------------------

    every(600, () => {
      const now = Date.now();
      // Quitting comes to an end while in the game too.
      for (const who of shard.players()) checkLeaving(who);
      if (!FACTIONS.every((f) => now - fstate(f.key).lastAtrophy >= ATROPHY)) return;
      let pool = 0;
      const active: number[] = [];
      for (const f of FACTIONS) {
        for (const serial of memberSerials(f.key)) {
          const m = member(serial)!;
          if (m.active) {
            if (m.points > 0) active.push(serial);
            saveMember(serial, { ...m, active: false });
          } else if (m.points > 0) {
            const lost = Math.ceil(m.points / 10);
            pool += lost;
            saveMember(serial, { ...m, points: m.points - lost });
          }
        }
        saveF(f.key, { ...fstate(f.key), lastAtrophy: now });
      }
      distribute(pool, active);
    });

    // ---- the sigils -------------------------------------------------------------------

    const sigilTown = (thing: Thing): string | undefined =>
      TOWNS.find((t) => sstate(t.key)?.serial === thing.serial)?.key;
    const monolithAt = (key: string): Thing | undefined => shard.thing(built()?.things[key] ?? 0);
    const monolithKey = (serial: number): string | undefined =>
      Object.entries(built()?.things ?? {}).find(([, s]) => s === serial)?.[0];
    const isBeingCorrupted = (s: SigilState): boolean => {
      const key = monolithKey(s.last);
      return (
        s.placed &&
        s.corrupting !== undefined &&
        key !== undefined &&
        key.startsWith(`${s.corrupting}:`)
      );
    };

    function setOn(town: string, sigil: Thing, monolith: Thing): void {
      const spot = monolith.spot;
      if (!spot) return;
      sigil.place({ map: monolith.map ?? FACET, x: spot.x, y: spot.y, z: (spot.z ?? 0) + 18 });
      sigil.setFixed(true);
      const s = sstate(town)!;
      clearCarrier(s);
      saveS(town, { ...s, last: monolith.serial, placed: true });
      nameSigil(town);
    }

    function nameSigil(town: string): void {
      const s = sstate(town);
      const def = townDef(town);
      const thing = shard.thing(s?.serial ?? 0);
      if (!s || !def || !thing) return;
      // Still called corrupted while it is being purified.
      thing.rename(
        s.corrupted !== undefined || s.purificationStart !== undefined
          ? `Corrupted Faction Town Sigil of ${def.name}`
          : `Faction Town Sigil of ${def.name}`,
      );
    }

    function sigilTooltip(sigil: Thing): { cliloc: number }[] {
      const town = sigilTown(sigil);
      const s = town ? sstate(town) : undefined;
      if (!s) return [];
      const corruptedBy = s.corrupted !== undefined ? SIGIL_CONTROL[s.corrupted] : undefined;
      return [
        { cliloc: corruptedBy ?? 1042256 }, // This sigil is not corrupted.
        {
          cliloc:
            s.corrupting !== undefined && s.corrupting !== s.corrupted
              ? 1042257 // This sigil is in the process of being corrupted.
              : s.purificationStart !== undefined
                ? 1042258 // This sigil has recently been corrupted, and is undergoing purification.
                : 1042259, // This sigil is not in the process of being corrupted.
        },
      ];
    }

    function clearCarrier(s: SigilState): void {
      if (s.carrier === undefined) return;
      shard.being(s.carrier)?.setHue();
      delete s.carrier;
    }

    function returnHome(town: string): void {
      const s = sstate(town);
      if (!s) return;
      let sigil = shard.thing(s.serial);
      // Carried by one not in the world (the server stopped while they had it, and they have not
      // come back): it is made afresh at home, and the one they carry is gone as they come back.
      if (!sigil && s.carrier !== undefined && !shard.being(s.carrier)) {
        sigil = shard.create('faction sigil', { map: FACET, x: 0, y: 0, z: 0 });
        if (sigil) {
          sigil.set('town', town);
          const def = townDef(town);
          if (def && sigil.graphic !== def.sigil) engine.setGraphic(sigil, def.sigil);
          saveS(town, { ...s, serial: sigil.serial });
        }
      }
      if (!sigil) return;
      const home = shard.thing(s.last) ?? monolithAt(`town:${town}`);
      if (home) setOn(town, sigil, home);
      engine.announce('faction.sigil', {
        town: townDef(town)?.name ?? town,
        what: 'returned home',
      });
    }

    /** Stealing a sigil off its monolith (game/skills/thievery.ts asks). */
    function stealSigil(by: Being, sigil: Thing): void {
      const town = sigilTown(sigil);
      const s = town ? sstate(town) : undefined;
      if (!town || !s) return by.tellCliloc(502710); // You can't steal that!
      const f = member(by.serial)?.faction;
      if (!sigil.spot || sigil.map !== by.map || by.distanceTo(sigil.spot) > 1)
        return by.tellCliloc(502703); // You must be standing next to an item to steal it.
      if (!s.placed) return by.tellCliloc(502710);
      if (!f) return by.tellCliloc(1005588); // You must join a faction to do that
      // Not in any guise: by what they are under, not by their body, which an elf's or a gargoyle's is not a human's.
      const guise = use<{ kind(who: Being): string | undefined }>('disguises')?.kind(by);
      const formOf = (name: string): string | undefined =>
        use<{ formOf(who: Being): string | undefined }>(name)?.formOf(by);
      if (guise === 'incognito' || (guise === undefined && by.name !== shard.nameOf(by.serial)))
        return by.tellCliloc(1010581); // You cannot steal the sigil when you are incognito
      if (guise === 'kit') return by.tellCliloc(1010583); // You cannot steal the sigil while disguised
      if (guise === 'polymorph') return by.tellCliloc(1010582); // You cannot steal the sigil while polymorphed
      if (formOf('transformations') !== undefined) return by.tellCliloc(1061622); // You cannot steal the sigil while in that form.
      if (formOf('moves') !== undefined) return by.tellCliloc(1063222); // You cannot steal the sigil while mimicking an animal.
      if (member(by.serial)?.leaving) return by.tellCliloc(1005589); // You are currently quitting a faction and cannot steal the town sigil
      if (isBeingCorrupted(s) && monolithKey(s.last)?.startsWith(`${f}:`))
        return by.tellCliloc(1005590); // You cannot steal your own sigil
      if (s.purificationStart !== undefined) return by.tellCliloc(1005592); // You cannot steal this sigil until it has been purified
      if (by.skill('Stealing') < 80) return by.tellCliloc(1005594); // You do not have enough skill to steal the sigil
      if (TOWNS.some((t) => sstate(t.key)?.carrier === by.serial)) return by.tellCliloc(1010258); // The sigil has gone back to its home location because you already have a sigil.
      const pack = by.pack;
      if (!pack || !pack.fits(sigil.graphic, 1)) return by.tellCliloc(1010259); // The sigil has gone home because your backpack is full
      const wasCorrupting = isBeingCorrupted(s);
      sigil.setFixed(false);
      sigil.putIn(pack);
      saveS(town, {
        ...s,
        placed: false,
        carrier: by.serial,
        lastStolen: Date.now(),
        ...(wasCorrupting ? { graceStart: Date.now() } : {}),
      });
      by.setHue(SIGIL_HUE);
      by.tellCliloc(1010586); // YOU STOLE THE SIGIL!!!   (woah, calm down now)
      engine.announce('faction.sigil', {
        town: townDef(town)?.name ?? town,
        what: 'stolen',
        ...engine.describe(by),
      });
    }

    function carrierDied(town: string, victim: Being, by: Being | undefined): void {
      const s = sstate(town);
      const sigil = shard.thing(s?.serial ?? 0);
      if (!s || !sigil) return;
      const killer = by?.master ?? by;
      const takes =
        killer &&
        killer.isPlayer &&
        member(killer.serial) &&
        killer.map === victim.map &&
        killer.distanceTo(victim) <= 64;
      if (takes) {
        if (TOWNS.some((t) => sstate(t.key)?.carrier === killer.serial)) {
          killer.tellCliloc(1010258);
        } else if (killer.pack?.fits(sigil.graphic, 1) && sigil.putIn(killer.pack)) {
          clearCarrier(s);
          saveS(town, { ...s, carrier: killer.serial });
          killer.setHue(SIGIL_HUE);
          return;
        } else killer.tellCliloc(1010259);
      }
      returnHome(town);
      victim.tellCliloc(1042230); // [Sigil] has returned home
    }

    function useSigil(sigil: Thing, by: Being): void {
      const town = sigilTown(sigil);
      const s = town ? sstate(town) : undefined;
      if (!town || !s || !sigil.holder?.is(by)) return;
      by.tellCliloc(1042251); // Click on a sigil monolith or player
      by.pickThen(
        (picked) => {
          const now = sstate(town);
          if (!now || !sigil.holder?.is(by)) return;
          const target = picked?.being;
          const mine = member(by.serial)?.faction;
          if (target) {
            if (!target.isPlayer) return by.tellCliloc(1005221); // You cannot give the sigil to them
            const theirs = member(target.serial)?.faction;
            if (!theirs) return by.tellCliloc(1005223); // You cannot give the sigil to someone not in a faction
            if (theirs !== mine) return by.tellCliloc(1005222); // You cannot give the sigil to someone not in your faction
            if (TOWNS.some((t) => sstate(t.key)?.carrier === target.serial))
              return by.tellCliloc(1005220); // You cannot give this sigil to someone who already has a sigil
            if (target.dead) return by.tellCliloc(1042248); // You cannot give a sigil to a dead person.
            if (!target.pack || !sigil.putIn(target.pack)) return by.tellCliloc(1005221);
            clearCarrier(now);
            saveS(town, { ...now, carrier: target.serial });
            target.setHue(SIGIL_HUE);
            return;
          }
          const monolith = picked?.thing;
          const key = monolith ? monolithKey(monolith.serial) : undefined;
          if (
            !monolith ||
            !key ||
            key.startsWith('join:') ||
            key.startsWith('stone:') ||
            key.startsWith('townstone:')
          )
            return by.tellCliloc(1005224); // You can't use the sigil on that
          if (!monolith.spot || monolith.map !== by.map || by.distanceTo(monolith.spot) > RANGE)
            return by.tellCliloc(500446); // That is too far away.
          const [owner, ofTown] = key.split(':') as [string, string];
          if (owner !== 'town') {
            // A stronghold's monolith: corruption begins, or carries on.
            if (owner !== mine) return by.tellCliloc(1042246); // You can't place that on an enemy monolith
            if (ofTown !== town) return by.tellCliloc(1042247); // That is not the correct faction monolith
            setOn(town, sigil, monolith);
            const s2 = sstate(town)!;
            const graceOver =
              s2.graceStart !== undefined && Date.now() - s2.graceStart > sigilGrace();
            if (s2.corrupting === undefined) {
              if (s2.corrupted !== owner)
                Object.assign(s2, { corrupting: owner, corruptionStart: Date.now() });
            } else if (graceOver) {
              if (s2.corrupted !== owner)
                Object.assign(s2, { corrupting: owner, corruptionStart: Date.now() });
              else (delete s2.corrupting, delete s2.corruptionStart);
              delete s2.graceStart;
            } else if (owner === s2.corrupting) delete s2.graceStart;
            else if (s2.graceStart === undefined) s2.graceStart = Date.now();
            delete s2.purificationStart;
            saveS(town, s2);
            nameSigil(town);
            return engine.announce('faction.sigil', {
              town: townDef(town)?.name ?? town,
              what: 'corrupting',
              faction: defOf(owner)?.name ?? owner,
            });
          }
          // The town's own monolith: a sigil one's faction corrupted captures the town.
          if (ofTown !== town) return by.tellCliloc(1042245); // This is not the correct town sigil monolith
          if (!now.corrupted || now.corrupted !== mine) return by.tellCliloc(1042244); // Your faction did not corrupt this sigil.  Take it to your stronghold.
          const capturer = now.corrupted;
          setOn(town, sigil, monolith);
          const s3 = sstate(town)!;
          (delete s3.corrupting, delete s3.corruptionStart, delete s3.corrupted);
          s3.purificationStart = Date.now();
          saveS(town, s3);
          nameSigil(town);
          capture(town, capturer, by);
        },
        undefined,
        { ground: false },
      );
    }

    function capture(town: string, faction: string, by?: Being): void {
      const t = tstate(town);
      if (t.owner === faction) return;
      const f = fstate(faction);
      saveF(faction, { ...f, treasury: f.treasury + CAPTURE_BONUS });
      for (const hired of [...t.guards, ...t.vendors]) {
        const who = standing(hired);
        if (who) engine.remove(who);
      }
      saveT(town, {
        ...t,
        owner: faction,
        sheriff: undefined,
        finance: undefined,
        guards: [],
        vendors: [],
        lastIncome: t.owner === undefined ? Date.now() : t.lastIncome,
      });
      monolithAt(`town:${town}`)?.setHue(defOf(faction)?.primary ?? 0);
      engine.announce('faction.captured', {
        town: townDef(town)?.name ?? town,
        faction: defOf(faction)?.name ?? faction,
        ...(by ? { by: engine.describe(by) } : {}),
      });
    }

    // Twice a minute: corruption completes, purification ends, grace runs out, wandering sigils go home.
    every(30, () => {
      const now = Date.now();
      for (const town of TOWNS) {
        const s = sstate(town.key);
        if (!s) continue;
        if (
          !isBeingCorrupted(s) &&
          s.graceStart !== undefined &&
          now - s.graceStart > sigilGrace()
        ) {
          const key = monolithKey(s.last);
          const owner = key && !key.startsWith('town:') ? key.split(':')[0] : undefined;
          if (owner && s.corrupted !== owner)
            Object.assign(s, { corrupting: owner, corruptionStart: now });
          else (delete s.corrupting, delete s.corruptionStart);
          delete s.graceStart;
          saveS(town.key, s);
        }
        if (!s.placed) {
          if (s.lastStolen === undefined || now - s.lastStolen > RETURN) returnHome(town.key);
          continue;
        }
        if (isBeingCorrupted(s) && now - (s.corruptionStart ?? now) > corruptionPeriod()) {
          const corrupted = s.corrupting!;
          (delete s.corrupting, delete s.corruptionStart, delete s.graceStart);
          saveS(town.key, { ...s, corrupted });
          nameSigil(town.key);
          tellFaction(corrupted, defOf(corrupted)!.corrupted); // This sigil has been corrupted by…
          engine.announce('faction.sigil', {
            town: town.name,
            what: 'corrupted',
            faction: defOf(corrupted)?.name ?? corrupted,
          });
        } else if (s.purificationStart !== undefined && now - s.purificationStart > PURIFICATION) {
          (delete s.purificationStart,
            delete s.corrupted,
            delete s.corrupting,
            delete s.corruptionStart,
            delete s.graceStart);
          saveS(town.key, s);
          nameSigil(town.key);
        }
      }
    });

    // A sigil goes home as its carrier's connection closes, though they linger in the world a while yet.
    const carrierGone = (serial: number): void => {
      for (const town of TOWNS) if (sstate(town.key)?.carrier === serial) returnHome(town.key);
    };
    on('player.disconnect', (data) => carrierGone(Number(data['serial'])));
    onLogout(({ serial }) => carrierGone(serial));

    // A sigil carried by one who is not in the world as the server starts goes home.
    after(0, () => {
      for (const town of TOWNS) {
        const carrier = sstate(town.key)?.carrier;
        if (carrier !== undefined && !shard.being(carrier)) returnHome(town.key);
      }
    });

    onLogin((who) => {
      // A sigil they still carry that is no longer any town's (made afresh at home while they were away) is gone.
      for (const thing of deepContents(who.pack))
        if (
          thing.kind === 'faction sigil' &&
          !TOWNS.some((t) => sstate(t.key)?.serial === thing.serial)
        )
          thing.remove();
      checkLeaving(who);
      joinWithGuild(who);
      // Skill loss is not shed by leaving the game and coming back, nor by a restart.
      if (inSkillLoss(who)) loseSkills(who);
      else if (lossUntil(who.serial) !== undefined) endSkillLoss(who.serial);
      // A carrier who left with one is never still carrying it, but put their colour right.
      if (!TOWNS.some((t) => sstate(t.key)?.carrier === who.serial) && who.hue === SIGIL_HUE)
        who.setHue();
    });

    // Nobody lifts a sigil: it must be stolen.
    forbid('lift', (by, thing) =>
      thing.kind === 'faction sigil' && !by.isStaff
        ? { cliloc: 1005225 } // You must use the stealing skill to pick up the sigil
        : undefined,
    );

    // ---- faction items -----------------------------------------------------------------

    /** Says why, by the client's own words, and forbids it. */
    const refuse = (by: Being, cliloc: number): true => {
      by.tellCliloc(cliloc);
      return true;
    };

    /**
     * The faction a thing is an item of, if it is one: an item imbued at a
     * town's forge or loom is its faction's for three weeks, and then is a
     * plain item again in its colours (the robe given on joining, a trap's
     * deed and the like never lapse).
     */
    function factionTag(thing: Thing): string | undefined {
      const of = thing.data['faction'];
      if (typeof of !== 'string') return undefined;
      const lapses = thing.data['factionExpires'];
      if (typeof lapses === 'number' && Date.now() >= lapses) {
        thing.set('faction', undefined);
        thing.set('factionExpires', undefined);
        return undefined;
      }
      return of;
    }

    forbid('equip', (by, thing) => {
      const of = factionTag(thing);
      if (of === undefined || by.isStaff) return undefined;
      const mine = member(by.serial)?.faction;
      if (!mine) return refuse(by, 1010371); // You cannot equip a faction item!
      if (mine !== of) return refuse(by, 1010372); // You cannot equip an opposing faction's item!
      const worn = by
        .worn()
        .filter(({ thing: t }) => factionTag(t) !== undefined && t.serial !== thing.serial).length;
      if (worn + 1 > wearableOf(by.serial)) return refuse(by, 1010373); // You do not have enough rank to equip more faction items!
      return undefined;
    });

    function offerImbue(thing: Thing, by: Being, fine: boolean, skill: string): void {
      const mine = member(by.serial)?.faction;
      const f = defOf(mine);
      if (!f || factionTag(thing) !== undefined) return;
      // A trap's deed is its maker's faction's, in its colour.
      if (
        thing.kind &&
        TRAP_KINDS[thing.kind.replace(/ deed$/, '')] &&
        thing.kind.endsWith(' deed')
      ) {
        thing.set('faction', f.key);
        thing.setHue(f.primary);
        return;
      }
      if (thing.kind === 'faction trap removal kit') return void thing.set('charges', 25);
      const sort = imbueSort(thing, skill);
      if (!sort) return;
      const town = townAt(by);
      if (!town || tstate(town.key).owner !== mine) return;
      const cost = IMBUE[sort];
      if (silverOf(by) < cost.silver) return;
      if (!by.nearby(12).some((one) => one.kind === cost.near)) return;
      imbueWindow({
        exceptional: fine,
        cost: cost.silver,
        silver: silverOf(by),
        primary: f.primary,
        secondary: f.secondary,
      }).showThen(by, (answer) => {
        if (
          !answer ||
          answer.pressed === 'cancel' ||
          !thing.exists ||
          factionTag(thing) !== undefined
        )
          return;
        if (!paySilver(by, cost.silver)) return by.tellCliloc(1042204); // You do not have enough silver.
        thing.set('faction', f.key);
        thing.set('factionExpires', Date.now() + IMBUE_LASTS);
        thing.setHue(answer.pressed === 'secondary' ? f.secondary : f.primary);
      });
    }

    function imbueSort(thing: Thing, skill: string): keyof typeof IMBUE | undefined {
      const arms = thing.arms;
      if (arms?.weapon) return arms.weapon.ranged ? 'ranged' : 'weapon';
      if (arms?.armour !== undefined) return skill === 'Tailoring' ? 'leather' : 'metal';
      if (thing.wornOn !== undefined && skill === 'Tailoring') return 'clothing';
      return undefined;
    }

    // ---- towns ---------------------------------------------------------------------------

    const townAt = (spot: Spot): TownDefinition | undefined => {
      if ((spot.map ?? 0) !== FACET) return undefined;
      const place = engine.placeAt(spot);
      return place
        ? TOWNS.find((t) => t.name.toLowerCase() === place.name.toLowerCase())
        : undefined;
    };

    // A town's tax changes what every shopkeeper in it asks.
    adjust('buyPrice', (_buyer, vendor, price) => {
      const town = townAt(vendor);
      const tax = town ? tstate(town.key).tax : 0;
      return tax ? Math.max(1, Math.trunc((price * (100 + tax)) / 100)) : undefined;
    });

    const upkeepOf = (t: TownState): number =>
      t.guards.reduce((sum, g) => sum + (GUARD_TYPES[g.kind]?.upkeep ?? 0), 0) +
      t.vendors.reduce((sum, v) => sum + (VENDOR_TYPES[v.kind]?.upkeep ?? 0), 0);
    const incomeOf = (t: TownState): number => Math.trunc((10_000 * (100 + t.tax)) / 100);

    every(600, () => {
      const now = Date.now();
      for (const town of TOWNS) {
        // A town nothing has happened to has no record to keep.
        if (store.get<TownState>(`town:${town.key}`) === undefined) continue;
        let t = tstate(town.key);
        // Those who are gone are no longer paid.
        t = {
          ...t,
          guards: t.guards.filter((g) => standing(g)),
          vendors: t.vendors.filter((v) => standing(v)),
        };
        if (!t.owner || t.lastIncome === undefined || now - t.lastIncome < DAY) {
          saveT(town.key, t);
          continue;
        }
        // What the town cannot pay for is let go, at random.
        const hired = [...t.guards, ...t.vendors];
        while (t.silver + incomeOf(t) - upkeepOf(t) < 0 && hired.length > 0) {
          const [gone] = hired.splice(random(hired.length), 1);
          const who = standing(gone!);
          if (who) engine.remove(who);
          t = {
            ...t,
            guards: t.guards.filter((g) => g.serial !== gone!.serial),
            vendors: t.vendors.filter((v) => v.serial !== gone!.serial),
          };
        }
        saveT(town.key, { ...t, silver: t.silver + incomeOf(t) - upkeepOf(t), lastIncome: now });
      }
    });

    function useTownStone(stone: Thing, by: Being): void {
      const town = townDef(String(stone.data['town'] ?? ''));
      if (!town) return;
      if (!stone.spot || stone.map !== by.map || by.distanceTo(stone.spot) > RANGE)
        return by.tellCliloc(1019045); // I can't reach that.
      const t = tstate(town.key);
      const owner = defOf(t.owner);
      const mine = member(by.serial)?.faction;
      const commands =
        owner !== undefined &&
        mine === owner.key &&
        (fstate(owner.key).commander === by.serial || by.isStaff);
      townStoneWindow({
        town: town.name,
        ...(owner ? { owner: owner.name } : {}),
        ...(t.sheriff !== undefined ? { sheriff: nameOf(t.sheriff) } : {}),
        ...(t.finance !== undefined ? { finance: nameOf(t.finance) } : {}),
        ...(owner && mine === owner.key ? { treasury: t.silver } : {}),
        commands,
        isSheriff: t.sheriff === by.serial,
        isFinance: t.finance === by.serial,
      }).showThen(by, (answer) => {
        if (!answer) return;
        /** Whether they command the town's faction still, as they did when the stone was read. */
        const commandsStill = (): boolean => {
          const now = tstate(town.key).owner;
          return (
            now !== undefined &&
            member(by.serial)?.faction === now &&
            (fstate(now).commander === by.serial || by.isStaff)
          );
        };
        switch (answer.pressed) {
          case 'sheriff':
          case 'finance':
            if (!commandsStill()) return by.tellCliloc(1010339); // You no longer control this city
            return appoint(by, town, answer.pressed);
          case 'fire sheriff':
            if (!commandsStill()) return by.tellCliloc(1010339);
            return fire(town, 'sheriff', by);
          case 'fire finance':
            if (!commandsStill()) return by.tellCliloc(1010339);
            return fire(town, 'finance', by);
          case 'sheriff menu':
            return sheriffMenu(by, town);
          case 'finance menu':
            return financeMenu(by, town);
        }
      });
    }

    function appoint(by: Being, town: TownDefinition, office: 'sheriff' | 'finance'): void {
      const held = office === 'sheriff' ? tstate(town.key).sheriff : tstate(town.key).finance;
      if (held !== undefined) return by.tellCliloc(office === 'sheriff' ? 1010342 : 1010345); // You must fire your Sheriff / finance minister before you can elect a new one
      by.tellCliloc(office === 'sheriff' ? 1010347 : 1010348); // Who shall be your new sheriff / Minister of Finances?
      by.pickThen(
        (picked) => {
          const target = picked?.being;
          const t = tstate(town.key);
          const mine = member(by.serial)?.faction;
          if (!t.owner || t.owner !== mine) return by.tellCliloc(1010339); // You no longer control this city
          if (!target || !target.isPlayer) return by.tellCliloc(1010334); // You must select a player to hold a city position!
          const theirs = member(target.serial)?.faction;
          if (!theirs) return by.tellCliloc(1010337); // You must pick someone in a faction
          if (theirs !== t.owner) return by.tellCliloc(1010338); // You must pick someone in the correct faction
          if (fstate(t.owner).commander === target.serial) return by.tellCliloc(1010335); // You cannot elect a commander to a town position
          if (
            TOWNS.some(
              (other) =>
                tstate(other.key).sheriff === target.serial ||
                tstate(other.key).finance === target.serial,
            )
          )
            return by.tellCliloc(1005245); // You must pick someone who does not already hold a city post
          if ((office === 'sheriff' ? t.sheriff : t.finance) !== undefined)
            return by.tellCliloc(office === 'sheriff' ? 1010342 : 1010345);
          saveT(town.key, {
            ...t,
            ...(office === 'sheriff' ? { sheriff: target.serial } : { finance: target.serial }),
          });
          target.tellCliloc(office === 'sheriff' ? 1010340 : 1010343); // You are now the Sheriff / the Financial Minister
          by.tellCliloc(office === 'sheriff' ? 1010341 : 1010344); // You have elected a Sheriff / a Financial Minister
          target.showAfresh();
        },
        undefined,
        { ground: false },
      );
    }

    /** Takes an office from whoever holds it: by the commander (`by`, who is told), or by resigning. */
    function fire(town: TownDefinition, office: 'sheriff' | 'finance', by?: Being): void {
      const t = tstate(town.key);
      const serial = office === 'sheriff' ? t.sheriff : t.finance;
      if (serial === undefined)
        return void by?.tellCliloc(office === 'sheriff' ? 1010350 : 1010352); // You need to elect a sheriff / financial minister before you can fire one
      saveT(town.key, {
        ...t,
        ...(office === 'sheriff' ? { sheriff: undefined } : { finance: undefined }),
      });
      by?.tellCliloc(office === 'sheriff' ? 1010349 : 1010351); // You have fired your sheriff / financial Minister
      const who = shard.being(serial);
      who?.tellCliloc(office === 'sheriff' ? 1010270 : by ? 1010151 : 1005081); // You have been fired as Sheriff / Finance Minister
      who?.showAfresh();
    }

    function sheriffMenu(by: Being, town: TownDefinition): void {
      const t = tstate(town.key);
      const f = defOf(t.owner);
      if (!f || t.sheriff !== by.serial) return;
      const kinds = ['faction henchman', 'faction mercenary', ...f.guards];
      sheriffWindow({
        town: town.name,
        treasury: t.silver,
        guards: hireViews(GUARD_TYPES, kinds, t.guards),
      }).showThen(by, (answer) => {
        const pressed = answer?.pressed;
        if (typeof pressed !== 'object' || !kinds.includes(pressed.hire)) return;
        hire(by, town, pressed.hire, 'guard');
      });
    }

    /** What an officer may buy for the town: each kind, its price, and how many it has of the most. */
    const hireViews = (
      types: typeof GUARD_TYPES,
      kinds: readonly string[],
      had: readonly Hired[],
    ): HireView[] =>
      kinds.map((kind) => {
        const type = types[kind]!;
        return {
          kind,
          label: type.label,
          price: type.price,
          hired: had.filter((one) => one.kind === kind).length,
          most: type.most,
        };
      });

    function financeMenu(by: Being, town: TownDefinition): void {
      const t = tstate(town.key);
      if (!t.owner || t.finance !== by.serial) return;
      const kinds = Object.keys(VENDOR_TYPES);
      financeWindow({
        town: town.name,
        treasury: t.silver,
        income: incomeOf(t),
        upkeep: upkeepOf(t),
        tax: t.tax,
        vendors: hireViews(VENDOR_TYPES, kinds, t.vendors),
      }).showThen(by, (answer) => {
        const pressed = answer?.pressed;
        if (pressed === 'tax') return taxMenu(by, town);
        if (typeof pressed === 'object' && kinds.includes(pressed.buy))
          hire(by, town, pressed.buy, 'vendor');
      });
    }

    function taxMenu(by: Being, town: TownDefinition): void {
      taxWindow(tstate(town.key).tax).showThen(by, (answer) => {
        const tax = answer?.pressed;
        const t = tstate(town.key);
        if (
          typeof tax !== 'number' ||
          !TAXES.includes(tax) ||
          t.finance !== by.serial ||
          t.tax === tax
        )
          return;
        // How long until prices may change again, worked out the right way about (not always "a short while").
        const left =
          t.taxChanged === undefined || by.isStaff ? 0 : t.taxChanged + TAX_PERIOD - Date.now();
        if (left > 0)
          return by.tellCliloc(
            left < 4 * MINUTE
              ? 1042165
              : left < 10 * MINUTE
                ? 1042166
                : left < HOUR
                  ? 1042167
                  : left < 4 * HOUR
                    ? 1042168
                    : 1042169,
          ); // You must wait … before changing prices again.
        saveT(town.key, { ...t, tax, taxChanged: Date.now() });
      });
    }

    /** A guard or a shopkeeper, bought from the town's treasury, set down where its buyer stands in the town. */
    function hire(by: Being, town: TownDefinition, kind: string, sort: 'guard' | 'vendor'): void {
      const type = (sort === 'guard' ? GUARD_TYPES : VENDOR_TYPES)[kind]!;
      const t = tstate(town.key);
      const list = sort === 'guard' ? t.guards : t.vendors;
      if (!t.owner || t.owner !== member(by.serial)?.faction) return by.tellCliloc(1010339); // You no longer control this city
      // The office may have been lost while its window was open.
      if ((sort === 'guard' ? t.sheriff : t.finance) !== by.serial) return by.tellCliloc(1010339);
      if (townAt(by)?.key !== town.key) return by.tellCliloc(1010305); // You must be in your controlled city to buy Items
      if (list.filter((h) => h.kind === kind).length >= type.most) return by.tellCliloc(1010306); // You currently have too many of this enhancement type to place another
      if (engine.houseAt(by) || inStronghold(by))
        return by.tell(
          sort === 'guard' ? 'You cannot place a guard here' : 'You cannot place a vendor here',
        );
      if (t.silver < type.price) return;
      const at = { map: by.map, x: by.x, y: by.y, z: by.z };
      const made = setDown(kind, at, sort, t.owner);
      if (!made) return;
      const hired: Hired = { serial: made.serial, kind, at };
      saveT(town.key, {
        ...t,
        silver: t.silver - type.price,
        ...(sort === 'guard'
          ? { guards: [...t.guards, hired] }
          : { vendors: [...t.vendors, hired] }),
      });
    }

    /** Sets a guard or a shopkeeper down at a spot, its own to keep to, a shopkeeper in the faction's colour. */
    function setDown(
      kind: string,
      at: { map: number; x: number; y: number; z: number },
      sort: 'guard' | 'vendor',
      owner: string | undefined,
    ): Creature | undefined {
      const made = shard.spawn(kind, at);
      if (!made) return undefined;
      made.setHome(made, sort === 'guard' ? 6 : 2);
      const f = defOf(owner);
      if (sort === 'vendor' && f)
        for (const { thing } of made.worn()) if (thing.graphic === 0x1f03) thing.setHue(f.primary);
      return made;
    }

    /** As the shard starts, each town's guards and shopkeepers that no longer stand are raised again where they stood. */
    function muster(): void {
      const towns = TOWNS.flatMap((town) => {
        const t = store.get<TownState>(`town:${town.key}`);
        return t?.owner ? [{ key: town.key, t }] : [];
      });
      // Who is gone is settled for every town before any is raised, so that none takes another's place.
      const gone = new Set(
        towns.flatMap(({ t }) => [...t.guards, ...t.vendors]).filter((hired) => !standing(hired)),
      );
      if (gone.size === 0) return;
      for (const { key, t } of towns) {
        const again = (list: Hired[], sort: 'guard' | 'vendor'): Hired[] =>
          list.flatMap((hired) => {
            if (!gone.has(hired)) return [hired];
            const made = hired.at ? setDown(hired.kind, hired.at, sort, t.owner) : undefined;
            return made ? [{ ...hired, serial: made.serial }] : [];
          });
        saveT(key, { ...t, guards: again(t.guards, 'guard'), vendors: again(t.vendors, 'vendor') });
      }
    }
    after(0, muster);

    // ---- guards -------------------------------------------------------------------------

    const hiredGuard = (
      serial: number,
    ): { town: TownDefinition; hired: Hired; state: TownState } | undefined => {
      for (const town of TOWNS) {
        const state = tstate(town.key);
        const hired = state.guards.find((g) => g.serial === serial);
        if (hired) return { town, hired, state };
      }
      return undefined;
    };
    const reactionTo = (
      hired: Hired,
      faction: string | undefined,
      owner: string | undefined,
    ): Reaction =>
      hired.reactions?.[faction ?? 'civil'] ??
      (faction === undefined || faction === owner ? 'ignore' : 'attack');
    const ordersUntil = new Map<number, number>();

    function guardThink(self: Creature): void {
      const found = hiredGuard(self.serial);
      if (!found?.state.owner) return;
      const { hired, state } = found;
      if (hired.follow !== undefined) {
        const leader = shard.being(hired.follow);
        if (leader && leader.map === self.map && self.distanceTo(leader) > 2) {
          const [direction] = self.pathTo(leader) ?? [];
          if (direction !== undefined) self.step(direction, true);
        }
      }
      if (self.target && !self.target.dead) return;
      for (const who of self.prey(10)) {
        if (reactionTo(hired, factionOf(who), state.owner) === 'attack') return self.attack(who);
        // Whoever has struck one of the town's guards is fair game to all of them.
        if (state.guards.some((g) => who.quarrels.aggressed.has(g.serial))) return self.attack(who);
      }
    }

    const WARNINGS = [
      'I warn you, {0}, you would do well to leave this area before someone shows you the world of gray.',
      "It would be wise to leave this area, {0}, lest your head become my commanders' trophy.",
      'You are bold, {0}, for one of the meager {1}. Leave now, lest you be taught the taste of dirt.',
      'Your presence here is an insult, {0}. Be gone now, knave.',
      'Dost thou wish to be hung by your toes, {0}? Nay? Then come no closer.',
      'Hey, {0}. Yeah, you. Get out of here before I beat you with a stick.',
    ];

    function guardNotice(self: Creature, who: Being): void {
      const found = hiredGuard(self.serial);
      if (!found || !who.isPlayer || who.dead) return;
      const theirs = factionOf(who);
      if (reactionTo(found.hired, theirs, found.state.owner) !== 'warn') return;
      self.say(
        WARNINGS[random(WARNINGS.length)]!.replace('{0}', who.name).replace(
          '{1}',
          defOf(theirs)?.name ?? 'civilians',
        ),
      );
    }

    function guardHeard(self: Creature, speaker: Being, text: string): void {
      const found = hiredGuard(self.serial);
      if (!found || speaker.dead || self.distanceTo(speaker) > 12) return;
      const words = text.toLowerCase();
      const sheriff =
        found.state.sheriff === speaker.serial && townAt(self)?.key === found.town.key;
      if (words === 'orders' || words.includes(self.name.toLowerCase())) {
        if (found.state.sheriff !== speaker.serial) return speaker.tellCliloc(1042189, self); // I don't work for you!
        if (!sheriff) return;
        speaker.tellCliloc(1042180, self); // Your orders, sire?
        ordersUntil.set(self.serial, Date.now() + 10_000);
        return;
      }
      if (!sheriff || Date.now() > (ordersUntil.get(self.serial) ?? 0)) return;
      ordersUntil.set(self.serial, Date.now() + 10_000);
      const hired = { ...found.hired };
      const reaction: Reaction | undefined = words.includes('attack')
        ? 'attack'
        : words.includes('warn')
          ? 'warn'
          : words.includes('ignore')
            ? 'ignore'
            : undefined;
      let understood = false;
      if (reaction) {
        const reactions = { ...(hired.reactions ?? {}) };
        // Civilians may be ignored or warned off, never attacked.
        if (words.includes('civil')) {
          if (reaction !== 'attack') {
            reactions['civil'] = reaction;
            speaker.tellCliloc(reaction === 'ignore' ? 1005179 : 1005180, self); // Civilians will now be ignored. / …warned of their impending deaths.
          }
          understood = true;
        }
        for (const f of FACTIONS) {
          if (f.key === found.state.owner || !words.includes(f.keyword)) continue;
          reactions[f.key] = reaction;
          speaker.tellCliloc(
            f.orders[reaction === 'ignore' ? 0 : reaction === 'warn' ? 1 : 2]!,
            self,
          );
          understood = true;
        }
        hired.reactions = reactions;
      } else if (words.includes('patrol')) {
        self.setHome(self, 6);
        self.stopFighting();
        delete hired.follow;
        hired.at = { map: self.map, x: self.x, y: self.y, z: self.z };
        speaker.tellCliloc(1005146, self); // This spot looks like it needs protection!  I shall guard it with my life.
        understood = true;
      } else if (words.includes('follow')) {
        self.stopFighting();
        hired.follow = speaker.serial;
        speaker.tellCliloc(1005144, self); // Yes, Sire.
        understood = true;
      }
      if (!understood) return speaker.tellCliloc(1042183, self); // I'm sorry, I don't understand your orders...
      const state = tstate(found.town.key);
      saveT(found.town.key, {
        ...state,
        guards: state.guards.map((g) => (g.serial === hired.serial ? hired : g)),
      });
    }

    // ---- the faction stone ---------------------------------------------------------------

    function useFactionStone(stone: Thing, by: Being): void {
      const f = defOf(String(stone.data['faction'] ?? ''));
      if (!f) return;
      if (!stone.spot || stone.map !== by.map || by.distanceTo(stone.spot) > RANGE)
        return by.tellCliloc(1019045); // I can't reach that.
      const m = member(by.serial);
      if (!by.isStaff && m?.faction !== f.key) return by.tellCliloc(1005053); // This is not your faction stone!
      if (!by.isStaff && m?.leaving !== undefined) return by.tellCliloc(1005051); // You cannot use the faction stone until you have finished quitting your current faction
      stoneMenu(stone, by, f);
    }

    function stoneMenu(stone: Thing, by: Being, f: FactionDefinition): void {
      const s = fstate(f.key);
      const commander = s.commander === by.serial || by.isStaff;
      const back = (): void => stoneMenu(stone, by, f);
      factionStoneWindow({
        title: stoneName(f),
        faction: f.name.toUpperCase(),
        leader: nameOf(s.commander),
        tithe: s.tithe,
        merchant: member(by.serial)?.merchant !== undefined,
        commander,
      }).showThen(by, (answer) => {
        if (!answer) return;
        switch (answer.pressed) {
          case 'cities':
            return list(
              by,
              'City status',
              TOWNS.map(
                (town) => `${town.name}: ${defOf(tstate(town.key).owner)?.name ?? 'Neutral'}`,
              ),
              back,
            );
          case 'statistics': {
            const mm = member(by.serial);
            return list(
              by,
              'Statistics',
              [
                `Name: ${by.name}`,
                `score: ${mm?.points ?? 0}`,
                `Rank: ${mm ? rankOf(by.serial) : 0}`,
              ],
              back,
            );
          }
          case 'merchant':
            return merchantMenu(by, back);
          case 'unmerchant': {
            const mm = member(by.serial);
            if (mm) saveMember(by.serial, { ...mm, merchant: undefined });
            by.showAfresh();
            return back();
          }
          case 'vote':
            return electionMenu(by, f, back);
          case 'commander':
            if (commander) commanderMenu(by, f, back);
            return;
          case 'leave':
            return void leaveConfirm().showThen(by, (sure) => {
              if (sure?.pressed === true) beginLeaving(by);
              else by.tellCliloc(500737); // Canceled.
            });
        }
      });
    }

    /** Lines of the stone's over pages, and the way back. */
    function list(by: Being, title: string, lines: readonly string[], back: () => void): void {
      live<number, ListPress>(by, {
        state: 0,
        draw: (page) => factionList(title, lines, page),
        answer: ({ pressed }) => {
          if (pressed !== 'back') return pressed.page;
          back();
          return undefined;
        },
      });
    }

    function merchantMenu(by: Being, back: () => void): void {
      const fit = MERCHANT_TITLES.filter(([skill]) => by.skill(skill) >= 90);
      merchantWindow(
        fit.map(([, title]) => title),
        member(by.serial)?.merchant,
      ).showThen(by, (answer) => {
        if (!answer) return;
        if (answer.pressed === 'back') return back();
        const named = answer.pressed.title;
        const chosen = fit.find(([, title]) => title === named);
        const m = member(by.serial);
        if (!chosen || !m) return;
        saveMember(by.serial, { ...m, merchant: chosen[1] });
        by.tellCliloc(chosen[2]); // You now have the faction title of…
        by.showAfresh();
      });
    }

    function commanderMenu(by: Being, f: FactionDefinition, back: () => void): void {
      const s = fstate(f.key);
      const owned = TOWNS.filter((town) => tstate(town.key).owner === f.key);
      commanderWindow({
        tithe: s.tithe,
        treasury: s.treasury,
        towns:
          s.treasury >= TRANSFER ? owned.map((town) => ({ key: town.key, name: town.name })) : [],
      }).showThen(by, (answer) => {
        if (!answer) return;
        const pressed = answer.pressed;
        if (pressed === 'back') return back();
        // The command may have passed to another while the window was open.
        if (fstate(f.key).commander !== by.serial && !by.isStaff) return;
        if (pressed === 'tithe')
          return void pickNumberThen(
            by,
            {
              value: s.tithe,
              min: 0,
              max: 100,
              step: 10,
              title: TITHE_TITLE,
              kind: FACTION_WINDOW,
              theme: defaultTheme(),
            },
            (tithe) => {
              if (tithe === undefined || !Number.isInteger(tithe) || tithe < 0 || tithe > 100)
                return;
              if (fstate(f.key).commander !== by.serial && !by.isStaff) return;
              saveF(f.key, { ...fstate(f.key), tithe });
            },
          );
        const town = townDef(pressed.to);
        const now = fstate(f.key);
        if (!town || now.treasury < TRANSFER || tstate(town.key).owner !== f.key) return;
        saveF(f.key, { ...now, treasury: now.treasury - TRANSFER });
        const t = tstate(town.key);
        saveT(town.key, { ...t, silver: t.silver + TRANSFER });
      });
    }

    // ---- elections -------------------------------------------------------------------

    function electionView(by: Being, f: FactionDefinition): ElectionView {
      const e = fstate(f.key).election;
      if (e.state === 'pending')
        return {
          stage: 'pending',
          hours: Math.max(0, Math.ceil((e.since + PENDING - Date.now()) / HOUR)),
        };
      if (e.state === 'campaign')
        return {
          stage: 'campaign',
          candidates: e.candidates.map((c) => nameOf(c.serial)),
          standing: e.candidates.some((c) => c.serial === by.serial),
          mayRun:
            member(by.serial)?.faction === f.key &&
            rankOf(by.serial) >= CANDIDATE_RANK &&
            e.candidates.length < MAX_CANDIDATES,
        };
      const voted =
        by.account !== undefined && e.candidates.some((c) => c.votes.includes(by.account!));
      return {
        stage: 'election',
        candidates: e.candidates.map((c) => ({ serial: c.serial, name: nameOf(c.serial) })),
        mayVote: !voted && member(by.serial)?.faction === f.key,
      };
    }

    function electionMenu(by: Being, f: FactionDefinition, back: () => void): void {
      electionWindow(electionView(by, f)).showThen(by, (answer) => {
        if (!answer) return;
        const pressed = answer.pressed;
        if (pressed === 'back') return back();
        const now = fstate(f.key);
        if (
          pressed === 'run' &&
          now.election.state === 'campaign' &&
          rankOf(by.serial) >= CANDIDATE_RANK &&
          now.election.candidates.length < MAX_CANDIDATES &&
          !now.election.candidates.some((c) => c.serial === by.serial)
        ) {
          now.election.candidates.push({ serial: by.serial, votes: [] });
          saveF(f.key, now);
          return by.tellCliloc(1010117); // You are now running for office.
        }
        if (pressed === 'withdraw') {
          now.election.candidates = now.election.candidates.filter((c) => c.serial !== by.serial);
          saveF(f.key, now);
          return by.tellCliloc(1038031);
        }
        if (typeof pressed === 'object' && now.election.state === 'election' && by.account) {
          if (now.election.candidates.some((c) => c.votes.includes(by.account!))) return;
          const c = now.election.candidates.find((one) => one.serial === pressed.vote);
          if (!c) return;
          c.votes.push(by.account);
          saveF(f.key, now);
          by.tellCliloc(500373); // Your vote has been registered.
        }
      });
    }

    function newCommander(f: FactionDefinition, serial: number | undefined): void {
      const s = fstate(f.key);
      if (serial === undefined || member(serial)?.faction !== f.key || serial === s.commander)
        return tellFaction(
          f.key,
          serial === s.commander && serial !== undefined ? 1038027 : 1038026,
        ); // The incumbent won / leadership has not changed.
      saveF(f.key, { ...s, commander: serial });
      tellFaction(f.key, 1038028); // The faction has a new commander.
      shard.being(serial)?.tellCliloc(1042227); // You have been elected Commander of your faction
      shard.being(serial)?.showAfresh();
      engine.announce('faction.commander', { faction: f.name, serial, name: nameOf(serial) });
    }

    every(60, () => {
      const now = Date.now();
      for (const f of FACTIONS) {
        // A faction's clocks run from when the factions are raised: its record is kept from then on.
        if (store.get<FactionState>(`faction:${f.key}`) === undefined) {
          if (built()) saveF(f.key, fstate(f.key));
          continue;
        }
        const s = fstate(f.key);
        const e = s.election;
        if (e.state === 'pending' && now - e.since >= PENDING) {
          saveF(f.key, { ...s, election: { state: 'campaign', since: now, candidates: [] } });
          tellFaction(f.key, 1038023); // Campaigning for the Faction Commander election has begun.
        } else if (e.state === 'campaign' && now - e.since >= CAMPAIGN) {
          if (e.candidates.length === 0) {
            tellFaction(f.key, 1038025); // Nobody ran for office.
            saveF(f.key, { ...s, election: { state: 'pending', since: now, candidates: [] } });
          } else if (e.candidates.length === 1) {
            tellFaction(f.key, 1038029); // Only one member ran for office.
            saveF(f.key, { ...s, election: { state: 'pending', since: now, candidates: [] } });
            newCommander(f, e.candidates[0]!.serial);
          } else {
            tellFaction(f.key, 1038030); // The faction commander election has begun.
            saveF(f.key, { ...s, election: { ...e, state: 'election', since: now } });
          }
        } else if (e.state === 'election' && now - e.since >= VOTING) {
          tellFaction(f.key, 1038024); // The results for the Faction Commander election are in
          const valid = e.candidates.filter((c) => member(c.serial)?.faction === f.key);
          const winner = valid.reduce<Candidate | undefined>(
            (best, c) => (!best || c.votes.length > best.votes.length ? c : best),
            undefined,
          );
          saveF(f.key, { ...s, election: { state: 'pending', since: now, candidates: [] } });
          newCommander(f, winner?.serial);
        }
      }
    });

    // ---- what members say ------------------------------------------------------------

    onSpeech((speaker, text, keywords) => {
      const m = member(speaker.serial);
      if (!m || speaker.dead) return;
      const words = text.toLowerCase();
      const said = (id: number, phrase: string): boolean =>
        keywords.includes(id) || words.includes(phrase);
      const f = defOf(m.faction)!;
      if (said(0x178, 'i honor your leadership')) return honour(speaker);
      if (said(0xec, 'showscore')) return speaker.tell(m.points.toLocaleString('en-US'));
      if (said(0xe9, 'what is my faction term status')) {
        if (!m.leaving) return speaker.tellCliloc(1042233); // You are not in the process of quitting the faction.
        const left = m.leaving + LEAVE_PERIOD - Date.now();
        if (left >= DAY)
          return speaker.tellCliloc(1042743, undefined, { args: String(Math.round(left / DAY)) }); // Your term of service will come to an end in ~1_DAYS~ days.
        if (left >= HOUR)
          return speaker.tellCliloc(1042741, undefined, { args: String(Math.round(left / HOUR)) });
        return speaker.tellCliloc(1042742); // Your term of service will come to an end in less than one hour.
      }
      const s = fstate(f.key);
      if (said(0xea, 'message faction') && s.commander === speaker.serial) {
        const recent = s.broadcasts.filter((at) => Date.now() - at < HOUR);
        if (recent.length >= 2 && !speaker.isStaff) return speaker.tellCliloc(1010264); // The required time has not yet passed since the last message was sent
        speaker.tellCliloc(1010265); // Enter Faction Message
        void ask(speaker, MESSAGE).then((message) => {
          if (!message?.trim()) return;
          saveF(f.key, { ...fstate(f.key), broadcasts: [...recent, Date.now()] });
          sayFaction(f.key, `${speaker.name} [Commander] ${f.name} : ${message.trim()}`);
        });
        return;
      }
      if (said(0xef, 'you are fired') && s.commander === speaker.serial) {
        return speaker.pickThen(
          (picked) => {
            const target = picked?.being;
            if (!target) return;
            for (const town of TOWNS) {
              const t = tstate(town.key);
              if (t.owner !== f.key) continue;
              if (t.sheriff === target.serial) fire(town, 'sheriff');
              if (t.finance === target.serial) fire(town, 'finance');
            }
          },
          undefined,
          { ground: false },
        );
      }
      const town = townAt(speaker);
      const t = town ? tstate(town.key) : undefined;
      if (!town || !t) return;
      if (said(0xe4, 'i wish to access the city treasury') && t.finance === speaker.serial)
        return financeMenu(speaker, town);
      if (said(0xed, 'i am sheriff') && t.sheriff === speaker.serial)
        return sheriffMenu(speaker, town);
      if (said(0xe5, 'i wish to resign as finance minister') && t.finance === speaker.serial)
        return fire(town, 'finance');
      if (said(0xee, 'i wish to resign as sheriff') && t.sheriff === speaker.serial)
        return fire(town, 'sheriff');
    });

    function honour(by: Being): void {
      by.tellCliloc(502090); // Click on the player whom you wish to honor.
      by.pickThen(
        (picked) => {
          const target = picked?.being;
          const giver = member(by.serial);
          if (!giver) return;
          if (!target || !target.isPlayer) return by.tellCliloc(1042496); // You may only honor another player.
          const receiver = member(target.serial);
          if (!receiver || receiver.faction !== giver.faction || target.is(by))
            return by.tellCliloc(1042497); // Only faction mates can be honored this way.
          if (giver.points < 5) return by.tellCliloc(1042499); // You must have at least five kill points to honor them.
          saveMember(by.serial, { ...giver, points: giver.points - 5 });
          saveMember(target.serial, { ...receiver, points: receiver.points + 4 });
          target.tellCliloc(1042500); // You have been honored with four kill points.
        },
        undefined,
        { ground: false },
      );
    }

    // ---- war horses ------------------------------------------------------------------

    const isWarHorse = (who: Being): boolean =>
      !who.isPlayer &&
      FACTIONS.some((one) => who.kind.replace(/ /g, '') === one.warHorse.replace(/ /g, ''));

    function mayRide(rider: Being, creature: Creature): number | undefined {
      const f = FACTIONS.find(
        (one) =>
          one.warHorseBody === creature.body &&
          creature.kind.replace(/ /g, '') === one.warHorse.replace(/ /g, ''),
      );
      if (!f || rider.isStaff) return undefined;
      const mine = member(rider.serial)?.faction;
      if (!mine) return 1010366; // You cannot mount a faction war horse!
      if (mine !== f.key) return 1010367; // You cannot ride an opposing faction's war horse!
      if (rankOf(rider.serial) < 2) return 1010368; // You must achieve a faction rank of at least two before riding a war horse!
      return undefined;
    }

    const WAR_HORSE_SILVER = 500,
      WAR_HORSE_GOLD = 3000;

    function sellWarHorse(vendor: Creature, by: Being): void {
      const town = TOWNS.find((t) => tstate(t.key).vendors.some((v) => v.serial === vendor.serial));
      const f = defOf(town ? tstate(town.key).owner : undefined);
      if (!f || member(by.serial)?.faction !== f.key) return by.tellCliloc(1042201, vendor); // You are not in my faction, I cannot sell you a horse!
      warHorseConfirm(WAR_HORSE_SILVER, WAR_HORSE_GOLD).showThen(by, (answer) => {
        if (answer?.pressed !== true) return;
        const pets = use<Pets>('pets');
        if (pets?.handsFull(by)) return by.tellCliloc(1049607); // You have too many followers to control that creature.
        if (silverOf(by) < WAR_HORSE_SILVER) return by.tellCliloc(1042204); // You do not have enough silver.
        if (by.gold < WAR_HORSE_GOLD) return by.tellCliloc(1042205); // You do not have enough gold.
        if (!paySilver(by, WAR_HORSE_SILVER) || !by.pay(WAR_HORSE_GOLD)) return;
        const horse = shard.spawn(f.warHorse, { map: by.map, x: by.x, y: by.y, z: by.z });
        if (horse) pets?.adopt(horse, by);
      });
    }

    // ---- traps -------------------------------------------------------------------------

    function placeTrap(deed: Thing, by: Being): void {
      const of = String(deed.data['faction'] ?? '');
      const kind = deed.kind?.replace(/ deed$/, '') ?? '';
      const type = TRAP_KINDS[kind];
      if (!type || !deed.holder?.is(by)) return;
      const mine = member(by.serial)?.faction;
      if (!mine) return by.tellCliloc(1010353); // Only faction members may place faction traps
      if (mine !== of) return by.tellCliloc(1010354); // You may only place faction traps created by your faction
      const s = fstate(mine);
      const traps = (s.traps ?? []).filter((t) => shard.thing(t.serial));
      if (traps.length >= MAX_TRAPS) return by.tellCliloc(1010358); // Your faction already has the maximum number of traps placed
      const problem = trapProblem(by, mine, type.allowed, traps);
      if (problem) return by.tellCliloc(problem);
      const trap = shard.create(kind, { map: by.map, x: by.x, y: by.y, z: by.z });
      if (!trap) return;
      trap.place({ map: by.map, x: by.x, y: by.y, z: by.z });
      trap.setFixed(true);
      trap.set('faction', mine);
      trap.setHidden(true);
      deed.consume(1);
      saveF(mine, {
        ...fstate(mine),
        traps: [...traps, { serial: trap.serial, kind, placer: by.serial, placed: Date.now() }],
      });
      by.tellCliloc(1010360); // You arm the trap and carefully hide it from view
    }

    function trapProblem(
      by: Being,
      faction: string,
      allowed: 'stronghold' | 'any town' | 'own town',
      traps: Trap[],
    ): number | undefined {
      if (by.map !== FACET || engine.houseAt(by)) return 502956; // You cannot place a trap on that.
      if (
        engine.era.atLeast('ml') &&
        traps.some((t) => {
          const at = shard.thing(t.serial)?.spot;
          return at && at.x === by.x && at.y === by.y;
        })
      )
        return 1075263; // There is already a trap belonging to your faction at this location.
      if (allowed === 'stronghold' && !within(strongholdOf(defOf(faction)!).area, by.x, by.y))
        return 1010355; // This trap can only be placed in your stronghold
      const town = townAt(by);
      if (allowed === 'any town' && !town) return 1010356; // This trap can only be placed in a faction town
      if (allowed === 'own town' && (!town || tstate(town.key).owner !== faction)) return 1010357; // This trap can only be placed in a town your faction controls
      return undefined;
    }

    const trapOf = (thing: Thing): { faction: string; trap: Trap } | undefined => {
      for (const f of FACTIONS) {
        const trap = (fstate(f.key).traps ?? []).find((t) => t.serial === thing.serial);
        if (trap) return { faction: f.key, trap };
      }
      return undefined;
    };

    function trapStepped(thing: Thing, who: Being): void {
      const found = trapOf(thing);
      const spot = thing.spot;
      if (!found || !spot || who.dead || (who.hidden && who.isStaff)) return;
      const theirs = factionOf(who);
      if (!theirs || theirs === found.faction) return;
      const type = TRAP_KINDS[found.trap.kind]!;
      thing.setHidden(true);
      engine.sparkle({ map: thing.map ?? FACET, ...spot }, type.effect, type.sound);
      if (type.poisons) who.poison(4);
      else who.damage(40 + dice(6, 10));
      who.tellCliloc(type.attack);
      // Its placer is paid for whoever falls for it: twenty silver, or forty if it kills.
      const placer = shard.being(found.trap.placer);
      const victim = member(who.serial);
      if (!placer || !victim || victim.points <= 0) return;
      const credited = Object.fromEntries(
        Object.entries(victim.credited ?? {}).filter(([, at]) => Date.now() - at < CREDIT_PERIOD),
      );
      if (credited[String(placer.serial)] !== undefined) return;
      const silver = awardSilver(placer, found.faction, who.dead ? 40 : 20);
      saveMember(who.serial, {
        ...member(who.serial)!,
        credited: { ...credited, [String(placer.serial)]: Date.now() },
      });
      if (silver <= 0) return;
      if (who.dead)
        placer.tellCliloc(1042736, undefined, {
          args: `${silver.toLocaleString('en-US')} silver\t${who.name}`,
        }); // You have earned ~1_SILVER_AMOUNT~ pieces for vanquishing ~2_PLAYER_NAME~!
      else
        placer.tell(
          `You have earned ${silver} silver pieces because ${who.name} fell for your trap.`,
        );
    }

    /** Detecting Hidden at a spot: a faction member may see the traps of others there, for a minute. */
    function revealTraps(by: Being, at: Spot, range: number): number {
      if (!member(by.serial)) return 0;
      let found = 0;
      for (const f of FACTIONS) {
        for (const t of fstate(f.key).traps ?? []) {
          const trap = shard.thing(t.serial);
          const spot = trap?.spot;
          if (
            !trap ||
            !spot ||
            trap.map !== by.map ||
            Math.max(Math.abs(spot.x - at.x), Math.abs(spot.y - at.y)) > range
          )
            continue;
          if (
            !by.checkSkill(
              'Detecting Hidden',
              Math.min(1, Math.max(0, (by.skill('Detecting Hidden') - 80) / 20)),
              trap,
            )
          )
            continue;
          by.tellCliloc(1042712, undefined, { args: ` ${defOf(f.key)?.name ?? ''}` }); // You reveal a trap placed by a faction:
          trap.setHidden(false);
          after(60, () => shard.thing(t.serial)?.setHidden(true));
          found++;
        }
      }
      return found;
    }

    /** Remove Trap aimed at a faction's trap: true if it was one, whatever came of it. */
    /**
     * Remove Trap on a faction trap: a member of another faction with a
     * removal kit, for silver; or the one who placed it, or their faction's
     * commander, who need no kit and earn nothing, and from Mondain's Legacy
     * on take it up without a check of their skills.
     */
    function disarmTrap(by: Being, thing: Thing): boolean {
      const found = trapOf(thing);
      if (!found) return false;
      const mine = member(by.serial)?.faction;
      const owner =
        found.trap.placer === by.serial || fstate(found.faction).commander === by.serial;
      if (!mine) return (void by.tellCliloc(1010538), true); // You may not disarm faction traps unless you are in an opposing faction
      if (mine === found.faction && !owner) return (void by.tellCliloc(1010537), true); // You may not disarm traps set by your own faction!
      const kit = by.pack?.contents().find((t) => t.kind === 'faction trap removal kit');
      if (!owner && !kit) return (void by.tellCliloc(1042530), true); // You must have a trap removal kit at the base level of your pack to disarm a faction trap.
      const odds = (skill: string): number => Math.min(1, Math.max(0, (by.skill(skill) - 80) / 20));
      if (
        (owner && engine.era.atLeast('ml')) ||
        (by.checkSkill('Remove Trap', odds('Remove Trap'), thing) &&
          by.checkSkill('Tinkering', odds('Tinkering'), thing))
      ) {
        by.tellCliloc(TRAP_KINDS[found.trap.kind]!.disarm);
        if (!owner) {
          const silver = awardSilver(by, mine, 100);
          if (silver > 0)
            by.tellCliloc(1008113, undefined, { args: silver.toLocaleString('en-US') }); // You have been granted faction silver for removing the enemy trap :
        }
        thing.remove();
        saveF(found.faction, {
          ...fstate(found.faction),
          traps: (fstate(found.faction).traps ?? []).filter((t) => t.serial !== thing.serial),
        });
      } else by.tellCliloc(502372); // You fail to disarm the trap... but you don't set it off
      if (owner || !kit) return true;
      const charges = Number(kit.data['charges'] ?? 25) - 1;
      if (charges <= 0) {
        kit.remove();
        by.tellCliloc(1042531); // You have used all of the parts in your trap removal kit.
      } else kit.set('charges', charges);
      return true;
    }

    // From Age of Shadows on a trap is gone after a day; and a faction member near one may sense it.
    every(600, () => {
      for (const f of FACTIONS) {
        const s = fstate(f.key);
        const kept = (s.traps ?? []).filter((t) => {
          const thing = shard.thing(t.serial);
          if (thing && engine.era.atLeast('aos') && Date.now() - t.placed > DAY) thing.remove();
          return shard.thing(t.serial) !== undefined;
        });
        if (kept.length !== (s.traps ?? []).length) saveF(f.key, { ...s, traps: kept });
      }
    });

    onArrive((who) => {
      if (!who.isPlayer || !member(who.serial) || who.map !== FACET) return;
      const chance = (who.skill('Detecting Hidden') - 80) / 20;
      if (chance <= 0) return;
      for (const f of FACTIONS) {
        for (const t of fstate(f.key).traps ?? []) {
          const spot = shard.thing(t.serial)?.spot;
          if (spot && who.distanceTo(spot) <= 6 && Math.random() < chance) who.tellCliloc(1010154); // [Faction Trap]
        }
      }
    });

    // ---- raising it all ----------------------------------------------------------------

    function place(
      what: string,
      at: readonly [number, number, number],
      name: string,
      set: Record<string, unknown>,
      hue = 0,
    ): number {
      const spot = { map: FACET, x: at[0], y: at[1], z: at[2] };
      const thing = shard.create(what, spot);
      if (!thing) return 0;
      thing.place(spot);
      thing.setFixed(true);
      thing.rename(name);
      if (hue) thing.setHue(hue);
      for (const [key, value] of Object.entries(set)) thing.set(key, value);
      return thing.serial;
    }

    function generate(): number {
      const things: Record<string, number> = { ...(built()?.things ?? {}) };
      let made = 0;
      const put = (key: string, make: () => number): void => {
        if (things[key] && shard.thing(things[key]!)) return;
        const serial = make();
        if (serial) [things[key], made] = [serial, made + 1];
      };
      for (const town of TOWNS) {
        const owner = defOf(tstate(town.key).owner);
        put(`town:${town.key}`, () =>
          place(
            'faction monolith',
            town.monolith,
            `The Faction Town Sigil Monolith of ${town.name}`,
            { town: town.key },
            owner?.primary,
          ),
        );
        put(`townstone:${town.key}`, () =>
          place('faction town stone', town.stone, `Faction Town Stone of ${town.name}`, {
            town: town.key,
          }),
        );
      }
      for (const f of FACTIONS) {
        const hold = strongholdOf(f);
        put(`join:${f.key}`, () =>
          place('faction join stone', hold.joinStone, signupName(f), { faction: f.key }, f.join),
        );
        put(`stone:${f.key}`, () =>
          place('faction stone', hold.factionStone, stoneName(f), { faction: f.key }),
        );
        TOWNS.forEach((town, i) =>
          put(`${f.key}:${town.key}`, () =>
            place(
              'faction monolith',
              hold.monoliths[i]!,
              `The Faction Sigil Monolith of ${town.name}`,
              { town: town.key, faction: f.key },
              f.primary,
            ),
          ),
        );
      }
      store.set('built', { things });
      // Each faction's clocks, for its election and its kill points' withering, run from now.
      for (const f of FACTIONS)
        if (store.get<FactionState>(`faction:${f.key}`) === undefined) saveF(f.key, fstate(f.key));
      // Each town's sigil, on its monolith, if it has none yet.
      for (const town of TOWNS) {
        if (sstate(town.key) && shard.thing(sstate(town.key)!.serial)) continue;
        const monolith = shard.thing(things[`town:${town.key}`] ?? 0);
        if (!monolith?.spot) continue;
        const sigil = shard.create('faction sigil', {
          map: FACET,
          x: monolith.spot.x,
          y: monolith.spot.y,
          z: (monolith.spot.z ?? 0) + 18,
        });
        if (!sigil) continue;
        sigil.set('town', town.key);
        saveS(town.key, { serial: sigil.serial, last: monolith.serial, placed: false });
        setOn(town.key, sigil, monolith);
        made++;
      }
      // The sigils have their towns' own pictures.
      for (const town of TOWNS) {
        const sigil = shard.thing(sstate(town.key)?.serial ?? 0);
        if (sigil && sigil.graphic !== town.sigil) engine.setGraphic(sigil, town.sigil);
      }
      return made;
    }

    function remove(): number {
      let taken = 0;
      for (const serial of Object.values(built()?.things ?? {})) {
        const thing = shard.thing(serial);
        if (thing) [taken] = [taken + 1, thing.remove()];
      }
      for (const town of TOWNS) {
        const s = sstate(town.key);
        if (s) {
          clearCarrier(s);
          shard.thing(s.serial)?.remove();
          store.delete(`sigil:${town.key}`);
        }
        for (const hired of [...tstate(town.key).guards, ...tstate(town.key).vendors]) {
          const who = standing(hired);
          if (who) engine.remove(who);
        }
        store.delete(`town:${town.key}`);
      }
      store.delete('built');
      return taken;
    }

    command('factions', {
      access: 'gm',
      usage:
        'factions [remove | status | town <town> <faction|none> | silver <faction> <amount> | kick | ban | unban]',
      help: 'raises the factions on Felucca (stones, monoliths and sigils); with remove takes them away; with status says how each faction and town stands; kick puts the player picked out of their faction, ban bars their account from the factions (and puts its characters out), unban lifts that',
      run(by: Being, args) {
        if (args[0] === 'kick' || args[0] === 'ban' || args[0] === 'unban') {
          const what = args[0];
          return by.pickThen(
            (picked) => {
              const who = picked?.being;
              if (!who?.isPlayer) return by.tell('That is not a player.');
              if (what === 'kick') {
                if (!member(who.serial)) return by.tell('They are not in a faction.');
                removeMember(who.serial);
                who.tell('You have been kicked from your faction.');
                return by.tell('They have been kicked from their faction.');
              }
              const account = who.account?.toLowerCase();
              if (account === undefined) return by.tell('They have no account.');
              if (what === 'unban') {
                const was = banned(account);
                store.delete(`banned:${account}`);
                return by.tell(
                  was
                    ? 'The account may now freely join factions.'
                    : 'The account is not banned from joining factions.',
                );
              }
              by.tell(
                banned(account)
                  ? 'The account is already banned from joining factions.'
                  : 'The account has been banned from joining factions.',
              );
              store.set(`banned:${account}`, Date.now());
              for (const serial of engine.charactersOf(who.account!)) {
                if (!member(serial)) continue;
                removeMember(serial);
                shard.being(serial)?.tell('You have been banned from factions.');
              }
            },
            undefined,
            { ground: false },
          );
        }
        if (args[0] === 'remove')
          return by.tell(`Took away ${remove()} faction stones and monoliths.`);
        if (args[0] === 'status') {
          for (const f of FACTIONS) {
            const s = fstate(f.key);
            by.tell(
              `${f.name}: ${memberSerials(f.key).length} members, commander ${nameOf(s.commander)}, ${s.treasury} silver, tithe ${s.tithe}%, election ${s.election.state}`,
            );
          }
          for (const town of TOWNS) {
            const t = tstate(town.key);
            const s = sstate(town.key);
            by.tell(
              `${town.name}: ${defOf(t.owner)?.name ?? 'neutral'}, ${t.silver} silver, tax ${t.tax}%, sigil ${s?.carrier !== undefined ? `carried by ${nameOf(s.carrier)}` : s?.corrupting ? `being corrupted by ${defOf(s.corrupting)?.name}` : s?.corrupted ? `corrupted by ${defOf(s.corrupted)?.name}` : 'at rest'}`,
            );
          }
          return;
        }
        if (args[0] === 'town') {
          const town = TOWNS.find((t) => t.key === args[1]?.toLowerCase());
          const f = args[2] === 'none' ? undefined : defOf(args[2]?.toLowerCase());
          if (!town || (args[2] !== 'none' && !f))
            return by.tell(
              'Usage: factions town <britain|trinsic|...> <minax|council|true|shadow|none>',
            );
          if (f) capture(town.key, f.key, by);
          else
            saveT(town.key, {
              ...tstate(town.key),
              owner: undefined,
              sheriff: undefined,
              finance: undefined,
            });
          return by.tell(`${town.name} now belongs to ${f?.name ?? 'nobody'}.`);
        }
        if (args[0] === 'silver') {
          const f = defOf(args[1]?.toLowerCase());
          const amount = Number(args[2]);
          if (!f || !Number.isFinite(amount))
            return by.tell('Usage: factions silver <faction> <amount>');
          const s = fstate(f.key);
          saveF(f.key, { ...s, treasury: Math.max(0, s.treasury + amount) });
          return by.tell(`The ${f.name} now have ${fstate(f.key).treasury} silver.`);
        }
        by.tell(`Raised ${generate()} faction stones, monoliths and sigils.`);
      },
    });

    provide('factions', {
      factionOf,
      carriesSigil: (who: Being) => TOWNS.some((town) => sstate(town.key)?.carrier === who.serial),
      enemies,
      enemiesOf,
      rankOf,
      inStronghold,
      stealSigil,
      generate,
      remove,
      mayRide,
      isWarHorse,
      offerImbue,
      placeTrap,
      trapStepped,
      /** Whether others may walk through someone as if they were not there: a faction shopkeeper, from Mondain's Legacy on. */
      mayWalkThrough: (who: Being) =>
        engine.era.atLeast('ml') &&
        TOWNS.some((town) => tstate(town.key).vendors.some((v) => v.serial === who.serial)),
      revealTraps,
      disarmTrap,
      useJoinStone,
      useFactionStone,
      useTownStone,
      useSigil,
      sigilTooltip,
      sellWarHorse,
      guardThink,
      guardHeard,
      guardNotice,
      members: (faction: string) => memberSerials(faction),
      /** Whether someone is in the three days of quitting their faction (game/social/guilds-se.ts will not recruit them). */
      leaving: (serial: number) => member(serial)?.leaving !== undefined,
      status: () => ({
        raised: built() !== undefined,
        factions: FACTIONS.map((f) => ({
          key: f.key,
          name: f.name,
          members: memberSerials(f.key).length,
          commander: fstate(f.key).commander === undefined ? null : nameOf(fstate(f.key).commander),
          treasury: fstate(f.key).treasury,
          tithe: fstate(f.key).tithe,
          election: fstate(f.key).election.state,
          traps: (fstate(f.key).traps ?? []).length,
        })),
        towns: TOWNS.map((town) => {
          const t = tstate(town.key);
          const s = sstate(town.key);
          return {
            name: town.name,
            owner: defOf(t.owner)?.name ?? null,
            silver: t.silver,
            tax: t.tax,
            guards: t.guards.length,
            vendors: t.vendors.length,
            sigil: !s
              ? null
              : s.carrier !== undefined
                ? 'carried'
                : s.corrupting
                  ? 'corrupting'
                  : s.corrupted
                    ? 'corrupted'
                    : s.purificationStart !== undefined
                      ? 'purifying'
                      : 'at rest',
          };
        }),
      }),
      pointsOf: (serial: number) => member(serial)?.points,
      setPoints: (serial: number, points: number) => {
        const m = member(serial);
        if (m) saveMember(serial, { ...m, points });
      },
      townOf: (town: string) => ({ ...tstate(town) }),
      sigilOf: (town: string) => (sstate(town) ? { ...sstate(town)! } : undefined),
      treasuryOf: (faction: string) => fstate(faction).treasury,
      commanderOf: (faction: string) => fstate(faction).commander,
      setCommander: (faction: string, serial: number | undefined) =>
        saveF(faction, { ...fstate(faction), commander: serial }),
    } satisfies Factions & Record<string, unknown>);
  },
  {
    about:
      'Factions: Minax, the Council of Mages, the True Britannians and the Shadowlords; kill points, silver and ranks; sigils, towns, sheriffs, guards and elections. Until High Seas, whose Publish 86 ended them (factions-ended.ts).',
    until: 'hs',
  },
);
