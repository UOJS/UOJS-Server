import { creature, type Creature, type CreatureScript } from '@uojs/server/scripting';
import { bePerson, clothesToCorpse, hue, wear } from '../_people.ts';

/**
 * Townsfolk who sell nothing and never fight: they wander about their spawn
 * as an animal does, never picking a fight, and may be hurt, carrying 250
 * to 300 gold in their packs.
 *
 * - The artist: a doublet and a half apron of dyed colours, short pants and
 *   sandals of neutral ones.
 * - The actor, or actress: a fancy dress for her; long pants and a fancy
 *   shirt for him; boots.
 * - The gypsy of Malas (from Age of Shadows): a kilt, a shirt and thigh
 *   boots for her, short pants, a shirt and sandals for him, a bandana and a
 *   dagger. They would teach, but this server has no teaching.
 * - The harbor master, or mistress, who cannot be hurt: a shirt, boots, long
 *   pants and a quarterstaff. A harbor master keeps boats' recall runes and
 *   abandons ships from High Seas on, and does nothing more before it, so
 *   nothing more here.
 */
const folk = (
  name: string,
  title: string,
  dress: (self: Creature) => void,
  more: Partial<CreatureScript> = {},
): CreatureScript => ({
  name,
  bodies: [400, 401],
  hits: [31, 31],
  damage: [1, 4],
  str: 31,
  dex: 41,
  int: 51,
  stepSeconds: 0.4,
  wrestling: 20,
  aggroRange: 0,
  flees: 0.1,
  notoriety: 'innocent',
  gold: [250, 300],
  ...more,
  onSpawn(self) {
    bePerson(self, title);
    dress(self);
  },
  onDeath(self, _killer, corpse) {
    clothesToCorpse(self, corpse);
  },
});

export default [
  creature(
    'artist',
    folk(
      'an artist',
      'the artist',
      (self) => {
        wear(self, 'doublet', hue.dyed());
        wear(self, 'sandals', hue.neutral());
        wear(self, 'shortPants', hue.neutral());
        wear(self, 'halfApron', hue.dyed());
      },
      { skills: { Healing: 52 } },
    ),
  ),
  creature(
    'actor',
    folk('an actor', 'the actor', (self) => {
      if (self.female) {
        wear(self, 'fancyDress', hue.dyed());
        self.rename(self.name.replace('the actor', 'the actress'));
      } else {
        wear(self, 'longPants', hue.neutral());
        wear(self, 'fancyShirt', hue.dyed());
      }
      wear(self, 'boots', hue.neutral());
    }),
  ),
  creature(
    'gypsy',
    folk(
      'a gypsy',
      'the gypsy',
      (self) => {
        if (self.female) {
          wear(self, 'kilt', hue.dyed());
          wear(self, 'shirt', hue.dyed());
          wear(self, 'thighBoots');
        } else {
          wear(self, 'shortPants', hue.neutral());
          wear(self, 'shirt', hue.dyed());
          wear(self, 'sandals');
        }
        wear(self, 'bandana', hue.dyed());
        wear(self, 'dagger');
      },
      { since: 'aos', skills: { Begging: 82, Cooking: 76, Snooping: 76, Stealing: 76 } },
    ),
  ),
  creature(
    'harbor master',
    folk(
      'a harbor master',
      'the Harbor Master',
      (self) => {
        if (self.female) self.rename(self.name.replace('the Harbor Master', 'the Harbor Mistress'));
        wear(self, 'shirt', hue.dyed());
        wear(self, 'boots');
        wear(self, 'longPants', hue.neutral());
        wear(self, 'quarterStaff');
      },
      { invulnerable: true, skills: { Mining: 52 } },
    ),
  ),
];
