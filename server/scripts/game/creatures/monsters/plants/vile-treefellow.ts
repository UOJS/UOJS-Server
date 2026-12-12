import { creature, lootPack } from '@uojs/server/scripting';

/**
 * A vile treefellow, the ambush of Shadowguard's Orchard, from Time of Legends
 * (game/features/shadowguard/index.ts): each one rises at one of the party. Fights only when it is
 * attacked; each blow it lands holds its target fast for up to two seconds ("The attack has
 * temporarily paralyzed you!"), and it makes Dismounts and Forces of Nature
 * (game/creatures/_creature-moves.ts).
 * No bleeding harms it. It carries 23 to 34 logs.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('vile treefellow', {
  name: 'a vile treefellow',
  bodies: [301],
  hits: [1170, 1320],
  damage: [12, 16],
  str: 1476,
  dex: 426,
  int: 776,
  stepSeconds: 0.4,
  wrestling: 85,
  tactics: 78,
  skills: { 'Resisting Spells': 47.6, Poisoning: 100, 'Detecting Hidden': 42.5, Parrying: 57.5 },
  armor: 24,
  resists: { physical: [2, 2], cold: [5, 5], poison: [3, 3], energy: [2, 2] },
  aggroRange: 0,
  flees: 0.2,
  fleesByChance: true,
  sounds: { idle: 0x1bb, attack: 0x2a0, death: 0x1f },
  bleedImmune: true,
  loot: [...lootPack('rich', 3), { item: 'log', amount: [23, 34] }],
  since: 'tol',
  onHit(_self, target) {
    const seconds = Math.floor(Math.random() * 3);
    if (seconds > 0) target.paralyze(seconds);
    target.effect(0x376a, { speed: 6, duration: 1 });
    target.sound(0x204);
    target.tellCliloc(1060164); // The attack has temporarily paralyzed you!
  },
});
