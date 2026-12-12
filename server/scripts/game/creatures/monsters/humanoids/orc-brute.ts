import { creature, lootPack } from '@uojs/server/scripting';
import { roll } from '../../_tokuno-creatures.ts';

/**
 * An orc brute. Goes for people on sight, sends back what is summoned against it.
 * No poison up to lethal harms it. Its body yields 2 meat. It rummages through corpses.
 * One time in five that a wild one is hurt, an orcish lord comes up beside
 * whoever hurt it and goes for them, while fewer than ten orcish lords are
 * within ten tiles: lords that leave no body and give nothing for their fall
 * (game/creatures/summoned/spawned-orcish-lord.ts).
 * It carries 25 shadow iron ore and ten iron ingots, and one in twenty an orcish kin mask.
 * From Age of Shadows one in five carries a bola ball, and from High Seas each carries yeast.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('orc brute', {
  name: 'an orc brute',
  bodies: [189],
  hits: [476, 552],
  damage: [20, 25],
  str: 856,
  dex: 71,
  int: 58,
  stepSeconds: 0.4,
  wrestling: 95,
  tactics: 95,
  skills: { 'Mace Fighting': 95.1, 'Resisting Spells': 132.6 },
  armor: 50,
  resists: {
    physical: [45, 55],
    fire: [40, 50],
    cold: [25, 35],
    poison: [25, 35],
    energy: [25, 35],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  rummages: true,
  poisonImmune: 4,
  carves: { meat: 2 },
  sound: 1114,
  dispels: true,
  loot: [
    ...lootPack('filthy rich'),
    ...lootPack('rich'),
    { item: 'shadow iron ore', amount: 25 },
    { item: 'iron ingot', amount: 10 },
    { item: 'orcish kin mask', chance: 0.05 },
    { item: 'bola ball', chance: 0.2, since: 'aos' },
    { item: 'yeast', since: 'hs' },
  ],
  onHurt(self, by) {
    if (!by || by.is(self) || by.gone || by.dead || self.dead) return;
    if (self.masterSerial !== undefined || self.summoned || Math.random() > 0.2) return;
    const lords = self
      .nearby(10)
      .filter(
        (one) => !one.dead && (one.kind === 'orcishlord' || one.kind === 'spawnedorcishlord'),
      );
    if (lords.length >= 10) return;
    const at = { x: by.x + roll(-1, 1), y: by.y + roll(-1, 1), z: by.z, map: by.map };
    const [lord] = self.spawn('spawned orcish lord', { at, passing: true });
    lord?.attack(by);
  },
});
