import type { Canvas } from '@uojs/server/scripting';
import { previews, selectionGrid, type Sheet } from '../_ui/index.ts';

/**
 * Ninjitsu's Animal Form, from Samurai Empire on: the twelve forms a ninja
 * may take, and the window they are chosen from. What a form does is
 * the "moves" system's (game/combat/moves.ts).
 *
 * From Mondain's Legacy on, four more, each only for a ninja wearing its
 * Talisman of the Fey (a heritage item, game/features/heritage-items/items.ts): the squirrel,
 * the ferret (ten points more Stealing, which may be used in it), the cu
 * sidhe (mends itself with a bandage from the pack) and the reptalon
 * (breathes fire at its foe); taking the talisman off ends the form. They
 * come last, after the white tiger, so that what is remembered of a form by
 * its place stays as it was. The white tiger is Time of Legends', taken only
 * by Ninjitsu's mastery ability White Tiger Form (game/skills/mastery-abilities.ts),
 * never from the window.
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */

export interface AnimalFormEntry {
  /** The form's key, as the creature's kind names it, and its name in the window. */
  readonly key: string;
  readonly name: string;
  /** The picture on its button, its hue, and the client's words shown when the pointer rests on it. */
  readonly art: number;
  readonly artHue: number;
  readonly tooltip: number;
  /** Where the picture sits on its button: 40 - width / 2 - x, 30 - height / 2 - y, from the client's item bounds (Data/Binary/Bounds.bin). */
  readonly artAt: readonly [x: number, y: number];
  /** The Ninjitsu it takes. */
  readonly skill: number;
  /** The body taken, and the range its hue is chosen from (0 to 0 keeps no hue of its own). */
  readonly body: number;
  readonly hues: readonly [min: number, max: number];
  /** Twenty points more Stealth (the rat and the rabbit). */
  readonly stealth: boolean;
  /** As fast on foot as a rider. */
  readonly speed: boolean;
  /** A mastery's form, never in the window: the expansion it came with. */
  readonly mastery?: 'tol';
  /** The body a woman takes, where it is another. */
  readonly femaleBody?: number;
  /** A form of a later expansion's (Mondain's Legacy's four), and the talisman that must be worn to take it. */
  readonly since?: 'ml';
  readonly talisman?: string;
  /** Ten points more Stealing, which may be used in the form (the ferret). */
  readonly stealing?: boolean;
}

const entry = (
  key: string,
  name: string,
  art: number,
  artHue: number,
  tooltip: number,
  artAt: readonly [number, number],
  skill: number,
  body: number,
  hues: readonly [number, number],
  stealth: boolean,
  speed: boolean,
): AnimalFormEntry => ({
  key,
  name,
  art,
  artHue,
  tooltip,
  artAt,
  skill,
  body,
  hues,
  stealth,
  speed,
});

/** The forms, in order (which is the window's, and what is remembered as the last one tried). */
export const ANIMAL_FORMS: readonly AnimalFormEntry[] = [
  entry('kirin', 'kirin', 9632, 0, 1070811, [11, 9], 100, 0x84, [0, 0], false, true),
  entry('unicorn', 'unicorn', 9678, 0, 1070812, [19, 9], 100, 0x7a, [0, 0], false, true),
  entry(
    'bake kitsune',
    'bake-kitsune',
    10083,
    0,
    1070810,
    [18, 15],
    82.5,
    0xf6,
    [0, 0],
    false,
    true,
  ),
  entry(
    'grey wolf',
    'wolf',
    9681,
    2309,
    1070810,
    [26, 11],
    82.5,
    0x19,
    [0x8fd, 0x90e],
    false,
    true,
  ),
  entry('llama', 'llama', 8438, 0, 1070809, [21, 9], 70, 0xdc, [0, 0], false, true),
  entry(
    'forest ostard',
    'ostard',
    8503,
    2212,
    1070809,
    [15, 8],
    70,
    0xdb,
    [0x899, 0x8b0],
    false,
    true,
  ),
  entry(
    'bullfrog',
    'bullfrog',
    8496,
    2003,
    1070807,
    [16, 17],
    50,
    0x51,
    [0x7d1, 0x7d6],
    false,
    false,
  ),
  entry(
    'giant serpent',
    'giant serpent',
    9663,
    2009,
    1070808,
    [7, 8],
    50,
    0x15,
    [0x7d1, 0x7e2],
    false,
    false,
  ),
  entry('dog', 'dog', 8476, 2309, 1070806, [17, 17], 40, 0xd9, [0x8fd, 0x90e], false, false),
  entry('cat', 'cat', 8475, 2309, 1070806, [18, 20], 40, 0xc9, [0x8fd, 0x90e], false, false),
  entry('rat', 'rat', 8483, 2309, 1070805, [18, 24], 20, 0xee, [0x8fd, 0x90e], true, false),
  entry('rabbit', 'rabbit', 8485, 2309, 1070805, [18, 22], 20, 0xcd, [0x8fd, 0x90e], true, false),
  // Time of Legends' (Publish 90): Ninjitsu's mastery's white tiger, as fast as a rider.
  {
    ...entry(
      'white tiger',
      'white tiger',
      38980,
      2500,
      0,
      [0, 0],
      90,
      1254,
      [2500, 2500],
      false,
      true,
    ),
    mastery: 'tol',
    femaleBody: 1255,
  },
  // Mondain's Legacy's, each with its Talisman of the Fey.
  ...(
    [
      ['squirrel', 11671, 0, [19, 13], 20, 0x116, false],
      ['ferret', 11672, 1075220, [19, 13], 40, 0x117, true],
      ['cu sidhe', 11670, 1075221, [19, 8], 60, 0x115, false],
      ['reptalon', 11669, 1075222, [-4, 2], 90, 0x114, false],
    ] as const
  ).map(([key, art, tooltip, artAt, skill, body, stealing]): AnimalFormEntry => ({
    ...entry(key, key, art, 0, tooltip, artAt, skill, body, [0, 0], false, false),
    since: 'ml',
    talisman: `${key} form talisman`,
    ...(stealing ? { stealing: true } : {}),
  })),
];

/**
 * The forms offered in the window, by their places in the list: those the
 * ninja's skill reaches, never a mastery's, and Mondain's Legacy's only
 * where `allowed` (their talisman worn).
 */
export function formsOffered(
  ninjitsu: number,
  allowed: (form: AnimalFormEntry) => boolean = (form) => form.since === undefined,
): number[] {
  return ANIMAL_FORMS.flatMap((form, i) =>
    ninjitsu < form.skill || form.mastery || !allowed(form) ? [] : [i],
  );
}

/**
 * The window the forms are chosen from, as the game sends it: "Polymorph
 * Selection Menu", a button for each form offered (with its picture, its
 * name, and the client's words for it when the pointer rests on it), ten to
 * a page, and Cancel. A button stands for the form's place in the list.
 */
export function animalFormSheet(offered: readonly number[]): Sheet<number | 'cancel'> {
  return selectionGrid<number, 'cancel'>({
    title: 1063394, // <center>Polymorph Selection Menu</center>
    cancel: { value: 'cancel', cliloc: 1011012 }, // CANCEL
    entries: offered.flatMap((i) => {
      const form = ANIMAL_FORMS[i];
      return form
        ? [
            {
              value: i,
              item: { graphic: form.art, hue: form.artHue, at: form.artAt },
              label: form.name,
              tooltip: form.tooltip,
            },
          ]
        : [];
    }),
  });
}

/** The window for a ninja of so much skill as a canvas, each button named by what it stands for (a form's place, or `cancel`). */
export function animalFormWindow(
  ninjitsu: number,
  allowed?: (form: AnimalFormEntry) => boolean,
): Canvas {
  const sheet = animalFormSheet(formsOffered(ninjitsu, allowed));
  const values = sheet.buttonValues();
  const canvas = sheet.canvas();
  return {
    ...canvas,
    parts: canvas.parts.map((part) =>
      'button' in part ? { ...part, button: String(values.get(part.button)) } : part,
    ),
  };
}

previews(
  'animal forms',
  {
    'a hundred Ninjitsu: two pages': () => animalFormSheet(formsOffered(100)),
    'forty Ninjitsu': () => animalFormSheet(formsOffered(40)),
    "every talisman of the fey worn (Mondain's Legacy)": () =>
      animalFormSheet(formsOffered(100, () => true)),
  },
  {
    description:
      "Ninjitsu's Animal Form, from Samurai Empire: the forms the ninja's skill reaches, chosen from the selection grid.",
    file: import.meta.url,
  },
);
