import { system, type Being, type Creature, type Thing } from '@uojs/server/scripting';
import { dressArtifact } from '../../items/_artifacts.ts';
import { HARROWER_LOOT } from './_artifacts.ts';

/**
 * The Harrower, raised with the champion spawns ([champions): its platform in the star room of
 * Felucca.
 *
 * Each of the six braziers about the platform takes the skull of its
 * champion (Power, Enlightenment, Venom, Pain, Greed, Death) from whoever
 * holds it. With all six in, the skulls are consumed in lightning and the
 * Harrower rises in one of Felucca's dungeons; a dark moongate on the
 * platform leads to that dungeon's entrance. Only one is ever about. It and
 * its tentacles are kept through a restart, the fight going on where it
 * stood; one gone from the world without dying (removed by staff) rises
 * again where it rose, in its first form.
 *
 * In a fight it draws a player within sixteen tiles to its side, one time
 * in four every five seconds. Its first death is no death: it rises in its
 * true form ("Behold my true form!"), with nine tentacles about it that drain
 * fourteen to thirty from everyone near every five seconds to heal
 * themselves and it. Truly dead: sixteen scrolls raising the stat cap to 230
 * to 250, dealt among those who fought it; seventy-five piles of 5,000 to
 * 10,000 gold about it; its tentacles die with it; and its gate closes.
 * From Mondain's Legacy on, three times in ten it leaves an artifact with
 * one of the living who fought it and stands within thirty-two tiles: one
 * time in twenty the Acid-Proof Robe, one in ten the Robe of Britannia
 * "Ari", and for the rest an evil idol or a skull pole to set in a house.
 * Its first death gives no awards of any kind.
 *
 * Offered as "harrower".
 */

const FELUCCA = 0;
const PLATFORM = { map: FELUCCA, x: 5140, y: 1761, z: 1 };
/** The braziers about the platform, by skull: where each stands from the platform's centre. */
const BRAZIERS: readonly (readonly [skull: string, dx: number, dy: number])[] = [
  ['Power', 0, -1],
  ['Enlightenment', 1, -1],
  ['Venom', -1, 0],
  ['Pain', 1, 0],
  ['Greed', -1, 1],
  ['Death', 0, 1],
];
/** Where it may rise, and the dungeon entrance its gate leads to. */
const LAIRS: readonly (readonly [
  x: number,
  y: number,
  z: number,
  to: readonly [number, number, number],
])[] = [
  [5242, 945, -40, [1176, 2638, 0]],
  [5225, 798, 0, [1176, 2638, 0]], // Destard
  [5556, 886, 30, [1298, 1080, 0]], // Despise
  [5187, 615, 0, [4111, 432, 5]],
  [5319, 583, 0, [4111, 432, 5]], // Deceit
  [5713, 1334, -1, [2923, 3407, 8]],
  [5860, 1460, -2, [2923, 3407, 8]], // Fire
  [5328, 1620, 0, [5451, 3143, -60]], // Terathan Keep
  [5690, 538, 0, [2042, 224, 14]], // Wrong
  [5609, 195, 0, [514, 1561, 0]],
  [5475, 187, 0, [514, 1561, 0]], // Shame
  [6085, 179, 0, [4721, 3822, 0]],
  [6084, 66, 0, [4721, 3822, 0]], // Hythloth
  [5579, 1858, 0, [2499, 919, 0]], // Covetous
];
const random = (n: number): number => Math.floor(Math.random() * n);
const between = (low: number, high: number): number => low + random(high - low + 1);

interface State {
  braziers: { serial: number; skull: string; holds?: number }[];
  fixtures: number[];
  harrower?: number;
  /** The start of the shard it and its tentacles were made in (`engine.run`): they are kept through a restart, but serials kept from a start before creatures were kept are no longer theirs. */
  run?: number;
  /** Which of the lairs it rose in. */
  lair?: number;
  tentacles: number[];
  gate?: number;
}

export default system(
  'harrower',
  ({ engine, shard, store, provide, use, every, after, onDeath }) => {
    const state = (): State | undefined => store.get<State>('state');
    const save = (s: State): void => store.set('state', s);
    /** The Harrower, in either form, by the serial kept: only if that is still it. */
    const standing = (s: State | undefined): Creature | undefined =>
      shard.creature(s?.harrower, ['harrower', 'trueharrower'], s?.run);
    /** One of its tentacles by a kept serial, likewise. */
    const tentacleOf = (s: State, serial: number): Creature | undefined =>
      shard.creature(serial, 'harrowertentacles', s.run);

    /** The platform, its braziers and the skull at its heart: raised with the champion spawns. */
    function generate(): number {
      if (state()) return 0;
      const fixtures: number[] = [];
      const put = (
        what: string | number,
        dx: number,
        dy: number,
        dz: number,
        hue = 0,
        name?: string,
      ): Thing | undefined => {
        const spot = { map: FELUCCA, x: PLATFORM.x + dx, y: PLATFORM.y + dy, z: PLATFORM.z + dz };
        const thing = shard.create(what, spot);
        if (!thing) return undefined;
        thing.place(spot);
        thing.setFixed(true);
        if (hue) thing.setHue(hue);
        if (name) thing.rename(name);
        fixtures.push(thing.serial);
        return thing;
      };
      for (let dx = -1; dx <= 1; dx++)
        for (let dy = -1; dy <= 1; dy++)
          put(dx === -1 && dy === -1 ? 0x071a : dx === 1 && dy === 1 ? 0x071b : 0x0709, dx, dy, -1);
      put(0x20d2, 0, 0, 5, 0x482, 'a skull of the champions');
      const braziers: State['braziers'] = [];
      for (const [skull, dx, dy] of BRAZIERS) {
        put(0x050f, dx, dy, 4);
        const brazier = put('champion skull brazier', dx, dy, 5, 0x455, `a brazier of ${skull}`);
        if (brazier) braziers.push({ serial: brazier.serial, skull });
      }
      save({ braziers, fixtures, tentacles: [] });
      return fixtures.length;
    }

    function remove(): number {
      const s = state();
      if (!s) return 0;
      for (const serial of [
        ...s.fixtures,
        ...s.braziers.flatMap((b) => (b.holds ? [b.holds] : [])),
        ...(s.gate ? [s.gate] : []),
      ])
        shard.thing(serial)?.remove();
      for (const being of [standing(s), ...s.tentacles.map((serial) => tentacleOf(s, serial))])
        if (being) engine.remove(being);
      store.delete('state');
      return s.fixtures.length;
    }

    function useBrazier(brazier: Thing, by: Being): void {
      const s = state();
      const entry = s?.braziers.find((b) => b.serial === brazier.serial);
      if (!s || !entry) return;
      if (!brazier.spot || by.distanceTo(brazier.spot) > 3) return by.tellCliloc(500446); // That is too far away.
      if (standing(s)) return by.tell('The harrower has already been spawned.');
      if (entry.holds !== undefined && shard.thing(entry.holds)) return by.tellCliloc(1049487); // I already have my champions awakening skull!
      by.tellCliloc(1049485); // What would you like to sacrifice?
      by.pickThen(
        (picked) => {
          const skull = picked?.thing;
          const now = state();
          const here = now?.braziers.find((b) => b.serial === brazier.serial);
          if (!now || !here) return;
          if (!skull || skull.kind !== 'champion skull' || skull.data['skull'] !== here.skull)
            return by.tellCliloc(1049488); // That is not my champions awakening skull!
          if (!skull.holder?.is(by)) return by.tellCliloc(1049486); // You can only sacrifice items that are in your backpack!
          const spot = brazier.spot!;
          skull.place({ map: FELUCCA, x: spot.x, y: spot.y, z: (spot.z ?? 0) + 6 });
          skull.setFixed(true);
          save({
            ...now,
            braziers: now.braziers.map((b) =>
              b.serial === brazier.serial ? { ...b, holds: skull.serial } : b,
            ),
          });
          check();
        },
        undefined,
        { ground: false },
      );
    }

    /** All six skulls in: the Harrower rises, and its gate opens on the platform. */
    function check(): void {
      const s = state();
      if (!s || standing(s)) return;
      if (!s.braziers.every((b) => b.holds !== undefined && shard.thing(b.holds))) return;
      for (const b of s.braziers) {
        const brazier = shard.thing(b.serial);
        if (brazier?.spot) engine.sparkle({ map: FELUCCA, ...brazier.spot }, 0x2a4e, 0x29);
        shard.thing(b.holds!)?.remove();
      }
      const lair = random(LAIRS.length);
      const [x, y, z, to] = LAIRS[lair]!;
      const harrower = engine.makeCreature('harrower', { map: FELUCCA, x, y, z }, 18);
      if (harrower) firstForm(harrower);
      if (s.gate) shard.thing(s.gate)?.remove();
      const gate = shard.create('harrower gate', { ...PLATFORM, z: PLATFORM.z + 6 });
      gate?.setFixed(true);
      gate?.set('to', { map: FELUCCA, x: to[0], y: to[1], z: to[2] });
      save({
        ...s,
        braziers: s.braziers.map(({ serial, skull }) => ({ serial, skull })),
        harrower: harrower?.serial,
        run: engine.run,
        lair,
        tentacles: [],
        gate: gate?.serial,
      });
      engine.announce('harrower.risen', { x, y, z });
    }

    // ---- its fight --------------------------------------------------------------------

    /** Its first form, whose death is a change of form and gives nothing. */
    function firstForm(harrower: Creature): void {
      harrower.data['harrowerForm'] = 'first';
      harrower.setNoKillAwards(true);
    }

    function think(self: Creature): void {
      if (!self.target || !self.ready('pull', 5)) return;
      if (random(4) !== 0) return;
      const near = self.prey(16).filter((who) => engine.forbidden('harm', self, who) === undefined);
      const who = near[random(near.length)];
      if (!who) return;
      engine.sparkle({ map: who.map, x: who.x, y: who.y, z: who.z }, 0x3728, 0x1fe);
      engine.teleport(who, { map: self.map, x: self.x + 1, y: self.y, z: self.z });
      engine.sparkle({ map: self.map, x: self.x + 1, y: self.y, z: self.z }, 0x3728, 0x1fe);
      self.attack(who);
    }

    /** Its first death is none: it rises where it fell in its true form, its tentacles about it, and leaves no body. */
    function morph(self: Being): void {
      const s = state();
      const at = { map: self.map, x: self.x, y: self.y, z: self.z };
      for (const thing of shard.thingsAt(at)) if (thing.graphic === 0x2006) thing.remove();
      const risen = engine.makeCreature('trueharrower', at, 18);
      if (!risen) return;
      risen.data['harrowerForm'] = 'true';
      risen.say('Behold my true form!');
      const tentacles: number[] = [];
      for (let i = 0; i < 9; i++) {
        const angle = (i * 40 * Math.PI) / 180;
        const spot = {
          map: at.map,
          x: at.x + Math.round(Math.cos(angle) * 10),
          y: at.y + Math.round(Math.sin(angle) * 10),
        };
        const z = engine.standableZ(spot);
        if (z === undefined) continue;
        const tentacle = engine.makeCreature('harrowertentacles', { ...spot, z }, 0);
        if (tentacle) tentacles.push(tentacle.serial);
      }
      if (s) save({ ...s, harrower: risen.serial, run: engine.run, tentacles });
    }

    /** It is gone from the world without dying: it rises again in its lair, in its first form; where that cannot be, its gate closes. */
    function gone(s: State): void {
      for (const serial of s.tentacles) {
        const tentacle = tentacleOf(s, serial);
        if (tentacle && !tentacle.dead) engine.remove(tentacle);
      }
      const lair = s.lair !== undefined ? LAIRS[s.lair] : undefined;
      const risen = lair
        ? engine.makeCreature('harrower', { map: FELUCCA, x: lair[0], y: lair[1], z: lair[2] }, 18)
        : undefined;
      if (risen) {
        firstForm(risen);
        return save({ ...s, harrower: risen.serial, run: engine.run, tentacles: [] });
      }
      if (s.gate) shard.thing(s.gate)?.remove();
      save({ ...s, harrower: undefined, lair: undefined, tentacles: [], gate: undefined });
    }

    // Every five seconds each tentacle drains those about it, healing itself and the Harrower.
    every(5, () => {
      const s = state();
      if (!s?.harrower) return;
      const master = standing(s);
      if (!master) return gone(s);
      for (const serial of s.tentacles) {
        const tentacle = tentacleOf(s, serial);
        if (!tentacle || tentacle.dead) continue;
        for (const who of engine.beingsNear(tentacle, 9)) {
          if (who.dead || who.is(tentacle) || !(who.isPlayer || who.master || who.summoned))
            continue;
          if (engine.forbidden('harm', tentacle, who) !== undefined) continue;
          const drained = between(14, 30);
          engine.glow(who, 0x374a, 1, 15, 0x1f1);
          who.damage(drained, tentacle);
          tentacle.heal(drained);
          master?.heal(drained);
        }
      }
    });

    // ---- its true death ----------------------------------------------------------------

    onDeath((victim, killer) => {
      if (victim.serial === state()?.harrower && victim.data['harrowerForm'] === 'first')
        return morph(victim);
      died(victim, killer);
    });

    function died(victim: Being, killer: Being | undefined): void {
      const s = state();
      if (!s || victim.serial !== s.harrower || victim.data['harrowerForm'] !== 'true') return;
      // Whoever earned a right to it by the harm they did (a pet's is its master's), whichever of the two struck first.
      const fought = new Set<number>(
        use<{ lootingRights(victim: Being): number[] }>('corpses')?.lootingRights(victim) ?? [],
      );
      const last = killer?.master ?? killer;
      if (last?.isPlayer) fought.add(last.serial);
      // The scrolls and the title go to all who fought, the fallen too, into their packs.
      const players = shard
        .players()
        .filter((who) => fought.has(who.serial))
        .sort(() => Math.random() - 0.5);
      for (let i = 0; i < 16 && players.length > 0; i++) {
        const to = players[i % players.length]!;
        const roll = Math.random();
        const value =
          225 + (roll < 0.1 ? 25 : roll < 0.25 ? 20 : roll < 0.45 ? 15 : roll < 0.7 ? 10 : 5);
        const scroll = to.give('stat cap scroll', 1) ?? to.drop('stat cap scroll', 1);
        scroll?.set('value', value);
        scroll?.rename(`a scroll of power (+${value - 225} Maximum Stats)`);
        to.tellCliloc(1049524); // You have received a scroll of power!
        // Whoever protects them by Justice may be dealt one too (game/social/virtues.ts).
        for (const protector of use<{ justiceBonus(who: Being): Being[] }>('virtues')?.justiceBonus(
          to,
        ) ?? []) {
          const extra =
            protector.give('stat cap scroll', 1) ?? protector.drop('stat cap scroll', 1);
          extra?.set('value', value);
          extra?.rename(`a scroll of power (+${value - 225} Maximum Stats)`);
        }
      }
      // Each who fought him has a title of Evil, by the champions' titles they hold (game/social/titles.ts).
      for (const who of players)
        use<{ harrowerSlain(who: Being): void }>('titles')?.harrowerSlain(who);
      const at = { map: victim.map, x: victim.x, y: victim.y, z: victim.z };
      // An artifact only to one standing, alive, near it.
      artifact(
        players.filter((who) => !who.dead && who.map === at.map && who.distanceTo(at) <= 32),
      );
      // Seventy-five piles of gold about it.
      for (let i = 0; i < 75; i++) {
        after(i * 0.25, () => {
          const x = at.x + between(-9, 9),
            y = at.y + between(-9, 9);
          const z = engine.standableZ({ map: at.map, x, y }) ?? at.z;
          shard.create('gold', { map: at.map, x, y, z }, between(5000, 10000));
          const [effect, sound] = (
            [
              [0x3709, 0x208],
              [0x36bd, 0x307],
              [0x36fe, 0],
            ] as const
          )[random(3)]!;
          engine.sparkle({ map: at.map, x, y, z }, effect, sound);
        });
      }
      for (const serial of s.tentacles) {
        const tentacle = tentacleOf(s, serial);
        if (tentacle && !tentacle.dead) tentacle.slay();
      }
      if (s.gate) shard.thing(s.gate)?.remove();
      save({ ...s, harrower: undefined, lair: undefined, tentacles: [], gate: undefined });
      engine.announce('harrower.defeated', { by: last ? engine.describe(last) : null });
    }

    /** Now and then an artifact, to one of those given: lost if it will not go in their pack. */
    function artifact(among: readonly Being[]): void {
      if (!engine.era.atLeast('ml') || among.length === 0) return;
      const roll = Math.random();
      const list =
        roll <= 0.05
          ? HARROWER_LOOT.unique
          : roll <= 0.15
            ? HARROWER_LOOT.shared
            : roll <= 0.3
              ? HARROWER_LOOT.decorative
              : undefined;
      const pick = list ? list[random(list.length)] : undefined;
      if (!pick) return;
      const to = among[random(among.length)]!;
      to.sound(0x5b4);
      if (!to.pack?.fits(pick.graphic, 1)) return;
      const made = to.give(pick.graphic, 1);
      if (!made) return;
      dressArtifact(made, pick);
      if (pick.key === 'acid proof robe') made.set('blessed', true);
      to.tellCliloc(1062317); // For your valor in combating the fallen beast, a special artifact has been bestowed on you.
      engine.announce('harrower.artifact', { to: engine.describe(to), artifact: pick.key });
    }

    provide('harrower', { generate, remove, useBrazier, think });
  },
  {
    since: 'lbr',
    about:
      "The Harrower, from Lord Blackthorn's Revenge on, with the champion spawns: the six champion skulls in the star room call it up; its true form, its tentacles, and stat scrolls and gold at its end.",
  },
);
