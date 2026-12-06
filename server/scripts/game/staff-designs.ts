import { system, type Being, type Picked, type Spot } from '@uojs/server/scripting';

/**
 * Staff's commands for designs: a piece of the world captured between two
 * clicks and stamped down again elsewhere, as a decorator sets the same camp
 * or shrine in many places. The designs themselves are the server's (kept
 * with the world, offered to the panel and the API); these ask its
 * `designs` service, as the panel's Decorate section does.
 *
 *   [capture <name> [statics] [move]  two corners clicked; "statics" takes the
 *                                     map's own too, "move" removes what was taken
 *   [stamp <name>                     click where, again and again until Escape
 *   [designs                          the designs there are
 *   [unstamp                          takes your last stamp back
 */

interface DesignsService {
  list(): { name: string; pieces: number; width: number; height: number }[];
  capture(
    ask: {
      name: string;
      map: number;
      x: number;
      y: number;
      x2: number;
      y2: number;
      statics?: boolean;
      remove?: boolean;
    },
    by: string,
  ): { name: string; pieces: number; statics: number; removed: number } | { error: string };
  stamp(
    name: string,
    at: { map: number; x: number; y: number; z?: number },
    by: string,
  ): { id: number; design: string; pieces: number } | { error: string };
  unstampLast(
    by: string,
  ): { id: number; design: string; removed: number; gone: number } | { error: string };
}

const FLAGS = ['statics', 'move'];

export default system('staff-designs', ({ command, use }) => {
  const designs = (by: Being): DesignsService | undefined => {
    const found = use<DesignsService>('designs');
    if (!found) by.tell('Designs are not offered on this shard.');
    return found;
  };
  /** Whose a stamp is: the account, as the panel says it. */
  const whose = (by: Being): string => by.account ?? by.name;
  const spotOf = (picked: Picked | undefined): Spot | undefined =>
    picked?.spot ??
    (picked?.being
      ? { map: picked.being.map, x: picked.being.x, y: picked.being.y, z: picked.being.z }
      : undefined);
  /** The name typed, the words after the command but the flags at its end. */
  const nameAndFlags = (args: readonly string[]): { name: string; flags: Set<string> } => {
    const words = [...args];
    const flags = new Set<string>();
    while (words.length > 1 && FLAGS.includes(words[words.length - 1]!.toLowerCase()))
      flags.add(words.pop()!.toLowerCase());
    return { name: words.join(' ').trim(), flags };
  };

  command('capture', {
    access: 'gm',
    usage: 'capture <name> [statics] [move]',
    help: "saves what lies between two corners you click as a design: [capture camp statics also takes the map's own",
    run(by, args) {
      const { name, flags } = nameAndFlags(args);
      if (!name) return by.tell('Say what to call it: [capture <name> [statics] [move]');
      const service = designs(by);
      if (!service) return;
      by.pickThen((first) => {
        const a = spotOf(first);
        if (!a) return;
        by.pickThen((second) => {
          const b = spotOf(second);
          if (!b) return;
          const map = a.map ?? by.map;
          if ((b.map ?? by.map) !== map) return by.tell('Both corners must be on the same map.');
          const done = service.capture(
            {
              name,
              map,
              x: a.x,
              y: a.y,
              x2: b.x,
              y2: b.y,
              statics: flags.has('statics'),
              remove: flags.has('move'),
            },
            whose(by),
          );
          if ('error' in done) return by.tell(done.error);
          by.tell(
            `Saved the design "${done.name}": ${done.pieces} pieces${done.statics > 0 ? `, ${done.statics} of them the map's own` : ''}.${done.removed > 0 ? ` ${done.removed} things were taken up from there.` : ''} Lay it with [stamp ${done.name}.`,
          );
        }, 'Now click the opposite corner.');
      }, `Click one corner of what to save as "${name}". It is measured from this corner.`);
    },
  });

  command('stamp', {
    access: 'gm',
    usage: 'stamp <name>',
    help: 'lays a design where you click, again and again until you press Escape: [stamp camp',
    run(by, args) {
      const name = args.join(' ').trim();
      if (!name) return by.tell('Say which design: [stamp <name>. [designs lists them.');
      const service = designs(by);
      if (!service) return;
      const ask = (): void =>
        by.pickThen((picked) => {
          const at = spotOf(picked);
          if (!at) return;
          const done = service.stamp(
            name,
            { map: at.map ?? by.map, x: at.x, y: at.y, ...(at.z === undefined ? {} : { z: at.z }) },
            whose(by),
          );
          if ('error' in done) return by.tell(done.error);
          by.tell(
            `Stamped "${done.design}": ${done.pieces} pieces (stamp ${done.id}). [unstamp takes it back.`,
          );
          ask();
        }, `Click where to lay "${name}". Escape stops.`);
      ask();
    },
  });

  command('designs', {
    access: 'gm',
    usage: 'designs',
    help: 'lists the designs there are to [stamp',
    run(by) {
      const service = designs(by);
      if (!service) return;
      const all = service.list();
      if (all.length === 0) return by.tell('There are no designs yet. Make one with [capture.');
      by.tell(`${all.length} design${all.length === 1 ? '' : 's'}:`);
      for (const one of all)
        by.tell(`${one.name}: ${one.pieces} pieces, ${one.width} by ${one.height} tiles`);
    },
  });

  command('unstamp', {
    access: 'gm',
    usage: 'unstamp',
    help: 'takes back the last design you stamped',
    run(by) {
      const service = designs(by);
      if (!service) return;
      const done = service.unstampLast(whose(by));
      if ('error' in done) return by.tell(done.error);
      by.tell(
        `Took back stamp ${done.id} of "${done.design}": ${done.removed} pieces removed${done.gone > 0 ? `; ${done.gone} had been picked up or were gone` : ''}.`,
      );
    },
  });
});
