import { client, system, type Being, type Creature, type Thing } from '@uojs/server/scripting';

/**
 * Pack animals, in every era: a pack horse, a pack llama, a giant beetle, and a
 * necromancer's horde minion.
 *
 * Each is born with a strong pack (it holds 1600 stones where a pack holds
 * 400). Its master (and staff) open it by double-clicking it, or from its
 * menu ("Open Backpack"), and put things in and take them out from within
 * reach, as with their own. Nobody else may. A pet's pack is saved with it,
 * and goes with it while it is ridden.
 *
 * When one dies what it carried goes into its body: loose from Age of
 * Shadows on, and before it wrapped in a backpack of its own.
 *
 * A horde minion gathers: every five to ten seconds it picks up into its
 * pack up to three piles of things lying within two tiles, as long as they
 * fit.
 */

const STRONG_PACK = 1600;
const BACKPACK = 0x0e75;
const REACH = 2;
const OPEN_BACKPACK = 3006145; // the client's words: Open Backpack
/** The horde minion, as the server keys its kind. */
const GATHERER = 'hordeminionfamiliar';

export default system(
  'pack-animals',
  ({ engine, shard, use, provide, every, onSpawn, onUseBeing, onDeath }) => {
    const isPackAnimal = (who: Being): boolean => !who.isPlayer && who.natural?.packAnimal === true;
    // A ghost's pack is shut to its master and friends alike (staff may look).
    const mayOpen = (by: Being, animal: Being): boolean =>
      !by.dead &&
      (!animal.dead || by.staffRank > 0) &&
      (animal.masterSerial === by.serial ||
        by.staffRank > 0 ||
        use<{ isFriend(pet: Being, who: Being): boolean }>('pets')?.isFriend(animal, by) === true);

    /** Gives a pack animal its strong pack, if it has none. */
    function equip(animal: Creature): Thing | undefined {
      if (animal.pack) return animal.pack;
      const pack = shard.create(BACKPACK, {
        map: animal.map,
        x: animal.x,
        y: animal.y,
        z: animal.z,
      });
      if (!pack) return undefined;
      pack.setHolds(STRONG_PACK);
      if (!animal.putOn(pack, client.layers.backpack)) {
        pack.remove();
        return undefined;
      }
      return pack;
    }

    /** Opens a pack animal's pack to its master, from within reach. */
    function open(by: Being, animal: Being): boolean {
      if (!isPackAnimal(animal) || !mayOpen(by, animal)) return false;
      const pack = animal.pack;
      if (!pack) return false;
      if (by.distanceTo(animal) > REACH) {
        by.tellCliloc(500446); // That is too far away.
        return true;
      }
      by.lookIn(pack);
      return true;
    }

    onSpawn((creature) => {
      if (isPackAnimal(creature)) equip(creature);
    });

    // Double-clicking one's own pack animal opens its pack; one that can also be ridden is ridden, and its pack is in its menu.
    onUseBeing((by, target) => (target.natural?.ridable ? false : open(by, target)));

    // What it carried goes into its body.
    onDeath((victim) => {
      if (!isPackAnimal(victim)) return;
      const pack = victim.pack;
      const things = pack?.contents() ?? [];
      if (things.length === 0) return;
      const corpse = shard
        .thingsAt({ map: victim.map, x: victim.x, y: victim.y, z: victim.z })
        .filter((thing) => thing.graphic === client.corpse)
        .at(-1);
      if (!corpse) {
        for (const thing of things) thing.putIn(pack as Thing);
        return;
      }
      // Before Age of Shadows, wrapped in a backpack of its own.
      const wrapper = engine.era.atLeast('aos')
        ? undefined
        : shard.create(BACKPACK, { map: victim.map, x: victim.x, y: victim.y, z: victim.z });
      if (wrapper) wrapper.putIn(corpse);
      for (const thing of things) thing.putIn(wrapper ?? corpse);
    });

    // A horde minion gathers what lies about.
    const nextGather = new Map<number, number>();
    every(1, () => {
      const now = engine.now();
      const minions = engine.creaturesOfKind((kind) => kind === GATHERER);
      for (const serial of nextGather.keys())
        if (!minions.some((one) => one.serial === serial)) nextGather.delete(serial);
      for (const minion of minions) {
        if (minion.dead) continue;
        if ((nextGather.get(minion.serial) ?? 0) > now) continue;
        nextGather.set(minion.serial, now + 5 + Math.floor(Math.random() * 6));
        const pack = minion.pack ?? equip(minion);
        if (!pack) continue;
        let picked = 0;
        for (const thing of engine.thingsNear(minion, 2)) {
          if (!thing.stacks || !thing.movable || thing.spot === undefined) continue;
          if (!pack.fits(thing.graphic, thing.amount)) break;
          if (thing.putIn(pack) && ++picked === 3) break;
        }
      }
    });

    provide('pack-animals', {
      /** What a pack animal's menu offers its master. */
      menu: (viewer: Being, target: Being) =>
        isPackAnimal(target) && mayOpen(viewer, target)
          ? [{ cliloc: OPEN_BACKPACK, range: REACH, run: () => void open(viewer, target) }]
          : [],
      open,
      isPackAnimal,
    });
  },
  'Pack animals: a strong pack their master fills and opens; what they carry goes into their body; a horde minion gathers what lies about.',
);
