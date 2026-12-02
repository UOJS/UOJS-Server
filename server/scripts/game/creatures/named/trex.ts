import { creature, lootPack } from '@uojs/server/scripting';
import { tailSwipe } from '../_stygian-creatures.ts';

/**
 * The Tyrannosaurus Rex of the dinosaur plains, from Time of Legends: the
 * Sakkhra's Great Hunt (Publish 92, features/valley-of-one/index.ts). Goes for
 * people on sight, sends back what is summoned against it; no poison up to
 * lethal harms it. Its tail swipe stuns or confuses (game/creatures/_stygian-creatures.ts)
 * and its move is Armor Ignore (game/creatures/_creature-moves.ts).
 *
 * Its freezing "panic" attack, "similar to Slasher of Veils": every
 * forty-five to sixty seconds of a fight, the ground cracks with ice from it
 * out to ten tiles in each of the four ways (the Valley of One's system lays
 * it): whoever of the players' side is on it, or steps on it, is frozen five
 * to ten seconds, and becomes its foe.
 *
 * "The Tyrannosaurus Rex is now amphibious and can walk across the streams
 * in Eodon", and "leashed to its spawn location" (Publish 92): it stays
 * within its spawn's range. Publish 92 lowered its hit points by a number it
 * does not give: the reference server's 15,000 are kept.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('trex', {
  name: 'Tyrannosaurus Rex',
  bodies: [1400],
  hits: [15000, 15000],
  damage: [33, 55],
  str: 600,
  dex: 600,
  int: 140,
  stepSeconds: 0.2,
  wrestling: 140,
  tactics: 120,
  anatomy: 100,
  skills: { 'Resisting Spells': 145, Poisoning: 65, Parrying: 100 },
  resists: {
    physical: [80, 90],
    fire: [60, 80],
    cold: [60, 70],
    poison: [80, 100],
    energy: [60, 70],
  },
  aggroRange: 10,
  poisonImmune: 4,
  fame: 24000,
  karma: -24000,
  treasureLevel: 6,
  sound: 362,
  dispels: true,
  abilities: [tailSwipe()],
  loot: [...lootPack('super boss', 2)],
  since: 'tol',
  onThink(self) {
    if (!self.target || self.target.dead) return;
    const now = self.engine.now();
    if (now < Number(self.data['nextFreeze'] ?? 0)) return;
    self.data['nextFreeze'] = now + 45 + Math.floor(Math.random() * 16);
    self.engine.service<{ crack(rex: unknown): void }>('valley-of-one')?.crack(self);
  },
});
