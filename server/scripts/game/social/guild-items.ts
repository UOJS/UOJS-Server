import { item, type Being, type Thing } from '@uojs/server/scripting';

/**
 * A guild deed, a guildstone and the guildmaster's teleporter for moving it
 * (game/social/guilds.ts). From Samurai Empire on
 * (game/social/guilds-se.ts) there are guilds without stones: the deed and
 * the teleporter do nothing, and a guildstone is a decoration of its house,
 * chopped by the owner for a deed to a guildstone that places it again.
 */
interface GuildMenus {
  found(deed: Thing, by: Being): Promise<void>;
  useStone(stone: Thing, by: Being): void;
  moveStone(teleporter: Thing, by: Being): void;
  useStoneDeed?(deed: Thing, by: Being): void;
}
const guilds = (by: Being): GuildMenus | undefined => by.engine.service<GuildMenus>('guilds');

const guildDeed = item('guild deed', {
  name: 'a guild deed',
  graphic: 0x14f0,
  onUse: (deed, by) => void guilds(by)?.found(deed, by),
});

const guildstone = item('guildstone', {
  graphic: 0x0ed4,
  onUse: (stone, by) => guilds(by)?.useStone(stone, by),
  onLook: (stone) => stone.givenName || '(unnamed)',
});

const guildTeleporter = item('guild teleporter', {
  name: 'a guildstone teleporter',
  graphic: 0x1869,
  onUse: (teleporter, by) => guilds(by)?.moveStone(teleporter, by),
});

/** A deed to a guildstone: a guildstone as a decoration, for one's own house. */
const guildstoneDeed = item('guildstone deed', {
  name: 'a deed to a guildstone',
  graphic: 0x14f0,
  onUse: (deed, by) => guilds(by)?.useStoneDeed?.(deed, by),
});

export default [guildDeed, guildstone, guildTeleporter, guildstoneDeed];
