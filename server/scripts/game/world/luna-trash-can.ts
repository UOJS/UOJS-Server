import { system } from '@uojs/server/scripting';

/**
 * The trash can at the Luna bank, from Endless Journey (Publish 106, 17
 * September 2019: "A trash can was added to the Luna bank"): a Clean Up
 * Britannia trash barrel ("Trash - Keep Britannia Clean",
 * game/features/cleanup-britannia/index.ts), placed once in the bank on Malas as the world comes
 * to the era, beside where the banker stands (989, 519, as the reference
 * servers' spawns have him; the notes give no spot of their own).
 *
 * Offered as "luna-trash-can": `place()`, `serial()`.
 */

export const LUNA_BANKER = { map: 3, x: 989, y: 519 } as const;

export interface LunaTrashCan {
  /** Places it, if it is not there: its serial, or nothing where Malas is closed or before the era. */
  place(): number | undefined;
  serial(): number | undefined;
}

export default system(
  'luna-trash-can',
  ({ engine, shard, store, provide, after }) => {
    const malasOpen = (): boolean =>
      engine.maps().some((map) => map.id === LUNA_BANKER.map && map.open);
    const serial = (): number | undefined => {
      const kept = store.get<number>('barrel');
      return kept !== undefined && shard.thing(kept)?.exists ? kept : undefined;
    };

    function place(): number | undefined {
      if (!engine.era.atLeast('ej') || !malasOpen()) return undefined;
      const had = serial();
      if (had !== undefined) return had;
      // One tile east of the banker, on the floor there.
      const at = { map: LUNA_BANKER.map, x: LUNA_BANKER.x + 1, y: LUNA_BANKER.y };
      const z = engine.standableZ(at) ?? 0;
      const barrel = shard.create('cleanup trash barrel', { ...at, z });
      if (!barrel) return undefined;
      barrel.setFixed(true);
      store.set('barrel', barrel.serial);
      shard.emit('placed', { serial: barrel.serial, ...at, z });
      return barrel.serial;
    }

    after(1, () => void place());
    provide('luna-trash-can', { place, serial } satisfies LunaTrashCan);
  },
  {
    about:
      'The trash can at the Luna bank, from Endless Journey (Publish 106): a Clean Up Britannia trash barrel beside the banker.',
    since: 'ej',
  },
);
