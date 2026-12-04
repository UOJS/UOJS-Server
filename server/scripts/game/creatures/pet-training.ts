import {
  Sheet,
  categoriesWindow,
  classicConfirm,
  previews,
  valueConfirm,
  windowKind,
  type Art,
} from '../_ui/index.ts';
import {
  castsSpells,
  system,
  type Ability,
  type Being,
  type CanvasPart,
  type Creature,
  type ResistKind,
  type Thing,
} from '@uojs/server/scripting';
import {
  foesAbout,
  hitPoisonOf,
  libraryAbility,
  libraryAbilityNamed,
} from './_creature-abilities.ts';
import { CREATURE_MOVES } from './_creature-moves.ts';
import { ninjaFighting, samuraiFighting } from './_eastern-fighters.ts';
import { BODY_GUARD, masteryOf } from '../skills/_masteries.ts';
import type { MlQuests } from '../quests/_ml-quests.ts';
import {
  ABILITY_WORDS,
  AVERAGE_THRESHOLD,
  AVERAGE_THRESHOLDS,
  CATEGORY_WORDS,
  COMBAT_SKILLS,
  DAMAGE_TABLE,
  FIGHTING_MASTERIES,
  MAGIC_SKILLS,
  MAGICAL_WORDS,
  MASTERY_SKILL,
  MAX_TAME_REQUIREMENT,
  MOVE_WORDS,
  NATURAL,
  POWER_HOUR_EVERY,
  POWER_HOUR_SECONDS,
  PREFERRED_FOOD,
  RESISTS,
  RESIST_WEIGHT_CAP,
  RULE_BREAKERS,
  SLOT_LOWERABLE,
  STAT_WEIGHT_CAP,
  TRAINING,
  definitionIn,
  TRAINING_POINTS,
  VITAL_WEIGHT_CAP,
  advanceFor,
  damageCapFor,
  damageStepOf,
  gainsPerFoe,
  requirementIncrease,
  startingPoints,
  trainingPoint,
  type MagicalAbility,
  type PetStat,
  type TrainingDefinition,
  type TrainingPoint,
} from './_pet-training.ts';
import type { Pets } from './pets.ts';
import { makeElement } from './monsters/dragons/_elemental-drakes.ts';

/**
 * Time of Legends' animal training (Publish 97, 27 April 2017, as the era
 * ends it at Publish 98.2): pets trained past the slots they take, up to
 * their kind's most, in new ways to fight.
 *
 * - **Taming.** A creature tamed takes its kind's least slots (_pet-training.ts),
 *   or for some kinds a weak one (its hit points a third of the way or less
 *   from its kind's least to its most) one fewer: "Control slot requirements
 *   for pets have been reworked to take variation within the species into
 *   account". It takes its kind's taming to control, more as it is trained.
 *   A pet of before keeps the slots it took ("Existing pets will retain
 *   their current control slot requirement"), its least then no more than that.
 * - **Beginning.** From the Animal Lore window its master begins its
 *   training ("Begin Animal Training"), while it takes fewer slots than its
 *   most. Its progress is a bar to a hundred: as it fights a creature that is
 *   nobody's, or is hurt by one (three times in ten), seven chances in a
 *   hundred less one for each slot it has gained, it learns a sixty-fourth of
 *   how hard that foe is to bard (two and a half at most), from a foe no more
 *   than fifty easier than itself, as often as it may from one foe (always
 *   at one or two slots, at three half of what would fill the bar, after
 *   that a quarter): "*The pet's battle experience has slightly increased!*"
 *   (under 1.3), fairly (under 2.5), greatly. From a pet or what was
 *   summoned, nothing: "*The pet does not appear to train from that*". The
 *   real-time progress window opens to its master within twelve tiles.
 * - **Power Hour.** "Once per day, starting when a pet first gains training
 *   progress that day": for an hour each foe teaches it twice as often
 *   (1157569 as it begins, 1157570 as it ends).
 * - **Training.** At a full bar it has its training points (2556 for a pet
 *   that goes from one slot to two, 2381 from one to three, else 1501), and
 *   its master spends them from the Animal Training menu on properties, each
 *   at its weight a point: stats and resistances (each to its most, and the
 *   stats, the hit points, stamina and mana, and the resistances each to a
 *   total of weights), regeneration, base damage (to a most by its slots),
 *   skill caps (each by a power scroll of that cap in the pack), a magical
 *   ability (a school of magic or a fighting mastery, one at a time), and a
 *   special ability, special moves and an area effect, three at most of the
 *   last four together. The first property trained raises its slots by one
 *   (after a warning: "You are about to increase this pet's control slots"),
 *   and the taming it takes by 21 (22 for a later slot); the second at that
 *   slot by 3, later ones by 2, to 108 at most; and its master must have the
 *   taming. When its points are spent it may begin again, while it takes
 *   fewer than its most. All of it is final; "Cancel Training Process" ends
 *   a training with its points unspent (Publish 98.2).
 * - **Planning.** With planning enabled, what would be trained is added to a
 *   plan of up to twenty, each with its value and cost, to be trained one by
 *   one after.
 * - **What it does.** A pet's special abilities, area effects and special
 *   moves are the library's (_creature-abilities.ts) and the weapon moves'
 *   (game/combat/weapon-abilities.ts), its kind's and those taught, and every one costs
 *   it mana ("Special Moves, Special Abilities, Magics, and Area Effects now
 *   require mana for pets to use"). Its magical ability is how it fights:
 *   Magery, Magery Mastery, Mysticism, Spellweaving, Necromancy and the
 *   necromage's casting as a creature casts (castsSpells), each alone;
 *   Chivalry by Consecrate Weapon, Enemy of One and Dispel Evil, and only
 *   for a master of good karma (the necromancers' only for one of none or
 *   evil); Bushido and Ninjitsu as a samurai and a ninja fight, only for a
 *   creature tamed in Tokuno, with Whirlwind Attack or Frenzied Whirlwind;
 *   Discordance played at its foe (its music its Discordance); Poisoning
 *   its blows poisoned by its Poisoning (a pet without it poisons nothing);
 *   and the fighting masteries (Piercing, Bashing, Slashing, Battle Defense,
 *   Wrestling Mastery) that mastery's abilities used at its foe every ten to
 *   sixty seconds, with the moves each asks and no others.
 *
 * Saved with the pet (pets.ts keeps it with its numbers), and made again
 * with it. Offered as "pet-training". Told: `pet-training.begun`,
 * `.ready`, `.trained`, `.ended`, `.power-hour`.
 *
 * Decided here, where the game left it open:
 * - Publish 98.1 says "Pet slots are no longer adjusted by the pet training
 *   process"; the publish's own description of the training (and the game's
 *   pages on it after) keep a slot to each stage, so this does too.
 * - Discordance is played with the pet's Discordance as its music.
 */

const KIND_LORE = windowKind(0x7b40, import.meta.url, 'animal lore');
const KIND_PROGRESS = windowKind(0x7b41, import.meta.url, 'pet training progress');
const KIND_CONFIRM = windowKind(0x7b42, import.meta.url, 'animal training confirmation');
const KIND_OPTIONS = windowKind(0x7b43, import.meta.url, 'animal training menu');
const KIND_TRAIN = windowKind(0x7b44, import.meta.url, 'training confirmation');
const KIND_PLAN = windowKind(0x7b45, import.meta.url, 'pet training planning');
const KIND_INFO = windowKind(0x7b46, import.meta.url, 'discovering animal training');

/** The most a plan holds. */
const PLAN_MOST = 20;
/** How near its master must be for a pet to be trained or its progress window to open. */
const NEAR = 12;
const LABEL = 0x24e5;
const HEADING = 200;

interface PlanEntry {
  point: string;
  value: number;
  cost: number;
}

/** What animal training keeps of a pet, on the pet (`training` in its data), as it is saved. */
export interface Profile {
  /** The slots it takes, and its least and most. */
  slots: number;
  min: number;
  max: number;
  /** The Animal Taming it takes to control. */
  tame: number;
  begun: boolean;
  progress: number;
  points: number;
  start: number;
  /** Whether this training has raised its slots yet, and how often it has been trained at this slot. */
  raised: boolean;
  level: number;
  warned: boolean;
  planning: boolean;
  plan: PlanEntry[];
  /** Power Hour: when it last began, by the wall clock, and whether it runs. */
  powerAt: number;
  power: boolean;
  /** What it has of its own kind: its magic, special abilities, area effects and moves. */
  natural: { magical: MagicalAbility[]; special: string[]; area: string[]; moves: string[] };
  /** What it has been taught: its one magical ability, and the rest. */
  magical?: MagicalAbility;
  special: string[];
  area: string[];
  moves: string[];
  regen: { hits: number; stam: number; mana: number };
  /** Its base damage's step, if training has set it. */
  damage?: number;
  /** Its most stamina and mana, where training has set them. */
  stamMax?: number;
  manaMax?: number;
  /** What training has set its resistances to. */
  resists?: Partial<Record<ResistKind, number>>;
  /** Its skill caps, where training has raised them. */
  caps: Record<string, number>;
  /** What it has been trained in, oldest first. */
  advancements: string[];
  /** Tamed in Tokuno: it may learn Bushido and Ninjitsu. */
  tokuno: boolean;
  /** A crimson or platinum drake's element (game/creatures/monsters/dragons/_elemental-drakes.ts). */
  element?: ResistKind;
}

/** What the rest of the game may ask of animal training. */
export interface PetTraining {
  /** Whether the world's era has it. */
  readonly on: boolean;
  /** A pet's training, if it has any. */
  profileOf(pet: Being): Readonly<Profile> | undefined;
  /** A kind's definition, by its key, if it may be trained. */
  definition(kind: string): TrainingDefinition | undefined;
  /** A creature has just been tamed: its slots and taming by its power. */
  tamed(pet: Creature, master: Being): void;
  /** Begins a pet's training, as its master would. False if it may not. */
  begin(pet: Creature): boolean;
  /** Ends a pet's training, its points unspent. */
  end(pet: Creature): boolean;
  /** Sets a pet's progress, from 0 to 100 (staff). */
  setProgress(pet: Creature, progress: number): boolean;
  /** Sets a pet's training points (staff). */
  setPoints(pet: Creature, points: number): boolean;
  /** Begins a pet's Power Hour now (staff). */
  powerHour(pet: Creature): boolean;
  /** A foe has been fought: what the pet learns of it. */
  progress(pet: Creature, foe: Being): void;
  /** Trains a property as its master would, by its id ("stat:str", "move:ArmorIgnore") and value: why not, if it may not be. */
  train(pet: Creature, master: Being, point: string, value: number): string | undefined;
  /** What a property would cost and come to now: its value held within what it may be. */
  quote(
    pet: Creature,
    point: string,
    value?: number,
  ): { value: number; start: number; cost: number; max: number } | undefined;
  /** The properties a pet may be trained in now, by category. */
  available(pet: Creature): Record<string, string[]>;
  /** Shows someone the Animal Lore window for a creature. */
  lore(by: Being, creature: Creature): void;
  /** Where Publish 97's new tameables are found (world-spawns.ts). */
  spawnPoints(): readonly unknown[];
  /** The pets in training in the world, for the panel. */
  status(): {
    era: boolean;
    pets: {
      serial: number;
      name: string;
      kind: string;
      master: number | null;
      slots: number;
      max: number;
      progress: number;
      points: number;
      powerHour: boolean;
    }[];
  };
}

const keyOf = (kind: string): string => kind.toLowerCase().replace(/[^a-z]/g, '');

/**
 * Where Publish 97's new tameables are found, from Time of Legends, beside
 * the spawns' own points of where the publish says (world-spawns.ts raises
 * them): the crimson and platinum drakes in Destard (both facets) and Kotl
 * City, the ossein ram in Deceit, the blood fox in Ilshenar, the frost mite
 * in Tokuno, and the lion, the sabre-toothed tiger and the triceratops in
 * the Valley of Eodon. The publish names the Ice Dungeon, Montor and Umbra
 * for the drakes too, where the spawns keep no point of their own to stand
 * beside, and no place for the palomino.
 */
const SPAWN_POINTS = [
  ...[0, 1].flatMap((map) => [
    {
      id: `pet training:destard drakes ${map} 1`,
      name: 'Destard drakes',
      map,
      x: 5141,
      y: 834,
      z: 0,
      range: 30,
      entries: [
        { kind: 'crimsondrake', max: 2 },
        { kind: 'platinumdrake', max: 2 },
      ],
    },
    {
      id: `pet training:destard drakes ${map} 2`,
      name: 'Destard drakes',
      map,
      x: 5209,
      y: 965,
      z: -40,
      range: 30,
      entries: [
        { kind: 'crimsondrake', max: 2 },
        { kind: 'platinumdrake', max: 2 },
      ],
    },
    {
      id: `pet training:deceit ossein rams ${map}`,
      name: 'Deceit ossein rams',
      map,
      x: 5219,
      y: 552,
      z: 0,
      range: 20,
      entries: [{ kind: 'osseinram', max: 2 }],
    },
  ]),
  {
    id: 'pet training:kotl drakes',
    name: 'Kotl City drakes',
    map: 5,
    x: 541,
    y: 2406,
    z: 10,
    range: 10,
    entries: [
      { kind: 'crimsondrake', max: 1 },
      { kind: 'platinumdrake', max: 1 },
    ],
  },
  {
    id: 'pet training:ilshenar blood foxes',
    name: 'Ilshenar blood foxes',
    map: 2,
    x: 1127,
    y: 1112,
    z: -34,
    range: 30,
    entries: [{ kind: 'bloodfox', max: 3 }],
  },
  {
    id: 'pet training:tokuno frost mites',
    name: 'Tokuno frost mites',
    map: 4,
    x: 1181,
    y: 484,
    z: 22,
    range: 25,
    entries: [{ kind: 'frostmite', max: 2 }],
  },
  {
    id: 'pet training:eodon cats',
    name: 'Eodon lions and sabre-toothed tigers',
    map: 5,
    x: 454,
    y: 1895,
    z: 0,
    range: 12,
    entries: [
      { kind: 'lion', max: 2 },
      { kind: 'sabertoothedtiger', max: 2 },
    ],
  },
  {
    id: 'pet training:eodon triceratops',
    name: 'Eodon triceratops',
    map: 5,
    x: 425,
    y: 1404,
    z: 40,
    range: 12,
    entries: [{ kind: 'triceratops', max: 2 }],
  },
].map((point) => ({
  ...point,
  max: point.entries.reduce((sum, entry) => sum + entry.max, 0),
  minDelay: 300,
  maxDelay: 600,
  since: 'tol' as const,
}));
const roll = (min: number, max: number): number =>
  min + Math.floor(Math.random() * (max - min + 1));
const right = (text: string, color?: string): string =>
  `${color ? `<BASEFONT COLOR=${color}>` : ''}<div align=right>${text}</div>`;
const center = (text: string): string => `<CENTER>${text}</CENTER>`;

// ---- the windows, each drawn from a plain view -------------------------------------------------

type Category = TrainingPoint['category'];

const label = (
  x: number,
  y: number,
  number: number,
  width = 160,
  color = LABEL,
  args?: string,
): CanvasPart => ({
  x,
  y,
  cliloc: number,
  width,
  height: 18,
  color,
  ...(args ? { args } : {}),
});
const words = (x: number, y: number, width: number, text: string): CanvasPart => ({
  x,
  y,
  words: text,
  width,
  height: 18,
});
const statText = (n: number): string => right(n === 0 ? '---' : String(n));
const pair = (now: number, most: number): string => right(most === 0 ? '---' : `${now}/${most}`);
const decimal = (n: number): string => right(n === 0 ? '---' : n.toFixed(1));
const percent = (n: number, color?: string): string => right(n <= 0 ? '---' : `${n}%`, color);
const pageTurns = (back: number, next: number): CanvasPart[] => [
  { x: 240, y: 328, turn: next, art: [0x15e1, 0x15e5] },
  { x: 217, y: 328, turn: back, art: [0x15e3, 0x15e7] },
];
/** The game's wide button (0x9CC8) with its words over it. */
const BUTTON: Art = [0x9cc8, 0x9cc7];

/** The lore window's skills, by page: the client's words for each, and the skill. */
const COMBAT_ROWS: readonly (readonly [number, string])[] = [
  [1044103, 'Wrestling'],
  [1044087, 'Tactics'],
  [1044086, 'Resisting Spells'],
  [1044061, 'Anatomy'],
  [1002082, 'Healing'],
  [1002122, 'Poisoning'],
  [1044074, 'Detecting Hidden'],
  [1002088, 'Hiding'],
  [1002118, 'Parrying'],
];
const LORE_ROWS: readonly (readonly [number, string])[] = [
  [1044085, 'Magery'],
  [1044076, 'Evaluating Intelligence'],
  [1044106, 'Meditation'],
  [1044109, 'Necromancy'],
  [1002140, 'Spirit Speak'],
  [1044115, 'Mysticism'],
  [1044110, 'Focus'],
  [1044114, 'Spellweaving'],
  [1044075, 'Discordance'],
];
const LORE_ROWS_2: readonly (readonly [number, string])[] = [
  [1044112, 'Bushido'],
  [1044113, 'Ninjitsu'],
  [1044111, 'Chivalry'],
];
/** Each resistance's colour in the lore window. */
const RESIST_COLORS = [undefined, '#FF0000', '#000080', '#008000', '#BF80FF'];

/** A skill as the lore window shows it: its value and cap, or nothing for one under 10. */
type SkillLine = { value: number; cap: number } | null;

/** Everything the new Animal Lore window shows of a creature, as plain values. */
export interface LoreView {
  name: string;
  /** For its master: whether it may begin training, or its progress if it has begun. */
  training?: { mayBegin: boolean; progress?: number };
  hits: number;
  hitsMax: number;
  stam: number;
  stamMax: number;
  mana: number;
  manaMax: number;
  str: number;
  dex: number;
  int: number;
  barding: number;
  /** The client's words for its loyalty. */
  loyalty: number;
  /** Its regeneration of hit points, stamina and mana. */
  regen: readonly [number, number, number];
  /** Its resistances and its damage's kinds, in the order physical, fire, cold, poison, energy. */
  resists: readonly number[];
  damageTypes: readonly number[];
  damage: readonly [least: number, most: number];
  /** Its skills, in the order of the lore window's rows (combat, lore and knowledge, and the rest). */
  combat: readonly SkillLine[];
  lore: readonly SkillLine[];
  lore2: readonly SkillLine[];
  /** The client's words for what it eats and the pack it hunts with. */
  food: number;
  pack: number;
  /** The slots it takes and may come to, and the taming it takes: for one that may be tamed, or a pet. */
  slots?: { from: number; to: number; tame: number };
  /** The client's words for each of its abilities. */
  abilities: readonly number[];
  /** What it has been trained in, newest first: each property's words and, for a skill, its cap (null for one not known). */
  advancements: readonly ({ cliloc: number; cap?: number } | null)[];
}

/** What the lore window's buttons stand for. */
type LorePress = 'close' | 'progress' | 'options' | 'cancel' | 'begin';

const skillLine = (line: SkillLine): string =>
  line === null ? right('---') : right(`${line.value.toFixed(1)}/${line.cap}`);

/** The new Animal Lore window, from Time of Legends: every page of what the creature is, and its training. */
function loreSheet(view: LoreView): Sheet<LorePress> {
  const sheet = new Sheet<LorePress>({
    kind: KIND_LORE,
    width: 310,
    height: 349,
    frame: 0,
    at: [250, 50],
  })
    .add({ x: 0, y: 24, panel: [310, 325], art: 0x24a4 })
    .add(words(47, 32, 210, `<CENTER><BASEFONT COLOR=#000080>${view.name}</BASEFONT></CENTER>`))
    .button(140, 0, 'close', [0x82d, 0x82d])
    .picture(40, 62, 0x82b)
    .picture(40, 258, 0x82b);
  const training = view.training;
  if (training) {
    sheet.picture(28, 272, 0x826);
    if (training.progress !== undefined) {
      const progress = training.progress;
      sheet.add({ x: 53, y: 290, picture: 0x805 }, label(47, 270, 1157491, 160, HEADING)); // Pet Training Progress:
      if (progress >= 1)
        sheet.add({
          x: 53,
          y: 290,
          tiled: 0x806,
          width: Math.trunc(109 * (progress / 100)),
          height: 11,
        });
      sheet.add(words(162, 285, 50, right(`${progress.toFixed(1)}%`)));
      sheet.button(215, 288, 'progress', [0x15e1, 0x15e5], { tooltip: 1157568 }); // View real-time training progress.
      if (progress >= 100)
        sheet.button(53, 305, 'options', [0x837, 0x838]).add(label(73, 300, 1157492, 160, 0)); // Pet Training Options
      sheet.button(250, 280, 'cancel', [0x9aa, 0x9a9], { tooltip: 1158013 }); // Cancel Training Process.
    } else if (training.mayBegin) {
      sheet
        .add(label(47, 270, 1157487, 160, HEADING)) // Begin Animal Training
        .button(53, 288, 'begin', [0x837, 0x838]);
    }
  }
  const advPages = Math.ceil(view.advancements.length / 9);
  const pages = 8 + advPages;
  // 1: attributes.
  sheet.add(
    { page: 1 },
    { x: 28, y: 76, picture: 0x826 },
    label(47, 74, 1049593, 160, HEADING), // Attributes
    label(53, 92, 1049578), // Hits
    words(180, 92, 75, pair(view.hits, view.hitsMax)),
    label(53, 110, 1049579), // Stamina
    words(180, 110, 75, pair(view.stam, view.stamMax)),
    label(53, 128, 1049580), // Mana
    words(180, 128, 75, pair(view.mana, view.manaMax)),
    label(53, 146, 1028335), // Strength
    words(180, 146, 75, statText(view.str)),
    label(53, 164, 3000113), // Dexterity
    words(180, 164, 75, statText(view.dex)),
    label(53, 182, 3000112), // Intelligence
    words(180, 182, 75, statText(view.int)),
    label(53, 200, 1070793), // Barding Difficulty
    words(180, 200, 75, decimal(view.barding)),
    { x: 28, y: 220, picture: 0x826 },
    label(47, 220, 1049594, 160, HEADING), // Loyalty Rating
    label(53, 236, view.loyalty),
    ...pageTurns(pages, 2),
  );
  // 2: regeneration.
  sheet.add(
    { page: 2 },
    { x: 28, y: 76, picture: 0x826 },
    label(47, 74, 1049593, 160, HEADING),
    label(53, 92, 1075627), // Hit Point Regeneration
    words(180, 92, 75, statText(view.regen[0])),
    label(53, 110, 1079411), // Stamina Regeneration
    words(180, 110, 75, statText(view.regen[1])),
    label(53, 128, 1079410), // Mana Regeneration
    words(180, 128, 75, statText(view.regen[2])),
    ...pageTurns(1, 3),
  );
  // 3: resistances; 4: damage.
  sheet.add(
    { page: 3 },
    { x: 28, y: 76, picture: 0x826 },
    label(47, 74, 1061645, 160, HEADING), // Resistances
    ...RESISTS.flatMap((_kind, i) => [
      label(53, 92 + i * 18, 1061646 + i),
      words(180, 92 + i * 18, 75, percent(view.resists[i] ?? 0, RESIST_COLORS[i])),
    ]),
    ...pageTurns(2, 4),
  );
  const [least, most] = view.damage;
  sheet.add(
    { page: 4 },
    { x: 28, y: 76, picture: 0x826 },
    label(47, 74, 1017319, 160, HEADING), // Damage
    ...RESISTS.flatMap((_kind, i) => [
      label(53, 92 + i * 18, 1061646 + i),
      words(180, 92 + i * 18, 75, percent(view.damageTypes[i] ?? 0, RESIST_COLORS[i])),
    ]),
    label(53, 182, 1076750), // Base Damage
    words(180, 182, 75, right(least <= 0 || most <= 0 ? '---' : `${least}-${most}`)),
    ...pageTurns(3, 5),
  );
  // 5: combat ratings; 6 and 7: lore and knowledge.
  const rows = (
    skills: readonly (readonly [number, string])[],
    lines: readonly SkillLine[],
  ): CanvasPart[] =>
    skills.flatMap(([number], i) => [
      label(53, 92 + i * 18, number),
      words(180, 92 + i * 18, 100, skillLine(lines[i] ?? null)),
    ]);
  sheet.add(
    { page: 5 },
    { x: 28, y: 76, picture: 0x826 },
    label(47, 74, 3001030, 160, HEADING), // Combat Ratings
    ...rows(COMBAT_ROWS, view.combat),
    ...pageTurns(4, 6),
    { page: 6 },
    { x: 28, y: 76, picture: 0x826 },
    label(47, 74, 3001032, 160, HEADING), // Lore & Knowledge
    ...rows(LORE_ROWS, view.lore),
    ...pageTurns(5, 7),
    { page: 7 },
    { x: 28, y: 76, picture: 0x826 },
    label(47, 74, 3001032, 160, HEADING),
    ...rows(LORE_ROWS_2, view.lore2),
    { x: 28, y: 146, picture: 0x826 },
    label(47, 144, 1049563, 160, HEADING), // Preferred Foods
    label(53, 164, view.food),
    { x: 28, y: 182, picture: 0x826 },
    label(47, 182, 1049569, 160, HEADING), // Pack Instincts
    label(53, 200, view.pack),
    ...pageTurns(6, 8),
  );
  // Its slots and the taming it takes, for one that may be tamed or is a pet.
  if (view.slots)
    sheet.add(
      { x: 28, y: 218, picture: 0x826 },
      label(47, 216, 1115783, 160, HEADING), // Pet Slots
      words(53, 236, 80, `<BASEFONT COLOR=#57412F>${view.slots.from} => ${view.slots.to}`),
      label(158, 236, 1157600, 115, LABEL, view.slots.tame.toFixed(1)),
    );
  // 8: its abilities; 9 on: what it has been trained in, newest first.
  sheet.add({ page: 8 }, { x: 28, y: 76, picture: 0x826 }, label(47, 74, 3001032, 160, HEADING));
  view.abilities.forEach((number, i) => sheet.add(label(53, 92 + i * 18, number, 180)));
  sheet.add(...pageTurns(7, advPages > 0 ? 9 : 1));
  for (let page = 1; page <= advPages; page++) {
    sheet.add(
      { page: 8 + page },
      { x: 28, y: 76, picture: 0x826 },
      label(47, 74, 1157505, 160, HEADING), // Pet Advancements
    );
    view.advancements.slice((page - 1) * 9, page * 9).forEach((entry, i) => {
      if (!entry) return;
      const skill = entry.cap !== undefined;
      sheet.add(label(53, 92 + i * 18, entry.cliloc, 180, skill ? 0x0200 : 0x7d00));
      if (entry.cap !== undefined)
        sheet.add(words(180, 92 + i * 18, 75, right(entry.cap.toFixed(1))));
    });
    sheet.add(...pageTurns(7 + page, page === advPages ? 1 : 9 + page));
  }
  return sheet;
}

/** The real-time progress window: each pet in training, its name and progress. */
function progressSheet(training: readonly { name: string; progress: number }[]): Sheet<'close'> {
  const sheet = new Sheet<'close'>({
    kind: KIND_PROGRESS,
    width: 254,
    height: 280,
    frame: 0,
    at: [50, 200],
  })
    .add(
      { x: 0, y: 24, panel: [254, 254 + Math.max(0, training.length - 1) * 60], art: 0x24a4 },
      { x: 30, y: 32, cliloc: 1114513, width: 200, height: 18, args: '#1157491' }, // Pet Training Progress:
    )
    .button(120, 0, 'close', [0x82d, 0x82d]);
  training.forEach(({ name, progress }, i) => {
    sheet.add(
      words(53, 60 + 40 * i, 210, `<BASEFONT COLOR=#000080>${name}</BASEFONT>`),
      { x: 53, y: 80 + 40 * i, picture: 0x805 },
      ...(progress >= 1
        ? [
            {
              x: 53,
              y: 80 + 40 * i,
              tiled: 0x806,
              width: Math.trunc(109 * (progress / 100)),
              height: 11,
            } as CanvasPart,
          ]
        : []),
      words(162, 78 + 40 * i, 50, right(`${progress.toFixed(1)}%`)),
    );
  });
  return sheet;
}

/** A confirmation of animal training's: its title and words (the client's by number, or the script's own), Yes and Cancel. */
function trainingConfirm(said: { title: number; body: number } | { text: string }): Sheet<boolean> {
  return classicConfirm({
    kind: KIND_CONFIRM,
    width: 454,
    height: 240,
    frame: 0,
    at: [250, 50],
    parts: [
      { x: 0, y: 0, panel: [454, 240], art: 0x24a4 },
      ...('text' in said
        ? [
            words(0, 12, 454, center('<BASEFONT COLOR=#FFFFFF>Animal Training</BASEFONT>')),
            // As tall as the client's words in the other confirmations, so the warning shows whole.
            { x: 55, y: 65, words: said.text, width: 344, height: 80 },
          ]
        : [
            {
              x: 0,
              y: 12,
              cliloc: 1114513,
              width: 454,
              height: 16,
              args: `#${said.title}`,
              color: 0x7fff,
            },
            { x: 55, y: 65, cliloc: said.body, width: 344, height: 80, color: 0x4400 },
          ]),
      { x: 70, y: 150, agree: true, art: BUTTON },
      words(70, 153, 126, center('Yes')),
      { x: 235, y: 150, agree: false, art: BUTTON },
      words(235, 153, 126, center('Cancel')),
    ],
  });
}

const CATEGORIES: readonly (readonly [Category, number])[] = [
  ['stats', 3010049],
  ['resists', 1114254],
  ['magic skills', 1157495],
  ['combat skills', 1157496],
  ['magical', 1157481],
  ['special', 1157480],
  ['moves', 1157479],
  ['area', 1157482],
];

/** What the Animal Training menu shows: the categories with anything to offer, and the properties of the one open. */
export interface OptionsView {
  categories: readonly Category[];
  points: readonly { id: string; cliloc: number }[];
}
type OptionsPress = 'cancel' | 'plan' | 'info' | { category: Category } | { point: string };

/** The Animal Training menu: the categories, and the selections of one, on the game's two-column window. */
function optionsSheet(view: OptionsView): Sheet<OptionsPress> {
  return categoriesWindow<OptionsPress>({
    look: 'training',
    kind: KIND_OPTIONS,
    title: 1157485, // ANIMAL TRAINING MENU
    categories: CATEGORIES.filter(([which]) => view.categories.includes(which)).map(
      ([which, cliloc]) => ({ value: { category: which }, cliloc }),
    ),
    selections: view.points.map((point) => ({ value: { point: point.id }, cliloc: point.cliloc })),
    foot: [
      { value: 'cancel', label: 'CANCEL' },
      { value: 'plan', label: 'PLAN' },
      { value: 'info', label: 'INFO' },
    ],
  });
}

/** What the training confirmation shows of a property: its information, what it asks, and what it would come to. */
export interface TrainView {
  cliloc: number;
  weight: number;
  description: number;
  /** What it asks (the client's words and the points each costs), where it asks anything. */
  requirements?: readonly { cliloc: number; cost: number }[];
  /** For a skill's cap: the client's words for the power scroll it takes. */
  scroll?: number;
  /** The points left after it, its weight and its most, and its value as shown. */
  left: number;
  weightNow: number;
  weightMost: number;
  shown: string;
  /** Whether its value may be set (the arrows); whether it is added to the plan rather than trained. */
  adjustable: boolean;
  planning: boolean;
}
type Arrow = 'least' | 'less much' | 'less' | 'more' | 'more much' | 'most';
type TrainPress = 'back' | 'plan' | 'train' | Arrow;
/** The value's arrows, from the least to the most. */
const ARROWS: readonly Arrow[] = ['least', 'less much', 'less', 'more', 'more much', 'most'];

/** The training confirmation: a property's information and what it would come to, its value to be set, and Train Pet (or Add To Plan). */
function trainSheet(view: TrainView): Sheet<TrainPress> {
  return valueConfirm<TrainPress>({
    look: 'training',
    kind: KIND_TRAIN,
    property: view.cliloc,
    weight: view.weight.toFixed(1),
    description: view.description,
    needs: (view.requirements ?? []).map((need) => ({
      cliloc: need.cliloc,
      value: String(need.cost),
      hue: 0x26,
    })),
    ...(view.scroll !== undefined
      ? { needsNote: { cliloc: view.scroll, args: `#${view.cliloc}` } }
      : {}),
    results: [
      { cliloc: 1157490, value: String(view.left), hue: view.left <= 0 ? 0x26 : 0 }, // Avail. Training Points:
      { cliloc: 1113646, value: `${view.weightNow}/${view.weightMost}`, hue: 0 }, // Total Property Weight:
      { cliloc: view.cliloc, value: view.shown, hue: 0 },
    ],
    value: String(view.weightNow),
    ...(view.adjustable ? { steps: ARROWS.map((name) => ({ value: name })) } : {}),
    back: { value: 'back', label: 'Back' },
    go: view.planning
      ? { value: 'plan', label: 'Add To Plan' }
      : { value: 'train', label: 'Train Pet' },
  });
}

/** What the planning window shows: whether planning is on, the points, and each entry of the plan (its place in it kept). */
export interface PlanView {
  planning: boolean;
  points: number;
  entries: readonly {
    at: number;
    category: number;
    cliloc: number;
    shown: number;
    /** Whether its value is nothing (a move a fighting mastery brings). */
    free: boolean;
    cost: number;
  }[];
}
type PlanPress = 'toggle' | { remove: number };

/** The planning window: planning enabled or not, and the plan, each entry with its cost, and what would be left. */
function planSheet(view: PlanView): Sheet<PlanPress> {
  const sheet = new Sheet<PlanPress>({
    kind: KIND_PLAN,
    width: 654,
    height: 524,
    frame: 0,
    at: [50, 200],
  })
    .add({ x: 0, y: 0, panel: [654, 524], art: 0x24a4 })
    .button(275, 35, 'toggle', BUTTON)
    .add(
      words(275, 38, 126, center(view.planning ? 'DISABLE' : 'ENABLE')),
      { x: 0, y: 11, cliloc: 1114513, width: 654, height: 18, args: '#1157591', color: 0x7fff }, // Pet Training Planning
      { x: 60, y: 60, cliloc: 1044010, width: 216, height: 18, color: 0 },
      { x: 275, y: 60, cliloc: 1044011, width: 216, height: 18, color: 0 },
      { x: 510, y: 60, cliloc: 1113586, width: 150, height: 18, color: 0 },
      { x: 260, y: 80, cliloc: 1157490, width: 150, height: 16, color: 0x4400 },
      { x: 510, y: 80, text: String(view.points), hue: 0 },
    );
  let y = 95;
  let total = 0;
  for (const entry of view.entries) {
    sheet
      .button(25, y, { remove: entry.at }, [4017, 4019])
      .add(
        { x: 60, y, cliloc: entry.category, width: 200, height: 18, color: 0 },
        { x: 260, y, cliloc: entry.cliloc, width: 200, height: 18, color: 0 },
        { x: 460, y, text: String(entry.shown), hue: entry.free ? 0x27 : 0 },
        { x: 510, y, text: `-${entry.cost}`, hue: entry.cost === 0 ? 0x27 : 0 },
      );
    total += entry.cost;
    y += 22;
  }
  const remaining = view.points - total;
  sheet.add(
    { x: 260, y, cliloc: 1157599, width: 200, height: 18, color: 0x4400 }, // Remaining Training Points:
    { x: 510, y: y + 5, text: String(remaining), hue: remaining < view.points ? 0x27 : 0 },
  );
  return sheet;
}

/** The information window: four pages of the game's words on animal training. */
function infoSheet(): Sheet<never> {
  const sheet = new Sheet<never>({
    kind: KIND_INFO,
    width: 654,
    height: 500,
    frame: 0,
    at: [50, 200],
  }).add(
    { x: 0, y: 0, panel: [654, 500], art: 0x24a4 },
    { x: 0, y: 45, cliloc: 1114513, width: 654, height: 16, args: '#1157527', color: 0x7fff }, // Discovering Animal Training
  );
  [1157558, 1157563, 1157552, 1157553].forEach((number, i) => {
    sheet.add(
      { page: i + 1 },
      { x: 30, y: 75, cliloc: number, width: 590, height: 380, back: true, scroll: true },
      { x: 560, y: 45, turn: i === 0 ? 4 : i, art: [0x15e3, 0x15e7] },
      { x: 585, y: 45, turn: i === 3 ? 1 : i + 2, art: [0x15e1, 0x15e5] },
    );
  });
  return sheet;
}

// ---- previews ----------------------------------------------------------------------------------

const skillOf = (value: number, cap = 100): SkillLine => ({ value, cap });
/** A drake as the lore window shows it, its master's or not, with what it has been trained in. */
const sampleLore = (changes: Partial<LoreView> = {}): LoreView => ({
  name: 'a drake',
  hits: 412,
  hitsMax: 412,
  stam: 98,
  stamMax: 98,
  mana: 140,
  manaMax: 140,
  str: 412,
  dex: 98,
  int: 140,
  barding: 67.3,
  loyalty: 1049599,
  regen: [0, 0, 0],
  resists: [50, 60, 40, 30, 35],
  damageTypes: [80, 20, 0, 0, 0],
  damage: [11, 17],
  combat: [skillOf(72.4), skillOf(81), skillOf(77.9), null, null, null, null, null, null],
  lore: [skillOf(54.1), skillOf(50), skillOf(45.5), null, null, null, null, null, null],
  lore2: [null, null, null],
  food: 1049565,
  pack: 3000340,
  slots: { from: 2, to: 5, tame: 84.3 },
  abilities: [MAGICAL_WORDS.magery[0]],
  advancements: [],
  ...changes,
});
const trainedIn = (ids: readonly string[]): LoreView['advancements'] =>
  ids.map((id) => {
    const point = trainingPoint(id);
    if (!point) return null;
    return id.startsWith('skill:') ? { cliloc: point.cliloc, cap: 110 } : { cliloc: point.cliloc };
  });
const sampleTrain = (id: string, changes: Partial<TrainView> = {}): TrainView => {
  const point = trainingPoint(id)!;
  return {
    cliloc: point.cliloc,
    weight: point.weight,
    description: point.description,
    ...(point.requirements?.length
      ? {
          requirements: point.requirements.map((need) => ({
            cliloc: need.cliloc,
            cost: need.cost,
          })),
        }
      : {}),
    ...(id.startsWith('skill:') ? { scroll: 1049640 } : {}),
    left: 1201,
    weightNow: 300,
    weightMost: point.max * point.weight,
    shown: id.startsWith('skill:') ? '110.0' : '100',
    adjustable: point.max !== point.start,
    planning: false,
    ...changes,
  };
};
const allPoints = (category: Category): OptionsView['points'] =>
  TRAINING_POINTS.filter((point) => point.category === category)
    .slice(0, 12)
    .map((point) => ({ id: point.id, cliloc: point.cliloc }));
const menuLeads = (pressed: unknown) => {
  if (pressed === 'plan') return { window: 'pet training planning', preview: 'a plan of three' };
  if (pressed === 'info')
    return { window: 'discovering animal training', preview: 'the first page' };
  if (typeof pressed === 'object' && pressed !== null && 'point' in pressed)
    return { window: 'training confirmation', preview: 'strength' };
  if (typeof pressed === 'object' && pressed !== null && 'category' in pressed)
    return (pressed as { category: Category }).category === 'resists' ? 'resistances' : 'stats';
  return undefined;
};

previews(
  'animal lore',
  {
    'a wild creature': () => loreSheet(sampleLore({ name: 'a wild drake' })),
    'a pet, to begin training': {
      draw: () => loreSheet(sampleLore({ training: { mayBegin: true } })),
      leads: { begin: 'in training' },
    },
    'in training': {
      draw: () => loreSheet(sampleLore({ training: { mayBegin: false, progress: 42.5 } })),
      leads: {
        progress: { window: 'pet training progress', preview: 'three pets' },
        cancel: { window: 'animal training confirmation', preview: 'cancel training' },
      },
    },
    'ready to train': {
      draw: () => loreSheet(sampleLore({ training: { mayBegin: false, progress: 100 } })),
      leads: {
        options: { window: 'animal training confirmation', preview: 'before the first training' },
        progress: { window: 'pet training progress', preview: 'three pets' },
        cancel: { window: 'animal training confirmation', preview: 'cancel training' },
      },
    },
    'trained in many things, two pages of them': () =>
      loreSheet(
        sampleLore({
          training: { mayBegin: true },
          abilities: [
            MAGICAL_WORDS.magery[0],
            Object.values(ABILITY_WORDS)[0]![0],
            Object.values(MOVE_WORDS)[0]![0],
          ],
          advancements: trainedIn([
            'skill:Wrestling',
            'stat:str',
            'stat:dex',
            'stat:int',
            'stat:hits',
            'resist:fire',
            'resist:cold',
            'resist:poison',
            'resist:energy',
            'resist:physical',
            'skill:Tactics',
          ]),
        }),
      ),
    'a long name': () => loreSheet(sampleLore({ name: 'Thunderhoof Grim' })),
  },
  {
    description:
      "Time of Legends' Animal Lore window: every page of a creature, and its master's training of it.",
    file: import.meta.url,
  },
);

previews(
  'pet training progress',
  {
    'one pet': () => progressSheet([{ name: 'a drake', progress: 42.5 }]),
    'three pets': () =>
      progressSheet([
        { name: 'a drake', progress: 0.5 },
        { name: 'Ember', progress: 77.25 },
        { name: 'a giant spider', progress: 0 },
      ]),
  },
  {
    description: "Animal training's real-time progress: each of its master's pets in training.",
    file: import.meta.url,
  },
);

previews(
  'animal training confirmation',
  {
    'cancel training': () => trainingConfirm({ title: 1153093, body: 1158019 }),
    'before the first training': {
      draw: () => trainingConfirm({ title: 1157571, body: 1157572 }),
      leads: (pressed) =>
        pressed === true ? { window: 'animal training menu', preview: 'stats' } : undefined,
    },
    'train the pet': () => trainingConfirm({ title: 1157502, body: 1157503 }),
    'train a magical ability': () => trainingConfirm({ title: 1157502, body: 1157566 }),
    'slots taken as training begins': () =>
      trainingConfirm({
        text: 'This pet will take 3 control slots, as its strength gives, once it begins training. Begin?',
      }),
  },
  {
    description: "Animal training's confirmations: the game's words, and Endless Journey's slots.",
    file: import.meta.url,
  },
);

previews(
  'animal training menu',
  {
    stats: {
      draw: () =>
        optionsSheet({
          categories: ['stats', 'resists', 'combat skills', 'magical', 'special', 'moves', 'area'],
          points: allPoints('stats'),
        }),
      leads: menuLeads,
    },
    resistances: {
      draw: () => optionsSheet({ categories: ['stats', 'resists'], points: allPoints('resists') }),
      leads: menuLeads,
    },
  },
  {
    description: "Animal training's menu: the categories, and the properties of the one open.",
    file: import.meta.url,
  },
);

previews(
  'training confirmation',
  {
    strength: {
      draw: () => trainSheet(sampleTrain('stat:str')),
      leads: {
        back: { window: 'animal training menu', preview: 'stats' },
        train: { window: 'animal training confirmation', preview: 'train the pet' },
        more: 'strength',
        less: 'strength',
      },
    },
    'a skill, to plan': {
      draw: () => trainSheet(sampleTrain('skill:Wrestling', { planning: true })),
      leads: {
        back: { window: 'animal training menu', preview: 'stats' },
        plan: { window: 'pet training planning', preview: 'a plan of three' },
      },
    },
    'a magical ability, with what it asks': () =>
      trainSheet(sampleTrain(TRAINING_POINTS.find((p) => p.requirements?.length)!.id)),
    'every point spent': () => trainSheet(sampleTrain('stat:str', { left: 0 })),
  },
  {
    description: "Animal training's confirmation of a property, its value set by the arrows.",
    file: import.meta.url,
  },
);

previews(
  'pet training planning',
  {
    'planning off, nothing planned': () =>
      planSheet({ planning: false, points: 1501, entries: [] }),
    'a plan of three': () =>
      planSheet({
        planning: true,
        points: 1501,
        entries: [
          {
            at: 0,
            category: CATEGORY_WORDS.stats,
            cliloc: 1028335,
            shown: 500,
            free: false,
            cost: 300,
          },
          {
            at: 1,
            category: CATEGORY_WORDS.resists,
            cliloc: 1061159,
            shown: 65,
            free: false,
            cost: 195,
          },
          {
            at: 2,
            category: CATEGORY_WORDS.moves,
            cliloc: Object.values(MOVE_WORDS)[0]![0],
            shown: 0,
            free: true,
            cost: 0,
          },
        ],
      }),
    'full, twenty entries': () =>
      planSheet({
        planning: true,
        points: 2556,
        entries: Array.from({ length: PLAN_MOST }, (_, i) => ({
          at: i,
          category: CATEGORY_WORDS.resists,
          cliloc: 1061158 + (i % 5),
          shown: 50 + i,
          free: false,
          cost: 15,
        })),
      }),
  },
  {
    description: "Animal training's planning: what would be trained, one by one, and its cost.",
    file: import.meta.url,
  },
);

previews(
  'discovering animal training',
  { 'the first page': () => infoSheet() },
  {
    description: "Animal training's information window: four pages of the game's words.",
    file: import.meta.url,
  },
);

/** Where a creature of a kind whose weak ones take a slot fewer keeps how strong it was made (its `data`). */
const BORN_STRENGTH = 'born strength';

export default system(
  'pet-training',
  ({ engine, shard, use, provide, onHurt, onSpawn, onCreatureRestored, after, command, every }) => {
    const tol = (): boolean => engine.era.atLeast('tol');
    const pets = (): Pets | undefined => use<Pets>('pets');
    const quests = (): MlQuests | undefined => use<MlQuests>('ml-quests');
    const barding = () =>
      use<{
        difficulty(target: Being): number;
        perform(bard: Being, skill: 'discordance', target: Being): boolean;
        inDiscord(target: Being): boolean;
      }>('barding');

    const definitionOf = (pet: Being): TrainingDefinition | undefined => {
      const def = TRAINING[keyOf(pet.kind)];
      if (!def || (def.since && !engine.era.atLeast(def.since))) return undefined;
      // As the world's era has it: its slots of an earlier one (the windrunner's, Publish 100), what a later one changed.
      return definitionIn(def, (era) => engine.era.atLeast(era));
    };
    const untrainable = (def: TrainingDefinition | undefined): boolean =>
      !def || def.classes.includes('untrainable');
    const creatureOf = (being: Being): Creature | undefined =>
      'ready' in being
        ? (being as Creature)
        : being.isPlayer
          ? undefined
          : (shard.being(being.serial) as Creature | undefined);
    const masterOf = (pet: Being): Being | undefined =>
      pet.masterSerial !== undefined ? shard.being(pet.masterSerial) : undefined;
    const isPet = (pet: Being): boolean => pets()?.isPet(pet) === true;
    const karmaOf = (who: Being | undefined): number => Number(who?.saved['karma'] ?? 0);

    // ---- a pet's profile -------------------------------------------------------------------

    const profileOf = (pet: Being): Profile | undefined => {
      const kept = pet.data['training'];
      return kept && typeof kept === 'object' ? (kept as Profile) : undefined;
    };

    /** The moves a kind has of its own in the world's era (_creature-moves.ts). */
    function kindMoves(pet: Being): string[] {
      const own = CREATURE_MOVES[keyOf(pet.kind)];
      if (!own) return [];
      if (own.later && engine.era.atLeast(own.later.since)) return [...own.later.moves];
      return engine.era.atLeast(own.since) ? [...own.moves] : [];
    }

    /** What a creature has of its own kind, as training reckons it: its magic, its special abilities and area effects, its moves. */
    function naturalOf(pet: Creature): Profile['natural'] {
      const magical: MagicalAbility[] = [];
      const special: string[] = [];
      const area: string[] = [];
      const extra = NATURAL[keyOf(pet.kind)];
      for (const ability of kindAbilities(pet)) {
        const known = libraryAbilityNamed(ability.name);
        if (known) (known.category === 'area' ? area : special).push(known.key);
        if (ability.name === 'casts spells') {
          const necro = pet.skill('Necromancy') > 0;
          const mage = pet.skill('Magery') >= 20;
          if (necro) magical.push(mage ? 'necromage' : 'necromancy');
          else if (pet.skill('Magery') > 0) magical.push('magery');
          if (pet.skill('Mysticism') > 0) magical.push('mysticism');
          if (pet.skill('Spellweaving') > 0) magical.push('spellweaving');
        }
        if (ability.name === 'fights as a samurai') magical.push('bushido');
        if (ability.name === 'fights as a ninja') magical.push('ninjitsu');
      }
      // One whose blows carry poison has Poisoning, as the game gives it every poisoner.
      if (pet.natural?.poisonLevel !== undefined || pet.skill('Poisoning') > 0)
        magical.push('poisoning');
      if (extra?.magical && !magical.includes(extra.magical)) magical.unshift(extra.magical);
      for (const key of extra?.special ?? []) if (!special.includes(key)) special.push(key);
      const moves = kindMoves(pet);
      for (const move of extra?.moves ?? []) if (!moves.includes(move)) moves.push(move);
      return { magical: [...new Set(magical)], special, area, moves };
    }

    /** A pet's profile, made the first time it is asked for in Time of Legends: one tamed before keeps its slots. */
    function ensure(pet: Creature): Profile | undefined {
      const had = profileOf(pet);
      if (had) {
        // A later era's higher most (the windrunner's four from Endless Journey) is the pet's as it comes to it.
        const most = definitionOf(pet)?.slots[1];
        if (most !== undefined && had.max < most) had.max = most;
        return had;
      }
      if (!tol() || !isPet(pet)) return undefined;
      const def = definitionOf(pet);
      const slots = pets()?.slotsOf(pet) ?? pet.natural?.petSlots ?? 1;
      const made: Profile = {
        slots,
        min: Math.min(def?.slots[0] ?? slots, slots),
        max: Math.max(def?.slots[1] ?? slots, slots),
        tame: pet.natural?.taming ?? 0,
        begun: false,
        progress: 0,
        points: 0,
        start: 0,
        raised: false,
        level: 0,
        warned: false,
        planning: false,
        plan: [],
        powerAt: 0,
        power: false,
        natural: naturalOf(pet),
        special: [],
        area: [],
        moves: [],
        regen: { hits: 0, stam: 0, mana: 0 },
        caps: {},
        advancements: [],
        tokuno: pet.map === 4,
        ...(typeof pet.data['element'] === 'string'
          ? { element: pet.data['element'] as ResistKind }
          : {}),
      };
      pet.data['training'] = made;
      return made;
    }

    /** What a pet has now: its magical abilities (its one taught in place of its kind's), special abilities, area effects and moves. */
    const magicalOf = (p: Profile): MagicalAbility[] =>
      p.magical ? [p.magical] : p.natural.magical;
    const specialsOf = (p: Profile): string[] => [...new Set([...p.natural.special, ...p.special])];
    const areasOf = (p: Profile): string[] => [...new Set([...p.natural.area, ...p.area])];
    const movesOfProfile = (p: Profile): string[] => [...new Set([...p.natural.moves, ...p.moves])];
    const hasFightingMastery = (p: Profile): boolean =>
      magicalOf(p).some((one) => FIGHTING_MASTERIES.includes(one));
    /** Special abilities that are only some kinds' own do not count toward the three. */
    const countedSpecials = (p: Profile): string[] =>
      specialsOf(p).filter((key) => libraryAbility(key)?.trainable !== false);
    const abilityCount = (p: Profile): number =>
      (magicalOf(p).length > 0 ? 1 : 0) +
      countedSpecials(p).length +
      areasOf(p).length +
      movesOfProfile(p).length;

    const canChooseMagical = (p: Profile, one: MagicalAbility): boolean =>
      !(hasFightingMastery(p) && FIGHTING_MASTERIES.includes(one) && countedSpecials(p).length > 0);
    const canChooseSpecial = (p: Profile, list: readonly string[]): boolean => {
      if (
        hasFightingMastery(p) &&
        list.some((key) => RULE_BREAKERS.has(key)) &&
        areasOf(p).length === 0 &&
        countedSpecials(p).length === 0
      )
        return true;
      return !hasFightingMastery(p) && countedSpecials(p).length === 0 && abilityCount(p) < 3;
    };
    const canChooseArea = (p: Profile): boolean => {
      if (hasFightingMastery(p) && areasOf(p).length === 0 && countedSpecials(p).length === 0)
        return true;
      return !hasFightingMastery(p) && areasOf(p).length === 0 && abilityCount(p) < 3;
    };
    const canChooseMove = (p: Profile): boolean =>
      !hasFightingMastery(p) && movesOfProfile(p).length < 2 && abilityCount(p) < 3;

    // ---- what a pet is made of ----------------------------------------------------------------

    /** A creature casting with one school alone, though it knows others: what castsSpells reads of its skills, the others hidden. */
    function schoolCasting(school: MagicalAbility): Ability {
      const inner = castsSpells();
      const keep: Record<string, readonly string[]> = {
        magery: ['Magery'],
        'magery mastery': ['Magery'],
        mysticism: ['Mysticism'],
        spellweaving: ['Spellweaving'],
        necromancy: ['Necromancy'],
        necromage: ['Necromancy', 'Magery'],
      };
      const shown = keep[school] ?? [];
      const hidden = ['Magery', 'Mysticism', 'Spellweaving', 'Necromancy'].filter(
        (skill) => !shown.includes(skill),
      );
      return {
        name: 'casts spells',
        think(self, target) {
          const masked = Object.create(self) as Creature;
          masked.skill = (name: string): number => (hidden.includes(name) ? 0 : self.skill(name));
          inner.think?.(masked, target);
        },
      };
    }

    /** A fighting mastery's abilities used at its foe, one at random every ten to sixty seconds (Bodyguard only for a pet). */
    function masteryFighting(skill: string): Ability {
      return {
        name: `fights with ${skill} mastery`,
        think(self) {
          if (self.casting || self.paralyzed) return;
          const now = engine.now();
          if (now < Number(self.data['next pet mastery'] ?? 0)) return;
          self.data['next pet mastery'] = now + roll(10, 60);
          const abilities = (masteryOf(skill)?.abilities ?? []).filter(
            (spell) => spell !== BODY_GUARD || self.masterSerial !== undefined,
          );
          const spell = abilities[Math.floor(Math.random() * abilities.length)];
          if (spell === undefined) return;
          use<{ creatureUse(creature: Being, spell: number): boolean }>(
            'mastery-abilities',
          )?.creatureUse(self, spell);
        },
      };
    }

    /** Chivalry as a pet has it: "consecrate weapon, dispel evil, and enemy of one" (Publish 97). */
    function paladinFighting(): Ability {
      return {
        name: 'fights as a paladin',
        think(self, target) {
          if (self.casting || self.paralyzed || !self.ready('paladin', 4)) return;
          const now = engine.now();
          if (now >= Number(self.data['next consecrate'] ?? 0) && self.mana >= 10) {
            self.data['next consecrate'] = now + roll(10, 20);
            if (self.cast('Consecrate Weapon', { at: self, free: true })) return;
          }
          if (now >= Number(self.data['next enemy of one'] ?? 0) && self.mana >= 20) {
            self.data['next enemy of one'] = now + roll(60, 120);
            if (self.cast('Enemy of One', { at: self, free: true })) return;
          }
          const evil = foesAbout(self, 8).some((one) => one.summoned || one.is(target));
          if (evil && now >= Number(self.data['next dispel evil'] ?? 0) && self.mana >= 10) {
            self.data['next dispel evil'] = now + roll(15, 30);
            self.cast('Dispel Evil', { at: self, free: true });
          }
        },
      };
    }

    /** Discordance played at its foe: a third of the times it may, five to twelve and a half seconds apart, for 25 mana; its music is its Discordance. */
    function discordFighting(): Ability {
      return {
        name: 'plays discord',
        think(self, target) {
          const now = engine.now();
          if (now < Number(self.data['next discord'] ?? 0) || self.mana < 25) return;
          if (barding()?.inDiscord(target) || Math.random() >= 0.33) return;
          self.data['next discord'] = now + 5 + Math.random() * 7.5;
          self.setMana(self.mana - 25);
          const bard = Object.create(self) as Creature;
          bard.skill = (name: string): number =>
            name === 'Musicianship'
              ? Math.max(self.skill('Musicianship'), self.skill('Discordance'))
              : self.skill(name);
          barding()?.perform(bard, 'discordance', target);
        },
      };
    }

    /**
     * A pet's poisoned blows: by its Poisoning, one time in three hundred for each point, its kind's poison (`ofKind`,
     * from 1 lesser to 5 lethal, where its kind's blows carry one) or what its skill reaches.
     */
    function poisonedBlows(ofKind?: number): Ability {
      return {
        name: 'poisons its blows',
        ...(ofKind !== undefined ? { poisonLevel: ofKind } : {}),
        hit(self, target) {
          const skill = self.skill('Poisoning');
          if (skill < Math.random() * 300) return;
          target.effect(0x3779, { speed: 1, duration: 10 });
          target.poison(hitPoisonOf(self), self);
          self.checkSkill('Poisoning', 0.5);
        },
      };
    }

    /** What a magical ability has a pet do in a fight. */
    function magicalBehaviour(one: MagicalAbility, kindPoison?: number): Ability | undefined {
      const skill = MASTERY_SKILL[one];
      if (skill) return masteryFighting(skill);
      switch (one) {
        case 'poisoning':
          return poisonedBlows(kindPoison);
        case 'bushido':
          return samuraiFighting();
        case 'ninjitsu':
          return ninjaFighting();
        case 'discordance':
          return discordFighting();
        case 'chivalry':
          return paladinFighting();
        default:
          return schoolCasting(one);
      }
    }

    /**
     * A pet's abilities, as it has them from Time of Legends: its kind's (the
     * library's at a pet's mana; its casting and poison by its magical
     * ability), what it was taught, and its magic's way of fighting.
     */
    function abilitiesFor(pet: Creature, p: Profile): Ability[] {
      const own: Ability[] = [];
      const kind = kindAbilities(pet);
      const magic = magicalOf(p);
      for (const ability of kind) {
        const known = libraryAbilityNamed(ability.name);
        if (known) {
          own.push(known.make({ mana: known.mana }));
          continue;
        }
        // Its casting and poison are its magic's now.
        if (ability.name === 'casts spells' || ability.name === 'poison bite') continue;
        if (ability.name === 'fights as a samurai' || ability.name === 'fights as a ninja')
          continue;
        own.push(ability);
      }
      const named = new Set(own.map((one) => one.name));
      for (const key of [...p.natural.special, ...p.special, ...p.natural.area, ...p.area]) {
        const entry = libraryAbility(key);
        if (!entry) continue;
        const made = entry.make({ mana: entry.mana });
        if (named.has(made.name)) continue;
        named.add(made.name);
        own.push(made);
      }
      // The strongest poison its kind's blows carry, which its Poisoning never falls below.
      const carried = kind.flatMap((ability) =>
        ability.poisonLevel !== undefined ? [ability.poisonLevel] : [],
      );
      const kindPoison = carried.length > 0 ? Math.max(...carried) : undefined;
      for (const one of magic) {
        const behaviour = magicalBehaviour(one, kindPoison);
        if (behaviour && !named.has(behaviour.name)) {
          named.add(behaviour.name);
          own.push(behaviour);
        }
      }
      return own;
    }
    /** A creature's kind's own abilities, before any were given it. */
    const kindAbilitiesKept = new Map<number, readonly Ability[]>();
    function kindAbilities(pet: Creature): readonly Ability[] {
      const kept = kindAbilitiesKept.get(pet.serial);
      if (kept) return kept;
      // Its own, if it has them, are put back once its kind's are read.
      const now = pet.abilities;
      pet.setAbilities(undefined);
      const mine = pet.abilities;
      if (now !== mine) pet.setAbilities(now);
      kindAbilitiesKept.set(pet.serial, mine);
      return mine;
    }

    /** Lays a pet's profile on it: its slots, stats, regeneration, damage, resistances, caps, abilities and moves. */
    function apply(pet: Creature): void {
      const p = profileOf(pet);
      if (!p || !tol()) return;
      if (p.element) makeElement(pet, p.element);
      pet.setAbilities(abilitiesFor(pet, p));
      // Its moves: its kind's, what it was taught, and its magic's.
      const moves = movesOfProfile(p);
      if (p.magical === 'bushido' && !moves.includes('WhirlwindAttack'))
        moves.push('WhirlwindAttack');
      if (p.magical === 'ninjitsu' && !moves.includes('FrenziedWhirlwind'))
        moves.push('FrenziedWhirlwind');
      if (moves.length > 0 || p.magical) pet.data['weaponMoves'] = moves;
      else delete pet.data['weaponMoves'];
      if (p.stamMax !== undefined) pet.setVitalMod('stam', p.stamMax - pet.dex);
      if (p.manaMax !== undefined) pet.setVitalMod('mana', p.manaMax - pet.int);
      if (p.stamMax !== undefined || p.manaMax !== undefined) pet.recomputeStats();
      if (p.regen.hits || p.regen.stam || p.regen.mana)
        pet.data['laid pet training'] = {
          regenHits: p.regen.hits,
          regenStam: p.regen.stam,
          regenMana: p.regen.mana,
        };
      else delete pet.data['laid pet training'];
      if (p.damage !== undefined) pet.setDamage(DAMAGE_TABLE[p.damage - 1] ?? DAMAGE_TABLE[0]!);
      if (p.resists) {
        pet.setResistMod('pet training', undefined);
        const now = pet.resists;
        const change: Partial<Record<ResistKind, number>> = {};
        for (const kind of RESISTS)
          if (p.resists[kind] !== undefined) change[kind] = p.resists[kind]! - now[kind];
        pet.setResistMod('pet training', change);
      }
      for (const [skill, cap] of Object.entries(p.caps)) pet.setSkillCap(skill, cap);
    }

    /** What a pet's profile is kept in, with the pet (pets.ts saves it with its numbers): kept as it is changed. */
    const keep = (pet: Creature): void => {
      const p = profileOf(pet);
      if (p) pet.data['training'] = p;
    };

    // ---- taming ---------------------------------------------------------------------------------

    function tamed(pet: Creature, master: Being): void {
      if (!tol()) return;
      const def = definitionOf(pet);
      const had = profileOf(pet);
      // A pet trained before keeps what it is; any other is reckoned afresh.
      if (!had || had.advancements.length === 0) {
        delete pet.data['training'];
        kindAbilitiesKept.delete(pet.serial);
        pet.setAbilities(undefined);
        const p = ensure(pet);
        if (!p) return;
        if (def) {
          const [min, max] = trueSlots(pet, def);
          Object.assign(p, { slots: min, min, max });
        }
        p.tame = pet.natural?.taming ?? 0;
        p.tokuno = pet.map === 4;
      }
      apply(pet);
      keep(pet);
      // The first of the Discovering Animal Training quests.
      questStep(master, 'taming a pet');
    }

    /**
     * How strong a creature was made, from nought to one: where each of its numbers that is drawn within a range (its
     * hit points, and each resistance where the server says its kind's range) fell between its kind's least and most,
     * on average. Nothing if none is drawn.
     */
    function strengthOf(creature: Creature): number | undefined {
      const natural = creature.natural;
      if (!natural) return undefined;
      const shares: number[] = [];
      const share = ([least, most]: readonly [number, number], value: number): void => {
        if (most > least) shares.push(Math.min(1, Math.max(0, (value - least) / (most - least))));
      };
      // From Time of Legends, when this is asked, a kind's hit points are as its script says.
      share(natural.hits, creature.hitsMax);
      // The kind's resistances, where the server says what ranges they are drawn from.
      const ranges = (
        natural as { resists?: Partial<Record<ResistKind, readonly [number, number]>> }
      ).resists;
      const own = creature.resists;
      for (const kind of RESISTS) {
        const range = ranges?.[kind];
        if (range) share(range, own[kind]);
      }
      return shares.length > 0
        ? shares.reduce((sum, one) => sum + one, 0) / shares.length
        : undefined;
    }

    /** The least and most slots a pet of its kind takes by its strength: a weak one of some kinds one fewer. */
    function trueSlots(pet: Creature, def: TrainingDefinition): [number, number] {
      let [min, max] = def.slots;
      const kind = keyOf(pet.kind);
      if (SLOT_LOWERABLE.has(kind)) {
        // As it was made, where that was kept as it was born: taming may since have cost it its stats.
        const born = pet.data[BORN_STRENGTH];
        const strength = typeof born === 'number' ? born : strengthOf(pet);
        if (strength !== undefined && strength <= (AVERAGE_THRESHOLDS[kind] ?? AVERAGE_THRESHOLD))
          min = Math.max(1, min - 1);
      }
      return [min, Math.max(min, max)];
    }

    /**
     * From Endless Journey (Publish 100: "Pre-Publish 97 & Store pets that start Animal Training may have their pet
     * slots updated based on their pet strength and will be given a warning before proceeding. Pets will no longer be
     * able to start training if it will result in the pet being over the max cap"): the slots a pet tamed before
     * training, which kept fewer than its strength gives, takes as it begins; nothing if it takes no more. Why it may
     * not begin, if its master would have more pets than hands.
     */
    function slotsAtBeginning(pet: Creature): { slots: number; problem?: string } | undefined {
      const p = profileOf(pet);
      const def = definitionOf(pet);
      if (!engine.era.atLeast('ej') || !p || !def || p.advancements.length > 0) return undefined;
      const [min] = trueSlots(pet, def);
      if (p.slots >= min) return undefined;
      const master = masterOf(pet);
      const keeper = pets();
      const over =
        master !== undefined &&
        keeper !== undefined &&
        keeper.handsFull(master) - p.slots + min > keeper.hands;
      if (min > p.max || over)
        return {
          slots: min,
          problem:
            'Your pet would take more control slots than you have free, and cannot begin training.',
        };
      return { slots: min };
    }

    // ---- training --------------------------------------------------------------------------------

    function begin(pet: Creature): boolean {
      const p = ensure(pet);
      const def = definitionOf(pet);
      if (!p || untrainable(def) || p.begun || p.slots >= p.max) return false;
      const fresh = slotsAtBeginning(pet);
      if (fresh?.problem) return false;
      if (fresh) {
        p.slots = fresh.slots;
        p.min = Math.min(p.min, fresh.slots);
        if (p.slots >= p.max) return (keep(pet), false);
      }
      Object.assign(p, {
        begun: true,
        progress: 0,
        points: startingPoints(p.slots, p.min, p.max),
        raised: false,
        warned: false,
      });
      p.start = p.points;
      keep(pet);
      engine.announce('pet-training.begun', {
        pet: engine.describe(pet),
        points: p.points,
        slots: p.slots,
      });
      return true;
    }

    function end(pet: Creature): boolean {
      const p = profileOf(pet);
      learnt.delete(pet.serial);
      if (!p?.begun) return false;
      Object.assign(p, { begun: false, points: 0, warned: false, raised: false });
      keep(pet);
      engine.announce('pet-training.ended', { pet: engine.describe(pet), slots: p.slots });
      return true;
    }

    /** What a pet has learnt from each foe, by the pet and the foe: how many times. */
    const learnt = new Map<number, Map<number, number>>();

    function progress(pet: Creature, foe: Being): void {
      const p = profileOf(pet);
      const master = masterOf(pet);
      if (!p || !p.begun || p.slots >= p.max || p.progress >= 100 || !master || !tol()) return;
      if (Math.floor(Math.random() * 100) >= 8 - (1 + (p.slots - p.min))) return;
      const notice = (cliloc: number, hue: number): void => master.tellCliloc(cliloc, pet, { hue });
      // A tame foe, or what was summoned, teaches nothing.
      if (foe.isPlayer || foe.masterSerial !== undefined || foe.summoned)
        return notice(1157564, 0x21); // *The pet does not appear to train from that*
      const bard = barding();
      const ours = bard?.difficulty(pet) ?? 0;
      const theirs = bard?.difficulty(foe) ?? 0;
      const advance = advanceFor(theirs);
      const fromFoe = learnt.get(pet.serial) ?? new Map<number, number>();
      learnt.set(pet.serial, fromFoe);
      // A foe dead or gone teaches no more: what was learnt from it is let go.
      for (const serial of fromFoe.keys()) {
        const one = shard.being(serial);
        if (!one || one.dead) fromFoe.delete(serial);
      }
      const times = fromFoe.get(foe.serial) ?? 0;
      if (ours - theirs > 50 || advance <= 0 || times >= gainsPerFoe(p.slots, advance, p.power))
        return notice(1157564, 0x21); // *The pet does not appear to train from that*
      fromFoe.set(foe.serial, times + 1);
      // Power Hour: once a day, from the first gain; an hour long.
      const now = Date.now();
      if (p.powerAt + POWER_HOUR_EVERY * 1000 < now) {
        fromFoe.clear();
        fromFoe.set(foe.serial, 1);
        p.powerAt = now;
        p.power = true;
        master.tellCliloc(1157569); // [Pet Training Power Hour]: Your pet is under the effects of enhanced training progress for the next hour!
        engine.announce('pet-training.power-hour', { pet: engine.describe(pet), on: true });
      } else if (p.power && p.powerAt + POWER_HOUR_SECONDS * 1000 < now) {
        p.power = false;
        master.tellCliloc(1157570); // [Pet Training Power Hour]: Your pet is no longer under the effects of enhanced training progress.
        engine.announce('pet-training.power-hour', { pet: engine.describe(pet), on: false });
      }
      p.progress = Math.min(100, Math.round((p.progress + advance) * 100) / 100);
      notice(advance < 1.3 ? 1157565 : advance < 2.5 ? 1157573 : 1157574, 0x59); // slightly / fairly / greatly
      if (master.isPlayer && master.distanceTo(pet) <= NEAR && master.map === pet.map)
        showProgress(master, pet);
      if (p.progress >= 100) {
        notice(1157543, 0x59); // *The creature surges with battle experience and is ready to train!*
        engine.announce('pet-training.ready', { pet: engine.describe(pet), points: p.points });
        questStep(master, 'leading into battle');
      }
      keep(pet);
    }

    // As a pet fights a creature, and as one hurts it (three times in ten).
    onHurt((who, by) => {
      if (!tol() || !by || who.is(by) || who.isPlayer || by.isPlayer) return;
      if (profileOf(by)?.begun) {
        const pet = creatureOf(by);
        if (pet) progress(pet, who);
      }
      if (profileOf(who)?.begun && Math.random() < 0.3) {
        const pet = creatureOf(who);
        if (pet) progress(pet, by);
      }
    });

    // ---- the properties ------------------------------------------------------------------------

    /** A pet's skill, in tenths of the points training adds to its cap: 0 to 200. */
    const capStep = (pet: Being, skill: string): number => {
      const cap = pet.skillCap(skill);
      return cap < 105 ? 0 : cap < 110 ? 50 : cap < 115 ? 100 : cap < 120 ? 150 : 200;
    };
    /** Whether a skill's cap may be raised on a pet: one it has, or one every pet uses. */
    const commonSkill = (pet: Being, skill: string): boolean =>
      (skill === 'Parrying' && pet.skill('Wrestling') >= 100) ||
      (skill === 'Meditation' &&
        ['magery', 'necromage', 'spellweaving', 'mysticism', 'magery mastery'].some((one) =>
          magicalOf(
            profileOf(pet) ?? ({ natural: { magical: [] } } as unknown as Profile),
          ).includes(one as MagicalAbility),
        )) ||
      ['Focus', 'Tactics', 'Anatomy', 'Resisting Spells', 'Wrestling'].includes(skill);

    /** A property's value now: where its training begins. */
    function startOf(pet: Creature, point: TrainingPoint): number {
      const p = profileOf(pet);
      const [kind, what] = point.id.split(':') as [string, string];
      if (point.start === point.max) return -1;
      if (kind === 'stat') {
        switch (what as PetStat) {
          case 'str':
            return pet.rawStats.str;
          case 'dex':
            return pet.rawStats.dex;
          case 'int':
            return pet.rawStats.int;
          case 'hits':
            return pet.hitsMax;
          case 'stam':
            return pet.stamMax;
          case 'mana':
            return pet.manaMax;
          case 'regen hits':
            return p?.regen.hits ?? 0;
          case 'regen stam':
            return p?.regen.stam ?? 0;
          case 'regen mana':
            return p?.regen.mana ?? 0;
          case 'base damage':
            return p?.damage ?? damageStepOf(pet.weapon.damage[0]);
        }
      }
      if (kind === 'resist') return pet.resists[what as ResistKind];
      if (kind === 'skill') return capStep(pet, what);
      return -1;
    }
    const maxOf = (pet: Creature, point: TrainingPoint): number => {
      if (point.id !== 'stat:base damage') return point.max;
      const p = profileOf(pet);
      return damageCapFor((p?.slots ?? 1) + (p?.raised ? 0 : 1));
    };
    /** A property's cost: its value at its weight and what else it asks (a skill the pet already has asks nothing), less what it has already. */
    function costOf(pet: Creature, point: TrainingPoint, value: number, start: number): number {
      let cost = Math.trunc(value * point.weight);
      for (const need of point.requirements ?? []) {
        if (need.skill && pet.baseSkill(need.skill) > 0) continue;
        cost += need.cost;
      }
      if (start > 0) cost -= Math.trunc(start * point.weight);
      return cost;
    }
    const statWeight = (pet: Creature): number => {
      const w = (id: string, v: number): number => {
        const point = trainingPoint(id)!;
        return Math.min(v * point.weight, point.max * point.weight);
      };
      return Math.trunc(
        w('stat:str', pet.rawStats.str) +
          w('stat:dex', pet.rawStats.dex) +
          w('stat:int', pet.rawStats.int),
      );
    };
    const vitalWeight = (pet: Creature): number => {
      const w = (id: string, v: number): number => {
        const point = trainingPoint(id)!;
        return Math.min(v * point.weight, point.max * point.weight);
      };
      return Math.trunc(
        w('stat:hits', pet.hitsMax) + w('stat:stam', pet.stamMax) + w('stat:mana', pet.manaMax),
      );
    };
    const resistWeight = (pet: Creature): number =>
      Math.trunc(RESISTS.reduce((sum, kind) => sum + pet.resists[kind] * 3, 0));

    /** What a property would come to: its value held within its least, its most, the pet's points and the totals' caps. */
    function quote(
      pet: Creature,
      id: string,
      asked?: number,
    ): { value: number; start: number; cost: number; max: number } | undefined {
      const point = trainingPoint(id);
      const p = profileOf(pet);
      if (!point || !p) return undefined;
      const max = maxOf(pet, point);
      const start = startOf(pet, point);
      let value = Math.max(asked ?? point.start, start, point.start);
      value = Math.min(value, max);
      const adjustable = max !== point.start;
      if (adjustable && costOf(pet, point, value, start) > p.points)
        value = Math.max(start, start + Math.trunc(p.points / point.weight));
      if (start > 0) {
        let weight = value * point.weight;
        const added = (value - start) * point.weight;
        const before = weight;
        const [kind, what] = id.split(':') as [string, string];
        const total =
          kind === 'stat' && ['str', 'dex', 'int'].includes(what)
            ? [statWeight(pet), STAT_WEIGHT_CAP]
            : kind === 'stat' && ['hits', 'stam', 'mana'].includes(what)
              ? [vitalWeight(pet), VITAL_WEIGHT_CAP]
              : kind === 'resist'
                ? [resistWeight(pet), RESIST_WEIGHT_CAP]
                : undefined;
        if (total) {
          const [current, cap] = total as [number, number];
          if (current >= cap) weight = 0;
          else if (current + added > cap) weight -= current + added - cap;
        }
        weight = Math.min(weight, max * point.weight);
        if (weight !== before) value = Math.max(start, Math.trunc(weight / point.weight));
      }
      return { value, start, cost: costOf(pet, point, value, start), max };
    }

    /** Whether a pet's kind (and its master) allow a property at all. */
    function allowed(pet: Creature, id: string): boolean {
      const p = profileOf(pet);
      const def = definitionOf(pet);
      if (!p || untrainable(def) || !def) return false;
      const [kind, what] = id.split(':') as [string, string];
      const poisoner = magicalOf(p).includes('poisoning');
      switch (kind) {
        case 'stat':
        case 'resist':
          return true;
        case 'skill':
          return (pet.baseSkill(what) > 0 || commonSkill(pet, what)) && pet.skillCap(what) < 120;
        case 'magic': {
          const one = what as MagicalAbility;
          const master = masterOf(pet);
          if (one === 'chivalry' && karmaOf(master) < 0) return false;
          if ((one === 'necromancy' || one === 'necromage') && karmaOf(master) > 0) return false;
          if ((one === 'bushido' || one === 'ninjitsu') && !p.tokuno) return false;
          return (
            def.magical.includes(one) && !magicalOf(p).includes(one) && canChooseMagical(p, one)
          );
        }
        case 'special':
          if (specialsOf(p).includes(what)) return false;
          if (hasFightingMastery(p) && !RULE_BREAKERS.has(what)) return false;
          return (
            (def.special.includes(what) || (poisoner && what === 'VenomousBite')) &&
            canChooseSpecial(p, [what])
          );
        case 'area':
          if (areasOf(p).includes(what)) return false;
          return (
            (def.area.includes(what) || (poisoner && what === 'PoisonBreath')) && canChooseArea(p)
          );
        case 'move':
          return def.moves.includes(what) && !movesOfProfile(p).includes(what) && canChooseMove(p);
      }
      return false;
    }

    function available(pet: Creature): Record<string, string[]> {
      const out: Record<string, string[]> = {};
      for (const point of TRAINING_POINTS) {
        if (!allowed(pet, point.id)) continue;
        (out[point.category] ??= []).push(point.id);
      }
      return out;
    }

    /** Lays a property on a pet: false if it could not be. */
    function lay(pet: Creature, id: string, value: number): boolean {
      const p = profileOf(pet)!;
      const [kind, what] = id.split(':') as [string, string];
      if (kind === 'stat') {
        // "Pets will no longer gain in derived stats (HP, Mana, Stamina) with increases in Strength,
        // Intelligence, and Dexterity" (Publish 97).
        switch (what as PetStat) {
          case 'str':
            pet.setRawStat('str', value);
            break;
          case 'dex':
            p.stamMax ??= pet.stamMax;
            pet.setRawStat('dex', value);
            break;
          case 'int':
            p.manaMax ??= pet.manaMax;
            pet.setRawStat('int', value);
            break;
          case 'hits':
            pet.setHitsMax(value);
            break;
          case 'stam':
            p.stamMax = value;
            break;
          case 'mana':
            p.manaMax = value;
            break;
          case 'regen hits':
            p.regen.hits = value;
            break;
          case 'regen stam':
            p.regen.stam = value;
            break;
          case 'regen mana':
            p.regen.mana = value;
            break;
          case 'base damage':
            if (value < 1 || value > DAMAGE_TABLE.length) return false;
            p.damage = value;
            break;
        }
      } else if (kind === 'resist') {
        p.resists = { ...p.resists, [what]: value };
      } else if (kind === 'skill') {
        p.caps[what] = 100 + value / 10;
        pet.setSkillCap(what, p.caps[what]!);
      } else if (kind === 'magic') {
        const one = what as MagicalAbility;
        // A fighting mastery's moves are its own: whatever moves it had go.
        if (FIGHTING_MASTERIES.includes(one)) {
          p.natural.moves = [];
          p.moves = [];
        }
        p.magical = one;
        for (const need of trainingPoint(id)?.requirements ?? []) {
          if (need.skill) {
            const least = need.skill === 'Hiding' ? 100 : need.cost === 100 ? 20 : 40;
            if (pet.baseSkill(need.skill) < least) pet.setSkill(need.skill, least);
          } else if (need.move && !p.moves.includes(need.move)) p.moves.push(need.move);
        }
      } else if (kind === 'special') {
        p.special.push(what);
      } else if (kind === 'area') {
        p.area.push(what);
      } else if (kind === 'move') {
        p.moves.push(what);
        for (const need of trainingPoint(id)?.requirements ?? [])
          if (need.skill && pet.baseSkill(need.skill) < 40) pet.setSkill(need.skill, 40);
      } else return false;
      if (!p.advancements.includes(id)) p.advancements.push(id);
      else if (kind === 'stat' || kind === 'resist' || kind === 'skill') {
        p.advancements = [...p.advancements.filter((one) => one !== id), id];
      }
      apply(pet);
      return true;
    }

    /** The taming it would take to control a pet after its next training. */
    const projected = (p: Profile): number =>
      Math.min(
        MAX_TAME_REQUIREMENT,
        p.tame +
          requirementIncrease(!p.raised, p.min + 1 === p.slots + (p.raised ? 0 : 1), p.level + 1),
      );

    /** A power scroll in someone's pack of a skill and cap. */
    const powerScroll = (who: Being, skill: string, cap: number): Thing | undefined =>
      who.pack
        ?.contents()
        .find(
          (thing) =>
            thing.kind === 'power scroll' &&
            thing.container?.serial === who.pack?.serial &&
            String(thing.data['skill'] ?? '') === skill &&
            Number(thing.data['value'] ?? 0) === cap,
        );

    /** Why a property may not be trained now, if it may not; with nothing, it may. */
    function whyNot(
      pet: Creature,
      master: Being,
      id: string,
      value: number,
    ): number | string | undefined {
      const p = profileOf(pet);
      const point = trainingPoint(id);
      if (!p || !point) return 'That cannot be trained.';
      if (!isPet(pet) || pet.masterSerial !== master.serial) return 1114368; // This is not your pet!
      if (pet.map !== master.map || pet.distanceTo(master) > NEAR) return 1153204; // The pet is too far away from you!
      if (pet.target || master.fighting || pet.fighting) return 1156876; // Since you have been in combat recently you may not use this feature.
      const hands = pets();
      if (!p.raised && hands && hands.handsFull(master) >= hands.hands) return 1157498; // You do not have the available pet slots to train this pet.
      if (!p.begun || p.progress < 100) return 'Your pet is not ready to train.';
      if (!allowed(pet, id)) return 'Your pet may not be trained in that.';
      const q = quote(pet, id, value);
      if (!q) return 'That cannot be trained.';
      if (q.cost > p.points) return 1157500; // Your pet lacks the required points to complete this training.
      if (
        point.category.endsWith('skills') &&
        !powerScroll(master, id.slice(6), 100 + q.value / 10)
      )
        return 1157499; // You are unable to train your pet. The required powerscroll was not found in your main backpack.
      if (q.start >= q.value && point.start !== point.max) return 1157501; // Your pet looks to have already completed that training.
      if (master.skill('Animal Taming') < projected(p) && !master.isStaff) return 1157550; // You lack the taming skill required to train this creature.
      return undefined;
    }

    /** Trains a property, as its master confirmed it: false if it could not be. */
    function trainNow(pet: Creature, master: Being, id: string, value: number): boolean {
      const p = profileOf(pet)!;
      const q = quote(pet, id, value)!;
      if (!lay(pet, id, q.value)) return false;
      master.tellCliloc(1157497); // You successfully train the pet!
      if (id.startsWith('skill:')) {
        powerScroll(master, id.slice(6), 100 + q.value / 10)?.consume(1);
        engine.sparkle(pet, 0x375a, 0x243);
      } else {
        pet.sound(0x1eb);
        pet.effect(0x375a, { speed: 1, duration: 11 });
      }
      // The first training raises its slots, and the taming it takes.
      let increase: number;
      if (!p.raised) {
        p.slots = Math.min(5, p.slots + 1);
        p.raised = true;
        p.level = 0;
        increase = requirementIncrease(true, p.min + 1 === p.slots, 0);
        master.tellCliloc(1157537); // Your pet's control slot have been updated.
      } else {
        p.level++;
        increase = requirementIncrease(false, false, p.level);
      }
      p.tame = Math.min(MAX_TAME_REQUIREMENT, p.tame + increase);
      p.points -= q.cost;
      if (p.points <= 0)
        Object.assign(p, { begun: false, points: 0, warned: false, raised: false });
      keep(pet);
      engine.announce('pet-training.trained', {
        pet: engine.describe(pet),
        master: engine.describe(master),
        point: id,
        value: q.value,
        cost: q.cost,
        slots: p.slots,
        points: p.points,
      });
      questStep(master, 'teaching something new');
      return true;
    }

    function train(pet: Creature, master: Being, id: string, value: number): string | undefined {
      const why = whyNot(pet, master, id, value);
      if (why !== undefined) return typeof why === 'number' ? `#${why}` : why;
      return trainNow(pet, master, id, value) ? undefined : 'That cannot be trained.';
    }

    // ---- the quests ----------------------------------------------------------------------------

    /** The Discovering Animal Training quests (quests/discovering-animal-training.ts): a step of one, if it is held. */
    function questStep(who: Being, key: string): void {
      const engineQuests = quests();
      if (!engineQuests || !who.isPlayer || !engineQuests.holds(who, key)) return;
      engineQuests.progress(who, key, 0, 1);
    }

    // ---- the windows ---------------------------------------------------------------------------

    const skillLineOf = (pet: Being, skill: string): SkillLine =>
      pet.baseSkill(skill) < 10 ? null : { value: pet.skill(skill), cap: pet.skillCap(skill) };

    /** What the new Animal Lore window shows of a creature, as someone sees it. */
    function loreView(by: Being, creature: Creature): LoreView {
      const p = isPet(creature) ? ensure(creature) : undefined;
      const def = definitionOf(creature);
      const mine = creature.masterSerial === by.serial && p !== undefined;
      const r = creature.resists;
      const kinds = creature.natural?.damageTypes ?? { physical: 100 };
      const tamable = creature.natural?.taming !== undefined || p !== undefined;
      const slots = p?.slots ?? pets()?.slotsOf(creature) ?? 1;
      const max = p?.max ?? Math.max(def?.slots[1] ?? slots, slots);
      return {
        name: creature.name,
        ...(mine && p
          ? {
              training:
                p.begun && !untrainable(def)
                  ? { mayBegin: false, progress: p.progress }
                  : { mayBegin: p.slots < p.max && !untrainable(def) },
            }
          : {}),
        hits: creature.hits,
        hitsMax: creature.hitsMax,
        stam: creature.stam,
        stamMax: creature.stamMax,
        mana: creature.mana,
        manaMax: creature.manaMax,
        str: creature.str,
        dex: creature.dex,
        int: creature.int,
        barding: bardingOf(creature),
        loyalty: loyaltyWords(creature),
        regen: [
          laid(creature, 'regenHits'),
          laid(creature, 'regenStam'),
          laid(creature, 'regenMana'),
        ],
        resists: RESISTS.map((kind) => r[kind]),
        damageTypes: RESISTS.map((kind) => kinds[kind] ?? 0),
        damage: [creature.weapon.damage[0], creature.weapon.damage[1]],
        combat: COMBAT_ROWS.map(([, skill]) => skillLineOf(creature, skill)),
        lore: LORE_ROWS.map(([, skill]) => skillLineOf(creature, skill)),
        lore2: LORE_ROWS_2.map(([, skill]) => skillLineOf(creature, skill)),
        food: PREFERRED_FOOD[keyOf(creature.kind)] ?? 1049564,
        pack: packWords(creature),
        ...(tamable
          ? {
              slots: {
                from: slots,
                to: untrainable(def) ? slots : max,
                tame: p?.tame ?? creature.natural?.taming ?? 0,
              },
            }
          : {}),
        abilities: abilityWords(creature, p).map(([number]) => number),
        advancements: [...(p?.advancements ?? [])].reverse().map((id) => {
          const point = trainingPoint(id);
          if (!point) return null;
          return id.startsWith('skill:')
            ? { cliloc: point.cliloc, cap: creature.skillCap(id.slice(6)) }
            : { cliloc: point.cliloc };
        }),
      };
    }

    /** The new Animal Lore window, from Time of Legends: every page of what the creature is, and its training. */
    function lore(by: Being, creature: Creature): void {
      loreSheet(loreView(by, creature)).showThen(by, (answer) =>
        loreAnswer(by, creature, answer?.pressed),
      );
    }
    const laid = (who: Being, key: string): number => {
      const kept = who.data['laid pet training'] as Record<string, number> | undefined;
      return kept?.[key] ?? 0;
    };
    const bardingOf = (who: Being): number => barding()?.difficulty(who) ?? 0;
    const loyaltyWords = (pet: Being): number => {
      const loyalty = pets()?.loyalty(pet);
      return loyalty === undefined || loyalty <= 0
        ? 1061643
        : 1049595 + Math.min(10, Math.trunc(loyalty / 10));
    };
    const PACKS: Readonly<Record<string, number>> = {
      canine: 1049570,
      ostard: 1049571,
      feline: 1049572,
      arachnid: 1049573,
      daemon: 1049574,
      bear: 1049575,
      equine: 1049576,
      bull: 1049577,
    };
    const packWords = (who: Being): number => PACKS[who.natural?.pack ?? ''] ?? 3000340;
    /** The client's words for each of a creature's abilities, as the lore window lists them: its magic, special abilities, area effects and moves. */
    function abilityWords(
      creature: Creature,
      p: Profile | undefined,
    ): (readonly [number, number])[] {
      const out: (readonly [number, number])[] = [];
      const profile =
        p ??
        ({
          natural: naturalOf(creature),
          special: [],
          area: [],
          moves: [],
        } as unknown as Profile);
      for (const one of p ? magicalOf(p) : profile.natural.magical) out.push(MAGICAL_WORDS[one]);
      for (const key of [...specialsOf(profile), ...areasOf(profile)]) {
        const said = ABILITY_WORDS[key];
        if (said) out.push(said);
      }
      for (const move of movesOfProfile(profile)) {
        const said = MOVE_WORDS[move];
        if (said) out.push(said);
      }
      return out;
    }

    function loreAnswer(by: Being, pet: Creature, button: LorePress | undefined): void {
      if (!button || pet.gone || pet.dead || button === 'close') return;
      const p = profileOf(pet);
      if (!p || pet.masterSerial !== by.serial) return;
      if (button === 'progress') return showProgress(by, pet);
      if (button === 'begin') {
        // From Endless Journey a pet that kept too few slots is told what it will take first (Publish 100).
        const fresh = slotsAtBeginning(pet);
        if (fresh?.problem) {
          by.tell(fresh.problem);
          return lore(by, pet);
        }
        const go = (): void => {
          if (begin(pet)) questStep(by, 'using animal lore');
          lore(by, pet);
        };
        if (!fresh) return go();
        return warn(
          by,
          `This pet will take ${fresh.slots} control slots, as its strength gives, once it begins training. Begin?`,
          go,
          () => lore(by, pet),
        );
      }
      if (button === 'cancel')
        return confirm(by, 1153093, 1158019, () => {
          end(pet);
          lore(by, pet);
        });
      if (button === 'options') {
        if (!p.begun) return lore(by, pet);
        if (!p.warned)
          return confirm(by, 1157571, 1157572, () => {
            p.warned = true;
            keep(pet);
            options(by, pet, 'stats');
          });
        return options(by, pet, 'stats');
      }
    }

    /** The real-time progress window: each of someone's pets in training on their map, the one asked for first. */
    function showProgress(master: Being, first: Creature): void {
      const training = (pets()?.petsOf(master) ?? [])
        .filter((one) => profileOf(one)?.begun && one.map === master.map)
        .sort((a, b) => (a.is(first) ? -1 : b.is(first) ? 1 : 0));
      progressSheet(
        training.map((pet) => ({ name: pet.name, progress: profileOf(pet)?.progress ?? 0 })),
      ).showThen(master, () => {});
    }

    /** A window asking yes or no: its title and words by number, and what is done on yes. */
    function confirm(
      by: Being,
      title: number,
      body: number,
      yes: () => void,
      no?: () => void,
    ): void {
      trainingConfirm({ title, body }).showThen(by, (answer) =>
        answer?.pressed === true ? yes() : no?.(),
      );
    }

    /** A window asking yes or no in words of its own (no client words are known for it): what is done on yes, and on no. */
    function warn(by: Being, text: string, yes: () => void, no?: () => void): void {
      trainingConfirm({ text }).showThen(by, (answer) =>
        answer?.pressed === true ? yes() : no?.(),
      );
    }

    /** Whether a category has anything left to offer a pet. */
    function hasAvailable(pet: Creature, category: Category): boolean {
      const p = profileOf(pet)!;
      const def = definitionOf(pet);
      if (!def) return false;
      if (category === 'stats' || category === 'resists') return true;
      if (category === 'magic skills' || category === 'combat skills') {
        const skills = category === 'magic skills' ? MAGIC_SKILLS : COMBAT_SKILLS;
        return skills.some((skill) => pet.baseSkill(skill) > 0 && pet.skillCap(skill) < 120);
      }
      if (category === 'magical') return def.magical.some((one) => !magicalOf(p).includes(one));
      if (category === 'special') {
        if (!canChooseSpecial(p, def.special)) return false;
        if (magicalOf(p).includes('poisoning') && !specialsOf(p).includes('VenomousBite'))
          return true;
        return def.special.some((key) => !specialsOf(p).includes(key));
      }
      if (category === 'moves')
        return canChooseMove(p) && def.moves.some((move) => !movesOfProfile(p).includes(move));
      if (!canChooseArea(p)) return false;
      if (magicalOf(p).includes('poisoning') && !areasOf(p).includes('PoisonBreath')) return true;
      return def.area.some((key) => !areasOf(p).includes(key));
    }

    /** The Animal Training menu: the categories, and the selections of one. */
    function options(by: Being, pet: Creature, category: Category): void {
      const view: OptionsView = {
        categories: CATEGORIES.map(([which]) => which).filter((which) => hasAvailable(pet, which)),
        points: TRAINING_POINTS.filter(
          (point) => point.category === category && allowed(pet, point.id),
        ).map((point) => ({ id: point.id, cliloc: point.cliloc })),
      };
      optionsSheet(view).showThen(by, (answer) => {
        const pressed = answer?.pressed;
        if (!pressed || pressed === 'cancel' || pet.gone) return;
        if (pressed === 'plan') {
          planning(by, pet);
          return options(by, pet, category);
        }
        if (pressed === 'info') {
          infoSheet().showThen(by, () => {});
          return options(by, pet, category);
        }
        if ('category' in pressed) return options(by, pet, pressed.category);
        return confirmation(by, pet, pressed.point, undefined, category);
      });
    }

    /** The training confirmation: a property's information and what it would come to, its value to be set, and Train Pet (or Add To Plan). */
    function confirmation(
      by: Being,
      pet: Creature,
      id: string,
      asked: number | undefined,
      category: Category,
    ): void {
      const point = trainingPoint(id);
      const p = profileOf(pet);
      const q = point && p ? quote(pet, id, asked) : undefined;
      if (!point || !p || !q) return;
      const skill = id.startsWith('skill:');
      const view: TrainView = {
        cliloc: point.cliloc,
        weight: point.weight,
        description: point.description,
        ...(point.requirements?.length
          ? {
              requirements: point.requirements.map((need) => ({
                cliloc: need.cliloc,
                cost: need.skill && pet.baseSkill(need.skill) > 0 ? 0 : need.cost,
              })),
            }
          : skill
            ? {
                scroll:
                  q.value >= 200
                    ? 1049642
                    : q.value >= 150
                      ? 1049641
                      : q.value >= 100
                        ? 1049640
                        : 1049639,
              }
            : {}),
        left: p.points - q.cost,
        weightNow: Math.trunc(q.value * point.weight),
        weightMost: q.max * point.weight,
        shown: skill ? (100 + q.value / 10).toFixed(1) : String(Math.max(q.start, q.value)),
        adjustable: q.max !== point.start,
        planning: p.planning,
      };
      trainSheet(view).showThen(by, (answer) => {
        const button = answer?.pressed;
        if (!button || pet.gone) return;
        const step = (): number =>
          skill ? 50 : point.weight < 1 ? Math.trunc(point.weight * 100) : 1;
        const tenth = Math.trunc(q.max / 10);
        const again = (value: number): void => confirmation(by, pet, id, value, category);
        switch (button) {
          case 'back':
            return options(by, pet, category);
          case 'least':
            return again(point.start);
          case 'less much':
            return again(skill ? q.value - 50 : q.value - tenth);
          case 'less':
            return again(q.value - step());
          case 'more':
            return again(q.value + step());
          case 'more much':
            return again(skill ? q.value + 50 : q.value + tenth);
          case 'most':
            return again(q.max);
          case 'plan':
            if (q.value > q.start || point.start === point.max) {
              addToPlan(pet, id, q.value, q.cost);
              by.tellCliloc(1157592); // Your selection has been added to your training plan.
            }
            planning(by, pet);
            return again(q.value);
          case 'train': {
            const why = whyNot(pet, by, id, q.value);
            if (why !== undefined) {
              if (typeof why === 'number') by.tellCliloc(why);
              else by.tell(why);
              return again(q.value);
            }
            return confirm(
              by,
              1157502,
              id.startsWith('magic:') ? 1157566 : 1157503,
              () => {
                if (whyNot(pet, by, id, q.value) === undefined) trainNow(pet, by, id, q.value);
                lore(by, pet);
                if (profileOf(pet)?.begun) options(by, pet, category);
              },
              () => {
                lore(by, pet);
                options(by, pet, category);
              },
            );
          }
        }
      });
    }

    function addToPlan(pet: Creature, id: string, value: number, cost: number): void {
      const p = profileOf(pet)!;
      p.plan = p.plan.filter((entry) => entry.point !== id);
      if (p.plan.length >= PLAN_MOST) return;
      p.plan.push({ point: id, value, cost });
      // A fighting mastery brings its own moves: a move planned costs nothing beside it.
      if (id.startsWith('magic:') && FIGHTING_MASTERIES.includes(id.slice(6) as MagicalAbility))
        for (const entry of p.plan)
          if (entry.point.startsWith('move:')) Object.assign(entry, { value: 0, cost: 0 });
      keep(pet);
    }

    /** The planning window: planning enabled or not, and the plan, each entry with its cost, and what would be left. */
    function planning(by: Being, pet: Creature): void {
      const p = profileOf(pet);
      if (!p) return;
      const view: PlanView = {
        planning: p.planning,
        points: p.points,
        entries: p.plan.flatMap((entry, at) => {
          const point = trainingPoint(entry.point);
          if (!point) return [];
          return [
            {
              at,
              category: CATEGORY_WORDS[point.category],
              cliloc: point.cliloc,
              shown: entry.point.startsWith('skill:') ? 1000 + entry.value : entry.value,
              free: entry.value === 0,
              cost: entry.cost,
            },
          ];
        }),
      };
      planSheet(view).showThen(by, (answer) => {
        const pressed = answer?.pressed;
        if (!pressed || pet.gone) return;
        if (pressed === 'toggle') {
          p.planning = !p.planning;
          by.tellCliloc(p.planning ? 1157597 : 1157598); // You have enabled / disabled pet training planning.
        } else if (pressed.remove >= 0 && pressed.remove < p.plan.length) {
          p.plan.splice(pressed.remove, 1);
          by.tellCliloc(1157593); // Your selection has been removed to your training plan.
        }
        keep(pet);
        planning(by, pet);
      });
    }

    // ---- the new tameables in the world ----------------------------------------------------------

    // Publish 97's creatures that fight with a mastery do so in the wild too (the lion's Piercing, the
    // sabre-toothed tiger's Slashing, the triceratops's Piercing, the ossein ram's Battle Defense), with
    // their moves; and the rare hues of the nightmare and the giant toad (Publish 97: "Rare Hues ...
    // can now spawn in rare hues"): a nightmare one time in twenty,
    // a giant toad one time in five, of two; and the publish's other three, a snow leopard and a
    // white wyrm one time in twenty (1150 or 1154), a frost spider one time in five (1154 or 2729).
    /** A wild one of those kinds fights with its kind's mastery, and has its moves. */
    function giveWildMastery(creature: Creature): void {
      const own = NATURAL[keyOf(creature.kind)];
      const skill = own?.magical ? MASTERY_SKILL[own.magical] : undefined;
      if (!skill) return;
      creature.setAbilities([...kindAbilities(creature), masteryFighting(skill)]);
      const moves = [...kindMoves(creature), ...(own?.moves ?? [])];
      if (moves.length > 0) creature.data['weaponMoves'] = [...new Set(moves)];
    }

    onSpawn((creature) => {
      if (!tol() || creature.masterSerial !== undefined) return;
      const kind = keyOf(creature.kind);
      // How strong one of the kinds whose weak ones take a slot fewer was made, kept with it for its taming. Not for
      // a pet made again (got down from, claimed), which was born long since.
      if (SLOT_LOWERABLE.has(kind) && pets()?.restoring !== true) {
        const strength = strengthOf(creature);
        if (strength !== undefined)
          creature.data[BORN_STRENGTH] = Math.round(strength * 1000) / 1000;
      }
      giveWildMastery(creature);
      if (kind === 'nightmare' && Math.random() < 0.05) creature.setHue(1910);
      if (kind === 'gianttoad' && Math.random() < 0.2)
        creature.setHue(Math.random() < 0.5 ? 191 : 1166);
      if ((kind === 'snowleopard' || kind === 'whitewyrm') && Math.random() < 0.05)
        creature.setHue(Math.random() < 0.5 ? 1150 : 1154);
      if (kind === 'frostspider' && Math.random() < 0.2)
        creature.setHue(Math.random() < 0.5 ? 1154 : 2729);
    });

    // ---- as the world comes up, and as pets come back ------------------------------------------

    // A wild one brought back over a restart fights with its mastery again: what it was given is not
    // kept with it. One that was a pet and has a profile is laid out from that instead.
    onCreatureRestored((creature) => {
      if (!tol() || creature.masterSerial !== undefined || profileOf(creature)) return;
      giveWildMastery(creature);
    });

    /**
     * From Endless Journey (Publish 110: "Resolved issue where pets could obtain illegal stats. Illegal stats will be
     * adjusted and randomly re-assigned based on the default range for each stat. Adjusted pets will keep their skill
     * training and the scrolls that have been applied to them"): a pet whose strength, dexterity or intelligence is
     * beyond what training could give it, or whose three together weigh more than training allows, has them as its
     * kind gives them again; and hit points beyond training's most are drawn afresh from its kind's. Whether it was.
     */
    function legalize(pet: Creature): boolean {
      if (!engine.era.atLeast('ej') || !isPet(pet)) return false;
      const own = pet.natural?.stats;
      if (!own) return false;
      const most = (id: string): number => trainingPoint(id)?.max ?? Infinity;
      const raw = pet.rawStats;
      const weight = (
        [
          ['stat:str', raw.str],
          ['stat:dex', raw.dex],
          ['stat:int', raw.int],
        ] as const
      ).reduce((sum, [id, value]) => sum + value * (trainingPoint(id)?.weight ?? 0), 0);
      const overall = weight > STAT_WEIGHT_CAP;
      const changed: string[] = [];
      for (const stat of ['str', 'dex', 'int'] as const)
        if (overall || raw[stat] > Math.max(most(`stat:${stat}`), own[stat])) {
          if (raw[stat] === own[stat]) continue;
          pet.setRawStat(stat, own[stat]);
          changed.push(stat);
        }
      const [least, mostHits] = pet.natural?.hits ?? [pet.hitsMax, pet.hitsMax];
      // Impossible only past what training gives and what its kind is made with both (a greater dragon's run to 2000).
      if (pet.hitsMax > Math.max(most('stat:hits'), mostHits)) {
        pet.setHitsMax(roll(least, Math.max(least, mostHits)));
        if (pet.hits > pet.hitsMax) pet.setHits(pet.hitsMax);
        changed.push('hits');
      }
      if (changed.length === 0) return false;
      pet.recomputeStats();
      keep(pet);
      engine.announce('pet-training.adjusted', { pet: engine.describe(pet), stats: changed });
      return true;
    }

    after(0, () => {
      pets()?.onRestored((pet) => {
        legalize(pet);
        if (tol() && profileOf(pet)) apply(pet);
      });
      // What is in the world already: from a reading of the scripts again, or the pets made as the server started.
      // A profile is a pet's, or was one's (a pet let go keeps what it was taught).
      for (const pet of pets()?.all() ?? []) legalize(pet);
      if (tol()) for (const pet of engine.creatures()) if (profileOf(pet)) apply(pet);
    });
    // Every Time of Legends pet has its profile: those of before, as they are met; and from Endless Journey none keeps impossible numbers.
    every(30, () => {
      if (!tol()) return;
      // What a pet no longer in the world, or no longer a pet, had learnt from its foes is let go.
      for (const serial of learnt.keys()) {
        const pet = shard.being(serial);
        if (!pet || !isPet(pet)) learnt.delete(serial);
      }
      // Only pets are looked at: asked of the pets system, which knows them, not of every creature in the world.
      for (const pet of pets()?.all() ?? []) {
        legalize(pet);
        if (!profileOf(pet) && isPet(pet) && ensure(pet)) {
          apply(pet);
          keep(pet);
        }
      }
    });

    command('pettraining', {
      access: 'gm',
      usage: 'pettraining <ready|points n|end|powerhour>',
      help: "[pettraining: a targeted pet's training made ready to train, given points, ended, or its Power Hour begun.",
      run(by: Being, args: string[]) {
        by.tell('Which pet?');
        by.pickThen((picked) => {
          const pet = picked?.being ? creatureOf(picked.being) : undefined;
          if (!pet || !isPet(pet)) return by.tell('That is not a pet.');
          const done =
            args[0] === 'ready'
              ? setProgress(pet, 100)
              : args[0] === 'points'
                ? setPoints(pet, Number(args[1] ?? 0))
                : args[0] === 'end'
                  ? end(pet)
                  : args[0] === 'powerhour'
                    ? powerHour(pet)
                    : false;
          by.tell(done ? 'Done.' : 'That could not be done.');
        });
      },
    });

    function setProgress(pet: Creature, value: number): boolean {
      const p = ensure(pet);
      if (!p) return false;
      if (!p.begun && !begin(pet)) return false;
      p.progress = Math.max(0, Math.min(100, value));
      keep(pet);
      if (p.progress >= 100)
        engine.announce('pet-training.ready', { pet: engine.describe(pet), points: p.points });
      return true;
    }
    function setPoints(pet: Creature, points: number): boolean {
      const p = ensure(pet);
      if (!p?.begun || !Number.isFinite(points)) return false;
      p.points = Math.max(0, Math.trunc(points));
      keep(pet);
      return true;
    }
    function powerHour(pet: Creature): boolean {
      const p = ensure(pet);
      if (!p) return false;
      p.powerAt = Date.now();
      p.power = true;
      learnt.get(pet.serial)?.clear();
      keep(pet);
      engine.announce('pet-training.power-hour', { pet: engine.describe(pet), on: true });
      return true;
    }

    provide('pet-training', {
      spawnPoints: () => SPAWN_POINTS,
      get on() {
        return tol();
      },
      profileOf: (pet: Being) => profileOf(pet),
      definition: (kind: string) => {
        const def = TRAINING[keyOf(kind)];
        return def && definitionIn(def, (era) => engine.era.atLeast(era));
      },
      tamed,
      begin,
      end,
      setProgress,
      setPoints,
      powerHour,
      progress,
      train,
      quote: (pet: Creature, point: string, value?: number) => quote(pet, point, value),
      available,
      lore,
      status: () => ({
        era: tol(),
        pets: engine
          .creatures()
          .filter((pet) => profileOf(pet)?.begun)
          .map((pet) => {
            const p = profileOf(pet)!;
            return {
              serial: pet.serial,
              name: pet.name,
              kind: pet.kind,
              master: pet.masterSerial ?? null,
              slots: p.slots,
              max: p.max,
              progress: p.progress,
              points: p.points,
              powerHour: p.power,
            };
          }),
      }),
    } satisfies PetTraining);
  },
  {
    about:
      "Time of Legends' animal training (Publish 97): pets trained past their slots in stats, resistances, skill caps, magic, special abilities, moves and area effects, with Power Hour, planning and the new Animal Lore window.",
    since: 'tol',
  },
);
