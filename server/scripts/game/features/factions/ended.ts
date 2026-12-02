import { system } from '@uojs/server/scripting';

/**
 * The end of the factions, from High Seas on.
 *
 * Publish 86 (25 September 2014) removed every player from the factions and
 * the factions with them; Vice vs Virtue came in their place. An era is its
 * expansion and every publish until the next, so a world in High Seas has
 * no factions (index.ts is until High Seas). When a world comes to it,
 * what was raised of them is taken away here: the stones and monoliths, the
 * towns' sigils (from whoever carried one too), the guards and faction
 * shopkeepers, the traps laid; and the members' records, every player being
 * out of the factions. The war horses are ridden as any other horse, and
 * what a member made in a faction's colour stays as it is: nothing holds
 * them to the factions any more.
 *
 * This is the factions' own store, so the system has their name; it offers
 * nothing, so whatever asks for "factions" finds none. Vice vs Virtue
 * (game/features/vice-vs-virtue/index.ts) is in their place.
 */

interface Built {
  things: Record<string, number>;
}
interface Hired {
  serial: number;
  kind?: string;
}
interface TownState {
  guards?: Hired[];
  vendors?: Hired[];
}
interface SigilState {
  serial: number;
}
interface FactionState {
  traps?: { serial: number }[];
}

export default system(
  'factions',
  ({ engine, shard, store }) => {
    const keys = store.keys();
    if (keys.length === 0) return;
    let things = 0;
    let people = 0;
    let members = 0;
    const take = (serial: number | undefined): void => {
      const thing = serial === undefined ? undefined : shard.thing(serial);
      if (thing) [things] = [things + 1, thing.remove()];
    };
    for (const serial of Object.values(store.get<Built>('built')?.things ?? {})) take(serial);
    for (const key of keys) {
      if (key.startsWith('sigil:')) take(store.get<SigilState>(key)?.serial);
      else if (key.startsWith('faction:'))
        for (const trap of store.get<FactionState>(key)?.traps ?? []) take(trap.serial);
      else if (key.startsWith('town:')) {
        const town = store.get<TownState>(key);
        for (const hired of [...(town?.guards ?? []), ...(town?.vendors ?? [])]) {
          // Its serial may be another's since a restart: only one of its own kind is taken.
          const who = shard.being(hired.serial);
          const same =
            hired.kind === undefined ||
            who?.kind.replace(/ /g, '') === hired.kind.replace(/ /g, '');
          if (who && !who.isPlayer && same) [people] = [people + 1, engine.remove(who)];
        }
      } else if (key.startsWith('member:')) members++;
    }
    for (const key of keys) store.delete(key);
    // Whoever was in a faction shows as they are now.
    for (const player of shard.players()) player.showAfresh();
    shard.log(
      `The factions have ended, as they did with Publish 86: took away ${things} of their things, ${people} guards and shopkeepers, and ${members} members' places in them.`,
    );
    engine.announce('factions.ended', { things, people, members });
  },
  {
    about:
      'The end of the factions, from High Seas on (Publish 86): what was raised of them is taken away, and every player is out of them.',
    since: 'hs',
  },
);
