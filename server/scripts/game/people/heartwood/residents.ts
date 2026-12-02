import { creature, type Creature, type CreatureScript } from '@uojs/server/scripting';
import { look, type Look } from '../_giver.ts';

/**
 * The elves of Heartwood who give no quest and keep no shop, from Mondain's
 * Legacy on: the elders, the lorekeeper, the healers, arborists,
 * expeditionists, the arcanist and the thaumaturgist who stand about the
 * city in the tree, and Yellienir the bark weaver at the Sanctuary's gate.
 * Each is of its own looks; none can be hurt, sells anything or teaches.
 *
 * Two of them speak to whoever comes within five tiles, no more than once a
 * minute: Elder Taellia welcomes the seeker of an elven heritage (1072800)
 * and Yellienir asks the human whether they would prove an elven ancestry
 * (1072801), each sending them to Darius the Wise in Moonglow.
 */

/** How near one must come to be spoken to, and how long before the next is. */
const GREETS_WITHIN = 5;
const GREETS_EVERY_SECONDS = 60;

/** Says a line to whoever newly comes near, alive. */
const greets =
  (line: number) =>
  (self: Creature): void => {
    const near = self
      .nearby(GREETS_WITHIN)
      .filter((one) => one.isPlayer && !one.dead)
      .map((one) => one.serial);
    const before = (self.data['near'] as number[] | undefined) ?? [];
    self.data['near'] = near;
    if (
      near.some((serial) => !before.includes(serial)) &&
      self.ready('greet', GREETS_EVERY_SECONDS)
    )
      self.sayCliloc(line);
  };

const elf = (of: Omit<Look, 'race'>, more: Partial<CreatureScript> = {}): CreatureScript => ({
  ...look({ ...of, race: 'elf', stats: [100, 100, 25] }),
  ...more,
});

export default [
  creature(
    'abbein',
    elf({
      name: 'Elder Abbein',
      title: 'the wise',
      female: true,
      hue: 0x824d,
      hair: [0x2fd1, 0x321],
      wears: [
        [0x2fc4, 3, 0x74b], // elven boots
        [0x2fba, 22, 0x8a8], // female elven robe
        [0x2b6f, 6, 0], // royal circlet
      ],
    }),
  ),
  creature(
    'alelle',
    elf({
      name: 'Alelle',
      title: 'the aborist',
      female: true,
      hue: 0x8374,
      hair: [0x2fcc, 0x238],
      wears: [
        [0x2fc4, 3, 0x1bb], // elven boots
        [0x2fc6, 7, 0x1bb], // leaf gloves
        [0x2fc5, 13, 0x37], // leaf chest
        [0x2fc9, 4, 0x746], // leaf legs
      ],
    }),
  ),
  creature(
    'alethanian',
    elf({
      name: 'Elder Alethanian',
      title: 'the wise',
      female: true,
      hue: 0x876c,
      hair: [0x2fc2, 0x368],
      wears: [
        [0x2fc4, 3, 0], // elven boots
        [0x2b70, 6, 0], // gemmed circlet
        [0x2b78, 4, 0], // hide pants
        [0x2b79, 13, 0], // hide female chest
        [0x2b77, 19, 0], // hide pauldrons
      ],
    }),
  ),
  creature(
    'aluniol',
    elf({
      name: 'Aluniol',
      title: 'the healer',
      female: false,
      hue: 0x8383,
      hair: [0x2fbf, 0x323],
      wears: [
        [0x2fc4, 3, 0x1bb], // elven boots
        [0x2fb9, 22, 0x47e], // male elven robe
        [0x2d25, 2, 0], // wild staff
      ],
    }),
  ),
  creature(
    'aneen',
    elf({
      name: 'Lorekeeper Aneen',
      title: 'the keeper of tradition',
      female: false,
      hue: 0x83e5,
      hair: [0x2fbf, 0x90],
      wears: [
        [0x170d, 3, 0x1bb], // sandals
        [0x2fb9, 22, 0x48f], // male elven robe
        [0x0df2, 1, 0], // a wand
      ],
    }),
  ),
  creature(
    'athialon',
    elf({
      name: 'Athialon',
      title: 'the expeditionist',
      female: false,
      hue: 0x8382,
      hair: [0x2fc0, 0x35],
      wears: [
        [0x2fc4, 3, 0x901], // elven boots
        [0x2d24, 1, 0], // diamond mace
        [0x2b68, 12, 0], // woodland belt
        [0x2b6b, 4, 0x3b2], // woodland legs
        [0x2b67, 13, 0x3b2], // woodland chest
        [0x2b6c, 19, 0x3b2], // woodland arms
        [0x2b73, 6, 0x3b2], // winged helm
      ],
    }),
  ),
  creature(
    'bolaevin',
    elf({
      name: 'Bolaevin',
      title: 'the arcanist',
      female: false,
      hue: 0x84de,
      hair: [0x2fc0, 0x36],
      wears: [
        [0x2fc4, 3, 0x3b3], // elven boots
        [0x2b6f, 6, 0], // royal circlet
        [0x2fc5, 13, 0], // leaf chest
        [0x2fc8, 19, 0], // leaf arms
        [0x2fc9, 4, 0x1bb], // leaf legs
      ],
    }),
  ),
  creature(
    'daelas',
    elf({
      name: 'Daelas',
      title: 'the aborist',
      female: false,
      hue: 0x84de,
      hair: [0x2fcf, 0x8f],
      wears: [
        [0x2fc4, 3, 0x901], // elven boots
        [0x2fc3, 4, 0x8ab], // elven pants
        [0x2fc6, 7, 0x1bb], // leaf gloves
        [0x2fc5, 13, 0x8b0], // leaf chest
      ],
    }),
  ),
  creature(
    'jothan',
    elf({
      name: 'Elder Jothan',
      title: 'the wise',
      female: false,
      hue: 0x8579,
      hair: [0x2fc2, 0x2c2],
      wears: [
        [0x1711, 3, 0], // thigh boots
        [0x2fc3, 4, 0x57a], // elven pants
        [0x3175, 5, 0x711], // elven shirt
        [0x1515, 20, 0x21], // a cloak
        [0x2b6e, 6, 0], // circlet
      ],
    }),
  ),
  creature(
    'mallew',
    elf({
      name: 'Elder Mallew',
      title: 'the wise',
      female: false,
      hue: 0x876c,
      hair: [0x2fd1, 0x31e],
      wears: [
        [0x2fc4, 3, 0x1bb], // elven boots
        [0x2b6e, 6, 0], // circlet
        [0x1515, 20, 0x3b2], // a cloak
        [0x2fc5, 13, 0x53e], // leaf chest
        [0x2fc8, 19, 0x53e], // leaf arms
        [0x2fca, 4, 0x53e], // leaf tonlet
      ],
    }),
  ),
  creature(
    'olaeni',
    elf({
      name: 'Olaeni',
      title: 'the thaumaturgist',
      female: true,
      hue: 0x851d,
      hair: [0x2fcf, 0x322],
      wears: [
        [0x170f, 3, 0x736], // shoes
        [0x2fba, 22, 0x1c], // female elven robe
        [0x2b70, 6, 0], // gemmed circlet
        [0x0df2, 1, 0], // a wand
      ],
    }),
  ),
  creature(
    'rebinil',
    elf({
      name: 'Rebinil',
      title: 'the healer',
      female: true,
      hue: 0x83e7,
      hair: [0x2fd0, 0x26b],
      wears: [
        [0x170d, 3, 0x719], // sandals
        [0x2fba, 22, 0x757], // female elven robe
        [0x2b6f, 6, 0], // royal circlet
      ],
    }),
  ),
  creature(
    'taellia',
    elf(
      {
        name: 'Elder Taellia',
        title: 'the wise',
        female: true,
        hue: 0x8385,
        hair: [0x2fcd, 0x368],
        wears: [
          [0x170b, 3, 0x74b], // boots
          [0x2fba, 22, 0x44], // female elven robe
          [0x2b6e, 6, 0], // circlet
          [0x0df2, 1, 0], // a wand
        ],
      },
      { onThink: greets(1072800) },
    ),
  ),
  creature(
    'tyleelor',
    elf({
      name: 'Tyeelor',
      title: 'the expeditionist',
      female: false,
      hue: 0x8367,
      hair: [0x2fc1, 0x38],
      wears: [
        [0x2fc4, 3, 0x1bb], // elven boots
        [0x2b6b, 4, 0x236], // woodland legs
        [0x2b67, 13, 0x236], // woodland chest
        [0x2b6c, 19, 0x236], // woodland arms
        [0x2b68, 12, 0x237], // woodland belt
        [0x2b72, 6, 0x236], // vulture helm
      ],
    }),
  ),
  creature(
    'vicaie',
    elf({
      name: 'Elder Vicaie',
      title: 'the wise',
      female: true,
      hue: 0x8362,
      hair: [0x2fcd, 0x90],
      wears: [
        [0x2fc4, 3, 0], // elven boots
        [0x1fa1, 17, 0], // a tunic
        [0x2fc9, 4, 0x3b3], // leaf legs
      ],
    }),
  ),
  creature(
    'yellienir',
    elf(
      {
        name: 'Yellienir',
        title: 'the bark weaver',
        female: true,
        hue: 0x851d,
        hair: [0x2fce, 0x35],
        stands: true,
        wears: [
          [0x2fc4, 3, 0], // elven boots
          [0x1515, 20, 0x3b2], // a cloak
          [0x2fcb, 13, 0], // female leaf chest
          [0x2fc8, 19, 0], // leaf arms
          [0x2fca, 4, 0], // leaf tonlet
        ],
      },
      { onThink: greets(1072801) },
    ),
  ),
];
