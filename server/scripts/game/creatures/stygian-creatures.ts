import { system, type Being } from '@uojs/server/scripting';

/**
 * What Stygian Abyss's creatures do to those who come near them, rather than
 * to those they fight (what they do in a fight is in _stygian-creatures.ts):
 * the Underworld's tangling roots, from Stygian Abyss on (UOGuide: "Teleports
 * attackers, Acid Pool").
 *
 * A player who moves within six tiles of tangling roots is, one time in
 * five, dragged into them (1111641) and held there three to six seconds
 * before untangling (1111642), and not dragged again for fifteen seconds.
 * Whoever stands beside them burns in their acid, 4 every second (1111643).
 * Staff, ghosts and the hidden are left alone.
 */

const KIND = 'tanglingroots';
const REACH = 6;
const CHANCE = 0.2;
const COOLDOWN = 15;

export default system(
  'stygian-creatures',
  ({ engine, onArrive, every, after }) => {
    /** Those dragged in lately, who are not dragged again for a while. */
    const lately = new Set<number>();
    /** Those burning beside the roots, with the roots they burn by. */
    const burning = new Map<number, Being>();

    const rootsNear = (who: Being, range: number): Being[] =>
      who.nearby(range).filter((one) => !one.isPlayer && one.kind === KIND && !one.dead);

    onArrive((who) => {
      if (!who.isPlayer || who.dead || who.isStaff || who.hidden || !engine.era.atLeast('sa'))
        return;
      const roots = rootsNear(who, REACH);
      if (roots.length === 0) return;
      const beside = roots.find((one) => who.distanceTo(one) <= 1);
      if (beside) burning.set(who.serial, beside);
      if (lately.has(who.serial) || Math.random() >= CHANCE) return;
      const root = roots[0]!;
      lately.add(who.serial);
      after(COOLDOWN, () => lately.delete(who.serial));
      if (!engine.teleport(who, { map: root.map, x: root.x, y: root.y, z: root.z })) return;
      who.sound(0x1fe);
      who.tellCliloc(1111641); // You become entangled in the acid drenched roots.
      who.setFrozen(true);
      burning.set(who.serial, root);
      // Let go whatever comes: a wait of the engine's, which a reading of the scripts does not call off.
      engine.later(3 + Math.floor(Math.random() * 4), () => {
        who.setFrozen(false);
        if (!who.gone) who.tellCliloc(1111642); // You manage to untangle yourself.
      });
    });

    every(1, () => {
      for (const [serial, root] of burning) {
        const who = root.engine.beingsNear(root, 1).find((one) => one.serial === serial);
        if (!who || who.dead || root.gone || root.dead || who.distanceTo(root) > 1) {
          burning.delete(serial);
          continue;
        }
        who.damage(4, root);
        who.tellCliloc(1111643); // The acid is damaging you!
      }
    });
  },
  {
    since: 'sa',
    about:
      "The Underworld's tangling roots, from Stygian Abyss on: they drag those who come near into their acid, which burns whoever stands beside them.",
  },
);
