import { creature } from '@uojs/server/scripting';

/**
 * A servant of Semidar: one of the enslaved that stand about the succubus
 * queen's lair. It stands where it is put and never moves, fights nobody,
 * cannot be hurt, and is shown "enslaved" after its name. The game gives it a
 * daemon's shape and nothing else: no strength, no skill and nothing to carry.
 * The game names it as the innocent are; here whatever cannot be hurt is
 * named in yellow, as the invulnerable are.
 *
 * No spawn point of the world's raises one; staff may place them.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('servant of semidar', {
  name: 'a servant of Semidar',
  bodies: [38],
  hits: [1, 1],
  damage: [1, 1],
  stepSeconds: 0.4,
  wrestling: 0,
  aggroRange: 0,
  invulnerable: true,
  initialInnocent: true,
  fame: 0,
  karma: 0,
  onSpawn(self) {
    self.data['cantWalk'] = true;
    self.setTitle('enslaved');
  },
});
