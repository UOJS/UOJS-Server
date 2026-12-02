import { system, type Being, type Spot, type Thing } from '@uojs/server/scripting';
import {
  ARMOUR_SHARE,
  EODON_ARMOUR,
  EODON_BOUNDS,
  MACAW_NESTS,
  NEST_LAYOUT,
  dropChance,
  inEodon,
} from './_data.ts';
import { scorch as scorchBy, type FireLayer } from './_creatures.ts';
import { EODON_RECIPES } from '../../crafting/_recipes.ts';

/**
 * The Valley of Eodon, from Time of Legends (Publish 90, 8 October 2015): the
 * land of Ter Mur's map south of the gargoyles' (x 0 to 1087, y 1344 to
 * 2495), and its copy on Felucca reached from Destard's Ancient Wyrm lair
 * (_data.ts). Its places (the Great Ape's, Zipactriotl's and the Myrmidex
 * Queen's lairs, Kotl City and the Myrmidex battleground), its decoration and
 * teleporters, and its spawns are the content folder's, of the era; its
 * moongate is game/world/public-moongates.ts's ("The Valley of Eodon has been added to
 * the public moongate system, available from the 'Ter Mur & Eodon' section"),
 * its Dragon Turtle game/features/champion-spawns/index.ts's, its creatures' own ways
 * _creatures.ts's. What this system does:
 *
 * - Drops. "These recipes drop as loot from creatures in the Valley of Eodon
 *   and are placed in the player's backpack. Luck increases the chance at
 *   receiving a recipe." A creature slain there by a player, or a player's
 *   pet or summons, may give one (its fame over a million and its killer's
 *   luck over 152,000, at most 1,800 luck: the reference server's numbers):
 *   two times in three a recipe scroll of the tailor's twenty (560 to 584,
 *   game/crafting/_recipes.ts) into its killer's pack, else a piece of Aloron's or Darden's
 *   armour into its body ("Added Tiger Armor to randomly generated loot in
 *   the Valley of Eodon"). Not a tamed or summoned creature, and not one that
 *   died with no killer. Told: `eodon.drop`.
 * - The macaw nests: twenty-three in the trees above the Valley (the
 *   reference server's spots), each of five pieces with a foil sheet lying
 *   in it that cannot be taken. Whoever reaches for it, half the time, has
 *   three to five vicious macaws fly from the nest at them, and the sheet is
 *   gone from the nest for one to one and a half minutes. Placed as the
 *   scripts are read where Ter Mur is open and none lies yet.
 * - The infernus's trail of fire (_creatures.ts): each patch of flame
 *   burns thirty to forty seconds, scorching whoever is in it every second
 *   and whoever steps into it.
 *
 * Offered as "eodon": `inEodon(spot)`, `status()`, `placeNests()`, `removeNests()`.
 */

export interface EodonStatus {
  bounds: typeof EODON_BOUNDS;
  nests: { placed: number; spots: number; bare: number };
  drops: { recipes: number; armour: number };
  recipes: readonly number[];
  armour: readonly string[];
}

export interface Eodon extends FireLayer {
  inEodon(at: Spot): boolean;
  status(): EodonStatus;
  /** Lays the macaw nests where none lies yet: how many were laid. */
  placeNests(): number;
  /** Takes every macaw nest away: how many. */
  removeNests(): number;
  scorch(fire: Thing, who: Being): void;
}

const TER_MUR = 5;
const FOIL = 'macaw nest foil';

export default system(
  'eodon',
  ({ engine, shard, store, provide, onDeath, forbid, after, every }) => {
    const tol = (): boolean => engine.era.atLeast('tol');
    const terMurOpen = (): boolean => engine.maps().some((map) => map.id === TER_MUR && map.open);
    const random = (n: number): number => Math.floor(Math.random() * n);
    // The time, in milliseconds: the world's, as the game's clock runs on from the moment the scripts were read.
    // What is kept between restarts is timed by it, since the game's own clock begins again at nought.
    const startedAt = Date.now() - engine.now() * 1000;
    const clock = (): number => startedAt + engine.now() * 1000;

    // ---- the drops ----------------------------------------------------------------------

    const counts = (): { recipes: number; armour: number } =>
      store.get<{ recipes: number; armour: number }>('drops') ?? { recipes: 0, armour: 0 };
    const luckOf = (who: Being): number =>
      engine.service<{ luckOf(who: Being): number }>('loot-revamp')?.luckOf(who) ??
      who.worn().reduce((sum, { thing }) => {
        const own = thing.data['properties'] as Record<string, unknown> | undefined;
        return sum + (typeof own?.['luck'] === 'number' ? own['luck'] : 0);
      }, 0);
    const bodyOf = (victim: Being): Thing | undefined =>
      shard
        .thingsAt({ map: victim.map, x: victim.x, y: victim.y, z: victim.z })
        .filter((thing) => thing.graphic === 0x2006)
        .at(-1);

    onDeath((victim, killer) => {
      if (!tol() || victim.isPlayer || victim.summoned || victim.masterSerial !== undefined) return;
      if (!killer || !inEodon(victim) || victim.noKillAwards) return;
      // A pet's or a summons' kill is its master's.
      const by = killer.isPlayer ? killer : killer.master?.isPlayer ? killer.master : undefined;
      if (!by) return;
      const fame = victim.natural?.fame ?? 0;
      if (Math.random() >= dropChance(fame, luckOf(by))) return;
      const tally = counts();
      if (Math.random() < ARMOUR_SHARE) {
        const kind = EODON_ARMOUR[random(EODON_ARMOUR.length)]!;
        // The body is laid out as the creature dies: the piece goes in once it lies there.
        after(0, () => {
          const made = bodyOf(victim)?.add(kind, 1);
          if (!made) return;
          store.set('drops', { ...tally, armour: tally.armour + 1 });
          engine.announce('eodon.drop', {
            ...engine.describe(by),
            victim: victim.kind,
            armour: kind,
          });
        });
        return;
      }
      const recipe = EODON_RECIPES[random(EODON_RECIPES.length)]!;
      const scroll = by.give('recipe scroll', 1) ?? by.drop('recipe scroll', 1);
      if (!scroll) return;
      scroll.set('recipe', recipe);
      store.set('drops', { ...tally, recipes: tally.recipes + 1 });
      engine.announce('eodon.drop', { ...engine.describe(by), victim: victim.kind, recipe });
    });

    // ---- the macaw nests ----------------------------------------------------------------

    interface Nest {
      pieces: number[];
      foil?: number;
      /** When its foil sheet is back, in milliseconds of the world's time, while it is gone. */
      back?: number;
    }
    const nests = (): Record<string, Nest> => store.get<Record<string, Nest>>('nests') ?? {};
    const keyOf = ([x, y]: readonly [number, number, number]): string => `${x},${y}`;
    const foilSpot = ([x, y, z]: readonly [number, number, number]): Required<Spot> => ({
      map: TER_MUR,
      x: x + 1,
      y,
      z: z + 9,
    });

    function layFoil(spot: readonly [number, number, number]): number | undefined {
      const at = foilSpot(spot);
      const foil = shard.create(FOIL, at);
      if (!foil) return undefined;
      foil.place(at);
      return foil.serial;
    }

    function placeNests(): number {
      if (!tol() || !terMurOpen()) return 0;
      const size = engine.maps().find((map) => map.id === TER_MUR);
      const all = { ...nests() };
      let laid = 0;
      for (const spot of MACAW_NESTS) {
        if (all[keyOf(spot)]) continue;
        const [x, y, z] = spot;
        if (!size || x + 1 >= size.width || y >= size.height) continue;
        const pieces: number[] = [];
        for (const [graphic, dx, dy] of NEST_LAYOUT) {
          const at = { map: TER_MUR, x: x + dx, y: y + dy, z };
          const piece = shard.create(graphic, at);
          if (!piece) continue;
          piece.place(at);
          piece.setFixed(true);
          pieces.push(piece.serial);
        }
        const foil = layFoil(spot);
        all[keyOf(spot)] = { pieces, ...(foil !== undefined ? { foil } : {}) };
        laid++;
      }
      store.set('nests', all);
      return laid;
    }

    function removeNests(): number {
      const all = nests();
      for (const nest of Object.values(all)) {
        for (const serial of nest.pieces) shard.thing(serial)?.remove();
        if (nest.foil !== undefined) shard.thing(nest.foil)?.remove();
      }
      store.delete('nests');
      return Object.keys(all).length;
    }

    /** Someone reaches for a nest's foil sheet: it is not to be taken, and half the time the macaws fly at them. */
    function reach(by: Being, foil: Thing): void {
      const all = nests();
      const entry = Object.entries(all).find(([, nest]) => nest.foil === foil.serial);
      if (!entry || Math.random() >= 0.5) return;
      const [key, nest] = entry;
      const spot = MACAW_NESTS.find((one) => keyOf(one) === key)!;
      const count = 3 + random(3);
      for (let i = 0; i < count; i++) {
        let at: Required<Spot> = foilSpot(spot);
        for (let tries = 0; tries < 10; tries++) {
          const x = spot[0] - 1 + random(3),
            y = spot[1] - 1 + random(4);
          const z = engine.standableZ({ map: TER_MUR, x, y });
          if (z !== undefined) {
            at = { map: TER_MUR, x, y, z };
            break;
          }
        }
        // Of the moment: not saved.
        shard.spawn('macaw', at, { passing: true })?.attack(by);
      }
      // The sheet is gone from the nest a while.
      foil.remove();
      store.set('nests', {
        ...all,
        [key]: { pieces: nest.pieces, back: clock() + (60 + random(31)) * 1000 },
      });
      engine.announce('eodon.macaws', { ...engine.describe(by), nest: key, macaws: count });
    }
    forbid('lift', (by, thing) => {
      if (thing.kind !== FOIL) return undefined;
      if (!by.isStaff) reach(by, thing);
      return true;
    });

    // A sheet comes back to its nest once its time is up.
    every(5, () => {
      const all = nests();
      let changed = false;
      for (const spot of MACAW_NESTS) {
        const nest = all[keyOf(spot)];
        if (!nest || nest.back === undefined || clock() < nest.back) continue;
        const foil = layFoil(spot);
        all[keyOf(spot)] = { pieces: nest.pieces, ...(foil !== undefined ? { foil } : {}) };
        changed = true;
      }
      if (changed) store.set('nests', all);
    });

    // ---- the infernus's fire --------------------------------------------------------------

    function scorch(fire: Thing, who: Being): void {
      const by = shard.being(Number(fire.data['by']));
      if (by && !by.dead) scorchBy(by, who);
    }
    function layFire(by: Being, at: Required<Spot>, seconds: number): void {
      const fire = shard.create('infernus fire', at);
      if (!fire) return;
      fire.place(at);
      fire.setFixed(true);
      fire.set('by', by.serial);
      const ends = engine.now() + seconds;
      const burn = (): void => {
        if (!fire.exists) return;
        if (engine.now() >= ends) return void fire.remove();
        for (const who of shard.at(at)) scorch(fire, who);
        after(1, burn);
      };
      after(1, burn);
    }

    const status = (): EodonStatus => {
      const all = Object.values(nests());
      return {
        bounds: EODON_BOUNDS,
        nests: {
          placed: all.length,
          spots: MACAW_NESTS.length,
          bare: all.filter((nest) => nest.back !== undefined).length,
        },
        drops: counts(),
        recipes: EODON_RECIPES,
        armour: EODON_ARMOUR,
      };
    };

    provide('eodon', {
      inEodon,
      status,
      placeNests,
      removeNests,
      scorch,
      layFire,
    } satisfies Eodon);

    // The nests are laid as the scripts are read, where Ter Mur is open and none lies yet.
    after(0, () => void placeNests());
  },
  {
    about:
      "The Valley of Eodon, from Time of Legends: its creatures' recipe and armour drops, its macaw nests and the infernus's fire.",
    since: 'tol',
  },
);
