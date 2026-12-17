import { system, type Being, type Thing } from '@uojs/server/scripting';
import { SA_BOSS_ARTIFACTS } from '../items/sa-artifacts.ts';

/**
 * Stygian Abyss's bosses' artifacts, from that expansion on: the Stygian
 * Dragon's, Medusa's and the Slasher of Veils' (game/items/sa-artifacts.ts),
 * and Navrey Night-Eyes's.
 *
 * As one of the three dies, one time in twenty one of its own artifacts is
 * made, else one time in ten one of those it shares with the others; Navrey,
 * one time in forty, one of its two. It goes to one who fought it, chosen by
 * the harm each did it (a pet's counted as its master's): of the players who
 * harmed it, those alive, on its map within thirty-two tiles of where it fell,
 * with room in their pack for it. Nobody who qualifies, and none is made.
 * (The game's own scripts make the list of those who qualify and then draw
 * from everyone who harmed it, dead or far away; and one who did all the harm
 * can miss the draw by one.) It goes into their pack: "For your valor in
 * combating the fallen beast, a special artifact has been bestowed on you."
 *
 * Navrey's body holds a scroll of transcendence of three whole points in a
 * skill, one time in ten (game/features/champion-spawns/items.ts).
 *
 * Each artifact given is told as `sa.artifact` on the event stream. Offered as
 * "sa-bosses": `died(boss, corpse)` (each boss's script calls it), `status()`.
 */

const OWN_CHANCE = 0.05;
const SHARED_CHANCE = 0.1;
const NAVREY_CHANCE = 0.025;
const SCROLL_CHANCE = 0.1;
const SCROLL_POINTS = 3;
const REACH = 32;
const bare = (kind: string): string => kind.toLowerCase().replace(/[^a-z]/g, '');

export interface SaBosses {
  died(boss: Being, corpse: Thing | undefined): void;
  /** Who may be given an artifact from a boss that has just fallen, and how much harm each did it. */
  eligible(boss: Being, kind: string): { who: Being; harm: number }[];
  status(): Record<string, unknown>;
}

export default system(
  'sa-bosses',
  ({ engine, shard, provide, use, onHurt, onDeath }) => {
    /** The harm each player has done a boss, by the player's serial: kept with the boss, so that a restart forgets none of it. */
    const HARM = 'harm by players';
    /** A boss's hit points when last hurt: what the blow that kills it takes. */
    const LAST_HITS = 'hits when last hurt';
    const harmOf = (boss: Being): Record<string, number> =>
      (boss.data[HARM] as Record<string, number> | undefined) ?? {};
    const given = new Map<string, number>();

    function noteHarm(who: Being, by: Being | undefined, amount: number): void {
      if (who.isPlayer || !SA_BOSS_ARTIFACTS[bare(who.kind)] || amount <= 0) return;
      const player = by?.isPlayer ? by : by?.master?.isPlayer ? by.master : undefined;
      if (!player) return;
      const kept = { ...harmOf(who) };
      kept[player.serial] = (kept[player.serial] ?? 0) + amount;
      who.data[HARM] = kept;
    }
    onHurt((who, by, amount) => {
      noteHarm(who, by, amount);
      if (!who.isPlayer && SA_BOSS_ARTIFACTS[bare(who.kind)]) who.data[LAST_HITS] = who.hits;
    });
    // The blow that kills a boss is harm done too: what it had left when last hurt. Told of the
    // death before the boss's own script deals its artifacts (died).
    onDeath((victim, killer) => {
      const left = victim.data[LAST_HITS];
      noteHarm(
        victim,
        killer,
        use<{ killingBlow(victim: Being): number | undefined }>('combat')?.killingBlow(victim) ??
          (typeof left === 'number' ? left : victim.hitsMax),
      );
    });

    function eligible(boss: Being, kind: string): { who: Being; harm: number }[] {
      const graphic = engine.named(kind)?.graphic ?? 0;
      return Object.entries(harmOf(boss)).flatMap(([serial, harm]) => {
        const who = shard.being(Number(serial));
        if (!who?.isPlayer || who.dead || who.map !== boss.map || who.distanceTo(boss) > REACH)
          return [];
        if (!who.pack?.fits(graphic, 1)) return [];
        return [{ who, harm }];
      });
    }

    function award(boss: Being, kind: string): void {
      const pool = eligible(boss, kind);
      const total = pool.reduce((sum, one) => sum + one.harm, 0);
      if (total <= 0) return;
      let roll = Math.random() * total;
      const to = pool.find((one) => (roll -= one.harm) < 0)?.who ?? pool[pool.length - 1]!.who;
      const made = to.pack?.add(kind, 1);
      if (!made) return;
      to.sound(0x5b4);
      to.tellCliloc(1062317); // For your valor in combating the fallen beast, a special artifact has been bestowed on you.
      given.set(kind, (given.get(kind) ?? 0) + 1);
      engine.announce('sa.artifact', { ...engine.describe(to), artifact: kind, boss: boss.kind });
    }

    function died(boss: Being, corpse: Thing | undefined): void {
      const kind = bare(boss.kind);
      const lists = SA_BOSS_ARTIFACTS[kind];
      if (lists && !boss.summoned) {
        const roll = Math.random();
        const own = kind === 'navrey' ? NAVREY_CHANCE : OWN_CHANCE;
        const pick = (list: readonly string[]): string | undefined =>
          list[Math.floor(Math.random() * list.length)];
        const artifact =
          roll < own
            ? pick(lists.own)
            : kind !== 'navrey' && roll < own + SHARED_CHANCE
              ? pick(lists.shared)
              : undefined;
        if (artifact) award(boss, artifact);
      }
      if (kind === 'navrey' && corpse && Math.random() < SCROLL_CHANCE) {
        const skills = engine.skillNames();
        const scroll = corpse.add('scroll of transcendence');
        scroll?.set('skill', skills[Math.floor(Math.random() * skills.length)]);
        scroll?.set('value', SCROLL_POINTS);
      }
      delete boss.data[HARM];
      delete boss.data[LAST_HITS];
    }

    provide('sa-bosses', {
      died,
      eligible,
      status: () => ({
        bosses: Object.entries(SA_BOSS_ARTIFACTS).map(([boss, lists]) => ({
          boss,
          own: [...lists.own],
          shared: [...lists.shared],
        })),
        given: Object.fromEntries(given),
      }),
    } satisfies SaBosses);
  },
  {
    about:
      "Stygian Abyss's bosses' artifacts: the Stygian Dragon's, Medusa's, the Slasher of Veils' and Navrey's, to one who fought it, by the harm they did; and Navrey's scroll of transcendence.",
    since: 'sa',
  },
);
