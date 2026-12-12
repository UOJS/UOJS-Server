import { creature, lootPack } from '@uojs/server/scripting';
import { MOONSTONE_KINDS } from '../../features/wrong/items-moonstone-jewellery.ts';
import type { Wrong } from '../../features/wrong/index.ts';

/**
 * Fezzik the Ogre Cook, of High Seas' revamped Wrong (Publish 74), and the
 * gooey maggots of his stinking cauldron (game/features/wrong/index.ts). Hurt by a
 * blow or a spell, half the time (at most every two minutes) Fezzik drops a
 * stinking cauldron, which lets out one or two gooey maggots ten seconds
 * later. From Publish 83 (12 September 2013, "a craftable 3 teir cake
 * recipe can be found on the Orge Cook, Fezzik") he leaves the three tiered
 * cake's recipe one time in ten. One time in a thousand he leaves a piece
 * of moonstone jewellery (features/wrong/items-moonstone-jewellery.ts). He carries a club.
 *
 * The maggots slime the ground they leave (a moment of walking only, for
 * whoever steps in it), no poison harms them, and they are gone three
 * minutes after they come.
 */

export default [
  creature('fezzik', {
    name: 'Fezzik',
    bodies: [1],
    hits: [1142, 1381],
    damage: [25, 30],
    str: 1262,
    dex: 82,
    int: 68,
    stepSeconds: 0.4,
    wrestling: 125.5,
    tactics: 125,
    anatomy: 12.5,
    skills: { 'Resisting Spells': 142.6, 'Detecting Hidden': 90, Parrying: 97.5 },
    armor: 52,
    resists: {
      physical: [75, 80],
      fire: [70, 75],
      cold: [65, 75],
      poison: [55, 65],
      energy: [65, 75],
    },
    aggroRange: 10,
    flees: 0.2,
    fleesByChance: true,
    sound: 427,
    fame: 3000,
    karma: -3000,
    treasureLevel: 3,
    carves: { meat: 2 },
    since: 'hs',
    loot: [
      ...lootPack('meager', 2),
      { item: 0x13b4 }, // a club
    ],
    onSpawn(self) {
      self.setTitle('The Ogre Cook');
    },
    onHurt(self) {
      self.engine.service<Wrong>('wrong')?.fezzikHurt(self);
    },
    onDeath(_self, _killer, corpse) {
      // The three tiered cake's recipe scroll (603), from Publish 83.
      if (corpse && Math.random() < 0.1) corpse.add('recipe scroll', 1)?.set('recipe', 603);
      // One time in a thousand a piece of moonstone jewellery, of the four alike (features/wrong/items-moonstone-jewellery.ts).
      if (corpse && Math.random() < 0.001)
        corpse.add(MOONSTONE_KINDS[Math.floor(Math.random() * MOONSTONE_KINDS.length)]!, 1);
    },
  }),
  creature('gooey maggots', {
    name: 'Gooey Maggots',
    bodies: [319],
    hits: [738, 763],
    damage: [3, 9],
    str: 750,
    dex: 66,
    int: 10,
    stepSeconds: 0.4,
    wrestling: 84,
    tactics: 85,
    armor: 24,
    resists: {
      physical: [60, 70],
      fire: [60, 70],
      cold: [50, 60],
      poison: [60, 70],
      energy: [60, 70],
    },
    damageTypes: { physical: 50, poison: 50 },
    aggroRange: 10,
    flees: 0.2,
    fleesByChance: true,
    poisonImmune: 4,
    sound: 898,
    fame: 1000,
    karma: -1000,
    since: 'hs',
    loot: [...lootPack('meager', 2)],
  }),
];
