import { system, type Being } from '@uojs/server/scripting';
import { ask, askSheet, button, previews, sample, text, window } from '../../game/_ui/index.ts';

/**
 * Fellowships, as a script.
 *
 * Nothing in the server knows what a fellowship is (the game's own guilds,
 * with guildstones, are game/social/guilds.ts). This file adds the commands,
 * keeps the rolls between restarts, asks players what it needs to ask them,
 * and tells members when one of their own arrives or falls. It is here to
 * show that a whole feature can be one file; make of it what you will.
 *
 *     [fellowship                 who is in your fellowship
 *     [fellowship create          found one (it asks for a name, and costs gold)
 *     [fellowship invite          then click whoever you would have join
 *     [fellowship leave
 *     [f <words>             say something to your fellowship, wherever they are
 */

interface Fellowship {
  name: string;
  /** Character serials. The first is the leader. */
  members: number[];
}

const COST = 500;

// The windows it asks with, made with the game's window library (game/_ui; the guide is https://uojs.dev/docs/scripting/windows).

// Founding: the library's `ask` dialog, a question and a box to type the name in.
const naming = {
  title: 'Found a fellowship',
  text: `What shall it be called? Founding it costs ${COST} gold.`,
  limit: 30,
};

// An invitation: who asks, to what, and two buttons standing for yes and no.
const invitation = (from: string, fellowship: string) =>
  window<boolean>(
    { title: fellowship, width: 300, gap: 'm' },
    text(`${from} invites you to join ${fellowship}.`, { wrap: true }),
    button(true, { label: 'Join' }),
    button(false, { label: 'Decline' }),
  );

previews(
  'fellowships',
  {
    naming: () => askSheet(naming),
    invitation: () => invitation(sample.name(0), 'Stormhold'),
  },
  {
    description: 'The fellowships example: founding one, and an invitation.',
    file: import.meta.url,
  },
);

export default system(
  'fellowships',
  ({ shard, store, command, onLogin, onDeath }) => {
    const fellowshipOf = (who: Being): { id: string; fellowship: Fellowship } | undefined => {
      const id = who.saved['fellowship'];
      const fellowship = typeof id === 'string' ? store.get<Fellowship>(id) : undefined;
      return typeof id === 'string' && fellowship ? { id, fellowship } : undefined;
    };
    /** A line to every member who is in the game. */
    const tellFellowship = (fellowship: Fellowship, text: string, except?: Being): void => {
      for (const serial of fellowship.members) {
        const member = shard.being(serial);
        if (member && !member.is(except)) member.tell(`[${fellowship.name}] ${text}`);
      }
    };

    command('fellowship', {
      usage: 'fellowship [create | invite | leave]',
      help: 'your fellowship: see it, found one, invite someone, or leave',
      async run(by, [what = '']) {
        const mine = fellowshipOf(by);

        if (what === '') {
          if (!mine)
            return by.tell('You belong to no fellowship. "[fellowship create" founds one.');
          const names = mine.fellowship.members.map(
            (serial, i) =>
              `${shard.nameOf(serial) ?? 'someone long gone'}${i === 0 ? ' (leader)' : ''}${shard.being(serial) ? '' : ', away'}`,
          );
          return by.tell(`${mine.fellowship.name}: ${names.join('; ')}.`);
        }

        if (what === 'create') {
          if (mine) return by.tell(`You are already of ${mine.fellowship.name}.`);
          const name = (await ask(by, naming))?.trim();
          if (!name) return;
          if (name.length < 3 || name.length > 30)
            return by.tell('A fellowship needs a name of three to thirty letters.');
          if (
            store
              .keys()
              .some((key) => store.get<Fellowship>(key)?.name.toLowerCase() === name.toLowerCase())
          )
            return by.tell('There is already a fellowship of that name.');
          // Staff found fellowships for nothing; everyone else pays.
          if (!by.isStaff && !by.pay(COST))
            return by.tell(`You need ${COST} gold in your pack to found a fellowship.`);
          const id = `fellowship:${Date.now().toString(36)}`;
          store.set(id, { name, members: [by.serial] } satisfies Fellowship);
          by.save('fellowship', id);
          by.tell(`You have founded ${name}.`);
          shard.emit('created', { name, by: by.name });
          return;
        }

        if (what === 'invite') {
          if (!mine) return by.tell('You belong to no fellowship.');
          if (mine.fellowship.members[0] !== by.serial)
            return by.tell('Only the leader may invite.');
          const picked = await by.pick('Who would you have join?');
          const them = picked?.being;
          if (!them?.isPlayer || them.is(by)) return by.tell('That is not someone who could join.');
          if (fellowshipOf(them)) return by.tell(`${them.name} already belongs to a fellowship.`);
          by.tell(`You invite ${them.name}.`);
          const answer = await invitation(by.name, mine.fellowship.name).show(them);
          // The roll is read again: much may have changed while they made up their mind.
          const now = store.get<Fellowship>(mine.id);
          if (answer?.pressed !== true || !now || fellowshipOf(them))
            return by.tell(`${them.name} has not joined.`);
          store.set(mine.id, {
            ...now,
            members: [...now.members, them.serial],
          } satisfies Fellowship);
          them.save('fellowship', mine.id);
          tellFellowship(
            { ...now, members: [...now.members, them.serial] },
            `${them.name} has joined.`,
          );
          return;
        }

        if (what === 'leave') {
          if (!mine) return by.tell('You belong to no fellowship.');
          const members = mine.fellowship.members.filter((serial) => serial !== by.serial);
          by.save('fellowship', undefined);
          by.tell(`You have left ${mine.fellowship.name}.`);
          // The last to leave closes the door; otherwise whoever joined next leads.
          if (members.length === 0) return store.delete(mine.id);
          store.set(mine.id, { ...mine.fellowship, members } satisfies Fellowship);
          tellFellowship({ ...mine.fellowship, members }, `${by.name} has left.`);
          return;
        }

        by.tell(
          'Try "[fellowship", "[fellowship create", "[fellowship invite" or "[fellowship leave".',
        );
      },
    });

    command('f', {
      usage: 'g <words>',
      help: 'say something to your fellowship',
      run(by, words) {
        const mine = fellowshipOf(by);
        if (!mine) return by.tell('You belong to no fellowship.');
        if (words.length > 0) tellFellowship(mine.fellowship, `${by.name}: ${words.join(' ')}`);
      },
    });

    onLogin((player) => {
      const mine = fellowshipOf(player);
      // A fellowship that was disbanded while they were away is forgotten quietly.
      if (!mine) return player.save('fellowship', undefined);
      tellFellowship(mine.fellowship, `${player.name} has arrived.`, player);
      const here = mine.fellowship.members.filter((serial) => shard.being(serial)).length;
      player.tell(
        `[${mine.fellowship.name}] ${here === 1 ? 'You are the only one here.' : `${here} of you are here.`}`,
      );
    });

    onDeath((victim, killer) => {
      const mine = victim.isPlayer ? fellowshipOf(victim) : undefined;
      if (mine)
        tellFellowship(
          mine.fellowship,
          `${victim.name} has fallen${killer ? ` to ${killer.name}` : ''}.`,
          victim,
        );
    });
  },
  'An example: fellowships players found and join, with a chat of their own.',
);
