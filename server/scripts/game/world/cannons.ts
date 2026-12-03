import { system, type Being, type Spot, type Thing } from '@uojs/server/scripting';
import { Sheet, previews, rgbOf15, windowKind } from '../_ui/index.ts';
import type { Boats } from './boats.ts';
import {
  AMMO,
  CANNON_HITS,
  EJ_AMMO,
  EJ_FUSE_SECONDS,
  EJ_WORK_RANGE,
  MAGAZINE_ITEMS,
  MAGAZINE_KINDS,
  MAGAZINE_STONES,
  PREP_SECONDS,
  REMADE_IN_EJ,
  afterShotEj,
  canLightEj,
  cannonTypes,
  ejStateOf,
  inEj,
  nextStep,
  typeOfSize,
  typeOfState,
  PUMPKIN_CANNON,
  type PrepStep,
  FUSE_SECONDS,
  MATCH_MINUTES,
  NEW_CANNON,
  NITER_GRAPHICS,
  NITER_PER_SIZE,
  NITER_SIZES,
  NO_AMMO,
  PLACE_RANGE,
  POSITIONS,
  SPLASH_DAMAGE,
  TILE_SECONDS,
  WEAR_MOST,
  WORK_RANGE,
  afterShot,
  ammoFor,
  ammoOf,
  canLight,
  cannonFacing,
  cannonGraphic,
  cannonLevel,
  cannonRepair,
  hullDamage,
  impactNear,
  lineOfFire,
  niterChance,
  niterSize,
  positionOf,
  rollDamage,
  type Ammo,
  type AmmoSort,
  type CannonSize,
  type CannonState,
} from './_cannons.ts';
import { DAMAGE_LEVELS, accessRank, unturned, turned } from './_ships.ts';
import { propertyOf } from '../items/_properties.ts';

/**
 * High Seas' ship cannons (Publish 68, 12 October 2010: "Multi-step firing
 * system", "4 new ship ammo types", "Cannon and ammo crafting"), and the
 * fighting between ships they make.
 *
 * - **Placing one.** A light or heavy ship cannon deed (the smith's: 900
 *   ingots and 50 boards, or 1,800 and 75, with Carpentry) is used aboard
 *   one's own galleon (1116625, 1116627), near land or a dock (1116076), on
 *   one of its weapon pads (1116626) with nobody standing on it and no
 *   weapon there already (1116075): the cannon stands there (1116074),
 *   pointing out from the ship: forward at the bow, out to port or to
 *   starboard along the sides. It turns with the ship, and is stowed with it
 *   when it is dry docked, to stand on its pad again when the ship is put
 *   back on the water. A loaded cannon keeps the ship from dry dock
 *   (1116323).
 * - **Working it.** Its crew (crew access, within three tiles) open its
 *   window, which shows where on the ship it stands (1149614 and on), its
 *   four steps and how each stands, and their last four doings at it. Each
 *   step takes a second and a half (two for a heavy cannon), and is undone
 *   if they step more than three tiles off; those near are told of each.
 *   - Clean, with a swab (1149659): a cannon is clean when placed, and
 *     dirty after ten shots since it was swabbed; a dirty cannon will not be
 *     charged.
 *   - Charge, with a powder charge of its size (1149665), used up.
 *   - Load, with a ramrod (1149660), once charged (1116018): the ammunition
 *     picked from the pack, of the cannon's size (cannonball, grapeshot, or
 *     flame or frost shot), one used up.
 *   - Prime, with fuse cord (1149661), once charged and loaded (1116021).
 *   - Fire: with a lit match or a burning torch (1149669), not within a
 *     guarded town; the fuse burns two seconds and the shot goes.
 *   Each charged, loaded or primed step may be undone for what went in back
 *   to the pack: the charge, then the ammunition once the charge is out
 *   (1149662), and the fuse cord at any time (Publish 69: "Fuse chords that
 *   are attached to a cannon can now be removed").
 * - **The shot.** It flies along the way the cannon points, eight tiles for
 *   a light cannon and ten for a heavy, a tenth of a second to the tile,
 *   widening as it goes (_cannons.ts), and strikes the first rank where it
 *   finds anything: a cannonball, or flame or frost shot, a ship there that
 *   is an enemy (or one of the sea's great beasts), one at random as each
 *   tile of it counts; grapeshot everyone there who may be harmed ("Grape
 *   shot – wide area, anti-personnel damage"), 40 to 50 a light charge and
 *   50 to 75 a heavy. A ship takes a seventh of the ball's harm (a light
 *   ball 714, a heavy 928), and its damage, slowing and scuttling are the
 *   boats system's; a cannon within a tile of where it lands takes as much.
 *   Flame and frost shot do 35 besides to each within a tile of where they
 *   land ("deals AOE damage near point of impact"), of fire or cold and
 *   physical halves. A player's shot wears the cannon 0 to 4 of its 100;
 *   with none left it is destroyed (1116297). Its damage shows (1116606 to
 *   1116608), and a severely damaged cannon will not fire (1116608). A
 *   crewman mends it with iron ingots from the pack and the hold (1116603,
 *   1116605), and an officer dismantles it into its deed when it is clean,
 *   empty and whole (1116321, 1116322).
 * - **Who may fire on whom.** A ship is fired on only as an enemy (boats.ts
 *   `isEnemy`): anywhere but under Trammel's rules, any ship; under them a
 *   pirate's or a merchant's, never another player's. Grapeshot and the sea's
 *   beasts are fired on as anyone may harm them. A ship struck is a blow
 *   against its owner, if they are aboard and may be harmed; otherwise
 *   against the most trusted one aboard who may be; and a ship with nobody
 *   aboard of an innocent's is a crime to fire on.
 * - **The supplies.** Saltpeter (Publish 68.3) from the docks alchemists
 *   and from niter deposits: a miner digging ore in a dungeon (a bank of it
 *   at most once every five minutes) or from aboard a ship (a third less
 *   likely) may uncover one (1149918), Small to Gigantic, forty strikes of a
 *   pick to a size, each from 60 Mining to 100 a saltpeter (two now and then
 *   past 100: 1149924; 1149923), gone when spent or left an hour. Black
 *   powder, matchcord, fuse cord and potash are an alchemist's, charcoal a
 *   cook's, the powder charges a tailor's, the ammunition and the cannons'
 *   deeds a smith's, the ramrod, the swab and matches a tinker's.
 *
 * Some of it is easy to get wrong, and is done as the game does: flame and
 * frost shot load as any other ammunition; the menu's Load takes the ramrod
 * and the charge too; what is unloaded goes to the pack, not the ground;
 * taking the fuse out does not ask for the cannon to be unloaded first; a
 * sea beast takes what a hull would from a ball (not seventy-five times its
 * whole harm); and a mended cannon's percentage is told as it now stands.
 *
 * **Endless Journey** (Publish 104, Rising Tide, 19 March 2019) reworked
 * them, and from it these are the rules:
 *
 * - The light cannon is the culverin and the heavy the carronade (their
 *   deeds the smith's, of the same metal and wood); the blundercannon, of
 *   twelve tiles, is the Black Market's (game/features/rising-tide/index.ts). Each reaches ten
 *   tiles, and its steps take a second and a half (the culverin) or two.
 * - **The magazine.** "Cannons are now containers": what is dropped on one
 *   (or into it, opened) goes into its magazine, three piles of powder
 *   charges, ammunition and fuse cord at most, of 300 stones (1074836,
 *   1080017), by its crew alone, who alone take from it. Its tooltip counts
 *   them.
 * - **PREP and FIRE.** Opened by its crew from aboard and within two tiles,
 *   its window has PREP, or once it is ready UNLOAD and FIRE. PREP readies it
 *   with a ramrod from the pack (four seconds, 1149641), then charges, loads
 *   and primes it from the magazine, each in its step's time (1116014, 1158932
 *   and 1158939 where the magazine lacks one), on through every step while
 *   its worker is aboard: one who leaves the ship stops it (1149675 to
 *   1149678; the crew aboard are told, 1116052 to 1116054), and PREP resumes
 *   it (1149679 to 1149682). One worker at a time. A cannonball of any sort
 *   is loaded before grapeshot. FIRE wants a lit match or a burning torch
 *   (1149669); the fuse burns a second and a half. UNLOAD, from the window or
 *   an officer's menu, puts the fuse, the shot (grapeshot as grapeshot) and
 *   the charge back in the magazine, or the pack where it is full, whatever
 *   of them is in it. Nothing is swabbed.
 * - **The shot** is as before, but a cannonball also strikes what is struck
 *   as a creature is (a plunderbeacon) with its whole harm, and grapeshot does
 *   100 to 150.
 * - A cannon is dismantled only with its magazine empty; a metallic dye tub
 *   colours a placed one (by its officers); Felucca's niter is sought with a
 *   thousand more luck.
 * - **A world that comes to Endless Journey** has every High Seas cannon
 *   remade as a culverin or a carronade where it stands, with what was in it
 *   (its shot by its new kind) and its wear, and every deed, ball, grapeshot
 *   and powder charge anywhere remade as Endless Journey's, each pile keeping
 *   its amount ("All existing cannons must be dismantled and replaced"; one of
 *   the reference servers turned a whole stack into one, and the other lost
 *   what a cannon held). A ship dry docked before comes back with them too.
 *
 * Not followed from the reference servers: Unload only once the cannon was
 * wholly ready; the paused words never sent; a match refused (the notes: "The
 * match can still fire a cannon"); the frost cannonball's 30 to 50.
 *
 * NPC ships (High Seas' pirates and merchants, which are for later) use
 * `arm`, `ready`, `fire` and `targets`, and hear of their ships being struck
 * by `whenHit`. Kept: which cannons each ship has (each cannon keeps its own
 * state in its data). Offered as "cannons".
 */

type MenuEntry = { cliloc: number; range: number; enabled?: boolean; run: () => void };
/** What a shot may strike on a tile of its way: a ship, someone, or (from Endless Journey) a thing struck as a creature is. */
type Mark = { ship?: number; being?: Being; thing?: Thing; tile: { x: number; y: number } };

export interface Cannons {
  useDeed(deed: Thing, by: Being): void;
  useCannon(cannon: Thing, by: Being): void;
  useMatch(match: Thing, by: Being): void;
  tooltip(cannon: Thing): { cliloc: number; args?: string }[];
  niterSizeOf(deposit: Thing): string | undefined;
  thingMenu(viewer: Being, thing: Thing): MenuEntry[];
  /** For the boats system. */
  shipChanged(ship: number): void;
  shipGone(ship: number): void;
  of(ship: number): number[];
  loaded(ship: number): boolean;
  stow(ship: number, emptyInto?: Thing): unknown[];
  restore(ship: number, stowed: readonly unknown[]): void;
  /** For NPC ships and staff: a cannon of a size on every free pad of a galleon; how many were placed. */
  arm(ship: number, size: CannonSize): number;
  /** Makes a cannon ready to fire at once, swabbed, charged, loaded with a sort of shot and primed, with nothing used up. */
  ready(cannon: number, sort?: AmmoSort): boolean;
  /** Lights a ready cannon's fuse: the shot goes two seconds later. By someone, or nobody (an NPC ship's own gunner). */
  fire(cannon: number, by?: Being): boolean;
  /** What a cannon's shot would find now: the ships and those it would strike, nearest rank first (from Endless Journey, things struck as creatures are too). */
  targets(cannon: number): { ships: number[]; beings: Being[]; things: Thing[] };
  /** From Endless Journey: something dropped onto a cannon, for its magazine. */
  magazineReceive(cannon: Thing, given: Thing, by: Being): boolean;
  /** From Endless Journey: a metallic dye tub used on a placed cannon; undefined for anything else. */
  dyeCannon(thing: Thing, by: Being, hue: number): boolean | undefined;
  /** From Endless Journey: PREP pressed, as the window's button does. */
  prep(cannon: Thing, by: Being): void;
  /** From Endless Journey: High Seas' cannons and supplies remade as Endless Journey's; how many things. */
  convert(): number;
  /** Hears of every ship a shot strikes: the ship, who fired (if anyone), and the harm to its hull. */
  whenHit(handler: (ship: number, by: Being | undefined, damage: number) => void): void;
  /** For gathering: a dig that uncovers a niter deposit in place of ore. */
  found(by: Being, at: { map: number; x: number; y: number }): boolean;
  mineNiter(by: Being, deposit: Thing, wear: () => void): void;
}

/** The cannon's window, a kind of its own so that it stays open beside others. */
const WINDOW_KIND = windowKind(0x4361, import.meta.url, 'a High Seas cannon');
const LIT_MATCH = 2578;
const LIT_TORCH = 0x0a12;
/** The look of a cannon's shot leaving it, of a ball striking, and their sounds. */
const MUZZLE = 14120;
const STRIKES = [14000, 14013] as const;
const FIRE_SOUND = 0x664;
const STRIKE_SOUND = 0x207;
const FUSE_SOUND = 0x666;
const MATCH_SOUND = 0x047;
/** The sea's great beasts, which cannonballs strike: Osiredon the Scalis Enforcer, Charybdis, Corgul. */
export const SEA_BEASTS: ReadonlySet<string> = new Set([
  'osiredon',
  'charydbis',
  'corgulthesoulbinder',
]);
/** A dungeon's bank of ore is looked at for niter at most once in five minutes. */
const NITER_BANK_SECONDS = 300;
const NITER_TRIES = 50;
const IRON_INGOTS = 0x1bf2;
const FELUCCA = 0;
const FELUCCA_LUCK = 1000;
/** What a cannon's step is called as it starts, resumes, stops and is done, and what is said when the magazine lacks it (Endless Journey's words). */
const STEP_WORDS: Readonly<
  Record<
    PrepStep,
    { start: number; resumed: number; stopped: number; done: number; paused?: number }
  >
> = {
  prep: { start: 1149641, resumed: 1149679, stopped: 1149675, done: 1149641 },
  charge: { start: 1149644, resumed: 1149680, stopped: 1149676, done: 1149646, paused: 1116052 },
  load: { start: 1149647, resumed: 1149681, stopped: 1149677, done: 1149649, paused: 1116053 },
  prime: { start: 1149650, resumed: 1149682, stopped: 1149678, done: 1149652, paused: 1116054 },
};
/** The window of an Endless Journey cannon: a kind of its own, as High Seas' is. */
const EJ_WINDOW_KIND = windowKind(0x4362, import.meta.url, 'an Endless Journey cannon');

// ---- the windows, as the game sends them ---------------------------------------------------

/** What a High Seas cannon's window shows: where it stands, each step done or not, the shot (its name's words), and its operator's last doings. */
export interface CannonView {
  /** Where it stands on its ship: 0 to 7, as POSITIONS names them. */
  position: number;
  cleaned: boolean;
  charged: boolean;
  ammo?: number;
  primed: boolean;
  /** Primed and loaded: FIRE in place of REMOVE. */
  canLight: boolean;
  /** The client's words for its operator's last doings, the newest last (four at most). */
  actions: readonly number[];
}

/** Where on its ship the aft cannon stands, by POSITIONS: the last. */
const AFT = 7;

/**
 * A cannon window's title, where on the ship it stands: the client's words
 * for each place from the bow (1149614) to aft starboard (1149620). The
 * client has none for the aft cannon (the number after aft starboard's is a
 * lava fisher's "You need to be closer to the lava to fish!"), so its title
 * is written in the same words and colour.
 */
function positionTitle<T>(
  sheet: Sheet<T>,
  at: readonly [x: number, y: number, width: number, height: number],
  position: number,
  color: number,
): Sheet<T> {
  const [x, y, width, height] = at;
  if (position !== AFT) return sheet.cliloc(x, y, width, height, 1149614 + position, color);
  return sheet.html(
    x,
    y,
    width,
    height,
    `<BASEFONT COLOR=${rgbOf15(color)}><CENTER>Aft Cannon Control</CENTER></BASEFONT>`,
  );
}

/**
 * A High Seas cannon's window, as the game sends it: CLEAN, CHARGE, LOAD and
 * PRIME (or REMOVE, or FIRE), numbered 1 to 4 for macros, each step's state
 * in green or red, and its operator's last doings, the newest at the foot.
 */
export function cannonSheet(view: CannonView): Sheet<'clean' | 'charge' | 'load' | 'prime'> {
  const [white, green, red] = [0xffffff, 5057, 28776];
  const sheet = new Sheet<'clean' | 'charge' | 'load' | 'prime'>({
    width: 300,
    height: 200,
    frame: 2620,
    kind: WINDOW_KIND,
    at: [50, 50],
  });
  const label = (x: number, y: number, cliloc: number, color: number, args?: string) =>
    sheet.cliloc(x, y, 100, 16, cliloc, { color, ...(args ? { args } : {}) });
  positionTitle(sheet, [0, 10, 300, 16], view.position, 21758);
  label(45, 40, 1149626, white); // CLEAN
  label(45, 60, view.charged ? 1149629 : 1149630, white); // REMOVE / CHARGE
  label(45, 80, view.ammo !== undefined ? 1149629 : 1149635, white); // REMOVE / LOAD
  label(45, 100, !view.primed ? 1149637 : view.canLight ? 1149638 : 1149629, white); // PRIME / FIRE / REMOVE
  label(150, 40, view.cleaned ? 1149627 : 1149628, view.cleaned ? green : red);
  label(150, 60, view.charged ? 1149631 : 1149632, view.charged ? green : red);
  if (view.ammo !== undefined) label(150, 80, 1114057, green, `#${view.ammo}`);
  else label(150, 80, 1149636, red);
  label(150, 100, view.primed ? 1149640 : 1149639, view.primed ? green : red);
  (['clean', 'charge', 'load', 'prime'] as const).forEach((step, i) =>
    sheet.button(10, 40 + i * 20, step, [0xfa5, 0xfa7], { id: i + 1 }),
  );
  view.actions
    .slice()
    .reverse()
    .forEach((cliloc, i) =>
      sheet.cliloc(10, 170 - i * 16, 285, 20, cliloc, i === 0 ? 29315 : 12684),
    );
  return sheet;
}

/** What an Endless Journey cannon's window shows: where it stands, whether it is ready to fire, its state, and its operator's last doings. */
export interface CannonViewEj {
  position: number;
  /** Ready to fire: UNLOAD and FIRE in place of PREP. */
  ready: boolean;
  charged: boolean;
  ammo?: number;
  primed: boolean;
  /** The client's words for its operator's last doings, the newest last (three at most). */
  actions: readonly number[];
}

/**
 * An Endless Journey cannon's window, as the game sends it: PREP (numbered
 * 1), or UNLOAD and FIRE (8 and 6) once ready, its STATUS, and its
 * operator's last doings, the newest in gold.
 */
export function cannonSheetEj(view: CannonViewEj): Sheet<'prep' | 'fire' | 'unload'> {
  const [white, gold, green, red] = [0x7fff, 0x7fe7, 0x1fe7, 0x7ce7];
  const sheet = new Sheet<'prep' | 'fire' | 'unload'>({
    width: 250,
    height: 175,
    frame: 0x6db,
    kind: EJ_WINDOW_KIND,
    at: [100, 100],
  });
  const line = (
    x: number,
    y: number,
    cliloc: number,
    color: number,
    args?: string,
    width?: number,
  ) =>
    sheet.cliloc(x, y, width ?? (x === 10 ? 230 : 115), 18, cliloc, {
      color,
      ...(args ? { args } : {}),
    });
  // Numbered as the game numbered them, for macros: PREP 1, FIRE 6, UNLOAD 8.
  const press = (y: number, value: 'prep' | 'fire' | 'unload', id: number) =>
    sheet.button(10, y, value, [0xfa5, 0xfa7], { id });
  positionTitle(sheet, [10, 10, 230, 18], view.position, 0x3dff);
  line(115, 35, 1158934, gold, undefined, 70); // STATUS
  if (view.ready) {
    press(35, 'unload', 8);
    line(45, 35, 1149985, white, undefined, 70); // UNLOAD
    press(89, 'fire', 6);
    line(45, 89, 1149638, white, undefined, 70); // FIRE
  } else {
    press(35, 'prep', 1);
    line(45, 35, 1158890, white, undefined, 70); // PREP
  }
  line(115, 53, view.charged ? 1149631 : 1149632, view.charged ? green : red); // Charged / Not Charged
  if (view.ammo !== undefined) line(115, 71, 1114057, green, `#${view.ammo}`);
  else line(115, 71, 1149636, red); // Not Loaded
  line(115, 89, view.primed ? 1149640 : 1149639, view.primed ? green : red); // Primed / No Fuse
  view.actions.forEach((cliloc, i) =>
    line(10, 112 + i * 18, cliloc, i === view.actions.length - 1 ? gold : 0x3def),
  );
  return sheet;
}

previews(
  'cannon',
  {
    'just come to': () =>
      cannonSheet({
        position: 0,
        cleaned: true,
        charged: false,
        primed: false,
        canLight: false,
        actions: [1149653],
      }),
    'ready to fire': () =>
      cannonSheet({
        position: 5,
        cleaned: true,
        charged: true,
        ammo: AMMO[0]!.name,
        primed: true,
        canLight: true,
        actions: [1149653, 1149646, 1149649, 1149652],
      }),
    'the aft cannon, whose title is written out': () =>
      cannonSheet({
        position: AFT,
        cleaned: false,
        charged: false,
        primed: false,
        canLight: false,
        actions: [],
      }),
  },
  {
    description: "A ship's cannon of High Seas: swabbed, charged, loaded and primed, then fired.",
    file: import.meta.url,
  },
);
previews(
  'cannon (Endless Journey)',
  {
    'to prepare': () =>
      cannonSheetEj({
        position: 2,
        ready: false,
        charged: false,
        primed: false,
        actions: [1149653],
      }),
    'ready to fire': () =>
      cannonSheetEj({
        position: 6,
        ready: true,
        charged: true,
        ammo: AMMO[0]!.name,
        primed: true,
        actions: [1149641, 1149646, 1149652],
      }),
    'the aft cannon': () =>
      cannonSheetEj({
        position: AFT,
        ready: false,
        charged: false,
        primed: false,
        actions: [],
      }),
  },
  {
    description:
      "A ship's cannon from Endless Journey: PREP readies it, step by step, from its magazine.",
    file: import.meta.url,
  },
);

export default system(
  'cannons',
  ({ engine, shard, store, provide, use, every, forbid, after, onLogout }) => {
    const hs = (): boolean => engine.era.atLeast('hs');
    // From Endless Journey, Publish 104's cannons: the magazine and PREP (see the end of the file's notes).
    const ej = (): boolean => engine.era.atLeast('ej');
    const boats = (): (Boats & { describe(ship: number): unknown }) | undefined => use('boats');
    const law = () =>
      use<{
        harmful(by: Being, to: Being): void;
        criminalAction(who: Being, announce: boolean): void;
      }>('law');
    const combat = () =>
      use<{
        harm(
          target: Being,
          amount: number,
          kinds: Partial<Record<string, number>>,
          from?: Being,
        ): void;
      }>('combat');

    // ---- what each cannon is, and which a ship has ------------------------------------

    const stateOf = (cannon: Thing): CannonState | undefined => {
      const state = cannon.data['cannon'];
      return state && typeof state === 'object' ? (state as CannonState) : undefined;
    };
    const shipOfCannon = (cannon: Thing): number | undefined => {
      const ship = cannon.data['ship'];
      return typeof ship === 'number' ? ship : undefined;
    };
    const setState = (cannon: Thing, state: CannonState): void => cannon.set('cannon', state);
    const listOf = (ship: number): number[] => store.get<number[]>(`ship:${ship}`) ?? [];
    const setList = (ship: number, list: number[]): void =>
      list.length > 0 ? store.set(`ship:${ship}`, list) : store.delete(`ship:${ship}`);
    const cannonsOf = (ship: number): Thing[] =>
      listOf(ship).flatMap((serial) => {
        const thing = shard.thing(serial);
        return thing?.exists && stateOf(thing) ? [thing] : [];
      });
    const cannonOf = (serial: number): Thing | undefined => {
      const thing = shard.thing(serial);
      return thing?.exists && stateOf(thing) ? thing : undefined;
    };
    const typeOf = (cannon: Thing) => typeOfState(stateOf(cannon) ?? { size: 'light' }, ej());
    const allShips = (): number[] =>
      store
        .keys()
        .filter((key) => key.startsWith('ship:'))
        .map((key) => Number(key.slice(5)));

    /** Where a cannon stands on its ship, as it would facing north. */
    function northOf(cannon: Thing): [number, number] | undefined {
      const ship = shipOfCannon(cannon);
      const info = ship !== undefined ? boats()?.shipInfo(ship) : undefined;
      if (!info || !cannon.spot) return undefined;
      return unturned(cannon.spot.x - info.x, cannon.spot.y - info.y, info.facing);
    }
    /** The way a cannon points, as a quarter. */
    function facingOf(cannon: Thing): number {
      const ship = shipOfCannon(cannon);
      const info = ship !== undefined ? boats()?.shipInfo(ship) : undefined;
      const north = northOf(cannon);
      return info && north ? cannonFacing(north[0], info.facing) : 0;
    }
    function positionOfCannon(cannon: Thing): number {
      const ship = shipOfCannon(cannon);
      const info = ship !== undefined ? boats()?.shipInfo(ship) : undefined;
      const north = northOf(cannon);
      return info && north ? positionOf(info.type, north[0], north[1]) : 0;
    }

    // ---- what is said, and the window ---------------------------------------------------

    /** Each one's last doings at each cannon, by the cannon and the player, in the client's words. */
    const actions = new Map<number, Map<number, number[]>>();
    function act(cannon: Thing, by: Being | undefined, cliloc: number): void {
      if (!by?.isPlayer) return;
      let byCannon = actions.get(cannon.serial);
      if (!byCannon) actions.set(cannon.serial, (byCannon = new Map()));
      const list = byCannon.get(by.serial) ?? [];
      if (list.at(-1) !== cliloc) list.push(cliloc);
      byCannon.set(by.serial, list.slice(-8));
    }
    // What one who has left the game did at the cannons is forgotten.
    onLogout((who) => {
      for (const byCannon of actions.values()) byCannon.delete(who.serial);
    });
    /** Tells everyone within six tiles who can see the cannon, the doer's name filling the words. */
    function area(cannon: Thing, cliloc: number, by: Being | undefined): void {
      if (!cannon.spot) return;
      const at = { map: cannon.map ?? 0, ...cannon.spot };
      for (const who of engine.beingsNear(at, 6))
        if (who.isPlayer && !who.gone && who.lineTo(cannon))
          who.tellCliloc(cliloc, undefined, by ? { args: by.name } : undefined);
    }

    /** Whose window is open at which cannon, and how to take it away. */
    const windows = new Map<number, { cannon: number; close: () => void }>();
    function showWindow(cannon: Thing, by: Being): void {
      if (ej()) return showWindowEj(cannon, by);
      windows.get(by.serial)?.close();
      const state = stateOf(cannon);
      if (!state || !cannon.exists) return void windows.delete(by.serial);
      const doings = actions.get(cannon.serial)?.get(by.serial) ?? [];
      if (doings.length === 0) act(cannon, by, 1149653); // You are now operating the cannon.
      const shown = (actions.get(cannon.serial)?.get(by.serial) ?? []).slice(-4);
      const window = cannonSheet({
        position: positionOfCannon(cannon),
        cleaned: state.cleaned,
        charged: state.charged,
        ...(state.ammo !== undefined ? { ammo: ammoOf(state.ammo)?.name ?? NO_AMMO } : {}),
        primed: state.primed,
        canLight: canLight(state),
        actions: shown,
      });
      const close = window.showThen(by, (answer) => {
        if (windows.get(by.serial)?.cannon === cannon.serial) windows.delete(by.serial);
        // Still within reach, and still of the crew: access may have been taken away while the window stood open.
        if (!answer || !cannon.exists || !inReach(cannon, by) || !isCrew(cannon, by)) return;
        const now = stateOf(cannon);
        if (!now) return;
        if (answer.pressed === 'clean') tryClean(cannon, by);
        else if (answer.pressed === 'charge')
          void (now.charged ? removeCharge(cannon, by) : tryCharge(cannon, by));
        else if (answer.pressed === 'load')
          void (now.ammo !== undefined ? removeLoad(cannon, by) : tryLoad(cannon, by));
        else if (answer.pressed === 'prime')
          void (!now.primed
            ? tryPrime(cannon, by)
            : canLight(now)
              ? tryLight(cannon, by)
              : removePrime(cannon, by));
        if (!windows.has(by.serial)) showWindow(cannon, by);
      });
      windows.set(by.serial, { cannon: cannon.serial, close });
    }
    /** A window open at this cannon is shown again, as it now stands. */
    function refresh(cannon: Thing, by: Being | undefined): void {
      if (by && windows.get(by.serial)?.cannon === cannon.serial) showWindow(cannon, by);
    }
    // A window is taken away from one who has gone more than three tiles from the cannon.
    every(1, () => {
      for (const [serial, open] of [...windows]) {
        const who = shard.being(serial);
        const cannon = cannonOf(open.cannon);
        if (
          !who ||
          who.gone ||
          !cannon ||
          !inReach(cannon, who) ||
          (ej() && !aboardIts(cannon, who))
        ) {
          open.close();
          windows.delete(serial);
        }
      }
    });

    const inReach = (cannon: Thing, by: Being): boolean =>
      cannon.spot !== undefined &&
      cannon.map === by.map &&
      by.distanceTo({ map: cannon.map ?? 0, ...cannon.spot }) <=
        (ej() ? EJ_WORK_RANGE : WORK_RANGE);
    /** From Endless Journey a cannon is worked from aboard its own ship. */
    const aboardIts = (cannon: Thing, by: Being): boolean => {
      const ship = shipOfCannon(cannon);
      return ship !== undefined && boats()?.shipOf(by) === ship;
    };

    // ---- who may work it ------------------------------------------------------------

    const levelAt = (cannon: Thing, by: Being): number => {
      const ship = shipOfCannon(cannon);
      return ship !== undefined ? accessRank(boats()?.levelFor(ship, by) ?? 'none') : 0;
    };
    const isCrew = (cannon: Thing, by: Being): boolean => levelAt(cannon, by) >= accessRank('crew');
    const isOfficer = (cannon: Thing, by: Being): boolean =>
      levelAt(cannon, by) >= accessRank('officer');

    function useCannon(cannon: Thing, by: Being): void {
      const state = stateOf(cannon);
      if (!state || !hs()) return;
      if (ej()) return useCannonEj(cannon, by, state);
      if (!inReach(cannon, by)) return by.tellCliloc(1149687); // You are too far away.
      if (!isCrew(cannon, by)) return by.tell('Only the ship crew can operate the cannon!');
      showWindow(cannon, by);
      const level = cannonLevel(state);
      if (level === 1)
        by.tellCliloc(1116606); // The cannon is lightly damaged and needs some minor repair.
      else if (level === 2)
        by.tellCliloc(1116607); // The cannon is moderately damaged and needs some repairs. This cannon is safe to fire.
      else if (level >= 4) by.tellCliloc(1116608); // The cannon is severely damaged. It needs major repairs before it is safe to fire.
    }

    // ---- what is in the pack ---------------------------------------------------------

    /** The first pile of a kind in someone's pack, however deep. */
    function find(by: Being, kind: string): Thing | undefined {
      const walk = (where: Thing | undefined): Thing | undefined => {
        for (const thing of where?.contents() ?? []) {
          if (thing.kind === kind && thing.amount > 0) return thing;
          if (thing.isContainer) {
            const inner = walk(thing);
            if (inner) return inner;
          }
        }
        return undefined;
      };
      return walk(by.pack);
    }
    /** Gives something back into the pack, or at their feet if it will not go. */
    function giveBack(by: Being, kind: string): void {
      const graphic = engine.named(kind)?.graphic ?? 0;
      if (by.pack?.fits(graphic, 1)) by.pack.add(kind, 1);
      else by.drop(kind, 1);
    }

    // ---- the steps ----------------------------------------------------------------------

    /** Does a step after its time, if the one doing it is still within three tiles; otherwise it is undone. */
    function step(
      cannon: Thing,
      by: Being,
      done: (state: CannonState) => CannonState | undefined,
      cancelled: () => void,
    ): void {
      after(typeOf(cannon).actionSeconds, () => {
        const state = stateOf(cannon);
        if (!cannon.exists || !state) return;
        if (!by.gone && inReach(cannon, by)) {
          const next = done(state);
          if (next) setState(cannon, next);
        } else cancelled();
        refresh(cannon, by);
      });
    }

    function tryClean(cannon: Thing, by: Being): void {
      const state = stateOf(cannon)!;
      if (state.cleaned && state.shots === 0) return by.tellCliloc(1116007); // The cannon is already clean
      if (!find(by, 'swab')) {
        act(cannon, by, 1149659);
        return by.tellCliloc(1149659); // You need a swab.
      }
      act(cannon, by, 1149641); // Cleaning started.
      area(cannon, 1116034, by); // ~1_NAME~ begins cleaning the cannon with a cannon swab.
      step(
        cannon,
        by,
        (now) => {
          act(cannon, by, 1149643); // Cleaning finished.
          area(cannon, 1116060, by); // ~1_NAME~ finishes cleaning the cannon.
          return { ...now, cleaned: true, shots: 0 };
        },
        () => {
          act(cannon, by, 1149642); // Cleaning canceled.
          area(cannon, 1116055, by); // ~1_NAME~ cancels the effort of cleaning the cannon.
        },
      );
    }

    function tryCharge(cannon: Thing, by: Being): void {
      const state = stateOf(cannon)!;
      const charge = typeOf(cannon).charge;
      if (state.charged) return by.tellCliloc(1116012); // The cannon is already charged.
      if (!state.cleaned)
        return by.tell('The cannon needs to be cleaned before you can use it again.');
      if (!find(by, charge)) {
        act(cannon, by, 1149665);
        return by.tellCliloc(1149665); // Need powder charge.
      }
      act(cannon, by, 1149644); // Charging started.
      area(cannon, 1116035, by); // ~1_NAME~ begins loading the cannon with a powder charge.
      step(
        cannon,
        by,
        (now) => {
          const pile = find(by, charge);
          if (!pile || now.charged) return undefined;
          pile.consume(1);
          act(cannon, by, 1149646); // Charging finished.
          area(cannon, 1116061, by); // ~1_NAME~ finishes charging the cannon.
          return { ...now, charged: true };
        },
        () => {
          act(cannon, by, 1149645); // Charging canceled.
          area(cannon, 1116056, by); // ~1_NAME~ cancels the effort of charging the cannon and retrieves the powder charge.
        },
      );
    }

    function tryLoad(cannon: Thing, by: Being): void {
      const state = stateOf(cannon)!;
      if (!state.charged) return by.tellCliloc(1116018); // The cannon needs to be charged with a rammer and powder charge before it can be loaded.
      if (!find(by, 'ramrod')) {
        act(cannon, by, 1149660);
        return by.tellCliloc(1149660); // You need a ramrod.
      }
      act(cannon, by, 1149666); // Select Ammunition
      refresh(cannon, by);
      by.pickThen(
        (picked) => {
          const shot = picked?.thing;
          const ammo = ammoOf(shot?.kind);
          if (!shot || !ammo || ammo.size !== stateOf(cannon)?.size) {
            if (!picked) return;
            by.tell('You must target the proper ammunition for this type of cannon.');
            act(cannon, by, 1149667); // Invalid target.
            return tryLoad(cannon, by);
          }
          if (!shot.holder?.is(by) && !by.canReach(shot)) return by.tellCliloc(500295); // You are too far away to do that.
          const cannonball = ammo.sort !== 'grapeshot';
          act(cannon, by, 1149647); // Loading started.
          area(cannon, cannonball ? 1116036 : 1116037, by); // ~1_NAME~ begins loading the cannon with a cannonball. / ... grapeshot.
          step(
            cannon,
            by,
            (now) => {
              if (now.ammo !== undefined) {
                act(cannon, by, 1149663);
                by.tellCliloc(1149663); // Must unload first.
                return undefined;
              }
              if (!shot.exists || !shot.consume(1)) return undefined;
              act(cannon, by, 1149649); // Loading finished
              area(cannon, cannonball ? 1116062 : 1116063, by); // ~1_NAME~ finishes loading the cannon with a cannonball. / ... grapeshot.
              return { ...now, ammo: ammo.kind };
            },
            () => {
              act(cannon, by, 1149648); // Loading canceled.
              area(cannon, cannonball ? 1116057 : 1116058, by); // ~1_NAME~ cancels the effort of loading the cannon and retrieves the cannonball.
            },
          );
        },
        undefined,
        { ground: false },
      );
    }

    function tryPrime(cannon: Thing, by: Being): void {
      const state = stateOf(cannon)!;
      if (state.primed) return by.tellCliloc(1116019); // The cannon is already primed and ready to be fired.
      if (!state.charged || state.ammo === undefined) return by.tellCliloc(1116021); // The cannon needs to be charged and loaded before it can be primed.
      if (!find(by, 'fuse cord')) {
        act(cannon, by, 1149661);
        return by.tellCliloc(1149661); // you need a fuse.
      }
      act(cannon, by, 1149650); // Priming started
      area(cannon, 1116038, by); // ~1_NAME~ begins priming the cannon with a cannon fuse.
      step(
        cannon,
        by,
        (now) => {
          const cord = find(by, 'fuse cord');
          if (!cord || now.primed) return undefined;
          cord.consume(1);
          act(cannon, by, 1149652); // Ready to Fire
          area(cannon, 1116064, by); // ~1_NAME~ finishes priming the cannon. It is ready to be fired!
          return { ...now, primed: true };
        },
        () => {
          act(cannon, by, 1149651); // Priming Canceled
          area(cannon, 1116059, by); // ~1_NAME~ cancels the effort of priming the cannon and retrieves the cannon fuse.
        },
      );
    }

    function removeCharge(cannon: Thing, by: Being): void {
      const state = stateOf(cannon)!;
      if (!state.charged) return;
      giveBack(by, typeOf(cannon).charge);
      setState(cannon, { ...state, charged: false });
      act(cannon, by, 1149684); // Powder charge removed.
      area(cannon, 1116065, by); // ~1_NAME~ carefully removes the powder charge from the cannon.
    }

    function removeLoad(cannon: Thing, by: Being): void {
      const state = stateOf(cannon)!;
      if (state.ammo === undefined) return;
      if (state.charged) return act(cannon, by, 1149662); // Must remove charge first.
      const ammo = ammoOf(state.ammo);
      if (ammo) giveBack(by, ammo.kind);
      const { ammo: _ammo, ...rest } = state;
      setState(cannon, rest);
      act(cannon, by, 1149685); // Ammunition removed.
      area(cannon, ammo?.sort === 'grapeshot' ? 1116067 : 1116066, by); // ~1_NAME~ carefully removes the cannonball (the grapeshot) from the cannon.
    }

    function removePrime(cannon: Thing, by: Being): void {
      const state = stateOf(cannon)!;
      if (!state.primed) return;
      giveBack(by, 'fuse cord');
      setState(cannon, { ...state, primed: false });
      act(cannon, by, 1149686); // Fuse removed
      area(cannon, 1116068, by); // ~1_NAME~ carefully removes the cannon fuse from the cannon.
    }

    // ---- lighting it ---------------------------------------------------------------

    const isLit = (thing: Thing): boolean =>
      (thing.kind === 'matches' && Number(thing.data['litUntil'] ?? 0) > Date.now()) ||
      thing.graphic === LIT_TORCH;
    /** A lit match or a burning torch in the pack or in hand. */
    function hasFlame(by: Being): boolean {
      if (by.inHands.some(isLit)) return true;
      const walk = (where: Thing | undefined): boolean =>
        (where?.contents() ?? []).some(
          (thing) => isLit(thing) || (thing.isContainer && walk(thing)),
        );
      return walk(by.pack);
    }

    function tryLight(cannon: Thing, by: Being): void {
      if (!hasFlame(by)) return act(cannon, by, 1149669); // Need a lighted match.
      lightFuse(cannon, by);
    }

    /** Lights the fuse: refused in a guarded town, or of a cannon severely damaged; the shot goes two seconds later. */
    function lightFuse(cannon: Thing, by: Being | undefined): boolean {
      const state = stateOf(cannon);
      if (!state || !ready_(state)) return false;
      if (by?.isPlayer && by.town?.guarded) {
        by.tell('You are forbidden from discharging cannons within the town limits.');
        return false;
      }
      const level = cannonLevel(state);
      if (level >= 4) {
        by?.tellCliloc(1116608); // The cannon is severely damaged. It needs major repairs before it is safe to fire.
        return false;
      }
      if (level >= 2)
        by?.tellCliloc(1116607); // The cannon is moderately damaged and needs some repairs. This cannon is safe to fire.
      else if (level === 1) by?.tellCliloc(1116606); // The cannon is lightly damaged and needs some minor repair.
      area(cannon, 1116080, by);
      act(cannon, by, 1149683); // The fuse is lit!
      if (cannon.spot) engine.soundAt({ map: cannon.map ?? 0, ...cannon.spot }, FUSE_SOUND);
      after(ej() ? EJ_FUSE_SECONDS : FUSE_SECONDS, () => shoot(cannon, by));
      return true;
    }
    /** Whether a cannon may be fired, by its era's steps. */
    const ready_ = (state: CannonState): boolean => (ej() ? canLightEj(state) : canLight(state));

    // ---- the shot ------------------------------------------------------------------

    const aboardOwn = (who: Being, ship: number | undefined): boolean =>
      ship !== undefined && boats()?.shipOf(who) === ship;
    /** Whether a shot may strike someone: alive, here to be struck, and someone the shooter may harm. */
    const strikable = (who: Being, by: Being | undefined, ship: number | undefined): boolean =>
      !who.dead &&
      !who.gone &&
      !who.invulnerable &&
      !(who.isStaff && who.isPlayer) &&
      !aboardOwn(who, ship) &&
      (!by || (!who.is(by) && engine.forbidden('harm', by, who) === undefined));
    const isSeaBeast = (who: Being): boolean =>
      !who.isPlayer && (SEA_BEASTS.has(who.kind) || who.data['seaBeast'] === true);

    /** What a shot from a cannon finds, rank by rank: the first rank where it finds anything. */
    function aim(
      cannon: Thing,
      by: Being | undefined,
    ):
      | {
          distance: number;
          ships: number[];
          beings: Being[];
          /** Each thing a ball may strike in the rank, by the tile it is found on: a ship once for each of its tiles. */
          marks: Mark[];
        }
      | undefined {
      const state = stateOf(cannon);
      const ship = shipOfCannon(cannon);
      if (!state || !cannon.spot || cannon.map === undefined) return undefined;
      const ammo = ammoOf(state.ammo) ?? ammoFor(state.size, 'cannonball', ej());
      const grapeshot = ammo.sort === 'grapeshot';
      for (const rank of lineOfFire(
        cannon.spot,
        facingOf(cannon),
        typeOfState(state, ej()).range,
      )) {
        const ships: number[] = [];
        const beings: Being[] = [];
        const marks: Mark[] = [];
        for (const tile of rank.tiles) {
          const spot = { map: cannon.map, ...tile };
          // From Endless Journey a cannonball strikes what may be struck as a creature is: a plunderbeacon (game/features/rising-tide/index.ts).
          if (!grapeshot && ej())
            for (const thing of shard.thingsAt(spot))
              if (damageable()?.hitsOf(thing) && !isOwnShips(thing, ship))
                marks.push({ thing, tile });
          if (!grapeshot) {
            const house = engine.houseAt(spot);
            const other = house ? boats()?.find(house.serial) : undefined;
            if (
              other !== undefined &&
              other !== ship &&
              (ship === undefined || boats()?.isEnemy(other, ship))
            ) {
              ships.push(other);
              marks.push({ ship: other, tile });
            }
          }
          for (const who of shard.at(spot))
            if (strikable(who, by, ship) && (grapeshot || isSeaBeast(who))) {
              beings.push(who);
              marks.push({ being: who, tile });
            }
        }
        if (marks.length > 0) return { distance: rank.distance, ships, beings, marks };
      }
      return undefined;
    }

    const hitHandlers: ((ship: number, by: Being | undefined, damage: number) => void)[] = [];
    const damageable = () =>
      use<{
        hitsOf(thing: Thing): { hits: number; hitsMax: number } | undefined;
        strike(thing: Thing, by: Being | undefined, amount: number): number;
      }>('damageable');
    /** Whether a thing is part of a ship's own (its own cannon, its hold). */
    const isOwnShips = (thing: Thing, ship: number | undefined): boolean =>
      ship !== undefined && engine.houseOf(thing)?.serial === ship;

    function shoot(cannon: Thing, by: Being | undefined): void {
      const state = stateOf(cannon);
      const ammo = ammoOf(state?.ammo);
      if (!state || !ammo || !cannon.exists || !cannon.spot) return;
      const ship = shipOfCannon(cannon);
      const quarter = facingOf(cannon);
      const map = cannon.map ?? 0;
      const found = aim(cannon, by);
      // It wears with each shot a player fires.
      const wear = by?.isPlayer ? Math.floor(Math.random() * (WEAR_MOST + 1)) : 0;
      const muzzle = lineOfFire(cannon.spot, quarter, 0)[0]!.tiles[1]!;
      engine.sparkle({ map, ...muzzle, z: (cannon.spot.z ?? 0) - 3 }, MUZZLE, FIRE_SOUND);
      act(cannon, by, 1149691); // Fired successfully.
      setState(cannon, {
        ...(ej() ? afterShotEj(state) : afterShot(state)),
        hits: state.hits - wear,
      });
      emit('fired', {
        cannon: cannon.serial,
        ship: ship ?? null,
        by: by?.serial ?? null,
        ammo: ammo.kind,
        struck: found
          ? {
              ships: found.ships,
              beings: found.beings.map((who) => who.serial),
              distance: found.distance,
            }
          : null,
      });
      if (found) {
        after(found.distance * TILE_SECONDS, () => land(cannon, ship, by, ammo, quarter, found));
      }
      if (state.hits - wear <= 0) destroy(cannon, by);
      else refresh(cannon, by);
    }

    /** The shot lands: on a ship (one at random, as each of its tiles counts) or a beast, or on everyone the grapeshot found. */
    function land(
      cannon: Thing,
      ship: number | undefined,
      by: Being | undefined,
      ammo: Ammo,
      quarter: number,
      found: {
        beings: Being[];
        marks: Mark[];
      },
    ): void {
      const map = cannon.map ?? 0;
      const roll = rollDamage(ammo.damage, Math.random());
      if (ammo.sort === 'grapeshot') {
        for (const who of found.beings) {
          if (!strikable(who, by, ship)) continue;
          if (by) law()?.harmful(by, who);
          combat()?.harm(who, rollDamage(ammo.damage, Math.random()), ammo.types, by);
          engine.sparkle(
            { map: who.map, x: who.x, y: who.y, z: who.z },
            STRIKES[Math.floor(Math.random() * 2)]!,
            STRIKE_SOUND,
          );
        }
        return;
      }
      const mark = found.marks[Math.floor(Math.random() * found.marks.length)];
      if (!mark) return;
      const tile = mark.tile;
      const harm = hullDamage(roll);
      // A thing struck as a creature is (a plunderbeacon) takes the ball's whole harm.
      if (mark.thing) {
        const thing = mark.thing;
        if (!thing.exists) return;
        const at = thing.spot ? { map, ...thing.spot } : { map, ...tile, z: 0 };
        engine.sparkle(at, STRIKES[Math.floor(Math.random() * 2)]!, STRIKE_SOUND);
        const taken = damageable()?.strike(thing, by, roll) ?? 0;
        emit('hit', {
          thing: thing.serial,
          by: by?.serial ?? null,
          cannon: cannon.serial,
          damage: taken,
          ammo: ammo.kind,
        });
        if (ammo.sort === 'flame' || ammo.sort === 'frost') splash(map, tile, ammo, by, ship);
        return;
      }
      if (mark.ship !== undefined) {
        const struck = { ship: mark.ship };
        const hit = impactNear(tile, quarter, Math.random(), Math.random());
        const info = boats()?.shipInfo(struck.ship);
        engine.sparkle(
          { map, ...hit, z: info?.z ?? 0 },
          STRIKES[Math.floor(Math.random() * 2)]!,
          STRIKE_SOUND,
        );
        boats()?.damage(struck.ship, harm, by);
        if (by) blame(by, struck.ship);
        // A cannon near where it lands, of any ship but the firer's, takes as much.
        for (const other of allShips()) {
          if (other === ship) continue;
          for (const near of cannonsOf(other))
            if (
              near.spot &&
              Math.max(Math.abs(near.spot.x - hit.x), Math.abs(near.spot.y - hit.y)) <= 1
            )
              damageCannon(near, harm, by);
        }
        if (ammo.sort === 'flame' || ammo.sort === 'frost') splash(map, hit, ammo, by, ship);
        emit('hit', {
          ship: struck.ship,
          by: by?.serial ?? null,
          cannon: cannon.serial,
          damage: harm,
          ammo: ammo.kind,
        });
        for (const handler of hitHandlers)
          engine.attempt('cannons whenHit', () => handler(struck.ship, by, harm));
        return;
      }
      // One of the sea's beasts: what a hull would take.
      const struck = mark.being;
      if (!struck || !strikable(struck, by, ship)) return;
      if (by) law()?.harmful(by, struck);
      combat()?.harm(struck, harm, ammo.types, by);
      engine.sparkle(
        { map: struck.map, x: struck.x, y: struck.y, z: struck.z },
        STRIKES[Math.floor(Math.random() * 2)]!,
        STRIKE_SOUND,
      );
      if (ammo.sort === 'flame' || ammo.sort === 'frost')
        splash(map, { x: struck.x, y: struck.y }, ammo, by, ship);
    }

    /** Flame and frost shot: 35 to each within a tile of where it lands. */
    function splash(
      map: number,
      at: { x: number; y: number },
      ammo: Ammo,
      by: Being | undefined,
      ship: number | undefined,
    ): void {
      for (const who of engine.beingsNear({ map, ...at }, 1)) {
        if (!strikable(who, by, ship)) continue;
        if (by) law()?.harmful(by, who);
        combat()?.harm(who, SPLASH_DAMAGE, ammo.types, by);
      }
    }

    /**
     * A shot on a ship is a blow against its owner, if they are aboard and
     * may be harmed; or else against the most trusted aboard who may be; or,
     * with nobody aboard to answer for it, a crime if it is an innocent's.
     */
    function blame(by: Being, ship: number): void {
      const info = boats()?.shipInfo(ship);
      if (!info) return;
      const owner = shard.being(info.owner);
      const aboard = (boats()?.aboard(ship) ?? []).filter(
        (who) => !who.is(by) && engine.forbidden('harm', by, who) === undefined,
      );
      if (owner && aboard.some((who) => who.is(owner))) return law()?.harmful(by, owner);
      const most = aboard
        .slice()
        .sort(
          (a, b) =>
            accessRank(boats()?.levelFor(ship, b) ?? 'none') -
            accessRank(boats()?.levelFor(ship, a) ?? 'none'),
        )[0];
      if (most) return law()?.harmful(by, most);
      const books = engine.character(info.owner);
      if (books && !books.criminal && books.kills < 5 && by.isPlayer && info.owner !== by.serial)
        law()?.criminalAction(by, false);
    }

    function damageCannon(cannon: Thing, amount: number, by: Being | undefined): void {
      const state = stateOf(cannon);
      if (!state) return;
      const hits = state.hits - amount;
      setState(cannon, { ...state, hits });
      if (hits <= 0) destroy(cannon, by);
    }

    function destroy(cannon: Thing, by: Being | undefined): void {
      area(cannon, 1116297, undefined); // The ship cannon has been destroyed!
      if (by && cannon.spot && by.distanceTo({ map: cannon.map ?? 0, ...cannon.spot }) > 6)
        by.tellCliloc(1116297);
      const ship = shipOfCannon(cannon);
      emit('destroyed', { cannon: cannon.serial, ship: ship ?? null, by: by?.serial ?? null });
      takeAway(cannon);
    }

    /** Takes a cannon off its ship and out of the world. */
    function takeAway(cannon: Thing): void {
      const ship = shipOfCannon(cannon);
      if (ship !== undefined) {
        setList(
          ship,
          listOf(ship).filter((serial) => serial !== cannon.serial),
        );
        engine.setHouseFitting(ship, cannon, false);
      }
      actions.delete(cannon.serial);
      for (const [serial, open] of [...windows])
        if (open.cannon === cannon.serial) {
          open.close();
          windows.delete(serial);
        }
      cannon.remove();
    }

    // ---- placing, dismantling, mending ------------------------------------------------

    /** The pad of a ship at a tile, if there is one there. */
    function padAt(ship: number, at: { x: number; y: number }): Thing | undefined {
      return engine
        .fittingsOf(ship)
        .find(
          (thing) =>
            thing.data['shipPart'] === 'cannon pad' &&
            thing.spot?.x === at.x &&
            thing.spot?.y === at.y,
        );
    }
    const cannonAt = (ship: number, at: { x: number; y: number }): Thing | undefined =>
      cannonsOf(ship).find((one) => one.spot?.x === at.x && one.spot?.y === at.y);

    /** Puts a cannon on a pad: its look the way it points there, a fitting of the ship. */
    function raise(ship: number, pad: Thing, state: CannonState): Thing | undefined {
      const info = boats()?.shipInfo(ship);
      if (!info || !pad.spot) return undefined;
      const z = (pad.spot.z ?? info.z) + engine.tileInfo(pad.graphic).height;
      const cannon = shard.create(typeOfState(state, ej()).kind, {
        map: info.map,
        x: pad.spot.x,
        y: pad.spot.y,
        z,
      });
      if (!cannon) return undefined;
      cannon.setFixed(true);
      cannon.set('ship', ship);
      setState(cannon, state);
      engine.setHouseFitting(ship, cannon, true);
      setList(ship, [...listOf(ship), cannon.serial]);
      lookAnew(cannon);
      return cannon;
    }
    function lookAnew(cannon: Thing): void {
      const state = stateOf(cannon);
      if (!state) return;
      const graphic = cannonGraphic(state.size, facingOf(cannon), state.pumpkin === true);
      if (cannon.graphic !== graphic) engine.setGraphic(cannon, graphic);
    }

    function useDeed(deed: Thing, by: Being): void {
      const type = [...Object.values(cannonTypes(ej())), ...(ej() ? [PUMPKIN_CANNON] : [])].find(
        (one) => one.deed === deed.kind,
      );
      if (!type || !hs()) return;
      if (!deed.holder?.is(by)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
      const ship = boats()?.shipOf(by);
      const info = ship !== undefined ? boats()?.shipInfo(ship) : undefined;
      if (ship === undefined || !info || info.type.sort !== 'galleon')
        return by.tellCliloc(1116625); // You must be on the ship to deploy a weapon.
      if (info.owner !== by.serial && !by.isStaff) return by.tellCliloc(1116627); // You must be the owner of the ship to do this.
      by.pickThen((picked) => {
        const at = picked?.thing?.spot ?? picked?.spot;
        if (!at || by.distanceTo({ map: by.map, x: at.x, y: at.y }) > PLACE_RANGE) return;
        if (engine.houseAt({ map: by.map, x: at.x, y: at.y })?.serial !== ship) return;
        place(ship, { x: at.x, y: at.y }, type.size, by, deed, type === PUMPKIN_CANNON);
      });
    }

    function place(
      ship: number,
      at: { x: number; y: number },
      size: CannonSize,
      by: Being,
      deed: Thing,
      pumpkin = false,
    ): void {
      if (!boats()?.nearShore(ship)) return by.tellCliloc(1116076); // The ship must be near shore or a sea market to deploy this weapon.
      if (cannonAt(ship, at)) return by.tellCliloc(1116075); // There is already a weapon deployed here.
      const pad = padAt(ship, at);
      if (!pad) return by.tellCliloc(1116626); // You must use this on a ship weapon pad.
      const info = boats()?.shipInfo(ship);
      if (
        shard
          .at({ map: info?.map ?? by.map, ...at })
          .some((who) => !who.hidden && who.isPlayer && !who.isStaff)
      )
        return by.tell('The weapon pad must be clear of obstructions to place a cannon.');
      const cannon = raise(ship, pad, NEW_CANNON(size, pumpkin));
      if (!cannon) return;
      area(cannon, 1116074, by); // ~1_NAME~ deploys a ship cannon.
      // Staff keep their deed.
      if (!by.isStaff) deed.consume(1);
      emit('placed', { cannon: cannon.serial, ship, size, by: by.serial });
    }

    function dismantle(cannon: Thing, by: Being): void {
      const state = stateOf(cannon);
      if (!state) return;
      // From Endless Journey its magazine too must be empty: "The ship cannon and magazine must be fully unloaded before it can be dismantled."
      if (
        (!ej() && !state.cleaned) ||
        state.primed ||
        state.charged ||
        state.ammo !== undefined ||
        (ej() && cannon.contents().length > 0)
      )
        return by.tellCliloc(1116321); // The ship cannon must be cleaned and fully unloaded before it can be dismantled.
      if (cannonLevel(state) !== 0) return by.tellCliloc(1116322); // The ship cannon must be fully repaired before it can be dismantled.
      area(cannon, 1116073, by); // ~1_NAME~ dismantles the ship cannon.
      const ship = shipOfCannon(cannon);
      emit('dismantled', { cannon: cannon.serial, ship: ship ?? null, by: by.serial });
      takeAway(cannon);
      giveBack(by, typeOfState(state, ej()).deed);
    }

    function repair(cannon: Thing, by: Being): void {
      const state = stateOf(cannon);
      if (!state) return;
      if (cannonLevel(state) === 0) return by.tellCliloc(1116604); // The cannon is in pristine condition and does not need repairs.
      const ship = shipOfCannon(cannon);
      const hold = ship !== undefined ? shard.thing(boats()?.holdOf?.(ship) ?? 0) : undefined;
      const piles: Thing[] = [];
      const walk = (where: Thing | undefined): void => {
        for (const thing of where?.contents() ?? []) {
          if (thing.graphic === IRON_INGOTS && !thing.hue) piles.push(thing);
          else if (thing.isContainer) walk(thing);
        }
      };
      walk(by.pack);
      walk(hold);
      const have = piles.reduce((sum, pile) => sum + pile.amount, 0);
      const plan = cannonRepair(state.hits, by.skill('Blacksmithy'), have);
      if ('wanted' in plan) return by.tellCliloc(1116603, undefined, { args: String(plan.wanted) }); // You need a minimum of ~1_METAL~ iron ingots to repair this cannon.
      let left = plan.used;
      for (const pile of piles) {
        if (left <= 0) break;
        const take = Math.min(left, pile.amount);
        pile.consume(take);
        left -= take;
      }
      setState(cannon, { ...state, hits: plan.hits });
      by.tellCliloc(1116605, undefined, {
        args: `${plan.used}\t${Math.floor((plan.hits / CANNON_HITS) * 100)}`,
      }); // You make repairs to the cannon using ~1_METAL~ ingots. The cannon is now ~2_DMGPCT~% repaired.
      emit('repaired', {
        cannon: cannon.serial,
        ship: ship ?? null,
        by: by.serial,
        hits: plan.hits,
      });
      refresh(cannon, by);
    }

    function thingMenu(viewer: Being, thing: Thing): MenuEntry[] {
      const state = stateOf(thing);
      if (!state || !hs() || !isOfficer(thing, viewer)) return [];
      // From Endless Journey: Unload, Dismantle and Repair, from within two tiles.
      if (ej())
        return [
          {
            cliloc: 1116072, // Unload
            range: EJ_WORK_RANGE,
            enabled: loadedOne(state) && !working.has(thing.serial),
            run: () => unloadEj(thing, viewer),
          },
          { cliloc: 1116069, range: EJ_WORK_RANGE, run: () => dismantle(thing, viewer) }, // Dismantle
          { cliloc: 1116602, range: EJ_WORK_RANGE, run: () => repair(thing, viewer) }, // Repair
        ];
      return [
        ...(!state.cleaned
          ? [{ cliloc: 1149626, range: 3, run: () => tryClean(thing, viewer) }]
          : []), // CLEAN
        ...(!state.charged
          ? [{ cliloc: 1149630, range: 3, run: () => tryCharge(thing, viewer) }]
          : []), // CHARGE
        ...(state.ammo === undefined
          ? [{ cliloc: 1149635, range: 3, run: () => tryLoad(thing, viewer) }] // LOAD
          : []),
        ...(!state.primed
          ? [{ cliloc: 1149637, range: 3, run: () => tryPrime(thing, viewer) }]
          : []), // PRIME
        { cliloc: 1116069, range: 3, run: () => dismantle(thing, viewer) }, // Dismantle
        { cliloc: 1116602, range: 3, run: () => repair(thing, viewer) }, // Repair
      ];
    }

    function tooltip(cannon: Thing): { cliloc: number; args?: string }[] {
      const state = stateOf(cannon);
      if (!state) return [];
      const yes = (on: boolean): string => `#${on ? 1116031 : 1116032}`;
      // From Endless Journey nothing is swabbed, and its magazine says what it holds.
      if (ej())
        return [
          { cliloc: 1116026, args: yes(state.charged) }, // Charged: ~1_VALUE~
          { cliloc: 1116027, args: `#${ammoOf(state.ammo)?.name ?? NO_AMMO}` }, // Ammo: ~1_VALUE~
          { cliloc: 1116028, args: yes(state.primed) }, // Primed: ~1_VALUE~
          { cliloc: 1116580 + cannonLevel(state) },
          {
            cliloc: 1072241, // Contents: ~1_COUNT~/~2_MAXCOUNT~ items, ~3_WEIGHT~/~4_MAXWEIGHT~ stones
            args: `${magazineCount(cannon)}\t${MAGAZINE_ITEMS}\t${magazineWeight(cannon)}\t${MAGAZINE_STONES}`,
          },
        ];
      return [
        { cliloc: 1116025, args: yes(state.cleaned) }, // Cleaned: ~1_VALUE~
        { cliloc: 1116026, args: yes(state.charged) }, // Charged: ~1_VALUE~
        { cliloc: 1116027, args: `#${ammoOf(state.ammo)?.name ?? NO_AMMO}` }, // Ammo: ~1_VALUE~
        { cliloc: 1116028, args: yes(state.primed) }, // Primed: ~1_VALUE~
        { cliloc: 1116580 + cannonLevel(state) },
      ];
    }

    // ---- matches ---------------------------------------------------------------------

    function lightMatch(match: Thing, by: Being): void {
      const until = Date.now() + MATCH_MINUTES * 60000;
      match.set('litUntil', until);
      engine.setGraphic(match, LIT_MATCH);
      by.hear(MATCH_SOUND);
      after(MATCH_MINUTES * 60, () => {
        if (!match.exists || match.data['litUntil'] !== until) return;
        match.holder?.tellCliloc(1116115); // Your match splutters and dies.
        match.remove();
      });
    }

    function useMatch(match: Thing, by: Being): void {
      if (!match.holder?.is(by) || !hs()) return;
      const lit = Number(match.data['litUntil'] ?? 0);
      if (lit > 0 && lit <= Date.now()) {
        by.tellCliloc(1116115); // Your match splutters and dies.
        return match.remove();
      }
      // From a bundle, one is taken off and struck.
      if (match.amount > 1) {
        const one = match.split(1);
        if (one) lightMatch(one, by);
        return;
      }
      if (lit === 0) {
        by.tellCliloc(1116114); // You ignite the match.
        return lightMatch(match, by);
      }
      by.tellCliloc(1116113); // Target the cannon whose fuse you wish to light.
      by.pickThen(
        (picked) => {
          const cannon = picked?.thing;
          const state = cannon ? stateOf(cannon) : undefined;
          if (!cannon || !state) return;
          if (!inReach(cannon, by) || (ej() && !aboardIts(cannon, by)))
            return by.tellCliloc(1149687); // You are too far away.
          if (!isCrew(cannon, by)) return by.tell('Only the ship crew can operate the cannon!');
          if (!ready_(state)) return by.tellCliloc(1116078); // There is no fuse to light! Prime the cannon first.
          lightFuse(cannon, by);
        },
        undefined,
        { ground: false },
      );
    }

    // ---- Endless Journey: the magazine and PREP ------------------------------------------------

    /** Who is working each cannon's PREP now, by the cannon: one at a time ("Only one player can prep a cannon at a time"). */
    const working = new Map<number, number>();
    const magazineCount = (cannon: Thing): number => cannon.contents().length;
    const magazineWeight = (cannon: Thing): number =>
      Math.round(cannon.contents().reduce((sum, pile) => sum + pile.weight, 0));
    /** Whether anything is in the cannon's barrel: a charge, a shot or a fuse. */
    const loadedOne = (state: CannonState): boolean =>
      state.charged || state.primed || state.ammo !== undefined;
    /** Tells those aboard the cannon's ship, but the doer, of what was done there, the doer named. */
    function toCrew(cannon: Thing, cliloc: number, by: Being): void {
      const ship = shipOfCannon(cannon);
      if (ship === undefined) return;
      for (const who of boats()?.aboard(ship) ?? [])
        if (who.isPlayer && !who.is(by) && levelAt(cannon, who) > 0)
          who.tellCliloc(cliloc, undefined, { args: by.name });
    }
    /** The pile of the magazine a step draws on: a powder charge; a cannonball (of any sort) before grapeshot; fuse cord. */
    function pileFor(cannon: Thing, step: PrepStep): Thing | undefined {
      const piles = cannon.contents().filter((pile) => pile.amount > 0);
      if (step === 'charge') return piles.find((pile) => pile.kind === 'powder charge');
      if (step === 'prime') return piles.find((pile) => pile.kind === 'fuse cord');
      const shot = piles.filter((pile) => ammoOf(pile.kind) !== undefined);
      return shot.find((pile) => ammoOf(pile.kind)?.sort !== 'grapeshot') ?? shot[0];
    }

    function useCannonEj(cannon: Thing, by: Being, state: CannonState): void {
      if (!isCrew(cannon, by)) return by.tellCliloc(1010436); // You do not have permission to do this.
      const near = !by.dead && aboardIts(cannon, by) && inReach(cannon, by);
      // Its magazine opens, and its window.
      if (near) by.lookIn(cannon);
      act(cannon, by, near ? 1149653 : 1149654); // You are now operating the cannon. / You are too far away.
      showWindowEj(cannon, by);
      const level = cannonLevel(state);
      if (level === 1) by.tellCliloc(1116606);
      else if (level === 2) by.tellCliloc(1116607);
      else if (level >= 4) by.tellCliloc(1116608);
    }

    function showWindowEj(cannon: Thing, by: Being): void {
      windows.get(by.serial)?.close();
      const state = stateOf(cannon);
      if (!state || !cannon.exists) return void windows.delete(by.serial);
      const shown = (actions.get(cannon.serial)?.get(by.serial) ?? []).slice(-3);
      const window = cannonSheetEj({
        position: positionOfCannon(cannon),
        ready: canLightEj(state),
        charged: state.charged,
        ...(state.ammo !== undefined ? { ammo: ammoOf(state.ammo)?.name ?? NO_AMMO } : {}),
        primed: state.primed,
        actions: shown,
      });
      const close = window.showThen(by, (answer) => {
        if (windows.get(by.serial)?.cannon === cannon.serial) windows.delete(by.serial);
        if (!answer || !cannon.exists || !stateOf(cannon)) return;
        pressEj(cannon, by, answer.pressed);
        if (!windows.has(by.serial)) showWindowEj(cannon, by);
      });
      windows.set(by.serial, { cannon: cannon.serial, close });
    }

    /** A button of the window pressed: from within two tiles, alive and aboard. */
    function pressEj(cannon: Thing, by: Being, button: string): void {
      if (by.dead || !aboardIts(cannon, by) || !inReach(cannon, by))
        return act(cannon, by, 1149654); // You are too far away.
      if (!isCrew(cannon, by)) return by.tellCliloc(1010436);
      const state = stateOf(cannon)!;
      if (button === 'prep') return prep(cannon, by);
      if (button === 'fire') {
        if (!canLightEj(state)) return;
        if (!hasFlame(by)) {
          act(cannon, by, 1149669); // Need a lighted fire source.
          return by.tellCliloc(1149669);
        }
        lightFuse(cannon, by);
        return;
      }
      if (button === 'unload') unloadEj(cannon, by);
    }

    /** PREP: the next step the cannon wants, and on through the rest while its worker stays aboard. */
    function prep(cannon: Thing, by: Being): void {
      const state = stateOf(cannon);
      if (!state || working.has(cannon.serial)) return;
      const step = nextStep(state);
      if (step) runStep(cannon, by, step);
    }

    function runStep(cannon: Thing, by: Being, step: PrepStep): void {
      const words = STEP_WORDS[step];
      working.set(cannon.serial, by.serial);
      by.animate(9);
      act(cannon, by, stateOf(cannon)?.paused === step ? words.resumed : words.start);
      refresh(cannon, by);
      after(step === 'prep' ? PREP_SECONDS : typeOf(cannon).actionSeconds, () => {
        const now = stateOf(cannon);
        if (working.get(cannon.serial) !== by.serial) return;
        if (!cannon.exists || !now) return void working.delete(cannon.serial);
        const stop = (): void => {
          working.delete(cannon.serial);
          refresh(cannon, by);
        };
        // The ramrod is the worker's, from their pack; the rest is the magazine's.
        if (step === 'prep' && !find(by, 'ramrod')) {
          act(cannon, by, 1149660);
          by.tellCliloc(1149660); // You need a ramrod.
          return stop();
        }
        const pile = step === 'prep' ? undefined : pileFor(cannon, step);
        if (step !== 'prep' && !pile) {
          const [said, logged] =
            step === 'charge'
              ? [1116014, 1149665] // The magazine does not have a powder charge to charge this cannon with. / Need powder charge.
              : step === 'load'
                ? [1158932, 1158933] // The magazine does not have ammo to load this cannon with. / Need ammo.
                : [1158939, 1149661]; // The magazine does not have a fuse to prime the cannon with. / You need fuse.
          act(cannon, by, logged);
          by.tellCliloc(said);
          return stop();
        }
        // Off the ship, it stops where it is, to be resumed.
        if (by.gone || by.dead || !aboardIts(cannon, by)) {
          setState(cannon, { ...now, paused: step });
          act(cannon, by, words.stopped);
          if (words.paused) toCrew(cannon, words.paused, by);
          return stop();
        }
        const { paused: _paused, ...rest } = now;
        let next: CannonState = rest;
        if (step === 'prep') next = { ...rest, prepared: true };
        else if (pile) {
          const kind = pile.kind;
          pile.consume(1);
          if (step === 'charge') next = { ...rest, charged: true };
          else if (step === 'load' && kind) next = { ...rest, ammo: kind };
          else next = { ...rest, primed: true };
          cannon.set('stocked', magazineCount(cannon));
        }
        setState(cannon, next);
        if (step !== 'prep') act(cannon, by, words.done);
        emit('prepared', { cannon: cannon.serial, by: by.serial, step });
        const then = nextStep(next);
        if (then) return runStep(cannon, by, then);
        stop();
      });
    }

    /** Unload: the fuse, the shot and the powder charge back into the magazine (or the pack, where it is full). */
    function unloadEj(cannon: Thing, by: Being): void {
      const state = stateOf(cannon);
      if (!state || !loadedOne(state) || working.has(cannon.serial)) return;
      const back = (kind: string): void => {
        const fits =
          cannon.contents().some((pile) => pile.kind === kind) ||
          magazineCount(cannon) < MAGAZINE_ITEMS;
        if (fits) cannon.add(kind, 1);
        else giveBack(by, kind);
      };
      if (state.primed) {
        back('fuse cord');
        act(cannon, by, 1149686); // Fuse removed.
      }
      if (state.ammo !== undefined) {
        back(state.ammo);
        act(cannon, by, 1149685); // Ammunition removed.
      }
      if (state.charged) {
        back('powder charge');
        act(cannon, by, 1149684); // Powder charge removed.
      }
      const { ammo: _ammo, paused: _paused, ...rest } = state;
      setState(cannon, { ...rest, charged: false, primed: false });
      cannon.set('stocked', magazineCount(cannon));
      emit('unloaded', { cannon: cannon.serial, by: by.serial });
      refresh(cannon, by);
    }

    /** Why something may not go into a cannon's magazine, if it may not. */
    function magazineRefuses(cannon: Thing, given: Thing, by: Being): number | string | undefined {
      if (!isCrew(cannon, by) && !by.isStaff) return 1010436; // You do not have permission to do this.
      if (given.isContainer || !MAGAZINE_KINDS.has(given.kind ?? '')) return 1074836; // The container can not hold that type of object.
      const joins = cannon.contents().some((pile) => pile.kind === given.kind);
      if (!joins && magazineCount(cannon) >= MAGAZINE_ITEMS) return 1080017; // That container cannot hold more items.
      if (magazineWeight(cannon) + given.weight > MAGAZINE_STONES)
        return 'That container cannot hold more weight.';
      return undefined;
    }
    const sayWhy = (by: Being, why: number | string): void =>
      typeof why === 'number' ? by.tellCliloc(why) : by.tell(why);

    /** Something dropped onto a cannon (or into its open magazine): put in its magazine, onto a pile of its kind there. */
    function magazineReceive(cannon: Thing, given: Thing, by: Being): boolean {
      if (!ej() || !stateOf(cannon)) return false;
      const why = magazineRefuses(cannon, given, by);
      if (why !== undefined) {
        sayWhy(by, why);
        return false;
      }
      const pile = cannon.contents().find((one) => one.kind === given.kind);
      if (pile) {
        pile.setAmount(pile.amount + given.amount);
        given.remove();
      } else if (!given.putIn(cannon)) return false;
      cannon.set('stocked', magazineCount(cannon));
      for (const [serial, open] of [...windows])
        if (open.cannon === cannon.serial) refresh(cannon, shard.being(serial));
      return true;
    }
    // Dropped beside a pile in an open magazine: as dropped onto the cannon.
    forbid('put', (by, { thing, into }) => {
      if (!ej() || !('graphic' in into) || !stateOf(into)) return undefined;
      const why = magazineRefuses(into, thing, by);
      if (why === undefined) return undefined;
      return typeof why === 'number' ? (by.tellCliloc(why), true) : why;
    });
    // What is in a magazine is the crew's to take.
    forbid('lift', (by, thing) => {
      const cannon = thing.container;
      if (!ej() || !cannon || !stateOf(cannon) || by.isStaff || isCrew(cannon, by))
        return undefined;
      by.tellCliloc(1010436); // You do not have permission to do this.
      return true;
    });

    /** From Endless Journey a metallic dye tub colours a placed cannon ("A metallic dyetub can hue placed cannons"), by its ship's officers. */
    function dyeCannon(thing: Thing, by: Being, hue: number): boolean | undefined {
      if (!ej() || !stateOf(thing)) return undefined;
      if (!isOfficer(thing, by) && !by.isStaff) {
        by.tellCliloc(1010436);
        return false;
      }
      thing.setHue(hue);
      return true;
    }

    /**
     * A world come to Endless Journey: every High Seas cannon becomes a
     * culverin or a carronade where it stands, keeping what was in it (its
     * shot by its new kind) and its wear; and every deed, cannonball, grapeshot
     * and powder charge anywhere becomes Endless Journey's, each pile keeping
     * its amount. Done once: afterwards there is none of High Seas' left.
     */
    function convert(): number {
      let converted = 0;
      const cannonKinds = ['light ship cannon', 'heavy ship cannon'];
      for (const thing of engine.madeAs(cannonKinds)) {
        const state = stateOf(thing);
        const kind = REMADE_IN_EJ[thing.madeAs ?? ''];
        if (!kind || !engine.remake(thing, kind)) continue;
        if (state) setState(thing, ejStateOf(state));
        lookAnew(thing);
        converted++;
      }
      for (const thing of engine.madeAs(
        Object.keys(REMADE_IN_EJ).filter((one) => !cannonKinds.includes(one)),
      )) {
        const kind = REMADE_IN_EJ[thing.madeAs ?? ''];
        if (kind && engine.remake(thing, kind)) converted++;
      }
      if (converted > 0) {
        store.set('converted', (store.get<number>('converted') ?? 0) + converted);
        shard.log(
          `High Seas' cannons and their supplies became Endless Journey's (Publish 104): ${converted} things remade, each keeping its amount and what it held.`,
        );
        emit('converted', { things: converted });
      }
      return converted;
    }

    // ---- for the boats system ---------------------------------------------------------

    function shipChanged(ship: number): void {
      for (const cannon of cannonsOf(ship)) lookAnew(cannon);
    }
    function shipGone(ship: number): void {
      for (const cannon of cannonsOf(ship)) takeAway(cannon);
      store.delete(`ship:${ship}`);
    }
    const loaded = (ship: number): boolean =>
      cannonsOf(ship).some((cannon) => {
        const state = stateOf(cannon)!;
        return state.charged || state.primed || state.ammo !== undefined;
      });

    interface Stowed {
      at: [number, number];
      state: CannonState;
      /** From Endless Journey, what its magazine held. */
      magazine?: { kind: string; amount: number }[];
    }
    function stow(ship: number, emptyInto?: Thing): Stowed[] {
      const out: Stowed[] = [];
      for (const cannon of cannonsOf(ship)) {
        const north = northOf(cannon);
        let state = stateOf(cannon)!;
        if (emptyInto) {
          if (state.charged) emptyInto.add(typeOfSize(state.size, ej()).charge, 1);
          if (state.ammo !== undefined) emptyInto.add(state.ammo, 1);
          if (state.primed) emptyInto.add('fuse cord', 1);
          const { ammo: _ammo, paused: _paused, ...rest } = state;
          state = { ...rest, charged: false, primed: false, prepared: false };
        }
        // What its magazine holds goes with it, or with what it is emptied into.
        const magazine: { kind: string; amount: number }[] = [];
        for (const pile of cannon.contents()) {
          if (pile.kind && emptyInto) emptyInto.add(pile.kind, pile.amount);
          else if (pile.kind) magazine.push({ kind: pile.kind, amount: pile.amount });
        }
        working.delete(cannon.serial);
        if (north) out.push({ at: north, state, ...(magazine.length > 0 ? { magazine } : {}) });
        takeAway(cannon);
      }
      store.delete(`ship:${ship}`);
      return out;
    }
    function restore(ship: number, stowed: readonly unknown[]): void {
      const info = boats()?.shipInfo(ship);
      if (!info) return;
      for (const one of stowed as Stowed[]) {
        if (!Array.isArray(one?.at) || !one.state) continue;
        const size = one.state.size;
        if (size !== 'light' && size !== 'heavy' && size !== 'massive') continue;
        // A ship dry docked before its world came to Endless Journey comes back with Endless Journey's cannons.
        const state = ej() ? ejStateOf(one.state) : one.state;
        if (!ej() && size === 'massive') continue;
        const [dx, dy] = turned(one.at[0], one.at[1], info.facing);
        const pad = padAt(ship, { x: info.x + dx, y: info.y + dy });
        if (!pad || cannonAt(ship, { x: info.x + dx, y: info.y + dy })) continue;
        const cannon = raise(ship, pad, state);
        if (!cannon) continue;
        for (const pile of one.magazine ?? []) {
          const kind = ej() ? inEj(pile.kind) : pile.kind;
          if (engine.named(kind)?.kind) cannon.add(kind, pile.amount);
        }
      }
    }

    // ---- for NPC ships, and staff ----------------------------------------------------------

    function arm(ship: number, size: CannonSize): number {
      const info = boats()?.shipInfo(ship);
      if (!info || info.type.sort !== 'galleon') return 0;
      // High Seas has no blundercannon: its heavy cannon stands in.
      const placed: CannonSize = !ej() && size === 'massive' ? 'heavy' : size;
      let made = 0;
      for (const pad of engine.fittingsOf(ship)) {
        if (pad.data['shipPart'] !== 'cannon pad' || !pad.spot) continue;
        if (cannonAt(ship, pad.spot)) continue;
        if (raise(ship, pad, NEW_CANNON(placed))) made++;
      }
      if (made > 0) emit('placed', { ship, size: placed, count: made, by: null });
      return made;
    }
    function ready(serial: number, sort: AmmoSort = 'cannonball'): boolean {
      const cannon = cannonOf(serial);
      const state = cannon ? stateOf(cannon) : undefined;
      if (!cannon || !state) return false;
      const { paused: _paused, ...rest } = state;
      setState(cannon, {
        ...rest,
        cleaned: true,
        shots: 0,
        charged: true,
        primed: true,
        ammo: ammoFor(state.size, sort, ej()).kind,
        ...(ej() ? { prepared: true } : {}),
      });
      return true;
    }
    function fire(serial: number, by?: Being): boolean {
      const cannon = cannonOf(serial);
      return cannon !== undefined && lightFuse(cannon, by);
    }
    function targets(serial: number): { ships: number[]; beings: Being[]; things: Thing[] } {
      const cannon = cannonOf(serial);
      const found = cannon ? aim(cannon, undefined) : undefined;
      return {
        ships: [...new Set(found?.ships ?? [])],
        beings: found?.beings ?? [],
        things: [...new Set((found?.marks ?? []).flatMap((mark) => mark.thing ?? []))],
      };
    }

    function describeCannon(cannon: Thing): Record<string, unknown> {
      const state = stateOf(cannon)!;
      return {
        serial: cannon.serial,
        size: state.size,
        kind: typeOfState(state, ej()).kind,
        position: POSITIONS[positionOfCannon(cannon)],
        facing: ['north', 'east', 'south', 'west'][facingOf(cannon)],
        cleaned: state.cleaned,
        charged: state.charged,
        ammo: state.ammo ?? null,
        primed: state.primed,
        ready: ready_(state),
        hits: state.hits,
        damage: DAMAGE_LEVELS[cannonLevel(state)],
        // From Endless Journey: PREP's first step, the step paused, who is working it, and its magazine.
        ...(ej()
          ? {
              prepared: state.prepared === true,
              paused: state.paused ?? null,
              working: working.get(cannon.serial) ?? null,
              magazine: cannon
                .contents()
                .map((pile) => ({ kind: pile.kind ?? null, amount: pile.amount })),
            }
          : {}),
      };
    }
    const describeShip = (ship: number): Record<string, unknown>[] =>
      cannonsOf(ship).map(describeCannon);

    /** Staff's hand on a cannon (or every cannon of a ship): arm a galleon, make ready, empty, fire, mend, take away; from Endless Journey stock its magazine. */
    function staff(
      serial: number,
      action: { act: string; size?: CannonSize; ammo?: AmmoSort },
    ): string | { error: string } {
      if (!hs()) return { error: 'Cannons are from High Seas on.' };
      if (action.size === 'massive' && !ej())
        return { error: 'The blundercannon is from Endless Journey on.' };
      const own = cannonOf(serial);
      const ship = own ? shipOfCannon(own) : boats()?.find(serial);
      if (ship === undefined) return { error: 'There is no such cannon or ship.' };
      const chosen = own ? [own] : cannonsOf(ship);
      const plural = (n: number, one: string, many: string): string =>
        `${n} cannon${n === 1 ? one : many}`;
      switch (action.act) {
        case 'arm': {
          const size = action.size ?? 'light';
          const made = arm(ship, size);
          const name = ej() ? typeOfSize(size, true).kind : `${size} cannon`;
          return made > 0
            ? `Placed ${made} ${name}${made === 1 ? '' : 's'}.`
            : { error: 'There is no free weapon pad on that ship (or it is no galleon).' };
        }
        case 'ready':
          for (const one of chosen) ready(one.serial, action.ammo ?? 'cannonball');
          return `${plural(chosen.length, ' is', 's are')} ready to fire.`;
        case 'unload':
          for (const one of chosen) {
            const { ammo: _ammo, paused: _paused, ...rest } = stateOf(one)!;
            setState(one, {
              ...rest,
              charged: false,
              primed: false,
              ...(ej() ? { prepared: false } : {}),
            });
            working.delete(one.serial);
          }
          return `${plural(chosen.length, ' was', 's were')} emptied.`;
        case 'stock': {
          if (!ej()) return { error: 'The magazines are from Endless Journey on.' };
          const shot = ammoFor('light', action.ammo ?? 'cannonball', true).kind;
          for (const one of chosen) {
            for (const pile of one.contents()) pile.remove();
            one.add('powder charge', 20);
            one.add(shot, 20);
            one.add('fuse cord', 20);
          }
          return `${plural(chosen.length, "'s magazine was", "s' magazines were")} stocked with twenty each of powder charges, ${shot}s and fuse cord.`;
        }
        case 'fire': {
          const fired = chosen.filter((one) => lightFuse(one, undefined)).length;
          return fired > 0
            ? `${plural(fired, '', 's')} fired.`
            : { error: 'None is ready to fire (make it ready first).' };
        }
        case 'repair':
          for (const one of chosen) setState(one, { ...stateOf(one)!, hits: CANNON_HITS });
          return `${plural(chosen.length, ' was', 's were')} mended.`;
        case 'remove':
          for (const one of chosen) takeAway(one);
          return `${plural(chosen.length, ' was', 's were')} taken away.`;
      }
      return {
        error: `Say what to do: arm, ready, unload, ${ej() ? 'stock, ' : ''}fire, repair or remove.`,
      };
    }

    function status(): unknown {
      return {
        highSeas: hs(),
        endlessJourney: ej(),
        kinds: Object.values(cannonTypes(ej())).map((type) => ({
          size: type.size,
          kind: type.kind,
          deed: type.deed,
          range: type.range,
          charge: type.charge,
          stepSeconds: type.actionSeconds,
        })),
        ammo: (ej() ? EJ_AMMO : AMMO).map((ammo) => ({
          kind: ammo.kind,
          size: ammo.size,
          sort: ammo.sort,
          damage: ammo.damage,
        })),
        ...(ej()
          ? {
              magazine: {
                items: MAGAZINE_ITEMS,
                stones: MAGAZINE_STONES,
                kinds: [...MAGAZINE_KINDS],
              },
              prepSeconds: PREP_SECONDS,
              fuseSeconds: EJ_FUSE_SECONDS,
              workRange: EJ_WORK_RANGE,
              converted: store.get<number>('converted') ?? 0,
            }
          : { fuseSeconds: FUSE_SECONDS, workRange: WORK_RANGE }),
        cannons: allShips().reduce((sum, ship) => sum + cannonsOf(ship).length, 0),
      };
    }

    // ---- niter -------------------------------------------------------------------------

    /** A dungeon's banks of ore looked at for niter lately, by the bank, until when. */
    const looked = new Map<string, number>();
    function found(by: Being, at: { map: number; x: number; y: number }): boolean {
      if (!hs()) return false;
      const aboard = boats()?.shipOf(by) !== undefined;
      const dungeon = engine.placeAt(by)?.kind === 'dungeon';
      if (!aboard && !dungeon) return false;
      const bank = `${at.map}:${at.x >> 3}:${at.y >> 3}`;
      const now = engine.now();
      if (!aboard && (looked.get(bank) ?? 0) > now) return false;
      if (dungeon) looked.set(bank, now + NITER_BANK_SECONDS);
      // From Endless Journey, Felucca's niter is sought with a thousand more luck (Publish 104: "Harvesting saltpeter in Felucca now grants a 1000 point luck bonus").
      const luck = propertyOf(by, 'luck') + (ej() && at.map === FELUCCA ? FELUCCA_LUCK : 0);
      if (Math.random() >= niterChance(by.skill('Mining'), luck, aboard)) return false;
      let size = 1 + Math.floor(Math.random() * 5);
      if (luck / 2500 > Math.random()) size++;
      size = Math.min(5, size);
      let spot: Spot | undefined;
      if (!dungeon) spot = { map: at.map, x: at.x, y: at.y, z: by.z + 3 };
      else
        for (let i = 0; i < NITER_TRIES && !spot; i++) {
          const x = at.x - 2 + Math.floor(Math.random() * 5);
          const y = at.y - 2 + Math.floor(Math.random() * 5);
          const z = engine.standableZ({ map: at.map, x, y });
          if (z !== undefined && shard.at({ map: at.map, x, y }).length === 0)
            spot = { map: at.map, x, y, z };
        }
      if (!spot) return false;
      const deposit = shard.create('niter deposit', spot);
      if (!deposit) return false;
      deposit.set('niter', size * NITER_PER_SIZE);
      engine.setGraphic(deposit, NITER_GRAPHICS[size - 1]!);
      by.tellCliloc(1149918, undefined, { args: NITER_SIZES[size - 1]! }); // You have uncovered a ~1_SIZE~ deposit of niter! Mine it to obtain saltpeter.
      emit('niter', { by: by.serial, deposit: deposit.serial, size: NITER_SIZES[size - 1]! });
      return true;
    }
    function niterSizeOf(deposit: Thing): string | undefined {
      const hits = Number(deposit.data['niter'] ?? 0);
      return hits > 0 ? NITER_SIZES[niterSize(hits)] : undefined;
    }
    function mineNiter(by: Being, deposit: Thing, wear: () => void): void {
      if (!deposit.exists || deposit.kind !== 'niter deposit') return;
      if (deposit.spot) by.face(directionTo(by, deposit.spot));
      by.animate(11, 5);
      after(1, () => {
        if (by.gone || by.dead || !deposit.exists) return;
        const chance = (by.skill('Mining') - 60) / 40;
        if (!by.checkSkill('Mining', chance) && !by.isStaff) return by.tellCliloc(1149923); // You mine the niter deposit but fail to produce any usable saltpeter.
        const count = by.skill('Mining') > 100 && Math.random() < 0.5 ? 2 : 1;
        by.tellCliloc(1149924, undefined, { args: String(count) }); // You extract ~1_COUNT~ saltpeter from the niter deposit.
        if (by.pack?.fits(engine.named('saltpeter')?.graphic ?? 0x423a, count))
          by.pack.add('saltpeter', count);
        else by.drop('saltpeter', count);
        by.sound(0x125 + Math.floor(Math.random() * 2));
        wear();
        const hits = Number(deposit.data['niter'] ?? 0) - 1;
        if (hits <= 0) {
          by.tell('You have mined the last of the niter deposit.');
          return deposit.remove();
        }
        deposit.set('niter', hits);
        const look = NITER_GRAPHICS[niterSize(hits)]!;
        if (deposit.graphic !== look) engine.setGraphic(deposit, look);
      });
    }
    const directionTo = (from: Being, to: Spot): number => {
      const dx = Math.sign(to.x - from.x);
      const dy = Math.sign(to.y - from.y);
      return [
        [0, -1],
        [1, -1],
        [1, 0],
        [1, 1],
        [0, 1],
        [-1, 1],
        [-1, 0],
        [-1, -1],
      ].findIndex(([x, y]) => x === dx && y === dy);
    };
    // A niter deposit is dug, not carried off.
    forbid('lift', (_by, thing) =>
      thing.kind === 'niter deposit' ? 'You cannot pick that up.' : undefined,
    );

    // ---- when the server starts ---------------------------------------------------------

    // What is kept of a ship's cannons that are gone, or of a ship that is, is let go.
    // Ships are the boats system's to know: without it (turned off, or failed to start) no ship's cannons are let go.
    const shipsKnown = boats();
    for (const ship of allShips()) {
      if (shipsKnown && !shipsKnown.shipInfo(ship)) {
        for (const cannon of cannonsOf(ship)) cannon.remove();
        store.delete(`ship:${ship}`);
        continue;
      }
      setList(
        ship,
        listOf(ship).filter((serial) => cannonOf(serial) !== undefined),
      );
    }
    // A world that has come to Endless Journey has its High Seas cannons and supplies remade.
    if (ej()) convert();

    function emit(type: string, data: Record<string, unknown>): void {
      shard.emit(type, data);
    }

    provide('cannons', {
      useDeed,
      useCannon,
      useMatch,
      tooltip,
      niterSizeOf,
      thingMenu,
      shipChanged,
      shipGone,
      of: (ship: number) => listOf(ship),
      loaded,
      stow,
      restore,
      arm,
      ready,
      fire,
      targets,
      whenHit: (handler: (ship: number, by: Being | undefined, damage: number) => void) =>
        void hitHandlers.push(handler),
      found,
      mineNiter,
      magazineReceive,
      dyeCannon,
      prep,
      convert,
      // The panel's and the API's.
      describeShip,
      staff,
      status,
    } satisfies Cannons & Record<string, unknown>);
  },
  {
    about:
      "High Seas' ship cannons: placed on a galleon's weapon pads from their deeds, swabbed, charged, loaded, primed and fired along the ship's sides; the shot's harm to ships, the sea's beasts and crews, who may fire on whom, mending and dismantling, matches, and niter deposits for saltpeter. From Endless Journey (Publish 104) the culverin, carronade and blundercannon, each with its magazine, worked by PREP and FIRE, and High Seas' cannons and ammunition remade as the world comes to it.",
    since: 'hs',
  },
);
