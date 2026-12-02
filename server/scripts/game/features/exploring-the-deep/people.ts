import { creature, type Being, type Creature } from '@uojs/server/scripting';
import type { ExploringTheDeep } from './index.ts';
import { townsperson } from '../../people/_townsperson.ts';
import { LAYER, WEAR } from '../../people/_people.ts';

/**
 * The people of Exploring the Deep, from High Seas on (Publish 83;
 * game/features/exploring-the-deep/index.ts places them, and says what each says
 * when double-clicked and what each takes): they stand where they are and
 * cannot be hurt.
 *
 * - Hepler Paulson the Salvage Master, at the Sons of the Sea in Trinsic:
 *   shoes, long pants and a fancy shirt. He sells the special salvage hook.
 * - Cousteau Perron the Master Tinker, at her camp in the frozen north: fur
 *   boots, long pants, a doublet, a cloak, a cap and leather gloves, her
 *   hair long.
 * - Josef Skimmons the Master Blacksmith, at the Cutlass Smithing in
 *   Buccaneer's Den: sandals, long pants, a full apron, black gloves and a
 *   black smith's hammer.
 * - Madeline Harte the Seamstress, at the Adventurer's Needle in Jhelom:
 *   sandals, a full apron, a skirt and a fancy shirt, her hair long.
 * - Zalia the Gypsy Gemologist, at the gypsy camp in Ilshenar: shoes, a
 *   skirt and a fancy shirt, her hair long.
 * - Champ Huthwait the Seedy Cobbler, at the Adventurer's Supply in Vesper:
 *   boots, long pants, a fancy shirt and a jin baori.
 */
const W = (what: keyof typeof WEAR, colour = 0): readonly [number, number, number] => [
  WEAR[what][0],
  WEAR[what][1],
  colour,
];
const LONG_HAIR = 0x203c;

const talk = (self: Creature, by: Being): void =>
  self.engine.service<ExploringTheDeep>('exploring-the-deep')?.talk(self, by);

const person = (
  key: string,
  name: string,
  title: string,
  female: boolean,
  wears: readonly (readonly [number, number, number])[],
  more: Parameters<typeof townsperson>[2] = {},
) =>
  creature(
    key,
    townsperson(title, 0, {
      bodies: [female ? 0x191 : 0x190],
      givenNames: [name],
      wears,
      since: 'hs',
      onUse: talk,
      onSpawn(self) {
        self.data['cantWalk'] = true;
      },
      ...more,
    }),
  );

export default [
  person(
    'hepler paulson',
    'Hepler Paulson',
    'the Salvage Master',
    false,
    [W('shoes', 0x737), W('longPants', 0x1bb), W('fancyShirt', 0x535)],
    { sells: [{ item: 'special salvage hook', price: 1900, stock: 10 }] },
  ),
  person('cousteau perron', 'Cousteau Perron', 'the Master Tinker', true, [
    [0x2307, LAYER.shoes, 2017], // fur boots
    W('longPants', 2017),
    W('doublet', 1326),
    W('cloak', 2017),
    W('cap', 398),
    W('leatherGloves', 2213),
    [LONG_HAIR, LAYER.hair, 2213],
  ]),
  person('josef skimmons', 'Josef Skimmons', 'the Master Blacksmith', false, [
    W('sandals', 2017),
    W('longPants', 2017),
    W('fullApron', 1322),
    W('leatherGloves', 1),
    [0x13e3, LAYER.oneHanded, 1], // a smith's hammer
  ]),
  person('madeline harte', 'Madeline Harte', 'the Seamstress', true, [
    W('sandals', 2017),
    W('fullApron', 1313),
    W('skirt', 1202),
    W('fancyShirt', 2017),
    [LONG_HAIR, LAYER.hair, 2213],
  ]),
  person('gipsy gemologist', 'Zalia', 'the Gypsy Gemologist', true, [
    W('shoes', 0x737),
    W('skirt', 0x1bb),
    W('fancyShirt', 0x535),
    [LONG_HAIR, LAYER.hair, 2213],
  ]),
  person('champ huthwait', 'Champ Huthwait', 'the Seedy Cobbler', false, [
    W('boots', 2017),
    W('longPants', 2017),
    W('fancyShirt', 1432),
    [0x27a1, LAYER.middleTorso, 1408], // a jin baori
  ]),
];
