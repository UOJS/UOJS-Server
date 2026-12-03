import { skill, system, type Being, type CanvasPart, type Creature } from '@uojs/server/scripting';
import { Sheet, previews, windowKind } from '../_ui/index.ts';
import type { Pets } from '../creatures/pets.ts';
import type { Barding } from './barding.ts';
import { UNCALMABLE } from './_barding.ts';
import type { PetTraining } from '../creatures/pet-training.ts';
import { PREFERRED_FOOD, TAMEABLE_FROM_TOL } from '../creatures/_pet-training.ts';

/**
 * Animal Lore: looking a creature over. It tells how hurt it is, whose it
 * is and how it feels about them, and what it would take to tame. From
 * Samurai Empire on, how hard it is for a bard too (none for one that cannot
 * be calmed), as the lore window shows it.
 *
 * From Age of Shadows on it is the lore window: five pages of the
 * creature's attributes (with its barding difficulty from Samurai Empire
 * on, and its loyalty), resistances, damage (its base damage from
 * Mondain's Legacy on), skills, and what it would sooner eat and the pack it
 * hunts with. What the window may be opened on is by the skill: a pet at any
 * skill; a wild creature that can be tamed from a hundred points, tried from
 * eighty to a hundred and twenty; one that cannot from a hundred and ten,
 * tried from a hundred (1049674, 1049675; 500334 on failing). From Time of
 * Legends the new window of Publish 97 ("The gump
 * now shows all available skills, magic, special abilities, and animal
 * training information"), with a pet's training (game/creatures/pet-training.ts).
 */
const RANGE = 8;
const HEALTH = [
  "is at death's door",
  'is badly hurt',
  'is hurt',
  'is scratched',
  'is in perfect health',
];
const LABEL = 0x24e5;
const HEADING = 200;
const right = (text: string): string => `<div align=right>${text}</div>`;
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
const keyOf = (kind: string): string => kind.toLowerCase().replace(/[^a-z]/g, '');

/** A skill as the lore window shows it: its value, or nothing for one under 10. */
type SkillValue = number | null;

/** Everything the lore window of Age of Shadows to High Seas shows of a creature, as plain values. */
interface OldLoreView {
  name: string;
  hits: number;
  hitsMax: number;
  stam: number;
  stamMax: number;
  mana: number;
  manaMax: number;
  str: number;
  dex: number;
  int: number;
  /** Its barding difficulty, from Samurai Empire on (0 for one that cannot be calmed). */
  barding?: number;
  /** Its loyalty, if it has any. */
  loyalty?: number;
  /** Its resistances and its damage's kinds, physical, fire, cold, poison and energy. */
  resists: readonly number[];
  damageTypes: readonly number[];
  /** Its base damage, from Mondain's Legacy on. */
  damage?: readonly [least: number, most: number];
  /** Healing in place of Poisoning (the cu sidhe's). */
  healer: boolean;
  /** Wrestling, Tactics, Resisting Spells, Anatomy, Poisoning (or Healing), Magery, Evaluating Intelligence, Meditation. */
  skills: readonly SkillValue[];
  /** The client's words for what it eats and the pack it hunts with. */
  food: number;
  pack: number;
}

const LORE_WINDOW = windowKind(0x7b47, import.meta.url, 'animal lore, Age of Shadows');
const SKILLS = [
  'Wrestling',
  'Tactics',
  'Resisting Spells',
  'Anatomy',
  'Poisoning',
  'Magery',
  'Evaluating Intelligence',
  'Meditation',
] as const;
const ORDER = ['physical', 'fire', 'cold', 'poison', 'energy'] as const;

/** What the lore window shows of a creature, as someone sees it. */
function loreView(by: Being, animal: Being): OldLoreView {
  const era = by.engine.era;
  const healer = keyOf(animal.kind) === 'cusidhe';
  const barding = by.engine.service<Barding>('barding');
  const resists = animal.resists;
  const kinds = animal.natural?.damageTypes ?? { physical: 100 };
  const loyalty = by.engine.service<Pets>('pets')?.loyalty(animal);
  return {
    name: animal.name,
    hits: animal.hits,
    hitsMax: animal.hitsMax,
    stam: animal.stam,
    stamMax: animal.stamMax,
    mana: animal.mana,
    manaMax: animal.manaMax,
    str: animal.str,
    dex: animal.dex,
    int: animal.int,
    ...(era.atLeast('se')
      ? {
          barding: UNCALMABLE.has(keyOf(animal.kind)) ? 0 : (barding?.difficulty(animal) ?? 0),
        }
      : {}),
    ...(loyalty !== undefined ? { loyalty } : {}),
    resists: ORDER.map((kind) => resists[kind]),
    damageTypes: ORDER.map((kind) => kinds[kind] ?? 0),
    ...(era.atLeast('ml')
      ? { damage: [animal.weapon.damage[0], animal.weapon.damage[1]] as const }
      : {}),
    healer,
    skills: SKILLS.map((name) => {
      const skill = name === 'Poisoning' && healer ? 'Healing' : name;
      return animal.baseSkill(skill) < 10 ? null : animal.skill(skill);
    }),
    food: PREFERRED_FOOD[keyOf(animal.kind)] ?? 1049564,
    pack: PACKS[animal.natural?.pack ?? ''] ?? 3000340,
  };
}

const words = (x: number, y: number, width: number, text: string): CanvasPart => ({
  x,
  y,
  words: text,
  width,
  height: 18,
});
const label = (x: number, y: number, number: number, color = LABEL): CanvasPart => ({
  x,
  y,
  cliloc: number,
  width: 160,
  height: 18,
  color,
});
const stat = (n: number): string => right(n === 0 ? '---' : String(n));
const percent = (n: number): string => right(n <= 0 ? '---' : `${n}%`);
const turns = (back: number, next: number): CanvasPart[] => [
  { x: 340, y: 358, turn: next, art: [5601, 5605] },
  { x: 317, y: 358, turn: back, art: [5603, 5607] },
];

/** The lore window of Age of Shadows to High Seas: five pages the client turns. */
function loreSheet(view: OldLoreView): Sheet<'close'> {
  const skillOf = (at: number): string => {
    const value = view.skills[at] ?? null;
    return right(value === null ? '---' : value.toFixed(1));
  };
  const sheet = new Sheet<'close'>({
    kind: LORE_WINDOW,
    width: 360,
    height: 400,
    frame: 0,
    at: [250, 50],
  })
    .picture(100, 100, 2080)
    .picture(118, 137, 2081)
    .picture(118, 207, 2081)
    .picture(118, 277, 2081)
    .picture(118, 347, 2083)
    .add(words(147, 108, 210, `<center><i>${view.name}</i></center>`))
    .button(240, 77, 'close', [2093, 2093])
    .picture(140, 138, 2091)
    .picture(140, 335, 2091);
  const pages = 5;
  // Attributes.
  let y = 276;
  sheet.add(
    { page: 1 },
    { x: 128, y: 152, picture: 2086 },
    label(147, 150, 1049593, HEADING), // Attributes
    label(153, 168, 1049578), // Hits
    words(280, 168, 75, right(`${view.hits}/${view.hitsMax}`)),
    label(153, 186, 1049579), // Stamina
    words(280, 186, 75, right(`${view.stam}/${view.stamMax}`)),
    label(153, 204, 1049580), // Mana
    words(280, 204, 75, right(view.manaMax === 0 ? '---' : `${view.mana}/${view.manaMax}`)),
    label(153, 222, 1028335), // Strength
    words(320, 222, 35, stat(view.str)),
    label(153, 240, 3000113), // Dexterity
    words(320, 240, 35, stat(view.dex)),
    label(153, 258, 3000112), // Intelligence
    words(320, 258, 35, stat(view.int)),
  );
  if (view.barding !== undefined) {
    sheet.add(
      label(153, 276, 1070793), // Barding Difficulty
      words(320, 276, 35, right(view.barding === 0 ? '---' : view.barding.toFixed(1))),
    );
    y += 18;
  }
  const loyalty = view.loyalty;
  sheet.add(
    { x: 128, y: y + 2, picture: 2086 },
    label(147, y, 1049594, HEADING), // Loyalty Rating
    label(
      153,
      y + 18,
      loyalty === undefined || loyalty <= 0
        ? 1061643
        : 1049595 + Math.min(10, Math.trunc(loyalty / 10)),
    ),
    ...turns(pages, 2),
  );
  // Resistances and damage.
  sheet.add(
    { page: 2 },
    { x: 128, y: 152, picture: 2086 },
    label(147, 150, 1061645, HEADING), // Resistances
    ...ORDER.flatMap((_kind, i) => [
      label(153, 168 + i * 18, 1061646 + i),
      words(320, 168 + i * 18, 35, percent(view.resists[i] ?? 0)),
    ]),
    ...turns(1, 3),
    { page: 3 },
    { x: 128, y: 152, picture: 2086 },
    label(147, 150, 1017319, HEADING), // Damage
    ...ORDER.flatMap((_kind, i) => [
      label(153, 168 + i * 18, 1061646 + i),
      words(320, 168 + i * 18, 35, percent(view.damageTypes[i] ?? 0)),
    ]),
  );
  if (view.damage) {
    const [least, most] = view.damage;
    sheet.add(
      label(153, 258, 1076750), // Base Damage
      words(300, 258, 55, right(least <= 0 || most <= 0 ? '---' : `${least}-${most}`)),
    );
  }
  sheet.add(...turns(2, 4));
  // Skills.
  sheet.add(
    { page: 4 },
    { x: 128, y: 152, picture: 2086 },
    label(147, 150, 3001030, HEADING), // Combat Ratings
    label(153, 168, 1044103), // Wrestling
    words(320, 168, 35, skillOf(0)),
    label(153, 186, 1044087), // Tactics
    words(320, 186, 35, skillOf(1)),
    label(153, 204, 1044086), // Magic Resistance
    words(320, 204, 35, skillOf(2)),
    label(153, 222, 1044061), // Anatomy
    words(320, 222, 35, skillOf(3)),
    label(153, 240, view.healer ? 1044077 : 1044090), // Healing, or Poisoning
    words(320, 240, 35, skillOf(4)),
    { x: 128, y: 260, picture: 2086 },
    label(147, 258, 3001032, HEADING), // Lore & Knowledge
    label(153, 276, 1044085), // Magery
    words(320, 276, 35, skillOf(5)),
    label(153, 294, 1044076), // Evaluating Intelligence
    words(320, 294, 35, skillOf(6)),
    label(153, 312, 1044106), // Meditation
    words(320, 312, 35, skillOf(7)),
    ...turns(3, 5),
  );
  // What it eats and the pack it hunts with.
  sheet.add(
    { page: 5 },
    { x: 128, y: 152, picture: 2086 },
    label(147, 150, 1049563, HEADING), // Preferred Foods
    label(153, 168, view.food),
    { x: 128, y: 188, picture: 2086 },
    label(147, 186, 1049569, HEADING), // Pack Instincts
    label(153, 204, view.pack),
    ...turns(4, 1),
  );
  return sheet;
}

/** The lore window of Age of Shadows to High Seas (AnimalLoreGump). */
function loreWindow(by: Being, animal: Being): void {
  loreSheet(loreView(by, animal)).showThen(by, () => undefined);
}

/** A drake as the lore window shows it. */
const sampleDrake = (changes: Partial<OldLoreView> = {}): OldLoreView => ({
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
  resists: [50, 60, 40, 30, 35],
  damageTypes: [80, 20, 0, 0, 0],
  healer: false,
  skills: [72.4, 81, 77.9, null, null, 54.1, 50, 45.5],
  food: 1049565,
  pack: 3000340,
  ...changes,
});

previews(
  'animal lore, Age of Shadows',
  {
    'Age of Shadows': () => loreSheet(sampleDrake()),
    "Samurai Empire: its barding difficulty, and a pet's loyalty": () =>
      loreSheet(sampleDrake({ barding: 67.3, loyalty: 95 })),
    "Mondain's Legacy: its base damage; a cu sidhe's Healing": () =>
      loreSheet(
        sampleDrake({
          name: 'a cu sidhe',
          barding: 0,
          damage: [21, 28],
          healer: true,
          skills: [92.5, 95, 90.1, 100, 82.2, null, null, null],
          pack: 1049570,
        }),
      ),
    'a long name': () => loreSheet(sampleDrake({ name: 'Thunderhoof Grim' })),
  },
  {
    description:
      "Animal Lore's window of Age of Shadows to High Seas: five pages of a creature, turned by the client.",
    file: import.meta.url,
  },
);

/**
 * What Animal Lore tells of a creature once the lore has come off, as the era shows it: from Time of Legends
 * the new window with a pet's training, from Age of Shadows the lore window (a player's), and before it a
 * few words.
 */
export function showLore(by: Being, animal: Being): void {
  const numbers = animal.natural;
  if (!numbers) return;
  // From Time of Legends the new window, with a pet's training.
  const training = by.engine.service<PetTraining>('pet-training');
  if (training?.on) return training.lore(by, animal as Creature);
  // From Age of Shadows the lore window.
  if (by.engine.era.atLeast('aos') && by.isPlayer) return loreWindow(by, animal);

  const pets = by.engine.service<Pets>('pets');
  const health =
    HEALTH[
      Math.min(
        HEALTH.length - 1,
        Math.floor((animal.hits * (HEALTH.length - 1)) / Math.max(1, animal.hitsMax)),
      )
    ];
  by.tell(`${animal.name} ${health ?? 'lives'}.`);
  if (animal.summoned) return by.tell('It was called here by magic, and will not stay long.');
  const mood = pets?.mood(animal);
  if (mood !== undefined) {
    const master = animal.master;
    by.tell(
      master?.is(by)
        ? `It is yours, and looks ${mood}.`
        : `It is tame${master ? `, and ${master.name}'s` : ''}. It looks ${mood}.`,
    );
  } else if (
    numbers.taming === undefined ||
    // Publish 97's new tameables cannot be tamed before Time of Legends.
    (!by.engine.era.atLeast('tol') && TAMEABLE_FROM_TOL.has(keyOf(animal.kind)))
  )
    by.tell('It cannot be tamed.');
  else
    by.tell(
      numbers.taming <= 0
        ? 'It is wild, and anyone could tame it.'
        : `It is wild. It would take a tamer of some skill (${numbers.taming.toFixed(1)}) to master it.`,
    );
}

export default skill('Animal Lore', {
  use(by) {
    by.tellCliloc(500328); // What animal should I look at?
    by.pickThen(
      (picked) => {
        if (!picked) return;
        const animal = picked.being;
        const numbers = animal?.natural;
        if (!animal || animal.isPlayer || !numbers || animal.body >= 400)
          return by.tellCliloc(500329); // That's not an animal!
        if (animal.map !== by.map || by.distanceTo(animal) > RANGE) return by.tellCliloc(500446); // That is too far away.
        if (!by.canSee(animal)) return by.tellCliloc(500237); // Target cannot be seen.
        if (animal.dead || by.dead) return by.tellCliloc(500331); // The spirits of the dead are not the province of animal lore.
        if (by.engine.era.atLeast('aos')) {
          const points = by.skill('Animal Lore');
          const tameable =
            numbers.taming !== undefined &&
            (by.engine.era.atLeast('tol') || !TAMEABLE_FROM_TOL.has(keyOf(animal.kind)));
          if (animal.masterSerial === undefined && !by.isStaff) {
            if (points < 100) return by.tellCliloc(1049674); // At your skill level, you can only lore tamed creatures.
            if (!tameable && points < 110) return by.tellCliloc(1049675); // At your skill level, you can only lore tamed or tameable creatures.
            const least = tameable ? 80 : 100;
            if (!by.checkSkill('Animal Lore', (points - least) / (120 - least), animal))
              return by.tellCliloc(500334); // You can't think of anything you know offhand.
          }
          // Looking one over is practice in itself.
          by.checkSkill('Animal Lore', points / 120, animal);
        } else if (
          !by.checkSkill('Animal Lore', (by.skill('Animal Lore') + 30) / 100, animal) &&
          !by.isStaff
        )
          return by.tellCliloc(500334); // You can't think of anything you know offhand.

        showLore(by, animal);
      },
      undefined,
      { ground: false },
    );
    // Other skills wait only a second after it.
    return 1;
  },
});

/**
 * The lore shown at another's asking, with no roll (an animal broker's LORE, game/features/new-magincia/bazaar.ts):
 * the era's window or words, as Animal Lore shows them once it comes off.
 */
export const loreService = system(
  'animal-lore',
  ({ provide }) => {
    provide('animal-lore', {
      lore: (by: Being, animal: Being): void => showLore(by, animal),
    });
  },
  "Shows a creature's lore as Animal Lore does, for other systems to show (an animal broker's LORE).",
);
