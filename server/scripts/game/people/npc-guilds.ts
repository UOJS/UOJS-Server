import { system, type Being } from '@uojs/server/scripting';

/**
 * The townsfolk's guilds:
 * the blacksmiths', bards', fishers', healers', mages', merchants', miners',
 * rangers', tailors', thieves', tinkers' and warriors'.
 *
 * Said "join" (or "member") to its guildmaster by name ("Hugh join", the
 * guildmaster within two tiles), by one who has played two days and belongs
 * to no other, the guildmaster asks five hundred gold;
 * handed the gold, they join. The thieves' guild takes nobody young, nobody
 * whose character was made within the week, nobody
 * with a murder to their name, and nobody below sixty points of Stealing;
 * only its members may steal from other players. "Resign" (or "quit"), said
 * to the guildmaster by name too, leaves the guild, a week and four days'
 * play after joining.
 *
 * A thief guildmaster, asked of a "disguise", tells a member that a disguise
 * kit costs seven hundred gold, and handed that much gives them one
 * (items/disguise-kit.ts); anyone else is told the guildmaster knows nothing
 * of it.
 *
 * A player's guild is kept with them (`npcGuild`). Offered as "npc-guilds".
 */
export const NPC_GUILDS: Readonly<Record<string, number>> = {
  'blacksmith guildmaster': 3,
  'bard guildmaster': 2,
  'fisher guildmaster': 6,
  'healer guildmaster': 7,
  'mage guildmaster': 1,
  'merchant guildmaster': 8,
  'miner guildmaster': 10,
  'ranger guildmaster': 4,
  'tailor guildmaster': 9,
  'thief guildmaster': 11,
  'tinker guildmaster': 5,
  'warrior guildmaster': 0,
};
const JOIN_COST = 500;
const DISGUISE_KIT_COST = 700;
const JOIN_PLAYED_MS = 2 * 24 * 3600 * 1000;
/** How long ago a character must have been made before the thieves will have it. */
const THIEF_JOIN_AGE_MS = 7 * 24 * 3600 * 1000;
const QUIT_MS = 7 * 24 * 3600 * 1000;
const QUIT_PLAYED_MS = 4 * 24 * 3600 * 1000;

export interface NpcGuilds {
  /** The guild someone belongs to: its guildmaster's kind, or nothing. */
  guildOf(who: Being): string | undefined;
}

export default system(
  'npc-guilds',
  ({ engine, provide, onSpeech, onGive }) => {
    const guildOf = (who: Being): string | undefined =>
      typeof who.saved['npcGuild'] === 'string' ? who.saved['npcGuild'] : undefined;
    const kindOf = (master: Being): string | undefined =>
      Object.keys(NPC_GUILDS).find((kind) => kind.replaceAll(' ', '') === master.kind);
    /** Time played, this visit's included. */
    const played = (who: Being): number => who.playedMs;
    const masters = (who: Being): Being[] =>
      who.nearby(2).filter((one) => !one.isPlayer && kindOf(one) !== undefined);
    /** Whether what was said begins with a guildmaster's name: its given name, the first word of what it is called. */
    const named = (master: Being, text: string): boolean => {
      const name = master.name.split(' ')[0]?.toLowerCase();
      return name !== undefined && name !== '' && text.trim().toLowerCase().startsWith(name);
    };

    /** Why someone may not join, said by the guildmaster; nothing if they may. */
    function refusal(who: Being, guild: string): number | undefined {
      const mine = guildOf(who);
      if (mine === guild) return 501047; // Thou art already a member of our guild.
      if (mine) return 501046; // Thou must resign from thy other guild first.
      if (played(who) < JOIN_PLAYED_MS && !who.isStaff) return 501048; // You are too young to join my guild...
      if (guild === 'thief guildmaster') {
        const made = who.createdAt;
        if (made !== undefined && Date.now() - made < THIEF_JOIN_AGE_MS && !who.isStaff)
          return 501048; // You are too young to join my guild...
        if (engine.service<{ isYoung(who: Being): boolean }>('young')?.isYoung(who)) return 502089; // You cannot be a member of the Thieves' Guild while you are Young.
        if ((engine.character(who.serial)?.kills ?? 0) > 0) return 501050; // This guild is for cunning thieves, not oafish cutthroats.
        if (who.skill('Stealing') < 60) return 501051; // You must be at least a journeyman pickpocket to join this elite organization.
      }
      return undefined;
    }

    onSpeech((speaker, text, keywords) => {
      if (!speaker.isPlayer) return;
      const near = masters(speaker);
      // A thief guildmaster answers whoever speaks of a disguise beside it.
      const fence = near.find((one) => kindOf(one) === 'thief guildmaster');
      if (fence && (keywords.includes(0x001f) || /\bdisguise\b/i.test(text)))
        return speaker.tellCliloc(
          guildOf(speaker) === 'thief guildmaster' ? 501839 : 501838,
          fence,
        ); // That particular item costs 700 gold pieces. / I don't know what you're talking about.
      // Joining and resigning are said to a guildmaster by name.
      const master = near.find((one) => named(one, text));
      const guild = master ? kindOf(master) : undefined;
      if (!master || !guild) return;
      if (keywords.includes(0x0004) || /\b(join|member)\b/i.test(text)) {
        const no = refusal(speaker, guild);
        if (no !== undefined) return speaker.tellCliloc(no, master);
        return speaker.tellCliloc(1008052, master, { affix: { text: String(JOIN_COST) } }); // There is a fee in gold coins for joining the guild : 500
      }
      if (keywords.includes(0x0005) || /\b(resign|quit)\b/i.test(text)) {
        if (guildOf(speaker) !== guild) return speaker.tellCliloc(501052, master); // Thou dost not belong to my guild!
        const joined = Number(speaker.saved['npcGuildJoined'] ?? 0);
        const playedThen = Number(speaker.saved['npcGuildPlayed'] ?? 0);
        if (Date.now() - joined < QUIT_MS || played(speaker) - playedThen < QUIT_PLAYED_MS)
          return speaker.tellCliloc(501053, master); // You just joined my guild! You must wait a week to resign.
        speaker.save('npcGuild', undefined);
        speaker.tellCliloc(501054, master); // I accept thy resignation.
      }
    });

    // Five hundred gold handed over: they join.
    onGive((giver, receiver, thing) => {
      const guild = receiver.isPlayer ? undefined : kindOf(receiver);
      // Seven hundred gold to a thief guildmaster, from one of the guild: a disguise kit.
      if (
        guild === 'thief guildmaster' &&
        giver.isPlayer &&
        thing.graphic === 0x0eed &&
        thing.amount === DISGUISE_KIT_COST &&
        guildOf(giver) === guild
      ) {
        giver.give('disguise kit');
        thing.remove();
        return true;
      }
      if (!guild || !giver.isPlayer || thing.graphic !== 0x0eed || thing.amount !== JOIN_COST)
        return undefined;
      const no = refusal(giver, guild);
      if (no !== undefined) {
        giver.tellCliloc(no, receiver);
        return false;
      }
      giver.save('npcGuild', guild);
      giver.save('npcGuildJoined', Date.now());
      giver.save('npcGuildPlayed', played(giver));
      // Welcome to the guild! Stay to the shadows, friend. / Welcome to the guild! Thou shalt find that fellow members shall grant thee lower prices in shops.
      giver.tellCliloc(guild === 'thief guildmaster' ? 1008053 : 1008054, receiver);
      thing.remove();
      return true;
    });

    provide('npc-guilds', { guildOf } satisfies NpcGuilds);
  },
  "The townsfolk's guilds: joined for five hundred gold at a guildmaster, the thieves' among them.",
);
