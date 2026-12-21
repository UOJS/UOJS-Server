import {
  castsSpells,
  creature,
  type Being,
  type Creature,
  type CreatureScript,
} from '@uojs/server/scripting';
import { bePerson, clothesToCorpse, hue, wear } from '../_people.ts';
import { healTheYoung } from './_heal-young.ts';

/**
 * The healers who wander the roads, good and evil: unlike a town's healer
 * they can be hurt, and fight back with magic, as a mage does, against
 * whoever attacks them. Each offers to raise any ghost who comes near.
 *
 * - The wandering healer, in a yellow robe, raises the virtuous: not a
 *   criminal ("Thou art a criminal. I shall not resurrect thee."), nor a
 *   murderer; one whose karma is below nothing is raised with a word about it.
 * - The evil wandering healer (from Age of Shadows on "the Priest Of
 *   Mondain", one made before taking the title as the era moves on),
 *   always reckoned a murderer, raises anyone: murderers too. From
 *   Age of Shadows on, not criminals. From Mondain's Legacy one in
 *   four leaves a fragment of a map, which its quests ask for
 *   (game/quests/heartwood.ts, sanctuary.ts).
 *
 * Both carry a gnarled staff, sandals, five to ten bandages, a heal
 * potion and a cure potion. They teach nothing here: this server has no
 * teaching. Their stats and skills are a healer's.
 */

/** The evil one's titles: before Age of Shadows, and from it. */
const EVIL_TITLES = ['the evil wandering healer', 'the Priest Of Mondain'] as const;
const healerTitle = (self: Creature, evil: boolean): string =>
  evil ? EVIL_TITLES[self.engine.era.atLeast('aos') ? 1 : 0] : 'the wandering healer';
/** An evil healer made in an earlier era, titled as this one has it (the era may move forward while it stands). */
function retitle(self: Creature): void {
  const title = healerTitle(self, true);
  for (const old of EVIL_TITLES)
    if (old !== title && self.name.endsWith(` ${old}`))
      self.rename(`${self.name.slice(0, -old.length - 1)} ${title}`);
}

/** What a healer of the roads carries. */
const HEALER_LOOT: NonNullable<CreatureScript['loot']> = [
  { item: 'bandage', amount: [5, 10] },
  { item: 'heal potion' },
  { item: 'cure potion' },
];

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
  loot: HEALER_LOOT,
  onSpawn(self: Creature) {
    bePerson(self, undefined);
    wear(self, 'robe', evil ? 0x455 : hue.yellow());
    wear(self, 'sandals');
    wear(self, 'gnarledStaff');
    self.rename(`${self.name} ${healerTitle(self, evil)}`);
  },
  // Put back after a restart, perhaps in a later era than it was made in: titled as this one has it.
  onRestore(self: Creature) {
    if (evil) retitle(self);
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
    healTheYoung(self);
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
    loot: [...HEALER_LOOT, { item: 'map fragment', chance: 0.25, since: 'ml' }],
    name: 'an evil wandering healer',
    notoriety: 'murderer',
    onThink(self) {
      retitle(self);
      healTheYoung(self);
      offer(self, (ghost) =>
        self.engine.era.atLeast('aos') && ghost.criminal
          ? { refuse: 'Thou art a criminal.  I shall not resurrect thee.' }
          : undefined,
      ); // 501222
    },
  }),
];
