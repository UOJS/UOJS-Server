import { system, type Being } from '@uojs/server/scripting';
import type { EndlessAccounts } from './endless-accounts.ts';
import { heldQuiet } from '../law/_squelch.ts';

/**
 * The client's chat window: the Chat button, its channels (conferences, as
 * the client calls them), and what is said in them.
 *
 * It is the chat the clients of these eras and ClassicUO speak:
 *
 * - The Chat button (packet 0xB5) opens the window under the character's own
 *   name (whatever name the client offers) and lists every channel. The
 *   channels Help, General, Trade and Looking For Group are always there;
 *   ClassicUO joins General as it opens.
 * - In the window (packet 0xB3) a player joins a channel (0x62; a channel
 *   that does not exist is made, if the shard allows players to make
 *   channels, or else they are put in Help), makes one (0x63), leaves it
 *   (0x43), or speaks in it (0x61): everyone in it is told, as
 *   "<serial>name" with a colour mark before it. Speaking or leaving
 *   with no channel is answered with the client's line 11 ("You must be in a
 *   conference to do this."); joining one's own channel again with line 26.
 * - Joining tells the others in the channel, and the one who joined who is
 *   there; leaving tells the others, and a channel that is not one of the
 *   four is gone when its last user leaves, from every open window.
 * - A player who leaves the game leaves the chat, and their window closes.
 *
 * The chat has no private messages, passwords or moderators: a channel's
 * password is passed over, and ClassicUO's window sends nothing else. The
 * chat is not written to log files: each message, channel made or gone, and joining or leaving is an
 * event ("chat.message", "chat.created", "chat.removed", "chat.joined",
 * "chat.left") for the API and webhooks. Staff see the channels and who is
 * in them on the admin panel's Players page (GET /api/chat), make a channel
 * that stays, take a channel away (its users are put out of it first), and
 * put someone out of the chat (POST /api/chat/*). Who is in which channel is
 * kept with the world, so a reading of the scripts loses nothing; whoever is
 * not in the game when the server starts is not in the chat.
 *
 * From Endless Journey's Publish 110 (16 March 2021) "Endless Journey
 * accounts are now restricted to the help chat channel" (endless-accounts.ts):
 * any other they ask for, or would make, puts them in Help (1151671).
 *
 * Offered to the rest of the game as "chat".
 */

/** What the window is told to do. */
export const ChatCommand = {
  addChannel: 0x3e8,
  removeChannel: 0x3e9,
  closeChatWindow: 0x3ec,
  openChatWindow: 0x3ed,
  addUserToChannel: 0x3ee,
  removeUserFromChannel: 0x3ef,
  leaveChannel: 0x3f0,
  joinedChannel: 0x3f1,
  leftChannel: 0x3f4,
} as const;

/** The chat actions, by the number the client sends. */
const Action = { leave: 0x43, message: 0x61, join: 0x62, create: 0x63 } as const;

/** The channels that are always there. */
export const STATIC_CHANNELS = ['Help', 'General', 'Trade', 'Looking For Group'];
const DEFAULT_CHANNEL = 'Help';
/** The ordinary colour mark, before a user's name. */
const NORMAL = '0';

interface Channel {
  name: string;
  /** Always there, even with nobody in it. */
  always: boolean;
}

/** What this system offers under the name "chat". */
export interface Chat {
  /** What the chat window asks (packets 0xB5 and 0xB3). */
  request(
    by: Being,
    request:
      | { kind: 'chat-open'; name: string }
      | { kind: 'chat'; action: number; language: string; param: string },
  ): void;
  /** The channels and who is in each, by serial and name; and those in the chat in no channel. */
  channels(): { name: string; always: boolean; users: { serial: number; name: string }[] }[];
  idle(): { serial: number; name: string }[];
  /** Makes a channel, which stays even with nobody in it if `always`. Why not, if not. */
  create(name: string, always: boolean): string | undefined;
  /** Takes a channel away, putting its users out of it first. Why not, if not. */
  remove(name: string): string | undefined;
  /** Puts someone out of the chat, closing their window. False if they were not in it. */
  kick(serial: number): boolean;
}

export default system(
  'chat',
  ({ shard, store, settings, provide, use, onLogout }) => {
    const mine = settings({
      enabled: {
        label: 'Chat is open',
        help: 'With this off, the Chat button tells players the chat system has been disabled.',
        type: 'boolean',
        default: true,
      },
      allowCreate: {
        label: 'Players may make channels',
        help: 'A channel a player names that does not exist is made. With this off they are put in the Help channel instead.',
        type: 'boolean',
        default: true,
      },
    });

    // ---- what is kept: the channels, and who is in the chat and where ----------------

    const channelList = (): Channel[] => {
      const kept = store.get<Channel[]>('channels') ?? [];
      // The four are always there, first.
      const always = STATIC_CHANNELS.map((name) => ({ name, always: true }));
      return [...always, ...kept.filter((c) => !STATIC_CHANNELS.includes(c.name))];
    };
    const keepChannels = (list: Channel[]): void =>
      store.set(
        'channels',
        list.filter((c) => !STATIC_CHANNELS.includes(c.name)),
      );
    /** Who is in the chat, by serial, and the channel each is in, if any. */
    const users = (): Record<string, string | null> =>
      store.get<Record<string, string | null>>('users') ?? {};
    const keepUsers = (all: Record<string, string | null>): void => store.set('users', all);
    const channelOf = (who: Being): string | null | undefined => users()[String(who.serial)];
    const inChat = (serial: number): boolean => String(serial) in users();
    const membersOf = (channel: string): Being[] =>
      Object.entries(users()).flatMap(([serial, at]) => {
        if (at !== channel) return [];
        const who = shard.being(Number(serial));
        return who?.connected ? [who] : [];
      });
    const chatUsers = (): Being[] =>
      Object.keys(users()).flatMap((serial) => {
        const who = shard.being(Number(serial));
        return who?.connected ? [who] : [];
      });

    // Whoever is not in the game is not in the chat: after a restart, nobody is.
    keepUsers(
      Object.fromEntries(
        Object.entries(users()).filter(([serial]) => shard.being(Number(serial))?.connected),
      ),
    );

    /** A user's name in the chat: the serial in angle brackets, then the name. */
    const username = (who: Being): string => `<${who.serial}>${who.name}`;
    /** A line of the client's chat list, by a number twenty more than the client's. */
    const tellLine = (who: Being, number: number, param1 = '', param2 = '', from?: Being): void =>
      who.chat(number - 20, param1, param2, from);
    const everyone = (command: number, param1?: string, param2?: string, except?: Being): void => {
      for (const who of chatUsers()) if (!who.is(except)) who.chat(command, param1, param2);
    };
    const toChannel = (
      channel: string,
      command: number,
      param1?: string,
      param2?: string,
      except?: Being,
    ): void => {
      for (const who of membersOf(channel)) if (!who.is(except)) who.chat(command, param1, param2);
    };

    // ---- channels ------------------------------------------------------------------

    const findChannel = (name: string): Channel | undefined =>
      channelList().find((c) => c.name === name);

    /** A channel, made if it is not there, and every open window told of it. */
    function addChannel(name: string, always = false): Channel {
      let channel = findChannel(name);
      if (!channel) {
        channel = { name, always };
        keepChannels([...channelList(), channel]);
        shard.emit('created', { channel: name, always });
      } else if (always && !channel.always) {
        channel = { ...channel, always: true };
        keepChannels(channelList().map((c) => (c.name === name ? channel! : c)));
      }
      everyone(ChatCommand.addChannel, name, '0');
      return channel;
    }

    /** Takes a channel away: only one nobody is in. */
    function removeChannel(name: string): void {
      if (!findChannel(name) || membersOf(name).length > 0) return;
      keepChannels(channelList().filter((c) => c.name !== name));
      everyone(ChatCommand.removeChannel, name);
      shard.emit('removed', { channel: name });
    }
    // A player's channel goes when its last user leaves; nobody is left to leave one after a restart, so those empty go now.
    for (const channel of channelList())
      if (!channel.always && membersOf(channel.name).length === 0) removeChannel(channel.name);

    /** A channel's name as it may be: no control characters, nor the quotes and braces that frame names in the chat's packets. */
    const cleanName = (name: string): string =>
      name
        .replace(/[\u0000-\u001f\u007f"{}]/g, '')
        .trim()
        .slice(0, 40);

    /** Someone joins a channel. */
    function join(who: Being, name: string): void {
      // From Endless Journey's Publish 110 an Endless Journey account is "restricted to the help chat channel" (endless-accounts.ts).
      if (
        name !== DEFAULT_CHANNEL &&
        use<EndlessAccounts>('endless-accounts')?.isEndless(who) === true
      ) {
        who.tellCliloc(1151671); // Endless Journey accounts may only join the Help channel.
        if (channelOf(who) === DEFAULT_CHANNEL) return;
        name = DEFAULT_CHANNEL;
      }
      const now = channelOf(who);
      if (now === name) return tellLine(who, 46, name); // You are already in the conference '%1'.
      if (now) leave(who, now);
      who.chat(ChatCommand.joinedChannel, name);
      toChannel(name, ChatCommand.addUserToChannel, NORMAL + username(who));
      keepUsers({ ...users(), [String(who.serial)]: name });
      for (const member of membersOf(name))
        who.chat(ChatCommand.addUserToChannel, NORMAL + username(member), `{${name}}`);
      shard.emit('joined', { channel: name, serial: who.serial, name: who.name });
    }

    /** Someone leaves a channel. */
    function leave(who: Being, name: string): void {
      if (channelOf(who) !== name) return;
      keepUsers({ ...users(), [String(who.serial)]: null });
      toChannel(name, ChatCommand.removeUserFromChannel, username(who), undefined, who);
      who.chat(ChatCommand.leaveChannel, `{${name}}`);
      who.chat(ChatCommand.leftChannel, name);
      shard.emit('left', { channel: name, serial: who.serial, name: who.name });
      if (membersOf(name).length === 0 && !findChannel(name)?.always) removeChannel(name);
    }

    /** Someone makes a channel and joins it. */
    function createAndJoin(who: Being, name: string): void {
      const wanted = cleanName(name);
      if (!wanted) return;
      if (use<EndlessAccounts>('endless-accounts')?.isEndless(who) === true)
        return join(who, wanted);
      let channel = findChannel(wanted);
      if (!channel) {
        if (mine.allowCreate) {
          who.tell(`You have created the channel ${wanted}`);
          channel = addChannel(wanted);
        } else {
          who.tell('Channel creation is not allowed right now. Switching to default channel...');
          channel = findChannel(DEFAULT_CHANNEL)!;
        }
      }
      join(who, channel.name);
    }

    /** The channel a join asks for: a name in quotes, then a password, which is passed over; or the first word. */
    function nameFrom(param: string): string {
      const start = param.indexOf('"');
      if (start >= 0) {
        const end = param.indexOf('"', start + 1);
        return end >= 0 ? param.slice(start + 1, end) : param.slice(start + 1);
      }
      const space = param.indexOf(' ');
      return space >= 0 ? param.slice(0, space) : param;
    }

    /** Someone out of the chat, their window closed. */
    function removeUser(serial: number, closeWindow = true): boolean {
      if (!inChat(serial)) return false;
      const who = shard.being(serial);
      if (who?.connected && closeWindow) who.chat(ChatCommand.closeChatWindow);
      const at = users()[String(serial)];
      if (who && at) leave(who, at);
      const rest = { ...users() };
      delete rest[String(serial)];
      keepUsers(rest);
      // One who left the game left their channel with it: the others are told, and an empty channel goes.
      if (!who && at) {
        for (const member of membersOf(at))
          member.chat(
            ChatCommand.removeUserFromChannel,
            `<${serial}>${shard.nameOf(serial) ?? ''}`,
          );
        if (membersOf(at).length === 0 && !findChannel(at)?.always) removeChannel(at);
      }
      return true;
    }

    function request(
      by: Being,
      asked:
        | { kind: 'chat-open'; name: string }
        | { kind: 'chat'; action: number; language: string; param: string },
    ): void {
      if (!by.isPlayer) return;
      if (asked.kind === 'chat-open') {
        if (!mine.enabled) return by.tell('The chat system has been disabled.');
        by.chat(ChatCommand.openChatWindow, by.name);
        if (inChat(by.serial)) return;
        keepUsers({ ...users(), [String(by.serial)]: null });
        for (const channel of channelList()) by.chat(ChatCommand.addChannel, channel.name, '0');
        return;
      }
      if (!mine.enabled || !inChat(by.serial)) return;
      const channel = channelOf(by);
      if ((asked.action === Action.leave || asked.action === Action.message) && !channel)
        return tellLine(by, 31); // You must be in a conference to do this.
      switch (asked.action) {
        case Action.leave:
          return leave(by, channel!);
        case Action.message: {
          const text = asked.param.trim().slice(0, 300);
          // A squelched player's words reach nobody here either (law/_squelch.ts).
          if (!text || heldQuiet(by)) return;
          for (const member of membersOf(channel!))
            tellLine(member, 57, NORMAL + username(by), `{${channel}} ${text}`, by); // %1: %2
          shard.emit('message', { channel, serial: by.serial, name: by.name, text });
          return;
        }
        case Action.join:
          return createAndJoin(by, nameFrom(asked.param));
        case Action.create:
          return createAndJoin(by, asked.param);
      }
    }

    // Leaving the game is leaving the chat.
    onLogout(({ serial }) => void removeUser(serial, false));

    provide('chat', {
      request,
      channels: () =>
        channelList().map((c) => ({
          name: c.name,
          always: c.always,
          users: membersOf(c.name).map((who) => ({ serial: who.serial, name: who.name })),
        })),
      idle: () =>
        chatUsers()
          .filter((who) => channelOf(who) === null)
          .map((who) => ({ serial: who.serial, name: who.name })),
      create(name: string, always: boolean) {
        const wanted = cleanName(name);
        if (!wanted) return 'Name the channel.';
        if (findChannel(wanted) && !always) return 'There is already a channel of that name.';
        addChannel(wanted, always);
        return undefined;
      },
      remove(name: string) {
        if (STATIC_CHANNELS.includes(name))
          return `${name} is one of the channels that are always there.`;
        if (!findChannel(name)) return 'There is no channel of that name.';
        for (const member of membersOf(name)) leave(member, name);
        // One that stays even when empty (made by staff) is still there once its last user has gone.
        if (findChannel(name)) {
          keepChannels(channelList().filter((c) => c.name !== name));
          everyone(ChatCommand.removeChannel, name);
          shard.emit('removed', { channel: name });
        }
        return undefined;
      },
      kick: (serial: number) => removeUser(serial),
    } satisfies Chat);
  },
  "The client's chat window: its channels and what is said in them.",
);
