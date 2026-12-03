import { creature, type Being, type Creature, type CreatureScript } from '@uojs/server/scripting';
import { guardFights, packGuard, waysOf } from './_guard-mind.ts';

/**
 * The guards a town's sheriff hires for the faction that holds it
 * (game/features/factions/index.ts). Every faction may hire henchmen and mercenaries; each has two of
 * its own besides: the Council of Mages sorceresses and elder wizards, Minax
 * berserkers and dragoons, the Shadowlords death knights and shadow mages,
 * the True Britannians knights and paladins.
 *
 * What a guard does is the faction system's: whom it attacks or warns off,
 * and the orders a sheriff gives it ("orders", then "attack minax", "warn
 * civilians", "ignore council", "patrol", "follow"). How each fights, with
 * the bandages and potions it is made with and its spells, is _guard-mind.ts.
 * They fight to the death and leave no body to loot.
 */
interface GuardMind {
  guardThink(self: Creature): void;
  guardHeard(self: Creature, speaker: Being, text: string): void;
  guardNotice(self: Creature, who: Being): void;
}
const mind = (self: Being): GuardMind | undefined => self.engine.service<GuardMind>('factions');

type Worn = readonly (readonly [graphic: number, layer: number, hue: number])[];
const BOOTS = 0x170b,
  SANDALS = 0x170d;

function guard(
  name: string,
  stats: {
    str: number;
    int: number;
    skill: string;
    level: number;
    caster?: boolean;
    female?: boolean;
  },
  wears: Worn,
  damage: readonly [number, number] = [8, 14],
): CreatureScript {
  const [low] = [stats.level];
  const skills: Record<string, number> = {
    [stats.skill]: low + 5,
    Tactics: low + 5,
    'Resisting Spells': low + 5,
    Healing: low + 5,
    Anatomy: low + 5,
  };
  if (stats.caster !== false && low >= 100)
    Object.assign(skills, {
      Magery: low + 5,
      'Evaluating Intelligence': low + 5,
      Meditation: low + 5,
    });
  return {
    name,
    bodies: stats.female === undefined ? [400, 401] : stats.female ? [401] : [400],
    hue: 0x83ea,
    hits: [stats.str, stats.str + 24],
    damage,
    str: stats.str,
    dex: 73,
    int: stats.int,
    stepSeconds: 0.4,
    wrestling: low + 5,
    tactics: low + 5,
    skills,
    aggroRange: 0,
    wears,
    onSpawn: (self) => packGuard(self),
    onThink: (self) => {
      mind(self)?.guardThink(self);
      guardFights(self, waysOf(self.kind));
    },
    onSwing: (self) => {
      self.data['swungAt'] = self.engine.now();
    },
    onDeath: (_self, _killer, corpse) => corpse?.remove(),
    onSpeech: (self, speaker, text) => mind(self)?.guardHeard(self, speaker, text),
    onNotice: (self, who) => mind(self)?.guardNotice(self, who),
  };
}

const FACTION_GUARDS = [
  creature(
    'faction henchman',
    guard(
      'the henchman',
      { str: 103, int: 88, skill: 'Fencing', level: 80, caster: false },
      [
        [0x13db, 13, 0],
        [0x13da, 4, 0],
        [0x13dc, 19, 0],
        [0x13d5, 7, 0],
        [0x13d6, 10, 0],
        [BOOTS, 3, 0],
        [0x0f62, 2, 0],
      ],
      [10, 14],
    ),
  ),
  creature(
    'faction mercenary',
    guard('the mercenary', { str: 120, int: 88, skill: 'Fencing', level: 90, caster: false }, [
      [0x13bf, 13, 0],
      [0x13be, 4, 0],
      [0x13ee, 19, 0],
      [0x13eb, 7, 0],
      [0x13bb, 6, 0],
      [BOOTS, 3, 0],
      [0x1403, 2, 0],
    ]),
  ),
  creature(
    'faction sorceress',
    guard(
      'the sorceress',
      { str: 138, int: 138, skill: 'Mace Fighting', level: 100, female: true },
      [
        [0x1718, 6, 1325],
        [SANDALS, 3, 1325],
        [0x13c7, 10, 1325],
        [0x13c6, 7, 1325],
        [0x13cb, 4, 1325],
        [0x1516, 24, 1325],
        [0x1c06, 13, 1325],
        [0x0e89, 2, 1310],
      ],
    ),
  ),
  creature(
    'faction wizard',
    guard(
      'the elder wizard',
      { str: 163, int: 163, skill: 'Mace Fighting', level: 110, female: false },
      [
        [0x1718, 6, 1325],
        [SANDALS, 3, 1325],
        [0x1f03, 22, 1310],
        [0x13c6, 7, 1325],
        [0x13f8, 2, 1310],
      ],
    ),
  ),
  creature(
    'faction berserker',
    guard(
      'the berserker',
      { str: 138, int: 88, skill: 'Swordsmanship', level: 100, female: false },
      [
        [0x1541, 17, 1645],
        [0x1537, 24, 1645],
        [SANDALS, 3, 1645],
        [0x0f4b, 2, 0],
      ],
    ),
  ),
  creature(
    'faction dragoon',
    guard(
      'the dragoon',
      { str: 163, int: 163, skill: 'Mace Fighting', level: 110, female: false },
      [
        [0x1515, 20, 1645],
        [0x1415, 13, 1645],
        [0x1411, 4, 1109],
        [0x1410, 19, 1109],
        [0x1414, 7, 1109],
        [0x1413, 10, 1109],
        [0x1412, 6, 1109],
        [0x1439, 2, 0],
        [0x3eaf, 25, 1109],
      ],
    ),
  ),
  creature(
    'faction death knight',
    guard(
      'the death knight',
      { str: 138, int: 88, skill: 'Swordsmanship', level: 100, female: false },
      [
        [0x204e, 22, 1109],
        [0x0f45, 2, 2211],
      ],
    ),
  ),
  creature(
    'faction necromancer',
    guard(
      'the shadow mage',
      { str: 163, int: 163, skill: 'Mace Fighting', level: 110, female: false },
      [
        [0x204e, 22, 1109],
        [0x13f8, 2, 2211],
      ],
    ),
  ),
  creature(
    'faction knight',
    guard('the knight', { str: 138, int: 88, skill: 'Swordsmanship', level: 100, female: false }, [
      [0x13bf, 13, 2125],
      [0x13be, 4, 2125],
      [0x13bb, 6, 2125],
      [0x1410, 19, 2125],
      [0x1414, 7, 2125],
      [0x1541, 17, 1254],
      [0x1537, 24, 1254],
      [SANDALS, 3, 1254],
      [0x0f4d, 2, 0],
    ]),
  ),
  creature(
    'faction paladin',
    guard('the paladin', { str: 163, int: 88, skill: 'Swordsmanship', level: 110, female: false }, [
      [0x1415, 13, 2125],
      [0x1411, 4, 2125],
      [0x1412, 6, 2125],
      [0x1413, 10, 2125],
      [0x1410, 19, 2125],
      [0x1414, 7, 2125],
      [0x1541, 17, 1254],
      [0x1515, 20, 1254],
      [BOOTS, 3, 1254],
      [0x143e, 2, 0],
      [0x3eb2, 25, 1254],
    ]),
  ),
];

export default FACTION_GUARDS;
