import { creature, type Creature, type CreatureScript } from '@uojs/server/scripting';
import { bePerson, clothesToCorpse, HAIR, hue, oneOf, wear } from '../_people.ts';
import type { Escorts } from '../../quests/escorts.ts';

/**
 * The townsfolk who want taking somewhere: they wander about until someone takes them, follow their escort,
 * and pay on arrival. What escorting is, is game/quests/escorts.ts.
 *
 * They fight only whoever attacks them, are of good standing, and carry gold
 * in their packs: 200 to 250 (a seeker of adventure 100 to 150). Their
 * clothes are each kind's own, mostly of a random blue, green, red, yellow
 * or neutral colour:
 *
 * - an escort, plain: a fancy shirt, short pants, boots;
 * - a seeker of adventure, bound for a dungeon: a fancy dress or shirt, a
 *   cloak, a longsword, short pants, boots (thigh boots for her), a sash for
 *   him;
 * - a noble: the same, but a plain fancy dress for her, and the longsword
 *   for him alone; skilled in Parrying, Swordsmanship and Tactics;
 * - a peasant, and a messenger: a plain dress or a shirt, short pants, boots
 *   or shoes; the messenger's hair is of four styles;
 * - a merchant: a plain dress or a shirt, thigh boots, long pants, and a sash
 *   for him;
 * - a mage: a robe, short pants, boots (thigh boots for her), skilled in
 *   magery but casting nothing;
 * - a bride or a groom: a fancy dress or shirt, long pants, shoes or boots.
 *
 * New Haven's own escorts (to its shops) are placed nowhere by the spawn
 * files, whose New Haven points keep these. The escortable healer, and the
 * merchant, mage, messenger, seeker, noble and bride who give Mondain's
 * Legacy's town escort quests, are kinds of their own
 * (game/quests/town-escorts.ts), led through the quest engine.
 */

const colour = (): number => oneOf([hue.blue, hue.green, hue.red, hue.yellow, hue.neutral])();

const escortable = (
  name: string,
  title: string | undefined,
  dress: (self: Creature) => void,
  more: Partial<CreatureScript> = {},
): CreatureScript => ({
  name,
  bodies: [400, 401],
  hits: [90, 100],
  damage: [1, 8],
  str: 95,
  dex: 95,
  int: 20,
  stepSeconds: 1,
  wrestling: 50,
  tactics: 50,
  aggroRange: 0,
  flees: 0.2,
  fleesByChance: true,
  notoriety: 'innocent',
  gold: [200, 250],
  ...more,
  onSpawn(self) {
    self.data['escortable'] = true;
    bePerson(self, title);
    dress(self);
  },
  onThink(self) {
    self.engine.service<Escorts>('escorts')?.think(self);
  },
  onDeath(self, _killer, corpse) {
    clothesToCorpse(self, corpse);
  },
});

export default [
  creature(
    'base escortable',
    escortable('an escort', undefined, (self) => {
      wear(self, 'fancyShirt', hue.neutral());
      wear(self, 'shortPants', hue.neutral());
      wear(self, 'boots', hue.neutral());
    }),
  ),
  creature(
    'seeker of adventure',
    escortable(
      'a seeker of adventure',
      'the seeker of adventure',
      (self) => {
        wear(self, self.female ? 'fancyDress' : 'fancyShirt', colour());
        const low = colour();
        wear(self, 'shortPants', low);
        wear(self, self.female ? 'thighBoots' : 'boots', low);
        if (!self.female) wear(self, 'bodySash', low);
        wear(self, 'cloak', colour());
        wear(self, 'longsword');
      },
      { gold: [100, 150] },
    ),
  ),
  creature(
    'noble',
    escortable(
      'a noble',
      'the noble',
      (self) => {
        wear(self, self.female ? 'fancyDress' : 'fancyShirt', self.female ? 0 : colour());
        const low = colour();
        wear(self, 'shortPants', low);
        wear(self, self.female ? 'thighBoots' : 'boots', low);
        if (!self.female) wear(self, 'bodySash', low);
        wear(self, 'cloak', colour());
        if (!self.female) wear(self, 'longsword');
      },
      { wrestling: 90, tactics: 90, skills: { Parrying: 90, Swordsmanship: 90 } },
    ),
  ),
  creature(
    'peasant',
    escortable('a peasant', 'the peasant', (self) => {
      wear(self, self.female ? 'plainDress' : 'shirt', self.female ? 0 : colour());
      const low = colour();
      wear(self, 'shortPants', low);
      wear(self, self.female ? 'boots' : 'shoes', low);
    }),
  ),
  creature(
    'messenger',
    escortable('a messenger', 'the messenger', (self) => {
      wear(self, self.female ? 'plainDress' : 'shirt', self.female ? 0 : colour());
      const low = colour();
      wear(self, 'shortPants', low);
      wear(self, self.female ? 'boots' : 'shoes', low);
      // A messenger has one of four styles of hair.
      for (const { thing, layer } of self.worn()) if (layer === 11) thing.remove();
      self.dress(oneOf([HAIR.short, HAIR.pigtails, HAIR.receding, HAIR.krisna]), 11, {
        hue: hue.hair(),
      });
    }),
  ),
  creature(
    'merchant',
    escortable(
      'a merchant',
      'the merchant',
      (self) => {
        wear(self, self.female ? 'plainDress' : 'shirt', self.female ? 0 : colour());
        const low = colour();
        wear(self, 'thighBoots');
        wear(self, 'longPants', low);
        if (!self.female) wear(self, 'bodySash', low);
      },
      { skills: { 'Item Identification': 66, 'Arms Lore': 66 } },
    ),
  ),
  creature(
    'escortable mage',
    escortable(
      'a mage',
      'the mage',
      (self) => {
        wear(self, 'robe', colour());
        const low = colour();
        wear(self, 'shortPants', low);
        wear(self, self.female ? 'thighBoots' : 'boots', low);
      },
      {
        skills: {
          'Evaluating Intelligence': 90,
          Inscription: 90,
          Magery: 90,
          Meditation: 90,
          'Resisting Spells': 90,
        },
      },
    ),
  ),
  creature(
    'bride groom',
    escortable('a bride', 'the groom', (self) => {
      if (self.female) self.rename(self.name.replace('the groom', 'the bride'));
      wear(self, self.female ? 'fancyDress' : 'fancyShirt');
      const low = colour();
      wear(self, 'longPants', low);
      wear(self, self.female ? 'shoes' : 'boots', low);
    }),
  ),
];
