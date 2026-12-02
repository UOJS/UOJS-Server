import { creature, type CreatureScript } from '@uojs/server/scripting';
import { look, type Look } from '../../people/_giver.ts';
import { MEN, WOMEN } from '../../people/_people.ts';

/**
 * The people of the Town Cryer's quests, from Endless Journey (Publish 99,
 * 5 April 2018), each standing where the quest sends one: Morz the Lord
 * Commander at the Paladins of Trinsic's hall, Arnold of the Royal
 * Britannian Guard at the Court of Truth by Yew, the Sheriff of Minoc, and
 * in Vesper the Legendary Cartographer at the Majestic Boat and the Master
 * Provisioner at the Adventurer's Supplies. What they do is the quests'
 * (game/features/town-cryer/quests.ts), which places them on Trammel and Felucca.
 * None of them can be hurt, and none takes a step.
 */

const giver = (of: Look, more: Partial<CreatureScript> = {}): CreatureScript => {
  const made = look({ ...of, stands: true, since: 'ej' });
  return {
    ...made,
    ...more,
    onSpawn(self) {
      made.onSpawn?.(self);
      self.data['cantWalk'] = true;
    },
  };
};

const PLATE_HUE = 0x8a5;

export default [
  creature(
    'morz',
    giver({
      name: 'Morz',
      title: 'the Lord Commander',
      hue: 'skin',
      beard: [0x204d, 'hair'],
      stats: [100, 100, 25],
      wears: [
        [0x1415, 13, PLATE_HUE], // plate chest
        [0x1411, 4, PLATE_HUE], // plate legs
        [0x1410, 19, PLATE_HUE], // plate arms
        [0x1414, 7, PLATE_HUE], // plate gloves
        [0x1541, 17, 1158], // body sash
        [0x1515, 20, 1158], // cloak
      ],
    }),
  ),
  creature(
    'arnold',
    giver({
      name: 'Arnold',
      title: 'the Royal Britannian Guard',
      hue: 'skin',
      hair: [0x203c, 0x8a8],
      beard: [0x204c, 0x8a8],
      stats: [100, 100, 25],
      wears: [
        [0x13bf, 13, 0], // chain chest
        [0x1711, 3, 0], // thigh boots
        [0x1541, 17, 1157], // body sash
        [0x9985, 22, 1157], // epaulette
        [0x1bc3, 2, 0], // chaos shield
        [0x0f5e, 1, 0], // broadsword
      ],
    }),
  ),
  creature(
    'sheriff of minoc',
    giver(
      {
        name: 'the Sheriff of Minoc',
        title: 'the Sheriff of Minoc',
        hue: 'skin',
        beard: [0x2041, 'hair'],
        stats: [100, 100, 25],
        wears: [
          [0x13bb, 6, 0], // chain coif
          [0x13bf, 13, 0], // chain chest
          [0x13be, 4, 0], // chain legs
          [0x170b, 3, 2012], // boots
          [0x781d, 24, 2012], // fancy kilt
          [0x13eb, 7, 0], // ringmail gloves
          [0x1541, 17, 43], // body sash
        ],
      },
      { givenNames: MEN },
    ),
  ),
  creature(
    'legendary cartographer',
    giver(
      {
        name: 'the Legendary Cartographer',
        title: 'the Legendary Cartographer',
        female: true,
        hue: 'skin',
        hair: [0x2045, 0x8a8],
        stats: [100, 100, 25],
        wears: [
          [0x1f7b, 17, 0], // doublet
          [0x1537, 24, 443], // kilt
          [0x1711, 3, 1837], // thigh boots
        ],
      },
      { givenNames: WOMEN },
    ),
  ),
  creature(
    'master provisioner',
    giver(
      {
        name: 'the Master Provisioner',
        title: 'the Master Provisioner',
        hue: 'skin',
        hair: ['random', 'hair'],
        stats: [100, 100, 25],
        wears: [
          [0x1efd, 5, 0], // fancy shirt
          [0x27a1, 17, 0], // jin baori
          [0x1537, 24, 0], // kilt
          [0x1711, 3, 1908], // thigh boots
          [0x1088, 10, 0], // gold necklace
        ],
      },
      { givenNames: MEN },
    ),
  ),
];
