import { creature, castsSpells, lootPack, type Being, type Creature } from '@uojs/server/scripting';
import { harm, roll } from '../../_tokuno-creatures.ts';

/**
 * A meer mage. Fights only when it is attacked, casts spells, sends back what is summoned against it.
 * No poison up to lethal harms it. It rummages through corpses.
 * It is named as the innocent are, and may be fought with no crime in it.
 * In a fight, every twenty to thirty seconds, at a foe within twelve tiles
 * (the master of a pet it fights, if the master is as near): one time in ten
 * it calls five enraged creatures of the forest about them (a rabbit, a hind,
 * a great hart, a black bear and an eagle: game/creatures/summoned/enraged-creatures.ts);
 * otherwise, on a player, a plague of insects that stings for 30 to 40 (20 to
 * 30 before Age of Shadows) every seven seconds until they die or hold a lit torch.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
const LIT_TORCH = 0x0a12;
const ENRAGED: readonly (readonly [kind: string, dx: number, dy: number])[] = [
  ['enraged rabbit', -4, -6],
  ['enraged hind', 4, -6],
  ['enraged hart', 0, -8],
  ['enraged black bear', -5, 5],
  ['enraged eagle', 5, 5],
];

const holdsLitTorch = (who: Being): boolean =>
  who.worn().some(({ thing }) => thing.graphic === LIT_TORCH);

/**
 * Whether a swarm is on someone: marked so, with the game's clock at its last sting kept beside
 * the mark, so that one a restart cut off (its wait not kept) is over once no sting has come for
 * ten seconds.
 */
const SWARMED = 'meerInsects';
const STUNG_AT = 'meerInsectsAt';
const swarmed = (who: Being): boolean =>
  who.data[SWARMED] === true && who.engine.now() - Number(who.data[STUNG_AT] ?? -Infinity) < 10;
const swarm = (who: Being): void => {
  who.data[SWARMED] = true;
  who.data[STUNG_AT] = who.engine.now();
};
const unswarm = (who: Being): void => {
  delete who.data[SWARMED];
  delete who.data[STUNG_AT];
};

/** One sting of the swarm, and the next seven seconds on, until its victim dies, leaves or lights a torch. */
function sting(self: Creature, victim: Being, count: number): void {
  if (victim.gone || victim.dead) return unswarm(victim);
  if (holdsLitTorch(victim)) {
    unswarm(victim);
    victim.emote('The open flame begins to scatter the swarm of insects');
    return;
  }
  swarm(victim);
  if (count % 4 === 0) victim.emote('The swarm of insects bites and stings your flesh!');
  victim.effect(0x091c, { speed: 10, duration: 180 });
  victim.sound(0x00e);
  victim.sound(0x1bc);
  harm(self, victim, roll(30, 40) - (self.engine.era.atLeast('aos') ? 0 : 10), { physical: 100 });
  self.engine.later(7, () => sting(self, victim, count + 1));
}

function meerMageThink(self: Creature): void {
  let foe = self.fighting;
  if (!foe || self.dead || foe.dead || foe.map !== self.map || self.distanceTo(foe) > 12) return;
  if (swarmed(foe)) return;
  const now = self.engine.now();
  if (now < Number(self.data['nextCalling'] ?? 0)) return;
  self.data['nextCalling'] = now + roll(20, 30);
  const master = foe.master;
  if (master && !master.dead && master.map === self.map && self.distanceTo(master) <= 12) {
    if (!swarmed(master)) {
      foe = master;
      self.attack(foe);
    }
  }
  if (Math.random() < 0.1) {
    for (const [kind, dx, dy] of ENRAGED) {
      const [beast] = self.spawn(kind, {
        at: { x: foe.x + dx, y: foe.y + dy, z: foe.z, map: foe.map },
        passing: true,
      });
      beast?.attack(foe);
    }
    self.sayCliloc(1071932); // Creatures of the forest, I call to thee!  Aid me in the fight against all that is evil!
  } else if (foe.isPlayer) {
    self.say('I call a plague of insects to sting your flesh!');
    swarm(foe);
    const victim = foe;
    self.engine.later(0.5, () => sting(self, victim, 0));
  }
}

export default creature('meer mage', {
  name: 'a meer mage',
  bodies: [770],
  hits: [103, 120],
  damage: [24, 26],
  str: 186,
  dex: 136,
  int: 291,
  stepSeconds: 0.4,
  wrestling: 70,
  tactics: 80,
  skills: {
    'Evaluating Intelligence': 100,
    Magery: 75.1,
    Meditation: 90.1,
    'Resisting Spells': 90.1,
    Spellweaving: 75.1,
  },
  armor: 16,
  resists: {
    physical: [45, 55],
    fire: [15, 25],
    cold: [50, 50],
    poison: [25, 35],
    energy: [25, 35],
  },
  aggroRange: 0,
  flees: 0.2,
  fleesByChance: true,
  notoriety: 'innocent',
  initialInnocent: true,
  rummages: true,
  poisonImmune: 4,
  sounds: { attack: 0x75, hurt: 0x14d, death: 0x314 },
  dispels: true,
  abilities: [castsSpells()],
  loot: [...lootPack('filthy rich'), ...lootPack('medium scrolls', 2)],
  onSpawn(self) {
    self.data['nextCalling'] = self.engine.now() + roll(2, 5);
  },
  onThink: meerMageThink,
  // The juka and meer came with Lord Blackthorn's Revenge (2002): the scenario that heralded it, then the expansion.
  since: 'lbr',
});
