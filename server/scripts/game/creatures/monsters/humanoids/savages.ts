import {
  castsSpells,
  creature,
  lootPack,
  type Being,
  type Creature,
  type CreatureScript,
  type ResistKind,
} from '@uojs/server/scripting';
import { between, clothesToCorpse, oneOf, wear } from '../../../people/_people.ts';
import { SAVAGES, type Tribes } from '../../tribes.ts';

/**
 * The savage tribe, its savages, riders and shamans: painted people of the
 * wilds, always reckoned murderers, who go for anyone near.
 * They leave alone whoever bears their paint, burn it off whoever so painted
 * attacks them, war with orcs, and strike big game three times as hard: the
 * tribe's rules are game/creatures/tribes.ts.
 *
 * - The savage, man or woman, with a spear, bone arms and leggings, and half
 *   the time a savage mask (of the bird colours), else one time in ten
 *   an orcish kin mask; some bandages, and a woman one time in ten a tribal
 *   berry.
 * - The savage rider, on a savage ridgeback, with a tribal spear and a bear
 *   mask. The ridgeback dies with its rider.
 * - The savage shaman, a woman who casts as a mage, with a deer mask. Struck
 *   by a blow, one time in ten she dances; if three more shamans are within
 *   eight tiles they dance with her, and a second later the dance heals the
 *   tribe near her (two fifths of her Magery and one to ten), or strikes
 *   everyone else near with lightning (12 to 20 before Age of Shadows; from
 *   it six and a fifth of her Evaluating Intelligence, and up to three more,
 *   as energy) or poisons them, by her Magery and Poisoning and how far off
 *   they are.
 *
 * From Age of Shadows, when bolas begin, one savage or savage rider in ten
 * carries a bola ball. In Endless Journey three in four of the tribe leave a
 * pair of severed human ears, as brigands do from Mondain's Legacy.
 */

/** The savage names, which the Valley of Eodon's wandering shamans are given too (game/features/valley-of-eodon/people-wandering-shaman.ts). */
export const NAMES = [
  'Kahl',
  'Ghrom',
  'Ogger',
  'Vek',
  "Sai'ge",
  "Groov'h",
  'Khaonem',
  'Malen',
  'Atar',
  'Aicee',
  'Vaype',
  'Halex',
  'Yar',
  'Hanz',
  'Evocah',
  'Bishor',
  'Jelak',
  'Adrok',
  'Praphut',
  'Usile',
  'Sann',
  'Sabba',
  'Prie',
  'Atuk',
  'Chaca',
];
export const SHAMAN_NAMES = [
  'Jexa',
  "La'Loh",
  'Arda',
  'Cordee',
  'Lana',
  'Lar',
  'Araka',
  'Rhunda',
  'Squee',
  'Bhora',
  'Niha',
  'Olaufee',
  'Sinthe',
  'Karawyn',
  'Gruwulf',
  'Masena',
  'Nasha',
  'Sargaza',
];
/** A bird's colour, which a savage mask is coloured by (2101 left plain). */
const birdHue = (): number => {
  const hue = between(2101, 2130);
  return hue === 2101 ? 0 : hue;
};

const tribal = (more: Partial<CreatureScript>): CreatureScript => ({
  stepSeconds: 0.4,
  aggroRange: 10,
  fame: 1000,
  karma: -1000,
  carves: { meat: 1 },
  onHit(self, target, damage) {
    return self.engine.service<Tribes>('tribes')?.savageBlow(target, damage) ?? damage;
  },
  onDeath(self, _killer, corpse) {
    clothesToCorpse(self, corpse);
  },
  ...more,
});

const savage = creature(
  'savage',
  tribal({
    name: 'a savage',
    bodies: [183, 184],
    hits: [96, 115],
    damage: [23, 27],
    flees: 0.2,
    fleesByChance: true,
    str: 105,
    dex: 95,
    int: 58,
    wrestling: 71,
    tactics: 71,
    skills: {
      Fencing: 71,
      'Mace Fighting': 71,
      Swordsmanship: 71,
      Poisoning: 71,
      'Resisting Spells': 69,
    },
    loot: [
      ...lootPack('meager'),
      { item: 'bandage', amount: [1, 15] },
      { item: 'bola ball', chance: 0.1, since: 'aos' },
      { item: 'severed human ears', chance: 0.75, since: 'ej' },
    ],
    onSpawn(self) {
      self.rename(oneOf(NAMES));
      wear(self, 'spear');
      wear(self, 'boneArms');
      wear(self, 'boneLegs');
      if (Math.random() < 0.5) wear(self, 'savageMask', birdHue());
      else if (Math.random() < 0.1) wear(self, 'orcishKinMask');
      if (self.female && Math.random() < 0.1) self.data['berry'] = true;
    },
    onDeath(self, _killer, corpse) {
      clothesToCorpse(self, corpse);
      if (self.data['berry'] && corpse) corpse.add('tribal berry', 1);
    },
  }),
);

const rider = creature(
  'savage rider',
  tribal({
    name: 'a savage rider',
    bodies: [185],
    hits: [151, 170],
    damage: [29, 34],
    flees: 0.2,
    fleesByChance: true,
    str: 160,
    dex: 111,
    int: 58,
    stepSeconds: 0.4,
    wrestling: 84,
    tactics: 84,
    skills: {
      Fencing: 84,
      'Mace Fighting': 84,
      Swordsmanship: 84,
      Healing: 75,
      Poisoning: 71,
      'Resisting Spells': 84,
    },
    loot: [
      ...lootPack('average'),
      { item: 'bandage', amount: [1, 15] },
      { item: 'bola ball', chance: 0.1, since: 'aos' },
      { item: 'severed human ears', chance: 0.75, since: 'ej' },
    ],
    onSpawn(self) {
      self.rename(oneOf(NAMES));
      wear(self, 'spear', 837).rename('tribal spear');
      wear(self, 'boneArms');
      wear(self, 'boneLegs');
      wear(self, 'bearMask');
      // Its savage ridgeback, ridden: the mount's own graphic on the mount layer. It dies with its rider.
      self.dress(0x3eb8, 25);
    },
  }),
);

/** Those a shaman's dance spares: her own tribe. */
const ofTribe = (who: Being): boolean => SAVAGES.has(who.kind);

function harmOf(self: Being):
  | {
      harm(
        target: Being,
        amount: number,
        kinds: Partial<Record<ResistKind, number>>,
        from?: Being,
      ): void;
    }
  | undefined {
  return self.engine.service('combat');
}

/** The end of a dance: one of three things, for everyone within eight tiles. */
function endDance(self: Creature): void {
  if (self.gone || self.dead) return;
  const near = self.engine.beingsNear(self, 8).filter((who) => !who.dead);
  const choice = Math.floor(Math.random() * 3);
  for (const who of near) {
    if (choice === 0) {
      if (!ofTribe(who) || who.poisoned || self.engine.forbidden('help', self, who) !== undefined)
        continue;
      who.heal(Math.trunc(self.skill('Magery') * 0.4) + between(1, 10));
      self.engine.glow(who, 0x376a, 9, 32, 0x202);
      continue;
    }
    if (
      ofTribe(who) ||
      who.is(self) ||
      who.invulnerable ||
      self.engine.forbidden('harm', self, who) !== undefined
    )
      continue;
    self.engine.harmed(self, who);
    if (choice === 1) {
      const base = 6 + Math.trunc(self.skill('Evaluating Intelligence') / 5);
      const damage = self.engine.era.atLeast('aos') ? between(base, base + 3) : between(12, 20);
      who.lightning();
      self.engine.later(0.25, () => {
        if (!who.gone && !who.dead)
          (harmOf(self)?.harm ?? ((t: Being, a: number) => t.damage(a, self)))(
            who,
            damage,
            { energy: 100 },
            self,
          );
      });
    } else {
      who.breakCasting();
      if (who.paralyzed) who.setParalyzed(false);
      let total = self.skill('Magery') + self.skill('Poisoning');
      const distance = Math.hypot(who.x - self.x, who.y - self.y);
      if (distance >= 3) total -= (distance - 3) * 10;
      const level =
        total >= 200 && between(1, 100) <= 10 ? 3 : total > 170 ? 2 : total > 130 ? 1 : 0;
      who.poison(level, self);
      self.engine.glow(who, 0x374a, 10, 15, 0x474);
    }
  }
}

const shaman = creature(
  'savage shaman',
  tribal({
    name: 'a savage shaman',
    bodies: [186],
    hits: [126, 145],
    damage: [4, 10],
    flees: 0.2,
    fleesByChance: true,
    str: 135,
    dex: 100,
    int: 173,
    wrestling: 74,
    tactics: 74,
    skills: {
      'Evaluating Intelligence': 89,
      Fencing: 74,
      'Mace Fighting': 74,
      Swordsmanship: 74,
      Magery: 84,
      Meditation: 89,
      'Resisting Spells': 89,
    },
    resists: {
      physical: [30, 40],
      fire: [20, 30],
      cold: [20, 30],
      poison: [20, 30],
      energy: [40, 50],
    },
    abilities: [castsSpells()],
    loot: [
      ...lootPack('average'),
      { item: 'bandage', amount: [1, 15] },
      {
        item: [
          'black pearl',
          'bloodmoss',
          'garlic',
          'ginseng',
          'mandrake root',
          'nightshade',
          "spiders' silk",
          'sulfurous ash',
        ],
        amount: [10, 15],
      },
      { item: 'tribal berry', chance: 0.1 },
      { item: 'severed human ears', chance: 0.75, since: 'ej' },
    ],
    onSpawn(self) {
      self.rename(oneOf(SHAMAN_NAMES));
      wear(self, 'boneArms');
      wear(self, 'boneLegs');
      wear(self, 'deerMask');
    },
    onHurt(self, by) {
      // A blow, not a spell: whoever struck her is beside her.
      if (!by || self.distanceTo(by) > 1 || Math.random() >= 0.1) return;
      self.animate(111, 5);
      const dancers = self.engine
        .beingsNear(self, 8)
        .filter((other) => !other.is(self) && other.kind === 'savageshaman' && !other.dead);
      if (dancers.length < 3) return;
      for (const dancer of dancers) dancer.animate(111, 5);
      self.after(1, () => endDance(self));
    },
  }),
);

export default [savage, rider, shaman];
