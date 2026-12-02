import {
  castsSpells,
  creature,
  lootPack,
  type Being,
  type Creature,
  type CreatureScript,
  type Thing,
} from '@uojs/server/scripting';
import {
  CAPTAIN_DAMAGE,
  CASTERS,
  INVADER_DAMAGE,
  PLAIN_FIGHTERS,
  SPECIALTIES,
  type Specialty,
} from './_data.ts';
import { LAYER, bePerson, between, clothesToCorpse, hue, oneOf } from '../../people/_people.ts';

/**
 * Minax's invaders, who come in waves against the loyalty cities sealed in
 * Castle Blackthorn's dungeon (Publishes 84 and 85;
 * game/features/blackthorn/index.ts brings them and keeps the invasion).
 *
 * - **An invader**, a man or a woman (an elf for an archer or an arcanist,
 *   otherwise one time in four), always reckoned a murderer, of a specialty
 *   (sword, fencing, mace, archery, Magery, Mysticism, Spellweaving,
 *   Bushido twice as often, Ninjitsu, Chivalry, Necromancy, poisoning) and
 *   dressed and armed for it, named for it ("the fencer", "the wizard"); a
 *   Bushido invader half the time a sampire, whose blade drinks its every
 *   blow. 800 to 1,250 hit points, 100 to 120 in its fighting skills and
 *   its specialty, 10 to 20 in each resistance; a caster with 1,800 mana
 *   and Magery and Evaluating Intelligence, now and then (one time in ten as
 *   it thinks, once in thirty to sixty seconds) bursting with 80 to 90
 *   energy at every player and player's pet within four tiles of it.
 *   Its blows: 15 to 28 a plain warrior's, 12 to 22 another fighter's (a
 *   samurai, a ninja, a paladin), 8 to 18 a caster's. An ultra rich pack
 *   twice.
 * - **A captain**, the same but stronger: 8,000 to 12,000 hit points, 105
 *   to 130 in its skills, 20 to 30 in its resistances, its blows 22 to 30,
 *   20 to 28 or 10 to 20; blessed until its own group has fallen (the
 *   invasion's to say). Its loot is an ultra rich pack twice and a super
 *   boss's; dead, two artifacts bearing the crest of Minax go to the one or
 *   two who did it most harm (the invasion's).
 * - **Minax's beacon** is no creature but the lighthouse each invasion
 *   raises, struck as a damageable thing is (game/combat/damageable.ts,
 *   index.ts): 2,100 hit points, half of a blow's harm turned,
 *   vulnerable only while no captain lives.
 *
 * The aura of energy later invaders were given (Time of Legends' special
 * abilities) is not theirs here.
 */

/** The weapons of each specialty: a look and whether it takes both hands; an elf's where they differ. */
const W = (graphic: number, two = false): [number, boolean] => [graphic, two];
const WEAPONS: Readonly<Record<string, { human: [number, boolean][]; elf?: [number, boolean][] }>> =
  {
    Swordsmanship: {
      human: [W(0x0f5e), W(0x0f61), W(0x13ff), W(0x143e, true), W(0x0f4d, true), W(0x13b9)],
      elf: [W(0x2d35), W(0x2d33)],
    },
    Chivalry: {
      human: [W(0x0f5e), W(0x0f61), W(0x13ff), W(0x13b9)],
      elf: [W(0x2d35), W(0x2d33)],
    },
    Fencing: {
      human: [W(0x1401), W(0x0f62, true), W(0x1403, true), W(0x26c0, true), W(0x26be, true)],
      elf: [W(0x2d22), W(0x2d2f), W(0x2d21)],
    },
    'Mace Fighting': {
      human: [
        W(0x0f5c),
        W(0x1439, true),
        W(0x13b0),
        W(0x0df0, true),
        W(0x0e89, true),
        W(0x1407),
        W(0x2d24),
        W(0x26bc),
      ],
    },
    Archery: {
      human: [W(0x13b2, true), W(0x0f50, true), W(0x13fd, true), W(0x26c2, true), W(0x26c3, true)],
      elf: [W(0x2d2b, true), W(0x2d1e, true)],
    },
    caster: {
      human: [W(0x0efa), W(0x13f8, true), W(0x0df0, true), W(0x0e89, true), W(0x2d25, true)],
    },
    Bushido: { human: [W(0x27a7, true), W(0x27a4), W(0x27a2, true)] },
    Ninjitsu: {
      human: [
        W(0x27a4),
        W(0x27a3),
        W(0x27ae),
        W(0x27a9, true),
        W(0x27af),
        W(0x27ab),
        W(0x27ad),
        W(0x13ff),
      ],
    },
    Poisoning: { human: [W(0x0ec3), W(0x13f6), W(0x1401), W(0x0f52)] },
  };

/** What each specialty is called after a name. */
const TITLES: Readonly<Record<string, string>> = {
  Swordsmanship: 'swordsman',
  Fencing: 'fencer',
  'Mace Fighting': 'armsman',
  Archery: 'archer',
  Magery: 'wizard',
  Mysticism: 'mystic',
  Spellweaving: 'arcanist',
  Bushido: 'samurai',
  Ninjitsu: 'ninja',
  Chivalry: 'paladin',
  Necromancy: 'necromancer',
  Poisoning: 'assassin',
};
/** The skills every invader fights with, beside its specialty. */
const FIGHTING = [
  'Fencing',
  'Mace Fighting',
  'Resisting Spells',
  'Swordsmanship',
  'Tactics',
  'Wrestling',
  'Archery',
  'Parrying',
];

const ELF_BODIES = { male: 605, female: 606 } as const;
type Mind = 'plain' | 'fighter' | 'caster';
const mindOf = (specialty: string): Mind =>
  CASTERS.has(specialty) ? 'caster' : PLAIN_FIGHTERS.has(specialty) ? 'plain' : 'fighter';

/** Makes one an invader of a specialty (one at random if not said): its body, name, skills and stats, dress and arms. */
export function becomeInvader(self: Creature, captain: boolean, asked?: Specialty): Specialty {
  const specialty = asked ?? oneOf(SPECIALTIES);
  const mind = mindOf(specialty);
  const sampire = specialty === 'Bushido' && Math.random() < 0.5;
  const elf =
    specialty === 'Archery' || specialty === 'Spellweaving' ? true : Math.random() >= 0.75;
  if (elf) self.setBody(self.female ? ELF_BODIES.female : ELF_BODIES.male);
  let title = sampire ? 'sampire' : (TITLES[specialty] ?? 'invader');
  if (self.female && title.endsWith('man')) title = `${title.slice(0, -3)}woman`;
  bePerson(self, `the ${title}`, { beard: 0.5 });
  self.data['specialty'] = specialty;
  self.data['mind'] = mind;
  if (sampire) self.data['sampire'] = true;
  // Its numbers.
  const [least, most] = captain ? [105, 130] : [100, 120];
  const skill = (): number => between(least * 10, most * 10) / 10;
  for (const name of FIGHTING) self.setSkill(name, skill());
  if (mind === 'caster') {
    self.setSkill('Magery', skill());
    self.setSkill('Evaluating Intelligence', skill());
  }
  if (self.baseSkill(specialty) < least) self.setSkill(specialty, skill());
  if (sampire) self.setSkill('Necromancy', skill());
  if (sampire || specialty === 'Necromancy') self.setSkill('Spirit Speak', skill());
  // A samurai and a paladin parry as masters.
  if (specialty === 'Bushido' || specialty === 'Chivalry') self.setSkill('Parrying', 120);
  if (specialty === 'Ninjitsu') {
    self.setSkill('Hiding', 100);
    self.setSkill('Stealth', 100);
  }
  self.setRawStat('str', captain ? 250 : between(120, 170));
  self.setRawStat('dex', mind === 'caster' ? (captain ? 150 : 75) : captain ? 200 : 150);
  self.setRawStat('int', mind === 'caster' ? (captain ? 1000 : 1800) : captain ? 5000 : 500);
  self.setMana(self.manaMax);
  self.setStam(self.stamMax);
  const weapon = dressFor(self, specialty, elf, sampire);
  // One who fights with weapons alone, and a paladin, binds its own wounds (a little Healing is
  // all it has), and makes its weapon's moves as creatures with moves of their own do: its first
  // three times in five, its second the rest.
  if (!CASTERS.has(specialty) && specialty !== 'Bushido' && specialty !== 'Ninjitsu') {
    self.data['heals'] = true;
    if (self.baseSkill('Healing') < 20) self.setSkill('Healing', 20);
    const moves = weapon.arms?.weapon?.aos?.abilities;
    if (moves) self.data['weaponMoves'] = [moves[0], moves[0], moves[0], moves[1], moves[1]];
  }
  // A sampire takes the vampire's form a second after it comes.
  if (sampire) self.after(1, () => void (self.dead || self.cast('vampiric embrace')));
  return specialty;
}

/** Binding its own wounds: begun below about four fifths of its health or poisoned, done six and a half seconds later by its Healing and Anatomy. */
function bandage(self: Creature): void {
  if (
    !self.data['heals'] ||
    self.data['healing'] ||
    (self.hits >= self.hitsMax * 0.78 && !self.poisoned)
  )
    return;
  self.data['healing'] = true;
  self.after(6.5, () => {
    delete self.data['healing'];
    if (self.dead) return;
    const healing = self.skill('Healing');
    const anatomy = self.skill('Anatomy');
    self.sound(0x57);
    if (self.poisoned) {
      const chance = (healing - 30) / 50 - (self.poisonLevel ?? 0) * 0.1;
      if (healing >= 60 && anatomy >= 60 && chance > Math.random()) self.cure(self);
      return;
    }
    if ((healing + 10) / 100 <= Math.random()) return;
    const least = anatomy / 10 + healing / 6 + 4;
    const most = anatomy / 8 + healing / 3 + 4 + 10;
    self.heal(Math.trunc(least + Math.random() * (most - least)));
  });
}

/** Dresses and arms one for its specialty; hands back its weapon. */
function dressFor(self: Creature, specialty: Specialty, elf: boolean, sampire: boolean): Thing {
  self.dress(0x1711, LAYER.shoes); // thigh boots
  self.dress(0x1541, LAYER.middleTorso, { hue: between(2, 1001) }); // a body sash
  const caster = CASTERS.has(specialty);
  const arms = WEAPONS[caster ? 'caster' : specialty] ?? WEAPONS['Swordsmanship']!;
  const [graphic, two] = oneOf(elf && arms.elf ? arms.elf : arms.human);
  const weapon = self.dress(graphic, two ? LAYER.twoHanded : LAYER.oneHanded);
  if (sampire) weapon.set('properties', { hitLeechHits: 100 });
  if (specialty === 'Poisoning') {
    weapon.set('poison', 4);
    weapon.set('poisonCharges', 100);
  }
  if (specialty === 'Chivalry') {
    self.dress(oneOf([0x140c, 0x140a, 0x1412]), LAYER.helm, { hue: 1153 });
    self.dress(0x1415, LAYER.innerTorso);
    self.dress(0x1411, LAYER.pants);
    self.dress(0x1414, LAYER.gloves);
    self.dress(0x1413, LAYER.neck);
    self.dress(0x1410, LAYER.arms);
    if (!two) self.dress(0x1b74, LAYER.twoHanded);
  } else if (caster) {
    const colour = specialty === 'Magery' ? hue.blue() : hue.red();
    self.dress(0x1718, LAYER.helm, { hue: colour });
    self.dress(0x1f03, LAYER.outerTorso, { hue: colour });
    self.dress(0x13c6, LAYER.gloves);
  } else if (specialty === 'Bushido') {
    self.dress(0x278a, LAYER.outerLegs); // leather suneate
    self.dress(0x2776, LAYER.helm); // leather jingasa
    self.dress(0x277d, LAYER.innerTorso); // leather do
    self.dress(0x277e, LAYER.arms); // leather hiro sode
    self.dress(0x2796, LAYER.shoes, { hue: hue.nondyed() }); // samurai tabi
  } else if (specialty === 'Ninjitsu') {
    self.dress(0x2797, LAYER.shoes); // ninja tabi
    self.dress(0x2793, LAYER.innerTorso); // leather ninja jacket
    self.dress(0x278e, LAYER.helm); // leather ninja hood
    self.dress(0x2791, LAYER.pants); // leather ninja pants
    self.dress(0x2792, LAYER.gloves); // leather ninja mitts
    // A leather ninja belt of twenty shuriken, with greater poison on them.
    const belt = self.dress(0x2790, LAYER.waist);
    belt.set('uses', 20);
    belt.set('poison', 2);
    belt.set('poisonCharges', 20);
  } else if (specialty === 'Poisoning') {
    self.dress(0x13cc, LAYER.innerTorso);
    self.dress(0x13cb, LAYER.pants);
    self.dress(0x13c6, LAYER.gloves);
    self.dress(0x13c7, LAYER.neck);
  } else {
    self.dress(oneOf([0x140c, 0x140a, 0x1db9, 0x2b6f]), LAYER.helm);
    self.dress(0x13bf, LAYER.innerTorso);
    self.dress(0x13be, LAYER.pants);
    self.dress(0x13eb, LAYER.gloves);
    self.dress(0x13c7, LAYER.neck);
  }
  return weapon;
}

const ENERGY = { energy: 100 } as const;
interface Combat {
  harm(target: Being, amount: number, kinds: Record<string, number>, from?: Being): void;
}

/** A caster's burst: 80 to 90 energy at every player, and player's pet, within four tiles. */
function burst(self: Creature): void {
  self.engine.sparkle({ map: self.map, x: self.x, y: self.y, z: self.z }, 0x36b0, 0x307);
  for (const who of self.nearby(4)) {
    const player = who.isPlayer ? who : who.master?.isPlayer ? who.master : undefined;
    if (!player || who.dead || who.staffRank > 0 || who.is(self)) continue;
    if (self.engine.forbidden('harm', self, who) !== undefined) continue;
    self.engine.harmed(self, who);
    const fight = self.engine.service<Combat>('combat');
    const amount = between(80, 90);
    if (fight) fight.harm(who, amount, ENERGY, self);
    else who.damage(amount, self);
  }
}

function invader(captain: boolean): CreatureScript {
  const damage = captain ? CAPTAIN_DAMAGE : INVADER_DAMAGE;
  return {
    name: captain ? 'an invader captain' : 'an invader',
    bodies: [400, 401],
    hits: captain ? [8000, 12000] : [800, 1250],
    damage: damage.plain,
    str: captain ? 250 : 145,
    dex: 150,
    int: 500,
    stepSeconds: 0.4,
    wrestling: captain ? 117 : 110,
    tactics: captain ? 117 : 110,
    resists: captain
      ? { physical: [20, 30], fire: [20, 30], cold: [20, 30], poison: [20, 30], energy: [20, 30] }
      : { physical: [10, 20], fire: [10, 20], cold: [10, 20], poison: [10, 20], energy: [10, 20] },
    aggroRange: 10,
    notoriety: 'murderer',
    fame: captain ? 48000 : 8000,
    karma: captain ? -48000 : -8000,
    loot: captain
      ? [...lootPack('ultra rich', 2), ...lootPack('super boss')]
      : lootPack('ultra rich', 2),
    abilities: [castsSpells()],
    since: 'hs',
    onSpawn(self) {
      becomeInvader(self, captain);
    },
    onHit(self, _target, dealt) {
      // A blow's harm, by its mind: as a plain warrior's range, laid over its own.
      const mind = (self.data['mind'] as Mind | undefined) ?? 'plain';
      if (mind === 'plain') return undefined;
      const [from, to] = damage.plain;
      const [least, most] = damage[mind];
      const share = Math.max(0, Math.min(1, (dealt - from) / (to - from)));
      return Math.round(least + share * (most - least));
    },
    onThink(self) {
      bandage(self);
      const target = self.fighting;
      if (!target || self.data['mind'] !== 'caster') return;
      if (self.distanceTo(target) > 4 || Math.random() >= 0.1) return;
      const next = Number(self.data['nextBurst'] ?? 0);
      if (self.engine.now() < next) return;
      self.data['nextBurst'] = self.engine.now() + between(30, 60);
      burst(self);
    },
    onDeath(self, _killer, corpse) {
      clothesToCorpse(self, corpse);
    },
  };
}

export default [creature('invader', invader(false)), creature('invader captain', invader(true))];
