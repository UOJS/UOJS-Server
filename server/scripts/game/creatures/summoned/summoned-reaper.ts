import { castsSpells, creature, type Being, type Creature } from '@uojs/server/scripting';

/**
 * A reaper called up by an arcanist's Summon Reaper, a Spellweaving
 * mastery's ability, from Time of Legends on (game/skills/mastery-abilities.ts): it
 * serves its arcanist and never moves from where it stands. Every two
 * seconds, from three seconds after it comes, it harms everyone it may
 * within four tiles with ten to twenty of poison, and gives them away if
 * they were hidden. Ever a murderer to look upon; no poison short of deadly
 * harms it. Its numbers here are a reaper's of a hundred points of skill;
 * the ability raises them by its arcanist's Spellweaving, mastery and
 * focus. Like everything summoned it leaves no body and is never saved.
 *
 * It weaves as an arcanist does (`castsSpells`: Thunderstorm, Essence of
 * Wind, Wildfire, Word of Death, Gift of Renewal, Arcane Empowerment) and
 * now and then its blow is a Whirlwind Attack (game/creatures/_creature-moves.ts).
 */
interface Combat {
  harm(target: Being, amount: number, kinds: Record<string, number>, from?: Being): void;
  canFight(attacker: Being, target: Being | undefined): boolean;
}

const aura = (self: Creature): void => {
  if (self.gone || self.dead) return;
  const fight = self.engine.service<Combat>('combat');
  for (const other of self.engine.beingsNear(
    { map: self.map, x: self.x, y: self.y, z: self.z },
    4,
  )) {
    if (other.is(self) || other.dead || !fight?.canFight(self, other)) continue;
    if (self.master && (other.is(self.master) || other.masterSerial === self.master.serial))
      continue;
    fight.harm(other, 10 + Math.floor(Math.random() * 11), { poison: 100 }, self);
    other.reveal();
  }
  self.effect(0x3709, { speed: 20, duration: 1 });
  self.after(2, () => aura(self));
};

export default creature('summoned reaper', {
  name: 'a reaper',
  since: 'tol',
  bodies: [47],
  hits: [450, 450],
  damage: [16, 20],
  str: 475,
  dex: 130,
  int: 247,
  // It never moves.
  stepSeconds: 86_400,
  wrestling: 100,
  tactics: 100,
  anatomy: 100,
  skills: { Spellweaving: 100, 'Resisting Spells': 100 },
  resists: {
    physical: [70, 70],
    fire: [15, 15],
    cold: [18, 18],
    poison: [100, 100],
    energy: [69, 69],
  },
  damageTypes: { physical: 80, poison: 20 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 3,
  bleedImmune: true,
  notoriety: 'murderer',
  sound: 442,
  abilities: [castsSpells()],
  onSpawn(self) {
    self.after(3, () => aura(self));
  },
});
