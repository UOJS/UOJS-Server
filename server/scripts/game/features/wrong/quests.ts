import { creature } from '@uojs/server/scripting';
import { escort, mlQuest, mlQuester } from '../../quests/_ml-quests.ts';
import { bePerson, clothesToCorpse, wear } from '../../people/_people.ts';

/**
 * High Seas' Wrong prisoners' quest (Publish 74, 31 January 2012: "Prisoner
 * Escort: gain Compassion more rapidly by escorting prisoners out of Dungeon
 * Wrong"): "We Who Are About To Die" (1152096). A prisoner of Wrong (below,
 * where the revamped dungeon's spawns put them) asks to be led out to
 * the dungeon's mouth, the land about its entrance (index.ts marks it), as
 * any quest's escort is led; brought there, 500 gold, ten fame and 400
 * Compassion, a freed prisoner's (game/quests/escorts.ts gives a townsman's 200).
 *
 * The prisoner, "the prisoner", is a man in plate armour; none may harm one
 * until someone leads it (index.ts).
 */

mlQuest({
  key: 'we who are about to die',
  title: 1152096, // We Who Are About To Die
  description: 1152097,
  refuse: 1152099, // I am surely doomed....
  uncomplete: 1152100,
  complete: 1152101,
  since: 'hs',
  objectives: [escort('Wrong Entrance', { compassion: 400 })],
  rewards: [{ item: 0x0eed, amount: 500, name: 1062577 }],
});

mlQuester('wrong prisoner', {
  quests: ['we who are about to die'],
  escort: true,
});

export default creature('wrong prisoner', {
  name: 'a prisoner',
  bodies: [400],
  hits: [90, 100],
  damage: [1, 8],
  str: 95,
  dex: 95,
  int: 20,
  stepSeconds: 1,
  wrestling: 50,
  tactics: 50,
  aggroRange: 0,
  notoriety: 'innocent',
  since: 'hs',
  onSpawn(self) {
    bePerson(self, 'the prisoner', { skin: false });
    self.setHue(33802);
    wear(self, 'plateChest');
    wear(self, 'plateArms');
    wear(self, 'plateGloves');
    wear(self, 'plateLegs');
  },
  onDeath(self, _killer, corpse) {
    clothesToCorpse(self, corpse);
  },
});
