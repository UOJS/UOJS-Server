import { item, type Thing } from '@uojs/server/scripting';
import type { Locks } from '../../items/locks.ts';
import type { TreasureMaps } from './index.ts';

/**
 * A treasure map and the chest it leads to (game/features/treasure-maps/index.ts).
 *
 * A treasure map, used within two paces, is decoded if nobody has decoded
 * it yet, and otherwise opened. Its tooltip says which facet it is for
 * (from Endless Journey "for somewhere in Eodon" too) and, once found, who
 * found it.
 *
 * A treasure chest opens as any chest does (locked, or trapped, or not),
 * once its guardians allow, and takes nothing put into it. From Endless
 * Journey it is rusty, metal or gold to look at, by its quality.
 */
const treasureMap = item('treasure map', {
  graphic: 0x14ec,
  onUse(map, by) {
    const at = map.holder ?? map.spot;
    if (!at || by.distanceTo(at) > 2 || (map.holder && map.holder.map !== by.map))
      return by.tellCliloc(1019045); // I can't reach that.
    const hunts = by.engine.service<TreasureMaps>('treasure-maps');
    if (!hunts) return;
    if (map.data['completed'] !== true && map.data['decoder'] === undefined) hunts.decode(map, by);
    else hunts.open(map, by);
  },
  // Before tooltips, a click says the facet or the finder after the name.
  onLook: (map) =>
    map.engine
      .service<{
        looks(map: Thing): string | { cliloc: number; args?: string } | undefined;
      }>('treasure-maps')
      ?.looks(map),
  tooltip: (map) => [
    {
      cliloc:
        map.engine.service<{ facetLine(map: Thing): number }>('treasure-maps')?.facetLine(map) ??
        (Number(map.data['facet']) === 0 ? 1041502 : 1041503),
    }, // for somewhere in Felucca / Trammel / Ilshenar / Malas / Tokuno / Ter Mur / Eodon
    ...(map.data['completed'] === true
      ? [{ cliloc: 1041507, args: String(map.data['completedBy'] ?? 'someone') }]
      : []), // completed by ~1_val~
  ],
});

const treasureChest = item('treasure chest', {
  name: 'treasure chest',
  graphic: 0x0e40,
  onUse(chest, by) {
    const hunts = by.engine.service<TreasureMaps>('treasure-maps');
    if (hunts?.mayOpen(chest, by) === false) return;
    const locks = by.engine.service<Locks>('locks');
    if (locks ? locks.open(chest, by) : (by.lookIn(chest), true)) hunts?.opened(chest, by);
  },
  onReceive(_chest, _given, by) {
    if (by.isStaff) return undefined;
    by.tellCliloc(1048122, undefined, { hue: 0x8a5 }); // The chest refuses to be filled with treasure again.
    return false;
  },
  onLook(chest) {
    return chest.engine.service<Locks>('locks')?.isLocked(chest)
      ? 'treasure chest (locked)'
      : undefined;
  },
});

export default [treasureMap, treasureChest];
