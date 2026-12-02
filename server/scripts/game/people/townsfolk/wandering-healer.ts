import {
  castsSpells,
  creature,
  type Being,
  type Creature,
  type CreatureScript,
} from '@uojs/server/scripting';
import { bePerson, clothesToCorpse, hue, wear } from '../_people.ts';

/**
 * The healers who wander the roads, good and evil: unlike a town's healer
 * they can be hurt, and fight back with magic, as a mage does, against
 * whoever attacks them. Each offers to raise any ghost who comes near.
 *
 * - The wandering healer, in a yellow robe, raises the virtuous: not a
 *   criminal ("Thou art a criminal. I shall not resurrect thee."), nor a
 *   murderer; one whose karma is below nothing is raised with a word about it.
 * - The evil wandering healer (from Age of Shadows on "the Priest Of
 *   Mondain"), always reckoned a murderer, raises anyone: murderers too. From
 *   Age of Shadows on, not criminals. The map fragment on its body is of
 *   Mondain's Legacy, and left out.
 *
 * Both carry a gnarled staff, sandals, five to ten bandages, a heal
 * potion and a cure potion. They teach nothing here: this server has no
 * teaching. Their stats and skills are a healer's.
 */

/** A wandering healer's robe: one of the yellows for the good, and a black one for the evil. */
export const roadHealer = (evil: boolean): CreatureScript => ({
  bodies: [400, 401],
  hits: [304, 400],
  damage: [10, 23],
  str: 352,
  dex: 126,
  int: 252,
  stepSeconds: 0.8,
  wrestling: 80,
  tactics: 91,
  anatomy: 86,
  skills: {
    'Evaluating Intelligence': 91,
    Healing: 86,
    Magery: 91,
    'Resisting Spells': 91,
    Camping: 90,
    'Forensic Evaluation': 90,
    'Spirit Speak': 90,
  },
  resists: {
    physical: [40, 50],
    fire: [40, 50],
    cold: [40, 50],
    poison: [40, 50],
    energy: [40, 50],
  },
  aggroRange: 0,
  healer: true,
  fame: 1000,
  karma: evil ? -10000 : 10000,
  abilities: [castsSpells()],
  loot: [{ item: 'bandage', amount: [5, 10] }, { item: 'heal potion' }, { item: 'cure potion' }],
  onSpawn(self: Creature) {
    bePerson(self, undefined);
    wear(self, 'robe', evil ? 0x455 : hue.yellow());
    wear(self, 'sandals');
    wear(self, 'gnarledStaff');
    const title = evil
      ? self.engine.era.atLeast('aos')
        ? 'the Priest Of Mondain'
        : 'the evil wandering healer'
      : 'the wandering healer';
    self.rename(`${self.name} ${title}`);
  },
  onDeath(self, _killer, corpse) {
    clothesToCorpse(self, corpse);
  },
});

type Judge = (ghost: Being) => { refuse?: string; say?: string } | undefined;
export const offer = (self: Creature, judge: Judge): void =>
  self.engine
    .service<{ offerLife(healer: Being, judge?: Judge): void }>('creatures')
    ?.offerLife(self, judge);
const karmaOf = (who: Being): number =>
  who.engine.service<{ karmaOf(who: Being): number }>('fame')?.karmaOf(who) ?? 0;

/** The good wandering healer, whom Time of Legends' wandering shaman of the Valley of Eodon is made as (game/features/valley-of-eodon/people-wandering-shaman.ts). */
export const goodHealer: CreatureScript = {
  ...roadHealer(false),
  name: 'a wandering healer',
  notoriety: 'innocent',
  onThink(self) {
    offer(self, (ghost) => {
      if (ghost.criminal) return { refuse: 'Thou art a criminal.  I shall not resurrect thee.' }; // 501222
      if (ghost.murderer)
        return { refuse: "Thou'rt not a decent and good person. I shall not resurrect thee." }; // 501223
      if (karmaOf(ghost) < 0)
        return {
          say: 'Thou hast strayed from the path of virtue, but thou still deservest a second chance.',
        }; // 501224
      return undefined;
    });
  },
};

export default [
  creature('wandering healer', goodHealer),
  creature('evil wandering healer', {
    ...roadHealer(true),
    name: 'an evil wandering healer',
    notoriety: 'murderer',
    onThink(self) {
      offer(self, (ghost) =>
        self.engine.era.atLeast('aos') && ghost.criminal
          ? { refuse: 'Thou art a criminal.  I shall not resurrect thee.' }
          : undefined,
      ); // 501222
    },
  }),
];
