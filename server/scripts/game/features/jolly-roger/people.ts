import {
  castsSpells,
  creature,
  lootPack,
  type Ability,
  type Creature,
  type CreatureScript,
} from '@uojs/server/scripting';
import { foesAbout } from '../../creatures/_creature-abilities.ts';
import { howl, library } from '../../creatures/_monster-abilities.ts';
import { MASTER, SPECIALTIES, type Specialty } from './_data.ts';
import type { JollyRoger } from './index.ts';
import { LAYER, bePerson, between, clothesToCorpse, oneOf } from '../../people/_people.ts';
import { townsperson } from '../../people/_townsperson.ts';

/**
 * Jolly Roger's people (Endless Journey, Publish 107; game/features/jolly-roger/index.ts
 * brings them and says what each does):
 *
 * - **A shrine master**, who leads an army of the Fellowship to a shrine: a
 *   man or a woman (an elf one time in four; a mystic a gargoyle), always
 *   reckoned a murderer, of one of eleven specialties ("the Swordsman",
 *   "the Wizard"), dressed and armed for it. 20,000 to 25,000 hit points,
 *   105 to 130 in its skills, 20 to 30 in each resistance; strength 250,
 *   dexterity 200 (a caster's 150), intelligence 5,000 (a caster's 1,000);
 *   its blows 22 to 30 a plain fighter's, 20 to 28 another fighter's, 10 to
 *   20 a caster's. Fame 48,000, karma -48,000; two ultra rich packs. A
 *   sampire's blade drinks its every blow; a caster casts. Each has the
 *   arts of its specialty: the swordsman's Frenzied Whirlwind, the
 *   fencer's Feint and Armor Ignore, the macer's Crushing Blow, the
 *   archer's Psychic Attack, Force Arrow and Paralyzing Blow; the
 *   swordsman has Angry Fire and Searing Wounds besides, the
 *   necromancer Mana Drain and Life Leech, the assassin a Poison Breath,
 *   the rogue the Essence of Disease, the bard the Howl of Cacophony, and
 *   about the wizard is an aura that harms whoever stands within three
 *   tiles (5, every five seconds, four times in ten). It cannot be harmed
 *   while its henchmen stand (the system's to say).
 * - **Hawkwind the Time Lord**, bound in the Well of Souls, and **Hawkwind**
 *   who speaks of the Time Gate to those who come near: of the Time Lord's
 *   body (689), never hurt, never a step.
 * - **Shamino's spirit** at Iver's Rounding, "the Spirit", in a tunic and
 *   kilt of 2305 with thigh boots and gold jewellery; **the ghosts** about
 *   him, men and women in grey (2500) with thigh boots, from midnight to
 *   four; and **Sherry the Mouse** (238) in Castle British. Never hurt;
 *   Shamino and Sherry never take a step; the ghosts wander.
 */

const jr = (self: Creature): JollyRoger | undefined =>
  self.engine.service<JollyRoger>('jolly-roger');

const ELF = { male: 605, female: 606 } as const;
const GARGOYLE = { male: 666, female: 667 } as const;

/** A master's dress and arms, by its specialty: each piece by its name, the layer it is worn on, and its colour. */
const DRESS: Readonly<
  Record<string, readonly (readonly [name: string, layer: number, hue?: number])[]>
> = {
  bard: [
    ['quarter staff', LAYER.twoHanded],
    ['feathered hat', LAYER.helm, 1308],
    ['hide chest', LAYER.innerTorso],
    ['hide pauldrons', LAYER.arms],
    ['hide gorget', LAYER.neck],
    ['leaf gloves', LAYER.gloves],
    ['leather skirt', LAYER.pants],
    ['thigh boots', LAYER.shoes],
    ['body sash', LAYER.middleTorso, 1308],
  ],
  macer: [
    ['war mace', LAYER.oneHanded],
    ['plate arms', LAYER.arms],
    ['plate legs', LAYER.pants],
    ['plate gloves', LAYER.gloves],
    ['plate helm', LAYER.helm],
    ['plate chest', LAYER.innerTorso],
    ['heater shield', LAYER.twoHanded],
    ['surcoat', LAYER.middleTorso],
  ],
  rogue: [
    ['repeating crossbow', LAYER.twoHanded],
    ['leather gloves', LAYER.gloves],
    ['doublet', LAYER.middleTorso],
    ['cap', LAYER.helm],
    ['quiver of infinity', LAYER.cloak],
    ['leather arms', LAYER.arms],
    ['leather legs', LAYER.pants],
    ['sandals', LAYER.shoes],
  ],
  archer: [
    ['magical shortbow', LAYER.twoHanded],
    ['ringmail gloves', LAYER.gloves],
    ['chain chest', LAYER.innerTorso],
    ['body sash', LAYER.middleTorso, 1193],
    ['thigh boots', LAYER.shoes],
    ['cap', LAYER.helm],
    ['quiver of infinity', LAYER.cloak],
  ],
  wizard: [
    ['kilt', LAYER.waist, 1156],
    ['leather arms', LAYER.arms, 2498],
    ['leather gloves', LAYER.gloves, 2498],
    ['body sash', LAYER.middleTorso, 1156],
    ['wizards hat', LAYER.helm, 1156],
    ['sandals', LAYER.shoes, 2498],
  ],
  mystic: [
    ['gargish fancy robe', LAYER.outerTorso],
    ['gargish earrings', 18],
    ['gargish cloth wing armor', LAYER.cloak],
    ['leather talons', LAYER.shoes],
  ],
  sampire: [
    ['double axe', LAYER.twoHanded, 1858],
    ['epaulette', LAYER.arms, 1192],
    ['chain chest', LAYER.innerTorso],
    ['chain legs', LAYER.pants],
    ['ringmail gloves', LAYER.gloves, 1863],
    ['elven boots', LAYER.shoes],
    ['body sash', LAYER.middleTorso, 1866],
    ['royal circlet', LAYER.helm],
  ],
  necromancer: [
    ['bone chest', LAYER.innerTorso, 1910],
    ['bone legs', LAYER.pants, 1910],
    ['leather gloves', LAYER.gloves, 1175],
    ['sandals', LAYER.shoes],
    ['cloak', LAYER.cloak, 1157],
    ['gold necklace', LAYER.neck],
  ],
  assassin: [
    ['assassin spike', LAYER.oneHanded],
    ['leather chest', LAYER.innerTorso, 2051],
    ['leather legs', LAYER.pants, 2051],
    ['leather gloves', LAYER.gloves],
    ['leather gorget', LAYER.neck, 2051],
    ['sandals', LAYER.shoes],
    ['leather ninja belt', LAYER.waist],
    ['doublet', LAYER.middleTorso, 2051],
    ['leather ninja hood', LAYER.helm, 2051],
  ],
  swordsman: [
    ['paladin sword', LAYER.twoHanded],
    ['norse helm', LAYER.helm, 2406],
    ['plate arms', LAYER.arms, 2406],
    ['dragon gloves', LAYER.gloves, 2406],
    ['dragon chest', LAYER.innerTorso, 2406],
    ['plate legs', LAYER.pants, 2406],
    ['leather ninja belt', LAYER.waist, 2726],
    ['body sash', LAYER.middleTorso, 2726],
    ['cloak', LAYER.cloak, 2726],
  ],
  fencer: [
    ['lajatang', LAYER.twoHanded],
    ['leather chest', LAYER.innerTorso],
    ['leather legs', LAYER.pants],
    ['bone arms', LAYER.arms],
    ['thigh boots', LAYER.shoes],
  ],
};

/** What a woman wears in place of a man's piece: a wizard's and a fencer's bustier, a fencer's skirt. */
const WOMAN: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  wizard: { 'leather arms': 'leather bustier arms' },
  fencer: { 'leather chest': 'leather bustier arms', 'leather legs': 'leather skirt' },
};

/** The wizard's aura: every five seconds, four times in ten, each foe within three tiles is harmed by 5, whatever they wear. */
const wizardAura: Ability = {
  name: 'damage aura',
  think(self) {
    if (self.dead || !self.ready('damage aura', 5) || Math.random() >= 0.4) return;
    for (const who of foesAbout(self, 3)) {
      if (who.dead || self.engine.forbidden('harm', self, who) !== undefined) continue;
      self.engine.harmed(self, who);
      who.damage(5, self);
      if (who.hidden) who.reveal();
    }
  },
};

/** The weapon moves a fighting master makes, whatever it holds. */
const MOVES: Readonly<Record<string, readonly string[]>> = {
  swordsman: ['FrenziedWhirlwind'],
  fencer: ['Feint', 'ArmorIgnore'],
  macer: ['CrushingBlow'],
  archer: ['PsychicAttack', 'ForceArrow', 'ParalyzingBlow'],
};

/** What a master can do besides strike and cast, by its specialty. */
const ARTS: Readonly<Record<string, () => Ability[]>> = {
  swordsman: () => [library('AngryFire'), library('SearingWounds')],
  wizard: () => [castsSpells(), wizardAura],
  mystic: () => [castsSpells()],
  necromancer: () => [castsSpells(), library('ManaDrain'), library('LifeLeech')],
  assassin: () => [library('PoisonBreath')],
  rogue: () => [library('EssenceOfDisease')],
  bard: () => [howl()],
};

function dressFor(self: Creature, specialty: Specialty): void {
  for (const [name, layer, hue] of DRESS[specialty.key] ?? []) {
    const worn = self.female ? (WOMAN[specialty.key]?.[name] ?? name) : name;
    const graphic = self.engine.named(worn)?.graphic;
    if (graphic !== undefined) self.dress(graphic, layer, { hue: hue ?? 0 });
  }
}

function becomeMaster(self: Creature): void {
  const specialty = oneOf(SPECIALTIES);
  self.data['specialty'] = specialty.key;
  if (specialty.key === 'mystic') self.setBody(self.female ? GARGOYLE.female : GARGOYLE.male);
  else if (Math.random() >= 0.75) self.setBody(self.female ? ELF.female : ELF.male);
  bePerson(self, `the ${specialty.title}`, { beard: 0.5 });
  const skill = (): number => between(MASTER.skills[0] * 10, MASTER.skills[1] * 10) / 10;
  for (const name of ['Wrestling', 'Tactics', 'Anatomy', ...specialty.skills])
    self.setSkill(name, skill());
  const caster = specialty.mind === 'caster';
  self.setRawStat('str', 250);
  self.setRawStat('dex', caster ? 150 : 200);
  self.setRawStat('int', caster ? 1000 : 5000);
  self.setMana(self.manaMax);
  self.setStam(self.stamMax);
  self.setDamage(MASTER.damage[specialty.mind]);
  self.setAbilities(ARTS[specialty.key]?.() ?? []);
  dressFor(self, specialty);
  // The fighters' own moves, made as often as any creature makes its own.
  const moves = MOVES[specialty.key];
  if (moves) self.data['weaponMoves'] = [...moves];
  if (specialty.key === 'sampire') {
    const blade = self.worn().find((one) => one.layer === LAYER.twoHanded)?.thing;
    blade?.set('properties', { hitLeechHits: 100 });
  }
  if (specialty.key === 'assassin') {
    const spike = self.worn().find((one) => one.layer === LAYER.oneHanded)?.thing;
    spike?.set('poison', 4);
    spike?.set('poisonCharges', 100);
  }
}

const master: CreatureScript = {
  name: 'a shrine master',
  bodies: [400, 401],
  hits: MASTER.hits,
  damage: MASTER.damage.melee,
  str: 250,
  dex: 200,
  int: 5000,
  stepSeconds: 0.4,
  wrestling: 117,
  tactics: 117,
  resists: {
    physical: MASTER.resists,
    fire: MASTER.resists,
    cold: MASTER.resists,
    poison: MASTER.resists,
    energy: MASTER.resists,
  },
  aggroRange: 10,
  notoriety: 'murderer',
  fame: MASTER.fame,
  karma: MASTER.karma,
  loot: lootPack('ultra rich', 2),
  abilities: [castsSpells()],
  since: 'ej',
  onSpawn: becomeMaster,
  onThink: (self) => jr(self)?.masterThinks(self),
  onUse(self, by) {
    // It's covered with treasure guardian's magical power. To touch it, you need to beat them!
    if (self.data['blessed'] === true) by.tellCliloc(1071372);
  },
  onDeath(self, _killer, corpse) {
    clothesToCorpse(self, corpse);
  },
};

/** One of the quest's people: never hurt, and (unless it wanders) never a step. */
const still = (more: Partial<CreatureScript>): CreatureScript =>
  townsperson(more.name ?? '', 0, {
    givenNames: [],
    since: 'ej',
    wears: [],
    onUse: (self, by) => jr(self)?.talk(self, by),
    ...more,
    onSpawn(self) {
      self.data['cantWalk'] = true;
      more.onSpawn?.(self);
    },
  });

export default [
  creature('shrine master', master),
  creature('hawkwind time lord', still({ name: 'Hawkwind the Time Lord', bodies: [689] })),
  creature(
    'hawkwind speaker',
    still({
      name: 'Hawkwind',
      bodies: [689],
      onUse: undefined,
      onNotice: (self, who) => jr(self)?.hawkwindNotices(self, who),
    }),
  ),
  creature(
    'shamino',
    still({
      name: 'the Spirit',
      bodies: [400],
      wears: [
        [0x1fa1, LAYER.middleTorso, 2305], // tunic
        [0x1537, LAYER.waist, 2305], // kilt
        [0x1711, LAYER.shoes, 0], // thigh boots
        [0x1088, LAYER.neck, 0], // gold necklace
        [0x1086, 14, 0], // gold bracelet
        [0x108a, 8, 0], // gold ring
        [0x1087, 18, 0], // gold earrings
      ],
      onSpawn(self) {
        bePerson(self, 'the Spirit');
      },
    }),
  ),
  creature(
    'jolly roger ghost',
    townsperson('the Ghost', 0, {
      name: 'the Ghost',
      givenNames: [],
      since: 'ej',
      hue: 2500,
      wears: [],
      onUse: (self, by) => jr(self)?.talk(self, by),
      onSpawn(self) {
        bePerson(self, 'the Ghost', { skin: false });
        self.setHue(2500);
        if (self.female)
          self.dress(0x1f01, LAYER.outerTorso, { hue: 2500 }); // plain dress
        else {
          self.dress(0x1517, LAYER.shirt, { hue: 2500 });
          self.dress(0x152e, LAYER.pants, { hue: 2500 }); // short pants
        }
        self.dress(0x1711, LAYER.shoes, { hue: 2500 });
      },
    }),
  ),
  creature('sherry the mouse', still({ name: 'Sherry the Mouse', bodies: [238] })),
];
