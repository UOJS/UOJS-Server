import { creature } from '@uojs/server/scripting';
import { declareEncounter, encountersOf } from '@uojs/server/encounters';
import {
  burst,
  disc,
  explosion,
  flamePillar,
  line,
  look,
  pattern,
  ring,
  shockwave,
} from '@uojs/server/fx';

/**
 * An example of the encounter framework (`@uojs/server/encounters`): the
 * Hollow King, a lich lord fought in three phases, who waits for players in
 * the Sunken Crypt (examples/systems/sunken-crypt.ts) and may be spawned
 * anywhere by staff ("[add hollow king").
 *
 * What the framework does for it, and what this file need not:
 * - its phases come as its health falls (a great blow past two goes through
 *   each in turn), each with what happens as it begins;
 * - each ability is used by its own time, only in its phases, only with a
 *   foe in reach; one at a moment;
 * - the abilities that strike an area warn of it first (`ctx.telegraph`):
 *   red sparkles where it will land, then the strike, and harm only to whoever
 *   is still standing there as it lands;
 * - the skeletons it raises are its "adds", gone as it dies or resets;
 * - left alone for fifteen seconds, it is put back whole;
 * - five minutes into the fight it enrages and harms half as much again;
 * - slain, it is told who did how much harm (`credit`), for its reward.
 *
 * Staff watch the fight on the panel's World page (phase, health, foes,
 * who has done most), and try it out: reset it, move it to a phase, have it
 * use an ability ("[encounter phase desperate", "[encounter use soul
 * chains").
 */

/** What its fight keeps: how many times it has raised the dead. */
interface Kept {
  raisings: number;
}

declareEncounter<Kept>({
  name: 'the hollow king',
  range: 16,
  leash: 15,
  data: () => ({ raisings: 0 }),
  phases: [
    {
      name: 'regal',
      until: { health: 0.65 },
    },
    {
      name: 'wrathful',
      until: { health: 0.3 },
      onEnter(ctx) {
        ctx.say('You dare strike a king? Rise, my guard!');
        ctx.add('skeleton', 4);
        ctx.play(shockwave({ range: 4 }));
      },
    },
    {
      name: 'desperate',
      onEnter(ctx) {
        ctx.say('If I fall, I take you with me!');
        ctx.play(flamePillar({ range: 6 }));
      },
    },
  ],
  abilities: [
    {
      // A nova of grave-cold about him: warned of, then struck, at whoever stays.
      name: 'grave nova',
      every: [9, 13],
      first: 5,
      range: 5,
      run(ctx) {
        ctx.telegraph(disc(3), explosion('poison', { range: 3 }), {
          seconds: 1.5,
          onTile(spot) {
            for (const who of ctx.foes(5))
              if (who.x === spot.x && who.y === spot.y)
                ctx.harm(who, ctx.phase === 'desperate' ? 45 : 30, { cold: 50, poison: 50 });
          },
        });
      },
    },
    {
      // A spear of bone along a line toward the nearest foe: step aside.
      name: 'bone spear',
      every: 6,
      first: 3,
      phases: ['wrathful', 'desperate'],
      range: 12,
      run(ctx) {
        const foe = ctx.nearestFoe(12);
        if (!foe) return;
        ctx.telegraph(line(9), pattern(line(9), look(0x36d4, { duration: 12 }), { every: 0.04 }), {
          facing: ctx.facingTo(foe),
          seconds: 1,
          onTile(spot) {
            for (const who of ctx.foes(12))
              if (who.x === spot.x && who.y === spot.y) ctx.harm(who, 35, { physical: 100 });
          },
        });
      },
    },
    {
      // Chains of souls: the one farthest off is pulled to his feet. No warning: it does no harm.
      name: 'soul chains',
      every: [15, 20],
      phases: ['wrathful', 'desperate'],
      range: 14,
      when: (ctx) => ctx.foes(14).some((who) => ctx.self.distanceTo(who) > 4),
      run(ctx) {
        const far = ctx.foes(14).sort((a, b) => ctx.self.distanceTo(b) - ctx.self.distanceTo(a))[0];
        if (!far) return;
        ctx.say(`Come to me, ${far.name}.`);
        ctx.play(pattern(ring(1), look(0x376a, { hue: 0x0480, blend: 'lighten more' })), far);
        ctx.engine.teleport(far, { map: ctx.self.map, x: ctx.self.x + 1, y: ctx.self.y });
      },
    },
    {
      // In his last phase he raises more of his guard, while fewer than six stand.
      name: 'raise the dead',
      every: 20,
      phases: ['desperate'],
      when: (ctx) => ctx.adds().length < 6,
      run(ctx) {
        ctx.data.raisings++;
        ctx.say('Rise again!');
        ctx.play(pattern(burst(2), look(0x3728, { duration: 15 })));
        ctx.add('skeleton', 3);
      },
    },
  ],
  enrage: {
    after: 300,
    harm: 1.5,
    onEnrage: (ctx) => ctx.say('Enough! Your bones are mine!'),
  },
  onStart: (ctx) => ctx.say('Who wakes the Hollow King?'),
  onReset: (ctx) => ctx.say('Cowards. I will wait.'),
  onDeath(ctx, credit) {
    ctx.say('My crown... is... hollow...');
    ctx.play(explosion('energy', { range: 4 }));
    // His reward, by the harm each did: gold, more for more. Nobody who did none is paid.
    for (const one of credit) {
      const who = ctx.self.nearby(30).find((near) => near.serial === one.serial);
      if (!who) continue;
      const gold = Math.round(500 + 4500 * one.share);
      who.give('gold', gold);
      who.tell(
        `You did ${Math.round(one.share * 100)}% of the harm to the Hollow King: ${gold} gold is yours.`,
      );
    }
  },
  file: import.meta.url,
});

export default creature('hollow king', {
  name: 'the Hollow King',
  bodies: [24],
  hue: 0x0482,
  hits: [3000, 3000],
  damage: [18, 26],
  wrestling: 100,
  tactics: 100,
  skills: { Magery: 100, 'Evaluating Intelligence': 100 },
  armor: 60,
  aggroRange: 12,
  // Given its encounter as it comes into the world; the encounters system keeps it over a restart.
  onSpawn(self) {
    encountersOf(self.engine)?.attach(self, 'the hollow king');
  },
});
