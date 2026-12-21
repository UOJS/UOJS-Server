import { creature, lootPack, type Being, type Creature } from '@uojs/server/scripting';
import { harm, roll } from '../../_tokuno-creatures.ts';
import { library } from '../../_monster-abilities.ts';
import { buffIcons } from '../../../combat/_buff-icons.ts';

/**
 * A fan dancer, of Tokuno's dojos, from Samurai Empire on. Goes for people
 * on sight; it cannot be calmed (game/skills/_barding.ts). It carries a
 * tessen, which falls with it, and one in fifty some origami paper.
 *
 * What a fan dancer does beyond its blows:
 *
 * - Fan Throw: struck by a blow or harmed by a spell from further than a
 *   tile away, eight times in ten it throws its fan back, 50 to 65 harm,
 *   all physical (told it by the creature-reactions system);
 * - Fanning Fire: one blow in twenty it lands fans its foe with fire, a
 *   tenth of their fire resistance taken from it for ten seconds (1070833,
 *   1070834 when it returns; the client's Fan Dancer Fire icon meanwhile),
 *   never twice at once;
 * - Repel: struck, one time in ten, half the harm turned back and none
 *   taken (1070844; game/creatures/creature-abilities.ts).
 *
 * What is left out: the bonsai seed a third of them carry, a seed this
 * server's plants do not have.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */

const TESSEN = 0x27a3;
const FANNED = 'fanning fire';

/** Fan Throw: its fan thrown back at one who struck it from afar. */
function fanThrow(self: Creature, attacker: Being): void {
  if (attacker.dead || attacker.map !== self.map || self.distanceTo(attacker) <= 1) return;
  if (Math.random() >= 0.8) return;
  self.shoot(attacker, TESSEN, { speed: 10 });
  harm(self, attacker, roll(50, 65), { physical: 100 });
}

export default creature('fan dancer', {
  name: 'a fan dancer',
  bodies: [247],
  hits: [351, 430],
  damage: [12, 17],
  str: 338,
  dex: 228,
  int: 23,
  stepSeconds: 0.4,
  wrestling: 90,
  tactics: 90,
  anatomy: 90,
  skills: { 'Resisting Spells': 105.1 },
  resists: {
    physical: [40, 60],
    fire: [50, 70],
    cold: [50, 70],
    poison: [50, 70],
    energy: [40, 60],
  },
  damageTypes: { physical: 70, fire: 10, cold: 10, poison: 10 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  sound: 882,
  since: 'se',
  abilities: [library('Repel')],
  loot: [
    ...lootPack('filthy rich'),
    ...lootPack('rich'),
    ...lootPack('gems', 2),
    { item: TESSEN },
    { item: 0x2830, chance: 0.02 }, // origami paper
  ],
  onSpawn(self) {
    self.dress(TESSEN, 2);
  },
  onOrder(self, what, about) {
    if (about && (what === 'got melee attack' || what === 'damaged by spell'))
      fanThrow(self, about);
  },
  onHit(self, target) {
    if (target.resistMod(FANNED) || Math.random() >= 0.05) return;
    target.tellCliloc(1070833); // The creature fans you with fire, reducing your resistance to fire attacks.
    const lost = Math.trunc(target.resists.fire / 10);
    target.setResistMod(FANNED, { fire: -lost });
    self.engine.glow(target, 0x37b9, 10, 30, 0x208);
    // The client's Fan Dancer Fire icon, from High Seas on: the fire resistance taken, counting down.
    buffIcons(target)?.show(target, 'fan dancer fire', { seconds: 10, args: [lost] });
    self.engine.later(10, () => {
      if (target.gone || !target.resistMod(FANNED)) return;
      target.setResistMod(FANNED, undefined);
      buffIcons(target)?.hide(target, 'fan dancer fire');
      target.tellCliloc(1070834); // Your resistance to fire attacks has returned.
    });
  },
});
