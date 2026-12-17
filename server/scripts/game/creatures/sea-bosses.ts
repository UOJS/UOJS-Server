import { system, type Being, type Spot, type Thing } from '@uojs/server/scripting';
import { CHARYBDIS_BAIT, FISH_PIES, RARE_FISH } from '../skills/_sea-fish.ts';
import type { Virtues } from '../social/virtues.ts';

/**
 * High Seas' sea bosses, from High Seas on: Osiredon the Scalis Enforcer and
 * Corgul the Soulbinder (Publish 68, 12 October 2010) and Charybdis
 * (Publish 71, 21 July 2011). Their fights are their scripts'
 * (game/creatures/named/osiredon.ts, game/creatures/named/charydbis.ts, game/creatures/named/corgul-the-soul-binder.ts);
 * how they are called up, who is given their artifacts and what follows
 * their deaths are here.
 *
 * - **Osiredon** ("Use Fabled Fishing nets for a chance to summon Scalis
 *   ... Scalis can be summoned in any deep water"): a fabled fishing net
 *   draws him up one time in eight in the leviathan's place (game/skills/fishing.ts).
 *   His scalis eels "last a maximum of 2 minutes" (Publish 70).
 * - **Charybdis**: the Oracle of the Sea, used on Felucca or Trammel (five
 *   charges, made whole with fish oil), shows where she lies, somewhere in
 *   the open sea (1150190), for a day; while she is there, it shows it again,
 *   and once she has come it says so ("The creature you seek has already
 *   been slain." once she is dead); in that day it finds nothing else
 *   (1150198). Her bait, cast with the Oracle in the pack from a hundred
 *   Fishing within the ten tiles shown, snags (12 seconds later "THATS NO
 *   FISH!"): she rises with eight giant tentacles, and the day's search is
 *   spent; elsewhere only bubbles (1150858), or on the wrong facet 1150861.
 *   Not slain in the day, she sinks back ("Charydbis sinks to the depths of
 *   the ocean..."); slain, another may be sought seven hours after she was
 *   found. There is one search at a time in the world.
 * - **Corgul**: his altar in Coventus (2453, 865 on Felucca and on Trammel,
 *   placed by staff) takes a treasure map (1116585), then within thirty
 *   seconds a map of the world, and the blood of whoever gives it (their
 *   life down to a breath, their mana and nearly all their stamina): their
 *   map becomes an island map (1116359), pinned where the island floats for
 *   three hours, in one of five stretches of open sea. A ship with someone
 *   aboard holding that map, sailed into the island's waters (186 tiles
 *   about the pin), is carried to the island ("Ar, turbulent water!",
 *   501425), set down a little within its waters; sailing out of them, it
 *   is carried back, set down just outside the waters about the pin on the
 *   side it left by, so that it sails on and is not carried off again; the
 *   island is closed to Recall, Gate Travel, Mark and Sacred Journey. Corgul
 *   and seventy-five of the soulbound wait there. While he lives, the altar is
 *   used again only on Felucca, and only while he has half his health or
 *   more (1116791). Slain, those on the island have fifteen minutes
 *   (1072681); not slain in the three hours, everyone is put ashore at
 *   Coventus and their ships sent off, and the altar is ready again.
 * - **Their artifacts**, as the game's champions give them, to one who
 *   fought it by the harm each did (alive, within 32 tiles, with room):
 *   Osiredon's own (5 in 100: the enchanted coral bracelet, the illustrious
 *   wand of thundering glory, the leviathan hide bracers, the smiling moon
 *   blade), shared (15: a one tile soulforge deed) and decorative (30: an
 *   enchanted blade or vortex deed); Charybdis's shared (15: the helm of
 *   vengeance, the ring of the soulbinder, the rune engraved peg leg, the
 *   culling blade) and decorative (30), her own the Fisherman's attire where
 *   the world has it; Corgul's shared (12 in 100 on Felucca, 8 on Trammel)
 *   and decorative (40, 25). Corgul's handbooks go to the top attackers,
 *   six on Trammel and twelve on Felucca, each one of the two, in their pack
 *   or bank; his enchanted sash to one of the five who did most.
 * - **Their bodies**: a message in a bottle, special fishing nets (two from
 *   Osiredon and Corgul, four from Charybdis), a fishing pole of two to five
 *   properties (Osiredon and Charybdis), two to five fish pies and as many
 *   steaks (Charybdis); and a level seven treasure map, half the time (a
 *   quarter from Corgul).
 *
 * Each is told on the event stream (sea-bosses.summoned, .slain, .artifact).
 * Kept: the Charybdis search and each altar's state. Offered as
 * "sea-bosses".
 */

const FELUCCA = 0,
  TRAMMEL = 1;
const DAY = 24 * 60 * 60;
const KILL_WAIT = 7 * 60 * 60;
/** How often one of Corgul's soulbound gives its slayer a scroll of transcendence. */
const HELPER_SCROLL_CHANCE = 0.005;
const CORGUL_HOURS = 3;
const CORGUL_GRACE = 15 * 60;
export const ISLAND = { x: 6337, y: 1156, size: 186 } as const;
/** The sea the island lies in, which is nowhere else's: x, y, width and height. */
const ISLAND_SEA = [6272, 1088, 319, 319] as const;
/** How near the edge of the island's waters a ship is taken to be sailing out of them; and how far within them, or without the waters it came from, it is set down. */
const EDGE = 2;
const SET_IN = 4;
const CORGUL_SPOT = { x: 6431, y: 1236, z: 10 } as const;
const LAND_KICK = { x: 2125, y: 3090, w: 25, h: 30 } as const;
const BOAT_KICK = { x: 2400, y: 2500, w: 500, h: 500 } as const;
export const ALTAR = { x: 2453, y: 865, z: 0 } as const;
/** Where Corgul's island may be found: one of five stretches of open sea. */
export const WARP_STRETCHES: readonly (readonly [number, number, number, number])[] = [
  [2885, 1373, 500, 800],
  [330, 2940, 400, 400],
  [4040, 2550, 500, 350],
  [4040, 1755, 500, 250],
  [180, 180, 300, 300],
];
/** Where his soulbound wait on the island: fifteen about each. */
const HELPER_SPOTS: readonly (readonly [number, number, number])[] = [
  [6447, 1262, 10],
  [6424, 1279, 10],
  [6406, 1250, 10],
  [6423, 1220, 10],
  [6461, 1237, 10],
];
const HELPERS = [
  'bound soul',
  'soulbound apprentice mage',
  'soulbound battle mage',
  'soulbound pirate captain',
  'soulbound pirate raider',
  'soulbound spell slinger',
  'soulbound swashbuckler',
];
const REACH = 32;

/** Each boss's artifacts: own, shared and decorative, with the chances of each. */
const ARTIFACTS: Readonly<
  Record<
    string,
    { own: readonly string[]; shared: readonly string[]; decorative: readonly string[] }
  >
> = {
  osiredon: {
    own: [
      'enchanted coral bracelet',
      'wand of thundering glory',
      'leviathan hide bracers',
      'smiling moon blade',
    ],
    shared: ['mini soul forge deed'],
    decorative: ['enchanted blade deed', 'enchanted vortex deed'],
  },
  charydbis: {
    own: ['fishermans hat', 'fishermans vest', 'fishermans eelskin gloves', 'fishermans trousers'],
    shared: [
      'helm of vengeance',
      'ring of the soulbinder',
      'rune engraved peg leg',
      'culling blade',
    ],
    decorative: ['enchanted blade deed', 'enchanted vortex deed'],
  },
  corgulthesoulbinder: {
    own: [],
    shared: [
      'helm of vengeance',
      'ring of the soulbinder',
      'rune engraved peg leg',
      'culling blade',
    ],
    decorative: ['enchanted blade deed', 'enchanted vortex deed'],
  },
};
const HANDBOOKS = ['corguls handbook on mysticism', 'corguls handbook on the undead'];

const random = (n: number): number => Math.floor(Math.random() * n);
const between = (low: number, high: number): number => low + random(high - low + 1);
const pick = <T>(list: readonly T[]): T => list[random(list.length)]!;

interface Search {
  map: number;
  x: number;
  y: number;
  /** When it was found, and until when it holds, by the world's clock (seconds since 1970), which runs on over a restart. */
  found: number;
  until: number;
  boss?: number;
  slain?: boolean;
}
interface Altar {
  thing: number;
  map: number;
  /** While Corgul is raised: the island's pin, until when, and Corgul. */
  pin?: { x: number; y: number };
  until?: number;
  boss?: number;
  helpers?: number[];
  secondWave?: boolean;
  slainAt?: number;
  /** The first offering's acceptance, until when the world map may follow. */
  keyUntil?: number;
}

export interface SeaBosses {
  raiseOsiredon(at: Required<Spot>, by: Being): boolean;
  /** Charybdis's bait cast at a spot: whether it was hers to answer. */
  baited(by: Being, at: { map: number; x: number; y: number }, pole: Thing): boolean;
  useOracle(oracle: Thing, by: Being): void;
  useAltar(altar: Thing, by: Being): void;
  /** A boss has died (its script calls this). */
  died(boss: Being, corpse: Thing | undefined): void;
  /** Corgul's helpers all slain: the second wave, once. */
  helpersOf(boss: Being): number[];
  secondWave(boss: Being): void;
  /** Why magic may not take someone to or from a spot: Corgul's island. */
  travelForbidden(how: string, spot: Spot): string | undefined;
  placeAltars(): number;
  removeAltars(): number;
  staff(action: string): string | { error: string };
  status(): Record<string, unknown>;
}

export default system(
  'sea-bosses',
  ({ engine, shard, store, provide, use, after, every, onHurt, onDeath, onLogin }) => {
    const hs = (): boolean => engine.era.atLeast('hs');
    /** A creature of the sea, made where it is said (on the water, where nothing stands). */
    const atSea = (kind: string, at: { map: number; x: number; y: number; z: number }) =>
      engine.makeCreature(kind.toLowerCase().replaceAll(' ', ''), at, 10);
    const fishing = () =>
      use<{
        openSea?(map: number, x: number, y: number): boolean;
        coordinates(at: { map: number; x: number; y: number }): string | undefined;
      }>('fishing');
    const boats = () =>
      use<{
        shipOf(who: Being): number | undefined;
        damage(ship: number, amount: number, by?: Being): void;
        describe(ship: number): Record<string, unknown> | undefined;
        status(): unknown;
        warp?(ship: number, to: { x: number; y: number }): boolean;
        aboardOf?(ship: number): Being[];
      }>('boats');
    const facetName = (map: number): string => (map === FELUCCA ? 'Felucca' : 'Trammel');

    // ---- who fought them --------------------------------------------------------------------

    const BOSSES = new Set(['osiredon', 'charydbis', 'corgulthesoulbinder']);
    const HELPER_KINDS = new Set(HELPERS.map((kind) => kind.toLowerCase().replaceAll(' ', '')));
    /**
     * The harm each player has done a boss (a pet's counted as its master's), kept with the boss, so that a restart in
     * the middle of the fight forgets none of it; and apart, what was done to the helpers its altar raised for it.
     */
    const HARM = 'harm by players';
    const HELPER_HARM = 'harm to its helpers';
    function addHarm(boss: Being, key: string, player: number, amount: number): void {
      const kept = { ...((boss.data[key] as Record<string, number> | undefined) ?? {}) };
      kept[player] = (kept[player] ?? 0) + amount;
      boss.data[key] = kept;
    }
    /** A boss's or a helper's hit points when last hurt: what the blow that kills it takes. */
    const LAST_HITS = 'hits when last hurt';
    const fought = (who: Being): boolean =>
      !who.isPlayer && (BOSSES.has(who.kind) || HELPER_KINDS.has(who.kind));
    function harmedOne(who: Being, by: Being | undefined, amount: number): void {
      if (!fought(who) || amount <= 0) return;
      const player = by?.isPlayer ? by : by?.master?.isPlayer ? by.master : undefined;
      if (!player) return;
      if (BOSSES.has(who.kind)) return addHarm(who, HARM, player.serial, amount);
      // One of the soulbound an altar raised: what it took counts for the boss it was raised with.
      const altar = [FELUCCA, TRAMMEL]
        .map(altarOf)
        .find((one) => one?.boss !== undefined && one.helpers?.includes(who.serial));
      const raisedWith = altar?.boss !== undefined ? shard.being(altar.boss) : undefined;
      if (raisedWith) addHarm(raisedWith, HELPER_HARM, player.serial, amount);
    }
    onHurt((who, by, amount) => {
      harmedOne(who, by, amount);
      if (fought(who)) who.data[LAST_HITS] = who.hits;
    });
    // The blow that kills is harm done too: what it had left when last hurt. Told of the death
    // before a boss's own script deals out what it leaves (died).
    onDeath((victim, killer) => {
      if (!fought(victim)) return;
      const left = victim.data[LAST_HITS];
      harmedOne(
        victim,
        killer,
        use<{ killingBlow(victim: Being): number | undefined }>('combat')?.killingBlow(victim) ??
          (typeof left === 'number' ? left : victim.hitsMax),
      );
    });
    /** Who harmed a boss and how much, by serial: its own, and with its helpers' where they count for it. */
    function counted(boss: Being, withHelpers = false): Map<number, number> {
      const done = new Map<number, number>();
      for (const key of withHelpers ? [HARM, HELPER_HARM] : [HARM])
        for (const [who, harm] of Object.entries(
          (boss.data[key] as Record<string, number> | undefined) ?? {},
        ))
          done.set(Number(who), (done.get(Number(who)) ?? 0) + harm);
      return done;
    }

    function eligible(
      boss: Being,
      kind: string,
      done: Map<number, number>,
    ): { who: Being; harm: number }[] {
      const graphic = engine.named(kind)?.graphic ?? 0;
      return [...done].flatMap(([serial, harm]) => {
        const who = shard.being(serial);
        if (!who?.isPlayer || who.dead || who.map !== boss.map || who.distanceTo(boss) > REACH)
          return [];
        if (!who.pack?.fits(graphic, 1)) return [];
        return [{ who, harm }];
      });
    }
    /** An artifact to one who fought, by the harm each did. */
    function award(boss: Being, kind: string, done: Map<number, number>): void {
      if (engine.named(kind) === undefined) return;
      const pool = eligible(boss, kind, done);
      const total = pool.reduce((sum, one) => sum + one.harm, 0);
      if (total <= 0) return;
      let roll = Math.random() * total;
      const to = pool.find((one) => (roll -= one.harm) < 0)?.who ?? pool[pool.length - 1]!.who;
      give(to, kind, boss);
    }
    function give(to: Being, kind: string, boss: Being, bank = false): void {
      const made = to.pack?.add(kind, 1) ?? (bank ? to.bankBox.add(kind, 1) : undefined);
      if (!made) return;
      to.tellCliloc(1062317); // For your valor in combating the fallen beast, a special artifact has been bestowed on you.
      engine.announce('sea-bosses.artifact', {
        ...engine.describe(to),
        boss: boss.kind,
        artifact: kind,
      });
    }

    // ---- Osiredon -----------------------------------------------------------------------------

    function raiseOsiredon(at: Required<Spot>, by: Being): boolean {
      if (!hs()) return false;
      const boss = atSea('osiredon', at);
      if (!boss) return false;
      boss.data['fisher'] = by.serial;
      if (!by.dead && !by.gone) boss.attack(by);
      engine.announce('sea-bosses.summoned', { ...engine.describe(by), boss: 'osiredon', ...at });
      return true;
    }

    // ---- Charybdis ----------------------------------------------------------------------------

    const search = (): Search | undefined => store.get<Search>('charybdis');
    const nextSearch = (): number => store.get<number>('charybdisNext') ?? 0;

    function where(found: Search): string {
      const at = { map: found.map, x: found.x + 5, y: found.y + 5 };
      return `The location you seek is: ${fishing()?.coordinates(at) ?? `${at.x}, ${at.y}`} in ${facetName(found.map)}`;
    }

    function useOracle(oracle: Thing, by: Being): void {
      if (!hs()) return;
      if (by.pack === undefined || !oracle.isWithin(by.pack)) return by.tellCliloc(1042001);
      if (Number(oracle.data['uses'] ?? 5) <= 0) return by.tellCliloc(1150198); // The spyglass goes dark, it has failed to find what you seek.
      const now = engine.wallClock();
      const found = search();
      if (found && found.until > now) {
        const boss = found.boss !== undefined ? shard.being(found.boss) : undefined;
        if (found.slain || (found.boss !== undefined && (!boss || boss.dead)))
          return by.tell('The creature you seek has already been slain.');
        return by.tell(where(found));
      }
      if (now < nextSearch()) return by.tellCliloc(1150198);
      if (by.map !== FELUCCA && by.map !== TRAMMEL)
        return by.tell('You can only summon Charydbis in Felucca or Trammel.');
      by.tellCliloc(1150190); // You peer into the spyglass, images swirl in your mind as the magic device searches.
      const spot = openSeaSpot(by.map);
      if (!spot) return by.tellCliloc(1150198);
      const made: Search = {
        map: by.map,
        x: spot.x - 5,
        y: spot.y - 5,
        found: now,
        until: now + DAY,
      };
      store.set('charybdis', made);
      store.set('charybdisNext', now + DAY);
      oracle.set('uses', Number(oracle.data['uses'] ?? 5) - 1);
      by.tell(where(made));
      engine.announce('sea-bosses.sought', {
        ...engine.describe(by),
        boss: 'charydbis',
        map: made.map,
        x: spot.x,
        y: spot.y,
      });
    }

    /** A spot of open sea on a facet, as a wreck is placed. */
    function openSeaSpot(map: number): { x: number; y: number } | undefined {
      const size = engine.mapSize(map);
      for (let i = 0; i < 200; i++) {
        const [x, y] = [random(Math.min(5120, size.width)), random(size.height)];
        if (fishing()?.openSea?.(map, x, y)) return { x, y };
      }
      return undefined;
    }

    function baited(by: Being, at: { map: number; x: number; y: number }, pole: Thing): boolean {
      if (!hs()) return false;
      const found = search();
      const oracle = (by.pack?.contents() ?? []).some(
        (thing) => thing.kind === 'oracle of the sea',
      );
      if (!found || found.until <= engine.wallClock() || !oracle) return false;
      if (by.map !== found.map) {
        by.tellCliloc(1150861); // Charybdis have never been seen in these waters, try somewhere else.
        return true;
      }
      const inside =
        at.x >= found.x && at.y >= found.y && at.x < found.x + 10 && at.y < found.y + 10;
      if (by.skill('Fishing') < 100 || !inside || found.boss !== undefined) {
        by.tellCliloc(1150858); // You see a few bubbles, but no charybdis.
        return true;
      }
      // The bait is spent on her.
      const left = Number(pole.data['baitUses'] ?? 1) - 1;
      pole.set('baitUses', left > 0 ? left : undefined);
      if (left <= 0) {
        pole.set('bait', undefined);
        pole.set('enhancedBait', undefined);
      }
      store.set('charybdis', { ...found, boss: -1 });
      engine.soundAt(at, 0x668);
      by.tell("It seems as though you've snagged your hook.");
      after(11, () => engine.sparkle({ ...at, z: -5 }, 0x3728, 0x025));
      after(12, () => {
        const boss = atSea('charydbis', { ...at, z: -5 });
        if (!boss) return void store.set('charybdis', { ...found, boss: undefined });
        boss.data['fisher'] = by.serial;
        store.set('charybdis', { ...found, boss: boss.serial });
        if (!by.dead && !by.gone) boss.attack(by);
        by.tell('THATS NO FISH!');
        const tentacles: number[] = [];
        for (let i = 0; i < 8; i++) {
          const spot = seaNear(at, 10);
          if (!spot) continue;
          const tentacle = atSea('giant tentacle', { map: at.map, ...spot, z: -5 });
          if (tentacle) tentacles.push(tentacle.serial);
        }
        boss.data['tentacles'] = tentacles;
        engine.announce('sea-bosses.summoned', {
          ...engine.describe(by),
          boss: 'charydbis',
          ...at,
        });
      });
      return true;
    }

    /** A spot of sea near another, where a creature of the sea may come up. */
    function seaNear(
      at: { map: number; x: number; y: number },
      range: number,
    ): { x: number; y: number } | undefined {
      for (let i = 0; i < 25; i++) {
        const [x, y] = [at.x - range + random(range * 2 + 1), at.y - range + random(range * 2 + 1)];
        const ground = engine.groundAt({ map: at.map, x, y });
        if (
          ground &&
          ((ground.land >= 0xa8 && ground.land <= 0xab) ||
            ground.land === 0x136 ||
            ground.land === 0x137) &&
          !engine.houseAt({ map: at.map, x, y })
        )
          return { x, y };
      }
      return undefined;
    }

    // Not slain in the day, she sinks back.
    every(60, () => {
      const found = search();
      if (!found || found.until > engine.wallClock()) return;
      const boss = found.boss !== undefined && found.boss > 0 ? shard.being(found.boss) : undefined;
      if (boss && !boss.dead) {
        for (const who of boss.nearby(12))
          if (who.isPlayer)
            who.tell(
              'Charydbis sinks to the depths of the ocean from which it came from...You have taken too long!',
            );
        engine.sparkle({ map: boss.map, x: boss.x, y: boss.y, z: boss.z }, 0x352d, 0x364);
        removeWithHelpers(boss);
      }
      store.delete('charybdis');
    });

    function removeWithHelpers(boss: Being): void {
      for (const serial of [
        ...((boss.data['tentacles'] as number[]) ?? []),
        ...((boss.data['eels'] as number[]) ?? []),
      ]) {
        const one = shard.being(serial);
        if (one && !one.dead) engine.remove(one);
      }
      engine.remove(boss);
    }

    // ---- Corgul --------------------------------------------------------------------------------

    const altarKey = (map: number): string => `altar:${map}`;
    const altarOf = (map: number): Altar | undefined => store.get<Altar>(altarKey(map));
    const saveAltar = (altar: Altar): void => store.set(altarKey(altar.map), altar);
    const onIsland = (spot: Spot): boolean =>
      ((spot.map ?? 0) === FELUCCA || spot.map === TRAMMEL) &&
      spot.x >= ISLAND.x &&
      spot.y >= ISLAND.y &&
      spot.x < ISLAND.x + ISLAND.size &&
      spot.y < ISLAND.y + ISLAND.size;
    const warpRect = (pin: { x: number; y: number }) => ({
      x: pin.x - ISLAND.size / 2,
      y: pin.y - ISLAND.size / 2,
    });

    function placeAltars(): number {
      let made = 0;
      for (const map of [FELUCCA, TRAMMEL]) {
        if (!engine.maps().some((one) => one.id === map && one.open)) continue;
        const kept = altarOf(map);
        if (kept && shard.thing(kept.thing)?.exists) continue;
        const altar = shard.create('corgul altar', { map, ...ALTAR });
        if (!altar) continue;
        altar.setFixed(true);
        saveAltar({ thing: altar.serial, map });
        made++;
      }
      return made;
    }
    function removeAltars(): number {
      let taken = 0;
      for (const map of [FELUCCA, TRAMMEL]) {
        const kept = altarOf(map);
        if (!kept) continue;
        resetAltar(map, false);
        shard.thing(kept.thing)?.remove();
        store.delete(altarKey(map));
        taken++;
      }
      return taken;
    }

    function useAltar(thing: Thing, by: Being): void {
      if (!hs()) return;
      const map = thing.map ?? by.map;
      const altar = altarOf(map);
      if (!altar || altar.thing !== thing.serial) return;
      if (altar.boss !== undefined) {
        const boss = shard.being(altar.boss);
        if (map === TRAMMEL || !boss || boss.dead || boss.hits < boss.hitsMax / 2)
          return by.tellCliloc(1116791); // You must wait a few minutes before making your sacrifice.
      }
      if (!thing.spot || by.distanceTo({ map, ...thing.spot }) > 3) return by.tellCliloc(500295); // You are too far away to do that.
      const stage = (altar.keyUntil ?? 0) > engine.wallClock() ? 1 : 0;
      if (stage === 0) by.tellCliloc(1116586); // Your offering will be consumed by the altar if the sacrifice is accepted. You will then have 30 seconds to re-use the shrine to mark your map and pay the blood cost.
      by.pickThen((picked) => {
        const offered = picked?.thing;
        if (!offered || !by.pack || !offered.isWithin(by.pack)) return;
        const now = altarOf(map);
        if (!now) return;
        const second = (now.keyUntil ?? 0) > engine.wallClock();
        if (!second) {
          if (offered.kind !== 'treasure map') return by.tellCliloc(1072682); // This is not the proper key.
          offered.remove();
          saveAltar({ ...now, keyUntil: engine.wallClock() + 30 });
          return by.tellCliloc(1116585); // Your offering has been accepted. The price of blood will be taken when your -world map- is marked with the secret location.
        }
        if (offered.kind === 'treasure map') return by.tellCliloc(1116360); // The island's location cannot be marked on a treasure map.
        if (offered.kind !== 'map of the world') {
          const isMap = offered.graphic === 0x14ec;
          return by.tellCliloc(isMap ? 1116358 : 1072682); // The island's location cannot be marked on this map. / This is not the proper key.
        }
        offered.remove();
        let current = { ...now, keyUntil: undefined } as Altar;
        if (current.boss === undefined) current = raiseCorgul(current, by) ?? current;
        saveAltar(current);
        // The price of blood.
        by.setHits(1);
        by.setMana(0);
        by.setStam(2);
        by.sound(0x244);
        by.effect(0x3709, { speed: 1, duration: 30 });
        if (current.pin) giveIslandMap(by, map, current.pin);
      });
    }

    function raiseCorgul(altar: Altar, by: Being): Altar | undefined {
      const boss = shard.spawn('corgul the soul binder', { map: altar.map, ...CORGUL_SPOT });
      if (!boss) return undefined;
      const [x, y, w, h] = pick(WARP_STRETCHES);
      const pin = { x: x + random(w), y: y + random(h) };
      const raised: Altar = {
        ...altar,
        pin,
        until: engine.wallClock() + CORGUL_HOURS * 3600,
        boss: boss.serial,
        helpers: spawnHelpers(altar.map),
        secondWave: false,
      };
      engine.announce('sea-bosses.summoned', {
        ...engine.describe(by),
        boss: 'corgul',
        map: altar.map,
        ...pin,
      });
      return raised;
    }

    function spawnHelpers(map: number): number[] {
      const made: number[] = [];
      for (const [x, y, z] of HELPER_SPOTS)
        for (let i = 0; i < 15; i++) {
          const at = { map, x: x + between(-4, 4), y: y + between(-4, 4) };
          const one = shard.spawn(pick(HELPERS), { ...at, z: engine.standableZ(at) ?? z });
          if (one) {
            one.setHome(one, 5);
            made.push(one.serial);
          }
        }
      return made;
    }

    function giveIslandMap(by: Being, map: number, pin: { x: number; y: number }): void {
      const chart = by.give('island map', 1);
      if (!chart) return;
      chart.set('pin', { map, ...pin });
      const maps = use<{
        show(
          map: Thing,
          facet: number,
          bounds: readonly [number, number, number, number],
          width: number,
          height: number,
        ): void;
        pinWorld(map: Thing, x: number, y: number): void;
      }>('maps');
      maps?.show(
        chart,
        map,
        [Math.max(0, pin.x - 500), Math.max(0, pin.y - 500), pin.x + 500, pin.y + 500],
        400,
        400,
      );
      maps?.pinWorld(chart, pin.x, pin.y);
      by.tellCliloc(1116359); // The island's location has been marked on your map. You should make haste while the island is still afloat.
    }

    function helpersOf(boss: Being): number[] {
      const altar = [FELUCCA, TRAMMEL].map(altarOf).find((one) => one?.boss === boss.serial);
      return altar?.helpers ?? [];
    }
    function secondWave(boss: Being): void {
      const altar = [FELUCCA, TRAMMEL].map(altarOf).find((one) => one?.boss === boss.serial);
      if (!altar || altar.secondWave) return;
      saveAltar({ ...altar, secondWave: true });
      after(5, () => {
        const still = altarOf(altar.map);
        if (still?.boss === boss.serial)
          saveAltar({ ...still, helpers: [...(still.helpers ?? []), ...spawnHelpers(altar.map)] });
      });
    }

    // "SOT's specific to the facet" (Publish 68): one of the soulbound his altar raised, slain by a player or their
    // pet, gives that player a scroll of transcendence one time in two hundred, in any skill: a tenth to half a point
    // on Trammel, six tenths to a whole point on Felucca; there, a Justice protector of theirs may be dealt the same.
    onDeath((victim, killer) => {
      if (!hs() || victim.isPlayer || !HELPER_KINDS.has(victim.kind)) return;
      const altar = [FELUCCA, TRAMMEL]
        .map(altarOf)
        .find((one) => one?.boss !== undefined && one.helpers?.includes(victim.serial));
      const slayer = killer?.isPlayer
        ? killer
        : killer?.master?.isPlayer
          ? killer.master
          : undefined;
      if (!altar || !slayer || Math.random() >= HELPER_SCROLL_CHANCE) return;
      const skills = engine.skillNames();
      const skill = skills[Math.floor(Math.random() * skills.length)]!;
      const value = (1 + Math.floor(Math.random() * 5) + (altar.map === FELUCCA ? 5 : 0)) / 10;
      const deal = (to: Being): void => {
        const scroll =
          to.give('scroll of transcendence', 1) ?? to.drop('scroll of transcendence', 1);
        if (!scroll) return;
        scroll.set('skill', skill);
        scroll.set('value', value);
        to.tellCliloc(1094936); // You have received a Scroll of Transcendence!
        engine.announce('sea-bosses.scroll', {
          ...engine.describe(to),
          facet: facetName(altar.map),
          skill,
          value,
        });
      };
      deal(slayer);
      if (altar.map === FELUCCA)
        for (const protector of use<Virtues>('virtues')?.justiceBonus(slayer) ?? [])
          deal(protector);
    });

    /** Everyone off the island and the altar ready again; with `message`, told they failed. */
    function resetAltar(map: number, failed: boolean): void {
      const altar = altarOf(map);
      if (!altar) return;
      for (const who of shard.everyone()) {
        if (who.map !== map || !onIsland(who)) continue;
        if (who.isPlayer || who.master?.isPlayer) {
          if (failed && who.isPlayer) who.tell('You have failed to slay Corgul in time.');
          if (boats()?.shipOf(who) !== undefined) continue;
          const at = {
            map,
            x: LAND_KICK.x + random(LAND_KICK.w),
            y: LAND_KICK.y + random(LAND_KICK.h),
          };
          engine.teleport(who, { ...at, z: engine.standableZ(at) ?? 0 });
        } else if (altar.helpers?.includes(who.serial) || who.serial === altar.boss)
          engine.remove(who);
      }
      for (const ship of shipsOn(map).filter((one) => onIsland(one)))
        sendBack(ship.serial, altar, map);
      for (const chart of shard.players().flatMap((who) => who.pack?.contents() ?? []))
        if (
          chart.kind === 'island map' &&
          (chart.data['pin'] as { map?: number } | undefined)?.map === map
        )
          chart.remove();
      saveAltar({ thing: altar.thing, map });
    }

    const shipsOn = (map: number): { serial: number; map: number; x: number; y: number }[] =>
      (
        (
          (boats()?.status() as {
            ships?: { serial: number; map: number; x: number; y: number }[];
          }) ?? {}
        ).ships ?? []
      ).filter((one) => one.map === map);

    function sendBack(ship: number, altar: Altar, map: number): void {
      const info = boats()?.describe(ship);
      if (!info) return;
      const [x, y] = [Number(info['x']), Number(info['y'])];
      if (altar.pin) {
        const rect = warpRect(altar.pin);
        // Out by the side it sailed for, just beyond the waters about the pin; elsewhere along that side as it was on the island.
        const out = (offset: number): number =>
          offset < EDGE
            ? -SET_IN
            : offset >= ISLAND.size - EDGE
              ? ISLAND.size - 1 + SET_IN
              : offset;
        if (boats()?.warp?.(ship, { x: rect.x + out(x - ISLAND.x), y: rect.y + out(y - ISLAND.y) }))
          return tellAboard(ship, 501425);
      }
      for (let i = 0; i < 25; i++)
        if (
          boats()?.warp?.(ship, {
            x: BOAT_KICK.x + random(BOAT_KICK.w),
            y: BOAT_KICK.y + random(BOAT_KICK.h),
          })
        ) {
          for (const who of boats()?.aboardOf?.(ship) ?? [])
            who.tell('A rough patch of sea has disoriented the crew!');
          return;
        }
      void map;
    }
    function tellAboard(ship: number, cliloc: number): void {
      for (const who of boats()?.aboardOf?.(ship) ?? []) who.tellCliloc(cliloc); // Ar, turbulent water!
    }

    // Ships sailing into the island's waters with its map aboard are carried there; sailing out of the island's, back.
    every(2, () => {
      if (!hs()) return;
      for (const map of [FELUCCA, TRAMMEL]) {
        const altar = altarOf(map);
        if (!altar?.pin) continue;
        const rect = warpRect(altar.pin);
        for (const ship of shipsOn(map)) {
          const inWaters =
            ship.x >= rect.x &&
            ship.y >= rect.y &&
            ship.x < rect.x + ISLAND.size &&
            ship.y < rect.y + ISLAND.size;
          if (inWaters) {
            const carrying = (boats()?.aboardOf?.(ship.serial) ?? []).some((who) =>
              (who.pack?.contents() ?? []).some((thing) => {
                const pin = thing.data['pin'] as { map: number; x: number; y: number } | undefined;
                return (
                  thing.kind === 'island map' &&
                  pin?.map === map &&
                  pin.x === altar.pin!.x &&
                  pin.y === altar.pin!.y
                );
              }),
            );
            if (!carrying) continue;
            // A little within the island's waters, clear of where it would be taken to be sailing out.
            const into = (offset: number): number =>
              Math.min(ISLAND.size - 1 - SET_IN, Math.max(SET_IN, offset));
            const to = { x: ISLAND.x + into(ship.x - rect.x), y: ISLAND.y + into(ship.y - rect.y) };
            if (boats()?.warp?.(ship.serial, to)) tellAboard(ship.serial, 501425);
            continue;
          }
          // In the island's sea but at its waters' edge or beyond, out it goes again: however fast it sailed out.
          const [sx, sy, sw, sh] = ISLAND_SEA;
          const edge =
            ship.x >= sx &&
            ship.y >= sy &&
            ship.x < sx + sw &&
            ship.y < sy + sh &&
            (ship.x < ISLAND.x + EDGE ||
              ship.y < ISLAND.y + EDGE ||
              ship.x >= ISLAND.x + ISLAND.size - EDGE ||
              ship.y >= ISLAND.y + ISLAND.size - EDGE);
          if (edge) sendBack(ship.serial, altar, map);
        }
        // The three hours run out; or fifteen minutes after he fell.
        const now = engine.wallClock();
        if (altar.boss !== undefined && altar.slainAt === undefined && (altar.until ?? 0) <= now)
          resetAltar(map, true);
        else if (altar.slainAt !== undefined && altar.slainAt + CORGUL_GRACE <= now)
          resetAltar(map, false);
      }
    });

    // One who comes into the game on the island with nothing there is put ashore.
    onLogin((who) => {
      if (!onIsland(who)) return;
      const altar = altarOf(who.map);
      if (altar?.boss !== undefined) return;
      const at = {
        map: who.map,
        x: LAND_KICK.x + random(LAND_KICK.w),
        y: LAND_KICK.y + random(LAND_KICK.h),
      };
      engine.teleport(who, { ...at, z: engine.standableZ(at) ?? 0 });
    });

    function travelForbidden(how: string, spot: Spot): string | undefined {
      if (!hs() || !onIsland(spot)) return undefined;
      if (how === 'recallTo' || how === 'gateTo') return 'You are not allowed to travel there.';
      if (how === 'mark' || how === 'recallFrom' || how === 'gateFrom')
        return 'Thy spell doth not appear to work...';
      return undefined;
    }

    // ---- deaths -----------------------------------------------------------------------------------

    function died(boss: Being, corpse: Thing | undefined): void {
      if (!hs()) return;
      const kind = boss.kind;
      const list = ARTIFACTS[kind];
      const altar = [FELUCCA, TRAMMEL].map(altarOf).find((one) => one?.boss === boss.serial);
      const done = counted(boss, kind === 'corgulthesoulbinder');
      if (list) {
        const felucca = boss.map === FELUCCA;
        const [shared, decorative] =
          kind === 'corgulthesoulbinder' ? (felucca ? [0.12, 0.4] : [0.08, 0.25]) : [0.15, 0.3];
        const roll = Math.random();
        if (kind !== 'corgulthesoulbinder' && roll <= 0.05 && list.own.length > 0)
          award(boss, pick(list.own), done);
        else if (roll <= shared) award(boss, pick(list.shared), done);
        else if (roll <= decorative) award(boss, pick(list.decorative), done);
      }
      if (kind === 'corgulthesoulbinder') {
        // The handbooks to the top attackers (six on Trammel, twelve on Felucca), the sash to one of the five who did most.
        const ranked = [...done]
          .map(([serial, harm]) => ({ who: shard.being(serial), harm }))
          .filter((one): one is { who: Being; harm: number } => one.who?.isPlayer === true)
          .sort((a, b) => b.harm - a.harm);
        for (const { who } of ranked.slice(0, boss.map === FELUCCA ? 12 : 6))
          give(who, pick(HANDBOOKS), boss, true);
        const top = ranked.slice(0, 5);
        if (top.length > 0)
          give(top[random(top.length)]!.who, 'corguls enchanted sash', boss, true);
        if (altar) {
          saveAltar({ ...altar, slainAt: engine.wallClock() });
          for (const who of shard.players())
            if (who.map === altar.map && onIsland(who)) who.tellCliloc(1072681); // The master of this realm has been slain! You may only stay here so long.
          for (const serial of altar.helpers ?? []) {
            const one = shard.being(serial);
            if (one && !one.dead) one.slay();
          }
        }
      }
      if (kind === 'charydbis') {
        const found = search();
        if (found?.boss === boss.serial) {
          store.set('charybdis', { ...found, slain: true });
          // Another may be sought seven hours after she was found.
          store.set('charybdisNext', Math.max(engine.wallClock(), found.found + KILL_WAIT));
        }
        for (const serial of (boss.data['tentacles'] as number[]) ?? []) {
          const one = shard.being(serial);
          if (one && !one.dead) one.slay();
        }
      }
      if (kind === 'osiredon')
        for (const serial of (boss.data['eels'] as number[]) ?? []) {
          const one = shard.being(serial);
          if (one && !one.dead) one.slay();
        }
      // From Time of Legends (Publish 90), Charybdis and Osiredon give mastery primers: to each who fought them, a time in ten (game/skills/masteries.ts).
      if ((kind === 'charydbis' || kind === 'osiredon') && engine.era.atLeast('tol'))
        for (const [serial] of done) {
          const who = shard.being(serial);
          if (!who?.isPlayer || Math.random() >= 0.1) continue;
          const primer = use<{ givePrimer(to: Being): Thing | undefined }>('masteries')?.givePrimer(
            who,
          );
          if (primer) who.tellCliloc(1156209); // You have received a mastery primer!
        }
      if (corpse) fillBody(kind, corpse, boss.map);
      engine.announce('sea-bosses.slain', {
        boss: kind,
        map: boss.map,
        x: boss.x,
        y: boss.y,
        fighters: done.size,
      });
    }

    function fillBody(kind: string, corpse: Thing, map: number): void {
      const facet = map === FELUCCA ? FELUCCA : TRAMMEL;
      corpse.add('message in a bottle', 1)?.set('facet', facet);
      const nets = kind === 'charydbis' ? 4 : 2;
      for (let i = 0; i < nets; i++) corpse.add('special fishing net', 1, { apart: true });
      if (kind !== 'corgulthesoulbinder') {
        const pole = corpse.add(0x0dc0, 1, { apart: true });
        if (pole)
          use<{
            enchant(
              thing: Thing,
              kind: string,
              magic: { properties: number; intensity: readonly [number, number] },
              luck?: number,
              crafted?: boolean,
            ): void;
          }>('magic-items')?.enchant(
            pole,
            'jewel',
            { properties: between(2, 5), intensity: [50, 100] },
            0,
            true,
          );
      }
      if (kind === 'charydbis') {
        for (let i = between(2, 5); i > 0; i--) corpse.add(pick(FISH_PIES).key, 1, { apart: true });
        const steaks = RARE_FISH.flatMap((fish) => (fish.steak ? [fish.steak.key] : []));
        for (let i = between(2, 5); i > 0; i--) corpse.add(pick(steaks), 1);
      }
      if (Math.random() < (kind === 'corgulthesoulbinder' ? 0.25 : 0.5))
        use<{ make(into: Thing, level: number, facet: number): Thing | undefined }>(
          'treasure-maps',
        )?.make(corpse, 7, facet);
      // From Endless Journey, Publish 106's new drops and Corgul's ethereal sand (game/features/forsaken-foes/index.ts).
      const at = corpse.spot;
      if (at)
        use<{
          bossBody(
            kind: string,
            corpse: Thing,
            at: { map: number; x: number; y: number; z: number },
          ): void;
        }>('forsaken-foes')?.bossBody(kind, corpse, { map, x: at.x, y: at.y, z: at.z ?? 0 });
    }

    // ---- when the server starts -------------------------------------------------------------------

    // A boss is saved, and is there after a restart as he was. One gone meanwhile (taken away) with nobody having slain him:
    // Corgul's altar is ready again and those on his island are put ashore; Charybdis gone, or her bait taken and she not
    // yet risen, she may be baited again.
    after(0, () => {
      for (const map of [FELUCCA, TRAMMEL]) {
        const altar = altarOf(map);
        if (
          altar?.boss !== undefined &&
          altar.slainAt === undefined &&
          !shard.creature(altar.boss, 'corgul the soul binder')
        )
          resetAltar(map, false);
      }
      const found = search();
      if (
        found?.boss !== undefined &&
        !found.slain &&
        (found.boss < 0 || !shard.creature(found.boss, 'charydbis'))
      ) {
        const { boss: _, ...rest } = found;
        store.set('charybdis', rest);
      }
    });

    // ---- staff ------------------------------------------------------------------------------------

    function staff(action: string): string | { error: string } {
      if (action === 'place-altars') return `Placed ${placeAltars()} of Corgul's altars.`;
      if (action === 'remove-altars') return `Took away ${removeAltars()} of Corgul's altars.`;
      if (action === 'reset-corgul') {
        for (const map of [FELUCCA, TRAMMEL]) resetAltar(map, false);
        return "Corgul's altars are ready again, and nobody is on his island.";
      }
      if (action === 'reset-charybdis') {
        const found = search();
        const boss =
          found?.boss !== undefined && found.boss > 0 ? shard.being(found.boss) : undefined;
        if (boss && !boss.dead) removeWithHelpers(boss);
        store.delete('charybdis');
        store.delete('charybdisNext');
        return 'Charybdis may be sought again.';
      }
      return {
        error: 'Say the action: place-altars, remove-altars, reset-corgul or reset-charybdis.',
      };
    }

    function status(): Record<string, unknown> {
      const found = search();
      const now = engine.wallClock();
      const being = (serial: number | undefined) =>
        serial !== undefined && serial > 0 ? shard.being(serial) : undefined;
      const bossOf = (serial: number | undefined) => {
        const boss = being(serial);
        return boss && !boss.dead
          ? {
              serial: boss.serial,
              hits: boss.hits,
              hitsMax: boss.hitsMax,
              map: boss.map,
              x: boss.x,
              y: boss.y,
            }
          : null;
      };
      return {
        charybdis: found
          ? {
              map: found.map,
              x: found.x + 5,
              y: found.y + 5,
              hoursLeft: Math.max(0, Math.round(((found.until - now) / 3600) * 10) / 10),
              state: found.slain ? 'slain' : found.boss !== undefined ? 'risen' : 'found',
              boss: bossOf(found.boss),
            }
          : null,
        charybdisNextInHours: Math.max(0, Math.round(((nextSearch() - now) / 3600) * 10) / 10),
        altars: [FELUCCA, TRAMMEL].flatMap((map) => {
          const altar = altarOf(map);
          if (!altar) return [];
          return [
            {
              map,
              facet: facetName(map),
              placed: shard.thing(altar.thing)?.exists === true,
              state:
                altar.slainAt !== undefined
                  ? 'slain'
                  : altar.boss !== undefined
                    ? 'raised'
                    : 'ready',
              island: altar.pin ?? null,
              minutesLeft:
                altar.until !== undefined && altar.slainAt === undefined
                  ? Math.max(0, Math.round((altar.until - now) / 60))
                  : null,
              boss: bossOf(altar.boss),
              helpers: (altar.helpers ?? []).filter((serial) => {
                const one = being(serial);
                return one !== undefined && !one.dead;
              }).length,
            },
          ];
        }),
        osiredon: engine
          .creatures()
          .filter((one) => one.kind === 'osiredon' && !one.dead)
          .map((one) => ({
            serial: one.serial,
            hits: one.hits,
            hitsMax: one.hitsMax,
            map: one.map,
            x: one.x,
            y: one.y,
          })),
        bait: CHARYBDIS_BAIT.key,
      };
    }

    provide('sea-bosses', {
      raiseOsiredon,
      baited,
      useOracle,
      useAltar,
      died,
      helpersOf,
      secondWave,
      travelForbidden,
      placeAltars,
      removeAltars,
      staff,
      status,
    } satisfies SeaBosses);
  },
  {
    since: 'hs',
    about:
      "High Seas' sea bosses: Osiredon from fabled fishing nets, Charybdis from her bait where the Oracle of the Sea shows her, Corgul from his altar and island, his soulbound's scrolls of transcendence; their artifacts, bodies and the world's searches.",
  },
);
